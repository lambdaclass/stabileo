import type { FootingRow } from './footing-types';

export type FoundingLevels = ReadonlyMap<string, number>;
type Founded = Pick<FootingRow, 'B' | 'h' | 'founding'> & { demand: Pick<FootingRow['demand'], 'level' | 'footing' | 'at'> };
interface Storey { need: number; top: number; low: number }

const TOL = 1e-6;

/** What each storey's footings ask for: the underside of the deepest with its top at the column's foot, and the levels they stand at. */
function storeys(rows: readonly Founded[]): Map<string, Storey> {
  const out = new Map<string, Storey>();
  for (const r of rows) {
    if (r.demand.footing || !(r.B > 0)) continue;
    const key = r.demand.level ?? '', s = out.get(key) ?? { need: Infinity, top: -Infinity, low: Infinity };
    out.set(key, { need: Math.min(s.need, r.demand.at.z - r.h), top: Math.max(s.top, r.founding), low: Math.min(s.low, r.founding) });
  }
  return out;
}

/** The levels rows founded too shallow for the deepest of them have to go down to; null where each fits over its own. */
export function deeperFounding(rows: readonly Founded[]): FoundingLevels | null {
  const all = storeys(rows);
  return [...all.values()].some((s) => s.top > s.need + TOL) ? new Map([...all].map(([key, s]) => [key, Math.min(s.need, s.low)])) : null;
}

/**
 * The levels to design the rows at next, or null where they hold. A level that left a footing
 * thicker than its depth goes into `short` and is not tried again: another level may group the
 * columns otherwise and ask for that one back, without end. Past `refine` levels only go down,
 * which ends at the thickest footing there is.
 */
export function nextFounding(rows: readonly Founded[], levels: FoundingLevels, short: Map<string, number>, refine: boolean): FoundingLevels | null {
  const next = new Map<string, number>();
  let moved = false;
  for (const [key, s] of storeys(rows)) {
    const at = levels.get(key), deeper = s.top > s.need + TOL;
    if (deeper && at !== undefined) short.set(key, Math.min(at, short.get(key) ?? Infinity));
    const shallower = refine && s.low < s.need - TOL && s.need < (short.get(key) ?? Infinity) - TOL;
    next.set(key, deeper || shallower ? s.need : at ?? s.need);
    moved ||= deeper || shallower;
  }
  return moved ? next : null;
}
