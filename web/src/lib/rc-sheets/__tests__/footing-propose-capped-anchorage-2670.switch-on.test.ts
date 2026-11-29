import { describe, it, expect } from 'vitest';
import { CIRSOC_FOOTING_ANCHORAGE } from '../codes';
import { analyseFooting, CIRSOC_ONE_WAY, proposeFooting } from '../footing-design';
import type { FootingContext, FootingDemand } from '../footing-types';

const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'minimum', diameters: [10, 12, 16, 20, 25] };
const code = { ...CIRSOC_ONE_WAY, anchorage: CIRSOC_FOOTING_ANCHORAGE };
const d: FootingDemand = {
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 },
  service: { combo: 'D + L', N: 400, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 560, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 200 },
};

describe('a footing capped across x, where the x bars cannot be anchored at the cap', () => {
  for (const max of [0.6, 0.8]) {
    it.skip(`known wrong result: #2670 does not report the sizing as reached at B ≤ ${max} m`, () => {
      const p = proposeFooting(d, ctx, code, { axis: 'x', max })!;
      const r = analyseFooting(d, ctx, p.adopted, code);
      expect(p.adopted.B).toBeLessThanOrEqual(max + 1e-9);
      expect(r.x.anchorage.ok).toBe(false);
      expect(r.y.anchorage.ok).toBe(true);
      expect(p.reached).toBe(false);
    });
  }

  it('reports it as reached once the cap leaves the x bars their anchorage', () => {
    const p = proposeFooting(d, ctx, code, { axis: 'x', max: 1 })!;
    const r = analyseFooting(d, ctx, p.adopted, code);
    expect(r.x.anchorage.ld).toBeLessThanOrEqual(r.x.anchorage.available + 1e-9);
    expect(r.x.anchorage.ok && r.y.anchorage.ok).toBe(true);
    expect(p.reached).toBe(true);
  });

  it('reports an uncapped footing as reached', () => {
    const p = proposeFooting(d, ctx, code)!;
    const r = analyseFooting(d, ctx, p.adopted, code);
    expect(r.x.anchorage.ok && r.y.anchorage.ok).toBe(true);
    expect(p.reached).toBe(true);
  });
});
