// Commands that look at or change files and folders.

import { FsError, sizeOf, modeString, join, basename, dirname, compareNames, can, PERM } from '../vfs.js';
import { parseOpts, paint, lsDate, humanSize, columns, stripSgr } from './util.js';

function colorName(ctx, node, name) {
  if (node.t === 'd') return paint(ctx.tty, 'blue', name);
  if (node.m & 0o111) return paint(ctx.tty, 'green', name);
  return name;
}

function longLine(ctx, node, name, o, widths) {
  const size = o.h ? humanSize(sizeOf(node)) : String(sizeOf(node));
  const links = node.t === 'd' ? 2 + Object.values(node.c).filter((n) => n.t === 'd').length : 1;
  return [
    modeString(node),
    String(links).padStart(widths.links),
    node.o.padEnd(widths.owner),
    node.o.padEnd(widths.owner),
    size.padStart(widths.size),
    lsDate(node.mt, ctx.fs.clock()),
    colorName(ctx, node, name),
  ].join(' ');
}

function ls(ctx) {
  const { o, rest, bad } = parseOpts(ctx.args, 'laAhR1trdFS');
  if (bad) return ctx.fail(`invalid option -- '${bad}'`, 2);
  const targets = rest.length ? rest : ['.'];
  const fs = ctx.fs;
  let status = 0;
  const files = [];
  const dirs = [];

  for (const t of targets) {
    const abs = ctx.abs(t);
    try {
      const node = fs.get(abs, ctx.user);
      if (node.t === 'd' && !o.d) dirs.push({ label: t, abs, node });
      else files.push({ name: t, node });
    } catch (e) {
      if (!(e instanceof FsError)) throw e;
      ctx.err(`ls: cannot access '${t}': ${e.message}\n`);
      status = 2;
    }
  }

  const order = (entries) => {
    const list = [...entries];
    if (o.t) list.sort((a, b) => b.node.mt - a.node.mt || compareNames(a.name, b.name));
    else if (o.S) list.sort((a, b) => sizeOf(b.node) - sizeOf(a.node) || compareNames(a.name, b.name));
    else list.sort((a, b) => compareNames(a.name, b.name));
    if (o.r) list.reverse();
    return list;
  };

  const print = (entries, withTotal) => {
    const list = order(entries);
    const label = (e) => colorName(ctx, e.node, e.name) + (o.F && e.node.t === 'd' ? '/' : '');
    if (o.l) {
      if (withTotal) ctx.puts(`total ${list.reduce((n, e) => n + Math.ceil(sizeOf(e.node) / 1024) * (e.node.t === 'd' ? 1 : 1), 0)}`);
      const widths = {
        links: Math.max(1, ...list.map((e) => String(e.node.t === 'd' ? 2 + Object.values(e.node.c).filter((n) => n.t === 'd').length : 1).length)),
        owner: Math.max(1, ...list.map((e) => e.node.o.length)),
        size: Math.max(1, ...list.map((e) => (o.h ? humanSize(sizeOf(e.node)) : String(sizeOf(e.node))).length)),
      };
      for (const e of list) ctx.puts(longLine(ctx, e.node, e.name, o, widths) + (o.F && e.node.t === 'd' ? '/' : ''));
    } else if (o['1'] || !ctx.tty) {
      for (const e of list) ctx.puts(label(e));
    } else {
      ctx.out(columns(list.map(label), ctx.io.columns || 80, (s) => stripSgr(s).length));
    }
  };

  if (files.length) print(files, false);

  const showDir = (d, header) => {
    let names;
    try {
      names = fs.list(d.abs, ctx.user);
    } catch (e) {
      if (!(e instanceof FsError)) throw e;
      ctx.err(`ls: cannot open directory '${d.label}': ${e.message}\n`);
      status = 2;
      return;
    }
    if (header) ctx.puts(`${d.label}:`);
    const entries = [];
    if (o.a) {
      entries.push({ name: '.', node: d.node });
      entries.push({ name: '..', node: fs.peek(dirname(d.abs)) });
    }
    for (const name of names) {
      if (name.startsWith('.') && !o.a && !o.A) continue;
      entries.push({ name, node: d.node.c[name] });
    }
    print(entries, true);
    if (o.R) {
      for (const e of order(entries)) {
        if (e.node.t !== 'd' || e.name === '.' || e.name === '..') continue;
        ctx.puts('');
        showDir({ label: d.label.replace(/\/$/, '') + '/' + e.name, abs: join(d.abs, e.name), node: e.node }, true);
      }
    }
  };

  dirs.sort((a, b) => compareNames(a.label, b.label));
  dirs.forEach((d, i) => {
    if (i > 0 || files.length) ctx.puts('');
    showDir(d, dirs.length + files.length > 1 || !!o.R);
  });
  return status;
}

