import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testShell } from './helpers.mjs';

test('pwd, cd and paths', async () => {
  const { run, sh } = testShell();
  assert.equal((await run('pwd')).out, '/home/gast\n');
  await run('cd Documents/recipes');
  assert.equal(sh.cwd, '/home/gast/Documents/recipes');
  await run('cd ../..');
  assert.equal(sh.cwd, '/home/gast');
  await run('cd /etc');
  assert.equal((await run('cd -')).out, '/home/gast\n');
  await run('cd /etc; cd');
  assert.equal(sh.cwd, '/home/gast');
  const miss = await run('cd nowhere');
  assert.equal(miss.out, 'bash: cd: nowhere: No such file or directory\n');
  assert.equal(miss.status, 1);
  assert.match((await run('cd Documents/notes.txt')).out, /Not a directory/);
});

test('ls variants', async () => {
  const { run } = testShell();
  assert.equal((await run('ls -1')).out, 'Desktop\nDocuments\nDownloads\nPictures\nprojects\n');
  assert.match((await run('ls -a')).out, /\.bashrc/);
  const long = (await run('ls -l Documents')).out.split('\n');
  assert.match(long[0], /^total \d+/);
  assert.match(long[1], /^-rw-r--r-- 1 gast gast +\d+ \w{3} [ \d]\d \d\d:\d\d notes\.txt$/);
  assert.match(long[2], /^drwxr-xr-x 2 gast gast 4096 .* recipes$/);
  assert.match((await run('ls nope')).out, /cannot access 'nope': No such file or directory/);
  assert.equal((await run('ls Documents/*.txt')).out.trim().split(/\s+/).join(' '), 'Documents/notes.txt Documents/todo.txt');
});

test('create, copy, move, delete', async () => {
  const { run, fs } = testShell();
  await run('mkdir -p work/a/b && touch work/a/b/x.txt');
  assert.ok(fs.isFile('/home/gast/work/a/b/x.txt'));
  assert.match((await run('mkdir work')).out, /cannot create directory 'work': File exists/);
  await run('cp Documents/notes.txt work/');
  assert.ok(fs.isFile('/home/gast/work/notes.txt'));
  assert.match((await run('cp Documents work/')).out, /-r not specified/);
  await run('cp -r Documents work/docs');
  assert.ok(fs.isFile('/home/gast/work/docs/recipes/risotto.txt'));
  await run('mv work/notes.txt work/n.txt');
  assert.ok(!fs.exists('/home/gast/work/notes.txt') && fs.isFile('/home/gast/work/n.txt'));
  await run('mv work/n.txt Pictures');
  assert.ok(fs.isFile('/home/gast/Pictures/n.txt'));
  assert.match((await run('rm work')).out, /cannot remove 'work': Is a directory/);
  assert.match((await run('rmdir work')).out, /Directory not empty/);
  await run('rm -r work');
  assert.ok(!fs.exists('/home/gast/work'));
  assert.match((await run('rm -rf /')).out, /dangerous/);
});

test('quotes, variables and globs', async () => {
  const { run } = testShell();
  assert.equal((await run('echo "a  b"   c')).out, 'a  b c\n');
  assert.equal((await run("echo '$HOME'")).out, '$HOME\n');
  assert.equal((await run('echo $HOME ~ ~/x')).out, '/home/gast /home/gast /home/gast/x\n');
  await run('NAME="Ada Lovelace"');
  assert.equal((await run('echo "Hi $NAME" ${NAME}!')).out, 'Hi Ada Lovelace Ada Lovelace!\n');
  assert.equal((await run('echo $UNSET_VAR end')).out, 'end\n');
  assert.equal((await run('cd Documents && echo *.txt')).out, 'notes.txt todo.txt\n');
  assert.equal((await run('echo "*.txt" \\*.txt')).out, '*.txt *.txt\n');
  assert.equal((await run('echo *.nothing')).out, '*.nothing\n');
  assert.equal((await run('echo $((2 + 3 * 4)) $(echo sub)')).out, '14 sub\n');
  assert.equal((await run('false; echo $?')).out, '1\n');
});

test('pipes and redirects', async () => {
  const { run, fs } = testShell();
  await run('echo one > f.txt; echo two >> f.txt; echo one >> f.txt');
  assert.equal(fs.read('/home/gast/f.txt'), 'one\ntwo\none\n');
  assert.equal((await run('cat f.txt | sort | uniq -c | sort -nr | head -1')).out, '      2 one\n');
  assert.equal((await run('wc -l < f.txt')).out, '3\n');
  assert.equal((await run('wc -l f.txt')).out, '3 f.txt\n');
  assert.equal((await run('ls nope 2> /dev/null; echo ok')).out, 'ok\n');
  await run('ls nope > err.txt 2>&1');
  assert.match(fs.read('/home/gast/err.txt'), /No such file/);
  assert.equal((await run('true && echo yes || echo no')).out, 'yes\n');
  assert.equal((await run('false && echo yes || echo no')).out, 'no\n');
  assert.equal((await run('grep -c o f.txt')).out, '3\n');
  assert.equal((await run('echo hello | tr a-z A-Z')).out, 'HELLO\n');
  assert.equal((await run('echo a,b,c | cut -d, -f2')).out, 'b\n');
});

