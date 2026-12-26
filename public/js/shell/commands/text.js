// Commands that read, filter and reshape text.

import { FsError, compareNames } from '../vfs.js';
import { CmdError } from '../errors.js';
import { parseOpts, lines, paint, unifiedHunks } from './util.js';
import { binaryNoise } from './files.js';

// Text of each operand, or of standard input when there are none.
async function sources(ctx, operands) {
  if (!operands.length) return [{ name: null, text: await ctx.input() }];
  const out = [];
  for (const t of operands) {
    if (t === '-') {
      out.push({ name: '-', text: await ctx.input() });
      continue;
    }
    try {
      const abs = ctx.abs(t);
      const node = ctx.fs.get(abs, ctx.user);
      const text = ctx.fs.read(abs, ctx.user);
      out.push({ name: t, text: node.bin ? binaryNoise(node) + '\n' : text });
    } catch (e) {
      if (!(e instanceof FsError)) throw e;
      ctx.err(`${ctx.name}: ${t}: ${e.message}\n`);
      out.push({ name: t, failed: true });
    }
  }
  return out;
}

function echo(ctx) {
  const args = [...ctx.args];
  let newline = true;
  let escapes = false;
  while (args.length && /^-[neE]+$/.test(args[0])) {
    const flag = args.shift();
    if (flag.includes('n')) newline = false;
    if (flag.includes('e')) escapes = true;
    if (flag.includes('E')) escapes = false;
  }
  let text = args.join(' ');
  if (escapes) text = unescape(text);
  ctx.out(text + (newline ? '\n' : ''));
}

function unescape(s) {
  return s.replace(/\\(n|t|\\|e|a|r|0)/g, (m, c) => ({ n: '\n', t: '\t', '\\': '\\', e: '\x1b', a: '', r: '\r', 0: '' })[c]);
}

function printf(ctx) {
  if (!ctx.args.length) return ctx.fail('usage: printf format [arguments]', 2);
  const [format, ...args] = ctx.args;
  let k = 0;
  const once = () => unescape(format).replace(/%(-?\d*)(?:\.(\d+))?([sdif%])/g, (m, width, prec, type) => {
    if (type === '%') return '%';
    const raw = args[k++] ?? '';
    let v;
    if (type === 's') v = raw;
    else if (type === 'f') v = (Number(raw) || 0).toFixed(prec === undefined ? 6 : Number(prec));
    else v = String(parseInt(raw, 10) || 0);
    const w = Number(width);
    if (!w) return v;
    return w < 0 ? v.padEnd(-w) : v.padStart(w);
  });
  let out = once();
  while (k < args.length && k > 0) out += once();
  ctx.out(out);
}

function headTail(isHead) {
  return async (ctx) => {
    let count = 10;
    let bytes = null;
    let fromStart = false;
    const operands = [];
    const args = [...ctx.args];
    while (args.length) {
      const a = args.shift();
      let m;
      if ((m = /^-(\d+)$/.exec(a))) count = Number(m[1]);
      else if (a === '-n' || a === '-c') {
        const v = args.shift();
        if (v === undefined || !/^[+-]?\d+$/.test(v)) return ctx.fail(`invalid number of ${a === '-n' ? 'lines' : 'bytes'}: '${v ?? ''}'`);
        if (a === '-c') bytes = Math.abs(Number(v));
        else {
          fromStart = !isHead && v.startsWith('+');
          count = Math.abs(Number(v));
        }
      } else if ((m = /^-n([+-]?\d+)$/.exec(a))) {
        fromStart = !isHead && m[1].startsWith('+');
        count = Math.abs(Number(m[1]));
      } else if (a === '-q' || a === '-f') continue;
      else if (a.startsWith('-') && a !== '-') return ctx.fail(`invalid option -- '${a.slice(1)}'`);
      else operands.push(a);
    }
    const srcs = await sources(ctx, operands);
    let status = 0;
    srcs.forEach((src, i) => {
      if (src.failed) {
        status = 1;
        return;
      }
      if (srcs.length > 1) ctx.out(`${i ? '\n' : ''}==> ${src.name} <==\n`);
      if (bytes !== null) {
        ctx.out(isHead ? src.text.slice(0, bytes) : src.text.slice(-bytes));
        return;
      }
      const ls = lines(src.text);
      const pick = isHead ? ls.slice(0, count) : fromStart ? ls.slice(count - 1) : count ? ls.slice(-count) : [];
      if (pick.length) ctx.out(pick.join('\n') + '\n');
    });
    return status;
  };
}

