import { describe, it, expect } from 'vitest';
import { CIRSOC_FOOTING_ANCHORAGE } from '../codes';
import { analyseGroup } from '../footing-group';
import { analyseCombined } from '../footing-combined';
import { CIRSOC_ONE_WAY } from '../footing-design';
import type { FootingAdopted, FootingContext, FootingDemand, FootingGroup } from '../footing-types';

const code = { ...CIRSOC_ONE_WAY, anchorage: CIRSOC_FOOTING_ANCHORAGE };
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'minimum', diameters: [10, 12, 16, 20, 25], columnBars: { count: 4, dia: 16, tension: false }, second: { columnBars: { count: 4, dia: 16, tension: false } } };
const column = (n: number, x: number, Nu: number, Mx = 0): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 },
  service: { combo: 'D + L', N: Nu / 1.4, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: Nu, Mx, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 200 },
});
const mesh = { dia: 16, spacing: 0.1 };
const c = 1.3, W = 3;
const uniform = (N: number) => (N / W) * c ** 2 / 2;
const graded = (N: number, M: number) => uniform(N) + (12 * Math.abs(M)) / W ** 3 * (0.2 * c ** 2 / 2 + c ** 3 / 3);

describe('a column band across a footing under a transverse column moment', () => {
  it.skip('known wrong result: #2670: a combined footing: the band carries the pressure gradient of the moment', () => {
    const run = (Mx: number) => analyseCombined({ ...column(1, 0, 560), carried: column(2, 3, 840, Mx) }, ctx, { B: 4.6, L: W, h: 0.6, ex: 1.8, ey: 0, x: mesh, y: mesh, top: mesh }, code).bands[1]!;
    const flat = run(0), pushed = run(200);
    expect(flat.mu).toBeCloseTo(uniform(840), 6);
    expect(pushed.mu).toBeCloseTo(graded(840, 200), 2);
    expect(pushed.vu).toBeGreaterThan(flat.vu);
  });

  it.skip('known wrong result: #2670: a group strip: the band carries the pressure gradient of the moment', () => {
    const run = (Mx: number) => {
      const g: FootingGroup = { kind: 'strip', members: [column(1, 0, 840), column(2, 4, 840, Mx), column(3, 8, 840)], axis: 'x', reason: 'overlap' };
      return analyseGroup(g, ctx, { B: 10, L: W, h: 0.6, ex: 4, ey: 0, x: mesh, y: mesh, tops: { x: mesh }, columns: {} } as FootingAdopted, code).bands[1]!;
    };
    const flat = run(0), pushed = run(-200);
    expect(flat.mu).toBeCloseTo(uniform(840), 6);
    expect(pushed.mu).toBeCloseTo(graded(840, 200), 2);
    expect(pushed.vu).toBeGreaterThan(flat.vu);
  });
});
