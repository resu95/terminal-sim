// The shell: expands words, runs the syntax tree, keeps variables, jobs and the
// process table. Everything a command needs comes through `ctx`.

import { parse, Incomplete, SyntaxErr } from './parser.js';
import { FsError, can, PERM, basename, compareNames } from './vfs.js';
import { COMMANDS } from './commands/index.js';
import { helpText } from './man.js';
import { Interrupt, ExitSignal, LoopSignal, CmdError, dim } from './errors.js';

export { Interrupt, ExitSignal, LoopSignal, CmdError, dim };

const LOOP_LIMIT = 100000;
const SHELL_PID = 4101;

function defaultProcs() {
  return [
    { pid: 1, user: 'root', cmd: '/sbin/init', cpu: 0.0, mem: 0.1, tty: '?', start: '08:02', time: '0:03' },
    { pid: 212, user: 'root', cmd: '/usr/sbin/sshd -D', cpu: 0.0, mem: 0.2, tty: '?', start: '08:02', time: '0:00' },
    { pid: 305, user: 'root', cmd: '/usr/sbin/cron -f', cpu: 0.0, mem: 0.1, tty: '?', start: '08:02', time: '0:00' },
    { pid: SHELL_PID, user: 'gast', cmd: '-bash', cpu: 0.0, mem: 0.3, tty: 'pts/0', start: '09:15', time: '0:00' },
  ];
}

export class Shell {
  constructor({ fs, io, lang = 'de', user = 'gast', host = 'clav', home } = {}) {
    this.fs = fs;
    this.io = io;
    this.lang = lang;
    this.user = user;
    this.host = host;
    this.home = home || `/home/${user}`;
    this.cwd = this.home;
    this.vars = {
      HOME: this.home,
      USER: user,
      LOGNAME: user,
      SHELL: '/bin/bash',
      PATH: '/usr/local/bin:/usr/bin:/bin',
      PWD: this.home,
      OLDPWD: this.home,
      LANG: lang === 'de' ? 'de_CH.UTF-8' : 'en_US.UTF-8',
      TERM: 'xterm-256color',
      EDITOR: 'nano',
    };
    this.exported = new Set(Object.keys(this.vars));
    this.params = [];
    this.argv0 = 'bash';
    this.status = 0;
    this.depth = 0;
    this.interactive = true;
    // shared with child shells (scripts, substitutions)
    this.sys = {
      procs: defaultProcs(),
      nextPid: 4200,
      jobs: [],
      notices: [],
      gitConfig: {},
      sudoOk: false,
      history: [],
      intr: false,
      lastBg: 0,
    };
  }

  // ---------- persistence ----------

  toJSON() {
    const s = this.sys;
    return {
      root: this.fs.root,
      cwd: this.cwd,
      vars: this.vars,
      exported: [...this.exported],
      status: this.status,
      sys: {
        procs: s.procs,
        nextPid: s.nextPid,
        jobs: s.jobs,
        gitConfig: s.gitConfig,
        sudoOk: s.sudoOk,
        history: s.history.slice(-200),
        lastBg: s.lastBg,
      },
    };
  }

  restore(data) {
    this.cwd = data.cwd;
    this.vars = data.vars;
    this.exported = new Set(data.exported);
    this.status = data.status || 0;
    Object.assign(this.sys, data.sys, { notices: [], intr: false });
    if (!this.fs.isDir(this.cwd)) this.cwd = this.home;
  }

  // ---------- small helpers ----------

  t(de, en) {
    return this.lang === 'de' ? de : en;
  }

  tildePath(abs = this.cwd) {
    if (abs === this.home) return '~';
    if (abs.startsWith(this.home + '/')) return '~' + abs.slice(this.home.length);
    return abs;
  }

  promptText() {
    const sign = this.user === 'root' ? '#' : '$';
    return `\x1b[32m${this.user}@${this.host}\x1b[0m:\x1b[34m${this.tildePath()}\x1b[0m${sign} `;
  }

