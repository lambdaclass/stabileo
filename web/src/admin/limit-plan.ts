import type { AiProviderCard, AiProviderStatus } from '../lib/api/admin';

const USD = 1_000_000;
const CENT = 10_000;

/** Whole cents or nothing: `null` for what is not an amount over zero with up to two decimals. */
export function dollarsToMicros(dollars: number | null | undefined): number | null {
  if (typeof dollars !== 'number' || !Number.isFinite(dollars) || dollars <= 0 || dollars >= USD) return null;
  const cents = Math.round(dollars * 100);
  return Math.abs(dollars * 100 - cents) < 1e-6 ? cents * CENT : null;
}

export interface LimitPlan {
  current: number | null;
  used: number | null;
  left: number | null;
  problem: 'format' | 'maximum' | 'same' | 'low' | null;
  /** True though the change can be made. */
  notes: ('other_budget' | 'balance_short' | 'still_short')[];
}

/** What a new limit would leave. The server judges again with the limit it reads by then. */
export function planLimit(card: AiProviderCard, account: AiProviderStatus['account'], maximum: number | null, wanted: number | null): LimitPlan {
  const current = card.key_limit?.limit_micros ?? null;
  const used = card.key_limit ? card.key_limit.limit_micros - card.key_limit.remaining_micros : (card.spent?.month ?? null);
  const left = wanted !== null && used !== null ? wanted - used : null;
  const reserve = card.outlook.reserve_micros;
  const plan: LimitPlan = { current, used, left, problem: null, notes: [] };

  if (wanted === null) plan.problem = 'format';
  else if (wanted === current) plan.problem = 'same';
  else if (maximum !== null && wanted > maximum) plan.problem = 'maximum';
  else if ((current === null || wanted < current) && left !== null && left < reserve) plan.problem = 'low';
  if (plan.problem || wanted === null) return plan;

  if (card.limit && card.limit.scope !== 'key_limit') plan.notes.push('other_budget');
  if (left !== null && account.balance_micros !== null && account.balance_micros < left) plan.notes.push('balance_short');
  if (left !== null && left < reserve) plan.notes.push('still_short');
  return plan;
}

/** The date of an instant where the person is, as a date field takes it. */
export function localDate(at: number): string {
  const d = new Date(at);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

/** The last second of a date where the person is, or `null` for what is not a date after today within 90 days. */
export function endOfDay(date: string, now: number): string | null {
  const at = /^\d{4}-\d\d-\d\d$/.test(date) ? new Date(`${date}T23:59:59`).getTime() : NaN;
  if (Number.isNaN(at) || date <= localDate(now) || at - now > 90 * 86_400_000) return null;
  return new Date(at).toISOString().replace('.000Z', 'Z');
}

/** The highest limit an authorised raise could still reach this period. */
export function highestRaised(limit: number, step: number, cap: number, raised: number, maximum: number | null): number {
  const times = Math.max(0, Math.floor((cap - raised) / step));
  const within = maximum === null ? times : Math.min(times, Math.max(0, Math.floor((maximum - limit) / step)));
  return limit + within * step;
}
