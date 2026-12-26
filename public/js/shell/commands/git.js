// A small git: commits are snapshots (path -> content), kept as JSON on the .git folder.
//
// repo = {
//   head: 'main',                 current branch
//   branches: { main: id|null },
//   commits: { id: { id, parents, message, author, email, date, tree, seq } },
//   index: { path: content },     the staging area
//   merge: null | { theirs: id, branch, conflicts: [path] },
//   seq: number                   counts commits, newest has the highest
// }

import { mkdir, mkfile, join, dirname, compareNames } from '../vfs.js';
import { parseOpts, paint, gitDate, lines, unifiedHunks, diffStat } from './util.js';

function findRepo(ctx) {
  let dir = ctx.sh.cwd;
  for (;;) {
    const node = ctx.fs.peek(join(dir, '.git'));
    if (node && node.t === 'd' && node.repo) return { root: dir, repo: node.repo, gitDir: node };
    if (dir === '/') return null;
    dir = dirname(dir);
  }
}

function hashOf(text) {
  let out = '';
  for (let round = 0; round < 5; round++) {
    let h = 0x811c9dc5 ^ (round * 0x9e3779b1);
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    out += (h >>> 0).toString(16).padStart(8, '0');
  }
  return out;
}

const short = (id) => id.slice(0, 7);