async function wc(ctx) {
  const { o, rest, bad } = parseOpts(ctx.args, 'lwcm');
  if (bad) return ctx.fail(`invalid option -- '${bad}'`);
  const all = !o.l && !o.w && !o.c && !o.m;
  const srcs = await sources(ctx, rest);
  const rows = [];
  let status = 0;
  for (const src of srcs) {
    if (src.failed) {
      status = 1;
      continue;
    }
    rows.push({
      name: src.name,
      l: (src.text.match(/\n/g) || []).length,
      w: (src.text.match(/\S+/g) || []).length,
      c: new TextEncoder().encode(src.text).length,
    });
  }
  if (rows.length > 1) rows.push({ name: 'total', l: sum(rows, 'l'), w: sum(rows, 'w'), c: sum(rows, 'c') });
  const cols = (r) => [all || o.l ? r.l : null, all || o.w ? r.w : null, all || o.c || o.m ? r.c : null].filter((v) => v !== null);
  const single = cols(rows[0] || { l: 0, w: 0, c: 0 }).length === 1 && rows.length === 1;
  const width = single ? 1 : Math.max(...rows.flatMap((r) => cols(r).map((v) => String(v).length)), rest.length ? 1 : 7);
  for (const r of rows) {
    ctx.puts(cols(r).map((v) => String(v).padStart(width)).join(' ') + (r.name ? ' ' + r.name : ''));
  }
  return status;
}

function sum(rows, key) {
  return rows.reduce((n, r) => n + r[key], 0);
}

async function sort(ctx) {
  const { o, rest, bad } = parseOpts(ctx.args, 'rnufhb', 'kt');
  if (bad) return ctx.fail(`invalid option -- '${bad}'`);
  const srcs = await sources(ctx, rest);
  if (srcs.some((s) => s.failed)) return 2;
  let ls = srcs.flatMap((s) => lines(s.text));
  const field = o.k ? Number(String(o.k).split(',')[0]) : 0;
  const key = (line) => {
    if (!field) return line;
    const parts = o.t ? line.split(o.t) : line.trim().split(/\s+/);
    return parts.slice(field - 1).join(o.t || ' ');
  };
  const num = (s) => {
    const m = /^\s*-?\d+(\.\d+)?/.exec(s);
    return m ? Number(m[0]) : 0;
  };
  const text = (a, b) => {
    const x = o.f ? a.toLowerCase() : a;
    const y = o.f ? b.toLowerCase() : b;
    return x < y ? -1 : x > y ? 1 : 0;
  };
  ls.sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    const primary = o.n || o.h ? num(ka) - num(kb) : text(ka, kb);
    return primary || text(a, b);
  });
  if (o.r) ls.reverse();
  if (o.u) ls = ls.filter((l, i) => i === 0 || (o.n ? num(key(l)) !== num(key(ls[i - 1])) : key(l) !== key(ls[i - 1])));
  if (ls.length) ctx.out(ls.join('\n') + '\n');
  return 0;
}

async function uniq(ctx) {
  const { o, rest, bad } = parseOpts(ctx.args, 'cdui');
  if (bad) return ctx.fail(`invalid option -- '${bad}'`);
  const srcs = await sources(ctx, rest.slice(0, 1));
  if (srcs[0].failed) return 1;
  const groups = [];
  for (const line of lines(srcs[0].text)) {
    const last = groups[groups.length - 1];
    const same = last && (o.i ? last.line.toLowerCase() === line.toLowerCase() : last.line === line);
    if (same) last.n++;
    else groups.push({ line, n: 1 });
  }
  for (const g of groups) {
    if (o.d && g.n < 2) continue;
    if (o.u && g.n > 1) continue;
    ctx.puts(o.c ? `${String(g.n).padStart(7)} ${g.line}` : g.line);
  }
  return 0;
}

// grep's basic patterns treat + ? | ( ) { } as plain characters unless escaped.
function basicToJs(pattern) {
  let out = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '\\' && i + 1 < pattern.length) {
      const d = pattern[++i];
      out += '+?|(){}'.includes(d) ? d : '\\' + d;
    } else if ('+?|(){}'.includes(c)) out += '\\' + c;
    else out += c;
  }
  return out;
}

