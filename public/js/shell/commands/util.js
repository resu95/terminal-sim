// Helpers shared by the commands.

export function lines(text) {
  if (text === '') return [];
  const out = text.split('\n');
  if (out[out.length - 1] === '') out.pop();
  return out;
}

const SGR = { red: 31, green: 32, yellow: 33, blue: 34, magenta: 35, cyan: 36, dim: 2, bold: 1 };

export function paint(on, color, s) {
  return on ? `\x1b[${SGR[color]}m${s}\x1b[0m` : s;
}

export function stripSgr(s) {
  return s.replace(/\x1b\[[0-9;]*m/g, '');
}

// Splits arguments into flags and operands.
//   flags:  string of letters that are switches, e.g. 'laR'
//   valued: string of letters that take a value, e.g. 'n'
// Returns { o: { l: true, n: '5' }, rest: [...], bad: 'x' | null }
export function parseOpts(args, flags = '', valued = '') {
  const o = {};
  const rest = [];
  let bad = null;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') {
      rest.push(...args.slice(i + 1));
      break;
    }
    if (a.length < 2 || a[0] !== '-' || a.startsWith('--')) {
      rest.push(a);
      continue;
    }
    for (let j = 1; j < a.length; j++) {
      const c = a[j];
      if (valued.includes(c)) {
        const inline = a.slice(j + 1);
        o[c] = inline !== '' ? inline : args[++i];
        break;
      }
      if (flags.includes(c)) o[c] = true;
      else if (bad === null) bad = c;
    }
  }
  return { o, rest, bad };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const pad = (n, w = 2) => String(n).padStart(w, '0');

// "Dec 26 21:37", or "Dec 26  2025" when older than half a year
export function lsDate(ms, now) {
  const d = new Date(ms);
  const head = `${MONTHS[d.getMonth()]} ${String(d.getDate()).padStart(2, ' ')}`;
  if (Math.abs(now - ms) > 183 * 86400000) return `${head}  ${d.getFullYear()}`;
  return `${head} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// "Sat Dec 26 21:37:00 2026 +0100", the way git prints it
export function gitDate(ms) {
  const d = new Date(ms);
  const off = -d.getTimezoneOffset();
  const tz = (off < 0 ? '-' : '+') + pad(Math.floor(Math.abs(off) / 60)) + pad(Math.abs(off) % 60);
  return `${DAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${d.getFullYear()} ${tz}`;
}

export function strftime(fmt, d, lang) {
  const loc = lang === 'de' ? 'de-CH' : 'en-GB';
  const map = {
    Y: () => d.getFullYear(),
    y: () => pad(d.getFullYear() % 100),
    m: () => pad(d.getMonth() + 1),
    d: () => pad(d.getDate()),
    e: () => String(d.getDate()).padStart(2, ' '),
    H: () => pad(d.getHours()),
    M: () => pad(d.getMinutes()),
    S: () => pad(d.getSeconds()),
    F: () => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    T: () => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`,
    R: () => `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    A: () => d.toLocaleDateString(loc, { weekday: 'long' }),
    a: () => d.toLocaleDateString(loc, { weekday: 'short' }),
    B: () => d.toLocaleDateString(loc, { month: 'long' }),
    b: () => d.toLocaleDateString(loc, { month: 'short' }),
    j: () => pad(Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000), 3),
    s: () => Math.floor(d.getTime() / 1000),
    u: () => d.getDay() || 7,
    n: () => '\n',
    '%': () => '%',
  };
  return fmt.replace(/%([A-Za-z%])/g, (m, c) => (map[c] ? String(map[c]()) : m));
}

export function humanSize(n) {
  if (n < 1024) return String(n);
  const units = ['K', 'M', 'G', 'T'];
  let v = n;
  let u = -1;
  while (v >= 1024 && u < units.length - 1) {
    v /= 1024;
    u++;
  }
  return (v < 10 ? v.toFixed(1) : String(Math.round(v))) + units[u];
}

// Words in columns, filled top to bottom, like ls prints them.
export function columns(items, width, plainLength = (s) => s.length) {
  if (!items.length) return '';
  const longest = Math.max(...items.map(plainLength));
  const colWidth = longest + 2;
  const cols = Math.max(1, Math.floor((width + 2) / colWidth));
  const rows = Math.ceil(items.length / cols);
  let out = '';
  for (let r = 0; r < rows; r++) {
    let line = '';
    for (let c = 0; c < cols; c++) {
      const item = items[c * rows + r];
      if (item === undefined) continue;
      const last = (c + 1) * rows + r >= items.length;
      line += last ? item : item + ' '.repeat(colWidth - plainLength(item));
    }
    out += line.replace(/\s+$/, '') + '\n';
  }
  return out;
}

// Line diff as a list of { op: ' ' | '-' | '+', line }.
export function diffLines(a, b) {
  const n = a.length;
  const m = b.length;
  const lcs = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const out = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ op: ' ', line: a[i] });
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      out.push({ op: '-', line: a[i++] });
    } else {
      out.push({ op: '+', line: b[j++] });
    }
  }
  while (i < n) out.push({ op: '-', line: a[i++] });
  while (j < m) out.push({ op: '+', line: b[j++] });
  return out;
}

// Unified diff hunks ("@@ -1,3 +1,4 @@" and the lines below), without file header.
export function unifiedHunks(oldText, newText, color = false, context = 3) {
  const ops = diffLines(lines(oldText), lines(newText));
  if (!ops.some((o) => o.op !== ' ')) return '';
  const keep = new Array(ops.length).fill(false);
  ops.forEach((o, i) => {
    if (o.op === ' ') return;
    for (let k = Math.max(0, i - context); k <= Math.min(ops.length - 1, i + context); k++) keep[k] = true;
  });
  let out = '';
  let oldNo = 1;
  let newNo = 1;
  let i = 0;
  while (i < ops.length) {
    if (!keep[i]) {
      if (ops[i].op !== '+') oldNo++;
      if (ops[i].op !== '-') newNo++;
      i++;
      continue;
    }
    const startOld = oldNo;
    const startNew = newNo;
    let body = '';
    let countOld = 0;
    let countNew = 0;
    while (i < ops.length && keep[i]) {
      const { op, line } = ops[i];
      const text = op + line;
      body += (op === '+' ? paint(color, 'green', text) : op === '-' ? paint(color, 'red', text) : text) + '\n';
      if (op !== '+') {
        oldNo++;
        countOld++;
      }
      if (op !== '-') {
        newNo++;
        countNew++;
      }
      i++;
    }
    const range = (start, count) => (count === 1 ? `${start}` : `${count === 0 ? start - 1 : start},${count}`);
    out += paint(color, 'cyan', `@@ -${range(startOld, countOld)} +${range(startNew, countNew)} @@`) + '\n' + body;
  }
  return out;
}

export function diffStat(oldText, newText) {
  const ops = diffLines(lines(oldText), lines(newText));
  return {
    add: ops.filter((o) => o.op === '+').length,
    del: ops.filter((o) => o.op === '-').length,
  };
}
