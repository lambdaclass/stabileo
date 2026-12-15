import { describe, expect, it } from 'vitest';
import closed from '../../../../../../research/benchmarks/zienkiewicz-zhu-1987/reference-results/closed_form.json';
import validation from '../../../../../../research/benchmarks/zienkiewicz-zhu-1987/VALIDATION.json';
import { beamDisplacement, beamStress, cantilever, CHOSEN, cornerStress, editorModel, GRADES, lShape, native, PENALTY } from '../case';

const traction = (s: [number, number, number], n: [number, number]) => [s[0] * n[0] + s[2] * n[1], s[2] * n[0] + s[1] * n[1]];

describe('Zienkiewicz–Zhu 1987 case', () => {
  it('uses the corner exponent and stress norm of the reference script', () => {
    expect(validation.observations.lambda).toBeCloseTo(closed.cornerExponent, 14);
    const finest = validation.observations.beam.rows.at(-1)!;
    expect(Math.abs(finest.stressNorm / closed.beamStressNorm - 1)).toBeLessThan(1e-6);
  });

  it('ports a corner field that is traction-free on both faces of the re-entrant corner', () => {
    for (const r of [0.01, 0.3, 1]) {
      const below = traction(cornerStress(-r, 1e-12), [0, -1]);
      const beside = traction(cornerStress(1e-12, -r), [-1, 0]);
      for (const v of [...below, ...beside]) expect(Math.abs(v) / Math.hypot(...cornerStress(r, r))).toBeLessThan(1e-9);
    }
  });

  it('ports a cantilever whose exact displacements give its exact stresses', () => {
    const h = 1e-6;
    const [x, y] = [3.7, 0.4];
    const ex = (beamDisplacement(x + h, y)[0] - beamDisplacement(x - h, y)[0]) / (2 * h);
    expect(ex * 200e6).toBeCloseTo(beamStress(x, y)[0], 6);
    const m = cantilever(2);
    expect(m.cells.length / 4).toBe(20);
    expect(m.loads.reduce((s, l) => s + l.fy, 0)).toBeCloseTo(1, 12);
  });

  it('builds the L-shape without its quadrant, with loads in equilibrium and the native element counts', () => {
    const m = lShape(4, 2);
    expect(m.cells.length / 4).toBe(native('corner', 4, 2).elements);
    for (let k = 0; k < m.xy.length; k += 2) expect(m.xy[k] < 0 && m.xy[k + 1] < 0).toBe(false);
    const fx = m.loads.reduce((s, l) => s + l.fx, 0);
    const fy = m.loads.reduce((s, l) => s + l.fy, 0);
    const scale = Math.max(...m.loads.map((l) => Math.hypot(l.fx, l.fy)));
    expect(Math.abs(fx) / scale).toBeLessThan(1e-2);
    expect(Math.abs(fy) / scale).toBeLessThan(1e-2);
  });

  it('records the grading the estimate picks as the one with the smallest true error', () => {
    const trues = GRADES.map((g) => native('corner', 16, g).true);
    expect(native('corner', 16, CHOSEN).true).toBe(Math.min(...trues));
    expect(validation.checks.every((c) => c.passed)).toBe(true);
  });

  it('exports springs scaled to the plate, stiff in plane only where the native test restrains', () => {
    const m = editorModel(4, 2, 'L', 'Tractions');
    const springs = m.s.map((s) => s[3] as Record<string, number>);
    expect(m.s.every((s) => s[2] === 'spring3d')).toBe(true);
    expect(springs.every((o) => o.kz === PENALTY * 200e6 && o.Rx > 0 && o.Ry > 0 && o.Rz === undefined)).toBe(true);
    expect(springs.filter((o) => o.kx).length).toBe(1);
    expect(springs.filter((o) => o.ky).length).toBe(2);
    expect(m.qu).toHaveLength(48);
  });
});