  getVar(name) {
    if (name === '?') return String(this.status);
    if (name === '#') return String(this.params.length);
    if (name === '0') return this.argv0;
    if (/^\d+$/.test(name)) return this.params[Number(name) - 1] ?? '';
    if (name === '@' || name === '*') return this.params.join(' ');
    if (name === '$') return String(SHELL_PID);
    if (name === '!') return String(this.sys.lastBg || '');
    if (name === 'RANDOM') return String(Math.floor(Math.random() * 32768));
    if (name === 'PWD') return this.cwd;
    return this.vars[name] ?? '';
  }

  setVar(name, value) {
    this.vars[name] = String(value);
  }

  chdir(abs) {
    this.vars.OLDPWD = this.cwd;
    this.cwd = abs;
    this.vars.PWD = abs;
  }

  fork({ script = false } = {}) {
    const child = new Shell({ fs: this.fs, io: this.io, lang: this.lang, user: this.user, host: this.host, home: this.home });
    child.sys = this.sys;
    child.cwd = this.cwd;
    child.vars = {};
    for (const [k, v] of Object.entries(this.vars)) {
      if (!script || this.exported.has(k)) child.vars[k] = v;
    }
    child.exported = new Set(this.exported);
    child.params = this.params;
    child.argv0 = this.argv0;
    child.depth = this.depth + 1;
    child.interactive = false;
    return child;
  }

  checkIntr() {
    if (this.sys.intr) throw new Interrupt();
  }

  interrupt() {
    this.sys.intr = true;
  }

  // ---------- processes and jobs ----------

  spawn(cmd, extra = {}) {
    const pid = this.sys.nextPid++;
    const now = new Date(this.fs.clock());
    const start = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    this.sys.procs.push({ pid, user: this.user, cmd, cpu: 0.0, mem: 0.1, tty: 'pts/0', start, time: '0:00', ...extra });
    return pid;
  }

  // Background sleeps end on their own; report them like bash does.
  reap() {
    const now = this.fs.clock();
    const s = this.sys;
    for (const p of [...s.procs]) {
      if (p.endsAt != null && p.endsAt <= now) this.endProc(p.pid, 'Done');
    }
  }

  endProc(pid, how) {
    const s = this.sys;
    const proc = s.procs.find((p) => p.pid === pid);
    s.procs = s.procs.filter((p) => p.pid !== pid);
    const job = s.jobs.find((j) => j.pid === pid);
    if (job) {
      s.jobs = s.jobs.filter((j) => j !== job);
      s.notices.push(`[${job.id}]+  ${how.padEnd(24)}${job.cmd}`);
    }
    return proc;
  }

  takeNotices() {
    this.reap();
    const out = this.sys.notices;
    this.sys.notices = [];
    return out;
  }

  // ---------- running ----------

  ttyScope() {
    const write = (s) => this.io.write(s);
    return { stdin: null, out: write, err: write, tty: true };
  }

  needsMore(src) {
    try {
      parse(src);
      return false;
    } catch (e) {
      return e instanceof Incomplete;
    }
  }

  // Runs one line (or a whole script text) typed at the prompt.
  async run(src, sc = this.ttyScope()) {
    this.sys.intr = false;
    let ast;
    try {
      ast = parse(src);
    } catch (e) {
      if (e instanceof SyntaxErr) sc.err(`bash: ${e.message}\n`);
      else if (e instanceof Incomplete) sc.err('bash: syntax error: unexpected end of file\n');
      else throw e;
      this.status = 2;
      return 2;
    }
    try {
      await this.execList(ast, sc);
    } catch (e) {
      if (e instanceof Interrupt) {
        this.status = 130;
      } else if (e instanceof ExitSignal) {
        this.status = e.code;
        if (this.interactive) {
          sc.out(dim(this.t(
            'Simulation: Im echten Terminal würde sich das Fenster jetzt schliessen.',
            'Simulation: in a real terminal the window would close now.',
          )) + '\n');
        }
      } else if (e instanceof LoopSignal) {
        // break/continue outside of a loop: ignore
      } else {
        console.error(e);
        sc.err(`bash: ${e.message}\n`);
        this.status = 1;
      }
    }
    return this.status;
  }

