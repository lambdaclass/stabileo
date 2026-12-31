import { ApiError, request } from '../api/client';
import { AiProviderError } from './providers/types';
import { spendRun, type SpendRun } from './reservation';

export interface SpendEstimate {
  quote_id: string | null;
  model: string;
  micros: number;
  operation: string;
  covers?: string[];
  p50_micros: number;
  p95_micros: number;
  source: 'measured' | 'assumed';
  needs_confirmation: boolean;
  fits: boolean;
  blocked_by: string | null;
  alternatives: { kind: string; tier?: string; sheets?: number; operation?: string; p50_micros: number; p95_micros: number }[];
}

/** What a run is allowed to spend: the hold the sandbox route checks every call against. */
export interface GuardHold {
  id: string;
  model: string;
  operation: string;
  /** The AI service operations its quote covers, as the server lists them. */
  covers: string[];
}

/** `off`: built without billing, or a valid configuration that turns the control off. `unknown`: the configuration could not be read, and nothing runs. */
export type SpendControl = 'off' | 'on' | 'unknown';

export type GuardOutcome<T> =
  | { status: 'ran'; value: T; estimate: SpendEstimate | null; hold: GuardHold }
  | { status: 'disabled'; value: T }
  | { status: 'declined'; estimate: SpendEstimate }
  | { status: 'cancelled' }
  | { status: 'refused'; estimate: SpendEstimate | null; reason: string }
  | { status: 'unavailable'; reason: string; afterReserving?: boolean }
  | { status: 'uncertain' }
  | { status: 'interrupted'; hold: GuardHold; error: unknown }
  | { status: 'closed'; hold: GuardHold; holdStatus: string };

export interface GuardOptions<T> {
  control: SpendControl;
  operation: string;
  sheets?: number;
  tier?: string;
  /** One per intent: a double click or a retry of the same intent passes the same key and reaches the same hold. */
  key: string;
  /** A retry of an intent that may already hold credits: its hold is looked up by key before anything else. */
  resume?: boolean;
  signal?: AbortSignal;
  /** Asked with the quote it would confirm; a confirmation never carries over to another quote. */
  confirm: (estimate: SpendEstimate) => Promise<boolean>;
  run: (spend: SpendRun | null) => Promise<T>;
}

const BASE = '/api/v1/billing/spend';
const inFlight = new Map<string, Promise<GuardOutcome<unknown>>>();

/** A request that may have reached the server without its answer reaching us. */
const lost = (e: unknown) => !(e instanceof ApiError) || e.status === 0;

const aborted = (e: unknown) => (e as { name?: string })?.name === 'AbortError';

/** A run cut off where a step may have been charged: its hold stays open for the same intent to look up. */
function cutOff(e: unknown): boolean {
  if (aborted(e)) return false;
  if ((e as { status?: number })?.status === 401) return true;
  return e instanceof AiProviderError && ['connection', 'unavailable', 'badResponse', 'unknown'].includes(e.kind);
}

/**
 * Runs an AI operation under the account's spending control: a quote, confirmation of that quote
 * when it is above the threshold, a hold, the run, and the hold closed as completed, failed or
 * cancelled. With the control on or unknown, nothing runs without a hold. Concurrent calls with
 * the same key share one outcome.
 */
export function guarded<T>(opts: GuardOptions<T>): Promise<GuardOutcome<T>> {
  const running = inFlight.get(opts.key);
  if (running) return running as Promise<GuardOutcome<T>>;
  const outcome = guard(opts).finally(() => inFlight.delete(opts.key));
  inFlight.set(opts.key, outcome as Promise<GuardOutcome<unknown>>);
  return outcome;
}

