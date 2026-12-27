// The terminal on screen: prints output, reads the keyboard, shows nano and the pager.

import { Interrupt } from './shell/errors.js';
import { COMMANDS } from './shell/commands/index.js';
import { BUILTINS } from './shell/commands/sys.js';
import { columns } from './shell/commands/util.js';
import { compareNames } from './shell/vfs.js';

const SGR_CLASS = { 1: 'c-bold', 2: 'c-dim', 31: 'c-red', 32: 'c-green', 33: 'c-yellow', 34: 'c-blue', 35: 'c-magenta', 36: 'c-cyan' };
const GIT_WORDS = ['add', 'branch', 'checkout', 'commit', 'config', 'diff', 'init', 'log', 'merge', 'restore', 'rm', 'show', 'status', 'switch'];
const MAX_NODES = 4000;

// Looks of the terminal. The colours live in style.css under .term[data-theme="…"].
export const THEMES = ['clav', 'paper', 'phosphor', 'amber', 'ocean'];

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

export class Terminal {
  // strings: UI texts in the current language (see i18n.js, key "term")
  // opts.theme: name of the look to start with, opts.onTheme(name): called when the user picks another
  constructor(root, strings, opts = {}) {
    this.s = strings;
    this.sh = null;
    this.onCommand = null;
    this.busy = false;
    this.cont = null;
    this.read = null;
    this.sleepers = new Set();
    this.capture = '';
    this.histPos = -1;
    this.draft = '';
    this.lastTab = '';
    this.closeOverlay = null;

    root.textContent = '';
    this.root = root;
    root.classList.add('term');

    const bar = el('div', 'term-bar');
    const dots = el('span', 'term-dots');
    dots.append(el('i'), el('i'), el('i'));
    dots.setAttribute('aria-hidden', 'true');
    this.title = el('span', 'term-title');
    this.onTheme = opts.onTheme || null;
    this.themes = el('span', 'term-themes');
    this.themes.setAttribute('role', 'group');
    this.themes.setAttribute('aria-label', strings.themeLabel);
    for (const name of THEMES) {
      const b = el('button', 'term-theme');
      b.type = 'button';
      b.dataset.theme = name;
      b.title = `${strings.themeLabel}: ${strings.themes[name]}`;
      b.setAttribute('aria-label', b.title);
      this.themes.append(b);
    }
    this.themes.addEventListener('click', (e) => {
      const name = e.target.closest('button')?.dataset.theme;
      if (!name) return;
      this.setTheme(name);
      if (this.onTheme) this.onTheme(name);
    });
    // keep the keyboard focus where it is when a look is picked with the mouse
    this.themes.addEventListener('mousedown', (e) => e.preventDefault());
    bar.append(dots, this.title, this.themes);
    this.setTheme(opts.theme);

    this.body = el('div', 'term-body');
    this.screen = el('div', 'term-screen');
    this.screen.tabIndex = -1;
    this.out = el('div', 'term-out');
    this.out.setAttribute('role', 'log');
    this.out.setAttribute('aria-live', 'polite');
    this.line = el('div', 'term-line');
    this.promptEl = el('span', 'term-prompt');
    this.input = el('input', 'term-input');
    Object.assign(this.input, { type: 'text', spellcheck: false, autocomplete: 'off', autocapitalize: 'off', enterKeyHint: 'send' });
    this.input.setAttribute('autocorrect', 'off');
    this.input.setAttribute('aria-label', strings.inputLabel);
    this.line.append(this.promptEl, this.input);
    this.screen.append(this.out, this.line);
    this.overlay = el('div', 'term-overlay');
    this.overlay.hidden = true;
    this.body.append(this.screen, this.overlay);

    this.keys = el('div', 'term-keys');
    const keyDefs = [['Tab', 'tab'], ['↑', 'up'], ['↓', 'down'], ['Ctrl+C', 'intr'], ['~', '~'], ['/', '/'], ['|', '|'], ['>', '>'], ['-', '-'], ['*', '*']];
    for (const [label, action] of keyDefs) {
      const b = el('button', null, label);
      b.type = 'button';
      b.dataset.key = action;
      this.keys.append(b);
    }
    root.append(bar, this.body, this.keys);

    this.input.addEventListener('keydown', (e) => this.onKey(e));
    this.screen.addEventListener('keydown', (e) => {
      if (e.target === this.screen && e.ctrlKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        this.interrupt();
      }
    });
    this.screen.addEventListener('mouseup', () => {
      if (!String(window.getSelection())) this.focus();
    });
    this.keys.addEventListener('mousedown', (e) => e.preventDefault());
    this.keys.addEventListener('click', (e) => {
      const key = e.target.closest('button')?.dataset.key;
      if (!key) return;
      if (key === 'tab') this.complete();
      else if (key === 'up') this.historyStep(-1);
      else if (key === 'down') this.historyStep(1);
      else if (key === 'intr') this.interrupt();
      else this.insert(key);
      this.focus();
    });

    const self = this;
    this.io = {
      get columns() {
        return self.measureColumns();
      },
      write: (text) => this.print(text),
      clear: () => this.clear(),
      tick: () => new Promise((resolve) => setTimeout(resolve, 0)),
      sleep: (ms) => this.sleep(ms),
      readLine: (prompt, opts) => this.readLine(prompt, opts),
      pager: (title, text) => this.pager(title, text),
      edit: (opts) => this.nano(opts),
    };
  }