  async execList(list, sc) {
    let st = this.status;
    for (const item of list.items) {
      this.checkIntr();
      st = item.bg ? await this.background(item.node, sc) : await this.exec(item.node, sc);
      this.status = st;
    }
    return st;
  }

  async exec(node, sc) {
    switch (node.type) {
      case 'simple':
        return this.withRedirs(node.redirs, sc, (s) => this.execSimple(node, s));
      case 'andor': {
        let st = await this.exec(node.first, sc);
        this.status = st;
        for (const { op, node: next } of node.rest) {
          if ((op === '&&') === (st === 0)) {
            st = await this.exec(next, sc);
            this.status = st;
          }
        }
        return st;
      }
      case 'pipe': {
        let stdin = sc.stdin;
        let st = 0;
        for (let i = 0; i < node.cmds.length; i++) {
          const last = i === node.cmds.length - 1;
          if (last) {
            st = await this.exec(node.cmds[i], { ...sc, stdin });
          } else {
            let buf = '';
            await this.exec(node.cmds[i], { stdin, out: (s) => { buf += s; }, err: sc.err, tty: false });
            stdin = { s: buf, i: 0 };
          }
        }
        return node.neg ? (st === 0 ? 1 : 0) : st;
      }
      case 'if':
        return this.withRedirs(node.redirs, sc, async (s) => {
          for (const { cond, body } of node.clauses) {
            if ((await this.execList(cond, s)) === 0) return this.execList(body, s);
          }
          if (node.otherwise) return this.execList(node.otherwise, s);
          return 0;
        });
      case 'for':
        return this.withRedirs(node.redirs, sc, async (s) => {
          const values = [];
          for (const w of node.words) values.push(...(await this.expandFields(w, s)));
          let st = 0;
          for (const value of values) {
            this.setVar(node.name, value);
            const r = await this.loopBody(node.body, s);
            if (r.st != null) st = r.st;
            if (r.stop) break;
          }
          return st;
        });
      case 'while':
        return this.withRedirs(node.redirs, sc, async (s) => {
          let st = 0;
          for (let n = 0; ; n++) {
            if (n >= LOOP_LIMIT) throw new CmdError(this.t('Simulation: Schleife nach 100000 Durchläufen abgebrochen', 'simulation: loop stopped after 100000 rounds'));
            if (n % 200 === 199) await this.io.tick();
            this.checkIntr();
            const c = await this.execList(node.cond, s);
            if ((c === 0) === node.until) break;
            const r = await this.loopBody(node.body, s);
            if (r.st != null) st = r.st;
            if (r.stop) break;
          }
          return st;
        });
      case 'group':
        return this.withRedirs(node.redirs, sc, async (s) => {
          const child = this.fork();
          try {
            return await child.execList(node.body, s);
          } catch (e) {
            if (e instanceof ExitSignal) return e.code;
            throw e;
          }
        });
      default:
        throw new Error('unknown node ' + node.type);
    }
  }

  async loopBody(body, sc) {
    try {
      return { st: await this.execList(body, sc) };
    } catch (e) {
      if (e instanceof LoopSignal) return { stop: e.kind === 'break' };
      throw e;
    }
  }

