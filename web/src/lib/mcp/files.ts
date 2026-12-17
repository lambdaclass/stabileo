/**
 * The one folder the server reads and writes. Every path a tool is given is resolved inside it,
 * after symlinks, so no argument reaches a file outside; nothing is overwritten unless the call
 * says so, and files read are capped in size. Node only.
 */
import { ToolRefusal } from './workspace';

export const MAX_READ_BYTES = 20 * 1024 * 1024;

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

/** `given` as a path inside the folder, with one of `exts`; relative paths are taken from the folder. */
export async function resolveInRoot(given: unknown, exts: readonly string[]): Promise<{ abs: string; shown: string; root: string }> {
  if (typeof given !== 'string' || !given.trim()) throw new ToolRefusal('Give a file name.', `Files live in the folder the server works in; list_files shows it.`);
  const { fs, path } = await mods();
  const root = await filesRoot();
  const name = given.trim();
  if (name.includes('\0')) throw new ToolRefusal('That file name is not valid.');
  const abs = path.resolve(root, name);
  if (!exts.some((e) => abs.toLowerCase().endsWith(e))) throw new ToolRefusal(`The file must end in ${exts.join(' or ')}.`);
  if (!within(path, root, abs)) throw new ToolRefusal(`"${name}" is outside the folder this server works in (${root}).`, 'Use a file name inside that folder, or move the file there.');
  const parent = path.dirname(abs);
  if (fs.existsSync(parent) && !within(path, root, fs.realpathSync(parent))) throw new ToolRefusal(`"${name}" leads outside the folder this server works in.`);
  if (fs.existsSync(abs) && !within(path, root, fs.realpathSync(abs))) throw new ToolRefusal(`"${name}" is a link to a file outside the folder this server works in.`);
  return { abs, shown: path.relative(root, abs), root };
}

export async function readInRoot(given: unknown, exts: readonly string[]): Promise<{ bytes: Uint8Array; shown: string }> {
  const { fs } = await mods();
  const { abs, shown } = await resolveInRoot(given, exts);
  if (!fs.existsSync(abs)) throw new ToolRefusal(`There is no file "${shown}" in the folder this server works in.`, 'list_files shows the files there.');
  const size = fs.statSync(abs).size;
  if (size > MAX_READ_BYTES) throw new ToolRefusal(`"${shown}" is ${(size / 1e6).toFixed(1)} MB; the most this server reads is ${MAX_READ_BYTES / 1024 / 1024} MB.`);
  return { bytes: new Uint8Array(fs.readFileSync(abs)), shown };
}

/** Writes the file, refusing to replace one unless `overwrite`; the folders on the way are made. */
export async function writeInRoot(given: unknown, exts: readonly string[], data: string | Uint8Array, overwrite: unknown): Promise<{ saved: string; path: string; bytes: number }> {
  const { fs, path } = await mods();
  const { abs, shown } = await resolveInRoot(given, exts);
  if (fs.existsSync(abs) && overwrite !== true) throw new ToolRefusal(`"${shown}" already exists.`, 'Give another name, or overwrite: true to replace it.');
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  const tmp = `${abs}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, abs);
  return { saved: shown, path: abs, bytes: typeof data === 'string' ? Buffer.byteLength(data) : data.length };
}

export async function listRoot(): Promise<{ folder: string; files: Array<{ name: string; bytes: number; modified: string }> }> {
  const { fs, path } = await mods();
  const root = await filesRoot();
  const out: Array<{ name: string; bytes: number; modified: string }> = [];
  const walk = (dir: string, depth: number) => {
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      if (d.name.startsWith('.') || out.length >= 200) continue;
      const p = path.join(dir, d.name);
      if (d.isDirectory() && depth < 3) walk(p, depth + 1);
      else if (d.isFile()) { const s = fs.statSync(p); out.push({ name: path.relative(root, p), bytes: s.size, modified: s.mtime.toISOString() }); }
    }
  };
  walk(root, 0);
  return { folder: root, files: out };
}