function ignoreRules(fs, root) {
  const node = fs.peek(join(root, '.gitignore'));
  if (!node || node.t !== 'f') return [];
  return lines(node.d).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((pat) => {
    const dirOnly = pat.endsWith('/');
    const body = pat.replace(/^\//, '').replace(/\/$/, '');
    const re = new RegExp('^' + body.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*') + '$');
    return { re, dirOnly, anchored: body.includes('/') };
  });
}

function ignored(rules, rel) {
  const parts = rel.split('/');
  return rules.some((r) => {
    if (r.anchored) return r.re.test(rel) || parts.some((_, i) => i > 0 && r.re.test(parts.slice(0, i).join('/')));
    return parts.some((p, i) => r.re.test(p) && (!r.dirOnly || i < parts.length - 1));
  });
}

// Files in the working folder as { relative path: content }.
function workTree(fs, root) {
  const out = {};
  const walk = (dir, prefix) => {
    for (const name of Object.keys(dir.c).sort(compareNames)) {
      if (name === '.git') continue;
      const node = dir.c[name];
      const rel = prefix ? prefix + '/' + name : name;
      if (node.t === 'd') walk(node, rel);
      else out[rel] = node.bin ? `\u0000binary:${node.sz || 0}` : node.d;
    }
  };
  walk(fs.peek(root), '');
  return out;
}

function headId(repo) {
  return repo.branches[repo.head] || null;
}

function headTree(repo) {
  const id = headId(repo);
  return id ? repo.commits[id].tree : {};
}

function relPath(ctx, root, arg) {
  const abs = ctx.abs(arg);
  if (abs === root) return '';
  if (!abs.startsWith(root + '/')) return null;
  return abs.slice(root.length + 1);
}

// Path as the user should type it from where they stand.
function showPath(ctx, root, rel) {
  const abs = join(root, rel);
  const cwd = ctx.sh.cwd;
  if (cwd === root) return rel;
  if (abs.startsWith(cwd + '/')) return abs.slice(cwd.length + 1);
  const up = cwd.slice(root.length + 1).split('/').map(() => '..').join('/');
  return up + '/' + rel;
}

function state(ctx, r) {
  const { repo, root } = r;
  const head = headTree(repo);
  const work = workTree(ctx.fs, root);
  const rules = ignoreRules(ctx.fs, root);
  const staged = [];
  const unstaged = [];
  const untracked = [];
  const conflicts = repo.merge ? repo.merge.conflicts : [];
  for (const p of new Set([...Object.keys(head), ...Object.keys(repo.index)])) {
    if (conflicts.includes(p)) continue;
    if (!(p in head)) staged.push({ path: p, kind: 'new file' });
    else if (!(p in repo.index)) staged.push({ path: p, kind: 'deleted' });
    else if (head[p] !== repo.index[p]) staged.push({ path: p, kind: 'modified' });
  }
  for (const p of Object.keys(repo.index)) {
    if (conflicts.includes(p)) continue;
    if (!(p in work)) unstaged.push({ path: p, kind: 'deleted' });
    else if (work[p] !== repo.index[p]) unstaged.push({ path: p, kind: 'modified' });
  }
  for (const p of Object.keys(work)) {
    if (!(p in repo.index) && !conflicts.includes(p) && !ignored(rules, p)) untracked.push(p);
  }
  const byPath = (a, b) => compareNames(a.path || a, b.path || b);
  return { head, work, staged: staged.sort(byPath), unstaged: unstaged.sort(byPath), untracked: untracked.sort(byPath), conflicts };
}

// Whole untracked folders show as "folder/", like git does.
function collapse(untracked, index) {
  const tracked = Object.keys(index);
  const out = [];
  for (const p of untracked) {
    const parts = p.split('/');
    let shown = p;
    for (let i = 1; i < parts.length; i++) {
      const dir = parts.slice(0, i).join('/') + '/';
      if (!tracked.some((t) => t.startsWith(dir))) {
        shown = dir;
        break;
      }
    }
    if (!out.includes(shown)) out.push(shown);
  }
  return out;
}

function writeWork(ctx, root, tree, oldTree) {
  for (const p of Object.keys(oldTree)) {
    if (!(p in tree)) {
      const abs = join(root, p);
      if (ctx.fs.exists(abs)) ctx.fs.remove(abs, 'root', true);
      // drop folders that became empty
      let dir = dirname(abs);
      while (dir !== root && ctx.fs.isDir(dir) && !ctx.fs.list(dir).length) {
        ctx.fs.remove(dir, 'root');
        dir = dirname(dir);
      }
    }
  }
  for (const [p, content] of Object.entries(tree)) {
    if (oldTree[p] === content && ctx.fs.exists(join(root, p))) continue;
    if (content.startsWith('\u0000binary:')) continue;
    const abs = join(root, p);
    ctx.fs.mkdir(dirname(abs), ctx.user, true);
    const node = ctx.fs.peek(abs);
    if (node && node.t === 'f') {
      node.d = content;
      node.mt = ctx.fs.clock();
    } else ctx.fs.write(abs, content, ctx.user);
  }
}

function syncHeadFile(r) {
  r.gitDir.c.HEAD = mkfile(`ref: refs/heads/${r.repo.head}\n`, r.gitDir.o, 0o644, r.gitDir.mt);
}

function ancestors(repo, id) {
  const seen = new Set();
  const stack = id ? [id] : [];
  while (stack.length) {
    const cur = stack.pop();
    if (seen.has(cur)) continue;
    seen.add(cur);
    stack.push(...repo.commits[cur].parents);
  }
  return seen;
}

function makeCommit(ctx, repo, message, parents, tree) {
  const cfg = ctx.sh.sys.gitConfig;
  const date = ctx.fs.clock();
  repo.seq = (repo.seq || 0) + 1;
  const id = hashOf(JSON.stringify([parents, message, tree, repo.seq, date]));
  repo.commits[id] = { id, parents, message, author: cfg['user.name'], email: cfg['user.email'] || '', date, tree: { ...tree }, seq: repo.seq };
  repo.branches[repo.head] = id;
  return id;
}

function changeSummary(oldTree, newTree) {
  let files = 0;
  let add = 0;
  let del = 0;
  const notes = [];
  for (const p of [...new Set([...Object.keys(oldTree), ...Object.keys(newTree)])].sort(compareNames)) {
    if (oldTree[p] === newTree[p]) continue;
    files++;
    const s = diffStat(oldTree[p] || '', newTree[p] || '');
    add += s.add;
    del += s.del;
    if (!(p in oldTree)) notes.push(` create mode 100644 ${p}`);
    else if (!(p in newTree)) notes.push(` delete mode 100644 ${p}`);
  }
  let line = ` ${files} file${files === 1 ? '' : 's'} changed`;
  if (add) line += `, ${add} insertion${add === 1 ? '' : 's'}(+)`;
  if (del) line += `, ${del} deletion${del === 1 ? '' : 's'}(-)`;
  return [line, ...notes].join('\n');
}

function fileDiff(ctx, path, a, b) {
  if (a === b) return '';
  const bold = (s) => paint(ctx.tty, 'bold', s);
  let out = bold(`diff --git a/${path} b/${path}`) + '\n';
  if (a === undefined) out += bold('new file mode 100644') + '\n';
  if (b === undefined) out += bold('deleted file mode 100644') + '\n';
  out += bold(`--- ${a === undefined ? '/dev/null' : 'a/' + path}`) + '\n';
  out += bold(`+++ ${b === undefined ? '/dev/null' : 'b/' + path}`) + '\n';
  return out + unifiedHunks(a || '', b || '', ctx.tty);
}

// ---------- subcommands ----------

function init(ctx, args) {
  const target = args.find((a) => !a.startsWith('-'));
  const root = target ? ctx.abs(target) : ctx.sh.cwd;
  if (target) ctx.fs.mkdir(root, ctx.user, true);
  const gitPath = join(root, '.git');
  const existing = ctx.fs.peek(gitPath);
  if (existing && existing.repo) {
    ctx.puts(`Reinitialized existing Git repository in ${gitPath}/`);
    return 0;
  }
  ctx.fs.mkdir(gitPath, ctx.user);
  const node = ctx.fs.peek(gitPath);
  node.repo = { head: 'main', branches: { main: null }, commits: {}, index: {}, merge: null, seq: 0 };
  node.c.HEAD = mkfile('ref: refs/heads/main\n', ctx.user, 0o644, ctx.fs.clock());
  node.c.config = mkfile('[core]\n\trepositoryformatversion = 0\n\tbare = false\n', ctx.user, 0o644, ctx.fs.clock());
  node.c.description = mkfile("Unnamed repository; edit this file 'description' to name the repository.\n", ctx.user, 0o644, ctx.fs.clock());
  for (const d of ['objects', 'refs', 'hooks']) node.c[d] = mkdir(ctx.user, 0o755, ctx.fs.clock());
  ctx.puts(`Initialized empty Git repository in ${gitPath}/`);
  return 0;
}

function status(ctx, r, args) {
  const { repo, root } = r;
  const st = state(ctx, r);
  const shortForm = args.includes('-s') || args.includes('--short');
  const show = (p) => showPath(ctx, root, p);
  const untracked = collapse(st.untracked, repo.index);
  if (shortForm) {
    const marks = {};
    for (const s of st.staged) marks[s.path] = [s.kind === 'new file' ? 'A' : s.kind === 'deleted' ? 'D' : 'M', ' '];
    for (const s of st.unstaged) (marks[s.path] ||= [' ', ' '])[1] = s.kind === 'deleted' ? 'D' : 'M';
    for (const p of Object.keys(marks).sort(compareNames)) {
      ctx.puts(paint(ctx.tty, 'green', marks[p][0]) + paint(ctx.tty, 'red', marks[p][1]) + ' ' + show(p));
    }
    for (const p of st.conflicts) ctx.puts(paint(ctx.tty, 'red', 'UU') + ' ' + show(p));
    for (const p of untracked) ctx.puts(paint(ctx.tty, 'red', '??') + ' ' + show(p));
    return 0;
  }
  ctx.puts(`On branch ${repo.head}`);
  if (!headId(repo)) ctx.puts('\nNo commits yet');
  if (repo.merge) {
    if (st.conflicts.length) ctx.puts('You have unmerged paths.\n  (fix conflicts and run "git commit")\n  (use "git merge --abort" to abort the merge)');
    else ctx.puts('All conflicts fixed but you are still merging.\n  (use "git commit" to conclude merge)');
  }
  if (st.staged.length) {
    ctx.puts('\nChanges to be committed:');
    ctx.puts(headId(repo) ? '  (use "git restore --staged <file>..." to unstage)' : '  (use "git rm --cached <file>..." to unstage)');
    for (const s of st.staged) ctx.puts('\t' + paint(ctx.tty, 'green', `${(s.kind + ':').padEnd(12)}${show(s.path)}`));
  }
  if (st.conflicts.length) {
    ctx.puts('\nUnmerged paths:\n  (use "git add <file>..." to mark resolution)');
    for (const p of st.conflicts) ctx.puts('\t' + paint(ctx.tty, 'red', `both modified:   ${show(p)}`));
  }
  if (st.unstaged.length) {
    ctx.puts('\nChanges not staged for commit:');
    ctx.puts('  (use "git add <file>..." to update what will be committed)');
    ctx.puts('  (use "git restore <file>..." to discard changes in working directory)');
    for (const s of st.unstaged) ctx.puts('\t' + paint(ctx.tty, 'red', `${(s.kind + ':').padEnd(12)}${show(s.path)}`));
  }
  if (untracked.length) {
    ctx.puts('\nUntracked files:');
    ctx.puts('  (use "git add <file>..." to include in what will be committed)');
    for (const p of untracked) ctx.puts('\t' + paint(ctx.tty, 'red', show(p)));
  }
  ctx.puts('');
  if (!st.staged.length && !st.conflicts.length) {
    if (st.unstaged.length) ctx.puts('no changes added to commit (use "git add" and/or "git commit -a")');
    else if (untracked.length) ctx.puts('nothing added to commit but untracked files present (use "git add" to track)');
    else if (!headId(repo)) ctx.puts('nothing to commit (create/copy files and use "git add" to track)');
    else ctx.puts('nothing to commit, working tree clean');
  }
  return 0;
}

function add(ctx, r, args) {
  const { repo, root } = r;
  const { rest } = parseOpts(args, 'Auvnf');
  const all = args.includes('-A') || args.includes('--all') || args.includes('-u');
  if (!rest.length && !all) {
    ctx.puts("Nothing specified, nothing added.\nhint: Maybe you wanted to say 'git add .'?");
    return 0;
  }
  const work = workTree(ctx.fs, root);
  const rules = ignoreRules(ctx.fs, root);
  const targets = all && !rest.length ? [''] : [];
  for (const a of rest) {
    const rel = relPath(ctx, root, a);
    if (rel === null) {
      ctx.err(`fatal: ${a}: '${a}' is outside repository at '${root}'\n`);
      return 128;
    }
    const known = rel === '' || rel in work || rel in repo.index
      || Object.keys(work).some((p) => p.startsWith(rel + '/')) || Object.keys(repo.index).some((p) => p.startsWith(rel + '/'));
    if (!known) {
      ctx.err(`fatal: pathspec '${a}' did not match any files\n`);
      return 128;
    }
    targets.push(rel);
  }
  const under = (p, rel) => rel === '' || p === rel || p.startsWith(rel + '/');
  for (const rel of targets) {
    for (const [p, content] of Object.entries(work)) {
      if (!under(p, rel)) continue;
      if (!(p in repo.index) && p !== rel && ignored(rules, p)) continue;
      if (!(p in repo.index) && p === rel && ignored(rules, p) && !args.includes('-f')) {
        ctx.err(`The following paths are ignored by one of your .gitignore files:\n${p}\nhint: Use -f if you really want to add them.\n`);
        return 1;
      }
      repo.index[p] = content;
    }
    for (const p of Object.keys(repo.index)) {
      if (under(p, rel) && !(p in work)) delete repo.index[p];
    }
    if (repo.merge) repo.merge.conflicts = repo.merge.conflicts.filter((p) => !under(p, rel));
  }
  return 0;
}

async function commit(ctx, r, args) {
  const { repo, root } = r;
  const cfg = ctx.sh.sys.gitConfig;
  let message = null;
  let all = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '-m' || a === '--message') message = args[++i] ?? '';
    else if (a.startsWith('--message=')) message = a.slice(10);
    else if (/^-[a-z]*m$/.test(a)) {
      all = a.includes('a');
      message = args[++i] ?? '';
    } else if (a === '-a' || a === '--all') all = true;
    else if (a === '--amend') {
      ctx.puts(ctx.t('Simulation: --amend gibt es hier nicht.', 'Simulation: --amend is not available here.'));
      return 1;
    }
  }
  if (all) {
    const work = workTree(ctx.fs, root);
    for (const p of Object.keys(repo.index)) {
      if (p in work) repo.index[p] = work[p];
      else delete repo.index[p];
    }
  }
  const st = state(ctx, r);
  if (st.conflicts.length) {
    ctx.err("error: Committing is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use 'git add <file>'\nhint: as appropriate to mark resolution and make a commit.\nfatal: Exiting because of an unresolved conflict.\n");
    return 128;
  }
  if (!st.staged.length && !repo.merge) {
    status(ctx, r, []);
    return 1;
  }
  if (!cfg['user.name'] || !cfg['user.email']) {
    ctx.err('Author identity unknown\n\n*** Please tell me who you are.\n\nRun\n\n  git config --global user.email "you@example.com"\n  git config --global user.name "Your Name"\n\nto set your account\'s default identity.\n\nfatal: unable to auto-detect email address\n');
    return 128;
  }
  if (message === null && repo.merge) message = `Merge branch '${repo.merge.branch}'${repo.head === 'main' ? '' : ' into ' + repo.head}`;
  if (message === null) {
    if (!ctx.tty || !ctx.io.edit) {
      ctx.err('error: no commit message given, use -m\n');
      return 1;
    }
    let typed = null;
    await ctx.io.edit({
      name: '.git/COMMIT_EDITMSG',
      text: `\n# Please enter the commit message for your changes. Lines starting\n# with '#' will be ignored, and an empty message aborts the commit.\n#\n# On branch ${repo.head}\n`,
      isNew: false,
      save: (content) => {
        typed = content;
        return null;
      },
    });
    message = lines(typed || '').filter((l) => !l.startsWith('#')).join('\n').trim();
  }
  if (!message.trim()) {
    ctx.err('Aborting commit due to empty commit message.\n');
    return 1;
  }
  const parent = headId(repo);
  const parents = parent ? [parent] : [];
  if (repo.merge) parents.push(repo.merge.theirs);
  const before = headTree(repo);
  const id = makeCommit(ctx, repo, message.trim(), parents, repo.index);
  repo.merge = null;
  ctx.puts(`[${repo.head}${parent ? '' : ' (root-commit)'} ${short(id)}] ${message.trim().split('\n')[0]}`);
  if (parents.length < 2) ctx.puts(changeSummary(before, repo.index));
  return 0;
}

