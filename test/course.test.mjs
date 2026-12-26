// Plays every lesson and mission with its model solution, in both languages.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshShell } from '../public/js/shell/world.js';
import { UNITS } from '../public/js/content/index.js';
import { makeCheck, checkGoals } from '../public/js/content/checks.js';

// What gets typed into nano, and at password or other prompts, per unit and step.
const NANO = {
  'nano:0': ['Hello\n'],
  'nano:2': ['Invitation\n\nDear friends\nWe are celebrating on 3 May from 6 pm in our garden.\n'],
  'nano:3': ['Hello\nSecond line\n'],
  'nano:4': ['Bread\nMilk\n'],
  'script:0': ['#!/bin/bash\necho "Hello from the script"\n'],
  'script:3': ['#!/bin/bash\necho "Hello $1, good to see you."\n'],
  'script:5': ['#!/bin/bash\nfor f in *.sh; do\n  echo "Found: $f"\ndone\n'],
  'script:6': ['#!/bin/bash\nif [ -f "$1" ]; then\n  echo "$1 exists."\nelse\n  echo "$1 is missing."\nfi\n'],
};
const INTERRUPT = { 'procs:2': true };

const MISSIONS = {
  'm-note': { run: ['cd mira/travel/oslo', 'ls -a', 'cat .wifi.txt', 'cd'] },
  'm-cleanup': { run: ['mkdir images docs', 'mv *.jpg images', 'mv *.pdf docs', 'rm *.tmp'] },
  'm-log': {
    run: ['mkdir report', 'grep ERROR shop.log > report/errors.txt', 'grep -c ERROR shop.log > report/count.txt',
      'sort visitors.txt | uniq -c | sort -nr | head -n 3 > report/top3.txt'],
  },
  'm-server': { run: ['ps aux', 'kill $(pgrep -f thumbnail)', 'kill -9 $(pgrep -f thumbnail)', 'chmod +x tools/cleanup.sh', './tools/cleanup.sh'] },
  'm-backup': {
    run: ['nano backup.sh', 'chmod +x backup.sh', './backup.sh', './backup.sh'],
    edits: ['#!/bin/bash\nmkdir -p backup\ncp notes/*.txt backup\n'],
  },
  'm-git': {
    run: ['git merge luca', 'nano risotto.txt', 'git add risotto.txt', 'git commit -m "Merge luca"'],
    edits: ['Risotto\n\n350 g rice\n1 onion\n1 l stock\n'],
  },
};

function makeIo() {
  const io = {
    columns: 80,
    buffer: '',
    edits: [],
    interruptSleep: false,
    write: (s) => { io.buffer += s; },
    readLine: async () => 'x',
    tick: async () => {},
    clear: () => {},
    pager: async (title, text) => { io.buffer += text; },
    sleep: async () => {
      if (io.interruptSleep) {
        const { Interrupt } = await import('../public/js/shell/errors.js');
        throw new Interrupt();
      }
    },
    edit: async ({ name, save }) => {
      if (io.edits.length) save(io.edits.shift(), name);
    },
  };
  return io;
}

async function open(unit, lang) {
  const io = makeIo();
  const { sh, b, t } = freshShell({ io, lang });
  if (unit.setup) await unit.setup(b, t, sh);
  sh.status = 0;
  const run = async (line) => {
    io.buffer = '';
    const status = await sh.run(line);
    return { line, status, out: io.buffer.replace(/\x1b\[[0-9;]*m/g, '') };
  };
  return { sh, io, run };
}

for (const lang of ['de', 'en']) {
  for (const unit of UNITS) {
    test(`${unit.id} (${lang})`, async () => {
      const { sh, io, run } = await open(unit, lang);
      if (unit.kind === 'mission') {
        const plan = MISSIONS[unit.id];
        assert.ok(plan, 'mission has a model solution');
        io.edits = [...(plan.edits || [])];
        let done = checkGoals(unit, { sh, memo: {} });
        const memo = {};
        assert.ok(!done.every(Boolean), 'mission is not solved before it starts');
        for (const line of plan.run) {
          const r = await run(line);
          done = checkGoals(unit, { sh, ...r, memo }, done);
        }
        assert.deepEqual(done, unit.goals.map(() => true), `goals after: ${plan.run.join(' ; ')}`);
        return;
      }
      for (const [i, step] of unit.steps.entries()) {
        const key = `${unit.id}:${i}`;
        io.edits = [...(NANO[key] || [])];
        io.interruptSleep = !!INTERRUPT[key];
        const lines = Array.isArray(step.sol) ? step.sol : step.sol[lang];
        const before = makeCheck({ sh });
        let passedEarly = false;
        try {
          passedEarly = !!step.ok(before);
        } catch {
          passedEarly = false;
        }
        assert.equal(passedEarly, false, `step ${i + 1} is not done before anything is typed`);
        let r;
        for (const line of lines) r = await run(line);
        assert.ok(step.ok(makeCheck({ sh, ...r })), `step ${i + 1} accepts: ${lines.join(' ; ')}\noutput: ${r.out}`);
      }
    });
  }
}

test('every text exists in both languages', () => {
  const pairs = [];
  for (const u of UNITS) {
    pairs.push(u.title, u.blurb, u.done);
    if (u.intro) pairs.push(u.intro);
    for (const s of u.steps || []) pairs.push(s.task, ...(s.say ? [s.say] : []), ...(s.hint ? [s.hint] : []));
    for (const g of u.goals || []) pairs.push(g.text, ...(g.hint ? [g.hint] : []));
  }
  for (const pair of pairs) {
    assert.ok(Array.isArray(pair) && pair.length === 2 && pair.every((s) => typeof s === 'string' && s.trim()), JSON.stringify(pair));
  }
  assert.equal(new Set(UNITS.map((u) => u.id)).size, UNITS.length);
});
