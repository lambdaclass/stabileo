import { costOf, type Bill } from './cost';

export type Depth = { h: number; bill: Bill; ok: boolean };
export type Priced = { h: number; cost: number; ok: boolean };
export type Sweep = { depths: Priced[]; best: Priced | null };

/** Depths a site builds: every 5 cm between two limits. */
export function depthsBetween(from: number, to: number): number[] {
  const first = Math.ceil(from / 0.05 - 1e-9), last = Math.floor(to / 0.05 + 1e-9);
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, k) => Number(((first + k) * 0.05).toFixed(2)));
}

/** The bill of every depth with the bars it needs, one design a step. */
export function* sweepDepths(depths: readonly number[], designAt: (h: number) => Omit<Depth, 'h'>): Generator<undefined, Depth[]> {
  const found: Depth[] = [];
  for (const h of depths) { found.push({ h, ...designAt(h) }); yield; }
  return found;
}

/** The depths with their cost, and the cheapest that holds. */
export function price(depths: readonly Depth[], parity: number): Sweep {
  const priced = depths.map((d) => ({ h: d.h, ok: d.ok, cost: costOf(d.bill, parity) }));
  return { depths: priced, best: priced.filter((d) => d.ok).reduce<Priced | null>((a, d) => (!a || d.cost < a.cost - 1e-9 ? d : a), null) };
}

/** The cheapest cost found over this one's, from 0 to 100. */
export const scoreOf = (cost: number, best: Priced | null) => (best ? Math.min(100, Math.round((100 * best.cost) / cost)) : 100);

export type Level = 'good' | 'fair' | 'heavy' | 'fails';
export const levelOf = (ok: boolean, score: number | null): Level => (!ok ? 'fails' : score === null || score >= 90 ? 'good' : score >= 75 ? 'fair' : 'heavy');
