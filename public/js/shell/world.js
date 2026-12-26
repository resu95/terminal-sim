// Builds the simulated computer: system folders plus a home folder with a few files.

import { Vfs, mkdir, mkfile, dirname, basename } from './vfs.js';
import { Shell } from './shell.js';
import { COMMANDS } from './commands/index.js';
import { BUILTINS } from './commands/sys.js';

const DAY = 86400000;
const IN_BIN = ['ls', 'cat', 'cp', 'mv', 'rm', 'mkdir', 'rmdir', 'touch', 'grep', 'sleep', 'ps', 'date', 'chmod', 'chown', 'bash', 'sh', 'nano', 'sed', 'uname', 'hostname', 'df'];
const NOT_INSTALLED = ['vi', 'vim', 'emacs', 'curl', 'wget', 'ping', 'ssh', 'scp', 'apt', 'apt-get', 'brew', 'python', 'python3', 'node', 'npm', 'pip', 'docker', 'open', 'xdg-open', 'su', 'awk', 'tar', 'zip', 'unzip', 'alias', 'unalias', 'zsh', 'pico', 'egrep', 'logout', 'cowsay', 'yes'];

// Small tool the lessons use to prepare files.
export class Builder {
  constructor(fs, home, user, now) {
    this.fs = fs;
    this.home = home;
    this.user = user;
    this.now = now;
  }

  path(p) {
    if (p === '~') return this.home;
    if (p.startsWith('~/')) return this.home + p.slice(1);
    return p.startsWith('/') ? p : this.home + '/' + p;
  }

  // opts: { mode, owner, daysAgo }
  dir(p, opts = {}) {
    const abs = this.path(p);
    const inHome = abs === this.home || abs.startsWith(this.home + '/');
    // folders created on the way get the same owner and date
    const fresh = [];
    let path = abs;
    while (path !== '/' && !this.fs.exists(path)) {
      fresh.push(path);
      path = dirname(path);
    }
    this.fs.mkdir(abs, 'root', true);
    for (const made of [...fresh, abs]) {
      const node = this.fs.peek(made);
      node.o = opts.owner || (inHome ? this.user : 'root');
      node.mt = this.now - (opts.daysAgo ?? (inHome ? 3 : 30)) * DAY;
    }
    if (opts.mode != null) this.fs.peek(abs).m = opts.mode;
    return this;
  }

  // opts: { mode, owner, daysAgo, bin, size }
  file(p, content = '', opts = {}) {
    const abs = this.path(p);
    const parent = dirname(abs);
    if (!this.fs.exists(parent)) this.dir(parent);
    const inHome = abs.startsWith(this.home);
    const node = mkfile(content, opts.owner || (inHome ? this.user : 'root'), opts.mode ?? 0o644, this.now - (opts.daysAgo ?? (inHome ? 2 : 30)) * DAY);
    if (opts.bin) node.bin = true;
    if (opts.size != null) node.sz = opts.size;
    this.fs.peek(parent).c[basename(abs)] = node;
    return this;
  }

  remove(p) {
    const abs = this.path(p);
    if (this.fs.exists(abs)) this.fs.remove(abs, 'root', true);
    return this;
  }
}

function systemFolders(fs, now) {
  const old = now - 200 * DAY;
  const d = (path, mode = 0o755) => {
    fs.mkdir(path, 'root', true);
    const node = fs.peek(path);
    node.m = mode;
    node.mt = old;
  };
  ['/bin', '/usr/bin', '/usr/local/bin', '/etc', '/home', '/var/log', '/dev', '/root', '/opt'].forEach((p) => d(p));
  d('/tmp', 0o777);
  fs.peek('/root').m = 0o700;
  for (const p of ['/usr', '/usr/local', '/var']) fs.peek(p).mt = old;
  for (const name of Object.keys(COMMANDS)) {
    if (BUILTINS.has(name) || NOT_INSTALLED.includes(name)) continue;
    const node = mkfile('', 'root', 0o755, old);
    node.bin = true;
    node.sz = 20000 + ((name.length * 7919) % 90000);
    fs.peek(IN_BIN.includes(name) ? '/bin' : '/usr/bin').c[name] = node;
  }
  fs.peek('/dev').c.null = mkfile('', 'root', 0o666, old);
}

