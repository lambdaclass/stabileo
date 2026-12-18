import { ApiError, request } from '../api/client';

export interface SpendEstimate {
  quote_id: string | null;
  model: string;
  micros: number;
  operation: string;
  p50_micros: number;
  p95_micros: number;
  source: 'measured' | 'assumed';
  needs_confirmation: boolean;
  fits: boolean;
  blocked_by: string | null;
  alternatives: { kind: string; tier?: string; sheets?: number; operation?: string; p50_micros: number; p95_micros: number }[];
}

/** What a run is allowed to spend: the hold the AI service checks every call against. */
export interface GuardHold {
  id: string;
  model: string;
  operation: string;
}

export type GuardOutcome<T> =
  | { status: 'ran'; value: T; estimate: SpendEstimate; hold: GuardHold }
  | { status: 'disabled'; value: T }
  | { status: 'declined'; estimate: SpendEstimate }
  | { status: 'refused'; estimate: SpendEstimate | null; reason: string }
  | { status: 'unavailable'; reason: string }
  | { status: 'uncertain' };

export interface GuardOptions<T> {
  /** Spending control is on for this operation. Off, the work runs as it always did; on, nothing runs without a hold. */
  enabled: boolean;
  operation: string;
  sheets?: number;
  tier?: string;
  /** One per intent: a double click or a retry passes the same key and reaches the same hold. */
  key: string;
  /** Asked with the quote it would confirm; a confirmation never carries over to another quote. */
  confirm: (estimate: SpendEstimate) => Promise<boolean>;
  run: (hold: GuardHold | null) => Promise<T>;
}

const BASE = '/api/v1/billing/spend';
const inFlight = new Map<string, Promise<GuardOutcome<unknown>>>();

/** A request that may have reached the server without its answer reaching us. */
const uncertain = (e: unknown) => !(e instanceof ApiError) || e.status === 0;

/**
 * Runs an AI operation under the account's spending control: a quote, confirmation of that quote
 * when it is above the threshold, a hold, the run, and the hold closed as completed, failed or
 * cancelled. With the control on, nothing runs unless the hold exists: an unreachable control is
 * `unavailable`, a reservation whose answer was lost is retried once with the same key and is
 * `uncertain` if it is still unknown. Concurrent calls with the same key share one outcome.
 */
export function guarded<T>(opts: GuardOptions<T>): Promise<GuardOutcome<T>> {
  const running = inFlight.get(opts.key);
  if (running) return running as Promise<GuardOutcome<T>>;
  const outcome = guard(opts).finally(() => inFlight.delete(opts.key));
  inFlight.set(opts.key, outcome as Promise<GuardOutcome<unknown>>);
  return outcome;
}

async function guard<T>(opts: GuardOptions<T>): Promise<GuardOutcome<T>> {
  if (!opts.enabled) return { status: 'disabled', value: await opts.run(null) };

  for (let attempt = 0; attempt < 2; attempt++) {
    let estimate: SpendEstimate;
    try {
      estimate = (await request<{ data: SpendEstimate }>('POST', `${BASE}/estimates`, { body: { operation: opts.operation, sheets: opts.sheets, tier: opts.tier }, auth: true })).data;
    } catch (e) {
      return { status: 'unavailable', reason: e instanceof ApiError ? e.code || String(e.status) : 'network' };
    }
    if (!estimate.quote_id) return { status: 'unavailable', reason: 'no_quote' };
    if (!estimate.fits) return { status: 'refused', estimate, reason: estimate.blocked_by ?? 'available' };
    if (estimate.needs_confirmation && !(await opts.confirm(estimate))) return { status: 'declined', estimate };

    const reserved = await reserve(opts, estimate);
    if (reserved === 'stale') continue;
    if ('status' in reserved) return reserved;
    return { status: 'ran', value: await runOn(reserved, opts), estimate, hold: reserved };
  }
  return { status: 'unavailable', reason: 'quote_stale' };
}

async function reserve<T>(opts: GuardOptions<T>, estimate: SpendEstimate): Promise<GuardHold | GuardOutcome<T> | 'stale'> {
  const body = { quote_id: estimate.quote_id, idempotency_key: opts.key, confirm: estimate.needs_confirmation ? estimate.quote_id : undefined };
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const hold = (await request<{ data: GuardHold & { status: string } }>('POST', `${BASE}/reservations`, { body, auth: true })).data;
      if (hold.status !== 'open') return { status: 'unavailable', reason: `hold_${hold.status}` };
      return { id: hold.id, model: hold.model, operation: hold.operation };
    } catch (e) {
      if (e instanceof ApiError && ['quote_stale', 'quote_expired', 'quote_used'].includes(e.code)) return 'stale';
      if (e instanceof ApiError && e.code === 'spend_refused') return { status: 'refused', estimate, reason: (e.details as unknown as { reason?: string })?.reason ?? 'available' };
      if (e instanceof ApiError && e.code === 'confirmation_required') return { status: 'declined', estimate };
      if (!uncertain(e)) return { status: 'unavailable', reason: e instanceof ApiError ? e.code || String(e.status) : 'error' };
      if (attempt === 1) return { status: 'uncertain' };
    }
  }
  return { status: 'uncertain' };
}

async function runOn<T>(hold: GuardHold, opts: GuardOptions<T>): Promise<T> {
  let outcome: 'completed' | 'failed' | 'cancelled' = 'failed';
  try {
    const value = await opts.run(hold);
    outcome = 'completed';
    return value;
  } catch (e) {
    outcome = e instanceof DOMException && e.name === 'AbortError' ? 'cancelled' : (e as { name?: string })?.name === 'AbortError' ? 'cancelled' : 'failed';
    throw e;
  } finally {
    await request('POST', `${BASE}/reservations/${encodeURIComponent(hold.id)}/close`, { body: { outcome }, auth: true }).catch(() => undefined);
  }
}