function decorate(ctx, repo, id) {
  const names = Object.keys(repo.branches).filter((b) => repo.branches[b] === id).sort();
  if (!names.length) return '';
  const parts = names.map((b) => (b === repo.head ? paint(ctx.tty, 'cyan', 'HEAD -> ') + paint(ctx.tty, 'green', b) : paint(ctx.tty, 'green', b)));
  parts.sort((a, b) => (a.includes('HEAD') ? -1 : b.includes('HEAD') ? 1 : 0));
  const y = (s) => paint(ctx.tty, 'yellow', s);
  return ' ' + y('(') + parts.join(y(', ')) + y(')');
}

function log(ctx, r, args) {
  const { repo } = r;
  const start = headId(repo);
  if (!start) {
    ctx.err(`fatal: your current branch '${repo.head}' does not have any commits yet\n`);
    return 128;
  }
  const oneline = args.includes('--oneline');
  const graph = args.includes('--graph');
  const all = args.includes('--all');
  let limit = Infinity;
  args.forEach((a, i) => {
    let m;
    if ((m = /^-(\d+)$/.exec(a))) limit = Number(m[1]);
    else if ((a === '-n' || a === '--max-count') && args[i + 1]) limit = Number(args[i + 1]);
    else if ((m = /^-n(\d+)$/.exec(a))) limit = Number(m[1]);
  });
  const ids = new Set();
  for (const from of all ? Object.values(repo.branches).filter(Boolean) : [start]) for (const id of ancestors(repo, from)) ids.add(id);
  const list = [...ids].map((id) => repo.commits[id]).sort((a, b) => b.seq - a.seq).slice(0, limit);
  let out = '';
  list.forEach((c, i) => {
    const mark = graph ? paint(ctx.tty, 'red', '* ') : '';
    if (oneline) {
      out += `${mark}${paint(ctx.tty, 'yellow', short(c.id))}${decorate(ctx, repo, c.id)} ${c.message.split('\n')[0]}\n`;
      return;
    }
    const pad = graph ? '| ' : '';
    out += `${mark}${paint(ctx.tty, 'yellow', 'commit ' + c.id)}${decorate(ctx, repo, c.id)}\n`;
    if (c.parents.length > 1) out += `${pad}Merge: ${c.parents.map(short).join(' ')}\n`;
    out += `${pad}Author: ${c.author} <${c.email}>\n${pad}Date:   ${gitDate(c.date)}\n${pad}\n`;
    out += c.message.split('\n').map((l) => `${pad}    ${l}\n`).join('');
    if (i < list.length - 1) out += `${pad}\n`;
  });
  ctx.out(out);
  return 0;
}

