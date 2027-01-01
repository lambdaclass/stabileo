/**
 * The one folder the server reads and writes. Every path is resolved inside it and checked again
 * against the file system as it is when the file is opened: the nearest existing ancestor's real
 * path, no link as the last component, the opened file's identity against its real path. Writes go
 * to a fresh temporary name and are published with a hard link, which fails when the name exists,
 * so "do not overwrite" holds even when another process writes the same name meanwhile. Node only.
 */
import { randomBytes } from 'node:crypto';
import { ToolRefusal } from './refusal';
import { downloadOf, isRemote } from './hosting';

/** The one size limit, for reading and for writing alike, so every file this server writes it can read back. STABILEO_MCP_FILE_MB changes it. */
export const maxFileBytes = () => Math.round(Math.max(0.01, Number(process.env.STABILEO_MCP_FILE_MB ?? 64) || 64) * 1024 * 1024);
const mb = (n: number) => `${(n / 1048576).toFixed(n < 10 * 1048576 ? 1 : 0)} MB`;

type Fs = typeof import('node:fs');
type PathMod = typeof import('node:path');

async function mods(): Promise<{ fs: Fs; path: PathMod; os: typeof import('node:os') }> {
  const [fs, path, os] = await Promise.all([import('node:fs'), import('node:path'), import('node:os')]);
  return { fs, path, os };
}

/** The folder: STABILEO_MCP_DIR, or "Stabileo MCP" in the user's Documents (their home when there is none). */
export async function filesRoot(): Promise<string> {
  const { fs, path, os } = await mods();
  const given = process.env.STABILEO_MCP_DIR?.trim();
  const docs = path.join(os.homedir(), 'Documents');
  const root = given ? path.resolve(given) : path.join(fs.existsSync(docs) ? docs : os.homedir(), 'Stabileo MCP');
  fs.mkdirSync(root, { recursive: true });
  return fs.realpathSync(root);
}

const within = (path: PathMod, root: string, p: string) => {
  const rel = path.relative(root, p);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
};

const outside = (name: string, root: string) => new ToolRefusal(`"${name}" is outside the folder this server works in${isRemote() ? '' : ` (${root})`}.`, 'Use a file name inside that folder, or move the file there.');

/** The nearest ancestor of `p` that exists, as its real path. */
function existingAncestor(fs: Fs, path: PathMod, p: string): string {
  let cur = path.dirname(p);
  while (!fs.existsSync(cur)) {
    const up = path.dirname(cur);
    if (up === cur) break;
    cur = up;
  }
  return fs.realpathSync(cur);
}

/** `given` as a path inside the folder, with one of `exts`; relative paths are taken from the folder. */
export async function resolveInRoot(given: unknown, exts: readonly string[]): Promise<{ abs: string; shown: string; root: string }> {
  if (typeof given !== 'string' || !given.trim()) throw new ToolRefusal('Give a file name.', 'Files live in the folder the server works in; list_files shows it.');
  const { fs, path } = await mods();
  const root = await filesRoot();
  const name = given.trim();
  if (name.includes('\0') || name.length > 1024) throw new ToolRefusal('That file name is not valid.');
  const abs = path.resolve(root, name);
  if (!exts.some((e) => abs.toLowerCase().endsWith(e))) throw new ToolRefusal(`The file must end in ${exts.join(' or ')}.`);
  if (!within(path, root, abs) || abs === root) throw outside(name, root);
  if (!within(path, root, existingAncestor(fs, path, abs))) throw new ToolRefusal(`"${name}" leads outside the folder this server works in.`);
  let st: import('node:fs').Stats | null = null;
  try { st = fs.lstatSync(abs); } catch { st = null; }
  if (st?.isSymbolicLink()) {
    let target = '';
    try { target = fs.realpathSync(abs); } catch { /* a dangling link */ }
    if (!target || !within(path, root, target)) throw new ToolRefusal(`"${name}" is a link to a file outside the folder this server works in.`);
  }
  if (st && !st.isFile() && !st.isSymbolicLink()) throw new ToolRefusal(`"${name}" is not a file.`);
  return { abs, shown: path.relative(root, abs), root };
}

