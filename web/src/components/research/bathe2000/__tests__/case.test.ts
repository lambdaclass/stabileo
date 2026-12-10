import { describe, expect, it } from 'vitest';
import validation from '../../../../../../research/benchmarks/bathe-2000/VALIDATION.json';
import { editorModel, nodesOf, octant, PENALTY, reference, surfacePoint, THICKNESSES } from '../case';

describe('Bathe 2000 case', () => {
  it('puts every node on the hyperboloid and clamps only the edge y = 1', () => {
    const o = octant('curved', 4, 0.001);
    for (const [x, y, z] of o.xyz) expect(x * x + z * z - 1 - y * y).toBeCloseTo(0, 12);
    const supports = o.wire.supports as Record<string, Record<string, boolean>>;
    const clamped = Object.values(supports).filter((s) => s.rx && s.ry && s.rz && s.rrx && s.rry && s.rrz).map((s) => s.nodeId as unknown as number);
    expect(clamped.sort((a, b) => a - b)).toEqual([...o.lattice[4]].sort((a, b) => a - b));
    expect(o.probe).toBe(o.lattice[0][0]);
    const [, n] = surfacePoint(0.5, 0.3);
    expect(Math.hypot(...n)).toBeCloseTo(1, 12);
  });

  it('gives the nine-node element the same nodes as the four-node mesh with twice the divisions', () => {
    const nine = octant('mitc9', 4, 0.001);
    expect(Object.keys(nine.wire.quad9s)).toHaveLength(16);
    expect(nine.xyz).toHaveLength(nodesOf('mitc9', 4));
    expect(nodesOf('mitc9', 4)).toBe(nodesOf('mitc4', 8));
  });

  it('reads the native reference for each thickness', () => {
    expect(validation.checks.every((c) => c.passed)).toBe(true);
    for (const t of THICKNESSES) expect(reference(t)).toBeGreaterThan(7.9e-9);
    expect(reference(1e-4)).toBeLessThan(reference(1e-2));
  });

  it('exports springs scaled to the shell and nodal forces whose resultant is that of cos 2θ on the octant', () => {
    const t = 0.001;
    const m = editorModel(16, t, 'Hyperboloid', 'Pressure');
    expect(m.qu).toHaveLength(256);
    expect(m.s.every((s) => s[2] === 'spring3d')).toBe(true);
    const springs = m.s.map((s) => s[3] as Record<string, number>);
    expect(Math.max(...springs.flatMap((o) => [o.kx ?? 0, o.ky ?? 0, o.kz ?? 0]))).toBeCloseTo(PENALTY * 200000 * 1000 * t, 6);
    let fx = 0;
    const steps = 400;
    for (let a = 0; a < steps; a++) for (let b = 0; b < steps; b++) {
      const y = (a + 0.5) / steps, th = ((b + 0.5) / steps) * (Math.PI / 2);
      const r = Math.sqrt(1 + y * y);
      const dS = Math.sqrt(1 + y * y / (1 + y * y)) * r * (1 / steps) * (Math.PI / 2 / steps);
      const [, nrm] = surfacePoint(y, th);
      fx -= Math.cos(2 * th) * nrm[0] * dS;
    }
    const sum = m.l.reduce((s, l) => s + l.data.fx, 0);
    expect(Math.abs(sum - fx) / Math.abs(fx)).toBeLessThan(2e-2);
  });
});
