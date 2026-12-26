// Shell grammar: tokens, then a small syntax tree.
//
// A word is a list of parts:
//   { s: 'text', q: 0|1 }   literal; q=1 means quoted (no globbing, no splitting)
//   { v: 'NAME', q }        variable
//   { sub: 'command', q }   $(command) or `command`
//   { ar: 'expr', q }       $((expr))

export class Incomplete extends Error {}
export class SyntaxErr extends Error {}

const BREAK = ' \t\n|;&<>()';
const SPECIAL_VARS = '?#@*$!0123456789';

function isNameStart(c) {
  return /[A-Za-z_]/.test(c);
}

export function tokenize(src) {
  const tokens = [];
  const n = src.length;
  let i = 0;

  const op = (v, len) => {
    tokens.push({ type: 'op', v });
    i += len;
  };

  function readDollar(parts, q) {
    // src[i] === '$'
    if (src.startsWith('$((', i)) {
      let depth = 0;
      let j = i + 3;
      for (; j < n; j++) {
        if (src[j] === '(') depth++;
        else if (src[j] === ')') {
          if (depth === 0 && src[j + 1] === ')') break;
          depth--;
        }
      }
      if (j >= n) throw new Incomplete();
      parts.push({ ar: src.slice(i + 3, j), q });
      i = j + 2;
      return;
    }
    if (src[i + 1] === '(') {
      let depth = 1;
      let j = i + 2;
      for (; j < n; j++) {
        const c = src[j];
        if (c === '\\') j++;
        else if (c === "'") {
          j = src.indexOf("'", j + 1);
          if (j < 0) throw new Incomplete();
        } else if (c === '(') depth++;
        else if (c === ')' && --depth === 0) break;
      }
      if (j >= n) throw new Incomplete();
      parts.push({ sub: src.slice(i + 2, j), q });
      i = j + 1;
      return;
    }
    if (src[i + 1] === '{') {
      const j = src.indexOf('}', i + 2);
      if (j < 0) throw new Incomplete();
      parts.push({ v: src.slice(i + 2, j), q });
      i = j + 1;
      return;
    }
    const c = src[i + 1];
    if (c !== undefined && isNameStart(c)) {
      let j = i + 2;
      while (j < n && /[A-Za-z0-9_]/.test(src[j])) j++;
      parts.push({ v: src.slice(i + 1, j), q });
      i = j;
      return;
    }
    if (c !== undefined && SPECIAL_VARS.includes(c)) {
      parts.push({ v: c, q });
      i += 2;
      return;
    }
    lit(parts, '$', q);
    i++;
  }

  function lit(parts, s, q) {
    const last = parts[parts.length - 1];
    if (last && 's' in last && last.q === q) last.s += s;
    else parts.push({ s, q });
  }

  function readWord() {
    const parts = [];
    while (i < n) {
      const c = src[i];
      if (BREAK.includes(c)) break;
      if (c === '\\') {
        if (i + 1 >= n) throw new Incomplete();
        if (src[i + 1] !== '\n') lit(parts, src[i + 1], 1);
        i += 2;
      } else if (c === "'") {
        const j = src.indexOf("'", i + 1);
        if (j < 0) throw new Incomplete();
        lit(parts, src.slice(i + 1, j), 1);
        i = j + 1;
      } else if (c === '"') {
        i++;
        lit(parts, '', 1);
        for (;;) {
          if (i >= n) throw new Incomplete();
          const d = src[i];
          if (d === '"') {
            i++;
            break;
          }
          if (d === '\\' && i + 1 < n && '$"\\`\n'.includes(src[i + 1])) {
            if (src[i + 1] !== '\n') lit(parts, src[i + 1], 1);
            i += 2;
          } else if (d === '$') {
            readDollar(parts, 1);
          } else if (d === '`') {
            readBacktick(parts, 1);
          } else {
            lit(parts, d, 1);
            i++;
          }
        }
      } else if (c === '$') {
        readDollar(parts, 0);
      } else if (c === '`') {
        readBacktick(parts, 0);
      } else {
        lit(parts, c, 0);
        i++;
      }
    }
    return { type: 'word', parts };
  }

  function readBacktick(parts, q) {
    const j = src.indexOf('`', i + 1);
    if (j < 0) throw new Incomplete();
    parts.push({ sub: src.slice(i + 1, j), q });
    i = j + 1;
  }

  while (i < n) {
    const c = src[i];
    if (c === ' ' || c === '\t') {
      i++;
    } else if (c === '\\' && src[i + 1] === '\n') {
      i += 2;
    } else if (c === '\\' && i + 1 >= n) {
      throw new Incomplete();
    } else if (c === '#') {
      while (i < n && src[i] !== '\n') i++;
    } else if (c === '\n') {
      op('\n', 1);
    } else if (src.startsWith('2>&1', i)) {
      op('2>&1', 4);
    } else if (src.startsWith('2>>', i)) {
      op('2>>', 3);
    } else if (src.startsWith('2>', i)) {
      op('2>', 2);
    } else if (src.startsWith('&&', i)) {
      op('&&', 2);
    } else if (src.startsWith('||', i)) {
      op('||', 2);
    } else if (src.startsWith('>>', i)) {
      op('>>', 2);
    } else if ('|;&<>()'.includes(c)) {
      op(c, 1);
    } else {
      tokens.push(readWord());
    }
  }
  return tokens;
}