export async function readInRoot(given: unknown, exts: readonly string[]): Promise<{ bytes: Uint8Array; shown: string }> {
  const { fs, path } = await mods();
  const { abs, shown, root } = await resolveInRoot(given, exts);
  if (!fs.existsSync(abs)) throw new ToolRefusal(`There is no file "${shown}" in the folder this server works in.`, 'list_files shows the files there.');
  const real = fs.realpathSync(abs);
  if (!within(path, root, real)) throw outside(shown, root);
  let fd: number;
  try { fd = fs.openSync(real, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0)); } catch (e) { throw new ToolRefusal(`"${shown}" could not be opened: ${(e as NodeJS.ErrnoException).code ?? e}.`); }
  try {
    const st = fs.fstatSync(fd);
    const now = fs.statSync(real);
    if (st.ino !== now.ino || st.dev !== now.dev || !st.isFile()) throw new ToolRefusal(`"${shown}" changed while it was being opened.`);
    if (st.size > maxFileBytes()) throw new ToolRefusal(`"${shown}" is ${mb(st.size)}; the most this server reads or writes is ${mb(maxFileBytes())}.`);
    const bytes = Buffer.alloc(st.size);
    let off = 0;
    while (off < st.size) { const n = fs.readSync(fd, bytes, off, st.size - off, off); if (n <= 0) break; off += n; }
    if (off !== st.size) throw new ToolRefusal(`"${shown}" changed while it was being read: ${off} of ${st.size} bytes.`);
    return { bytes: new Uint8Array(bytes), shown };
  } finally {
    fs.closeSync(fd);
  }
}

/** The folders on the way to `dir`, made one at a time and each checked to be a real folder inside the root. */
function makeFolders(fs: Fs, path: PathMod, root: string, dir: string): void {
  const missing: string[] = [];
  let cur = dir;
  while (!fs.existsSync(cur)) { missing.unshift(cur); cur = path.dirname(cur); }
  for (const d of missing) {
    try { fs.mkdirSync(d); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e; }
    const st = fs.lstatSync(d);
    if (!st.isDirectory() || !within(path, root, fs.realpathSync(d))) throw new ToolRefusal('A folder on the way leads outside the folder this server works in.');
  }
  if (!within(path, root, fs.realpathSync(dir))) throw new ToolRefusal('The folder leads outside the folder this server works in.');
}

/** Every byte handed to the file system, a short write continued, a write of nothing refused, then flushed to the disk. */
function writeWhole(fs: Fs, fd: number, bytes: Buffer, shown: string): void {
  let off = 0;
  while (off < bytes.length) {
    const n = fs.writeSync(fd, bytes, off, bytes.length - off, off);
    if (!(n > 0)) throw new ToolRefusal(`"${shown}" could not be written whole (${off} of ${bytes.length} bytes): the disk may be full. Nothing was saved.`);
    off += n;
  }
  fs.fsyncSync(fd);
  const size = fs.fstatSync(fd).size;
  if (size !== bytes.length) throw new ToolRefusal(`"${shown}" was written with ${size} bytes instead of ${bytes.length}. Nothing was saved.`);
}

/** The temporary file read back and compared byte for byte before it gets the name asked for. */
function checkWritten(fs: Fs, tmp: string, bytes: Buffer, shown: string): void {
  const back = fs.readFileSync(tmp);
  if (back.length !== bytes.length || !back.equals(bytes)) throw new ToolRefusal(`"${shown}" did not read back as it was written. Nothing was saved.`);
}

/** Writes the file whole, refusing to replace one unless `overwrite`; the folders on the way are made. */
export async function writeInRoot(given: unknown, exts: readonly string[], data: string | Uint8Array, overwrite: unknown): Promise<{ saved: string; path: string; bytes: number }> {
  const { fs, path } = await mods();
  const { abs, shown, root } = await resolveInRoot(given, exts);
  const bytes = typeof data === 'string' ? Buffer.from(data) : Buffer.from(data);
  if (bytes.length > maxFileBytes()) throw new ToolRefusal(`The file would be ${mb(bytes.length)}; the most this server reads or writes is ${mb(maxFileBytes())}, so it is not written.`, 'STABILEO_MCP_FILE_MB raises the limit for both.');
  if (overwrite !== true && fs.existsSync(abs)) throw new ToolRefusal(`"${shown}" already exists.`, 'Give another name, or overwrite: true to replace it.');
  makeFolders(fs, path, root, path.dirname(abs));
  const tmp = path.join(path.dirname(abs), `.${path.basename(abs)}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`);
  const record = claimTemporary(fs, path, tmp);
  const existed = fs.existsSync(abs);
  let fd: number;
  try { fd = fs.openSync(tmp, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | (fs.constants.O_NOFOLLOW ?? 0), 0o644); } catch (e) { releaseTemporary(fs, record); throw e; }
  const made = fs.fstatSync(fd, { bigint: true });
  identifyTemporary(fs, record, made);
  try {
    try { writeWhole(fs, fd, bytes, shown); } finally { fs.closeSync(fd); }
    checkWritten(fs, tmp, bytes, shown);
    notePublication(fs, path, { path: abs, kind: existed ? 'replaced' : 'created', ino: String(made.ino), dev: String(made.dev), birth: String(made.birthtimeNs), bytes: bytes.length });
    if (overwrite === true) {
      const st = fs.existsSync(abs) ? fs.lstatSync(abs) : null;
      if (st?.isSymbolicLink()) throw new ToolRefusal(`"${shown}" is a link; it is not replaced.`);
      fs.renameSync(tmp, abs);
    } else {
      try {
        fs.linkSync(tmp, abs);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'EEXIST') throw new ToolRefusal(`"${shown}" already exists.`, 'Give another name, or overwrite: true to replace it.');
        throw e;
      }
    }
  } finally {
    try { fs.unlinkSync(tmp); } catch { /* published by rename, or already gone */ }
    releaseTemporary(fs, record);
  }
  (existed ? callFiles.replaced : callFiles.created).push(abs);
  return { saved: shown, path: abs, bytes: bytes.length };
}

