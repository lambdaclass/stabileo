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

export class ToolRefusal extends Error {
  constructor(message: string, readonly hint?: string) { super(message); }
}

export const MAX_MODELS = 20;
export const MAX_MEMBERS = 20_000;
export const MAX_NODES = 20_000;
const MAX_HISTORY = 15;
/** The session's snapshots together, the models and their undo history: past it the oldest history goes, and a new model is refused. */
export const sessionBudgetBytes = () => Math.max(1, Number(process.env.STABILEO_MCP_SESSION_MB ?? 512)) * 1024 * 1024;

export interface StoredModel {
  id: string;
  name: string;
  snapshot: ModelSnapshot;
  history: Array<{ snapshot: ModelSnapshot; change: string }>;
  revision: number;
  /** What made it: the tool and its arguments, for the reproducibility bundle. */
  origin: { tool: string; args: unknown };
  selfWeight: boolean;
}

function checkSize(): void {
  if (modelStore.elements.size > MAX_MEMBERS || modelStore.nodes.size > MAX_NODES) {
    throw new ToolRefusal(`The model has ${modelStore.nodes.size} nodes and ${modelStore.elements.size} members; this server takes at most ${MAX_NODES} and ${MAX_MEMBERS}.`, 'Open larger models in the Stabileo app.');
  }
}

let workspaceSeq = 0;
let loaded: { ws: number; id: string; revision: number } | null = null;
let solved: { ws: number; id: string; revision: number; selfWeight: boolean } | null = null;
let chain: Promise<unknown> = Promise.resolve();

/** Runs `fn` after every call queued before it: one tool call on the stores at a time. */
export function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn);
  chain = run.catch(() => undefined);
  return run;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const sizeOf = (v: unknown) => JSON.stringify(v).length;

/** Basic 3D with its load cases shown, so its combinations are solved. */
function workspaceMode(): void {
  uiStore.analysisMode = '3d';
  uiStore.loadCasesEnabled = true;
}

export class Workspace {
  readonly key = ++workspaceSeq;
  readonly models = new Map<string, StoredModel>();
  current: string | null = null;
  private seq = 0;

  /** The bytes the session's snapshots take, models and history. */
  bytes(): number {
    let n = 0;
    for (const m of this.models.values()) { n += sizeOf(m.snapshot); for (const h of m.history) n += sizeOf(h.snapshot); }
    return n;
  }

  /** Room for `extra` more bytes: the oldest history is dropped first; a refusal when models alone do not fit. */
  private makeRoom(extra: number): void {
    const budget = sessionBudgetBytes();
    let total = this.bytes() + extra;
    while (total > budget) {
      let oldest: StoredModel | null = null;
      for (const m of this.models.values()) if (m.history.length && (!oldest || m.history.length > oldest.history.length)) oldest = m;
      if (!oldest) break;
      total -= sizeOf(oldest.history.shift()!.snapshot);
    }
    if (total > budget) throw new ToolRefusal(`The session's models would take ${(total / 1048576).toFixed(0)} MB, more than the ${(budget / 1048576).toFixed(0)} MB a session keeps.`, 'Delete models you no longer need with delete_model.');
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
    this.current = m.id;
    if (!loaded || loaded.ws !== this.key || loaded.id !== m.id || loaded.revision !== m.revision) {
      workspaceMode();
      modelStore.restore(clone(m.snapshot));
      historyStore.clear();
      resultsStore.clear3D();
      workspaceMode();
      loaded = { ws: this.key, id: m.id, revision: m.revision };
    }
    return m;
  }

  /** A new model, built on clean stores by `build`, made the current one. */
  create(name: string, origin: StoredModel['origin'], build: () => void): StoredModel {
    if (this.models.size >= MAX_MODELS) throw new ToolRefusal(`A session holds at most ${MAX_MODELS} models.`, 'Delete one with delete_model first.');
    loaded = null;
    solved = null;
    workspaceMode();
    modelStore.clear();
    historyStore.clear();
    resultsStore.clear3D();
    workspaceMode();
    build();
    workspaceMode();
    if (modelStore.elements.size === 0) throw new ToolRefusal('The model has no members.');
    checkSize();
    const snapshot = clone(modelStore.snapshot());
    this.makeRoom(sizeOf(snapshot));
    const id = `m${++this.seq}`;
    const m: StoredModel = { id, name: name || modelStore.model.name || id, snapshot, history: [], revision: 0, origin, selfWeight: true };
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
    const history = [...m.history];
    let out: T;
    try {
      out = fn();
      checkSize();
      m.history.push({ snapshot: before, change: what });
      if (m.history.length > MAX_HISTORY) m.history.shift();
      m.snapshot = clone(modelStore.snapshot());
      this.makeRoom(0);
    } catch (e) {
      m.snapshot = before;
      m.history = history;
      modelStore.restore(clone(before));
      resultsStore.clear3D();
      loaded = { ws: this.key, id: m.id, revision: m.revision };
      throw e;
    }
    m.revision++;
    loaded = { ws: this.key, id: m.id, revision: m.revision };
    resultsStore.clear3D();
    return out;
  }

  undo(m: StoredModel): string {
    const last = m.history.pop();
    if (!last) throw new ToolRefusal(`Model ${m.id} has no change to undo.`);
    m.snapshot = last.snapshot;
    m.revision++;
    this.use(m.id);
    return last.change;
  }

  copy(m: StoredModel, name?: string): StoredModel {
    if (this.models.size >= MAX_MODELS) throw new ToolRefusal(`A session holds at most ${MAX_MODELS} models.`, 'Delete one with delete_model first.');
    this.makeRoom(sizeOf(m.snapshot));
    const id = `m${++this.seq}`;
    const c: StoredModel = { ...m, id, name: name || `${m.name} (copy)`, snapshot: clone(m.snapshot), history: [], revision: 0, origin: { tool: 'copy_model', args: { from: m.id } } };
    this.models.set(id, c);
    this.current = id;
    return c;
  }

  remove(id: string): void {
    if (!this.models.delete(id)) throw new ToolRefusal(`There is no model "${id}".`);
    if (this.current === id) this.current = [...this.models.keys()].at(-1) ?? null;
    if (loaded?.ws === this.key && loaded.id === id) loaded = null;
  }

  /** The model's results, solving it first when what is in the stores is not its latest solve. */
  async solved(m: StoredModel, selfWeight?: boolean): Promise<void> {
    if (selfWeight !== undefined) m.selfWeight = selfWeight;
    this.use(m.id);
    const fresh = solved && solved.ws === this.key && solved.id === m.id && solved.revision === m.revision && solved.selfWeight === m.selfWeight
      && (resultsStore.perCase3D.size > 0 || !!resultsStore.results3D);
    if (fresh) return;
    workspaceMode();
    uiStore.includeSelfWeight = m.selfWeight;
    uiStore.selfWeightCaseId = null;
    solved = null;
    const out = await runGlobalSolve();
    if (!out.ok) throw new ToolRefusal(out.error ?? 'The model could not be solved.', 'check_model and get_model help find what is missing: supports, connections, sections.');
    await settledCertificates();
    solved = { ws: this.key, id: m.id, revision: m.revision, selfWeight: m.selfWeight };
  }
}
