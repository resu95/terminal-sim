// The course: six parts, each a few lessons and one mission.

import { start, navigate, look, missionNote, make, remove, missionCleanup } from './lessons-a.js';
import { read, search, pipes, missionLog, perms, procs, missionServer } from './lessons-b.js';
import { nano, script, missionBackup, git1, git2, missionGit } from './lessons-c.js';

export const PARTS = [
  { title: ['Grundlagen', 'Basics'], units: [start, navigate, look, missionNote] },
  { title: ['Dateien und Ordner', 'Files and folders'], units: [make, remove, missionCleanup] },
  { title: ['Lesen, suchen, verketten', 'Read, search, chain'], units: [read, search, pipes, missionLog] },
  { title: ['Rechte und Prozesse', 'Permissions and processes'], units: [perms, procs, missionServer] },
  { title: ['Editor und Skripte', 'Editor and scripts'], units: [nano, script, missionBackup] },
  { title: ['Git', 'Git'], units: [git1, git2, missionGit] },
];

export const UNITS = PARTS.flatMap((part, p) => part.units.map((unit) => Object.assign(unit, { part: p })));

export function unitById(id) {
  return UNITS.find((u) => u.id === id) || null;
}

export function nextUnit(id) {
  const i = UNITS.findIndex((u) => u.id === id);
  return i >= 0 && i + 1 < UNITS.length ? UNITS[i + 1] : null;
}

export function prevUnit(id) {
  const i = UNITS.findIndex((u) => u.id === id);
  return i > 0 ? UNITS[i - 1] : null;
}