export interface CallFiles { created: string[]; replaced: string[] }
let callFiles: CallFiles = { created: [], replaced: [] };

/** The files the call that is ending created or replaced, and a fresh list for the next one. */
export function takeCallFiles(): CallFiles {
  const out = callFiles;
  callFiles = { created: [], replaced: [] };
  return out;
}

/**
 * Behind the supervisor, a temporary file is written down in the session's state folder before it is
 * made, and struck off when it is gone: the supervisor removes after a killed worker only the
 * temporaries written down by that worker, never a file another program could own.
 */
function claimTemporary(fs: Fs, path: PathMod, tmp: string): string | null {
  const state = process.env.STABILEO_MCP_STATE_DIR?.trim();
  if (!state) return null;
  const dir = path.join(state, 'temporaries');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const record = path.join(dir, `${process.pid}-${randomBytes(6).toString('hex')}.json`);
  fs.writeFileSync(record, JSON.stringify({ pid: process.pid, path: tmp }), { mode: 0o600 });
  return record;
}

/**
 * The temporary's identity (device and inode) added to its record once it exists: only a file with that
 * identity is ever removed for it. It goes on a line of its own, before any content is written: a worker
 * stopped in between leaves its record readable and the temporary empty, which is how the supervisor knows it.
 */
function identifyTemporary(fs: Fs, record: string | null, st: import('node:fs').BigIntStats): void {
  if (record) fs.appendFileSync(record, `\n${JSON.stringify({ ino: String(st.ino), dev: String(st.dev), birth: String(st.birthtimeNs) })}`);
}

/** `birth`: the creation time in nanoseconds; with the device and inode, it tells this file from a later one given the same inode number. '0' where the file system does not keep it, and then nothing can be proved. */
export interface Publication { path: string; kind: 'created' | 'replaced'; ino: string; dev: string; birth: string; bytes: number }
let journal: Publication[] = [];

/**
 * Behind the supervisor, every file about to be published is written down with the identity of its
 * content (the temporary's device and inode, which the link or rename keeps), before it gets its
 * name: after a worker is stopped in the middle of a call, the supervisor tells which files that call
 * did create or replace by finding that identity at those paths, never by the name alone.
 */
function notePublication(fs: Fs, path: PathMod, p: Publication): void {
  const state = process.env.STABILEO_MCP_STATE_DIR?.trim();
  if (!state) return;
  journal.push(p);
  const dir = path.join(state, 'journal');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(dir, `${process.pid}.json`), JSON.stringify(journal), { mode: 0o600 });
}

/** What this call has published so far, with the identity of each file. */
export function publications(): Publication[] { return [...journal]; }

/** A new call starts with an empty journal; the one that ended is kept in session.json with its files. */
export async function clearJournal(): Promise<void> {
  journal = [];
  const state = process.env.STABILEO_MCP_STATE_DIR?.trim();
  if (!state) return;
  const [fs, path] = await Promise.all([import('node:fs'), import('node:path')]);
  try { fs.unlinkSync(path.join(state, 'journal', `${process.pid}.json`)); } catch { /* none */ }
}

function releaseTemporary(fs: Fs, record: string | null): void {
  if (record) { try { fs.unlinkSync(record); } catch { /* gone */ } }
}

export async function listRoot(): Promise<{ folder: string; files: Array<{ name: string; bytes: number; modified: string; download?: string }>; more?: boolean }> {
  const { fs, path } = await mods();
  const root = await filesRoot();
  const out: Array<{ name: string; bytes: number; modified: string }> = [];
  let more = false;
  const walk = (dir: string, depth: number) => {
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      if (d.name.startsWith('.')) continue;
      if (out.length >= 200) { more = true; return; }
      const p = path.join(dir, d.name);
      if (d.isDirectory() && depth < 3) walk(p, depth + 1);
      else if (d.isFile()) { const s = fs.statSync(p); out.push({ name: path.relative(root, p), bytes: s.size, modified: s.mtime.toISOString() }); }
    }
  };
  walk(root, 0);
  return { folder: isRemote() ? 'the folder of this session' : root, files: out.map((f) => { const download = downloadOf(f.name); return download ? { ...f, download } : f; }), ...(more ? { more: true } : {}) };
}
