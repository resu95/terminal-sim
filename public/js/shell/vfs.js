// Virtual file system. Nodes are plain objects so the whole tree survives JSON.
//   dir:  { t: 'd', c: { name: node }, m: mode, o: owner, mt: mtime }
//   file: { t: 'f', d: content, m: mode, o: owner, mt: mtime, bin?: true, sz?: bytes }

const MESSAGES = {
  ENOENT: 'No such file or directory',
  EACCES: 'Permission denied',
  EPERM: 'Operation not permitted',
  EISDIR: 'Is a directory',
  ENOTDIR: 'Not a directory',
  EEXIST: 'File exists',
  ENOTEMPTY: 'Directory not empty',
  EINVAL: 'Invalid argument',
};

export class FsError extends Error {
  constructor(code, path) {
    super(MESSAGES[code] || code);
    this.code = code;
    this.path = path;
  }
}

const R = 4, W = 2, X = 1;
export const PERM = { R, W, X };

export function mkdir(owner = 'root', mode = 0o755, mt = 0) {
  return { t: 'd', c: Object.create(null), m: mode, o: owner, mt };
}

export function mkfile(data = '', owner = 'root', mode = 0o644, mt = 0) {
  return { t: 'f', d: data, m: mode, o: owner, mt };
}

const encoder = new TextEncoder();
export function sizeOf(node) {
  if (node.t === 'd') return 4096;
  if (node.sz != null) return node.sz;
  return encoder.encode(node.d).length;
}

export function can(node, user, bit) {
  if (user === 'root') return true;
  const shift = node.o === user ? 6 : 0;
  return ((node.m >> shift) & bit) !== 0;
}

export function split(abs) {
  return abs.split('/').filter(Boolean);
}

export function dirname(abs) {
  const parts = split(abs);
  parts.pop();
  return '/' + parts.join('/');
}

export function basename(path) {
  const parts = split(path);
  return parts.length ? parts[parts.length - 1] : '/';
}

export function join(a, b) {
  return a.endsWith('/') ? a + b : a + '/' + b;
}

// JSON.parse gives ordinary objects; child maps must not inherit from Object.
function revive(node) {
  if (node.t !== 'd') return node;
  const c = Object.create(null);
  for (const name of Object.keys(node.c)) c[name] = revive(node.c[name]);
  node.c = c;
  return node;
}

export class Vfs {
  constructor(root) {
    this.root = root ? revive(root) : mkdir('root');
    this.clock = () => Date.now();
  }

  toJSON() {
    return this.root;
  }

  // Pure string work: makes any path absolute and removes "." and "..".
  resolve(path, cwd = '/') {
    const full = path.startsWith('/') ? path : cwd + '/' + path;
    const out = [];
    for (const part of full.split('/')) {
      if (!part || part === '.') continue;
      if (part === '..') out.pop();
      else out.push(part);
    }
    return '/' + out.join('/');
  }

  // Node at an absolute path, or null. No permission checks.
  peek(abs) {
    let node = this.root;
    for (const part of split(abs)) {
      if (node.t !== 'd' || !(part in node.c)) return null;
      node = node.c[part];
    }
    return node;
  }

  exists(abs) {
    return this.peek(abs) !== null;
  }

  isDir(abs) {
    const n = this.peek(abs);
    return !!n && n.t === 'd';
  }

  isFile(abs) {
    const n = this.peek(abs);
    return !!n && n.t === 'f';
  }

  // Node at an absolute path; throws like the real thing.
  get(abs, user = 'root') {
    let node = this.root;
    for (const part of split(abs)) {
      if (node.t !== 'd') throw new FsError('ENOTDIR', abs);
      if (!can(node, user, X)) throw new FsError('EACCES', abs);
      if (!(part in node.c)) throw new FsError('ENOENT', abs);
      node = node.c[part];
    }
    return node;
  }

  parentOf(abs, user) {
    const parent = this.get(dirname(abs), user);
    if (parent.t !== 'd') throw new FsError('ENOTDIR', abs);
    return parent;
  }

  read(abs, user = 'root') {
    const node = this.get(abs, user);
    if (node.t === 'd') throw new FsError('EISDIR', abs);
    if (!can(node, user, R)) throw new FsError('EACCES', abs);
    return node.d;
  }

  write(abs, data, user = 'root', append = false) {
    if (abs === '/dev/null') return;
    const name = basename(abs);
    const parent = this.parentOf(abs, user);
    const node = parent.c[name];
    if (node) {
      if (node.t === 'd') throw new FsError('EISDIR', abs);
      if (!can(node, user, W)) throw new FsError('EACCES', abs);
      node.d = append ? node.d + data : data;
      node.mt = this.clock();
      delete node.bin;
      delete node.sz;
      return;
    }
    if (!can(parent, user, W)) throw new FsError('EACCES', abs);
    parent.c[name] = mkfile(data, user, 0o644, this.clock());
    parent.mt = this.clock();
  }