  async withRedirs(redirs, sc, fn) {
    if (!redirs.length) return fn(sc);
    const sc2 = { ...sc };
    const flush = [];
    for (const r of redirs) {
      if (r.op === '2>&1') {
        sc2.err = sc2.out;
        continue;
      }
      const target = (await this.expandFields(r.word, sc)).join(' ');
      const abs = this.fs.resolve(target, this.cwd);
      try {
        if (r.op === '<') {
          sc2.stdin = { s: this.fs.read(abs, this.user), i: 0 };
          continue;
        }
        const append = r.op.endsWith('>>');
        if (!append || !this.fs.exists(abs)) this.fs.write(abs, '', this.user);
        else this.fs.write(abs, '', this.user, true);
        let buf = '';
        const sink = (s) => { buf += s; };
        if (r.op.startsWith('2')) sc2.err = sink;
        else {
          sc2.out = sink;
          sc2.tty = false;
        }
        flush.push(() => {
          if (!buf) return;
          try {
            this.fs.write(abs, buf, this.user, true);
          } catch {
            // the file vanished or lost its permissions while the command ran
          }
        });
      } catch (e) {
        if (!(e instanceof FsError)) throw e;
        sc.err(`bash: ${target}: ${e.message}\n`);
        return 1;
      }
    }
    try {
      return await fn(sc2);
    } finally {
      for (const f of flush) f();
    }
  }

  async execSimple(node, sc) {
    const argv = [];
    try {
      for (const w of node.words) argv.push(...(await this.expandFields(w, sc)));
      const assigns = [];
      for (const a of node.assigns) {
        assigns.push([a.name, (await this.expandFields(a.word, sc, false)).join(' ')]);
      }
      if (!argv.length) {
        for (const [k, v] of assigns) this.setVar(k, v);
        return 0;
      }
      if (!assigns.length) return await this.runArgv(argv, sc);
      const saved = assigns.map(([k]) => [k, this.vars[k]]);
      for (const [k, v] of assigns) this.setVar(k, v);
      try {
        return await this.runArgv(argv, sc);
      } finally {
        for (const [k, v] of saved) {
          if (v === undefined) delete this.vars[k];
          else this.vars[k] = v;
        }
      }
    } catch (e) {
      if (e instanceof CmdError) {
        sc.err(`bash: ${e.message}\n`);
        return e.code;
      }
      throw e;
    }
  }

  async runArgv(argv, sc) {
    this.checkIntr();
    const name = argv[0];
    const args = argv.slice(1);
    const fn = COMMANDS[name];
    if (fn) {
      if (args[0] === '--help' && args.length === 1) {
        const text = helpText(name, this.lang);
        if (text) {
          sc.out(text);
          return 0;
        }
      }
      return this.call(fn, name, args, sc);
    }
    if (name.includes('/')) return this.execFile(name, args, sc);
    const found = this.findInPath(name);
    if (found) return this.execFile(found, args, sc);
    sc.err(`bash: ${name}: command not found\n`);
    return 127;
  }

  async call(fn, name, args, sc) {
    const sh = this;
    const ctx = {
      sh,
      fs: this.fs,
      io: this.io,
      name,
      args,
      sc,
      tty: !!sc.tty,
      user: this.user,
      out: (s) => sc.out(s),
      err: (s) => sc.err(s),
      puts: (s) => sc.out(s + '\n'),
      fail: (msg, code = 1) => {
        sc.err(`${name}: ${msg}\n`);
        return code;
      },
      abs: (p) => this.fs.resolve(p, this.cwd),
      t: (de, en) => this.t(de, en),
      note: (de, en) => sc.out(dim(this.t(de, en)) + '\n'),
      input: () => this.readAll(sc),
      readLine: () => this.readLine(sc),
    };
    try {
      return (await fn(ctx)) || 0;
    } catch (e) {
      if (e instanceof FsError) {
        sc.err(`${name}: ${e.path ? this.tildePath(e.path) + ': ' : ''}${e.message}\n`);
        return 1;
      }
      if (e instanceof CmdError) {
        sc.err(`${name}: ${e.message}\n`);
        return e.code;
      }
      throw e;
    }
  }

  // Whole standard input as text. At the keyboard: lines until Ctrl+D.
  async readAll(sc) {
    if (sc.stdin) {
      const rest = sc.stdin.s.slice(sc.stdin.i);
      sc.stdin.i = sc.stdin.s.length;
      return rest;
    }
    let text = '';
    for (;;) {
      const line = await this.io.readLine('');
      if (line === null) return text;
      text += line + '\n';
    }
  }

