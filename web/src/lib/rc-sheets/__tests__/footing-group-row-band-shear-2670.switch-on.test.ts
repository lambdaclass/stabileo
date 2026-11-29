import { describe, it, expect } from 'vitest';
import { CIRSOC_FOOTING_ANCHORAGE } from '../codes';
import { analyseGroup } from '../footing-group';
import { groupRow } from '../footing-group-row';
import { groupDemand } from '../footing-choice';
import { CIRSOC_ONE_WAY } from '../footing-design';
import { ratioOf } from '../types';
import type { FootingAdopted, FootingContext, FootingDemand, FootingGroup } from '../footing-types';

const code = { ...CIRSOC_ONE_WAY, anchorage: CIRSOC_FOOTING_ANCHORAGE };
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'minimum', diameters: [10, 12, 16, 20, 25] };
const fmt = (v: number, d = 2) => v.toFixed(d);
const column = (n: number, x: number, N: number, Nu: number): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 },
  service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: Nu, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 200 },
});
const g: FootingGroup = { kind: 'strip', members: [column(1, 0, 600, 840), column(2, 4, 600, 840), column(3, 8, 600, 840)], axis: 'x', reason: 'overlap' };
const big = { dia: 25, spacing: 0.1 };

const checks = (a: FootingAdopted) => {
  const r = analyseGroup(g, ctx, a, code);
  return [...r.strips.flatMap((s) => [ratioOf(s.mBottom, s.phiMnBottom), ratioOf(s.mTop, s.phiMnTop), ratioOf(s.vu, s.phiVc)]), ...r.columns.map((k) => k.punching?.utilization ?? 0), r.bearing?.use ?? 0, ...r.bands.flatMap((b) => [ratioOf(b.mu, b.phiMn), ratioOf(b.vu, b.phiVc)])];
};
const bandShear = (a: FootingAdopted) => Math.max(...analyseGroup(g, ctx, a, code).bands.map((b) => ratioOf(b.vu, b.phiVc)));

describe('a strip row reports the band shear across it in its utilization', () => {
  it.skip('known wrong result: #2670 reads above one where only the band across fails in shear', () => {
    const a: FootingAdopted = { B: 10, L: 3, h: 0.5, ex: 4, ey: 0, x: big, y: big, tops: { x: big }, columns: {} };
    const row = groupRow(groupDemand(g), ctx, a, fmt, code)!;
    expect(bandShear(a)).toBeGreaterThan(1);
    expect(row.status).toBe('fail');
    expect(row.utilization).toBeCloseTo(bandShear(a), 9);
  });

  it.skip('known wrong result: #2670 reads the band shear, below one, where it governs and holds', () => {
    const a: FootingAdopted = { B: 10, L: 3, h: 0.6, ex: 4, ey: 0, x: big, y: big, tops: { x: big }, columns: {} };
    const row = groupRow(groupDemand(g), ctx, a, fmt, code)!;
    expect(Math.max(...checks(a))).toBeLessThan(1);
    expect(bandShear(a)).toBeCloseTo(Math.max(...checks(a)), 9);
    expect(row.utilization).toBeCloseTo(bandShear(a), 9);
  });

  it('still reads the strip shear where it governs over the band', () => {
    const a: FootingAdopted = { B: 10, L: 2, h: 0.6, ex: 4, ey: 0, x: big, y: big, tops: { x: big }, columns: {} };
    const r = analyseGroup(g, ctx, a, code);
    const s = r.strips[0]!;
    const row = groupRow(groupDemand(g), ctx, a, fmt, code)!;
    expect(bandShear(a)).toBeLessThan(ratioOf(s.vu, s.phiVc));
    expect(ratioOf(s.vu, s.phiVc)).toBeCloseTo(Math.max(...checks(a)), 9);
    expect(row.utilization).toBeCloseTo(Math.max(...checks(a)), 9);
  });
});