function diff(ctx, r, args) {
  const { repo, root } = r;
  const staged = args.includes('--staged') || args.includes('--cached');
  const paths = args.filter((a) => !a.startsWith('-')).map((a) => relPath(ctx, root, a)).filter((p) => p !== null);
  const from = staged ? headTree(repo) : repo.index;
  const to = staged ? repo.index : workTree(ctx.fs, root);
  let out = '';
  for (const p of [...new Set([...Object.keys(from), ...Object.keys(to)])].sort(compareNames)) {
    if (!staged && !(p in from)) continue; // untracked files are not part of git diff
    if (paths.length && !paths.some((want) => want === '' || p === want || p.startsWith(want + '/'))) continue;
    out += fileDiff(ctx, p, from[p], to[p]);
  }
  ctx.out(out);
  return 0;
}

function show(ctx, r, args) {
  const { repo } = r;
  const want = args.find((a) => !a.startsWith('-'));
  const id = resolveRef(repo, want || 'HEAD');
  if (!id) {
    ctx.err(`fatal: ambiguous argument '${want || 'HEAD'}': unknown revision or path not in the working tree.\n`);
    return 128;
  }
  const c = repo.commits[id];
  ctx.puts(`${paint(ctx.tty, 'yellow', 'commit ' + c.id)}${decorate(ctx, repo, c.id)}`);
  ctx.puts(`Author: ${c.author} <${c.email}>\nDate:   ${gitDate(c.date)}\n`);
  ctx.out(c.message.split('\n').map((l) => `    ${l}\n`).join('') + '\n');
  const before = c.parents[0] ? repo.commits[c.parents[0]].tree : {};
  for (const p of [...new Set([...Object.keys(before), ...Object.keys(c.tree)])].sort(compareNames)) {
    ctx.out(fileDiff(ctx, p, before[p], c.tree[p]));
  }
  return 0;
}