function pwd(ctx) {
  ctx.puts(ctx.sh.cwd);
}

function cd(ctx) {
  const args = ctx.args.filter((a) => a !== '--');
  if (args.length > 1) {
    ctx.err('bash: cd: too many arguments\n');
    return 1;
  }
  let target = args[0];
  let announce = false;
  if (target === undefined) target = ctx.sh.home;
  else if (target === '-') {
    target = ctx.sh.vars.OLDPWD || ctx.sh.cwd;
    announce = true;
  }
  const abs = ctx.abs(target);
  try {
    const node = ctx.fs.get(abs, ctx.user);
    if (node.t !== 'd') throw new FsError('ENOTDIR', abs);
    if (!can(node, ctx.user, PERM.X)) throw new FsError('EACCES', abs);
  } catch (e) {
    if (!(e instanceof FsError)) throw e;
    ctx.err(`bash: cd: ${target}: ${e.message}\n`);
    return 1;
  }
  ctx.sh.chdir(abs);
  if (announce) ctx.puts(abs);
  return 0;
}

function mkdirCmd(ctx) {
  const { o, rest } = parseOpts(ctx.args, 'pv');
  if (!rest.length) return ctx.fail('missing operand');
  let status = 0;
  for (const t of rest) {
    try {
      ctx.fs.mkdir(ctx.abs(t), ctx.user, !!o.p);
      if (o.v) ctx.puts(`mkdir: created directory '${t}'`);
    } catch (e) {
      if (!(e instanceof FsError)) throw e;
      ctx.err(`mkdir: cannot create directory '${t}': ${e.message}\n`);
      status = 1;
    }
  }
  return status;
}

function rmdir(ctx) {
  const { rest } = parseOpts(ctx.args, 'p');
  if (!rest.length) return ctx.fail('missing operand');
  let status = 0;
  for (const t of rest) {
    try {
      const abs = ctx.abs(t);
      const node = ctx.fs.get(abs, ctx.user);
      if (node.t !== 'd') throw new FsError('ENOTDIR', abs);
      ctx.fs.remove(abs, ctx.user, false);
    } catch (e) {
      if (!(e instanceof FsError)) throw e;
      ctx.err(`rmdir: failed to remove '${t}': ${e.message}\n`);
      status = 1;
    }
  }
  return status;
}

function touch(ctx) {
  const { rest } = parseOpts(ctx.args, 'acm');
  if (!rest.length) return ctx.fail('missing file operand');
  let status = 0;
  for (const t of rest) {
    try {
      ctx.fs.touch(ctx.abs(t), ctx.user);
    } catch (e) {
      if (!(e instanceof FsError)) throw e;
      ctx.err(`touch: cannot touch '${t}': ${e.message}\n`);
      status = 1;
    }
  }
  return status;
}

// Where does "src" end up when the target is "dst"? Inside it, if dst is a folder.
function landing(ctx, src, dst) {
  const abs = ctx.abs(dst);
  return ctx.fs.isDir(abs) ? join(abs, basename(ctx.abs(src))) : abs;
}

