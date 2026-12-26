// Shell builtins and system commands: variables, processes, sudo, scripts, nano.

import { FsError, can, PERM } from '../vfs.js';
import { ExitSignal, LoopSignal, CmdError } from '../errors.js';
import { parseOpts, paint, strftime } from './util.js';
import { manPage, helpOverview } from '../man.js';

const SHELL_PID = 4101;

// ---------- identity and small facts ----------

function whoami(ctx) {
  ctx.puts(ctx.user);
}

function id(ctx) {
  const uid = ctx.user === 'root' ? 0 : 1000;
  ctx.puts(`uid=${uid}(${ctx.user}) gid=${uid}(${ctx.user}) groups=${uid}(${ctx.user})${uid ? ',27(sudo)' : ''}`);
}

function hostname(ctx) {
  ctx.puts(ctx.sh.host);
}

function uname(ctx) {
  ctx.puts(ctx.args.some((a) => /^-.*a/.test(a)) ? `Linux ${ctx.sh.host} 6.8.0-clav #1 SMP x86_64 GNU/Linux` : 'Linux');
}

function date(ctx) {
  const now = new Date(ctx.fs.clock());
  const fmt = ctx.args.find((a) => a.startsWith('+'));
  if (fmt) ctx.puts(strftime(fmt.slice(1), now, ctx.sh.lang));
  else ctx.puts(strftime(ctx.sh.lang === 'de' ? '%a %e. %b %Y %T' : '%a %e %b %Y %T', now, ctx.sh.lang));
}

function cal(ctx) {
  const now = new Date(ctx.fs.clock());
  const year = now.getFullYear();
  const month = now.getMonth();
  const loc = ctx.sh.lang === 'de' ? 'de-CH' : 'en-GB';
  const title = `${new Date(year, month, 1).toLocaleDateString(loc, { month: 'long' })} ${year}`;
  ctx.puts(' '.repeat(Math.max(0, Math.floor((20 - title.length) / 2))) + title);
  ctx.puts(ctx.sh.lang === 'de' ? 'Mo Di Mi Do Fr Sa So' : 'Mo Tu We Th Fr Sa Su');
  const first = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  let line = '   '.repeat(first);
  for (let d = 1; d <= days; d++) {
    const cell = String(d).padStart(2);
    line += (d === now.getDate() ? paint(ctx.tty, 'yellow', cell) : cell) + ' ';
    if ((first + d) % 7 === 0 || d === days) {
      ctx.puts(line.replace(/\s+$/, ''));
      line = '';
    }
  }
}

function uptime(ctx) {
  ctx.puts(` ${strftime('%T', new Date(ctx.fs.clock()))} up 3 days,  2:41,  1 user,  load average: 0.08, 0.03, 0.01`);
}

function clear(ctx) {
  if (ctx.io.clear) ctx.io.clear();
}

function history(ctx) {
  if (ctx.args[0] === '-c') {
    ctx.sh.sys.history.length = 0;
    return;
  }
  const all = ctx.sh.sys.history;
  const n = /^\d+$/.test(ctx.args[0] || '') ? Number(ctx.args[0]) : all.length;
  all.slice(-n).forEach((line, i) => ctx.puts(`${String(all.length - Math.min(n, all.length) + i + 1).padStart(5)}  ${line}`));
}

async function man(ctx) {
  const topic = ctx.args.find((a) => !a.startsWith('-'));
  if (!topic) {
    ctx.puts(ctx.t('Welche Handbuchseite möchtest du?\nZum Beispiel: man ls', 'What manual page do you want?\nFor example: man ls'));
    return 1;
  }
  const page = manPage(topic, ctx.sh.lang);
  if (!page) {
    ctx.err(`No manual entry for ${topic}\n`);
    return 16;
  }
  if (ctx.tty && ctx.io.pager) await ctx.io.pager(`man ${topic}`, page);
  else ctx.out(page);
  return 0;
}

function help(ctx) {
  ctx.out(helpOverview(ctx.sh.lang));
}