async function grep(ctx) {
  const { o, rest, bad } = parseOpts(ctx.args, 'ivnclrRwEFoqhHsx', 'emABC');
  if (bad) return ctx.fail(`invalid option -- '${bad}'`, 2);
  const operands = [...rest];
  const pattern = o.e !== undefined ? o.e : operands.shift();
  if (pattern === undefined) {
    ctx.err('Usage: grep [OPTION]... PATTERNS [FILE]...\n');
    return 2;
  }
  let source = o.F ? pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : o.E ? pattern : basicToJs(pattern);
  if (o.w) source = `\\b(?:${source})\\b`;
  if (o.x) source = `^(?:${source})$`;
  let re;
  try {
    re = new RegExp(source, o.i ? 'gi' : 'g');
  } catch {
    re = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), o.i ? 'gi' : 'g');
  }
  const recursive = o.r || o.R;
  const inputs = [];
  let status = 1;
  let trouble = false;

  if (!operands.length && !recursive) {
    inputs.push({ name: null, text: await ctx.input() });
  } else {
    for (const t of operands.length ? operands : ['.']) {
      const abs = ctx.abs(t);
      const node = ctx.fs.peek(abs);
      if (!node) {
        if (!o.s) ctx.err(`grep: ${t}: No such file or directory\n`);
        trouble = true;
      } else if (node.t === 'd') {
        if (!recursive) {
          ctx.err(`grep: ${t}: Is a directory\n`);
          trouble = true;
          continue;
        }
        const walk = (dir, label) => {
          for (const name of Object.keys(dir.c).sort(compareNames)) {
            const child = dir.c[name];
            const childLabel = label === '.' && !operands.length ? name : label.replace(/\/$/, '') + '/' + name;
            if (child.t === 'd') walk(child, childLabel);
            else if (!child.bin) inputs.push({ name: childLabel, text: child.d, node: child });
          }
        };
        walk(node, t);
      } else {
        try {
          inputs.push({ name: t, text: ctx.fs.read(abs, ctx.user), bin: node.bin });
        } catch (e) {
          ctx.err(`grep: ${t}: ${e.message}\n`);
          trouble = true;
        }
      }
    }
  }

  const showName = o.H || (!o.h && (inputs.length > 1 || recursive));
  const limit = o.m !== undefined ? Number(o.m) : Infinity;
  for (const input of inputs) {
    if (input.bin) continue;
    let count = 0;
    const ls = lines(input.text);
    for (let i = 0; i < ls.length && count < limit; i++) {
      const line = ls[i];
      re.lastIndex = 0;
      const hit = re.test(line);
      if (hit === !!o.v) continue;
      count++;
      status = 0;
      if (o.q || o.c || o.l) continue;
      const prefix = (showName ? paint(ctx.tty, 'magenta', input.name) + paint(ctx.tty, 'cyan', ':') : '')
        + (o.n ? paint(ctx.tty, 'green', String(i + 1)) + paint(ctx.tty, 'cyan', ':') : '');
      if (o.o && !o.v) {
        for (const m of line.matchAll(re)) if (m[0]) ctx.puts(prefix + paint(ctx.tty, 'red', m[0]));
      } else if (ctx.tty && !o.v) {
        ctx.puts(prefix + line.replace(re, (m) => (m ? paint(true, 'red', m) : m)));
      } else {
        ctx.puts(prefix + line);
      }
    }
    if (o.q) continue;
    if (o.c) ctx.puts((showName ? input.name + ':' : '') + count);
    else if (o.l && count) ctx.puts(paint(ctx.tty, 'magenta', input.name ?? '(standard input)'));
  }
  return trouble ? 2 : status;
}

function ranges(spec) {
  const out = [];
  for (const part of spec.split(',')) {
    const m = /^(\d*)(-?)(\d*)$/.exec(part);
    if (!m || (!m[1] && !m[3])) return null;
    const from = m[1] ? Number(m[1]) : 1;
    const to = m[2] ? (m[3] ? Number(m[3]) : Infinity) : from;
    out.push([from, to]);
  }
  return out;
}

async function cut(ctx) {
  const { o, rest, bad } = parseOpts(ctx.args, 's', 'dfc');
  if (bad) return ctx.fail(`invalid option -- '${bad}'`);
  const spec = o.f ?? o.c;
  if (spec === undefined) return ctx.fail('you must specify a list of bytes, characters, or fields');
  const list = ranges(String(spec));
  if (!list) return ctx.fail(`invalid field value '${spec}'`);
  const delim = o.d === undefined ? '\t' : o.d;
  const srcs = await sources(ctx, rest);
  const wanted = (n) => list.some(([a, b]) => n >= a && n <= b);
  for (const src of srcs) {
    if (src.failed) continue;
    for (const line of lines(src.text)) {
      if (o.c !== undefined) {
        ctx.puts([...line].filter((_, i) => wanted(i + 1)).join(''));
      } else if (!line.includes(delim)) {
        if (!o.s) ctx.puts(line);
      } else {
        ctx.puts(line.split(delim).filter((_, i) => wanted(i + 1)).join(delim));
      }
    }
  }
  return srcs.some((s) => s.failed) ? 1 : 0;
}

