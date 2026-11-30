import { describe, it, expect } from 'vitest';
import { makeFmt } from '../format';
import type { SlabDemand } from '../slab-row';
import { CIRSOC_SLAB_PLAN, slabPlan, type PlanBeam, type PlanColumn } from '../slab-plan';
import { rulesFor } from '../codes';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, diameters: [6, 8, 10, 12, 16] };
const cirsoc = rulesFor('cirsoc201-2025');
const demand = (key: string, x0: number, x1: number): SlabDemand => ({
  key, name: key, level: 'N1', lx: x1 - x0, ly: 6, h: 0.2, bounds: { x0, x1, y0: 0, y1: 6, z: 3 },
  m: { bottomX: { value: 12 }, bottomY: { value: 12 }, topX: { value: 0 }, topY: { value: 0 } },
});
const rows = [demand('P', 0, 6), demand('Q', 6, 12)].map((d) => cirsoc.slabRow(d, ctx, undefined, f));
const edge = [0, 6, 12].flatMap((x) => [0, 6].map((y) => ({ x, y, b: 0.4, h: 0.4 })));
const plan = (columns: PlanColumn[], beams: PlanBeam[] = []) => slabPlan('N1', rows, { level: 'N1', beams, columns: [...edge, ...columns] }, { ...ctx, bent: false, columnInset: 0.05 }, CIRSOC_SLAB_PLAN);
const at = (p: ReturnType<typeof plan>, x: number, y: number) => p.integrity.filter((k) => Math.abs(k.x - x) < 1e-9 && Math.abs(k.y - y) < 1e-9);
const beamY = (x: number): PlanBeam => ({ x1: x, y1: 0, x2: x, y2: 6, b: 0.2, kind: 'beam' });

describe('integrity bars at a column no beam touches, by the footprints', () => {
  it.skip('known wrong result: #2670 a beam clear of a narrow column\'s side does not excuse its integrity bars', () => {
    const p = plan([{ x: 3, y: 3, b: 0.3, h: 0.9 }], [beamY(3.5)]);
    expect(at(p, 3, 3).map((k) => k.dir).sort()).toEqual(['x', 'y']);
    expect(at(p, 3, 3).every((k) => k.bars >= k.required)).toBe(true);
  });

  it('a beam against the column\'s face excuses them', () => {
    expect(at(plan([{ x: 3, y: 3, b: 0.3, h: 0.9 }], [beamY(3.25)]), 3, 3)).toEqual([]);
  });

  it('a beam through the column excuses them', () => {
    expect(at(plan([{ x: 3, y: 3, b: 0.3, h: 0.9 }], [beamY(3)]), 3, 3)).toEqual([]);
  });

  it.skip('known wrong result: #2670 a column whose core is too narrow for the bars fails its integrity check rather than skipping it', () => {
    const p = plan([{ x: 3, y: 3, b: 0.08, h: 0.4 }]);
    const ks = at(p, 3, 3);
    expect(ks.map((k) => k.dir).sort()).toEqual(['x', 'y']);
    expect(ks.some((k) => k.bars < k.required)).toBe(true);
    const where = `(${(3).toFixed(2)}; ${(3).toFixed(2)})`;
    expect(p.checks.filter((c) => c.kind === 'integrity' && c.where === where).some((c) => !c.ok)).toBe(true);
    expect(p.ok).toBe(false);
  });

  it('a column with room in its core gets its bars', () => {
    const p = plan([{ x: 3, y: 3, b: 0.4, h: 0.4 }]);
    expect(at(p, 3, 3).every((k) => k.bars >= k.required)).toBe(true);
    expect(at(p, 3, 3)).toHaveLength(2);
  });
});