function locate(ctx, name) {
  if (BUILTINS.has(name)) return { builtin: true };
  const path = ctx.sh.findInPath(name);
  return path ? { path } : null;
}

function which(ctx) {
  let status = 0;
  for (const name of ctx.args.filter((a) => !a.startsWith('-'))) {
    const hit = locate(ctx, name);
    if (hit && hit.path) ctx.puts(hit.path);
    else status = 1;
  }
  return status;
}

function type(ctx) {
  let status = 0;
  for (const name of ctx.args) {
    const hit = locate(ctx, name);
    if (!hit) {
      ctx.err(`bash: type: ${name}: not found\n`);
      status = 1;
    } else if (hit.builtin) ctx.puts(`${name} is a shell builtin`);
    else ctx.puts(`${name} is ${hit.path}`);
  }
  return status;
}

// ---------- variables ----------

function env(ctx) {
  for (const k of Object.keys(ctx.sh.vars)) {
    if (ctx.sh.exported.has(k)) ctx.puts(`${k}=${k === 'PWD' ? ctx.sh.cwd : ctx.sh.vars[k]}`);
  }
}

function printenv(ctx) {
  if (!ctx.args.length) return env(ctx);
  let status = 0;
  for (const k of ctx.args) {
    if (ctx.sh.exported.has(k) && k in ctx.sh.vars) ctx.puts(ctx.sh.vars[k]);
    else status = 1;
  }
  return status;
}

function exportCmd(ctx) {
  if (!ctx.args.length || ctx.args[0] === '-p') {
    for (const k of [...ctx.sh.exported].sort()) if (k in ctx.sh.vars) ctx.puts(`declare -x ${k}="${ctx.sh.vars[k]}"`);
    return 0;
  }
  for (const a of ctx.args) {
    const m = /^([A-Za-z_]\w*)(?:=(.*))?$/s.exec(a);
    if (!m) {
      ctx.err(`bash: export: \`${a}': not a valid identifier\n`);
      return 1;
    }
    if (m[2] !== undefined) ctx.sh.setVar(m[1], m[2]);
    ctx.sh.exported.add(m[1]);
  }
  return 0;
}

function unset(ctx) {
  for (const k of ctx.args) {
    delete ctx.sh.vars[k];
    ctx.sh.exported.delete(k);
  }
}

function set(ctx) {
  if (!ctx.args.length) {
    for (const k of Object.keys(ctx.sh.vars).sort()) ctx.puts(`${k}=${ctx.sh.vars[k]}`);
  }
}

async function read(ctx) {
  const { o, rest } = parseOpts(ctx.args, 'rs', 'p');
  const names = rest.length ? rest : ['REPLY'];
  const line = await ctx.sh.readLine(ctx.sc, o.p || '', { hidden: !!o.s });
  if (line === null) {
    for (const n of names) ctx.sh.setVar(n, '');
    return 1;
  }
  const words = line.trim().split(/\s+/);
  names.forEach((n, i) => {
    ctx.sh.setVar(n, i === names.length - 1 ? words.slice(i).join(' ') : words[i] ?? '');
  });
  return 0;
}

// ---------- flow ----------

function exit(ctx) {
  const code = ctx.args.length ? Number(ctx.args[0]) & 255 : ctx.sh.status;
  throw new ExitSignal(Number.isNaN(code) ? 2 : code);
}

async function sleep(ctx) {
  if (!ctx.args.length) return ctx.fail('missing operand');
  let secs = 0;
  for (const a of ctx.args) {
    const m = /^(\d+(?:\.\d+)?)([smhd]?)$/.exec(a);
    if (!m) return ctx.fail(`invalid time interval '${a}'`);
    secs += Number(m[1]) * { '': 1, s: 1, m: 60, h: 3600, d: 86400 }[m[2]];
  }
  await ctx.io.sleep(secs * 1000);
  return 0;
}

