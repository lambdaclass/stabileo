/**
 * The session kept on disk for the supervisor (`mcp/supervisor.mjs`), in the private folder it names
 * in STABILEO_MCP_STATE_DIR, so a worker started after another was stopped resumes from the last call
 * that finished. Results are not kept: a restarted worker solves again. Node only; nothing happens
 * without the variable.
 *
 *   model-<id>-<pid>-<n>.json  one model (snapshot, undo history, revision, settings), never rewritten
 *   session.json               the confirmed session: the order, the current model, the next id, the
 *                              file of each model, and the request id of the call it is the state after
 *                              (`done`) with the files that call created or replaced. Renaming it into
 *                              place is the one step that confirms a call's changes
 *   session.backup.json        the same, written right after it
 *   session.prev.json          the confirmation before it
 *   generation                 written by the supervisor: the one worker allowed to confirm
 */
import type { Workspace, StoredModel } from './workspace';
import { takeCallFiles, writeInRoot, type CallFiles } from './files';
import { modelStore } from '../store/model.svelte';
import { uiStore } from '../store/ui.svelte';
import { serializeProject } from '../store/file';
import { asStated } from './project-reading';

export const STATE_FORMAT = 'stabileo-mcp-state/1';

type Fs = typeof import('node:fs');
type PathMod = typeof import('node:path');

export const stateDir = () => process.env.STABILEO_MCP_STATE_DIR?.trim() || null;

/** The file each model is in on disk and the signature it was written with. */
let written = new Map<string, { file: string; sig: string }>();
let writtenIn: string | null = null;
let serial = 0;

const signature = (m: StoredModel) => JSON.stringify([m.revision, m.name, m.selfWeight, m.selfWeightCase, m.axes, m.acceptedSimplifications ?? null, m.history.length, m.bytes]);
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

/** Only the worker of the generation the supervisor last started may confirm a call. */
function requireOwnGeneration(fs: Fs, path: PathMod, dir: string): void {
  const mine = process.env.STABILEO_MCP_GENERATION?.trim();
  if (!mine) return;
  let current = '';
  try { current = fs.readFileSync(path.join(dir, 'generation'), 'utf8').trim(); } catch { current = ''; }
  if (current !== mine) throw new Error(`this engine process (generation ${mine}) no longer owns the session (generation ${current || 'unknown'}); nothing it did is confirmed`);
}

/**
 * The models changed since the last confirmed call written to new files, then session.json naming
 * every model's file, after the previous one is kept as session.prev.json, then its backup copy. A
 * failure anywhere throws, and the caller puts the session in memory back as it was confirmed.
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
  requireOwnGeneration(fs, path, dir);
  writeWhole(fs, path, current, session);
  written = next;
  try { writeWhole(fs, path, path.join(dir, 'session.backup.json'), session); } catch { /* the confirmation stands; the backup is caught up at the next call */ }
  const keep = new Set([...next.values()].map((w) => w.file).concat(referenced(previous)));
  for (const f of fs.readdirSync(dir)) if (MODEL_FILE.test(f) && !keep.has(f)) { try { fs.unlinkSync(path.join(dir, f)); } catch { /* already gone */ } }
}

export interface Recovery {
  /** The models put back, as confirmed. */
  restored: Array<{ id: string; name: string; revision: number }>;
  /** Models that could not be put back with certainty, each saved as a .ded in the user's folder to open with import_model. */
  recoverable: Array<{ id: string; name: string; revision: number; file: string; why: string }>;
  attention: string[];
}

let lastRecovery: Recovery | null = null;

/** What the last restart recovered and what needs attention, given once to the next answer. */
export function takeRecovery(): Recovery | null {
  const r = lastRecovery;
  lastRecovery = null;
  return r;
}

interface SessionFile { format?: string; order?: unknown; files?: Record<string, unknown>; current?: unknown; seq?: unknown }

/**
 * The confirmed session put back into `ws`: session.json, else its backup copy. A model file that no
 * confirmation names (a change prepared and never confirmed, or a model deleted) is never put back as
 * confirmed. When neither confirmation can be read, nothing is put back: every model file found is
 * saved as a .ded in a recovered-<date> folder of the user's folder, and the answer says what is
 * uncertain. A confirmed model whose file is damaged is set aside, and an older version of it, if
 * there is one, is saved the same way. Nothing recoverable is dropped silently.
 */