  mkdir(abs, user = 'root', parents = false) {
    if (parents) {
      let path = '';
      for (const part of split(abs)) {
        path += '/' + part;
        const node = this.peek(path);
        if (!node) this.mkdir(path, user, false);
        else if (node.t !== 'd') throw new FsError('ENOTDIR', path);
      }
      return;
    }
    const name = basename(abs);
    if (abs === '/') throw new FsError('EEXIST', abs);
    const parent = this.parentOf(abs, user);
    if (name in parent.c) throw new FsError('EEXIST', abs);
    if (!can(parent, user, W)) throw new FsError('EACCES', abs);
    parent.c[name] = mkdir(user, 0o755, this.clock());
    parent.mt = this.clock();
  }

  list(abs, user = 'root') {
    const node = this.get(abs, user);
    if (node.t !== 'd') throw new FsError('ENOTDIR', abs);
    if (!can(node, user, R)) throw new FsError('EACCES', abs);
    return Object.keys(node.c).sort(compareNames);
  }

  remove(abs, user = 'root', recursive = false) {
    if (abs === '/') throw new FsError('EPERM', abs);
    const name = basename(abs);
    const parent = this.parentOf(abs, user);
    const node = parent.c[name];
    if (!node) throw new FsError('ENOENT', abs);
    if (!can(parent, user, W)) throw new FsError('EACCES', abs);
    if (node.t === 'd' && Object.keys(node.c).length) {
      if (!recursive) throw new FsError('ENOTEMPTY', abs);
      if (!can(node, user, W)) throw new FsError('EACCES', abs);
    }
    delete parent.c[name];
    parent.mt = this.clock();
  }

  // Moves a node to a new absolute path (the caller has resolved "into a directory").
  move(src, dst, user = 'root') {
    if (src === dst) return;
    if (dst === src || dst.startsWith(src + '/')) throw new FsError('EINVAL', dst);
    const from = this.parentOf(src, user);
    const node = from.c[basename(src)];
    if (!node) throw new FsError('ENOENT', src);
    const to = this.parentOf(dst, user);
    if (!can(from, user, W)) throw new FsError('EACCES', src);
    if (!can(to, user, W)) throw new FsError('EACCES', dst);
    const old = to.c[basename(dst)];
    if (old && old.t === 'd' && node.t !== 'd') throw new FsError('EISDIR', dst);
    if (old && old.t !== 'd' && node.t === 'd') throw new FsError('ENOTDIR', dst);
    if (old && old.t === 'd' && Object.keys(old.c).length) throw new FsError('ENOTEMPTY', dst);
    delete from.c[basename(src)];
    to.c[basename(dst)] = node;
    from.mt = to.mt = this.clock();
  }

  copy(src, dst, user = 'root') {
    const node = this.get(src, user);
    if (!can(node, user, R)) throw new FsError('EACCES', src);
    if (dst === src || dst.startsWith(src + '/')) throw new FsError('EINVAL', dst);
    const to = this.parentOf(dst, user);
    const old = to.c[basename(dst)];
    if (old) {
      if (old.t === 'd' && node.t !== 'd') throw new FsError('EISDIR', dst);
      if (!can(old, user, W)) throw new FsError('EACCES', dst);
    } else if (!can(to, user, W)) {
      throw new FsError('EACCES', dst);
    }
    const now = this.clock();
    const clone = (n) => {
      if (n.t === 'f') return { ...n, o: user, mt: now };
      const d = mkdir(user, n.m, now);
      for (const name of Object.keys(n.c)) d.c[name] = clone(n.c[name]);
      if (n.repo) d.repo = JSON.parse(JSON.stringify(n.repo));
      return d;
    };
    if (old && old.t === 'd' && node.t === 'd') {
      // merge into an existing directory, like cp -r does
      for (const name of Object.keys(node.c)) old.c[name] = clone(node.c[name]);
    } else {
      to.c[basename(dst)] = clone(node);
    }
    to.mt = now;
  }

  chmod(abs, mode, user = 'root') {
    const node = this.get(abs, user);
    if (user !== 'root' && node.o !== user) throw new FsError('EPERM', abs);
    node.m = mode & 0o777;
  }

  touch(abs, user = 'root') {
    const node = this.peek(abs);
    if (!node) return this.write(abs, '', user);
    this.get(abs, user);
    node.mt = this.clock();
  }

  // All paths below a directory, depth first, in listing order.
  walk(abs, visit, depth = 0) {
    const node = this.peek(abs);
    if (!node) return;
    if (visit(abs, node, depth) === false) return;
    if (node.t !== 'd') return;
    for (const name of Object.keys(node.c).sort(compareNames)) {
      this.walk(join(abs, name), visit, depth + 1);
    }
  }
}

// Same order a modern `ls` shows: case and leading dots do not matter much.
export function compareNames(a, b) {
  const ka = a.replace(/^\.+/, '').toLowerCase();
  const kb = b.replace(/^\.+/, '').toLowerCase();
  if (ka < kb) return -1;
  if (ka > kb) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

export function modeString(node) {
  const bits = 'rwxrwxrwx';
  let out = node.t === 'd' ? 'd' : '-';
  for (let i = 0; i < 9; i++) out += node.m & (1 << (8 - i)) ? bits[i] : '-';
  return out;
}
