/**
 * The session's models kept on disk for the supervisor (`mcp/supervisor.mjs`), in the private
 * folder it names in STABILEO_MCP_STATE_DIR: one file per model (snapshot, undo history, revision,
 * settings) and session.json (the order, the current model, the next id). Written after every call
 * that finished, before its answer goes out, each file whole or not at all (a temporary renamed over
 * it), so a process killed at any moment leaves the state of the last finished call. Results are not
 * kept: a restarted server solves again. Node only; nothing happens without the variable.
 */
import type { Workspace, StoredModel } from './workspace';

export const STATE_FORMAT = 'stabileo-mcp-state/1';

type Fs = typeof import('node:fs');
type PathMod = typeof import('node:path');

const stateDir = () => process.env.STABILEO_MCP_STATE_DIR?.trim() || null;

/** The file each model is in on disk and the signature it was written with. */
let written = new Map<string, { file: string; sig: string }>();
let sessionWritten = '';
let serial = 0;

const signature = (m: StoredModel) => JSON.stringify([m.revision, m.name, m.selfWeight, m.selfWeightCase, m.history.length, m.bytes]);

function writeWhole(fs: Fs, path: PathMod, file: string, text: string): void {
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.tmp`);
  const fd = fs.openSync(tmp, 'w', 0o600);
  try {
    const bytes = Buffer.from(text);
    let off = 0;
    while (off < bytes.length) {
      const n = fs.writeSync(fd, bytes, off, bytes.length - off, off);
      if (!(n > 0)) throw new Error(`the session state could not be written (${file})`);
      off += n;
    }
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, file);
}

/**
 * The models changed since the last call written to new files, then session.json naming every
 * model's file: renaming session.json into place is the one step that makes a call's changes
 * kept. Files it no longer names are deleted after it. A process killed before that rename
 * leaves the previous session.json and every file it names. `done`, the request id of the call
 * just finished, tells the supervisor which call's changes are the last kept.
 */
export async function persistSession(ws: Workspace, done?: string | number): Promise<void> {
  const dir = stateDir();
  if (!dir) return;
  const [fs, path] = await Promise.all([import('node:fs'), import('node:path')]);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const next = new Map<string, { file: string; sig: string }>();
  for (const m of ws.models.values()) {
    const sig = signature(m);
    const had = written.get(m.id);
    if (had && had.sig === sig) { next.set(m.id, had); continue; }
    const file = `model-${m.id}-${process.pid}-${++serial}.json`;
    writeWhole(fs, path, path.join(dir, file), JSON.stringify({ format: STATE_FORMAT, model: m }));
    next.set(m.id, { file, sig });
  }
  const session = JSON.stringify({ format: STATE_FORMAT, order: [...ws.models.keys()], files: Object.fromEntries([...next].map(([id, w]) => [id, w.file])), current: ws.current, seq: ws.sequence, ...(done !== undefined ? { done } : {}) });
  if (session !== sessionWritten) {
    writeWhole(fs, path, path.join(dir, 'session.json'), session);
    sessionWritten = session;
  }
  const keep = new Set([...next.values()].map((w) => w.file));
  for (const f of fs.readdirSync(dir)) if (/^model-.*\.json$/.test(f) && !keep.has(f)) { try { fs.unlinkSync(path.join(dir, f)); } catch { /* already gone */ } }
  written = next;
}

/** The models the state folder holds, put back into `ws`: what a restarted server starts from. Returns how many. */
export async function restoreSession(ws: Workspace): Promise<number> {
  const dir = stateDir();
  if (!dir) return 0;
  const [fs, path] = await Promise.all([import('node:fs'), import('node:path')]);
  let session: { format?: string; order?: unknown; files?: Record<string, unknown>; current?: unknown; seq?: unknown };
  try { session = JSON.parse(fs.readFileSync(path.join(dir, 'session.json'), 'utf8')); } catch { return 0; }
  if (session.format !== STATE_FORMAT || !Array.isArray(session.order) || !session.files || typeof session.files !== 'object') return 0;
  const models: StoredModel[] = [];
  const kept = new Map<string, { file: string; sig: string }>();
  for (const id of session.order) {
    const file = session.files[String(id)];
    if (typeof id !== 'string' || !/^m\d+$/.test(id) || typeof file !== 'string' || !/^model-m\d+-\d+-\d+\.json$/.test(file)) continue;
    try {
      const f = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) as { format?: string; model?: StoredModel };
      if (f.format !== STATE_FORMAT || !f.model || f.model.id !== id || !f.model.snapshot) continue;
      models.push(f.model);
      kept.set(id, { file, sig: signature(f.model) });
    } catch { /* a model whose file is missing or damaged is left out; the others come back */ }
  }
  ws.adopt(models, typeof session.seq === 'number' ? session.seq : models.length, typeof session.current === 'string' ? session.current : null);
  written = kept;
  sessionWritten = '';
  for (const f of fs.readdirSync(dir)) if (f.startsWith('.') && f.endsWith('.tmp')) { try { fs.unlinkSync(path.join(dir, f)); } catch { /* gone */ } }
  return models.length;
}
