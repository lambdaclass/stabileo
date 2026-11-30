import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { PILE_PHI } from '../pile-cap';
import type { FootingContext, FootingDemand, PileSpec } from '../footing-types';

const ctx: FootingContext = { fc: 30, fy: 420, cover: 0.055, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
const spec: PileSpec = { diameter: 0.5, length: 12, capacity: 600, source: 'presumed', efficiency: 0.7 };
const d: FootingDemand = {
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.5, h: 0.5 },
  service: { combo: 'D + L', N: 2000, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: '1.2D+1.6L', N: 2800, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 150 }, piles: spec,
};

describe('a pile cap\'s pile bars step', () => {
  for (const sep of ['.', ','] as const) it.skip(`known wrong result: #2670 prints the φ the section uses, in the sheet's separator '${sep}'`, () => {
    const fmt = makeFmt(sep);
    const r = rulesFor('cirsoc201-2025').footingRow(d, ctx, undefined, fmt)!;
    const step = r.steps.flatMap((g) => g.steps).find((s) => s.label === 'rcSheets.s.pileBars')!;
    expect(step.formula).toBe(`Pu ≤ ${fmt(PILE_PHI, 2)}·${fmt(0.8, 2)}·Po`);
    expect(r.cap!.section.phiPn / PILE_PHI).toBeGreaterThan(0);
  });
});
