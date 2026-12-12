import { describe, expect, it } from 'vitest';
import validation from '../../../../../../research/benchmarks/michell-1904/VALIDATION.json';
import { editorModel, EXACT, ground, layout, optimise, threePoint } from '../case';

describe('Michell 1904 case', () => {
  it('builds the native ground structures, no bar passing through a node', () => {
    for (const run of validation.observations.runs.filter((r) => r.divisionsPerUnit <= 6)) {
      const g = ground(run.divisionsPerUnit);
      expect(g.nodes).toHaveLength(run.nodes);
      expect(g.bars).toHaveLength(run.potentialBars);
    }
  });

  it('finds the native least volumes with the ported interior point, above Michell’s value, with Michell’s criterion met', () => {
    for (const d of [2, 3, 4]) {
      const o = optimise(threePoint(d))!;
      const native = validation.observations.runs.find((r) => r.divisionsPerUnit === d)!.volume;
      expect(Math.abs(o.volume - native) / native).toBeLessThan(1e-8);
      expect(o.volume).toBeGreaterThan(EXACT);
      expect(Math.abs(o.strainMax - 1)).toBeLessThan(1e-6);
    }
  });

  it('exports the layout to Basic 2D as rigid-jointed members with both pins and the load', () => {
    const p = threePoint(3);
    const o = optimise(p)!;
    const m = editorModel(p, o.forces, 'M', 'Load');
    expect(m.m).toBe('2d');
    expect(m.e.every((e) => e[1] === 0)).toBe(true);
    expect(m.s).toHaveLength(2);
    expect(m.l[0].data.fy).toBe(-100);
    expect(m.e, 'the bars drawn on the page are the bars that open').toHaveLength(layout(p, o.forces).length);
  });
});