async function guard<T>(opts: GuardOptions<T>): Promise<GuardOutcome<T>> {
  if (opts.control === 'off') return { status: 'disabled', value: await opts.run(null) };
  if (opts.control !== 'on') return { status: 'unavailable', reason: 'config' };

  if (opts.resume) {
    const kept = await lookup(opts.key);
    if (kept === 'unknown') return { status: 'uncertain' };
    if (kept) {
      if (kept.status !== 'open') return { status: 'closed', hold: kept.hold, holdStatus: kept.status };
      return runOn(kept.hold, null, opts);
    }
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    let estimate: SpendEstimate;
    try {
      estimate = (await request<{ data: SpendEstimate }>('POST', `${BASE}/estimates`, { body: { operation: opts.operation, sheets: opts.sheets, tier: opts.tier }, auth: true })).data;
    } catch (e) {
      return { status: 'unavailable', reason: e instanceof ApiError ? e.code || String(e.status) : 'network' };
    }
    if (!estimate.quote_id) return { status: 'unavailable', reason: 'no_quote' };
    if (!estimate.fits) return { status: 'refused', estimate, reason: estimate.blocked_by ?? 'available' };
    if (estimate.needs_confirmation && !(await opts.confirm(estimate))) return opts.signal?.aborted ? { status: 'cancelled' } : { status: 'declined', estimate };
    if (opts.signal?.aborted) return { status: 'cancelled' };

    const reserved = await reserve(opts, estimate);
    if (reserved === 'stale') continue;
    if ('status' in reserved) return reserved;
    return runOn(reserved, estimate, opts);
  }
  return { status: 'unavailable', reason: 'quote_stale' };
}

function holdOf(data: GuardHold & { covers?: string[] }): GuardHold {
  return { id: data.id, model: data.model, operation: data.operation, covers: data.covers ?? [] };
}

async function lookup(key: string): Promise<{ hold: GuardHold; status: string } | null | 'unknown'> {
  try {
    const data = (await request<{ data: GuardHold & { status: string } }>('GET', `${BASE}/reservations?idempotency_key=${encodeURIComponent(key)}`, { auth: true })).data;
    return { hold: holdOf(data), status: data.status };
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    return 'unknown';
  }
}

async function reserve<T>(opts: GuardOptions<T>, estimate: SpendEstimate): Promise<GuardHold | GuardOutcome<T> | 'stale'> {
  const body = { quote_id: estimate.quote_id, idempotency_key: opts.key, confirm: estimate.needs_confirmation ? estimate.quote_id : undefined };
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const hold = (await request<{ data: GuardHold & { status: string } }>('POST', `${BASE}/reservations`, { body, auth: true })).data;
      if (hold.status !== 'open') return { status: 'closed', hold: holdOf(hold), holdStatus: hold.status };
      return holdOf(hold);
    } catch (e) {
      if (e instanceof ApiError && ['quote_stale', 'quote_expired', 'quote_used'].includes(e.code)) return 'stale';
      if (e instanceof ApiError && e.code === 'spend_refused') return { status: 'refused', estimate, reason: (e.details as unknown as { reason?: string })?.reason ?? 'available' };
      if (e instanceof ApiError && e.code === 'confirmation_required') return { status: 'declined', estimate };
      if (!lost(e)) return { status: 'unavailable', reason: e instanceof ApiError ? e.code || String(e.status) : 'error', afterReserving: true };
      if (attempt === 1) return { status: 'uncertain' };
    }
  }
  return { status: 'uncertain' };
}

async function runOn<T>(hold: GuardHold, estimate: SpendEstimate | null, opts: GuardOptions<T>): Promise<GuardOutcome<T>> {
  let value: T;
  try {
    value = await opts.run(spendRun(hold, opts.key));
  } catch (e) {
    if (cutOff(e)) return { status: 'interrupted', hold, error: e };
    await close(hold, aborted(e) ? 'cancelled' : 'failed');
    throw e;
  }
  await close(hold, 'completed');
  return { status: 'ran', value, estimate, hold };
}

async function close(hold: GuardHold, outcome: 'completed' | 'failed' | 'cancelled'): Promise<void> {
  await request('POST', `${BASE}/reservations/${encodeURIComponent(hold.id)}/close`, { body: { outcome }, auth: true }).catch(() => undefined);
}

/** Lets go of a kept intent's hold when the person moves on: closed as cancelled if it is still open. */
export async function abandon(key: string): Promise<void> {
  const kept = await lookup(key);
  if (kept && kept !== 'unknown' && kept.status === 'open') await close(kept.hold, 'cancelled');
}
