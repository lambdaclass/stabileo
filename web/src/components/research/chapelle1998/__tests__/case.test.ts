import { describe, expect, it } from 'vitest';
import asymptotics from '../../../../../../research/benchmarks/chapelle-1998/reference-results/asymptotics.json';
import { editorModel, native, octant, PENALTY, ring, THICKNESSES } from '../case';

describe('Chapelle 1998 case', () => {
  it('builds the native test’s octant: symmetry on three planes, the end clamped only when asked', () => {
    const free = octant('curved', 4, 0.001, false);
    const clamped = octant('curved', 4, 0.001, true);
    const fixedAtEnd = (o: typeof free) => o.lattice[4].filter((id) => {
      const s = (o.wire.supports as Record<string, Record<string, boolean>>)[id];
      return s && s.rx && s.ry && s.rz && s.rrx && s.rry && s.rrz;
    }).length;
    expect(fixedAtEnd(free)).toBe(0);
    expect(fixedAtEnd(clamped)).toBe(5);
    expect(Object.keys(free.wire.curvedShells)).toHaveLength(16);
    expect(free.probe).toBe(free.lattice[4][0]);
    expect(clamped.probe).toBe(clamped.lattice[0][0]);
  });

  it('agrees with the reference script’s inextensional ring and carries the native runs', () => {
    for (const t of THICKNESSES) expect(ring(t)).toBeCloseTo(asymptotics.inextensionalRingEstimates[String(t) as '0.01'].planeStrain, 6);
    expect(native(false, 'curved', 32)).toHaveLength(3);
    expect(native(true, 'mitc4', 16)).toHaveLength(3);
  });

  it('exports springs scaled to the shell and nodal forces whose resultant is that of cos 2θ on the octant, (0, −1/3, 1/3)', () => {
    const t = 0.001;
    const m = editorModel(8, t, false, 'Cylinder', 'Pressure');
    const springs = m.s.map((s) => s[3] as Record<string, number>);
    expect(Math.max(...springs.flatMap((o) => [o.kx ?? 0, o.ky ?? 0, o.kz ?? 0]))).toBeCloseTo(PENALTY * 200000 * 1000 * t, 6);
    expect(m.s.every((s) => s[2] === 'spring3d')).toBe(true);
    const fy = m.l.reduce((sum, l) => sum + l.data.fy, 0);
    const fz = m.l.reduce((sum, l) => sum + l.data.fz, 0);
    expect(Math.abs(fy + 1 / 3)).toBeLessThan(5e-3);
    expect(Math.abs(fz - 1 / 3)).toBeLessThan(5e-3);
  });
});
