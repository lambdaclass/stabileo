/**
 * The session kept on disk for the supervisor (`mcp/supervisor.mjs`), in the private folder it names
 * in STABILEO_MCP_STATE_DIR, so a worker started after another was killed resumes from the last call
 * that finished. Results are not kept: a restarted worker solves again. Node only; nothing happens
 * without the variable.
 *
 *   model-<id>-<pid>-<n>.json  one model (snapshot, undo history, revision, settings), never rewritten
 *   session.json               the order, the current model, the next id, the file of each model, and
 *                              the request id of the call it is the state after (`done`) with the files
 *                              that call created or replaced; renaming it into place is the one step
 *                              that keeps a call's changes
 *   session.prev.json          the session.json before that one: what the supervisor puts back when the
 *                              call it was cancelling had already been kept
 */
import type { Workspace, StoredModel } from './workspace';
import { takeCallFiles, type CallFiles } from './files';

export const STATE_FORMAT = 'stabileo-mcp-state/1';

type Fs = typeof import('node:fs');
type PathMod = typeof import('node:path');

export const stateDir = () => process.env.STABILEO_MCP_STATE_DIR?.trim() || null;

/** The file each model is in on disk and the signature it was written with. */
let written = new Map<string, { file: string; sig: string }>();
let writtenIn: string | null = null;
let serial = 0;

const signature = (m: StoredModel) => JSON.stringify([m.revision, m.name, m.selfWeight, m.selfWeightCase, m.axes, m.acceptedSimplifications === true, m.history.length, m.bytes]);
const MODEL_FILE = /^model-(m\d+)-(\d+)-(\d+)\.json$/;

