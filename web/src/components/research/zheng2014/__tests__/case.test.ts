import { describe, expect, it } from 'vitest';
import closed from '../../../../../../research/benchmarks/zheng-2014/reference-results/closed_form.json';
import validation from '../../../../../../research/benchmarks/zheng-2014/VALIDATION.json';
import { editorModel, kelvin, octet, relativeDensity, wire } from '../case';

const degree = (l: ReturnType<typeof octet>) => {
  const d = new Array(l.nodes.length).fill(0);
  for (const [p, q] of l.struts) { d[p]++; d[q]++; }
  return Math.max(...d);
};

describe('Zheng 2014 case', () => {
  it('builds the same blocks as the native test, with the connectivities of the reference script', () => {
    for (const row of validation.observations.blocks) {
      const l = row.lattice === 'octet' ? octet(row.cells) : kelvin(row.cells);
      expect(l.nodes).toHaveLength(row.nodes);
      expect(l.struts).toHaveLength(row.struts);
      expect(degree(l)).toBe(row.connectivity);
    }
    expect(degree(octet(2))).toBe(closed.octet.connectivity);
    expect(degree(kelvin(2))).toBe(closed.kelvin.connectivity);
  });

  it('computes the relative density of the native sweep, approaching the infinite lattice as the block grows', () => {
    const s = validation.observations.sweep.find((x) => x.lattice === 'octet')!;
    expect(relativeDensity(octet(s.cells), s.radii[0])).toBeCloseTo(s.relativeDensity[0], 12);
    const infinite = closed.octet.relativeDensityOverRadiusSquared * 0.005 ** 2;
    expect(relativeDensity(octet(4), 0.005) / infinite).toBeLessThan(relativeDensity(octet(2), 0.005) / infinite);
  });

  it('holds the bottom face against rigid motion with three translations and moves the top face', () => {
    const w = wire(octet(2), 0.01, false) as { supports: Record<string, { rx: boolean; ry: boolean; dz?: number }> };
    const s = Object.values(w.supports);
    expect(s.filter((x) => x.rx)).toHaveLength(1);
    expect(s.filter((x) => x.ry)).toHaveLength(2);
    expect(s.filter((x) => x.dz !== undefined).every((x) => x.dz! < 0)).toBe(true);
  });

  it('exports a frame block in Basic 3D whose loads add up to one', () => {
    const m = editorModel(kelvin(2), 0.01, 'K', 'Load');
    expect(m.m).toBe('3d');
    expect(m.e.every((e) => e[1] === 0)).toBe(true);
    expect(m.l.reduce((s, l) => s + l.data.fz, 0)).toBeCloseTo(-1, 12);
    expect(m.s.filter((s) => s[2] === 'pinned3d')).toHaveLength(1);
  });
});
