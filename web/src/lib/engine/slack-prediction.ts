/**
 * Which one-way members end up slack, foreseen without solving the structure at each pass.
 *
 * Taking a member out of a structure is the same as pushing its ends apart with the force it
 * carries. With the answer of the whole structure to a unit pair of forces at each one-way member,
 * solved once for all the load sets, every pass of the active-set loop is a small dense system.
 * The loop here flips the same members by the same rule as the one on the structure
 * (`member-behaviour.ts`), which then solves the set found and has the last word on it.
 */

/** The whole structure under a unit pair pushing one member's ends apart: axial force and stretch of each one-way member, in the order of `ids`. */
export interface UnitPair { force: Float64Array; stretch: Float64Array }
export interface OneWayAnswers { ids: number[]; pairs: UnitPair[] }

export type OneWay = 'tension' | 'compression';

/** The first pass, with every member in. `forceTolerance` and `stretchTolerance`: below them a value is nought. */
export interface FirstPass { force: Float64Array; stretch: Float64Array; forceTolerance: number; stretchTolerance: number }

/** A unit pair costs a back-substitution and a pass a factorization, some ten times as much: worth it with this many load sets. */
export const worthPredicting = (oneWay: number, loadSets: number): boolean => oneWay > 0 && oneWay <= 600 && loadSets * 10 >= oneWay;

export const flips = (kind: OneWay, out: boolean, force: number, stretch: number, t: Pick<FirstPass, 'forceTolerance' | 'stretchTolerance'>): boolean =>
  out ? (kind === 'tension' ? stretch > t.stretchTolerance : stretch < -t.stretchTolerance)
    : (kind === 'tension' ? force < -t.forceTolerance : force > t.forceTolerance);

/** The members out once nothing changes and the pass it happens at; null when it cycles, does not settle or the structure without them is close to a mechanism. */
export function predictSlack(kinds: readonly OneWay[], answers: OneWayAnswers, first: FirstPass, maxPasses: number): { out: Set<number>; passes: number } | null {
  const n = answers.ids.length, out = new Set<number>(), seen = new Set<string>();
  let force = first.force, stretch = first.stretch;
  for (let pass = 1; pass <= maxPasses; pass++) {
    const changed: number[] = [];
    for (let i = 0; i < n; i++) if (flips(kinds[i]!, out.has(i), force[i]!, stretch[i]!, first)) changed.push(i);
    if (changed.length === 0) return { out: new Set([...out].map((i) => answers.ids[i]!)), passes: pass };
    for (const i of changed) if (!out.delete(i)) out.add(i);
    const members = [...out].sort((a, b) => a - b), key = members.join(',');
    if (seen.has(key)) return null;
    seen.add(key);
    const push = pushesOf(members, answers, first.force);
    if (!push) return null;
    force = first.force.slice();
    stretch = first.stretch.slice();
    members.forEach((m, k) => {
      const p = push[k]!, pair = answers.pairs[m]!;
      for (let i = 0; i < n; i++) { force[i]! += p * pair.force[i]!; stretch[i]! += p * pair.stretch[i]!; }
    });
  }
  return null;
}

const SMALLEST_PIVOT = 1e-9;

/** The pushes that leave the ends of `members` as they are with those members away: p = N₀ + G·p. */
function pushesOf(members: readonly number[], answers: OneWayAnswers, force: Float64Array): Float64Array | null {
  const m = members.length, a = Array.from({ length: m }, () => new Float64Array(m + 1));
  members.forEach((row, r) => {
    members.forEach((col, c) => { a[r]![c] = (r === c ? 1 : 0) - answers.pairs[col]!.force[row]!; });
    a[r]![m] = force[row]!;
  });
  for (let c = 0; c < m; c++) {
    let best = c;
    for (let r = c + 1; r < m; r++) if (Math.abs(a[r]![c]!) > Math.abs(a[best]![c]!)) best = r;
    const pivot = a[best]![c]!;
    if (!(Math.abs(pivot) > SMALLEST_PIVOT)) return null;
    [a[c], a[best]] = [a[best]!, a[c]!];
    const top = a[c]!;
    for (let r = c + 1; r < m; r++) {
      const row = a[r]!, f = row[c]! / pivot;
      if (f !== 0) for (let k = c; k <= m; k++) row[k]! -= f * top[k]!;
    }
  }
  const x = new Float64Array(m);
  for (let r = m - 1; r >= 0; r--) {
    let s = a[r]![m]!;
    for (let k = r + 1; k < m; k++) s -= a[r]![k]! * x[k]!;
    x[r] = s / a[r]![r]!;
  }
  return x.every(Number.isFinite) ? x : null;
}