function resolveRef(repo, ref) {
  if (ref === 'HEAD') return headId(repo);
  if (ref in repo.branches) return repo.branches[ref];
  const hits = Object.keys(repo.commits).filter((id) => ref.length >= 4 && id.startsWith(ref));
  return hits.length === 1 ? hits[0] : null;
}

function validBranchName(name) {
  return /^[A-Za-z0-9._\-/]+$/.test(name) && !name.startsWith('-') && !name.endsWith('/') && !name.includes('..');
}

function branch(ctx, r, args) {
  const { repo } = r;
  const { o, rest } = parseOpts(args, 'dDmMavl');
  if (o.d || o.D) {
    if (!rest.length) {
      ctx.err('fatal: branch name required\n');
      return 128;
    }
    for (const name of rest) {
      if (!(name in repo.branches)) {
        ctx.err(`error: branch '${name}' not found.\n`);
        return 1;
      }
      if (name === repo.head) {
        ctx.err(`error: Cannot delete branch '${name}' checked out at '${r.root}'\n`);
        return 1;
      }
      const id = repo.branches[name];
      if (!o.D && id && !ancestors(repo, headId(repo)).has(id)) {
        ctx.err(`error: The branch '${name}' is not fully merged.\nIf you are sure you want to delete it, run 'git branch -D ${name}'.\n`);
        return 1;
      }
      delete repo.branches[name];
      ctx.puts(`Deleted branch ${name} (was ${id ? short(id) : 'none'}).`);
    }
    return 0;
  }
  if (o.m || o.M) {
    const [a, b] = rest;
    const from = b ? a : repo.head;
    const to = b || a;
    if (!to || !validBranchName(to)) {
      ctx.err(`fatal: '${to ?? ''}' is not a valid branch name\n`);
      return 128;
    }
    if (to in repo.branches && !o.M) {
      ctx.err(`fatal: A branch named '${to}' already exists.\n`);
      return 128;
    }
    repo.branches[to] = repo.branches[from];
    delete repo.branches[from];
    if (repo.head === from) repo.head = to;
    syncHeadFile(r);
    return 0;
  }
  if (!rest.length) {
    for (const name of Object.keys(repo.branches).sort()) {
      if (!repo.branches[name] && name !== repo.head) continue;
      if (!repo.branches[name]) continue;
      const line = name === repo.head ? '* ' + paint(ctx.tty, 'green', name) : '  ' + name;
      ctx.puts(o.v ? `${line} ${short(repo.branches[name])} ${repo.commits[repo.branches[name]].message.split('\n')[0]}` : line);
    }
    return 0;
  }
  return createBranch(ctx, repo, rest[0], rest[1]);
}

function createBranch(ctx, repo, name, from) {
  if (!validBranchName(name)) {
    ctx.err(`fatal: '${name}' is not a valid branch name\n`);
    return 128;
  }
  if (name in repo.branches && repo.branches[name]) {
    ctx.err(`fatal: A branch named '${name}' already exists.\n`);
    return 128;
  }
  const id = from ? resolveRef(repo, from) : headId(repo);
  if (!id) {
    ctx.err(`fatal: Not a valid object name: '${from || repo.head}'.\n`);
    return 128;
  }
  repo.branches[name] = id;
  return 0;
}