function cp(ctx) {
  const { o, rest, bad } = parseOpts(ctx.args, 'rRvfipa');
  if (bad) return ctx.fail(`invalid option -- '${bad}'`);
  if (!rest.length) return ctx.fail('missing file operand');
  if (rest.length === 1) return ctx.fail(`missing destination file operand after '${rest[0]}'`);
  const dst = rest[rest.length - 1];
  const sources = rest.slice(0, -1);
  if (sources.length > 1 && !ctx.fs.isDir(ctx.abs(dst))) return ctx.fail(`target '${dst}' is not a directory`);
  let status = 0;
  for (const src of sources) {
    try {
      const node = ctx.fs.get(ctx.abs(src), ctx.user);
      if (node.t === 'd' && !(o.r || o.R || o.a)) {
        ctx.err(`cp: -r not specified; omitting directory '${src}'\n`);
        status = 1;
        continue;
      }
      const to = landing(ctx, src, dst);
      if (to === ctx.abs(src)) {
        ctx.err(`cp: '${src}' and '${dst}' are the same file\n`);
        status = 1;
        continue;
      }
      ctx.fs.copy(ctx.abs(src), to, ctx.user);
      if (o.v) ctx.puts(`'${src}' -> '${ctx.sh.tildePath(to)}'`);
    } catch (e) {
      if (!(e instanceof FsError)) throw e;
      const what = e.code === 'EINVAL' ? `cannot copy a directory, '${src}', into itself` : `cannot ${e.path === ctx.abs(src) ? 'stat' : 'create regular file'} '${e.path === ctx.abs(src) ? src : dst}': ${e.message}`;
      ctx.err(`cp: ${what}\n`);
      status = 1;
    }
  }
  return status;
}

function mv(ctx) {
  const { o, rest, bad } = parseOpts(ctx.args, 'vfin');
  if (bad) return ctx.fail(`invalid option -- '${bad}'`);
  if (!rest.length) return ctx.fail('missing file operand');
  if (rest.length === 1) return ctx.fail(`missing destination file operand after '${rest[0]}'`);
  const dst = rest[rest.length - 1];
  const sources = rest.slice(0, -1);
  if (sources.length > 1 && !ctx.fs.isDir(ctx.abs(dst))) return ctx.fail(`target '${dst}' is not a directory`);
  let status = 0;
  for (const src of sources) {
    try {
      ctx.fs.get(ctx.abs(src), ctx.user);
      const to = landing(ctx, src, dst);
      const was = ctx.abs(src);
      ctx.fs.move(was, to, ctx.user);
      if (ctx.sh.cwd === was || ctx.sh.cwd.startsWith(was + '/')) ctx.sh.chdir(to + ctx.sh.cwd.slice(was.length));
      if (o.v) ctx.puts(`renamed '${src}' -> '${ctx.sh.tildePath(to)}'`);
    } catch (e) {
      if (!(e instanceof FsError)) throw e;
      const what = e.code === 'EINVAL'
        ? `cannot move '${src}' to a subdirectory of itself`
        : e.path === ctx.abs(src) ? `cannot stat '${src}': ${e.message}` : `cannot move '${src}' to '${dst}': ${e.message}`;
      ctx.err(`mv: ${what}\n`);
      status = 1;
    }
  }
  return status;
}

