/**
 * The models an MCP session works on. The app's stores hold one model at a time, so a session
 * keeps each of its models as a snapshot and loads the one a tool asks for; results are those of
 * the model loaded, solved again whenever another model was loaded since. Tool calls run one at a
 * time (`exclusive`): the stores are the process's, and one process serves one session (stdio).
 */
import { modelStore } from '../store/model.svelte';
import { historyStore } from '../store/history.svelte';
import { uiStore } from '../store/ui.svelte';
import { resultsStore } from '../store/results.svelte';
import type { ModelSnapshot } from '../store/history.svelte';
import { runGlobalSolve } from '../engine/live-calc';
import { settledCertificates } from './results';
import { mechanismHint, mechanismOfModel } from './mechanism';
import { hasPlates, importedMeshHint, settlePlates } from './plates';
import { ToolRefusal } from './refusal';
import { ruleText } from './project-rules';
import { readAsServer } from './project-reading';
import type { ProjectSetup } from '../model/project-setup';
import { spectralCaseResults } from '../store/spectral-cases';
import { massLeftOut, leavingOutSpectral, needsProSolve, setSolveMode, spectralComputed, stateSelfWeight } from './solve-mode';
import { differencesOf, requireAnalysable, type Difference } from './fidelity';

export const MAX_MODELS = 20;
export const MAX_MEMBERS = 20_000;
export const MAX_NODES = 20_000;
const MAX_HISTORY = 15;
/**
 * The budget of the session's model snapshots (each model and its undo history, measured as the
 * length of their JSON). It bounds that part only: results, the JavaScript heap and the engine's
 * WebAssembly memory are outside it, and the process uses more (`memoryReport`).
 */
export const sessionBudgetBytes = () => Math.round(Math.max(0.01, Number(process.env.STABILEO_MCP_SESSION_MB ?? 512) || 512) * 1024 * 1024);
/** Optional: above this resident size (MB) no new model is made and nothing new is solved. Off unless STABILEO_MCP_MAX_RSS_MB is set. */
const rssLimitBytes = () => { const v = Number(process.env.STABILEO_MCP_MAX_RSS_MB); return Number.isFinite(v) && v > 0 ? v * 1024 * 1024 : null; };

/** What the process holds, each measured where it can be: the snapshot estimate is this server's own count; the rest is Node's. */
export function memoryReport(ws?: Workspace) {
  const u = process.memoryUsage();
  const limit = rssLimitBytes();
  return {
    snapshots_estimated_bytes: ws ? ws.bytes() : null,
    snapshots_budget_bytes: sessionBudgetBytes(),
    js_heap_used_bytes: u.heapUsed,
    js_heap_total_bytes: u.heapTotal,
    external_and_array_buffers_bytes: u.external,
    rss_bytes: u.rss,
    rss_limit_bytes: limit,
    reading: 'snapshots_* is what the session budget limits: the models and their undo history as JSON. The JavaScript heap holds them parsed, the results and the server. The engine\'s WebAssembly memory is in external_and_array_buffers_bytes, which Node cannot split further; it grows with the largest model solved and is not given back while the process lives. rss_bytes is what the operating system counts for the process. Only a restart of the server returns the engine\'s memory.',
  };
}

function checkProcessMemory(): void {
  const limit = rssLimitBytes();
  if (limit === null) return;
  const rss = process.memoryUsage().rss;
  if (rss > limit) throw new ToolRefusal(`The server holds ${(rss / 1048576).toFixed(0)} MB, more than the ${(limit / 1048576).toFixed(0)} MB set in STABILEO_MCP_MAX_RSS_MB.`, 'Restart the server to give the engine\'s memory back; models saved with export_model or export_bundle can be opened again.');
}

export interface StoredModel {
  id: string;
  name: string;
  snapshot: ModelSnapshot;
  /** The snapshot's JSON length, counted once when it is taken. */
  bytes: number;
  /** `at`: the session-wide order the entry was made in, so the oldest goes first whatever model it is of. */
  history: Array<{ snapshot: ModelSnapshot; change: string; bytes: number; at: number; selfWeight?: boolean }>;
  revision: number;
  /** What made it: the tool and its arguments, for the reproducibility bundle. */
  origin: { tool: string; args: unknown };
  selfWeight: boolean;
  /** The case a project file chose for Basic's self-weight; null: the first dead-load case, else the first case. */
  selfWeightCase: number | null;
  /** The global axes the model is solved in: its own, set when it is made, never the session's last import. */
  axes: 'rightHand' | 'leftHand';
  /** The units and global axes its project file states, when they are not the server's. */
  setup?: ProjectSetup;
  /** How the model differs from the project it came from (fidelity.ts), as of its last change or analysis. */
  differences?: Difference[];
  /** The simplifications the import accepted, by feature: a simplification that appears later needs its own acceptance. */
  acceptedSimplifications?: string[];
}