function switchTo(ctx, r, name) {
  const { repo, root } = r;
  if (!(name in repo.branches)) return null;
  if (name === repo.head) {
    ctx.puts(`Already on '${name}'`);
    return 0;
  }
  const st = state(ctx, r);
  const from = st.head;
  const to = repo.branches[name] ? repo.commits[repo.branches[name]].tree : {};
  const differs = (p) => from[p] !== to[p];
  const blocked = [...st.staged, ...st.unstaged].map((s) => s.path).filter(differs);
  const clobbered = st.untracked.filter((p) => p in to);
  if (blocked.length) {
    ctx.err(`error: Your local changes to the following files would be overwritten by checkout:\n${[...new Set(blocked)].map((p) => '\t' + p).join('\n')}\nPlease commit your changes or stash them before you switch branches.\nAborting\n`);
    return 1;
  }
  if (clobbered.length) {
    ctx.err(`error: The following untracked working tree files would be overwritten by checkout:\n${clobbered.map((p) => '\t' + p).join('\n')}\nPlease move or remove them before you switch branches.\nAborting\n`);
    return 1;
  }
  // keep changes that the switch does not touch
  const index = { ...to };
  for (const s of st.staged) {
    if (s.path in repo.index) index[s.path] = repo.index[s.path];
    else delete index[s.path];
  }
  const keep = new Set([...st.staged, ...st.unstaged].map((s) => s.path));
  const target = { ...to };
  const old = { ...from };
  for (const p of keep) {
    delete target[p];
    delete old[p];
  }
  writeWork(ctx, root, target, old);
  repo.index = index;
  repo.head = name;
  syncHeadFile(r);
  if (!ctx.fs.isDir(ctx.sh.cwd)) ctx.sh.chdir(root);
  ctx.puts(`Switched to branch '${name}'`);
  return 0;
}

function switchCmd(ctx, r, args) {
  const { repo } = r;
  const create = args.find((a) => a === '-c' || a === '-b' || a === '--create');
  const names = args.filter((a) => !a.startsWith('-'));
  if (!names.length) {
    ctx.err('fatal: missing branch or commit argument\n');
    return 128;
  }
  const name = names[0];
  if (create) {
    if (!headId(repo)) {
      // no commits yet: the unborn branch is simply renamed
      delete repo.branches[repo.head];
      repo.branches[name] = null;
      repo.head = name;
      syncHeadFile(r);
      ctx.puts(`Switched to a new branch '${name}'`);
      return 0;
    }
    const st = createBranch(ctx, repo, name, names[1]);
    if (st) return st;
    repo.head = name;
    syncHeadFile(r);
    ctx.puts(`Switched to a new branch '${name}'`);
    return 0;
  }
  const st = switchTo(ctx, r, name);
  if (st === null) {
    ctx.err(`fatal: invalid reference: ${name}\n`);
    return 128;
  }
  return st;
}

function restore(ctx, r, args) {
  const { repo, root } = r;
  const staged = args.includes('--staged');
  const paths = args.filter((a) => !a.startsWith('-'));
  if (!paths.length) {
    ctx.err('fatal: you must specify path(s) to restore\n');
    return 128;
  }
  const head = headTree(repo);
  for (const a of paths) {
    const rel = relPath(ctx, root, a);
    const under = (p) => rel === '' || p === rel || p.startsWith(rel + '/');
    const source = staged ? head : repo.index;
    const known = [...new Set([...Object.keys(source), ...Object.keys(repo.index)])].filter(under);
    if (rel === null || !known.length) {
      ctx.err(`error: pathspec '${a}' did not match any file(s) known to git\n`);
      return 1;
    }
    for (const p of known) {
      if (staged) {
        if (p in head) repo.index[p] = head[p];
        else delete repo.index[p];
      } else if (p in repo.index) {
        writeWork(ctx, root, { [p]: repo.index[p] }, {});
      }
    }
  }
  return 0;
}

function checkout(ctx, r, args) {
  if (args.includes('-b') || args.includes('-B')) return switchCmd(ctx, r, args);
  const names = args.filter((a) => a !== '--');
  if (!names.length) {
    ctx.err('fatal: missing branch or commit argument\n');
    return 128;
  }
  if (!args.includes('--') && names[0] in r.repo.branches) return switchTo(ctx, r, names[0]);
  const rel = relPath(ctx, r.root, names[0]);
  if (rel !== null && Object.keys(r.repo.index).some((p) => p === rel || p.startsWith(rel + '/') || rel === '')) {
    const st = restore(ctx, r, names);
    if (!st) ctx.puts(`Updated ${names.length} path${names.length === 1 ? '' : 's'} from the index`);
    return st;
  }
  ctx.err(`error: pathspec '${names[0]}' did not match any file(s) known to git\n`);
  return 1;
}