function charSet(spec) {
  const classes = {
    '[:upper:]': 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    '[:lower:]': 'abcdefghijklmnopqrstuvwxyz',
    '[:digit:]': '0123456789',
    '[:space:]': ' \t\n',
    '[:alpha:]': 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
  };
  let s = spec;
  for (const [k, v] of Object.entries(classes)) s = s.split(k).join(v);
  s = s.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\\\/g, '\\');
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i + 1] === '-' && i + 2 < s.length) {
      for (let c = s.charCodeAt(i); c <= s.charCodeAt(i + 2); c++) out += String.fromCharCode(c);
      i += 2;
    } else out += s[i];
  }
  return out;
}

async function tr(ctx) {
  const { o, rest } = parseOpts(ctx.args, 'ds');
  if (!rest.length) return ctx.fail('missing operand');
  const a = charSet(rest[0]);
  const b = rest[1] !== undefined ? charSet(rest[1]) : '';
  const text = await ctx.input();
  let out = '';
  let prev = '';
  for (const c of text) {
    const i = a.indexOf(c);
    let r = c;
    if (o.d) {
      if (i >= 0) continue;
    } else if (i >= 0 && b) {
      r = b[Math.min(i, b.length - 1)];
    }
    if (o.s && r === prev && (o.d ? b || a : b || a).includes(r)) continue;
    out += r;
    prev = r;
  }
  ctx.out(out);
  return 0;
}

async function tee(ctx) {
  const { o, rest } = parseOpts(ctx.args, 'a');
  const text = await ctx.input();
  let status = 0;
  for (const t of rest) {
    try {
      ctx.fs.write(ctx.abs(t), text, ctx.user, !!o.a);
    } catch (e) {
      if (!(e instanceof FsError)) throw e;
      ctx.err(`tee: ${t}: ${e.message}\n`);
      status = 1;
    }
  }
  ctx.out(text);
  return status;
}

async function pager(ctx) {
  const { rest } = parseOpts(ctx.args, 'NSRFXi');
  const srcs = await sources(ctx, rest);
  const text = srcs.filter((s) => !s.failed).map((s) => s.text).join('');
  if (srcs.every((s) => s.failed)) return 1;
  if (ctx.tty && ctx.io.pager) await ctx.io.pager(rest[0] || 'stdin', text);
  else ctx.out(text);
  return 0;
}

async function sed(ctx) {
  const { o, rest } = parseOpts(ctx.args, 'nEri', 'e');
  const operands = [...rest];
  const script = o.e !== undefined ? o.e : operands.shift();
  if (script === undefined) return ctx.fail('usage: sed SCRIPT [FILE...]');
  const m = /^s(.)(.*?)\1(.*?)\1([gi]*)$/.exec(script);
  const del = /^\/(.*)\/d$/.exec(script);
  if (!m && !del) {
    ctx.note('Simulation: sed versteht hier nur s/alt/neu/ und /muster/d.', 'Simulation: sed only understands s/old/new/ and /pattern/d here.');
    return 1;
  }
  const srcs = await sources(ctx, operands);
  let status = 0;
  for (const src of srcs) {
    if (src.failed) {
      status = 1;
      continue;
    }
    let ls = lines(src.text);
    try {
      if (del) {
        const re = new RegExp(o.E || o.r ? del[1] : basicToJs(del[1]));
        ls = ls.filter((l) => !re.test(l));
      } else {
        const re = new RegExp(o.E || o.r ? m[2] : basicToJs(m[2]), m[4].includes('g') ? (m[4].includes('i') ? 'gi' : 'g') : m[4].includes('i') ? 'i' : '');
        const to = m[3].replace(/\$/g, '$$$$').replace(/\\(\d)/g, '$$$1').replace(/&/g, '$$&');
        ls = ls.map((l) => l.replace(re, to));
      }
    } catch {
      throw new CmdError(`-e expression #1: invalid pattern`);
    }
    const text = ls.length ? ls.join('\n') + '\n' : '';
    if (o.i && src.name) ctx.fs.write(ctx.abs(src.name), text, ctx.user);
    else ctx.out(text);
  }
  return status;
}