// Everything a fresh machine has. `t(de, en)` picks the language for file contents.
export function baseWorld(lang = 'de') {
  const fs = new Vfs(mkdir('root', 0o755, 0));
  const now = fs.clock();
  fs.root.mt = now - 200 * DAY;
  systemFolders(fs, now);
  const user = 'gast';
  const home = '/home/gast';
  const b = new Builder(fs, home, user, now);
  const t = (de, en) => (lang === 'de' ? de : en);

  b.file('/etc/hostname', 'clav\n');
  b.file('/etc/hosts', '127.0.0.1\tlocalhost\n127.0.1.1\tclav\n');
  b.file('/etc/passwd', 'root:x:0:0:root:/root:/bin/bash\ngast:x:1000:1000:Gast:/home/gast:/bin/bash\n');
  b.file('/etc/shadow', 'root:$6$Qx9...:19700:0:99999:7:::\ngast:$6$Lm2...:19700:0:99999:7:::\n', { mode: 0o600 });
  b.file('/etc/os-release', 'NAME="Clav Linux"\nVERSION="1.0 (Simulation)"\nID=clav\n');
  b.file('/var/log/system.log', [
    'Dec 26 08:02:11 clav systemd[1]: Started Session 1.',
    'Dec 26 08:02:14 clav sshd[212]: Server listening on 0.0.0.0 port 22.',
    'Dec 26 08:15:40 clav cron[305]: (root) CMD (run-parts /etc/cron.hourly)',
    'Dec 26 09:15:02 clav login[4100]: session opened for user gast',
    '',
  ].join('\n'));

  b.dir('~', { daysAgo: 1 });
  b.file('~/.bashrc', t(
    '# Einstellungen für deine Shell. Diese Datei wird bei jedem Start gelesen.\nexport EDITOR=nano\n',
    '# Settings for your shell. This file is read on every start.\nexport EDITOR=nano\n',
  ), { daysAgo: 40 });
  b.file('~/.profile', '# ~/.profile\n', { daysAgo: 40 });
  b.dir('~/Desktop', { daysAgo: 9 });
  b.dir('~/Documents', { daysAgo: 2 });
  b.file('~/Documents/notes.txt', t(
    'Notizen\n=======\n- Terminal lernen\n- Jeden Tag zehn Minuten üben\n- Nichts kann kaputtgehen, es ist eine Simulation\n',
    'Notes\n=====\n- Learn the terminal\n- Practise ten minutes every day\n- Nothing can break, it is a simulation\n',
  ));
  b.file('~/Documents/todo.txt', t(
    'Einkaufen: Brot, Käse, Äpfel\nVelo flicken\nGrossmutter anrufen\n',
    'Shopping: bread, cheese, apples\nFix the bike\nCall grandma\n',
  ), { daysAgo: 5 });
  b.dir('~/Documents/recipes', { daysAgo: 12 });
  b.file('~/Documents/recipes/pancakes.txt', t(
    'Pfannkuchen\n\n200 g Mehl\n3 Eier\n4 dl Milch\n1 Prise Salz\n\nAlles verrühren, 30 Minuten ruhen lassen, dünn ausbacken.\n',
    'Pancakes\n\n200 g flour\n3 eggs\n400 ml milk\n1 pinch of salt\n\nMix everything, rest for 30 minutes, fry thin.\n',
  ), { daysAgo: 12 });
  b.file('~/Documents/recipes/risotto.txt', t(
    'Risotto\n\n300 g Risottoreis\n1 Zwiebel\n1 dl Weisswein\n1 l Bouillon\n50 g Sbrinz\n\nZwiebel andünsten, Reis dazu, mit Wein ablöschen, Bouillon nach und nach zugeben.\n',
    'Risotto\n\n300 g risotto rice\n1 onion\n100 ml white wine\n1 l stock\n50 g hard cheese\n\nSweat the onion, add rice, deglaze with wine, add the stock little by little.\n',
  ), { daysAgo: 20 });
  b.dir('~/Downloads', { daysAgo: 1 });
  b.file('~/Downloads/holiday.jpg', '', { bin: true, size: 2457600, daysAgo: 6 });
  b.file('~/Downloads/invoice.pdf', '', { bin: true, size: 184320, daysAgo: 4 });
  b.dir('~/Pictures', { daysAgo: 30 });
  b.dir('~/projects/website', { daysAgo: 15 });
  b.file('~/projects/website/index.html', '<!doctype html>\n<html>\n  <head><title>Hallo</title></head>\n  <body>\n    <h1>Hallo Welt</h1>\n  </body>\n</html>\n', { daysAgo: 15 });
  b.file('~/projects/website/style.css', 'body {\n  font-family: sans-serif;\n}\n', { daysAgo: 15 });
  return { fs, home, user, builder: b, t };
}

// A shell on a fresh machine, with the builder and the language picker for lesson setup.
export function freshShell({ io, lang = 'de' } = {}) {
  const world = baseWorld(lang);
  const sh = new Shell({ fs: world.fs, io, lang, user: world.user, home: world.home });
  return { sh, b: world.builder, t: world.t };
}

export function makeShell({ io, lang = 'de', setup } = {}) {
  const { sh, b, t } = freshShell({ io, lang });
  if (setup) setup(b, t, sh);
  return sh;
}

// Swallows all output and answers no questions. Used while a lesson prepares its files.
export const silentIo = {
  columns: 80,
  write() {},
  clear() {},
  tick: async () => {},
  sleep: async () => {},
  readLine: async () => null,
  pager: async () => {},
  edit: async () => {},
};

// A shell from a saved state.
export function loadShell({ io, lang = 'de', data }) {
  const fs = new Vfs(data.root);
  const sh = new Shell({ fs, io, lang });
  sh.restore(data);
  return sh;
}