function reset(ctx, r, args) {
  const { repo, root } = r;
  const head = headTree(repo);
  if (args.includes('--hard')) {
    const st = state(ctx, r);
    writeWork(ctx, root, head, { ...repo.index, ...st.work });
    for (const p of st.untracked) {
      // untracked files stay; writeWork removed them, so put them back
      ctx.fs.mkdir(dirname(join(root, p)), ctx.user, true);
      ctx.fs.write(join(root, p), st.work[p], ctx.user);
    }
    repo.index = { ...head };
    repo.merge = null;
    const id = headId(repo);
    if (id) ctx.puts(`HEAD is now at ${short(id)} ${repo.commits[id].message.split('\n')[0]}`);
    return 0;
  }
  const paths = args.filter((a) => !a.startsWith('-') && a !== 'HEAD');
  if (!paths.length) repo.index = { ...head };
  else return restore(ctx, r, ['--staged', ...paths]);
  const st = state(ctx, r);
  if (st.unstaged.length) ctx.puts('Unstaged changes after reset:\n' + st.unstaged.map((s) => `${s.kind === 'deleted' ? 'D' : 'M'}\t${s.path}`).join('\n'));
  return 0;
}

function rm(ctx, r, args) {
  const { repo, root } = r;
  const cached = args.includes('--cached');
  const recursive = args.some((a) => /^-[a-z]*r/.test(a));
  const paths = args.filter((a) => !a.startsWith('-'));
  if (!paths.length) {
    ctx.err('usage: git rm [--cached] <file>...\n');
    return 129;
  }
  for (const a of paths) {
    const rel = relPath(ctx, root, a);
    const hits = Object.keys(repo.index).filter((p) => p === rel || (recursive && p.startsWith(rel + '/')));
    if (rel === null || !hits.length) {
      ctx.err(`fatal: pathspec '${a}' did not match any files\n`);
      return 128;
    }
    for (const p of hits) {
      delete repo.index[p];
      if (!cached && ctx.fs.exists(join(root, p))) ctx.fs.remove(join(root, p), ctx.user, true);
      ctx.puts(`rm '${p}'`);
    }
  }
  return 0;
}

function conflictText(ours, theirs, branch) {
  const a = lines(ours);
  const b = lines(theirs);
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let post = 0;
  while (post < a.length - pre && post < b.length - pre && a[a.length - 1 - post] === b[b.length - 1 - post]) post++;
  const out = [
    ...a.slice(0, pre),
    '<<<<<<< HEAD',
    ...a.slice(pre, a.length - post),
    '=======',
    ...b.slice(pre, b.length - post),
    `>>>>>>> ${branch}`,
    ...a.slice(a.length - post),
  ];
  return out.join('\n') + '\n';
}

function merge(ctx, r, args) {
  const { repo, root } = r;
  if (args.includes('--abort')) {
    if (!repo.merge) {
      ctx.err('fatal: There is no merge to abort (MERGE_HEAD missing).\n');
      return 128;
    }
    return reset(ctx, r, ['--hard']) && 0;
  }
  const name = args.find((a) => !a.startsWith('-'));
  if (!name) {
    ctx.err('fatal: No commit specified and merge.defaultToUpstream not set.\n');
    return 128;
  }
  if (repo.merge) {
    ctx.err('error: Merging is not possible because you have unmerged files.\nfatal: Exiting because of an unresolved conflict.\n');
    return 128;
  }
  const theirs = resolveRef(repo, name);
  if (!theirs) {
    ctx.err(`merge: ${name} - not something we can merge\n`);
    return 1;
  }
  const ours = headId(repo);
  if (!ours) {
    repo.branches[repo.head] = theirs;
    writeWork(ctx, root, repo.commits[theirs].tree, {});
    repo.index = { ...repo.commits[theirs].tree };
    return 0;
  }
  const mine = ancestors(repo, ours);
  if (mine.has(theirs)) {
    ctx.puts('Already up to date.');
    return 0;
  }
  const st = state(ctx, r);
  const theirTree = repo.commits[theirs].tree;
  const dirty = [...st.staged, ...st.unstaged].map((s) => s.path).filter((p) => st.head[p] !== theirTree[p]);
  if (dirty.length) {
    ctx.err(`error: Your local changes to the following files would be overwritten by merge:\n${[...new Set(dirty)].map((p) => '\t' + p).join('\n')}\nPlease commit your changes or stash them before you merge.\nAborting\n`);
    return 1;
  }
  const theirAnc = ancestors(repo, theirs);
  if (theirAnc.has(ours)) {
    writeWork(ctx, root, theirTree, st.head);
    repo.index = { ...theirTree };
    repo.branches[repo.head] = theirs;
    ctx.puts(`Updating ${short(ours)}..${short(theirs)}\nFast-forward`);
    ctx.puts(changeSummary(st.head, theirTree));
    return 0;
  }
  const baseId = [...mine].filter((id) => theirAnc.has(id)).sort((a, b) => repo.commits[b].seq - repo.commits[a].seq)[0];
  const base = baseId ? repo.commits[baseId].tree : {};
  const result = {};
  const conflicts = [];
  for (const p of new Set([...Object.keys(base), ...Object.keys(st.head), ...Object.keys(theirTree)])) {
    const o = base[p];
    const a = st.head[p];
    const b = theirTree[p];
    let pick;
    if (a === b) pick = a;
    else if (a === o) pick = b;
    else if (b === o) pick = a;
    else {
      conflicts.push(p);
      pick = conflictText(a || '', b || '', name);
    }
    if (pick !== undefined) result[p] = pick;
  }
  writeWork(ctx, root, result, st.head);
  if (conflicts.length) {
    repo.index = { ...result };
    for (const p of conflicts) repo.index[p] = st.head[p] ?? '';
    repo.merge = { theirs, branch: name, conflicts: conflicts.sort(compareNames) };
    for (const p of repo.merge.conflicts) ctx.puts(`Auto-merging ${p}\nCONFLICT (content): Merge conflict in ${p}`);
    ctx.puts('Automatic merge failed; fix conflicts and then commit the result.');
    return 1;
  }
  const cfg = ctx.sh.sys.gitConfig;
  if (!cfg['user.name'] || !cfg['user.email']) {
    ctx.err('Committer identity unknown\n\n*** Please tell me who you are.\n\nRun\n\n  git config --global user.email "you@example.com"\n  git config --global user.name "Your Name"\n\n');
    writeWork(ctx, root, st.head, result);
    return 128;
  }
  repo.index = { ...result };
  makeCommit(ctx, repo, `Merge branch '${name}'${repo.head === 'main' ? '' : ' into ' + repo.head}`, [ours, theirs], result);
  ctx.puts("Merge made by the 'ort' strategy.");
  ctx.puts(changeSummary(st.head, result));
  return 0;
}