// test / [ ... ]
export function evalTest(args, sh) {
  let p = 0;
  const fsNode = (path) => sh.fs.peek(sh.fs.resolve(path, sh.cwd));
  const unary = {
    '-e': (v) => !!fsNode(v),
    '-f': (v) => fsNode(v)?.t === 'f',
    '-d': (v) => fsNode(v)?.t === 'd',
    '-s': (v) => {
      const n = fsNode(v);
      return !!n && n.t === 'f' && n.d.length > 0;
    },
    '-r': (v) => !!fsNode(v) && can(fsNode(v), sh.user, PERM.R),
    '-w': (v) => !!fsNode(v) && can(fsNode(v), sh.user, PERM.W),
    '-x': (v) => !!fsNode(v) && (fsNode(v).m & 0o111) !== 0 && can(fsNode(v), sh.user, PERM.X),
    '-z': (v) => v === '',
    '-n': (v) => v !== '',
  };
  const int = (v) => {
    if (!/^\s*-?\d+\s*$/.test(v)) throw new CmdError(`${v}: integer expression expected`, 2);
    return Number(v);
  };
  const binary = {
    '=': (a, b) => a === b,
    '==': (a, b) => a === b,
    '!=': (a, b) => a !== b,
    '-eq': (a, b) => int(a) === int(b),
    '-ne': (a, b) => int(a) !== int(b),
    '-lt': (a, b) => int(a) < int(b),
    '-le': (a, b) => int(a) <= int(b),
    '-gt': (a, b) => int(a) > int(b),
    '-ge': (a, b) => int(a) >= int(b),
  };
  const primary = () => {
    const a = args[p];
    if (a === undefined) return false;
    if (a === '!' && p + 1 < args.length) {
      p++;
      return !primary();
    }
    if (a === '(') {
      p++;
      const v = or();
      if (args[p] === ')') p++;
      return v;
    }
    if (args[p + 1] in binary && p + 2 < args.length) {
      const v = binary[args[p + 1]](a, args[p + 2]);
      p += 3;
      return v;
    }
    if (a in unary && p + 1 < args.length) {
      const v = unary[a](args[p + 1]);
      p += 2;
      return v;
    }
    p++;
    return a !== '';
  };
  const and = () => {
    let v = primary();
    while (args[p] === '-a') {
      p++;
      const r = primary();
      v = v && r;
    }
    return v;
  };
  function or() {
    let v = and();
    while (args[p] === '-o') {
      p++;
      const r = and();
      v = v || r;
    }
    return v;
  }
  const result = or();
  if (p < args.length) throw new CmdError('too many arguments', 2);
  return result;
}

function testCmd(closing) {
  return (ctx) => {
    let args = ctx.args;
    if (closing) {
      if (args[args.length - 1] !== closing) {
        ctx.err(`bash: ${ctx.name}: missing \`${closing}'\n`);
        return 2;
      }
      args = args.slice(0, -1);
    }
    try {
      return evalTest(args, ctx.sh) ? 0 : 1;
    } catch (e) {
      if (!(e instanceof CmdError)) throw e;
      ctx.err(`bash: ${ctx.name}: ${e.message}\n`);
      return e.code;
    }
  };
}

// ---------- processes ----------

function visibleProcs(ctx) {
  ctx.sh.reap();
  return [...ctx.sh.sys.procs].sort((a, b) => a.pid - b.pid);
}

