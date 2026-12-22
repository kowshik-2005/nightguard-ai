import { createHash, randomUUID } from 'node:crypto';
import { closeSync, constants, fstatSync, fsyncSync, lstatSync, mkdirSync, mkdtempSync, openSync, readSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const limit = 64 * 1024;
export const digest = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
export function requireSafe(condition: unknown): asserts condition {
  if (!condition) throw new Error('Policy denied');
}

function directory(parent: string, name: string) {
  const path = join(parent, name);
  if (!lstatSync(path, { throwIfNoEntry: false })) mkdirSync(path, { mode: 0o700 });
  requireSafe(lstatSync(path).isDirectory() && realpathSync.native(path) === path);
  return path;
}

export function freshRoot() {
  requireSafe(realpathSync('.') === base);
  const parent = directory(directory(base, '.omega'), 'workspace');
  return mkdtempSync(join(parent, 'm2-'));
}

function identity(path: string) {
  const stat = lstatSync(path, { bigint: true });
  requireSafe(stat.isDirectory() && realpathSync.native(path) === path);
  return `${stat.dev}:${stat.ino}`;
}

export function load(path: string) {
  const stat = lstatSync(path, { bigint: true });
  requireSafe(stat.isFile() && stat.nlink === 1n && stat.size <= BigInt(limit) && realpathSync.native(path) === path);
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const opened = fstatSync(fd, { bigint: true });
    requireSafe(opened.ino === stat.ino && opened.dev === stat.dev && opened.nlink === 1n);
    const data = Buffer.alloc(limit + 1);
    const size = readSync(fd, data, 0, data.length, 0);
    requireSafe(size === Number(stat.size) && size <= limit);
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data.subarray(0, size));
    requireSafe(!/[\x00-\x08\x0b-\x1f\x7f]/.test(text.replaceAll('\r\n', '\n')));
    return text;
  } finally { closeSync(fd); }
}

export const sensitive = (text: string) => /(?:password|secret|token|api[_-]?key|authorization|credential|private key|bearer\s|gh[pousr]_|sk-|AKIA[A-Z0-9]{16}|[a-z0-9+/=_-]{48,})/i.test(text);
export function readStaged(root: string, name: string) {
  requireSafe(dirname(root) === join(base, '.omega', 'workspace') && /^m2-[a-zA-Z0-9]+$/.test(basename(root)));
  requireSafe(['launcher.cjs', 'package.json', 'child.cjs'].includes(name));
  identity(root);
  return load(join(root, name));
}

export function manifestFile(name: string) {
  requireSafe(['package.json', 'candidate.json', 'rejected.json', 'malformed.json'].includes(name));
  const fixture = join(base, 'fixtures', 'maintenance');
  identity(join(base, 'fixtures'));
  identity(fixture);
  const text = load(join(fixture, name));
  requireSafe(!sensitive(text));
  return text;
}

// Cursor offsets use the original UTF-16 path order, independent of host locale.
function comparePaths(a: string, b: string) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

const approved = ['package.json', 'omega.eval.json', 'omega.simulation.json', 'quickstart.ts', 'README.md'];
export type Approval = (change: Readonly<{path: string; prior: string; sha256: string; bytes: number}>) => Promise<boolean>;

// Only the reviewed public dependency declaration is non-secret. Do not exempt
// the package name in prompts, scratch data, other versions or arbitrary files.
export function sensitiveFile(text: string, path: string) {
  if (path !== 'package.json') return sensitive(text);
  return sensitive(text.replace(/^    "gpt-tokenizer": "4\.1\.2"(?=,?\r?$)/m, ''));
}

export function excerpt(text: string, start: number, count: number, path = '') {
  // Screen the entire file before slicing so a range cannot split a credential.
  return sensitiveFile(text, path) ? '[redacted]' : text.slice(start, start + count);
}

// A logical view, not an arbitrary filesystem browser. Only this run's registered files are visible.
export function workspace() {
  const files = new Map<string, string>();
  const dirs = new Map<string, string>();
  let root = '';
  function verify() {
    for (const [path, id] of dirs) requireSafe(identity(path) === id);
  }
  function read(path: string) {
    if (approved.includes(path)) return load(join(base, path));
    verify();
    requireSafe(files.has(path));
    const text = load(join(root, path));
    requireSafe(digest(text) === files.get(path));
    return text;
  }
  function list(path: string) {
    requireSafe(['.', 'scratch', 'artifacts'].includes(path));
    if (path === '.') return [...approved, 'scratch', 'artifacts'].sort(comparePaths);
    verify();
    return [...files.keys()].filter(p => p.startsWith(path + '/')).map(p => p.slice(path.length + 1)).sort(comparePaths);
  }
  function current(path: string) {
    verify();
    if (files.has(path)) return digest(read(path));
    requireSafe(files.size < 64 && (!root || !lstatSync(join(root, path), { throwIfNoEntry: false })));
    return 'absent';
  }
  async function write(path: string, text: string, prior: string, approve: Approval) {
    requireSafe(/^(scratch|artifacts)\/[a-z][a-z0-9_-]{0,47}\.(txt|json|md|mjs)$/.test(path));
    requireSafe(!/\/(con|prn|aux|nul|com\d|lpt\d)\./.test(path));
    requireSafe(Buffer.byteLength(text) <= 16384 && Buffer.from(text).toString() === text && !sensitive(text));
    requireSafe(!/[\x00-\x08\x0b-\x1f\x7f]/.test(text.replaceAll('\r\n', '\n')) && prior === current(path));
    const sha256 = digest(text);
    requireSafe(await approve(Object.freeze({ path, prior, sha256, bytes: Buffer.byteLength(text) })) === true);
    if (!root) {
      root = freshRoot();
      for (const dir of [root, directory(root, 'scratch'), directory(root, 'artifacts')]) dirs.set(dir, identity(dir));
    }
    requireSafe(current(path) === prior);
    const tmp = resolve(root, randomUUID());
    const fd = openSync(tmp, 'wx', 0o600);
    try {
      try { writeFileSync(fd, text); fsyncSync(fd); } finally { closeSync(fd); }
      requireSafe(current(path) === prior);
      renameSync(tmp, join(root, path));
      files.set(path, sha256);
      return { path, sha256 };
    } finally { verify(); rmSync(tmp, { force: true }); }
  }
  return { list, read, write, verify, get root() { return root; } };
}
