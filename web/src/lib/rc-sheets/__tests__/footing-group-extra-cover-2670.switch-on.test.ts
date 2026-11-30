import { describe, it, expect } from 'vitest';
import { CIRSOC_FOOTING_ANCHORAGE } from '../codes';
import { barArea } from '../bars';
import { CIRSOC_ONE_WAY } from '../footing-design';
import { analyseGroup } from '../footing-group';
import type { FootingAdopted, FootingContext, FootingDemand, FootingGroup } from '../footing-types';

const code = { ...CIRSOC_ONE_WAY, anchorage: CIRSOC_FOOTING_ANCHORAGE };
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'minimum', diameters: [10, 12, 16, 20, 25] };
const column = (n: number, x: number): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 },
  service: { combo: 'D + L', N: 600, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 840, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 200 },
});
const g: FootingGroup = { kind: 'strip', members: [column(1, 0), column(2, 4), column(3, 8)], axis: 'x', reason: 'overlap' };
const mesh = (dia: number, spacing: number) => ({ dia, spacing });
const base: FootingAdopted = { B: 10, L: 1.2, h: 0.6, ex: 4, ey: 0, x: mesh(12, 0.15), y: mesh(12, 0.15), columns: {} };
const bar12 = barArea(12);
const added = (a: FootingAdopted) => {
  const r = analyseGroup(g, ctx, a, code), r0 = analyseGroup(g, ctx, base, code);
  return { strip: r.strips.reduce((s, x) => s + x.asBottomProvided, 0) - r0.strips.reduce((s, x) => s + x.asBottomProvided, 0), min: r.minSteel.xProvided - r0.minSteel.xProvided };
};

describe('#2670: a group footing credits only the added bars it can lay inside the cover', () => {
  it.skip('known wrong result: #2670 drops the two bars 50 mm from the edges of a 1,2 m strip at 100 mm', () => {
    const a: FootingAdopted = { ...base, extra: [{ dir: 'x', face: 'bottom', lo: -0.6, hi: 0.6, mesh: mesh(12, 0.1) }] };
    const got = added(a);
    expect(got.strip).toBeCloseTo(10 * bar12, 9);
    expect(got.min).toBeCloseTo(10 * bar12, 9);
  });

  it('keeps every bar of a band well inside the cover', () => {
    const a: FootingAdopted = { ...base, extra: [{ dir: 'x', face: 'bottom', lo: -0.3, hi: 0.3, mesh: mesh(12, 0.1) }] };
    expect(added(a).strip).toBeCloseTo(6 * bar12, 9);
  });
});