function ps(ctx) {
  const flags = ctx.args.join('').replace(/-/g, '');
  const all = /[aeA]/.test(flags) || flags.includes('x');
  const wide = flags.includes('u') || flags.includes('f');
  const me = { pid: ctx.sh.sys.nextPid++, user: ctx.user, cmd: ['ps', ...ctx.args].join(' '), cpu: 0.0, mem: 0.1, tty: 'pts/0', start: strftime('%R', new Date(ctx.fs.clock())), time: '0:00' };
  const procs = [...visibleProcs(ctx), me].filter((p) => all || p.tty === 'pts/0');
  if (wide) {
    ctx.puts('USER         PID %CPU %MEM TTY      STAT START   TIME COMMAND');
    for (const p of procs) {
      ctx.puts(`${p.user.padEnd(10)} ${String(p.pid).padStart(5)} ${p.cpu.toFixed(1).padStart(4)} ${p.mem.toFixed(1).padStart(4)} ${p.tty.padEnd(8)} ${(p.cpu > 50 || p === me ? 'R' : 'S').padEnd(4)} ${p.start} ${p.time.padStart(6)} ${p.cmd}`);
    }
  } else {
    ctx.puts('    PID TTY          TIME CMD');
    for (const p of procs) {
      ctx.puts(`${String(p.pid).padStart(7)} ${p.tty.padEnd(8)} ${('00:0' + p.time).slice(-8).padStart(8)} ${all ? p.cmd : p.cmd.replace(/^-/, '').split(' ')[0].split('/').pop()}`);
    }
  }
}

function top(ctx) {
  const procs = visibleProcs(ctx).sort((a, b) => b.cpu - a.cpu);
  const busy = procs.reduce((n, p) => n + p.cpu, 0);
  ctx.puts(`top - ${strftime('%T', new Date(ctx.fs.clock()))} up 3 days,  2:41,  1 user,  load average: ${(busy / 100).toFixed(2)}, 0.03, 0.01`);
  ctx.puts(`Tasks: ${procs.length} total,   ${procs.filter((p) => p.cpu > 50).length || 1} running`);
  ctx.puts(`%Cpu(s): ${Math.min(100, busy).toFixed(1)} us, ${Math.max(0, 100 - busy).toFixed(1)} id`);
  ctx.puts('');
  ctx.puts('    PID USER      %CPU  %MEM     TIME+ COMMAND');
  for (const p of procs) {
    ctx.puts(`${String(p.pid).padStart(7)} ${p.user.padEnd(9)} ${p.cpu.toFixed(1).padStart(4)}  ${p.mem.toFixed(1).padStart(4)} ${(p.time + '.00').padStart(9)} ${p.cmd.replace(/^-/, '')}`);
  }
  if (ctx.tty) ctx.note('Simulation: top zeigt hier eine Momentaufnahme. Das echte top läuft weiter, bis du q drückst.', 'Simulation: top shows a snapshot here. The real top keeps running until you press q.');
}

const SIGNALS = { 1: 'HUP', 2: 'INT', 9: 'KILL', 15: 'TERM', 18: 'CONT', 19: 'STOP' };

function sendSignal(ctx, pid, sig, label) {
  const sh = ctx.sh;
  const proc = sh.sys.procs.find((p) => p.pid === pid);
  if (!proc) {
    ctx.err(`bash: kill: (${label}) - No such process\n`);
    return 1;
  }
  if (proc.user !== ctx.user && ctx.user !== 'root') {
    ctx.err(`bash: kill: (${label}) - Operation not permitted\n`);
    return 1;
  }
  if (pid === SHELL_PID || pid === 1) {
    ctx.note('Simulation: Das würde deine Sitzung beenden. Hier bleibt sie offen.', 'Simulation: that would end your session. Here it stays open.');
    return 0;
  }
  if (sig === 'STOP' || sig === 'CONT' || sig === 'HUP') return 0;
  if (proc.ignoreTerm && sig !== 'KILL') return 0;
  sh.endProc(pid, sig === 'KILL' ? 'Killed' : 'Terminated');
  return 0;
}