  // One line of standard input, or null at the end.
  async readLine(sc, prompt = '', opts) {
    if (sc.stdin) {
      const { s, i } = sc.stdin;
      if (i >= s.length) return null;
      let j = s.indexOf('\n', i);
      if (j < 0) j = s.length;
      sc.stdin.i = j + 1;
      return s.slice(i, j);
    }
    return this.io.readLine(prompt, opts);
  }

  findInPath(name) {
    for (const dir of (this.vars.PATH || '').split(':')) {
      if (!dir) continue;
      const abs = this.fs.resolve(name, this.fs.resolve(dir, this.cwd));
      const node = this.fs.peek(abs);
      if (node && node.t === 'f' && node.m & 0o111) return abs;
    }
    return null;
  }

  async execFile(path, args, sc) {
    const abs = this.fs.resolve(path, this.cwd);
    let node;
    try {
      node = this.fs.get(abs, this.user);
    } catch (e) {
      sc.err(`bash: ${path}: ${e.message}\n`);
      return 127;
    }
    if (node.t === 'd') {
      sc.err(`bash: ${path}: Is a directory\n`);
      return 126;
    }
    if (!(node.m & 0o111) || !can(node, this.user, PERM.X)) {
      sc.err(`bash: ${path}: Permission denied\n`);
      return 126;
    }
    if (node.bin) {
      const fn = COMMANDS[basename(abs)];
      if (fn) return this.call(fn, basename(abs), args, sc);
      sc.err(`bash: ${path}: cannot execute binary file\n`);
      return 126;
    }
    return this.runScript(node.d, path, args, sc);
  }

  async runScript(text, name, args, sc, sameShell = false) {
    if (this.depth > 30) {
      sc.err(`bash: ${name}: ${this.t('Simulation: zu viele verschachtelte Skripte', 'simulation: scripts nested too deep')}\n`);
      return 1;
    }
    const first = text.split('\n', 1)[0];
    if (/^#!.*\b(python|node|ruby|perl)/.test(first)) {
      sc.err(`${name}: ${this.t('Simulation: Es laufen nur Shell-Skripte.', 'simulation: only shell scripts can run here.')}\n`);
      return 126;
    }
    let ast;
    try {
      ast = parse(text);
    } catch (e) {
      const msg = e instanceof Incomplete ? 'syntax error: unexpected end of file' : e.message;
      sc.err(`${name}: ${msg}\n`);
      return 2;
    }
    const sh = sameShell ? this : this.fork({ script: true });
    const saved = [sh.params, sh.argv0];
    if (!sameShell || args.length) sh.params = args;
    if (!sameShell) sh.argv0 = name;
    try {
      await sh.execList(ast, sc);
    } catch (e) {
      if (e instanceof ExitSignal && !sameShell) sh.status = e.code;
      else if (e instanceof LoopSignal) sh.status = 0;
      else throw e;
    } finally {
      if (sameShell) [sh.params, sh.argv0] = saved;
    }
    return sh.status;
  }

  async background(node, sc) {
    const s = this.sys;
    const id = s.jobs.reduce((m, j) => Math.max(m, j.id), 0) + 1;
    if (node.type === 'simple' && !node.redirs.length) {
      const argv = [];
      for (const w of node.words) argv.push(...(await this.expandFields(w, sc)));
      if (argv[0] === 'sleep' && argv.length === 2) {
        const secs = Number(String(argv[1]).replace(/s$/, ''));
        if (Number.isFinite(secs)) {
          const cmd = argv.join(' ');
          const pid = this.spawn(cmd, { endsAt: this.fs.clock() + secs * 1000 });
          s.jobs.push({ id, pid, cmd });
          s.lastBg = pid;
          sc.out(`[${id}] ${pid}\n`);
          return 0;
        }
      }
    }
    // Everything else finishes at once in the simulation.
    const pid = s.nextPid++;
    s.lastBg = pid;
    sc.out(`[${id}] ${pid}\n`);
    await this.exec(node, sc);
    s.notices.push(`[${id}]+  ${'Done'.padEnd(24)}…`);
    return 0;
  }

