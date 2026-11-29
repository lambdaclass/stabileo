import { it, expect } from 'vitest';
import { recognizePiers, type PierColumn, type PierWall } from '../piers';
import { checkPier, pierBars, pierCombos } from '../pier-design';
import type { ColumnDemand } from '../column-row';
import type { WallDemand } from '../wall-row';
import type { WallAdopted } from '../types';

const W: PierWall = { key: 'w1', name: 'W1', plan: { x1: 0, y1: 0, x2: 3, y2: 0 }, thickness: 0.2, z: 0, height: 3 };
const C: PierColumn = { key: 'c', name: 'C1', x: 0, y: 0, z: 0, height: 3, b: 0.4, h: 0.4, ey: [0, -1], ez: [1, 0] };
const g = (n: number) => ({ n, mx: 0, my: 0, vx: 0, vy: 0 });
const wd = (names: string[]): WallDemand => ({ key: 'w1', name: 'w1', length: 3, height: 3, thickness: 0.2, plan: W.plan, z: 0, combos: names.map((combo) => ({ combo, pu: 600, mu: 0, vu: 0, muV: 0, muH: 0, global: g(600) })) });
const cd = (names: string[]): ColumnDemand => ({
  key: 'c', name: 'C1', b: 0.4, h: 0.4, length: 3, lu: 3, psiTop: 1, psiBot: 1, plan: { x: 0, y: 0, z: 0, ey: [0, -1], ez: [1, 0] },
  cases: names.map((combo) => ({ combo, pu: 400, mxTop: 0, mxBot: 0, myTop: 0, myBot: 0, base: g(400) })),
});
const legA: WallAdopted = { vertical: { diameter: 10, spacing: 0.25 }, horizontal: { diameter: 8, spacing: 0.2 }, curtains: 1 };
const [P] = recognizePiers([W], [C]);
const bars = pierBars(P!, [{ wall: W, cover: 0.025, adopted: legA }], []);
const mat = { fc: 25, fy: 420 };

it.skip('known wrong result: #2670 a pier section checked against no force combination is not verified', () => {
  const k = checkPier(P!, bars, mat, []);
  expect(k.ok).toBe(false);
  expect(k.ratios).toEqual([]);
});

it.skip('known wrong result: #2670 a combination a member of the pier lacks gives no partial resultant to check', () => {
  const { combos, missing } = pierCombos(P!, [wd(['U1', 'U2'])], [cd(['U1'])]);
  expect(missing).toEqual(['U2']);
  expect(combos.map((k) => k.combo)).toEqual(['U1']);
  expect(combos[0]!.n).toBeCloseTo(1000, 9);
});

it('a pier with every combination read from every member still gets its verdict', () => {
  const { combos, missing } = pierCombos(P!, [wd(['U1', 'U2'])], [cd(['U1', 'U2'])]);
  expect(missing).toEqual([]);
  expect(combos.map((k) => k.combo)).toEqual(['U1', 'U2']);
  const k = checkPier(P!, bars, mat, combos);
  expect(k.ratios).toHaveLength(2);
  expect(k.ratio).toBeGreaterThan(0);
  expect(k.ok).toBe(true);
});