function kill(ctx) {
  const args = [...ctx.args];
  let sig = 'TERM';
  if (args[0] === '-l') {
    ctx.puts(' 1) SIGHUP\t 2) SIGINT\t 9) SIGKILL\t15) SIGTERM\t18) SIGCONT\t19) SIGSTOP');
    return 0;
  }
  if (args[0] === '-s') {
    args.shift();
    sig = String(args.shift() || '').replace(/^SIG/, '').toUpperCase();
  } else if (/^-[A-Za-z0-9]+$/.test(args[0] || '')) {
    const raw = args.shift().slice(1).replace(/^SIG/i, '').toUpperCase();
    sig = SIGNALS[raw] || raw;
  }
  if (!Object.values(SIGNALS).includes(sig)) {
    ctx.err(`bash: kill: ${sig}: invalid signal specification\n`);
    return 1;
  }
  if (!args.length) {
    ctx.err('kill: usage: kill [-s sigspec | -n signum | -sigspec] pid | jobspec ...\n');
    return 2;
  }
  let status = 0;
  ctx.sh.reap();
  for (const a of args) {
    let pid;
    if (a.startsWith('%')) {
      const job = ctx.sh.sys.jobs.find((j) => j.id === Number(a.slice(1)));
      if (!job) {
        ctx.err(`bash: kill: ${a}: no such job\n`);
        status = 1;
        continue;
      }
      pid = job.pid;
    } else if (/^\d+$/.test(a)) pid = Number(a);
    else {
      ctx.err(`bash: kill: ${a}: arguments must be process or job IDs\n`);
      status = 1;
      continue;
    }
    status = sendSignal(ctx, pid, sig, a) || status;
  }
  return status;
}

function procName(p) {
  return p.cmd.replace(/^-/, '').split(' ')[0].split('/').pop();
}

function killall(ctx) {
  const args = ctx.args.filter((a) => !a.startsWith('-'));
  const sig = ctx.args.some((a) => /^-(9|KILL|SIGKILL)$/i.test(a)) ? 'KILL' : 'TERM';
  if (!args.length) return ctx.fail('usage: killall [-9] name');
  let status = 0;
  for (const name of args) {
    const hits = visibleProcs(ctx).filter((p) => procName(p) === name);
    if (!hits.length) {
      ctx.err(`${name}: no process found\n`);
      status = 1;
    }
    for (const p of hits) status = sendSignal(ctx, p.pid, sig, String(p.pid)) || status;
  }
  return status;
}

function pgrep(ctx) {
  const { o, rest } = parseOpts(ctx.args, 'lfa');
  if (!rest.length) return ctx.fail('no matching criteria specified', 2);
  const hits = visibleProcs(ctx).filter((p) => (o.f ? p.cmd : procName(p)).includes(rest[0]));
  for (const p of hits) ctx.puts(o.l || o.a ? `${p.pid} ${o.a ? p.cmd : procName(p)}` : String(p.pid));
  return hits.length ? 0 : 1;
}

function jobs(ctx) {
  ctx.sh.reap();
  const list = ctx.sh.sys.jobs;
  list.forEach((j, i) => ctx.puts(`[${j.id}]${i === list.length - 1 ? '+' : '-'}  ${'Running'.padEnd(24)}${j.cmd} &`));
}

async function fg(ctx) {
  ctx.sh.reap();
  const list = ctx.sh.sys.jobs;
  const want = ctx.args[0] ? Number(ctx.args[0].replace('%', '')) : null;
  const job = want ? list.find((j) => j.id === want) : list[list.length - 1];
  if (!job) {
    ctx.err(`bash: fg: ${ctx.args[0] || 'current'}: no such job\n`);
    return 1;
  }
  ctx.puts(job.cmd);
  const proc = ctx.sh.sys.procs.find((p) => p.pid === job.pid);
  ctx.sh.sys.jobs = list.filter((j) => j !== job);
  try {
    if (proc && proc.endsAt != null) await ctx.io.sleep(Math.max(0, proc.endsAt - ctx.fs.clock()));
  } finally {
    ctx.sh.sys.procs = ctx.sh.sys.procs.filter((p) => p.pid !== job.pid);
  }
  return 0;
}

function bg(ctx) {
  ctx.err('bash: bg: current: no such job\n');
  return 1;
}

// ---------- sudo ----------