  setTheme(name) {
    this.theme = THEMES.includes(name) ? name : THEMES[0];
    this.root.dataset.theme = this.theme;
    for (const b of this.themes.children) b.setAttribute('aria-pressed', String(b.dataset.theme === this.theme));
  }

  attach(shell) {
    this.sh = shell;
    shell.io = this.io;
    this.cont = null;
    this.histPos = -1;
    this.showPrompt();
  }

  // ---------- output ----------

  print(text) {
    if (!text) return;
    this.capture += text.replace(/\x1b\[[0-9;]*m/g, '');
    const frag = document.createDocumentFragment();
    let cls = [];
    let last = 0;
    const re = /\x1b\[([0-9;]*)m/g;
    const push = (chunk) => {
      if (!chunk) return;
      if (!cls.length) frag.append(chunk);
      else frag.append(el('span', cls.join(' '), chunk));
    };
    for (let m; (m = re.exec(text)); ) {
      push(text.slice(last, m.index));
      last = re.lastIndex;
      for (const code of (m[1] || '0').split(';').map(Number)) {
        if (code === 0) cls = [];
        else if (SGR_CLASS[code]) cls.push(SGR_CLASS[code]);
      }
    }
    push(text.slice(last));
    this.out.append(frag);
    while (this.out.childNodes.length > MAX_NODES) this.out.firstChild.remove();
    this.scroll();
  }

  println(text = '') {
    this.print(text + '\n');
  }

  note(text) {
    this.out.append(el('span', 'c-dim', text + '\n'));
    this.scroll();
  }

  clear() {
    this.out.textContent = '';
  }

  scroll() {
    this.screen.scrollTop = this.screen.scrollHeight;
  }

  endsWithNewline() {
    const text = this.out.textContent;
    return !text || text.endsWith('\n');
  }

  measureColumns() {
    const probe = el('span', 'term-probe', 'x'.repeat(20));
    this.out.append(probe);
    const width = probe.getBoundingClientRect().width / 20;
    probe.remove();
    const room = this.out.clientWidth;
    return width > 0 && room > 0 ? Math.max(20, Math.floor(room / width) - 1) : 80;
  }

  // ---------- prompt and input ----------

  showPrompt() {
    if (!this.endsWithNewline()) this.out.append('\n');
    this.promptEl.textContent = '';
    if (this.cont !== null) this.promptEl.textContent = '> ';
    else this.renderInto(this.promptEl, this.sh.promptText());
    this.title.textContent = `${this.sh.user}@${this.sh.host}: ${this.sh.tildePath()}`;
    this.input.classList.remove('is-hidden-text');
    this.line.hidden = false;
    this.scroll();
  }

  renderInto(target, text) {
    const keep = this.out;
    const cap = this.capture;
    this.out = target;
    this.print(text);
    this.out = keep;
    this.capture = cap;
  }

  focus() {
    if (this.closeOverlay) return;
    if (this.line.hidden) this.screen.focus({ preventScroll: true });
    else this.input.focus({ preventScroll: true });
  }

  insert(text) {
    const i = this.input;
    const start = i.selectionStart ?? i.value.length;
    const end = i.selectionEnd ?? i.value.length;
    i.value = i.value.slice(0, start) + text + i.value.slice(end);
    i.selectionStart = i.selectionEnd = start + text.length;
  }

  // Puts a command on the line, ready to run. Used by the lesson panel.
  type(text) {
    if (this.busy || this.closeOverlay) return;
    this.input.value = text;
    this.focus();
    this.input.selectionStart = this.input.selectionEnd = text.length;
  }

  echo(promptText, typed) {
    if (!this.endsWithNewline()) this.out.append('\n');
    const cap = this.capture;
    this.print(promptText);
    this.out.append(typed + '\n');
    this.capture = cap;
    this.scroll();
  }

  onKey(e) {
    const key = e.key;
    const ctrl = e.ctrlKey && !e.altKey && !e.metaKey;
    if (key === 'Enter') {
      e.preventDefault();
      this.enter();
    } else if (key === 'Tab' && !this.read) {
      e.preventDefault();
      this.complete();
    } else if (key === 'ArrowUp' && !this.read) {
      e.preventDefault();
      this.historyStep(-1);
    } else if (key === 'ArrowDown' && !this.read) {
      e.preventDefault();
      this.historyStep(1);
    } else if (key === 'Escape') {
      this.input.blur();
    } else if (ctrl && key.toLowerCase() === 'c') {
      const selected = this.input.selectionStart !== this.input.selectionEnd || String(window.getSelection());
      if (selected) return;
      e.preventDefault();
      this.interrupt();
    } else if (ctrl && key.toLowerCase() === 'l') {
      e.preventDefault();
      this.clear();
    } else if (ctrl && key.toLowerCase() === 'u') {
      e.preventDefault();
      this.input.value = '';
    } else if (ctrl && key.toLowerCase() === 'a') {
      e.preventDefault();
      this.input.selectionStart = this.input.selectionEnd = 0;
    } else if (ctrl && key.toLowerCase() === 'e') {
      e.preventDefault();
      this.input.selectionStart = this.input.selectionEnd = this.input.value.length;
    } else if (ctrl && key.toLowerCase() === 'd') {
      e.preventDefault();
      if (this.input.value) return;
      if (this.read) this.finishRead(null);
      else this.note(this.s.ctrlD);
    }
    if (key !== 'Tab') this.lastTab = '';
  }

  enter() {
    const value = this.input.value;
    this.input.value = '';
    if (this.read) return this.finishRead(value);
    if (this.busy) return;
    this.submit(value);
  }

  async submit(line) {
    const promptText = this.cont !== null ? '> ' : this.sh.promptText();
    this.echo(promptText, line);
    const full = this.cont !== null ? this.cont + '\n' + line : line;
    this.histPos = -1;
    if (this.sh.needsMore(full)) {
      this.cont = full;
      this.showPrompt();
      return;
    }
    this.cont = null;
    if (!full.trim()) {
      this.showPrompt();
      return;
    }
    const hist = this.sh.sys.history;
    if (hist[hist.length - 1] !== full) hist.push(full);
    this.busy = true;
    this.line.hidden = true;
    this.screen.focus({ preventScroll: true });
    this.capture = '';
    let status = 1;
    try {
      status = await this.sh.run(full);
    } catch (e) {
      console.error(e);
      this.println(`bash: ${e.message}`);
    }
    this.busy = false;
    for (const notice of this.sh.takeNotices()) this.println(notice);
    const out = this.capture;
    this.showPrompt();
    this.focus();
    if (this.onCommand) this.onCommand({ line: full, out, status });
  }

  // Runs a command as if it had been typed.
  async runTyped(line) {
    if (this.busy || this.closeOverlay) return;
    this.input.value = '';
    await this.submit(line);
  }

  historyStep(dir) {
    const hist = this.sh.sys.history;
    if (!hist.length) return;
    if (this.histPos === -1) {
      if (dir > 0) return;
      this.draft = this.input.value;
      this.histPos = hist.length - 1;
    } else {
      this.histPos += dir;
    }
    if (this.histPos >= hist.length) {
      this.histPos = -1;
      this.input.value = this.draft;
    } else {
      this.histPos = Math.max(0, this.histPos);
      this.input.value = hist[this.histPos].replace(/\n/g, '; ');
    }
    const end = this.input.value.length;
    requestAnimationFrame(() => this.input.setSelectionRange(end, end));
  }

  interrupt() {
    if (this.read) {
      const { reject, prompt } = this.read;
      this.read = null;
      this.echo(prompt, this.input.classList.contains('is-hidden-text') ? '^C' : this.input.value + '^C');
      this.input.value = '';
      this.line.hidden = true;
      this.sh.interrupt();
      reject(new Interrupt());
      return;
    }
    if (this.busy) {
      this.sh.interrupt();
      this.println('^C');
      for (const s of [...this.sleepers]) {
        clearTimeout(s.timer);
        this.sleepers.delete(s);
        s.reject(new Interrupt());
      }
      return;
    }
    this.echo(this.cont !== null ? '> ' : this.sh.promptText(), this.input.value + '^C');
    this.input.value = '';
    this.cont = null;
    this.histPos = -1;
    this.showPrompt();
  }

  sleep(ms) {
    return new Promise((resolve, reject) => {
      const entry = { reject };
      entry.timer = setTimeout(() => {
        this.sleepers.delete(entry);
        resolve();
      }, ms);
      this.sleepers.add(entry);
    });
  }

  readLine(prompt = '', opts = {}) {
    return new Promise((resolve, reject) => {
      if (!this.endsWithNewline()) this.out.append('\n');
      this.read = { resolve, reject, prompt, hidden: !!opts.hidden };
      this.promptEl.textContent = prompt;
      this.input.value = '';
      this.input.classList.toggle('is-hidden-text', !!opts.hidden);
      this.line.hidden = false;
      this.scroll();
      this.input.focus({ preventScroll: true });
    });
  }

  finishRead(value) {
    const { resolve, prompt, hidden } = this.read;
    this.read = null;
    const cap = this.capture;
    this.echo(prompt, hidden || value === null ? '' : value);
    this.capture = cap;
    this.input.classList.remove('is-hidden-text');
    this.line.hidden = true;
    this.screen.focus({ preventScroll: true });
    resolve(value);
  }

  // ---------- tab completion ----------

  commandNames() {
    const names = new Set(BUILTINS);
    for (const dir of (this.sh.vars.PATH || '').split(':')) {
      const node = this.sh.fs.peek(this.sh.fs.resolve(dir || '.', this.sh.cwd));
      if (!node || node.t !== 'd') continue;
      for (const [name, child] of Object.entries(node.c)) if (child.t === 'f' && child.m & 0o111) names.add(name);
    }
    return [...names].filter((n) => /^[a-z]/.test(n) && n in COMMANDS);
  }

  complete() {
    if (this.busy || this.read) return;
    const input = this.input;
    const pos = input.selectionStart ?? input.value.length;
    const before = input.value.slice(0, pos);
    const word = /(?:\\.|[^\s|;&<>])*$/.exec(before)[0];
    const segment = before.slice(0, before.length - word.length).split(/[|;&]/).pop().trim();
    const words = segment ? segment.split(/\s+/) : [];
    const plainWord = word.replace(/\\(.)/g, '$1');
    let options;

    if (!words.length && !plainWord.includes('/')) {
      options = this.commandNames().filter((n) => n.startsWith(plainWord)).sort().map((n) => ({ text: n, show: n, end: ' ' }));
    } else if (words[0] === 'git' && words.length === 1) {
      options = GIT_WORDS.filter((n) => n.startsWith(plainWord)).map((n) => ({ text: n, show: n, end: ' ' }));
    } else {
      const slash = plainWord.lastIndexOf('/');
      const dirPart = slash >= 0 ? plainWord.slice(0, slash + 1) : '';
      const base = plainWord.slice(slash + 1);
      const lookIn = dirPart.startsWith('~') ? this.sh.home + dirPart.slice(1) : dirPart || '.';
      const node = this.sh.fs.peek(this.sh.fs.resolve(lookIn, this.sh.cwd));
      const dirsOnly = ['cd', 'rmdir', 'mkdir'].includes(words[0]);
      options = [];
      if (node && node.t === 'd') {
        for (const name of Object.keys(node.c).sort(compareNames)) {
          if (!name.startsWith(base) || (name.startsWith('.') && !base.startsWith('.'))) continue;
          const isDir = node.c[name].t === 'd';
          if (dirsOnly && !isDir) continue;
          options.push({ text: dirPart + name, show: name + (isDir ? '/' : ''), end: isDir ? '/' : ' ' });
        }
      }
    }
    if (!options.length) return;

    const escape = (s) => s.replace(/([ '"$&;|<>()*?\\])/g, '\\$1');
    let replacement;
    if (options.length === 1) {
      replacement = escape(options[0].text) + options[0].end;
    } else {
      let common = options[0].text;
      for (const o of options) while (!o.text.startsWith(common)) common = common.slice(0, -1);
      replacement = escape(common);
      if (common === plainWord) {
        if (this.lastTab === before) {
          this.echo(this.sh.promptText(), input.value);
          const cap = this.capture;
          this.print(columns(options.map((o) => o.show), this.measureColumns()));
          this.capture = cap;
        }
        this.lastTab = before;
        return;
      }
    }
    input.value = before.slice(0, before.length - word.length) + replacement + input.value.slice(pos);
    const caret = before.length - word.length + replacement.length;
    input.setSelectionRange(caret, caret);
    this.lastTab = '';
  }

  // ---------- overlays ----------

  openOverlay(node) {
    this.overlay.textContent = '';
    this.overlay.append(node);
    this.overlay.hidden = false;
    this.root.classList.add('has-overlay');
    return new Promise((resolve) => {
      this.closeOverlay = (value) => {
        this.overlay.hidden = true;
        this.overlay.textContent = '';
        this.root.classList.remove('has-overlay');
        this.closeOverlay = null;
        this.focus();
        resolve(value);
      };
    });
  }

  pager(title, text) {
    const box = el('div', 'pager');
    const pre = el('pre', 'pager-text', text);
    pre.tabIndex = 0;
    const bar = el('div', 'overlay-bar');
    const quit = el('button', 'key', null);
    quit.type = 'button';
    quit.append(el('b', null, 'q'), ' ' + this.s.quit);
    bar.append(el('span', 'overlay-title', title), quit);
    box.append(pre, bar);
    const done = this.openOverlay(box);
    quit.addEventListener('click', () => this.closeOverlay());
    box.addEventListener('keydown', (e) => {
      if (e.key === 'q' || e.key === 'Escape') {
        e.preventDefault();
        this.closeOverlay();
      } else if (e.key === ' ') {
        e.preventDefault();
        pre.scrollBy(0, pre.clientHeight - 20);
      }
    });
    pre.focus({ preventScroll: true });
    return done;
  }

  // opts: { name, text, isNew, save(content, name) -> error text or null }
  nano(opts) {
    const s = this.s;
    let name = opts.name;
    let saved = opts.text;
    let mode = 'edit';
    let exitAfter = false;

    const box = el('div', 'nano');
    const head = el('div', 'nano-head');
    const headName = el('span', 'nano-name');
    const headMod = el('span', 'nano-mod');
    head.append(el('span', null, 'GNU nano 7.2'), headName, headMod);
    const area = el('textarea', 'nano-text');
    Object.assign(area, { value: opts.text, spellcheck: false, autocomplete: 'off', autocapitalize: 'off', wrap: 'off' });
    area.setAttribute('autocorrect', 'off');
    area.setAttribute('aria-label', s.nanoLabel);
    const msg = el('div', 'nano-msg');
    const msgText = el('span');
    const nameInput = el('input', 'nano-name-input');
    Object.assign(nameInput, { type: 'text', spellcheck: false, autocomplete: 'off', autocapitalize: 'off', hidden: true });
    nameInput.setAttribute('aria-label', s.nanoFileName);
    msg.append(msgText, nameInput);
    const keys = el('div', 'nano-keys');
    box.append(head, area, msg, keys);

    const modified = () => area.value !== saved;
    const button = (key, label, action) => {
      const b = el('button', 'key');
      b.type = 'button';
      b.append(el('b', null, key), ' ' + label);
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', action);
      return b;
    };

    const render = () => {
      headName.textContent = name || s.nanoNewBuffer;
      headMod.textContent = modified() ? s.nanoModified : '';
      keys.textContent = '';
      nameInput.hidden = mode !== 'askName';
      if (mode === 'edit') {
        keys.append(button('^O', s.nanoSave, () => writeOut(false)), button('^X', s.nanoExit, leave), button('^K', s.nanoCut, cutLine));
      } else if (mode === 'askSave') {
        msgText.textContent = s.nanoAskSave;
        keys.append(button(s.nanoYesKey, s.nanoYes, () => writeOut(true)), button('N', s.nanoNo, () => this.closeOverlay()), button('^C', s.nanoCancel, cancel));
      } else {
        msgText.textContent = s.nanoFileName + ': ';
        keys.append(button('Enter', s.nanoConfirm, confirmName), button('^C', s.nanoCancel, cancel));
      }
    };

    const flash = (text) => {
      msgText.textContent = text;
    };

    const writeOut = (thenExit) => {
      exitAfter = thenExit;
      mode = 'askName';
      nameInput.value = name;
      render();
      nameInput.focus();
      nameInput.setSelectionRange(nameInput.value.length, nameInput.value.length);
    };

    const confirmName = () => {
      const target = nameInput.value.trim();
      if (!target) return cancel();
      let content = area.value;
      if (content && !content.endsWith('\n')) content += '\n';
      const error = opts.save(content, target);
      mode = 'edit';
      if (error) {
        render();
        flash(`[ ${s.nanoWriteError} ${target}: ${error} ]`);
        area.focus();
        return;
      }
      name = target;
      area.value = content;
      saved = content;
      if (exitAfter) return this.closeOverlay();
      render();
      const count = content ? content.split('\n').length - 1 : 0;
      flash(`[ ${s.nanoWrote.replace('{n}', count)} ]`);
      area.focus();
    };

    const cancel = () => {
      mode = 'edit';
      render();
      flash(`[ ${s.nanoCancelled} ]`);
      area.focus();
    };

    const leave = () => {
      if (!modified()) return this.closeOverlay();
      mode = 'askSave';
      render();
      area.focus();
    };

    const cutLine = () => {
      const v = area.value;
      const at = area.selectionStart;
      const start = v.lastIndexOf('\n', at - 1) + 1;
      let end = v.indexOf('\n', at);
      end = end < 0 ? v.length : end + 1;
      area.value = v.slice(0, start) + v.slice(end);
      area.setSelectionRange(start, start);
      render();
      area.focus();
    };

    box.addEventListener('keydown', (e) => {
      const ctrl = e.ctrlKey && !e.metaKey && !e.altKey;
      const k = e.key.toLowerCase();
      if (mode === 'askName') {
        if (e.key === 'Enter') {
          e.preventDefault();
          confirmName();
        } else if (e.key === 'Escape' || (ctrl && k === 'c')) {
          e.preventDefault();
          cancel();
        }
        return;
      }
      if (mode === 'askSave') {
        e.preventDefault();
        if (k === 'y' || k === 'j') writeOut(true);
        else if (k === 'n') this.closeOverlay();
        else if (e.key === 'Escape' || (ctrl && k === 'c')) cancel();
        return;
      }
      if (ctrl && k === 'o') {
        e.preventDefault();
        writeOut(false);
      } else if (ctrl && k === 'x') {
        e.preventDefault();
        leave();
      } else if (ctrl && k === 'k') {
        e.preventDefault();
        cutLine();
      } else if (ctrl && k === 's') {
        e.preventDefault();
        writeOut(false);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        area.setRangeText('\t', area.selectionStart, area.selectionEnd, 'end');
        render();
      }
    });
    area.addEventListener('input', () => {
      headMod.textContent = modified() ? s.nanoModified : '';
      if (mode === 'edit') msgText.textContent = '';
    });

    const done = this.openOverlay(box);
    render();
    flash(opts.isNew ? `[ ${s.nanoNewFile} ]` : `[ ${s.nanoRead.replace('{n}', opts.text ? opts.text.split('\n').length - (opts.text.endsWith('\n') ? 1 : 0) : 0)} ]`);
    area.focus();
    area.setSelectionRange(0, 0);
    return done;
  }
}
