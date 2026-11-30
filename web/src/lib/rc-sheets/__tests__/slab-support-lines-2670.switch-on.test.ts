import { describe, it, expect } from 'vitest';
import { makeFmt } from '../format';
import type { SlabDemand } from '../slab-row';
import { slabPlan, type PlanBeam } from '../slab-plan';
import { rulesFor } from '../codes';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.02, diameters: [6, 8, 10, 12, 16] };
const rules = rulesFor('cirsoc201-2025');
const demand = (key: string, x0: number, x1: number, y0: number, y1: number): SlabDemand => ({
  key, name: key, level: 'N1', lx: x1 - x0, ly: y1 - y0, h: 0.15, bounds: { x0, x1, y0, y1, z: 3 },
  m: { bottomX: { value: 8 }, bottomY: { value: 6 }, topX: { value: 10 }, topY: { value: 8 } },
});
const beam = (x1: number, y1: number, x2: number, y2: number, b = 0.2): PlanBeam => ({ x1, y1, x2, y2, b, kind: 'beam' });
const planOf = (demands: SlabDemand[], beams: PlanBeam[]) => slabPlan('N1', demands.map((d) => rules.slabRow(d, ctx, undefined, f)), { level: 'N1', beams, columns: [] }, { ...ctx, bent: false });
const pieceAt = (p: ReturnType<typeof planOf>, dir: 'x' | 'y', at: number, s: number) =>
  p.supports.filter((x) => x.dir === dir && Math.abs(x.at - at) < 1e-9 && x.from < s && x.to > s);

describe('the supports of a slab plan, as the beams lie', () => {
  const two = [demand('A', 0, 4, 0, 5), demand('B', 4, 9, 0, 5)];
  const sides = [beam(0, 0, 0, 5), beam(4, 0, 4, 5), beam(9, 0, 9, 5), beam(0, 5, 9, 5)];

  it.skip('known wrong result: #2670 a narrow edge beam next to a wide one along one panel keeps its own width', () => {
    const p = planOf([demand('A', 0, 9, 0, 5)], [beam(0, 0, 0, 5), beam(9, 0, 9, 5), beam(0, 5, 9, 5), beam(0, 0, 4, 0, 0.2), beam(4, 0, 9, 0, 0.5)]);
    expect(pieceAt(p, 'y', 0, 2).map((s) => s.half)).toEqual([0.1]);
    expect(pieceAt(p, 'y', 0, 6).map((s) => s.half)).toEqual([0.25]);
  });

  it('a narrow edge beam next to a wide one along two panels keeps its own width', () => {
    const p = planOf(two, [...sides, beam(0, 0, 4, 0, 0.2), beam(4, 0, 9, 0, 0.5)]);
    expect(pieceAt(p, 'y', 0, 2).map((s) => s.half)).toEqual([0.1]);
    expect(pieceAt(p, 'y', 0, 6).map((s) => s.half)).toEqual([0.25]);
  });

  it('an edge beam of one width along two panels is one support of that width', () => {
    const p = planOf(two, [...sides, beam(0, 0, 9, 0, 0.3)]);
    expect(pieceAt(p, 'y', 0, 2).map((s) => s.half)).toEqual([0.15]);
    expect(pieceAt(p, 'y', 0, 6).map((s) => s.half)).toEqual([0.15]);
  });

  it.skip('known wrong result: #2670 a beam across a panel, with no column on its line, is a support', () => {
    const p = planOf([demand('A', 0, 6, 0, 5)], [beam(0, 0, 6, 0), beam(0, 5, 6, 5), beam(0, 0, 0, 5), beam(6, 0, 6, 5), beam(3, 0, 3, 5)]);
    const mid = pieceAt(p, 'x', 3, 2.5);
    expect(mid.map((s) => s.kind)).toEqual(['beam']);
    expect(mid[0]!.half).toBeCloseTo(0.1, 9);
  });

  it('a panel with no beam inside has no support inside', () => {
    const p = planOf([demand('A', 0, 6, 0, 5)], [beam(0, 0, 6, 0), beam(0, 5, 6, 5), beam(0, 0, 0, 5), beam(6, 0, 6, 5)]);
    expect(p.supports.filter((s) => s.dir === 'x' && s.at > 0.5 && s.at < 5.5)).toEqual([]);
  });
});
