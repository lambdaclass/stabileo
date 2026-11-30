import { describe, it, expect } from 'vitest';
import { criteriaOf } from '../criteria';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { SlabDemand, SlabRow } from '../slab-row';

const fmt = makeFmt('.');
const cirsoc = rulesFor('cirsoc201-2025');
const oneWay: SlabDemand = { key: 'slab:1', name: 'L1', lx: 2, ly: 6, h: 0.14, m: { bottomX: { value: 4 }, bottomY: { value: 1 }, topX: { value: 0 }, topY: { value: 0 } } };
const c = { mat: { fc: 25, fy: 420 }, cover: 0.02, diameters: [8, 10, 12] };
const step = (r: SlabRow, face: string, label: string) => r.steps.find((g) => g.title === `rcSheets.face.${face}`)!.steps.find((s) => s.label === label);

describe("a slab face's printed formulas are the ones evaluated", () => {
  it.skip('known wrong result: #2670 prints the distribution share the criterion states', () => {
    for (const share of [20, 40]) {
      const r = cirsoc.slabRow(oneWay, { ...c, criteria: criteriaOf({ slabDistributionShare: share }) }, undefined, fmt);
      expect(r.faces.bottomY.asDistribution).toBeGreaterThan(0);
      expect(step(r, 'bottomY', 'rcSheets.s.slabDistribution')!.formula).toBe(`As,rep ≥ ${(share / 100).toFixed(2)}·As,ppal`);
    }
  });

  it.skip('known wrong result: #2670 prints the depth of an inner (Y) face past the outer bar, and of an outer (X) face to its own bar', () => {
    const r = cirsoc.slabRow(oneWay, c, undefined, fmt);
    expect(step(r, 'bottomX', 'rcSheets.s.d')!.formula).toBe('d = h − r − Øx/2');
    expect(step(r, 'bottomY', 'rcSheets.s.d')!.formula).toBe('d = h − r − Øx − Øy/2');
    const ox = r.adopted.bottomX.dia / 1000, oy = r.adopted.bottomY.dia / 1000;
    expect(r.faces.bottomX.d).toBeCloseTo(0.14 - 0.02 - ox / 2, 9);
    expect(r.faces.bottomY.d).toBeCloseTo(0.14 - 0.02 - ox - oy / 2, 9);
  });
});