let historySeq = 0;

/** The model's own settings put where every analysis of the app reads them. */
function applySelfWeight(m: StoredModel): void {
  uiStore.axisConvention3D = m.axes;
  uiStore.includeSelfWeight = m.selfWeight;
  uiStore.selfWeightCaseId = m.selfWeightCase !== null && modelStore.model.loadCases.some((c) => c.id === m.selfWeightCase) ? m.selfWeightCase : null;
}

/** Whether the loaded model weighs: what it states, or the switch of a model that states nothing. */
function weighs(on: boolean): boolean {
  return needsProSolve() ? !!modelStore.model.analysis?.selfWeight?.length : on;
}

function checkSize(): void {
  if (modelStore.elements.size > MAX_MEMBERS || modelStore.nodes.size > MAX_NODES) {
    throw new ToolRefusal(`The model has ${modelStore.nodes.size} nodes and ${modelStore.elements.size} members; this server takes at most ${MAX_NODES} and ${MAX_MEMBERS}.`, hasPlates() ? 'A larger mesh_m on the plates makes fewer nodes; larger models open in the Stabileo app.' : 'Open larger models in the Stabileo app.');
  }
}

let workspaceSeq = 0;
let loaded: { ws: number; id: string; revision: number } | null = null;
let solved: { ws: number; id: string; revision: number; selfWeight: boolean; selfWeightCase: number | null; axes: string } | null = null;
let chain: Promise<unknown> = Promise.resolve();

/** Runs `fn` after every call queued before it: one tool call on the stores at a time. */
export function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn);
  chain = run.catch(() => undefined);
  return run;
}

/** A detached copy and the length of its JSON, from one serialisation. */
function taken<T>(v: T): { value: T; bytes: number } {
  const text = JSON.stringify(v);
  return { value: JSON.parse(text) as T, bytes: text.length };
}
const clone = <T>(v: T): T => taken(v).value;

export class Workspace {
  readonly key = ++workspaceSeq;
  readonly models = new Map<string, StoredModel>();
  current: string | null = null;
  /** What the app told its reader during the last solve (mass short in a spectral case, a mesh made). */
  solveNotes: string[] = [];
  private seq = 0;

  /** The bytes the session's snapshots take, models and history. */
  bytes(): number {
    let n = 0;
    for (const m of this.models.values()) { n += m.bytes; for (const h of m.history) n += h.bytes; }
    return n;
  }

  /**
   * Room for `extra` more bytes. The plan is made first and applied only when it fits: the oldest
   * undo entries of the whole session go first, whatever model they are of; when even without
   * every one of them the models do not fit, nothing is dropped and the operation is refused.
   */
  private makeRoom(extra: number, pending?: { m: StoredModel; bytes: number; history: StoredModel['history'] }): StoredModel['history'] | undefined {
    const budget = sessionBudgetBytes();
    const historyOf = (m: StoredModel) => (pending && m === pending.m ? pending.history : m.history);
    let total = extra;
    for (const m of this.models.values()) { total += pending && m === pending.m ? pending.bytes : m.bytes; for (const h of historyOf(m)) total += h.bytes; }
    if (total <= budget) return pending?.history;
    const entries = [...this.models.values()].flatMap((m) => historyOf(m).map((h) => ({ m, h }))).sort((a, b) => a.h.at - b.h.at);
    const drop = new Set<object>();
    for (const e of entries) {
      if (total <= budget) break;
      drop.add(e.h);
      total -= e.h.bytes;
    }
    if (total > budget) throw new ToolRefusal(`The session's model snapshots (each model and its undo history) would take ${(total / 1048576).toFixed(1)} MB even without any undo history, more than the ${(budget / 1048576).toFixed(1)} MB budget for them (STABILEO_MCP_SESSION_MB). Nothing was changed, the undo history included. That budget is not the memory of the process: list_models reports both.`, 'Delete models you no longer need with delete_model.');
    for (const m of this.models.values()) if (!(pending && m === pending.m)) m.history = m.history.filter((h) => !drop.has(h));
    return pending?.history.filter((h) => !drop.has(h));
  }

  /** The session as it is, to be put back when what a call did cannot be kept. */
  capture(): { models: StoredModel[]; seq: number; current: string | null } {
    return { models: [...this.models.values()].map((m) => ({ ...m, history: [...m.history] })), seq: this.seq, current: this.current };
  }

