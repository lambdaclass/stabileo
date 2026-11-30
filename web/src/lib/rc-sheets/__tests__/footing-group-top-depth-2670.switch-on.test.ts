import { describe, it, expect } from 'vitest';
import { CIRSOC_FOOTING_ANCHORAGE } from '../codes';
import { CIRSOC_ONE_WAY, stripReading } from '../footing-design';
import { analyseGroup } from '../footing-group';
import type { FootingAdopted, FootingContext, FootingDemand, FootingGroup } from '../footing-types';

const code = { ...CIRSOC_ONE_WAY, anchorage: CIRSOC_FOOTING_ANCHORAGE };
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'minimum', diameters: [10, 12, 16, 20, 25] };
const column = (n: number, x: number, y: number): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y, z: 0 }, column: { b: 0.4, h: 0.4 },
  service: { combo: 'D + L', N: 1000, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 1400, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 200 },
});
const g: FootingGroup = { kind: 'mat', members: [column(1, 0, 0), column(2, 6, 0), column(3, 0, 6), column(4, 6, 6)], reason: 'cover' };
const top = { dia: 16, spacing: 0.15 };

describe('#2670: a mat\'s top bars carry hogging at the depth they are laid at', () => {
  it.skip('known wrong result: #2670 reads the outer top direction at h − c − Ø/2 and the crossing one a bar lower', () => {
    const a: FootingAdopted = { B: 8, L: 8, h: 0.6, ex: 3, ey: 3, x: { dia: 12, spacing: 0.15 }, y: { dia: 12, spacing: 0.15 }, tops: { x: top, y: top }, columns: {} };
    const r = analyseGroup(g, ctx, a, code), { capOf } = stripReading(ctx, a.h, code);
    const zOf = { x: 0.6 - 0.05 - 0.008, y: 0.6 - 0.05 - 0.016 - 0.008 };
    expect(r.strips.map((s) => s.dir).sort()).toEqual(['x', 'x', 'y', 'y']);
    for (const s of r.strips) {
      expect(s.asTopProvided).toBeGreaterThan(0);
      expect(s.phiMnTop, s.dir).toBeCloseTo(capOf(s.asTopProvided, s.width, zOf[s.dir]), 9);
    }
  });

  it.skip('known wrong result: #2670 puts the y direction outside when the mat is longer along y', () => {
    const a: FootingAdopted = { B: 8, L: 9, h: 0.6, ex: 3, ey: 3, x: { dia: 12, spacing: 0.15 }, y: { dia: 12, spacing: 0.15 }, tops: { x: top, y: top }, columns: {} };
    const r = analyseGroup(g, ctx, a, code), { capOf } = stripReading(ctx, a.h, code);
    const zOf = { y: 0.6 - 0.05 - 0.008, x: 0.6 - 0.05 - 0.016 - 0.008 };
    for (const s of r.strips) expect(s.phiMnTop, s.dir).toBeCloseTo(capOf(s.asTopProvided, s.width, zOf[s.dir]), 9);
  });
});
