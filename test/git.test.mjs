import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testShell } from './helpers.mjs';
import { repoInfo } from '../public/js/shell/commands/git.js';

async function repo() {
  const s = testShell();
  await s.run('mkdir book && cd book && git init');
  await s.run('git config --global user.name "Ada" && git config --global user.email ada@example.com');
  return s;
}

test('needs a repository and an identity', async () => {
  const { run } = testShell();
  assert.match((await run('git status')).out, /fatal: not a git repository/);
  await run('mkdir r && cd r && git init');
  await run('echo a > a.txt && git add a.txt');
  assert.match((await run('git commit -m first')).out, /Please tell me who you are/);
});

test('status, add, commit, log', async () => {
  const { run } = await repo();
  assert.match((await run('git status')).out, /On branch main\n\nNo commits yet\n\nnothing to commit/);
  await run('echo "soup" > soup.txt');
  assert.match((await run('git status')).out, /Untracked files:[\s\S]*\tsoup\.txt/);
  await run('git add soup.txt');
  assert.match((await run('git status')).out, /Changes to be committed:[\s\S]*new file:   soup\.txt/);
  const c = await run('git commit -m "Add soup"');
  assert.match(c.out, /^\[main \(root-commit\) [0-9a-f]{7}\] Add soup\n 1 file changed, 1 insertion\(\+\)\n create mode 100644 soup\.txt\n$/);
  assert.match((await run('git status')).out, /nothing to commit, working tree clean/);
  await run('echo "salt" >> soup.txt');
  assert.match((await run('git status')).out, /Changes not staged for commit:[\s\S]*modified:   soup\.txt/);
  assert.match((await run('git diff')).out, /@@ -1 \+1,2 @@\n soup\n\+salt\n/);
  await run('git commit -am "Season"');
  const log = (await run('git log --oneline')).out.split('\n');
  assert.match(log[0], /^[0-9a-f]{7} \(HEAD -> main\) Season$/);
  assert.match(log[1], /^[0-9a-f]{7} Add soup$/);
  assert.match((await run('git log')).out, /Author: Ada <ada@example\.com>/);
});

test('branches, fast-forward and merge commit', async () => {
  const { run, fs } = await repo();
  await run('echo base > base.txt && git add . && git commit -m base');
  await run('git switch -c dessert');
  await run('echo cake > cake.txt && git add cake.txt && git commit -m cake');
  await run('git switch main');
  assert.ok(!fs.exists('/home/gast/book/cake.txt'), 'file of the other branch is gone');
  assert.match((await run('git branch')).out, /  dessert\n\* main\n/);
  assert.match((await run('git merge dessert')).out, /Fast-forward/);
  assert.ok(fs.exists('/home/gast/book/cake.txt'));
  // diverging branches
  await run('git switch -c drinks && echo tea > tea.txt && git add . && git commit -m tea');
  await run('git switch main && echo bread > bread.txt && git add . && git commit -m bread');
  assert.match((await run('git merge drinks')).out, /Merge made by the 'ort' strategy/);
  const info = repoInfo(fs, '/home/gast/book');
  assert.equal(info.merges, 1);
  assert.equal(info.clean, true);
  assert.deepEqual(Object.keys(info.tree).sort(), ['base.txt', 'bread.txt', 'cake.txt', 'tea.txt']);
  assert.match((await run('git branch -d drinks')).out, /Deleted branch drinks/);
});

test('conflict, resolve, commit', async () => {
  const { run, fs } = await repo();
  await run('echo "1 egg" > r.txt && git add . && git commit -m base');
  await run('git switch -c big && echo "3 eggs" > r.txt && git commit -am big');
  await run('git switch main && echo "2 eggs" > r.txt && git commit -am two');
  const m = await run('git merge big');
  assert.match(m.out, /CONFLICT \(content\): Merge conflict in r\.txt/);
  assert.equal(fs.read('/home/gast/book/r.txt'), '<<<<<<< HEAD\n2 eggs\n=======\n3 eggs\n>>>>>>> big\n');
  assert.match((await run('git status')).out, /both modified:   r\.txt/);
  assert.match((await run('git commit -m x')).out, /unmerged files/);
  await run('echo "3 eggs" > r.txt && git add r.txt');
  assert.match((await run('git commit -m "Merge big"')).out, /^\[main [0-9a-f]{7}\] Merge big\n$/);
  assert.equal(repoInfo(fs, '/home/gast/book').clean, true);
});

test('restore, unstage, switch with local changes', async () => {
  const { run, fs } = await repo();
  await run('echo v1 > a.txt && git add . && git commit -m v1');
  await run('echo v2 > a.txt && git restore a.txt');
  assert.equal(fs.read('/home/gast/book/a.txt'), 'v1\n');
  await run('echo v2 > a.txt && git add a.txt && git restore --staged a.txt');
  assert.match((await run('git status -s')).out, /^ M a\.txt\n$/);
  await run('git branch other');
  assert.match((await run('git switch other')).out, /Switched to branch 'other'/);
  assert.equal(fs.read('/home/gast/book/a.txt'), 'v2\n', 'uncommitted change travels along');
  await run('echo ignored.log > .gitignore && touch ignored.log debug.log');
  await run('echo "*.log" > .gitignore');
  assert.doesNotMatch((await run('git status')).out, /debug\.log/);
});
