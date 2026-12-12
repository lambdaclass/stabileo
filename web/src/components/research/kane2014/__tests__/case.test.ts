import { describe, expect, it } from 'vitest';
import reference from '../../../../../../research/benchmarks/kane-2014/reference-results/polarization.json';
import validation from '../../../../../../research/benchmarks/kane-2014/VALIDATION.json';
import { display, editorModel, LATTICES, polarization, sites, strip, wire, X, zeroModes } from '../case';

describe('Kane–Lubensky 2014 case', () => {
  it('places the sites and computes R_T as the reference script does', () => {
    for (const r of reference.lattices) {
      const x = r.x as [number, number, number];
      sites(x).forEach((p, k) => { expect(p[0]).toBeCloseTo(r.sites[k][0], 10); expect(p[1]).toBeCloseTo(r.sites[k][1], 10); });
      expect(polarization(x)).toEqual(r.polarization);
    }
  });

  it('builds an isostatic strip: bonds of length 1/2 on the undistorted lattice, no site without a bond', () => {
    const s = strip([0, 0, 0], 6);
    for (const b of s.bars) {
      const e = [s.nodes[b.j][0] + b.shift[0] - s.nodes[b.i][0], s.nodes[b.j][1] + b.shift[1] - s.nodes[b.i][1]];
      expect(Math.hypot(e[0], e[1])).toBeCloseTo(0.5, 12);
    }
    const reached = new Set(s.bars.flatMap((b) => [b.i, b.j]));
    expect(reached.size).toBe(s.nodes.length);
  });

  it('counts the zero modes on each edge as the native test does, for all eight octants', () => {
    for (const l of LATTICES) {
      const m = zeroModes(strip(l.x as [number, number, number], validation.observations.rows));
      const n = validation.observations.lattices.find((v) => v.name === l.name)!;
      expect(m.zeros).toBe(n.zeroModes);
      expect(m.bottom).toBeCloseTo(n.bottom, 4);
      expect(Math.abs(m.bottom - Math.round(m.bottom))).toBeLessThan(1e-3);
    }
  });

  it('writes each seam constraint with its ghost last, so every tie eliminates its own ghost', () => {
    const w = wire(strip([X, X, -X], 8));
    const last = (w.constraints as { terms: { nodeId: number; dof: number }[] }[]).map((c) => c.terms.at(-1)!);
    expect(new Set(last.map((t) => `${t.nodeId}:${t.dof}`)).size).toBe(last.length);
    expect(Math.min(...last.map((t) => t.nodeId))).toBeGreaterThan(strip([X, X, -X], 8).nodes.length);
  });

  it('draws eight copies and exports a solvable frame patch: bottom row fixed, load on the top edge', () => {
    const s = strip([X, X, X], 8);
    const v = display(s, s.nodes.map(() => 1));
    expect(v.xy.length / 2).toBe(8 * s.nodes.length);
    const m = editorModel([X, X, -X], 'K', 'Load');
    expect(m.m).toBe('2d');
    expect(m.e.every((e) => e[1] === 0)).toBe(true);
    expect(m.s.length).toBeGreaterThan(0);
    expect(m.l.length).toBeGreaterThan(0);
    const used = new Set(m.e.flatMap((e) => [e[2], e[3]]));
    expect(used.size).toBe(m.n.length);
  });
});