export async function restoreSession(ws: Workspace): Promise<Recovery | null> {
  const dir = stateDir();
  if (!dir) return null;
  const [fs, path] = await Promise.all([import('node:fs'), import('node:path')]);
  let names: string[] = [];
  try { names = fs.readdirSync(dir); } catch { return null; }
  const attention: string[] = [];
  const recoverable: Recovery['recoverable'] = [];
  for (const f of names) {
    if (f.startsWith('.') && f.endsWith('.tmp')) {
      try { fs.unlinkSync(path.join(dir, f)); attention.push(`An unfinished write of the session state (${f}) was found and removed; the confirmed state before it is used.`); } catch { /* gone */ }
    }
  }
  const readModel = (f: string): StoredModel | null => {
    try { const x = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as { format?: string; model?: StoredModel }; return x.format === STATE_FORMAT && x.model?.snapshot && x.model.id ? x.model : null; } catch { return null; }
  };
  const setAside = (f: string) => { try { fs.renameSync(path.join(dir, f), path.join(dir, `damaged-${f}`)); } catch { /* gone */ } };
  const readSession = (f: string): SessionFile | null | 'missing' => {
    let text: string;
    try { text = fs.readFileSync(path.join(dir, f), 'utf8'); } catch { return 'missing'; }
    try { const s = JSON.parse(text) as SessionFile; if (s.format === STATE_FORMAT && Array.isArray(s.order) && s.files && typeof s.files === 'object') return s; } catch { /* damaged */ }
    return null;
  };
  const main = readSession('session.json');
  let session: SessionFile | null = null;
  if (main !== 'missing' && main !== null) session = main;
  else {
    if (main === null) { setAside('session.json'); attention.push('The confirmation of the session (session.json) was damaged and was set aside as damaged-session.json.'); }
    else if (names.some((f) => MODEL_FILE.test(f))) attention.push('The confirmation of the session (session.json) was missing.');
    const backup = readSession('session.backup.json');
    if (backup !== 'missing' && backup !== null) { session = backup; attention.push('Its backup copy, written with it at the last confirmed call, was used: the session is as it was confirmed.'); }
    else if (backup === null) setAside('session.backup.json');
  }

  const versions = new Map<string, Array<{ f: string; model: StoredModel | null }>>();
  for (const f of names) { const m = MODEL_FILE.exec(f); if (m) versions.set(m[1]!, [...(versions.get(m[1]!) ?? []), { f, model: readModel(f) }]); }
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const save = async (m: StoredModel, why: string) => {
    try {
      modelStore.restore(JSON.parse(JSON.stringify(m.snapshot)));
      uiStore.axisConvention3D = m.axes ?? 'rightHand';
      uiStore.includeSelfWeight = m.selfWeight;
      uiStore.selfWeightCaseId = m.selfWeightCase ?? null;
      const out = await writeInRoot(`recovered-${stamp}/${m.id}-revision-${m.revision}.ded`, ['.ded'], asStated(m, serializeProject), false);
      recoverable.push({ id: m.id, name: m.name, revision: m.revision, file: out.saved, why });
    } catch (e) {
      attention.push(`Model ${m.id} "${m.name}" (revision ${m.revision}) could not be saved for recovery (${e instanceof Error ? e.message : String(e)}); its state file stays in ${dir}.`);
    }
  };

  const models: StoredModel[] = [];
  const kept = new Map<string, { file: string; sig: string }>();
  if (session) {
    const confirmed = new Set<string>();
    for (const id of session.order as unknown[]) {
      const file = session.files![String(id)];
      if (typeof id !== 'string' || typeof file !== 'string' || !MODEL_FILE.test(file)) { attention.push(`An entry of the confirmed session (${String(id)}) was not valid and was skipped.`); continue; }
      confirmed.add(id);
      const m = fs.existsSync(path.join(dir, file)) ? readModel(file) : null;
      if (m && m.id === id) { models.push(m); kept.set(id, { file, sig: signature(m) }); continue; }
      const present = fs.existsSync(path.join(dir, file));
      if (present) setAside(file);
      const older = (versions.get(id) ?? []).filter((v) => v.f !== file && v.model).sort((a, b) => b.model!.revision - a.model!.revision)[0];
      if (older) await save(older.model!, 'an older revision of a confirmed model whose own file is damaged or missing');
      attention.push(`Model ${id}: its confirmed file (${file}) is ${present ? 'damaged and was set aside' : 'missing'}; that model is not in the session.${older ? ` An older revision (${older.model!.revision}) was saved for recovery.` : ''}`);
    }
    for (const [id, vs] of versions) {
      const adopted = models.find((m) => m.id === id);
      const newer = vs.filter((v) => v.model && adopted && v.model.revision > adopted.revision);
      if (newer.length) attention.push(`Model ${id}: a change prepared at revision ${newer.map((v) => v.model!.revision).join(', ')} was never confirmed and is not applied; the model is at its confirmed revision ${adopted!.revision}.`);
      if (!confirmed.has(id) && vs.some((v) => v.model)) attention.push(`Model ${id}: a state file of a model the confirmed session does not have (deleted, or made by a call that was never confirmed) was found and is not restored.`);
    }
  } else if (versions.size) {
    attention.push('Which state was the last confirmed one cannot be known, so no model was put back: each model found was saved as a .ded for you to open with import_model. A file may hold a model that was deleted, or a change that was never confirmed.');
    for (const [, vs] of [...versions].sort((a, b) => Number(a[0].slice(1)) - Number(b[0].slice(1)))) {
      const usable = vs.filter((v) => v.model).sort((a, b) => b.model!.revision - a.model!.revision);
      for (const v of usable) await save(v.model!, 'found without a confirmed session: it may be a deleted model, or a change that was never confirmed');
      for (const v of vs.filter((x) => !x.model)) { setAside(v.f); attention.push(`A damaged state file (${v.f}) was set aside.`); }
    }
  }
  ws.adopt(models, session && typeof session.seq === 'number' ? session.seq : Math.max(0, ...[...versions.keys()].map((id) => Number(id.slice(1)) || 0)), session && typeof session.current === 'string' ? session.current : null);
  written = kept;
  writtenIn = dir;
  const asLeft = process.env.STABILEO_MCP_RESUMED === '1' && !attention.length && !recoverable.length;
  lastRecovery = asLeft ? null : models.length || attention.length || recoverable.length ? { restored: models.map((m) => ({ id: m.id, name: m.name, revision: m.revision })), recoverable, attention } : null;
  return lastRecovery;
}
