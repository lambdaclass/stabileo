import { describe, it, expect } from 'vitest';
import { CIRSOC_FOOTING_ANCHORAGE } from '../codes';
import { analyseGroup } from '../footing-group';
import { analyseCombined } from '../footing-combined';
import { CIRSOC_ONE_WAY } from '../footing-design';
import { ratioOf } from '../types';
import type { FootingAdopted, FootingContext, FootingDemand, FootingGroup } from '../footing-types';

const code = { ...CIRSOC_ONE_WAY, anchorage: CIRSOC_FOOTING_ANCHORAGE };
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'minimum', diameters: [10, 12, 16, 20, 25], columnBars: { count: 4, dia: 16, tension: false }, second: { columnBars: { count: 4, dia: 16, tension: false } } };
const column = (n: number, x: number, N: number, Nu: number): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 },
  service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: Nu, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 200 },
});
const thin = { dia: 10, spacing: 0.3 };

describe('each combination is rated by every strength check it reaches (#2670)', () => {
  it.skip('known wrong result: #2670 rates a strip combination by its strip bending, not by punching alone', () => {
    const g: FootingGroup = { kind: 'strip', members: [column(1, 0, 600, 840), column(2, 4, 600, 840), column(3, 8, 600, 840)], axis: 'x', reason: 'overlap' };
    const a: FootingAdopted = { B: 10, L: 1.2, h: 0.6, ex: 4, ey: 0, x: thin, y: thin, tops: { x: thin }, columns: {} };
    const r = analyseGroup(g, ctx, a, code);
    const s = r.strips[0]!;
    const governing = Math.max(ratioOf(s.mBottom, s.phiMnBottom), ratioOf(s.mTop, s.phiMnTop), ratioOf(s.vu, s.phiVc));
    expect(governing).toBeGreaterThan(1);
    expect(r.combos[0]!.ratio).toBeGreaterThanOrEqual(governing - 1e-9);
  });

  it.skip('known wrong result: #2670 rates a strip combination by its band across', () => {
    const g: FootingGroup = { kind: 'strip', members: [column(1, 0, 600, 840), column(2, 4, 600, 840), column(3, 8, 600, 840)], axis: 'x', reason: 'overlap' };
    const a: FootingAdopted = { B: 10, L: 3, h: 0.6, ex: 4, ey: 0, x: { dia: 16, spacing: 0.1 }, y: { dia: 6, spacing: 0.3 }, tops: { x: { dia: 16, spacing: 0.1 } }, columns: {} };
    const r = analyseGroup(g, ctx, a, code);
    const band = Math.max(...r.bands.map((b) => ratioOf(b.mu, b.phiMn)));
    expect(band).toBeGreaterThan(1);
    expect(r.combos[0]!.ratio).toBeGreaterThanOrEqual(band - 1e-9);
  });

  it.skip('known wrong result: #2670 rates a combined footing combination by its transverse bands', () => {
    const d: FootingDemand = { ...column(1, 0, 400, 560), carried: column(2, 3, 600, 840) };
    const a: FootingAdopted = { B: 4.6, L: 3, h: 0.6, ex: 1.8, ey: 0, x: { dia: 16, spacing: 0.1 }, y: { dia: 6, spacing: 0.3 }, top: { dia: 16, spacing: 0.1 } };
    const r = analyseCombined(d, ctx, a, code);
    const band = Math.max(...r.bands.flatMap((b) => [ratioOf(b.mu, b.phiMn), ratioOf(b.vu, b.phiVc)]));
    expect(band).toBeGreaterThan(1);
    expect(r.combos[0]!.ratio).toBeGreaterThanOrEqual(band - 1e-9);
  });

  it.skip('known wrong result: #2670 rates a combination within every capacity by its governing check, below one', () => {
    const g: FootingGroup = { kind: 'strip', members: [column(1, 0, 600, 840), column(2, 4, 600, 840), column(3, 8, 600, 840)], axis: 'x', reason: 'overlap' };
    const a: FootingAdopted = { B: 10, L: 1.2, h: 0.8, ex: 4, ey: 0, x: { dia: 20, spacing: 0.1 }, y: { dia: 12, spacing: 0.15 }, tops: { x: { dia: 20, spacing: 0.1 } }, columns: {} };
    const r = analyseGroup(g, ctx, a, code);
    const s = r.strips[0]!;
    const all = [ratioOf(s.mBottom, s.phiMnBottom), ratioOf(s.mTop, s.phiMnTop), ratioOf(s.vu, s.phiVc), ...r.bands.flatMap((b) => [ratioOf(b.mu, b.phiMn), ratioOf(b.vu, b.phiVc)]), ...r.columns.map((k) => k.punching?.utilization ?? 0)];
    expect(Math.max(...all)).toBeLessThanOrEqual(1);
    expect(r.combos[0]!.ratio).toBeCloseTo(Math.max(...all), 9);
  });
});
