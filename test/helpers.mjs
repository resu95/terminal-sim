// A shell without a screen: output is collected, keyboard input comes from a list.

import { makeShell } from '../public/js/shell/world.js';

export function testShell({ lang = 'en', setup, inputs = [], edits = [] } = {}) {
  let buffer = '';
  const io = {
    columns: 80,
    write: (s) => { buffer += s; },
    readLine: async () => (inputs.length ? inputs.shift() : null),
    sleep: async () => {},
    tick: async () => {},
    clear: () => { buffer = ''; },
    pager: async (title, text) => { buffer += text; },
    // each entry of `edits` is the text typed into nano, saved under the given name
    edit: async ({ name, save }) => {
      if (edits.length) save(edits.shift(), name);
    },
  };
  const sh = makeShell({ io, lang, setup });
  const run = async (line) => {
    buffer = '';
    const status = await sh.run(line);
    return { out: buffer.replace(/\x1b\[[0-9;]*m/g, ''), raw: buffer, status };
  };
  return { sh, run, fs: sh.fs, inputs, edits };
}
