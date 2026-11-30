import { describe, it, expect } from 'vitest';
import { CIRSOC_FOOTING_ANCHORAGE } from '../codes';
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
const mesh = (dia: number) => ({ dia, spacing: 0.15 });
const base: FootingAdopted = { B: 10, L: 1.2, h: 0.6, ex: 4, ey: 0, x: mesh(12), y: mesh(12), columns: {} };
const ldh = (dia: number) => CIRSOC_FOOTING_ANCHORAGE.ldh({ fc: 25, fy: 420 }, dia);

describe.skip('known wrong result: #2670 a group footing anchors its thickest tension bar, top and added bars included', () => {
  it('reads the bottom mesh alone when nothing thicker is laid', () => {
    expect(analyseGroup(g, ctx, { ...base, tops: { x: mesh(10) } }, code).anchorage.ld).toBeCloseTo(ldh(12), 9);
  });

  it('reads a thicker top bar', () => {
    expect(analyseGroup(g, ctx, { ...base, tops: { x: mesh(25) } }, code).anchorage.ld).toBeCloseTo(ldh(25), 9);
  });

  it('reads a thicker added bar, bottom or top', () => {
    for (const face of ['bottom', 'top'] as const) {
      const a: FootingAdopted = { ...base, extra: [{ dir: 'x', face, lo: -0.3, hi: 0.3, mesh: mesh(20) }] };
      expect(analyseGroup(g, ctx, a, code).anchorage.ld).toBeCloseTo(ldh(20), 9);
    }
  });
});
