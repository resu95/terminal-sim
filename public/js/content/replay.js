// Plays model solutions without a screen. The page uses it to step back and forward
// through a lesson, the tests use it to prove that every lesson can be solved.

import { freshShell } from '../shell/world.js';
import { Interrupt } from '../shell/errors.js';
import { makeCheck } from './checks.js';

// What gets typed into nano while a model solution runs, per unit and step.
export const EDITS = {
  'nano:0': ['Hello\n'],
  'nano:2': ['Invitation\n\nDear friends\nWe are celebrating on 3 May from 6 pm in our garden.\n'],
  'nano:3': ['Hello\nSecond line\n'],
  'nano:4': ['Bread\nMilk\n'],
  'script:0': ['#!/bin/bash\necho "Hello from the script"\n'],
  'script:3': ['#!/bin/bash\necho "Hello $1, good to see you."\n'],
  'script:5': ['#!/bin/bash\nfor f in *.sh; do\n  echo "Found: $f"\ndone\n'],
  'script:6': ['#!/bin/bash\nif [ -f "$1" ]; then\n  echo "$1 exists."\nelse\n  echo "$1 is missing."\nfi\n'],
};

// Steps whose solution ends with Ctrl+C.
export const INTERRUPTS = { 'procs:2': true };

// An io without a screen: collects output, answers prompts, types into nano.
export function replayIo() {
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
      if (io.interruptSleep) throw new Interrupt();
    },
    edit: async ({ name, save }) => {
      if (io.edits.length) save(io.edits.shift(), name);
    },
  };
  return io;
}

export function solutionLines(step, lang) {
  return Array.isArray(step.sol) ? step.sol : step.sol[lang];
}

// Runs the model solution of one step in the given shell. The shell's own io is put back afterwards.
export async function playStep(sh, unit, i, lang) {
  const step = unit.steps[i];
  const lines = solutionLines(step, lang);
  const io = replayIo();
  const key = `${unit.id}:${i}`;
  io.edits = [...(EDITS[key] || [])];
  io.interruptSleep = !!INTERRUPTS[key];
  const keep = sh.io;
  sh.io = io;
  let result = { line: '', out: '', status: 0 };
  let ok = false;
  try {
    for (const line of lines) {
      io.buffer = '';
      const status = await sh.run(line);
      result = { line, status, out: io.buffer.replace(/\x1b\[[0-9;]*m/g, '') };
    }
    ok = !!step.ok(makeCheck({ sh, ...result }));
  } catch {
    ok = false;
  } finally {
    sh.io = keep;
    sh.takeNotices();
  }
  return { lines, ok, result };
}

// The world of a lesson as it is when step `k` begins: fresh, set up, steps 0..k-1 solved.
export async function worldAt(unit, k, lang, io) {
  const { sh, b, t } = freshShell({ io, lang });
  if (unit.setup) await unit.setup(b, t, sh);
  sh.status = 0;
  for (let i = 0; i < k && i < unit.steps.length; i++) await playStep(sh, unit, i, lang);
  sh.sys.history.length = 0;
  sh.sys.notices.length = 0;
  return sh;
}
