import { describe, it, expect } from 'vitest';
import { makeFmt } from '../format';
import type { SlabDemand } from '../slab-row';
import { slabPlan, type PlanBeam } from '../slab-plan';
import { rulesFor } from '../codes';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.02, diameters: [6, 8, 10, 12, 16] };
const rules = rulesFor('cirsoc201-2025');
const demand: SlabDemand = {
  key: 'A', name: 'A', level: 'N1', lx: 5, ly: 5, h: 0.15, bounds: { x0: 0, x1: 5, y0: 0, y1: 5, z: 3 },
  m: { bottomX: { value: 8 }, bottomY: { value: 8 }, topX: { value: 6 }, topY: { value: 6 } },
};
const frame = (b: number): PlanBeam[] => [
  { x1: 0, y1: 0, x2: 5, y2: 0, b, kind: 'beam' }, { x1: 0, y1: 5, x2: 5, y2: 5, b, kind: 'beam' },
  { x1: 0, y1: 0, x2: 0, y2: 5, b, kind: 'beam' }, { x1: 5, y1: 0, x2: 5, y2: 5, b, kind: 'beam' },
];
const planOf = (b: number) => slabPlan('N1', [rules.slabRow(demand, ctx, undefined, f)], { level: 'N1', beams: frame(b), columns: [] }, { ...ctx, bent: true });

describe('bent bars hooked into an edge beam', () => {
  it.skip('known wrong result: #2670 a bent bar hooked into an edge beam too narrow for its hook fails like a straight top bar', () => {
    const p = planOf(0.12);
    const bent = p.packages.filter((pk) => pk.kind === 'bent');
    expect(bent.length).toBeGreaterThan(0);
    for (const pk of bent) {
      expect(pk.anchor).toBeDefined();
      expect(pk.anchor!.available).toBeCloseTo(0.12 - ctx.cover, 9);
      expect(pk.anchor!.ok).toBe(pk.anchor!.needed <= pk.anchor!.available + 1e-9);
    }
    expect(bent.some((pk) => !pk.anchor!.ok)).toBe(true);
    expect(p.ok).toBe(false);
  });

  it('a bent bar hooked into an edge beam wide enough holds', () => {
    const p = planOf(0.8);
    const bent = p.packages.filter((pk) => pk.kind === 'bent');
    expect(bent.length).toBeGreaterThan(0);
    expect(bent.every((pk) => !pk.anchor || pk.anchor.ok)).toBe(true);
  });
});
