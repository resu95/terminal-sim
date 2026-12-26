// What a lesson can ask about the state of the simulation after a command.

import { repoInfo } from '../shell/commands/git.js';

export function makeCheck({ sh, line = '', out = '', status = 0, memo = {}, done = [] }) {
  const fs = sh.fs;
  const p = (path) => (path === '~' ? sh.home : path.startsWith('~/') ? sh.home + path.slice(1) : path);
  const node = (path) => fs.peek(p(path));
  const typed = line.trim();
  sh.reap();
  return {
    sh,
    fs,
    line: typed,
    out,
    status,
    memo,
    lang: sh.lang,
    ran: (re) => re.test(typed),
    // all option letters of the command, e.g. "la" for `ls -l -a`
    flags: () => (typed.match(/(?:^|\s)-[A-Za-z]+/g) || []).map((s) => s.trim().slice(1)).join(''),
    cwd: (path) => sh.cwd === p(path),
    dir: (path) => fs.isDir(p(path)),
    file: (path) => fs.isFile(p(path)),
    gone: (path) => !fs.exists(p(path)),
    text: (path) => {
      const n = node(path);
      return n && n.t === 'f' ? n.d : null;
    },
    has: (path, re) => {
      const n = node(path);
      return !!n && n.t === 'f' && re.test(n.d);
    },
    mode: (path) => node(path)?.m ?? 0,
    x: (path) => {
      const n = node(path);
      return !!n && n.t === 'f' && (n.m & 0o100) !== 0;
    },
    names: (path) => {
      const n = node(path);
      return n && n.t === 'd' ? Object.keys(n.c) : [];
    },
    // files below a folder whose path matches
    find: (path, re) => {
      const hits = [];
      fs.walk(p(path), (abs, n) => {
        if (n.t === 'f' && re.test(abs)) hits.push(abs);
      });
      return hits;
    },
    outHas: (re) => re.test(out),
    outLines: () => (out.trim() === '' ? 0 : out.trim().split('\n').length),
    repo: (path) => repoInfo(fs, p(path)),
    proc: (re) => sh.sys.procs.some((pr) => re.test(pr.cmd)),
    v: (name) => sh.vars[name] ?? '',
    goalDone: (i) => !!done[i],
  };
}

// Goals of a mission: all are looked at after every command; sticky ones stay done.
export function checkGoals(unit, base, previous = []) {
  const done = [];
  unit.goals.forEach((goal, i) => {
    const c = makeCheck({ ...base, done: [...done, ...previous.slice(done.length)] });
    done.push((goal.sticky && !!previous[i]) || !!goal.ok(c));
  });
  return done;
}