test('grep and find', async () => {
  const { run } = testShell();
  assert.equal((await run('grep -n Eggs Documents/recipes/pancakes.txt')).out, '');
  assert.equal((await run('grep -in EGGS Documents/recipes/pancakes.txt')).out, '4:3 eggs\n');
  assert.match((await run('grep -r onion Documents')).out, /^Documents\/recipes\/risotto\.txt:1 onion\n/);
  assert.equal((await run('grep -rl flour Documents')).out, 'Documents/recipes/pancakes.txt\n');
  assert.equal((await run('find Documents -name "*.txt" | wc -l')).out, '4\n');
  assert.equal((await run('find . -type d -name recipes')).out, './Documents/recipes\n');
  assert.equal((await run('grep nothing-here Documents/todo.txt')).status, 1);
});

test('permissions and sudo', async () => {
  const { run, fs, inputs } = testShell();
  assert.match((await run('cat /etc/shadow')).out, /cat: \/etc\/shadow: Permission denied/);
  inputs.push('secret');
  assert.match((await run('sudo cat /etc/shadow')).out, /root:\$6\$/);
  assert.match((await run('echo x > /etc/hosts')).out, /bash: \/etc\/hosts: Permission denied/);
  await run('echo "echo hi from script" > s.sh');
  const denied = await run('./s.sh');
  assert.equal(denied.out, 'bash: ./s.sh: Permission denied\n');
  assert.equal(denied.status, 126);
  await run('chmod +x s.sh');
  assert.equal(fs.peek('/home/gast/s.sh').m, 0o755);
  assert.equal((await run('./s.sh')).out, 'hi from script\n');
  await run('chmod 600 s.sh');
  assert.match((await run('ls -l s.sh')).out, /^-rw------- /);
  await run('chmod u-r s.sh');
  assert.match((await run('cat s.sh')).out, /Permission denied/);
  assert.match((await run('whoami; sudo whoami')).out, /^gast\nroot\n$/);
});

test('scripts: arguments, if, for, while', async () => {
  const { run, fs } = testShell();
  fs.write('/home/gast/t.sh', [
    '#!/bin/bash',
    '# a comment',
    'NAME=$1',
    'if [ -z "$NAME" ]; then',
    '  echo "usage: $0 NAME"',
    '  exit 2',
    'fi',
    'for f in Documents/*.txt; do',
    '  echo "$NAME sees $f"',
    'done',
    'i=0',
    'while [ $i -lt 3 ]; do',
    '  i=$((i + 1))',
    'done',
    'echo "count $i, args $#"',
    '',
  ].join('\n'), 'gast');
  const none = await run('bash t.sh');
  assert.equal(none.out, 'usage: t.sh NAME\n');
  assert.equal(none.status, 2);
  assert.equal((await run('bash t.sh Ada extra')).out, 'Ada sees Documents/notes.txt\nAda sees Documents/todo.txt\ncount 3, args 2\n');
  assert.equal((await run('for n in 1 2 3; do echo $n; done')).out, '1\n2\n3\n');
  assert.equal((await run('if [ -d Documents ]; then echo dir; else echo no; fi')).out, 'dir\n');
  // a script cannot change the folder of the shell that started it
  fs.write('/home/gast/c.sh', 'cd /tmp\npwd\n', 'gast');
  assert.equal((await run('bash c.sh; pwd')).out, '/tmp\n/home/gast\n');
  assert.equal((await run('X=1; bash -c "echo [$X]"; export X; bash -c \'echo [$X]\'')).out, '[1]\n[1]\n');
});

test('unfinished input asks for more', async () => {
  const { sh } = testShell();
  assert.equal(sh.needsMore('echo "open'), true);
  assert.equal(sh.needsMore('for x in 1 2; do'), true);
  assert.equal(sh.needsMore('ls |'), true);
  assert.equal(sh.needsMore('echo done'), false);
  assert.equal(sh.needsMore('fi'), false);
});

test('syntax errors and unknown commands', async () => {
  const { run } = testShell();
  assert.match((await run('fi')).out, /syntax error near unexpected token `fi'/);
  const unknown = await run('frobnicate');
  assert.equal(unknown.out, 'bash: frobnicate: command not found\n');
  assert.equal(unknown.status, 127);
  assert.match((await run('ls | | wc')).out, /syntax error/);
});

test('processes and jobs', async () => {
  const { run, sh } = testShell();
  sh.spawn('python3 endless.py', { cpu: 98.7 });
  const pid = sh.sys.procs.find((p) => p.cmd.startsWith('python3')).pid;
  assert.match((await run('ps aux')).out, /python3 endless\.py/);
  assert.match((await run('kill 1')).out, /Operation not permitted/);
  assert.match((await run('kill 99999')).out, /No such process/);
  await run(`kill ${pid}`);
  assert.ok(!sh.sys.procs.some((p) => p.pid === pid));
  const bg = await run('sleep 300 &');
  assert.match(bg.out, /^\[1\] \d+\n$/);
  assert.match((await run('jobs')).out, /\[1\]\+ +Running +sleep 300 &/);
  await run('kill %1');
  assert.deepEqual(sh.takeNotices(), ['[1]+  Terminated              sleep 300']);
});

test('nano writes files', async () => {
  const { run, fs, edits } = testShell();
  edits.push('line one\nline two\n');
  await run('nano new.txt');
  assert.equal(fs.read('/home/gast/new.txt'), 'line one\nline two\n');
});

test('state survives JSON', async () => {
  const { run, sh } = testShell();
  await run('mkdir keep && cd keep && echo hi > a.txt && export COLOR=blue');
  const { loadShell } = await import('../public/js/shell/world.js');
  const copy = loadShell({ io: sh.io, lang: 'en', data: JSON.parse(JSON.stringify(sh)) });
  assert.equal(copy.cwd, '/home/gast/keep');
  assert.equal(copy.fs.read('/home/gast/keep/a.txt'), 'hi\n');
  assert.equal(copy.vars.COLOR, 'blue');
});
