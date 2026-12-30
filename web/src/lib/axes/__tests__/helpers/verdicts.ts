import { expect } from 'vitest';
import { modelStore, resultsStore } from '../../../store';
import { verificationStore } from '../../../store/verification.svelte';
import { buildSheet } from '../../../steel-sheets/sheet';

export const CODES = ['aisc360-22', 'en1993-1-1', 'cirsoc301-2018', 'nbr8800-2024', 'is800-2007'] as const;

export type Row = readonly [member: number, title: string | undefined, status: string, ratio: unknown];
export function verdicts(code: (typeof CODES)[number]): Row[] {
  resultsStore.clear(); verificationStore.clear();
  const r = modelStore.solveCombinations3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setCombinationResults3D(r.perCase, r.perCombo, r.envelope);
  return buildSheet(code).pieces.flatMap((x) => x.members).flatMap((m) => m.rows.map((x) => [m.elementId, x.titleKey, x.status, x.ratio] as const)).sort((a, b) => a[0] - b[0]);
}
export function same(got: Row[], want: Row[], what: string): void {
  const key = (r: Row) => `${r[0]} ${r[1]} ${r[2]}`, byKey = (rows: Row[]) => [...rows].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : Number(a[3] ?? 0) - Number(b[3] ?? 0)));
  const [mine, theirs] = [byKey(got), byKey(want)];
  expect(mine.map(key), what).toEqual(theirs.map(key));
  mine.forEach((r, i) => { const w = theirs[i]![3]; if (typeof w === 'number') expect(Math.abs((r[3] as number) - w), `${what}: ${key(r)} ${String(r[3])} for ${w}`).toBeLessThan(1e-7 * Math.max(1, Math.abs(w))); });
}