function config(ctx, args) {
  const cfg = ctx.sh.sys.gitConfig;
  const rest = args.filter((a) => !['--global', '--local', '--system', '--get'].includes(a));
  if (rest[0] === '--list' || rest[0] === '-l') {
    for (const [k, v] of Object.entries(cfg)) ctx.puts(`${k}=${v}`);
    return 0;
  }
  if (rest[0] === '--unset') {
    delete cfg[rest[1]];
    return 0;
  }
  if (!rest.length) {
    ctx.err('usage: git config [--global] <name> [<value>]\n');
    return 129;
  }
  if (!/^[a-z][\w-]*\.[\w.-]+$/i.test(rest[0])) {
    ctx.err(`error: key does not contain a section: ${rest[0]}\n`);
    return 2;
  }
  if (rest.length === 1) {
    if (!(rest[0] in cfg)) return 1;
    ctx.puts(cfg[rest[0]]);
    return 0;
  }
  cfg[rest[0]] = rest.slice(1).join(' ');
  return 0;
}

const USAGE = `usage: git <command> [<args>]

These are the git commands of this simulation:

start a working area
   init      Create an empty Git repository
   config    Set your name and email

work on the current change
   add       Add file contents to the index
   restore   Restore working tree files
   rm        Remove files from the working tree and from the index

examine the history and state
   status    Show the working tree status
   diff      Show changes between commits, commit and working tree
   log       Show commit logs
   show      Show a commit

grow, mark and tweak your common history
   commit    Record changes to the repository
   branch    List, create, or delete branches
   switch    Switch branches
   merge     Join two development histories together
`;

export async function git(ctx) {
  const args = [...ctx.args];
  while (args[0] === '--no-pager') args.shift();
  const sub = args.shift();
  if (!sub || sub === 'help' || sub === '--help' || sub === '-h') {
    ctx.out(USAGE);
    return sub ? 0 : 1;
  }
  if (sub === '--version' || sub === 'version') {
    ctx.puts('git version 2.47.1 (simulation)');
    return 0;
  }
  if (sub === 'init') return init(ctx, args);
  if (sub === 'config') return config(ctx, args);
  if (['clone', 'push', 'pull', 'fetch', 'remote'].includes(sub)) {
    if (sub === 'remote' && (!args.length || args[0] === '-v')) return findRepo(ctx) ? 0 : notRepo(ctx);
    ctx.puts(ctx.t(
      `Simulation: git ${sub} braucht einen Server im Internet. Den gibt es hier nicht. Alles andere funktioniert lokal.`,
      `Simulation: git ${sub} needs a server on the internet. There is none here. Everything else works locally.`,
    ));
    return 1;
  }
  const table = { status, add, commit, log, diff, show, branch, switch: switchCmd, checkout, restore, reset, rm, merge };
  if (!(sub in table)) {
    ctx.err(`git: '${sub}' is not a git command. See 'git --help'.\n`);
    return 1;
  }
  const r = findRepo(ctx);
  if (!r) return notRepo(ctx);
  return table[sub](ctx, r, args);
}

function notRepo(ctx) {
  ctx.err('fatal: not a git repository (or any of the parent directories): .git\n');
  return 128;
}

// For lesson checks.
export function repoAt(fs, root) {
  const node = fs.peek(join(root, '.git'));
  return node && node.repo ? node.repo : null;
}

export function repoInfo(fs, root) {
  const repo = repoAt(fs, root);
  if (!repo) return null;
  const id = headId(repo);
  const work = workTree(fs, root);
  const head = headTree(repo);
  const clean = Object.keys(repo.index).length === Object.keys(head).length
    && Object.keys(head).every((p) => repo.index[p] === head[p] && work[p] === head[p])
    && !repo.merge;
  return {
    repo,
    branch: repo.head,
    branches: Object.keys(repo.branches).filter((b) => repo.branches[b]),
    commits: id ? ancestors(repo, id).size : 0,
    tree: head,
    staged: Object.keys(repo.index).filter((p) => repo.index[p] !== head[p]).concat(Object.keys(head).filter((p) => !(p in repo.index))),
    clean,
    merges: id ? [...ancestors(repo, id)].filter((c) => repo.commits[c].parents.length > 1).length : 0,
    messages: id ? [...ancestors(repo, id)].map((c) => repo.commits[c].message) : [],
  };
}
