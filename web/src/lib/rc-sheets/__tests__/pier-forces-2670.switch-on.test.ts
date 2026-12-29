import { it, expect, vi } from 'vitest';
import { cirsoc201Engine } from '../../engine/codes/argentina/cirsoc201-engine';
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

it('a pier section checked against no force combination is not verified', () => {
  const k = checkPier(P!, bars, mat, []);
  expect(k.ok).toBe(false);
  expect(k.ratios).toEqual([]);
});

it('a combination a member of the pier lacks gives no partial resultant to check', () => {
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

it('reuses only the capacity for the same section and load, and checks the current combination', () => {
  const column = cd(['U']);
  const k = { ...g(1000), combo: 'U', mx: 20, my: 400 };
  const expected = checkPier(P!, bars, mat, [k]);
  expect(Number.isFinite(expected.ratio)).toBe(true);
  const proto = cirsoc201Engine('Section').prototype;
  const capacity = vi.spyOn(proto, 'momentCapacityAtAxial');
  const info = vi.spyOn(proto, 'info');
  try {
    const first = checkPier(P!, bars, mat, [k], column);
    expect(first).toEqual(expected);
    first.ratios[0] = -1;
    expect(checkPier(P!, structuredClone(bars), { ...mat }, [{ ...k, combo: 'V', vy: 10 }], column))
      .toEqual({ ...expected, combo: 'V' });
    expect(capacity).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenCalledTimes(2);

    const changed = structuredClone(bars);
    changed[0]!.area += 1e-15;
    const shifted = { ...P!, centroid: { ...P!.centroid, x: P!.centroid.x + 1e-10 } };
    const cases: Parameters<typeof checkPier>[] = [
      [P!, changed, mat, [k]], [shifted, bars, mat, [k]],
      [P!, bars, { ...mat, fc: 30 }, [k]], [P!, bars, { ...mat, fy: 500 }, [k]],
      [P!, bars, mat, [{ ...k, n: k.n + 1e-10 }]], [P!, bars, mat, [{ ...k, mx: k.mx + 1e-10 }]],
      [P!, bars, mat, [{ ...k, my: k.my + 1e-10 }]],
      [P!, bars, mat, [{ ...k, mx: 0 }]], [P!, bars, mat, [{ ...k, mx: -0 }]],
    ];
    for (const [pier, layout, material, loads] of cases) {
      const reference = checkPier(pier, layout, material, loads);
      capacity.mockClear();
      expect(checkPier(pier, layout, material, loads, column)).toEqual(reference);
      expect(capacity).toHaveBeenCalledTimes(1);
    }
  } finally {
    capacity.mockRestore();
    info.mockRestore();
  }
});

it('retries unavailable capacities and keeps the axial and finite input checks on repeated queries', () => {
  const column = cd(['U']);
  const k = { ...g(1000), combo: 'U', mx: 20, my: 400 };
  const loads = [k, { ...k, n: 1e8 }, { ...k, n: -1e8 }, { ...g(1000), combo: 'axial' }];
  const expected = checkPier(P!, bars, mat, loads);
  const capacity = vi.spyOn(cirsoc201Engine('Section').prototype, 'momentCapacityAtAxial');
  try {
    for (const value of [NaN, 0]) {
      capacity.mockReturnValueOnce(Float64Array.of(value));
      expect(checkPier(P!, bars, mat, loads, column).ratio).toBe(Infinity);
    }
    expect(checkPier(P!, bars, mat, loads, column)).toEqual(expected);
    expect(checkPier(P!, bars, mat, loads, column)).toEqual(expected);
    expect(capacity).toHaveBeenCalledTimes(3);
    for (const mx of [NaN, Number.MAX_VALUE]) {
      const run = () => checkPier(P!, bars, mat, [{ ...k, mx }], column);
      expect(run).toThrow();
      expect(run).toThrow();
    }
    expect(capacity).toHaveBeenCalledTimes(7);
  } finally {
    capacity.mockRestore();
  }
});

it('keeps the cached prefix across repeated scans of many loads and layouts', () => {
  const column = cd(['U']);
  const loads = Array.from({ length: 257 }, (_, i) => ({ ...g(1000 + i), combo: String(i), mx: 20, my: 400 }));
  const layouts = Array.from({ length: 9 }, (_, i) => bars.map((b) => ({ ...b, area: b.area * (1 + i / 100) })));
  const scan = () => layouts.map((layout, i) => checkPier(P!, layout, mat, i ? [loads[0]!] : loads, column));
  const capacity = vi.spyOn(cirsoc201Engine('Section').prototype, 'momentCapacityAtAxial');
  try {
    const first = scan();
    expect(capacity).toHaveBeenCalledTimes(257 + 8);
    capacity.mockClear();
    expect(scan()).toStrictEqual(first);
    expect(capacity).toHaveBeenCalledTimes(2);
  } finally {
    capacity.mockRestore();
  }
});