function rm(ctx) {
  const { o, rest, bad } = parseOpts(ctx.args, 'rRfvi');
  if (bad) return ctx.fail(`invalid option -- '${bad}'`);
  if (!rest.length) return o.f ? 0 : ctx.fail('missing operand');
  const recursive = o.r || o.R;
  let status = 0;
  for (const t of rest) {
    const abs = ctx.abs(t);
    if (abs === '/') {
      ctx.err("rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe\n");
      status = 1;
      continue;
    }
    try {
      const node = ctx.fs.get(abs, ctx.user);
      if (node.t === 'd' && !recursive) throw new FsError('EISDIR', abs);
      ctx.fs.remove(abs, ctx.user, true);
      if (o.v) ctx.puts(`removed '${t}'`);
    } catch (e) {
      if (!(e instanceof FsError)) throw e;
      if (o.f && e.code === 'ENOENT') continue;
      ctx.err(`rm: cannot remove '${t}': ${e.message}\n`);
      status = 1;
    }
  }
  if (!ctx.fs.isDir(ctx.sh.cwd)) {
    // the folder we stood in is gone; a real shell would be confused, we step up
    let dir = ctx.sh.cwd;
    while (!ctx.fs.isDir(dir)) dir = dirname(dir);
    ctx.sh.chdir(dir);
  }
  return status;
}

export function binaryNoise(node) {
  return `\ufffd\ufffd\ufffd\u0010JFIF\ufffd\u0001\ufffd\ufffd\u0000C\ufffd\ufffd… (${humanSize(sizeOf(node))})`;
}

async function cat(ctx) {
  const { o, rest, bad } = parseOpts(ctx.args, 'nbsAET');
  if (bad) return ctx.fail(`invalid option -- '${bad}'`);
  let status = 0;
  let no = 1;
  const emit = (text) => {
    if (!o.n) return ctx.out(text);
    const parts = text.split('\n');
    const tail = parts.pop();
    ctx.out(parts.map((l) => `${String(no++).padStart(6)}\t${l}\n`).join('') + (tail ? `${String(no++).padStart(6)}\t${tail}` : ''));
  };
  if (!rest.length || (rest.length === 1 && rest[0] === '-')) {
    if (ctx.sc.stdin) emit(await ctx.input());
    else {
      for (;;) {
        const line = await ctx.readLine();
        if (line === null) break;
        emit(line + '\n');
      }
    }
    return 0;
  }
  for (const t of rest) {
    try {
      const abs = ctx.abs(t);
      const node = ctx.fs.get(abs, ctx.user);
      if (node.t === 'f' && node.bin) {
        ctx.fs.read(abs, ctx.user);
        ctx.puts(binaryNoise(node));
        if (ctx.tty) ctx.note('Simulation: Das ist eine Binärdatei, kein Text.', 'Simulation: this is a binary file, not text.');
        continue;
      }
      emit(ctx.fs.read(abs, ctx.user));
    } catch (e) {
      if (!(e instanceof FsError)) throw e;
      ctx.err(`cat: ${t}: ${e.message}\n`);
      status = 1;
    }
  }
  return status;
}

function tree(ctx) {
  const { o, rest } = parseOpts(ctx.args, 'ad', 'L');
  const top = rest[0] || '.';
  const abs = ctx.abs(top);
  const node = ctx.fs.peek(abs);
  if (!node || node.t !== 'd') {
    ctx.puts(`${top}  [error opening dir]`);
    return 2;
  }
  const maxDepth = o.L ? Number(o.L) : Infinity;
  let dirs = 0;
  let files = 0;
  ctx.puts(paint(ctx.tty, 'blue', top));
  const walk = (dir, prefix, depth) => {
    if (depth > maxDepth) return;
    const names = Object.keys(dir.c).sort(compareNames).filter((n) => (o.a || !n.startsWith('.')) && (!o.d || dir.c[n].t === 'd'));
    names.forEach((name, i) => {
      const child = dir.c[name];
      const last = i === names.length - 1;
      ctx.puts(prefix + (last ? '└── ' : '├── ') + colorName(ctx, child, name));
      if (child.t === 'd') {
        dirs++;
        walk(child, prefix + (last ? '    ' : '│   '), depth + 1);
      } else files++;
    });
  };
  walk(node, '', 1);
  ctx.puts('');
  ctx.puts(`${dirs} director${dirs === 1 ? 'y' : 'ies'}, ${files} file${files === 1 ? '' : 's'}`);
  return 0;
}