async function sudo(ctx) {
  const args = [...ctx.args];
  while (args.length && args[0].startsWith('-')) {
    const flag = args.shift();
    if (flag === '-k') ctx.sh.sys.sudoOk = false;
    if (flag === '-u') args.shift();
    if (flag === '-i' || flag === '-s') {
      ctx.note('Simulation: Eine Root-Shell gibt es hier nicht. Stell sudo vor einen einzelnen Befehl.', 'Simulation: there is no root shell here. Put sudo in front of a single command.');
      return 1;
    }
  }
  if (!args.length) {
    ctx.err('usage: sudo command\n');
    return 1;
  }
  if (args[0] === 'su') {
    ctx.note('Simulation: Eine Root-Shell gibt es hier nicht. Stell sudo vor einen einzelnen Befehl.', 'Simulation: there is no root shell here. Put sudo in front of a single command.');
    return 1;
  }
  const sh = ctx.sh;
  if (!sh.sys.sudoOk && sh.user !== 'root') {
    if (!ctx.tty && !ctx.io.readLine) return ctx.fail('a terminal is required to read the password');
    ctx.note(
      'Simulation: Tippe irgendein Passwort und drücke Enter. Wie im echten Terminal siehst du beim Tippen nichts.',
      'Simulation: type any password and press Enter. As in a real terminal, nothing shows while you type.',
    );
    const pw = await ctx.io.readLine(`[sudo] password for ${sh.user}: `, { hidden: true });
    if (pw === null) return 1;
    sh.sys.sudoOk = true;
  }
  const was = sh.user;
  sh.user = 'root';
  try {
    return await sh.runArgv(args, ctx.sc);
  } finally {
    sh.user = was;
  }
}

// ---------- editors and scripts ----------

async function nano(ctx) {
  const target = ctx.args.find((a) => !a.startsWith('-'));
  if (!ctx.tty || !ctx.io.edit) return ctx.fail(ctx.t('Simulation: nano braucht ein Terminal.', 'simulation: nano needs a terminal.'));
  let text = '';
  let abs = null;
  if (target) {
    abs = ctx.abs(target);
    const node = ctx.fs.peek(abs);
    if (node && node.t === 'd') {
      ctx.puts(`nano: ${target}: Is a directory`);
      return 1;
    }
    if (node) {
      try {
        text = node.bin ? '' : ctx.fs.read(abs, ctx.user);
      } catch (e) {
        if (!(e instanceof FsError)) throw e;
        return ctx.fail(`${target}: ${e.message}`);
      }
    }
  }
  const user = ctx.user;
  await ctx.io.edit({
    name: target || '',
    text,
    isNew: !target || !ctx.fs.exists(abs),
    save: (content, name) => {
      const path = ctx.abs(name);
      try {
        ctx.fs.write(path, content, user);
        return null;
      } catch (e) {
        return e.message;
      }
    },
  });
  return 0;
}

function noVim(ctx) {
  ctx.puts(ctx.t(
    `Simulation: ${ctx.name} ist hier nicht installiert. Nimm nano.`,
    `Simulation: ${ctx.name} is not installed here. Use nano.`,
  ));
  ctx.puts(ctx.t(
    'Falls du im echten Terminal einmal in vim landest: Esc drücken, dann :q! tippen und Enter.',
    'If you ever get stuck in vim in a real terminal: press Esc, then type :q! and Enter.',
  ));
  return 127;
}

async function bash(ctx) {
  const args = [...ctx.args];
  if (args[0] === '-c') {
    if (args[1] === undefined) return ctx.fail('-c: option requires an argument', 2);
    const child = ctx.sh.fork({ script: true });
    child.params = args.slice(3);
    if (args[2]) child.argv0 = args[2];
    return child.runSub(args[1], ctx.sc);
  }
  while (args.length && args[0].startsWith('-')) args.shift();
  if (!args.length) {
    if (ctx.sc.stdin) return ctx.sh.runScript(await ctx.input(), ctx.name, [], ctx.sc);
    ctx.note('Simulation: Du bist schon in einer Shell. Gib bash eine Skriptdatei mit, z. B. bash hallo.sh', 'Simulation: you are already in a shell. Give bash a script file, e.g. bash hello.sh');
    return 0;
  }
  const abs = ctx.abs(args[0]);
  let text;
  try {
    text = ctx.fs.read(abs, ctx.user);
  } catch (e) {
    if (!(e instanceof FsError)) throw e;
    ctx.err(`${ctx.name}: ${args[0]}: ${e.message}\n`);
    return 127;
  }
  return ctx.sh.runScript(text, args[0], args.slice(1), ctx.sc);
}

