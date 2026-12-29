/**
 * What the AI panel spends and how many turns it takes, per session, kept on this device only:
 * counts, tokens, tool names and error kinds, never a prompt, an answer, a model or a name.
 */

export type CallOutcome = 'draft' | 'ask' | 'compare' | 'text' | 'refusal' | 'error' | 'cancelled';

export interface AiCallRecord {
  at: number;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  tool: string | null;
  outcome: CallOutcome;
  /** The error's kind (its class name), never its message. */
  error?: string;
}

export interface AiSession {
  id: string;
  startedAt: number;
  calls: AiCallRecord[];
  /** Calls it took from the session's start or the last apply to each apply. */
  turnsToApply: number[];
  discarded: number;
}

export interface SessionSummary {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  tools: Record<string, number>;
  outcomes: Partial<Record<CallOutcome, number>>;
  errors: Record<string, number>;
  applied: number;
  turnsToApply: number[];
  discarded: number;
}

const DB = 'stabileo-ai-telemetry';
const STORE = 'sessions';
/** Sessions kept on the device; older ones are dropped when a new one is saved. */
export const KEPT_SESSIONS = 50;

export function summarize(s: AiSession): SessionSummary {
  const out: SessionSummary = { calls: s.calls.length, inputTokens: 0, outputTokens: 0, latencyMs: 0, tools: {}, outcomes: {}, errors: {}, applied: s.turnsToApply.length, turnsToApply: [...s.turnsToApply], discarded: s.discarded };
  for (const c of s.calls) {
    out.inputTokens += c.inputTokens;
    out.outputTokens += c.outputTokens;
    out.latencyMs += c.latencyMs;
    if (c.tool) out.tools[c.tool] = (out.tools[c.tool] ?? 0) + 1;
    out.outcomes[c.outcome] = (out.outcomes[c.outcome] ?? 0) + 1;
    if (c.error) out.errors[c.error] = (out.errors[c.error] ?? 0) + 1;
  }
  return out;
}

const safeName = (v: unknown): string => (typeof v === 'string' ? v.replace(/[^A-Za-z0-9_.:-]/g, '').slice(0, 64) : '');

export class AiTelemetry {
  session: AiSession;
  private sinceApply = 0;

  constructor(private readonly now: () => number = Date.now, private readonly persist = true) {
    this.session = this.fresh();
  }

  private fresh(): AiSession {
    const at = this.now();
    return { id: `${at.toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`, startedAt: at, calls: [], turnsToApply: [], discarded: 0 };
  }

  record(call: Omit<AiCallRecord, 'at'>): void {
    const clean: AiCallRecord = {
      at: this.now(),
      model: safeName(call.model),
      inputTokens: Math.max(0, Math.round(call.inputTokens || 0)),
      outputTokens: Math.max(0, Math.round(call.outputTokens || 0)),
      latencyMs: Math.max(0, Math.round(call.latencyMs || 0)),
      tool: call.tool ? safeName(call.tool) : null,
      outcome: call.outcome,
      ...(call.error ? { error: safeName(call.error) || 'Error' } : {}),
    };
    this.session.calls.push(clean);
    this.sinceApply++;
    this.save();
  }

  applied(): void {
    this.session.turnsToApply.push(this.sinceApply);
    this.sinceApply = 0;
    this.save();
  }

  discarded(): void {
    this.session.discarded++;
    this.save();
  }

  summary(): SessionSummary { return summarize(this.session); }

  /** Starts a new session, as a new conversation does. */
  reset(): void {
    this.session = this.fresh();
    this.sinceApply = 0;
  }

  private save(): void {
    if (!this.persist) return;
    void saveSession(structuredClone(this.session)).catch(() => undefined);
  }
}

function openDb(): Promise<IDBDatabase> | null {
  if (typeof indexedDB === 'undefined') return null;
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE, { keyPath: 'id' }); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const done = (tx: IDBTransaction) => new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });

export async function saveSession(s: AiSession): Promise<void> {
  const opening = openDb();
  if (!opening) return;
  const db = await opening;
  try {
    const all = await readAll(db);
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    store.put(s);
    const others = all.filter((x) => x.id !== s.id).sort((a, b) => b.startedAt - a.startedAt);
    for (const old of others.slice(KEPT_SESSIONS - 1)) store.delete(old.id);
    await done(tx);
  } finally {
    db.close();
  }
}

function readAll(db: IDBDatabase): Promise<AiSession[]> {
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result as AiSession[]);
    req.onerror = () => reject(req.error);
  });
}

/** Every session kept on this device, newest first: the baseline the bench compares against. */
export async function storedSessions(): Promise<AiSession[]> {
  const opening = openDb();
  if (!opening) return [];
  const db = await opening;
  try {
    return (await readAll(db)).sort((a, b) => b.startedAt - a.startedAt);
  } finally {
    db.close();
  }
}

export const aiTelemetry = new AiTelemetry();

interface ResponseLike {
  meta?: { modelUsed: string; inputTokens: number; outputTokens: number; latencyMs: number };
  rawAiResponse?: string;
  ask?: unknown; compare?: unknown; building?: unknown; generated?: unknown; bridge?: unknown;
  snapshot?: unknown; scopeRefusal?: boolean;
}

const toolOf = (raw: string | undefined): string | null => /^tool_call: ([A-Za-z_]+)\(/.exec(raw?.trim() ?? '')?.[1] ?? null;

/** One build call, by what came back. */
export function recordResponse(resp: ResponseLike, t: AiTelemetry = aiTelemetry): void {
  const outcome: CallOutcome = resp.ask ? 'ask' : resp.compare ? 'compare'
    : resp.building || resp.generated || resp.bridge || resp.snapshot ? 'draft'
    : resp.scopeRefusal ? 'refusal' : 'text';
  t.record({ model: resp.meta?.modelUsed ?? '', inputTokens: resp.meta?.inputTokens ?? 0, outputTokens: resp.meta?.outputTokens ?? 0, latencyMs: resp.meta?.latencyMs ?? 0, tool: toolOf(resp.rawAiResponse), outcome });
}

/** One build call that failed: what it cost when the answer arrived, and the error's kind. */
export function recordFailure(err: unknown, t: AiTelemetry = aiTelemetry): void {
  const e = err as { name?: string; rawAiResponse?: string; meta?: ResponseLike['meta'] } | null;
  if (e?.name === 'AbortError') {
    t.record({ model: '', inputTokens: 0, outputTokens: 0, latencyMs: 0, tool: null, outcome: 'cancelled' });
    return;
  }
  t.record({
    model: e?.meta?.modelUsed ?? '', inputTokens: e?.meta?.inputTokens ?? 0, outputTokens: e?.meta?.outputTokens ?? 0, latencyMs: e?.meta?.latencyMs ?? 0,
    tool: toolOf(e?.rawAiResponse), outcome: 'error', error: e?.name || 'Error',
  });
}