  restoreCapture(c: { models: StoredModel[]; seq: number; current: string | null }): void {
    this.models.clear();
    for (const m of c.models) this.models.set(m.id, m);
    this.seq = c.seq;
    this.current = c.current;
    loaded = null;
    solved = null;
  }

  /** The next model id's number, for the state a restarted server resumes. */
  get sequence(): number { return this.seq; }

  /** Models kept by a previous process of the same session (`persist.ts`), taken as they were; nothing is loaded or solved yet. */
  adopt(models: StoredModel[], seq: number, current: string | null): void {
    this.models.clear();
    for (const m of models) this.models.set(m.id, m);
    this.seq = Math.max(seq, ...models.map((m) => Number(m.id.slice(1)) || 0));
    this.current = current && this.models.has(current) ? current : [...this.models.keys()].at(-1) ?? null;
    loaded = null;
    solved = null;
  }

  list() {
    return [...this.models.values()].map((m) => ({ id: m.id, name: m.name, members: Array.isArray(m.snapshot.elements) ? m.snapshot.elements.length : 0, current: m.id === this.current, revisions: m.revision }));
  }

  /** The model asked for (the current one when none is named), loaded into the stores. */
  use(id?: unknown): StoredModel {
    const key = typeof id === 'string' && id ? id : this.current;
    if (!key) throw new ToolRefusal('There is no model yet.', 'Create one with generate_structure, create_model or import_model.');
    const m = this.models.get(key);
    if (!m) throw new ToolRefusal(`There is no model "${key}".`, `The models are: ${[...this.models.keys()].join(', ') || 'none'}. list_models shows them.`);
    if (!loaded || loaded.ws !== this.key || loaded.id !== m.id || loaded.revision !== m.revision) {
      setSolveMode();
      modelStore.restore(clone(m.snapshot));
      historyStore.clear();
      resultsStore.clear3D();
      setSolveMode();
      loaded = { ws: this.key, id: m.id, revision: m.revision };
    }
    readAsServer();
    applySelfWeight(m);
    return m;
  }

  /** A new model, built on clean stores by `build`, made the current one. */
  create(name: string, origin: StoredModel['origin'], build: () => void): StoredModel {
    if (this.models.size >= MAX_MODELS) throw new ToolRefusal(`A session holds at most ${MAX_MODELS} models.`, 'Delete one with delete_model first.');
    checkProcessMemory();
    loaded = null;
    solved = null;
    setSolveMode();
    modelStore.clear();
    historyStore.clear();
    resultsStore.clear3D();
    setSolveMode();
    uiStore.includeSelfWeight = true;
    uiStore.selfWeightCaseId = null;
    uiStore.axisConvention3D = 'rightHand';
    readAsServer();
    let setup: ProjectSetup | undefined;
    try { build(); } finally { setup = readAsServer(); }
    setSolveMode();
    settlePlates();
    stateSelfWeight();
    setSolveMode();
    if (modelStore.elements.size === 0 && !hasPlates()) throw new ToolRefusal('The model has no members or plates.');
    checkSize();
    const { value: snapshot, bytes } = taken(modelStore.snapshot());
    this.makeRoom(bytes);
    const id = `m${++this.seq}`;
    const m: StoredModel = { id, name: name || modelStore.model.name || id, snapshot, bytes, history: [], revision: 0, origin, selfWeight: weighs(uiStore.includeSelfWeight), selfWeightCase: uiStore.selfWeightCaseId, axes: (uiStore.axisConvention3D as string) === 'leftHand' ? 'leftHand' : 'rightHand' };
    if (setup) m.setup = setup;
    m.differences = differencesOf();
    this.models.set(id, m);
    this.current = id;
    loaded = { ws: this.key, id, revision: 0 };
    solved = null;
    return m;
  }

  /** Changes `fn` makes to the model, kept as its next revision; undo goes back one. */
  change<T>(m: StoredModel, what: string, fn: () => T): T {
    this.use(m.id);
    const before = m.snapshot;
    const beforeBytes = m.bytes;
    const history = [...m.history];
    let out: T;
    try {
      out = fn();
      setSolveMode();
      settlePlates();
      stateSelfWeight();
      checkSize();
      const next = taken(modelStore.snapshot());
      const kept = [...m.history, { snapshot: before, change: what, bytes: beforeBytes, at: ++historySeq, selfWeight: m.selfWeight }].slice(-MAX_HISTORY);
      m.history = this.makeRoom(0, { m, bytes: next.bytes, history: kept })!;
      m.snapshot = next.value;
      m.bytes = next.bytes;
    } catch (e) {
      m.snapshot = before;
      m.bytes = beforeBytes;
      m.history = history;
      modelStore.restore(clone(before));
      resultsStore.clear3D();
      loaded = { ws: this.key, id: m.id, revision: m.revision };
      throw e;
    }
    m.revision++;
    loaded = { ws: this.key, id: m.id, revision: m.revision };
    resultsStore.clear3D();
    setSolveMode();
    m.selfWeight = weighs(m.selfWeight);
    m.differences = differencesOf();
    return out;
  }