async function source(ctx) {
  if (!ctx.args.length) {
    ctx.err(`bash: ${ctx.name}: filename argument required\n`);
    return 2;
  }
  let text;
  try {
    text = ctx.fs.read(ctx.abs(ctx.args[0]), ctx.user);
  } catch (e) {
    if (!(e instanceof FsError)) throw e;
    ctx.err(`bash: ${ctx.args[0]}: ${e.message}\n`);
    return 1;
  }
  return ctx.sh.runScript(text, ctx.args[0], ctx.args.slice(1), ctx.sc, true);
}

// ---------- not in the simulation ----------

function offline(ctx) {
  ctx.puts(ctx.t(
    `Simulation: ${ctx.name} braucht das Internet oder echte Programme. Beides gibt es hier nicht.`,
    `Simulation: ${ctx.name} needs the internet or real programs. Neither exists here.`,
  ));
  return 127;
}

function alias(ctx) {
  ctx.note('Simulation: alias gibt es hier nicht.', 'Simulation: alias is not available here.');
  return 1;
}

function cowsay(ctx) {
  const text = ctx.args.join(' ') || 'Muh!';
  ctx.puts(` ${'_'.repeat(text.length + 2)}`);
  ctx.puts(`< ${text} >`);
  ctx.puts(` ${'-'.repeat(text.length + 2)}`);
  ctx.puts('        \\   ^__^');
  ctx.puts('         \\  (oo)\\_______');
  ctx.puts('            (__)\\       )\\/\\');
  ctx.puts('                ||----w |');
  ctx.puts('                ||     ||');
}

async function yes(ctx) {
  const word = ctx.args.join(' ') || 'y';
  // would never stop; a few lines make the point, Ctrl+C is not needed
  ctx.out((word + '\n').repeat(ctx.tty ? 20 : 1000));
  if (ctx.tty) ctx.note('Simulation: Das echte yes hört erst mit Ctrl+C auf.', 'Simulation: the real yes only stops with Ctrl+C.');
}

export const sysCommands = {
  whoami, id, hostname, uname, date, cal, uptime, clear, history, man, help, which, type,
  env, printenv, export: exportCmd, unset, set, read,
  exit, logout: exit,
  true: () => 0,
  false: () => 1,
  ':': () => 0,
  break: () => { throw new LoopSignal('break'); },
  continue: () => { throw new LoopSignal('continue'); },
  sleep,
  test: testCmd(null),
  '[': testCmd(']'),
  '[[': testCmd(']]'),
  ps, top, kill, killall, pgrep, jobs, fg, bg,
  sudo,
  nano,
  pico: nano,
  vi: noVim, vim: noVim, emacs: noVim,
  bash, sh: bash, zsh: bash,
  source, '.': source,
  alias, unalias: alias,
  cowsay, yes,
  curl: offline, wget: offline, ping: offline, ssh: offline, scp: offline, apt: offline, 'apt-get': offline,
  brew: offline, python: offline, python3: offline, node: offline, npm: offline, pip: offline, docker: offline,
  open: offline, 'xdg-open': offline, su: offline, awk: offline, tar: offline, zip: offline, unzip: offline,
};

// Commands the shell answers itself (no file in /bin). `type` and `which` tell them apart.
const BUILTINS = new Set([
  'cd', 'pwd', 'echo', 'export', 'unset', 'set', 'read', 'exit', 'logout', 'true', 'false', ':', 'break', 'continue',
  'test', '[', '[[', 'history', 'help', 'type', 'jobs', 'fg', 'bg', 'kill', 'source', '.', 'alias', 'unalias', 'printf',
]);

export { BUILTINS };