function simpleFilter(fn) {
  return async (ctx) => {
    const srcs = await sources(ctx, ctx.args.filter((a) => !a.startsWith('-') || a === '-'));
    let status = 0;
    for (const src of srcs) {
      if (src.failed) status = 1;
      else {
        const ls = fn(lines(src.text));
        if (ls.length) ctx.out(ls.join('\n') + '\n');
      }
    }
    return status;
  };
}

function diff(ctx) {
  const { rest } = parseOpts(ctx.args, 'urNqb');
  if (rest.length !== 2) return ctx.fail(`missing operand after '${rest[rest.length - 1] ?? 'diff'}'`, 2);
  const texts = [];
  for (const t of rest) {
    try {
      const abs = ctx.abs(t);
      if (ctx.fs.isDir(abs)) return ctx.fail(`${t}: Is a directory`, 2);
      texts.push(ctx.fs.read(abs, ctx.user));
    } catch (e) {
      if (!(e instanceof FsError)) throw e;
      return ctx.fail(`${t}: ${e.message}`, 2);
    }
  }
  const hunks = unifiedHunks(texts[0], texts[1], ctx.tty);
  if (!hunks) return 0;
  ctx.out(`--- ${rest[0]}\n+++ ${rest[1]}\n${hunks}`);
  return 1;
}

function seq(ctx) {
  const nums = ctx.args.filter((a) => /^-?\d+$/.test(a)).map(Number);
  if (!nums.length || nums.length !== ctx.args.length) return ctx.fail(ctx.args.length ? `invalid argument: '${ctx.args.find((a) => !/^-?\d+$/.test(a))}'` : 'missing operand');
  const [first, step, last] = nums.length === 1 ? [1, 1, nums[0]] : nums.length === 2 ? [nums[0], 1, nums[1]] : nums;
  if (step === 0) return ctx.fail('invalid Zero increment value');
  const out = [];
  for (let v = first; step > 0 ? v <= last : v >= last; v += step) {
    out.push(v);
    if (out.length > 100000) break;
  }
  if (out.length) ctx.out(out.join('\n') + '\n');
  return 0;
}

function basenameCmd(ctx) {
  if (!ctx.args.length) return ctx.fail('missing operand');
  let name = ctx.args[0].replace(/\/+$/, '').split('/').pop() || '/';
  if (ctx.args[1] && name.endsWith(ctx.args[1]) && name !== ctx.args[1]) name = name.slice(0, -ctx.args[1].length);
  ctx.puts(name);
  return 0;
}

function dirnameCmd(ctx) {
  if (!ctx.args.length) return ctx.fail('missing operand');
  const p = ctx.args[0].replace(/\/+$/, '');
  const i = p.lastIndexOf('/');
  ctx.puts(i < 0 ? '.' : i === 0 ? '/' : p.slice(0, i));
  return 0;
}

async function xargs(ctx) {
  const { o, rest } = parseOpts(ctx.args, 't', 'nI');
  const words = (await ctx.input()).split(/\s+/).filter(Boolean);
  const base = rest.length ? rest : ['echo'];
  const sc = { ...ctx.sc, stdin: { s: '', i: 0 } };
  let status = 0;
  const run = async (argv) => {
    const st = await ctx.sh.runArgv(argv, sc);
    if (st) status = 123;
  };
  if (o.I) {
    for (const w of words) await run(base.map((a) => a.split(o.I).join(w)));
  } else if (o.n) {
    const n = Math.max(1, Number(o.n) || 1);
    for (let i = 0; i < words.length; i += n) await run([...base, ...words.slice(i, i + n)]);
  } else if (words.length || !rest.length) {
    await run([...base, ...words]);
  }
  return status;
}

export const textCommands = {
  echo,
  printf,
  head: headTail(true),
  tail: headTail(false),
  wc,
  sort,
  uniq,
  grep,
  egrep: (ctx) => grep({ ...ctx, args: ['-E', ...ctx.args] }),
  cut,
  tr,
  tee,
  less: pager,
  more: pager,
  sed,
  rev: simpleFilter((ls) => ls.map((l) => [...l].reverse().join(''))),
  tac: simpleFilter((ls) => ls.reverse()),
  nl: simpleFilter((ls) => {
    let n = 0;
    return ls.map((l) => (l === '' ? '' : `${String(++n).padStart(6)}\t${l}`));
  }),
  diff,
  seq,
  basename: basenameCmd,
  dirname: dirnameCmd,
  xargs,
};