function fileCmd(ctx) {
  if (!ctx.args.length) return ctx.fail('missing file operand');
  for (const t of ctx.args) {
    const node = ctx.fs.peek(ctx.abs(t));
    let kind;
    if (!node) kind = `cannot open \`${t}' (No such file or directory)`;
    else if (node.t === 'd') kind = 'directory';
    else if (/\.(jpe?g)$/i.test(t)) kind = 'JPEG image data';
    else if (/\.png$/i.test(t)) kind = 'PNG image data';
    else if (/\.pdf$/i.test(t)) kind = 'PDF document';
    else if (/\.mp3$/i.test(t)) kind = 'Audio file with ID3';
    else if (/\.zip$/i.test(t)) kind = 'Zip archive data';
    else if (node.bin) kind = 'ELF 64-bit LSB executable';
    else if (node.d === '') kind = 'empty';
    else if (node.d.startsWith('#!')) kind = `${/python/.test(node.d.split('\n')[0]) ? 'Python' : 'Bourne-Again shell'} script, UTF-8 text executable`;
    else if (/\.html?$/i.test(t)) kind = 'HTML document, UTF-8 text';
    else kind = /[^\x00-\x7f]/.test(node.d) ? 'UTF-8 text' : 'ASCII text';
    ctx.puts(`${t}: ${kind}`);
  }
  return 0;
}

function stat(ctx) {
  if (!ctx.args.length) return ctx.fail('missing operand');
  let status = 0;
  for (const t of ctx.args) {
    try {
      const node = ctx.fs.get(ctx.abs(t), ctx.user);
      const d = new Date(node.mt);
      ctx.puts(`  File: ${t}`);
      ctx.puts(`  Size: ${sizeOf(node)}\t${node.t === 'd' ? 'directory' : node.d === '' ? 'regular empty file' : 'regular file'}`);
      ctx.puts(`Access: (0${node.m.toString(8)}/${modeString(node)})  Uid: ${node.o}  Gid: ${node.o}`);
      ctx.puts(`Modify: ${d.toISOString().replace('T', ' ').replace('Z', '')}`);
    } catch (e) {
      if (!(e instanceof FsError)) throw e;
      ctx.err(`stat: cannot stat '${t}': ${e.message}\n`);
      status = 1;
    }
  }
  return status;
}

function treeSize(node) {
  if (node.t === 'f') return sizeOf(node);
  return 4096 + Object.values(node.c).reduce((n, c) => n + treeSize(c), 0);
}

function du(ctx) {
  const { o, rest } = parseOpts(ctx.args, 'shac');
  const targets = rest.length ? rest : ['.'];
  let status = 0;
  const fmt = (n) => (o.h ? humanSize(n) : String(Math.ceil(n / 1024)));
  for (const t of targets) {
    const abs = ctx.abs(t);
    const node = ctx.fs.peek(abs);
    if (!node) {
      ctx.err(`du: cannot access '${t}': No such file or directory\n`);
      status = 1;
      continue;
    }
    if (!o.s && node.t === 'd') {
      const walk = (n, label) => {
        for (const name of Object.keys(n.c).sort(compareNames)) {
          const child = n.c[name];
          if (child.t === 'd') walk(child, label.replace(/\/$/, '') + '/' + name);
          else if (o.a) ctx.puts(`${fmt(sizeOf(child))}\t${label.replace(/\/$/, '')}/${name}`);
        }
        ctx.puts(`${fmt(treeSize(n))}\t${label}`);
      };
      walk(node, t);
    } else {
      ctx.puts(`${fmt(treeSize(node))}\t${t}`);
    }
  }
  return status;
}

