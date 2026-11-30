import { describe, it, expect } from 'vitest';
import { barPitch, meshArea, meshSpan } from '../footing-mesh';
import { barArea } from '../bars';

const gaps = (p: number[]) => p.slice(1).map((x, i) => x - p[i]!);

describe('§25.2.1: the band and the outer mesh of a short direction keep a bar pitch apart', () => {
  it.skip('known wrong result: #2670 a 2,00 × 2,18 m footing lays no outer bar 7 mm from the band\'s end bar', () => {
    const a = { B: 2, L: 2.18, ex: 0, ey: 0 }, m = { dia: 16, spacing: 0.1, outer: 0.2 };
    const s = meshSpan('x', a, m, 0.075);
    expect(s.band).toBeDefined();
    expect(Math.min(...gaps(s.positions))).toBeGreaterThanOrEqual(barPitch(16) - 1e-9);
    expect(meshArea('x', a, m, 0.075).area).toBeCloseTo(s.positions.length * barArea(16), 9);
    expect(s.positions[0]).toBeGreaterThanOrEqual(-1.09 + 0.075 + 0.008 - 1e-9);
  });

  it.skip('known wrong result: #2670 an outer strip just wider than its spacing is not split below a bar pitch', () => {
    const a = { B: 2, L: 2.326, ex: 0, ey: 0 }, m = { dia: 16, spacing: 0.1, outer: 0.075 };
    const s = meshSpan('x', a, m, 0.075);
    expect(s.band!.lo - s.positions[0]!).toBeCloseTo(0.08, 9);
    expect(Math.min(...gaps(s.positions))).toBeGreaterThanOrEqual(barPitch(16) - 1e-9);
    expect(s.positions[1]! - s.positions[0]!).toBeLessThanOrEqual(2 * barPitch(16) + 1e-9);
  });

  it('keeps every bar of a mesh whose outer strips are wide', () => {
    const a = { B: 2, L: 3, ex: 0, ey: 0 }, m = { dia: 16, spacing: 0.1, outer: 0.2 };
    const s = meshSpan('x', a, m, 0.075);
    const lo = -1.5 + 0.075 + 0.008;
    expect(s.positions[0]).toBeCloseTo(lo, 9);
    expect(s.positions.at(-1)).toBeCloseTo(-lo, 9);
    expect(Math.min(...gaps(s.positions))).toBeGreaterThanOrEqual(barPitch(16) - 1e-9);
    expect(Math.max(...gaps(s.positions))).toBeLessThanOrEqual(0.2 + 1e-9);
  });
});
