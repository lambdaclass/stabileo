import { ApiError, request } from '../api/client';

export interface SpendEstimate {
  operation: string;
  p50_micros: number;
  p95_micros: number;
  source: 'measured' | 'assumed';
  needs_confirmation: boolean;
  fits: boolean;
  blocked_by: string | null;
  alternatives: { kind: string; tier?: string; sheets?: number; operation?: string; p50_micros: number; p95_micros: number }[];
}

export type GuardOutcome<T> =
  | { status: 'ran'; value: T; estimate: SpendEstimate }
  | { status: 'unguarded'; value: T }
  | { status: 'declined'; estimate: SpendEstimate }
  | { status: 'refused'; estimate: SpendEstimate; reason: string };

export interface GuardOptions<T> {
  operation: string;
  sheets?: number;
  tier?: string;
  /** One per intent: a double click or a retry passes the same key and reaches the same hold. */
  key: string;
  confirm: (estimate: SpendEstimate) => Promise<boolean>;
  run: () => Promise<T>;
}

const BASE = '/api/v1/billing/spend';
const inFlight = new Map<string, Promise<GuardOutcome<unknown>>>();

/** Errors that mean "no spending control here" (outside the sandbox, billing off, offline): never block the work for them. */
function controlUnavailable(e: unknown): boolean {
  return !(e instanceof ApiError) || e.status === 0 || e.status === 404 || e.status >= 500 || ['spend_controls_sandbox_only', 'billing_disabled'].includes(e.code);
}

/**
 * Runs an AI operation under the account's spending control: estimate, ask above the threshold,
 * set the credits aside, run, release what was not used. It only decides when it can: if the
 * control is unavailable (outside the sandbox, billing off, a network failure) the work runs as
 * before. Concurrent calls with the same key share one outcome.
 */
export function guarded<T>(opts: GuardOptions<T>): Promise<GuardOutcome<T>> {
  const running = inFlight.get(opts.key);
  if (running) return running as Promise<GuardOutcome<T>>;
  const outcome = guard(opts).finally(() => inFlight.delete(opts.key));
  inFlight.set(opts.key, outcome as Promise<GuardOutcome<unknown>>);
  return outcome;
}

async function guard<T>(opts: GuardOptions<T>): Promise<GuardOutcome<T>> {
  let estimate: SpendEstimate;
  try {
    estimate = (await request<{ data: SpendEstimate }>('POST', `${BASE}/estimates`, { body: { operation: opts.operation, sheets: opts.sheets, tier: opts.tier }, auth: true })).data;
  } catch (e) {
    if (controlUnavailable(e)) return { status: 'unguarded', value: await opts.run() };
    throw e;
  }

  if (!estimate.fits) return { status: 'refused', estimate, reason: estimate.blocked_by ?? 'available' };
  if (estimate.needs_confirmation && !(await opts.confirm(estimate))) return { status: 'declined', estimate };

  let holdId: string;
  try {
    const credits = Math.max(1, Math.ceil(estimate.p95_micros / 10_000));
    holdId = (await request<{ data: { id: string } }>('POST', `${BASE}/reservations`, { body: { operation: opts.operation, credits, idempotency_key: opts.key, confirmed: true }, auth: true })).data.id;
  } catch (e) {
    if (e instanceof ApiError && e.code === 'spend_refused') return { status: 'refused', estimate, reason: (e.details as unknown as { reason?: string }).reason ?? 'available' };
    if (controlUnavailable(e)) return { status: 'unguarded', value: await opts.run() };
    throw e;
  }

  try {
    return { status: 'ran', value: await opts.run(), estimate };
  } finally {
    await request('POST', `${BASE}/reservations/${encodeURIComponent(holdId)}/release`, { auth: true }).catch(() => undefined);
  }
}