function df(ctx) {
  const used = treeSize(ctx.fs.root);
  const total = 20 * 1024 ** 3;
  const base = 6.2 * 1024 ** 3 + used;
  const h = ctx.args.some((a) => /^-.*h/.test(a));
  const f = (n) => (h ? humanSize(n) : String(Math.round(n / 1024)));
  ctx.puts(`Filesystem      ${h ? 'Size  Used Avail' : '1K-blocks    Used Available'} Use% Mounted on`);
  ctx.puts(`/dev/sda1       ${f(total).padStart(h ? 4 : 9)} ${f(base).padStart(h ? 5 : 7)} ${f(total - base).padStart(h ? 5 : 9)} ${String(Math.round((base / total) * 100)).padStart(3)}% /`);
  return 0;
}

// "755", "u+x", "go-w", "a=r", "+x" ...
export function applyMode(current, spec, isDir) {
  if (/^[0-7]{3,4}$/.test(spec)) return parseInt(spec, 8) & 0o777;
  let mode = current;
  for (const clause of spec.split(',')) {
    const m = /^([ugoa]*)([+\-=])([rwxX]*)$/.exec(clause);
    if (!m) return null;
    const who = m[1] === '' || m[1].includes('a') ? 'ugo' : m[1];
    let bits = 0;
    for (const c of m[3]) {
      if (c === 'r') bits |= 4;
      else if (c === 'w') bits |= 2;
      else if (c === 'x' || (c === 'X' && (isDir || current & 0o111))) bits |= 1;
    }
    for (const w of who) {
      const shift = w === 'u' ? 6 : w === 'g' ? 3 : 0;
      if (m[2] === '+') mode |= bits << shift;
      else if (m[2] === '-') mode &= ~(bits << shift);
      else mode = (mode & ~(7 << shift)) | (bits << shift);
    }
  }
  return mode & 0o777;
}

function chmod(ctx) {
  // a mode like "-x" looks like an option, so only -R and -v are picked out by hand
  const args = ctx.args.filter((a) => !/^-[Rvc]+$/.test(a));
  const recursive = ctx.args.some((a) => /^-[vc]*R/.test(a));
  if (args.length < 2) return ctx.fail(args.length ? `missing operand after '${args[0]}'` : 'missing operand');
  const [spec, ...targets] = args;
  let status = 0;
  for (const t of targets) {
    const abs = ctx.abs(t);
    try {
      const apply = (path, node) => {
        const mode = applyMode(node.m, spec, node.t === 'd');
        if (mode === null) throw new Error('badmode');
        ctx.fs.chmod(path, mode, ctx.user);
      };
      const node = ctx.fs.get(abs, ctx.user);
      if (recursive) ctx.fs.walk(abs, (p, n) => apply(p, n));
      else apply(abs, node);
    } catch (e) {
      if (e.message === 'badmode') return ctx.fail(`invalid mode: '${spec}'`);
      if (!(e instanceof FsError)) throw e;
      ctx.err(`chmod: ${e.code === 'EPERM' ? `changing permissions of '${t}'` : `cannot access '${t}'`}: ${e.message}\n`);
      status = 1;
    }
  }
  return status;
}

function chown(ctx) {
  const { o, rest } = parseOpts(ctx.args, 'Rv');
  if (rest.length < 2) return ctx.fail('missing operand');
  const owner = rest[0].split(':')[0];
  let status = 0;
  for (const t of rest.slice(1)) {
    const abs = ctx.abs(t);
    try {
      const node = ctx.fs.get(abs, ctx.user);
      if (ctx.user !== 'root') throw new FsError('EPERM', abs);
      if (o.R) ctx.fs.walk(abs, (p, n) => { n.o = owner; });
      else node.o = owner;
    } catch (e) {
      if (!(e instanceof FsError)) throw e;
      ctx.err(`chown: ${e.code === 'EPERM' ? `changing ownership of '${t}'` : `cannot access '${t}'`}: ${e.message}\n`);
      status = 1;
    }
  }
  return status;
}