function writeWhole(fs: Fs, path: PathMod, file: string, text: string): void {
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.tmp`);
  const fd = fs.openSync(tmp, 'w', 0o600);
  try {
    const bytes = Buffer.from(text);
    let off = 0;
    while (off < bytes.length) {
      const n = fs.writeSync(fd, bytes, off, bytes.length - off, off);
      if (!(n > 0)) throw new Error(`the session state could not be written whole (${path.basename(file)}): the disk may be full`);
      off += n;
    }
    fs.fsyncSync(fd);
  } catch (e) {
    try { fs.closeSync(fd); } catch { /* closed */ }
    try { fs.unlinkSync(tmp); } catch { /* gone */ }
    throw e;
  }
  fs.closeSync(fd);
  fs.renameSync(tmp, file);
}

const referenced = (text: string | null): string[] => {
  try { return text ? Object.values((JSON.parse(text) as { files?: Record<string, string> }).files ?? {}) : []; } catch { return []; }
};

/**
 * The models changed since the last kept call written to new files, then session.json naming every
 * model's file, after the previous one is kept as session.prev.json. A failure anywhere throws, and
 * the caller puts the session in memory back as it was kept.
 */
export async function persistSession(ws: Workspace, done?: string | number, files: CallFiles = takeCallFiles()): Promise<void> {
  const dir = stateDir();
  if (!dir) return;
  const [fs, path] = await Promise.all([import('node:fs'), import('node:path')]);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (writtenIn !== dir) { written = new Map(); writtenIn = dir; }
  const next = new Map<string, { file: string; sig: string }>();
  for (const m of ws.models.values()) {
    const sig = signature(m);
    const had = written.get(m.id);
    if (had && had.sig === sig && fs.existsSync(path.join(dir, had.file))) { next.set(m.id, had); continue; }
    const file = `model-${m.id}-${process.pid}-${++serial}.json`;
    writeWhole(fs, path, path.join(dir, file), JSON.stringify({ format: STATE_FORMAT, model: m }));
    next.set(m.id, { file, sig });
  }
  const session = JSON.stringify({ format: STATE_FORMAT, order: [...ws.models.keys()], files: Object.fromEntries([...next].map(([id, w]) => [id, w.file])), current: ws.current, seq: ws.sequence, ...(done !== undefined ? { done, done_files: files } : {}) });
  const current = path.join(dir, 'session.json');
  let previous: string | null = null;
  try { previous = fs.readFileSync(current, 'utf8'); } catch { previous = null; }
  if (previous !== null) writeWhole(fs, path, path.join(dir, 'session.prev.json'), previous);
  writeWhole(fs, path, current, session);
  written = next;
  const keep = new Set([...next.values()].map((w) => w.file).concat(referenced(previous)));
  for (const f of fs.readdirSync(dir)) if (MODEL_FILE.test(f) && !keep.has(f)) { try { fs.unlinkSync(path.join(dir, f)); } catch { /* already gone */ } }
}

export interface Recovery {
  restored: Array<{ id: string; name: string; revision: number }>;
  attention: string[];
}

let lastRecovery: Recovery | null = null;

/** What the last restart recovered and what needs attention, given once to the next answer. */
export function takeRecovery(): Recovery | null {
  const r = lastRecovery;
  lastRecovery = null;
  return r;
}

/**
 * The models the state folder holds, put back into `ws`. Nothing is dropped silently: a model whose
 * file is damaged is set aside as damaged-<file> and named; a session.json that is missing or damaged
 * is rebuilt from the model files there, naming every model found in more than one version.
 */
export async function restoreSession(ws: Workspace): Promise<Recovery | null> {
  const dir = stateDir();
  if (!dir) return null;
  const [fs, path] = await Promise.all([import('node:fs'), import('node:path')]);
  let names: string[] = [];
  try { names = fs.readdirSync(dir); } catch { return null; }
  const attention: string[] = [];
  for (const f of names) {
    if (f.startsWith('.') && f.endsWith('.tmp')) {
      try { fs.unlinkSync(path.join(dir, f)); attention.push(`An unfinished write of the session state (${f}) was found and removed; the state before it is used.`); } catch { /* gone */ }
    }
  }
  const read = (f: string): { format?: string; model?: StoredModel } | null => {
    try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { return null; }
  };
  const setAside = (f: string, why: string) => {
    try { fs.renameSync(path.join(dir, f), path.join(dir, `damaged-${f}`)); } catch { /* gone */ }
    attention.push(why);
  };
  let session: { format?: string; order?: unknown; files?: Record<string, unknown>; current?: unknown; seq?: unknown } | null = null;
  const sessionText = (() => { try { return fs.readFileSync(path.join(dir, 'session.json'), 'utf8'); } catch { return null; } })();
  if (sessionText !== null) {
    try { session = JSON.parse(sessionText); } catch { session = null; }
    if (!session || session.format !== STATE_FORMAT || !Array.isArray(session.order) || !session.files || typeof session.files !== 'object') {
      setAside('session.json', 'The list of the session\'s models (session.json) was damaged; it was set aside as damaged-session.json and the models were recovered from their own files.');
      session = null;
    }
  } else if (names.some((f) => MODEL_FILE.test(f))) {
    attention.push('The list of the session\'s models (session.json) was missing; the models were recovered from their own files.');
  }

  const models: StoredModel[] = [];
  const kept = new Map<string, { file: string; sig: string }>();
  const take = (id: string, file: string): boolean => {
    const f = read(file);
    if (!f || f.format !== STATE_FORMAT || !f.model || f.model.id !== id || !f.model.snapshot) {
      setAside(file, `Model ${id}: its file (${file}) is damaged and was set aside as damaged-${file}; that model is not in the session. Open it again from a file you saved (export_model or export_bundle) if you have one.`);
      return false;
    }
    models.push(f.model);
    kept.set(id, { file, sig: signature(f.model) });
    return true;
  };

  if (session) {
    for (const id of session.order as unknown[]) {
      const file = session.files![String(id)];
      if (typeof id !== 'string' || typeof file !== 'string' || !MODEL_FILE.test(file)) { attention.push(`An entry of the session's list (${String(id)}) was not valid and was skipped.`); continue; }
      if (!fs.existsSync(path.join(dir, file))) { attention.push(`Model ${id}: its file (${file}) is missing; that model is not in the session.`); continue; }
      take(id, file);
    }
  } else {
    const byId = new Map<string, string[]>();
    for (const f of names) { const m = MODEL_FILE.exec(f); if (m) byId.set(m[1]!, [...(byId.get(m[1]!) ?? []), f]); }
    const order = [...byId.keys()].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
    for (const id of order) {
      const versions = byId.get(id)!.map((f) => ({ f, model: read(f)?.model })).sort((a, b) => (b.model?.revision ?? -1) - (a.model?.revision ?? -1));
      if (versions.length > 1) attention.push(`Model ${id}: ${versions.length} saved versions were found (revisions ${versions.map((v) => v.model?.revision ?? '?').join(', ')}); the newest is used. The last change may be one whose answer was not given: check it with get_model.`);
      for (const v of versions) if (take(id, v.f)) break;
    }
  }
  writtenIn = dir;
  ws.adopt(models, session && typeof session.seq === 'number' ? session.seq : Math.max(0, ...models.map((m) => Number(m.id.slice(1)) || 0)), session && typeof session.current === 'string' ? session.current : null);
  written = kept;
  lastRecovery = models.length || attention.length ? { restored: models.map((m) => ({ id: m.id, name: m.name, revision: m.revision })), attention } : null;
  return lastRecovery;
}
