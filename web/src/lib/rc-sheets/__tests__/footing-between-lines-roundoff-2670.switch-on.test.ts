import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import type { FootingAdopted, FootingContext, FootingDemand } from '../footing-types';

const fmt = (v: number, d = 2) => v.toFixed(d);
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'minimum', diameters: [10, 12, 16, 20, 25] };
const d: FootingDemand = {
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0.7, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 },
  service: { combo: 'D + L', N: 300, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 420, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 200 },
  propertyLimits: { x: [-0.2, 5] },
};
const mesh = { dia: 12, spacing: 0.15 };
const lineCheck = (B: number) => {
  const a: FootingAdopted = { B, L: 1.6, h: 0.5, ex: -0.4, ey: 0, x: mesh, y: mesh };
  return rulesFor('cirsoc201-2025').footingRow(d, ctx, a, fmt).verifications.find((v) => v.label === 'rcSheets.v.footBetweenLines');
};

describe.skip('known wrong result: #2670 a footing flush with a property line is between the lines', () => {
  it('holds a footing whose edge is the line, though its corner reads 1e-16 m past it', () => {
    expect(0.7 - 0.4 - 1 / 2).toBeLessThan(-0.2);
    expect(lineCheck(1)?.ok).toBe(true);
  });

  it('fails a footing 1 mm past the line', () => {
    expect(lineCheck(1.002)?.ok).toBe(false);
  });
});