function wildcard(pattern, insensitive) {
  let re = '^';
  for (const c of pattern) {
    if (c === '*') re += '.*';
    else if (c === '?') re += '.';
    else re += c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(re + '$', insensitive ? 'i' : '');
}

function find(ctx) {
  const args = [...ctx.args];
  const starts = [];
  while (args.length && !args[0].startsWith('-') && args[0] !== '!' && args[0] !== '(') starts.push(args.shift());
  if (!starts.length) starts.push('.');
  const tests = [];
  let maxDepth = Infinity;
  let minDepth = 0;
  let del = false;
  let negate = false;
  while (args.length) {
    const a = args.shift();
    const wrap = (fn) => {
      tests.push(negate ? (...x) => !fn(...x) : fn);
      negate = false;
    };
    if (a === '-name' || a === '-iname') {
      const pat = args.shift();
      if (pat === undefined) return ctx.fail(`missing argument to \`${a}'`);
      const re = wildcard(pat, a === '-iname');
      wrap((path) => re.test(basename(path)));
    } else if (a === '-type') {
      const kind = args.shift();
      if (kind !== 'f' && kind !== 'd') return ctx.fail(`Unknown argument to -type: ${kind}`);
      wrap((path, node) => node.t === kind);
    } else if (a === '-maxdepth') maxDepth = Number(args.shift());
    else if (a === '-mindepth') minDepth = Number(args.shift());
    else if (a === '-empty') wrap((path, node) => (node.t === 'd' ? !Object.keys(node.c).length : sizeOf(node) === 0));
    else if (a === '-not' || a === '!') negate = true;
    else if (a === '-print' || a === '-a' || a === '-and') continue;
    else if (a === '-delete') del = true;
    else if (a === '-size') {
      const m = /^([+-]?)(\d+)([ckMG]?)$/.exec(args.shift() || '');
      if (!m) return ctx.fail('invalid argument to `-size\'');
      const unit = { '': 512, c: 1, k: 1024, M: 1024 ** 2, G: 1024 ** 3 }[m[3]];
      const want = Number(m[2]);
      wrap((path, node) => {
        const blocks = Math.ceil(sizeOf(node) / unit);
        return m[1] === '+' ? blocks > want : m[1] === '-' ? blocks < want : blocks === want;
      });
    } else return ctx.fail(`unknown predicate \`${a}'`);
  }
  let status = 0;
  for (const start of starts) {
    const abs = ctx.abs(start);
    if (!ctx.fs.exists(abs)) {
      ctx.err(`find: '${start}': No such file or directory\n`);
      status = 1;
      continue;
    }
    const hits = [];
    ctx.fs.walk(abs, (path, node, depth) => {
      if (depth > maxDepth) return false;
      const label = path === abs ? start : start.replace(/\/$/, '') + path.slice(abs.length);
      if (depth >= minDepth && tests.every((t) => t(path, node))) hits.push({ path, label });
      if (node.t === 'd' && !can(node, ctx.user, PERM.R)) {
        ctx.err(`find: '${label}': Permission denied\n`);
        status = 1;
        return false;
      }
      return true;
    });
    for (const hit of del ? hits.reverse() : hits) {
      if (!del) ctx.puts(hit.label);
      else if (hit.path !== abs) {
        try {
          ctx.fs.remove(hit.path, ctx.user, false);
        } catch (e) {
          ctx.err(`find: cannot delete '${hit.label}': ${e.message}\n`);
          status = 1;
        }
      }
    }
  }
  return status;
}

function ln(ctx) {
  ctx.note('Simulation: Verknüpfungen (ln) gibt es hier nicht.', 'Simulation: links (ln) are not available here.');
  return 1;
}

export const fileCommands = {
  ls, pwd, cd, mkdir: mkdirCmd, rmdir, touch, cp, mv, rm, cat, tree, file: fileCmd, stat, du, df, chmod, chown, find, ln,
};