const RESERVED = ['if', 'then', 'elif', 'else', 'fi', 'for', 'in', 'do', 'done', 'while', 'until'];
const REDIRECTS = ['>', '>>', '<', '2>', '2>>'];

function plain(tok) {
  if (!tok || tok.type !== 'word' || tok.parts.length !== 1) return null;
  const p = tok.parts[0];
  return 's' in p && p.q === 0 ? p.s : null;
}

function show(tok) {
  if (!tok) return 'newline';
  if (tok.type === 'op') return tok.v === '\n' ? 'newline' : tok.v;
  return tok.parts.map((p) => ('s' in p ? p.s : '$' + (p.v || '(...)'))).join('');
}

export function parse(src) {
  const toks = tokenize(src);
  let pos = 0;

  const peek = () => toks[pos];
  const next = () => toks[pos++];
  const isOp = (v) => {
    const t = toks[pos];
    return !!t && t.type === 'op' && t.v === v;
  };
  const isRes = (w) => plain(toks[pos]) === w;
  const unexpected = (tok) => new SyntaxErr(`syntax error near unexpected token \`${show(tok)}'`);

  function skipNewlines() {
    while (isOp('\n')) pos++;
  }

  function expectRes(word) {
    skipNewlines();
    if (pos >= toks.length) throw new Incomplete();
    if (!isRes(word)) throw unexpected(peek());
    pos++;
  }

  function parseList(stop) {
    const items = [];
    for (;;) {
      skipNewlines();
      while (isOp(';')) {
        if (!items.length) throw unexpected(peek());
        pos++;
        skipNewlines();
      }
      if (pos >= toks.length) {
        if (stop.length) throw new Incomplete();
        break;
      }
      if (isOp(')')) {
        if (stop.includes(')')) break;
        throw unexpected(peek());
      }
      const word = plain(peek());
      if (stop.includes(word)) break;
      const node = parseAndOr();
      let bg = false;
      if (isOp('&')) {
        bg = true;
        pos++;
      } else if (isOp(';') || isOp('\n')) {
        pos++;
      } else if (pos < toks.length && !stop.includes(plain(peek())) && !isOp(')')) {
        throw unexpected(peek());
      }
      items.push({ node, bg });
    }
    return { type: 'list', items };
  }

  function parseAndOr() {
    const first = parsePipe();
    const rest = [];
    while (isOp('&&') || isOp('||')) {
      const o = next().v;
      skipNewlines();
      if (pos >= toks.length) throw new Incomplete();
      rest.push({ op: o, node: parsePipe() });
    }
    return rest.length ? { type: 'andor', first, rest } : first;
  }

  function parsePipe() {
    let neg = false;
    if (isRes('!')) {
      neg = true;
      pos++;
    }
    const cmds = [parseCommand()];
    while (isOp('|')) {
      pos++;
      skipNewlines();
      if (pos >= toks.length) throw new Incomplete();
      cmds.push(parseCommand());
    }
    return cmds.length === 1 && !neg ? cmds[0] : { type: 'pipe', cmds, neg };
  }

  function parseRedirs(redirs) {
    for (;;) {
      const t = peek();
      if (!t || t.type !== 'op') return;
      if (t.v === '2>&1') {
        pos++;
        redirs.push({ op: '2>&1' });
      } else if (REDIRECTS.includes(t.v)) {
        pos++;
        const target = peek();
        if (!target) throw new SyntaxErr("syntax error near unexpected token `newline'");
        if (target.type !== 'word') throw unexpected(target);
        pos++;
        redirs.push({ op: t.v, word: target });
      } else {
        return;
      }
    }
  }

  function parseCommand() {
    const tok = peek();
    if (!tok) throw new Incomplete();
    const word = plain(tok);

    if (word === 'if') {
      pos++;
      const clauses = [];
      let otherwise = null;
      let cond = parseList(['then']);
      expectRes('then');
      let body = parseList(['elif', 'else', 'fi']);
      clauses.push({ cond, body });
      for (;;) {
        if (isRes('elif')) {
          pos++;
          cond = parseList(['then']);
          expectRes('then');
          body = parseList(['elif', 'else', 'fi']);
          clauses.push({ cond, body });
        } else if (isRes('else')) {
          pos++;
          otherwise = parseList(['fi']);
        } else {
          break;
        }
      }
      expectRes('fi');
      const node = { type: 'if', clauses, otherwise, redirs: [] };
      parseRedirs(node.redirs);
      return node;
    }

    if (word === 'for') {
      pos++;
      const name = plain(next());
      if (!name || !/^[A-Za-z_]\w*$/.test(name)) {
        if (pos > toks.length) throw new Incomplete();
        throw new SyntaxErr('syntax error: bad for loop variable');
      }
      skipNewlines();
      const words = [];
      if (pos >= toks.length) throw new Incomplete();
      if (isRes('in')) {
        pos++;
        while (peek() && peek().type === 'word') words.push(next());
      }
      if (isOp(';')) pos++;
      expectRes('do');
      const body = parseList(['done']);
      expectRes('done');
      const node = { type: 'for', name, words, body, redirs: [] };
      parseRedirs(node.redirs);
      return node;
    }

    if (word === 'while' || word === 'until') {
      pos++;
      const cond = parseList(['do']);
      expectRes('do');
      const body = parseList(['done']);
      expectRes('done');
      const node = { type: 'while', until: word === 'until', cond, body, redirs: [] };
      parseRedirs(node.redirs);
      return node;
    }

    if (tok.type === 'op' && tok.v === '(') {
      pos++;
      const body = parseList([')']);
      if (!isOp(')')) throw new Incomplete();
      pos++;
      const node = { type: 'group', body, redirs: [] };
      parseRedirs(node.redirs);
      return node;
    }

    if (RESERVED.includes(word) && word !== 'in') throw unexpected(tok);
    return parseSimple();
  }

  function parseSimple() {
    const node = { type: 'simple', assigns: [], words: [], redirs: [] };
    for (;;) {
      const t = peek();
      if (!t) break;
      if (t.type === 'word') {
        const first = t.parts[0];
        const m = !node.words.length && first && 's' in first && first.q === 0 && /^([A-Za-z_]\w*)=/.exec(first.s);
        if (m) {
          const rest = first.s.slice(m[0].length);
          const parts = t.parts.slice(1);
          if (rest) parts.unshift({ s: rest, q: 0 });
          node.assigns.push({ name: m[1], word: { type: 'word', parts } });
        } else {
          node.words.push(t);
        }
        pos++;
      } else {
        const before = node.redirs.length;
        parseRedirs(node.redirs);
        if (node.redirs.length === before) break;
      }
    }
    if (!node.assigns.length && !node.words.length && !node.redirs.length) {
      if (!peek()) throw new Incomplete();
      throw unexpected(peek());
    }
    return node;
  }

  const list = parseList([]);
  if (pos < toks.length) throw unexpected(peek());
  return list;
}
