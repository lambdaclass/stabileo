import { describe, expect, it } from 'vitest';
import reference from '../../../../../../research/benchmarks/schek-1974/reference-results/forms.json';
import { cornerZ, editorModel, net, problemNet, wire } from '../case';

describe('Schek 1974 case', () => {
  it('builds the native nets: fixed boundary or corners, no cable between two fixed nodes', () => {
    const h = problemNet('hypar', 8, 1);
    expect(h.fixed.filter(Boolean)).toHaveLength(32);
    expect(h.edges.every(([a, b]) => !h.fixed[a] || !h.fixed[b])).toBe(true);
    const e = problemNet('edges', 8, 5);
    expect(e.fixed.filter(Boolean)).toHaveLength(4);
    expect(e.edges).toHaveLength(144);
    expect(e.edges.filter(([, , q]) => q === 5)).toHaveLength(32);
  });

  it('starts every node at the origin and moves the fixed ones to their positions, cables as isotropic zero-length connectors', () => {
    const e = net(8, 1, 5, 0, true, cornerZ);
    const w = wire(e) as { nodes: Record<string, { x: number; y: number; z: number }>; supports: Record<string, { dx?: number; dz?: number }>; connectors: Record<string, { kAxial: number; kShear: number; kShearZ: number }> };
    expect(Object.values(w.nodes).every((n) => n.x === 0 && n.y === 0 && n.z === 0)).toBe(true);
    expect(Object.values(w.connectors).every((c) => c.kAxial === c.kShear && c.kShear === c.kShearZ)).toBe(true);
    expect(w.supports[9].dx).toBe(1);
    expect(w.supports[81].dz).toBeCloseTo(cornerZ(1, 1), 15);
  });

  it('reproduces the reference script’s free-edge forms with its own equations (Laplacian solved by Gauss–Seidel)', () => {
    const e = net(8, 1, 5, 0, true, cornerZ);
    const x = e.fixed.map((f) => (f ? [...f] : [0, 0, 0]));
    const nb = x.map(() => [] as [number, number][]);
    for (const [a, b, q] of e.edges) { nb[a].push([b, q]); nb[b].push([a, q]); }
    for (let it = 0; it < 20000; it++) for (let k = 0; k < x.length; k++) {
      if (e.fixed[k]) continue;
      const sq = nb[k].reduce((s, [, q]) => s + q, 0);
      for (let d = 0; d < 3; d++) x[k][d] = nb[k].reduce((s, [j, q]) => s + q * x[j][d], 0) / sq;
    }
    const r = reference.freeEdges.find((f) => f.edgeDensity === 5)!.nodes;
    const diff = Math.max(...x.flatMap((p, k) => p.map((v, d) => Math.abs(v - r[k][d]))));
    expect(diff).toBeLessThan(1e-10);
  });

  it('exports the form as a solvable gridshell: frames, the fixed nodes pinned, every free node loaded', () => {
    const e = problemNet('membrane', 8, 1);
    const form = e.fixed.map((f, k) => f ?? [(k % 9) / 8, Math.floor(k / 9) / 8, -0.05]) as [number, number, number][];
    const m = editorModel(e, form, 'S', 'Load');
    expect(m.m).toBe('3d');
    expect(m.e.every((el) => el[1] === 0)).toBe(true);
    expect(m.s).toHaveLength(32);
    expect(m.l).toHaveLength(49);
  });
});
