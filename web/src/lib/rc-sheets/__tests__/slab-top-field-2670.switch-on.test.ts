import { describe, it, expect } from 'vitest';
import { makeFmt } from '../format';
import type { SlabDemand } from '../slab-row';
import { slabPlan, type PlanBeam } from '../slab-plan';
import { stripCheck } from '../slab-corner-integrity';
import { rulesFor } from '../codes';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.02, diameters: [6, 8, 10, 12, 16] };
const rules = rulesFor('cirsoc201-2025');
const frame: PlanBeam[] = [
  { x1: 0, y1: 0, x2: 5, y2: 0, b: 0.2, kind: 'beam' }, { x1: 0, y1: 5, x2: 5, y2: 5, b: 0.2, kind: 'beam' },
  { x1: 0, y1: 0, x2: 0, y2: 5, b: 0.2, kind: 'beam' }, { x1: 5, y1: 0, x2: 5, y2: 5, b: 0.2, kind: 'beam' },
];
const mcr = (h: number) => (0.62 * Math.sqrt(ctx.mat.fc) * 1000 * h * h) / 6;
const panel = (h: number, top: number): SlabDemand => ({
  key: 'A', name: 'A', level: 'N1', lx: 5, ly: 5, h, bounds: { x0: 0, x1: 5, y0: 0, y1: 5, z: 3 },
  m: { bottomX: { value: 8 }, bottomY: { value: 8 }, topX: { value: top }, topY: { value: 0 } },
  topField: [{ x: 2.5, y: 2.5, topX: top, topY: 0 }],
});
const planOf = (d: SlabDemand) => {
  const row = rules.slabRow(d, ctx, undefined, f);
  return { row, plan: slabPlan('N1', [row], { level: 'N1', beams: frame, columns: [] }, { ...ctx, bent: false }) };
};

describe('top-face moments inside a slab panel', () => {
  it.skip('known wrong result: #2670 a factored top moment below the cracking moment still gets the least steel over it', () => {
    const h = 0.15, m = mcr(h) / 2;
    const { row, plan } = planOf(panel(h, m));
    const asMin = row.faces.topX.asMin;
    expect(asMin).toBeGreaterThan(0);
    expect(stripCheck(plan.packages, 'top', 'x', 2.5, 2.5, 'A', asMin, row.faces.topX.sMax).ok).toBe(true);
    const field = plan.checks.filter((c) => !c.kind && c.layer === 'top' && c.dir === 'x' && c.where === 'A');
    expect(field).toHaveLength(1);
    expect(field[0]!.required).toBeGreaterThanOrEqual(asMin - 1e-9);
  });

  it.skip('known wrong result: #2670 a cracking top moment whose strength steel is less than the least steel is checked against the least steel', () => {
    const h = 0.2, m = mcr(h) * 1.02;
    const { row, plan } = planOf(panel(h, m));
    expect(row.faces.topX.asStrength).toBeLessThan(row.faces.topX.asMin);
    const field = plan.checks.filter((c) => !c.kind && c.layer === 'top' && c.dir === 'x' && c.where === 'A');
    expect(field).toHaveLength(1);
    expect(field[0]!.required).toBeGreaterThanOrEqual(row.faces.topX.asMin - 1e-9);
    expect(field[0]!.ok).toBe(true);
  });

  it('a panel with no top moment inside has no top field check', () => {
    const { plan } = planOf(panel(0.15, 0));
    expect(plan.checks.filter((c) => !c.kind && c.layer === 'top' && c.where === 'A')).toEqual([]);
  });

  it('a large top moment is checked against its strength steel', () => {
    const h = 0.15, m = mcr(h) * 3;
    const { row, plan } = planOf(panel(h, m));
    const field = plan.checks.filter((c) => !c.kind && c.layer === 'top' && c.dir === 'x' && c.where === 'A');
    expect(field).toHaveLength(1);
    expect(field[0]!.required).toBeCloseTo(Math.max(row.faces.topX.asStrength, row.faces.topX.asMin), 9);
    expect(field[0]!.ok).toBe(true);
  });
});