  // Output of a command, for $(...).
  async capture(src, sc) {
    const child = this.fork();
    let buf = '';
    const st = await child.runSub(src, { stdin: sc.stdin, out: (s) => { buf += s; }, err: sc.err, tty: false });
    this.status = st;
    return buf.replace(/\n+$/, '');
  }

  async runSub(src, sc) {
    let ast;
    try {
      ast = parse(src);
    } catch (e) {
      sc.err(`bash: ${e instanceof Incomplete ? 'syntax error: unexpected end of file' : e.message}\n`);
      return 2;
    }
    try {
      await this.execList(ast, sc);
    } catch (e) {
      if (e instanceof ExitSignal) this.status = e.code;
      else throw e;
    }
    return this.status;
  }

  // ---------- expansion ----------

  // A word becomes zero or more arguments.
  async expandFields(word, sc, splitAndGlob = true) {
    const fields = [[]];
    const cur = () => fields[fields.length - 1];
    const parts = word.parts;
    for (let idx = 0; idx < parts.length; idx++) {
      const p = parts[idx];
      if ('s' in p) {
        let s = p.s;
        if (!p.q && idx === 0 && (s === '~' || s.startsWith('~/'))) {
          cur().push({ s: this.home, q: 1 });
          s = s.slice(1);
        }
        if (s || p.q) cur().push({ s, q: p.q });
        continue;
      }
      let value;
      if ('v' in p) {
        if (p.v === '@' && p.q) {
          this.params.forEach((a, k) => {
            if (k > 0) fields.push([]);
            cur().push({ s: a, q: 1 });
          });
          continue;
        }
        value = this.getVar(p.v);
      } else if ('sub' in p) {
        value = await this.capture(p.sub, sc);
      } else {
        value = String(this.arith(p.ar));
      }
      if (p.q || !splitAndGlob) {
        cur().push({ s: value, q: 1 });
      } else {
        value.split(/[ \t\n]+/).forEach((piece, k) => {
          if (k > 0) fields.push([]);
          if (piece) cur().push({ s: piece, q: 0 });
        });
      }
    }
    const out = [];
    for (const segs of fields) {
      if (!segs.length) continue;
      const text = segs.map((s) => s.s).join('');
      if (splitAndGlob && segs.some((s) => !s.q && /[*?[]/.test(s.s))) {
        const matches = this.glob(segs);
        if (matches.length) {
          out.push(...matches);
          continue;
        }
      }
      out.push(text);
    }
    return out;
  }

  glob(segs) {
    // characters with a flag: does this one act as a wildcard?
    const chars = [];
    for (const seg of segs) for (const c of seg.s) chars.push({ c, live: !seg.q });
    const comps = [[]];
    for (const ch of chars) {
      if (ch.c === '/') comps.push([]);
      else comps[comps.length - 1].push(ch);
    }
    const absolute = chars.length && chars[0].c === '/';
    const dirsOnly = chars.length && chars[chars.length - 1].c === '/';
    let bases = [absolute ? '/' : ''];
    const add = (base, name) => (base === '' ? name : base === '/' ? '/' + name : base + '/' + name);

    for (const comp of comps) {
      if (!comp.length) continue;
      const literal = comp.map((ch) => ch.c).join('');
      if (!comp.some((ch) => ch.live && '*?['.includes(ch.c))) {
        bases = bases.map((b) => add(b, literal)).filter((p) => this.fs.exists(this.fs.resolve(p, this.cwd)));
        continue;
      }
      const re = globRegex(comp);
      const showHidden = comp[0].c === '.';
      const next = [];
      for (const base of bases) {
        const node = this.fs.peek(this.fs.resolve(base || '.', this.cwd));
        if (!node || node.t !== 'd') continue;
        for (const name of Object.keys(node.c).sort(compareNames)) {
          if (name.startsWith('.') && !showHidden) continue;
          if (re.test(name)) next.push(add(base, name));
        }
      }
      bases = next;
    }
    if (dirsOnly) {
      bases = bases.filter((p) => this.fs.isDir(this.fs.resolve(p, this.cwd))).map((p) => p + '/');
    }
    return bases.filter((p) => p !== '' && p !== '/');
  }

  arith(expr) {
    const src = expr.replace(/\$\{?(\w+)\}?/g, '$1');
    const toks = src.match(/\d+|[A-Za-z_]\w*|\*\*|<=|>=|==|!=|&&|\|\||[-+*/%()<>!]/g) || [];
    if (toks.join('') !== src.replace(/\s+/g, '')) {
      throw new CmdError(`${expr.trim()}: syntax error in expression`);
    }
    let p = 0;
    const bad = () => new CmdError(`${expr.trim()}: syntax error in expression`);
    const prim = () => {
      const tok = toks[p++];
      if (tok === undefined) throw bad();
      if (tok === '(') {
        const v = or();
        if (toks[p++] !== ')') throw bad();
        return v;
      }
      if (tok === '-') return -prim();
      if (tok === '+') return prim();
      if (tok === '!') return prim() ? 0 : 1;
      if (/^\d/.test(tok)) return parseInt(tok, 10);
      if (/^[A-Za-z_]/.test(tok)) {
        const v = parseInt(this.getVar(tok), 10);
        return Number.isNaN(v) ? 0 : v;
      }
      throw bad();
    };
    const pow = () => {
      const v = prim();
      if (toks[p] === '**') {
        p++;
        return v ** pow();
      }
      return v;
    };
    const mul = () => {
      let v = pow();
      while (['*', '/', '%'].includes(toks[p])) {
        const o = toks[p++];
        const r = pow();
        if (o === '*') v *= r;
        else if (r === 0) throw new CmdError(`${expr.trim()}: division by 0`);
        else v = o === '/' ? Math.trunc(v / r) : v % r;
      }
      return v;
    };
    const add = () => {
      let v = mul();
      while (toks[p] === '+' || toks[p] === '-') v = toks[p++] === '+' ? v + mul() : v - mul();
      return v;
    };
    const cmp = () => {
      let v = add();
      while (['<', '>', '<=', '>='].includes(toks[p])) {
        const o = toks[p++];
        const r = add();
        v = (o === '<' ? v < r : o === '>' ? v > r : o === '<=' ? v <= r : v >= r) ? 1 : 0;
      }
      return v;
    };
    const eq = () => {
      let v = cmp();
      while (toks[p] === '==' || toks[p] === '!=') {
        const o = toks[p++];
        const r = cmp();
        v = (o === '==') === (v === r) ? 1 : 0;
      }
      return v;
    };
    const and = () => {
      let v = eq();
      while (toks[p] === '&&') {
        p++;
        const r = eq();
        v = v && r ? 1 : 0;
      }
      return v;
    };
    function or() {
      let v = and();
      while (toks[p] === '||') {
        p++;
        const r = and();
        v = v || r ? 1 : 0;
      }
      return v;
    }
    if (!toks.length) return 0;
    const result = or();
    if (p < toks.length) throw bad();
    return result;
  }
}

function globRegex(comp) {
  let re = '^';
  for (let i = 0; i < comp.length; i++) {
    const { c, live } = comp[i];
    if (live && c === '*') re += '.*';
    else if (live && c === '?') re += '.';
    else if (live && c === '[') {
      let j = i + 1;
      while (j < comp.length && !(comp[j].live && comp[j].c === ']' && j > i + 1)) j++;
      if (j >= comp.length) {
        re += '\\[';
        continue;
      }
      let cls = comp.slice(i + 1, j).map((ch) => ch.c).join('');
      const negate = cls[0] === '!' || cls[0] === '^';
      if (negate) cls = cls.slice(1);
      re += '[' + (negate ? '^' : '') + cls.replace(/[\\\]^]/g, '\\$&') + ']';
      i = j;
    } else {
      re += c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(re + '$');
}