  undo(m: StoredModel): string {
    const last = m.history.pop();
    if (!last) throw new ToolRefusal(`Model ${m.id} has no change to undo.`);
    m.snapshot = last.snapshot;
    m.bytes = last.bytes;
    m.revision++;
    m.selfWeight = last.selfWeight ?? m.selfWeight;
    this.use(m.id);
    m.selfWeight = weighs(m.selfWeight);
    m.differences = differencesOf();
    return last.change;
  }

  copy(m: StoredModel, name?: string): StoredModel {
    if (this.models.size >= MAX_MODELS) throw new ToolRefusal(`A session holds at most ${MAX_MODELS} models.`, 'Delete one with delete_model first.');
    this.makeRoom(m.bytes);
    const id = `m${++this.seq}`;
    const c: StoredModel = { ...m, id, name: name || `${m.name} (copy)`, snapshot: clone(m.snapshot), bytes: m.bytes, history: [], revision: 0, origin: { tool: 'copy_model', args: { from: m.id } } };
    this.models.set(id, c);
    this.current = id;
    return c;
  }

  remove(id: string): void {
    if (!this.models.delete(id)) throw new ToolRefusal(`There is no model "${id}".`);
    if (this.current === id) this.current = [...this.models.keys()].at(-1) ?? null;
    if (loaded?.ws === this.key && loaded.id === id) loaded = null;
  }

  /** The model loaded, its differences from its project brought up to date, and an analysis refused when they forbid one. */
  analysable(m: StoredModel): void {
    this.use(m.id);
    m.differences = differencesOf();
    requireAnalysable(m);
  }

  /** Runs `fn` with the self-weight asked for, which the model keeps only when `fn` ends well. */
  async withSelfWeight<T>(m: StoredModel, on: unknown, fn: () => T | Promise<T>): Promise<T> {
    this.use(m.id);
    const was = m.selfWeight;
    if (typeof on === 'boolean' && on !== was && needsProSolve()) throw new ToolRefusal(`This model states its own self-weight (${was ? modelStore.model.analysis!.selfWeight!.map(ruleText).join('; ') : 'none'}), so self_weight does not switch it.`, `set_project_rules with self_weight ${was ? '[] takes it off' : '[{"case": "D"}] puts it in a case'}.`);
    if (typeof on === 'boolean') m.selfWeight = on;
    try { return await fn(); } catch (e) { m.selfWeight = was; applySelfWeight(m); throw e; }
  }

  /** The model's results, solving it first when what is in the stores is not its latest solve. */
  async solved(m: StoredModel): Promise<void> {
    this.analysable(m);
    const fresh = solved && solved.ws === this.key && solved.id === m.id && solved.revision === m.revision && solved.selfWeight === m.selfWeight && solved.selfWeightCase === m.selfWeightCase && solved.axes === m.axes
      && (resultsStore.perCase3D.size > 0 || !!resultsStore.results3D);
    if (fresh) return;
    checkProcessMemory();
    setSolveMode();
    applySelfWeight(m);
    solved = null;
    const before = new Set(uiStore.toasts.map((x) => x.id));
    const out = await leavingOutSpectral(() => runGlobalSolve());
    if (!out.ok) throw new ToolRefusal(out.error ?? 'The model could not be solved.', mechanismHint(mechanismOfModel()) ?? importedMeshHint() ?? 'check_model and get_model help find what is missing: supports, connections, sections.');
    if (spectralComputed() && modelStore.model.loadCases.some((c) => c.spectral && !resultsStore.perCase3D.has(c.id))) {
      const why = spectralCaseResults();
      throw new ToolRefusal(`The response-spectrum cases could not be computed: ${typeof why === 'string' ? why : 'the engine gave no result for them.'}`);
    }
    this.solveNotes = needsProSolve() ? uiStore.toasts.filter((x) => x.type === 'info' && !before.has(x.id)).map((x) => x.message) : [];
    if (spectralComputed()) this.solveNotes.push(...massLeftOut());
    await settledCertificates();
    solved = { ws: this.key, id: m.id, revision: m.revision, selfWeight: m.selfWeight, selfWeightCase: m.selfWeightCase, axes: m.axes };
  }
}
