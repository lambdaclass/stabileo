import { describe, it, expect } from 'vitest';
import { CIRSOC_FOOTING_ANCHORAGE } from '../codes';
import { analyseGroup } from '../footing-group';
import { CIRSOC_ONE_WAY } from '../footing-design';
import type { FootingAdopted, FootingContext, FootingDemand, FootingGroup } from '../footing-types';

const code = { ...CIRSOC_ONE_WAY, anchorage: CIRSOC_FOOTING_ANCHORAGE };
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'minimum', diameters: [10, 12, 16, 20, 25] };
const column = (n: number, x: number, extra: Partial<FootingDemand> = {}): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 },
  service: { combo: 'D + L', N: 600, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 840, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 200, subgrade: 80000 },
  ...extra,
});
const mesh = { dia: 12, spacing: 0.15 };
const a: FootingAdopted = { B: 10, L: 1.2, h: 0.4, ex: 4, ey: 0, x: mesh, y: mesh, tops: { x: mesh }, columns: {} };
const strip = (members: FootingDemand[]): FootingGroup => ({ kind: 'strip', members, axis: 'x', reason: 'overlap' });
const winklerOf = (members: FootingDemand[]) => analyseGroup(strip(members), ctx, a, code).strips[0]!;

describe('a strip on springs is read on them only where every load reaches the solve (#2670)', () => {
  it('reads a long strip on springs when every column has its service and factored loads', () => {
    const s = winklerOf([column(1, 0), column(2, 4), column(3, 8)]);
    expect(s.rigid).toBe(false);
    expect(s.winkler).toBeDefined();
    expect(s.winkler!.y).toBeGreaterThan(0);
    expect(s.winkler!.q).toBeGreaterThan(0);
  });

  it.skip('known wrong result: #2670 gives no spring reading when a column has no service load', () => {
    const s = winklerOf([column(1, 0), column(2, 4, { service: undefined }), column(3, 8)]);
    expect(s.rigid).toBe(false);
    expect(s.winkler).toBeUndefined();
  });

  it.skip('known wrong result: #2670 gives no spring reading when a combination is missing at a column other than the first', () => {
    const s = winklerOf([column(1, 0), column(2, 4), column(3, 8, { combos: [{ combo: 'U', N: 840, Mx: 0, My: 0, Vx: 0, Vy: 0 }, { combo: 'U2', N: 1500, Mx: 0, My: 0, Vx: 0, Vy: 0 }] })]);
    expect(s.winkler).toBeUndefined();
  });

  it.skip('known wrong result: #2670 gives no spring reading when the first column lacks a combination the others have', () => {
    const s = winklerOf([column(1, 0), column(2, 4, { combos: [{ combo: 'U', N: 840, Mx: 0, My: 0, Vx: 0, Vy: 0 }, { combo: 'U2', N: 1500, Mx: 0, My: 0, Vx: 0, Vy: 0 }] }), column(3, 8)]);
    expect(s.winkler).toBeUndefined();
  });
});
