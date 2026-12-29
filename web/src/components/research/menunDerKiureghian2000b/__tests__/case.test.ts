import { describe, expect, it } from 'vitest';
import reference from '../../../../../../research/benchmarks/menun-der-kiureghian-2000b/reference-results/records.json';
import { corners, native, peak, rayleigh, records, supportPoint, sphere, type Vec3 } from '../case';

describe('Menun and Der Kiureghian 2000b case', () => {
  it('generates the records reference.py writes', () => {
    const recs = records();
    expect(recs).toHaveLength(reference.records.length);
    recs.forEach((pair, r) => pair.forEach((series, d) => {
      const ref = reference.records[r][d];
      expect(Math.abs(peak(series) - ref.pga) / ref.pga).toBeLessThan(1e-9);
      expect(Math.abs(series[500] - ref.at5s) / ref.pga).toBeLessThan(1e-9);
    }));
  });

  it('gives each mode the Rayleigh damping the native run used', () => {
    const omega = native.periods.map((p) => (2 * Math.PI) / p);
    rayleigh(omega).forEach((xi, i) => expect(xi).toBeCloseTo(native.damping[i], 12));
    expect(rayleigh(omega).slice(0, 2)).toEqual([expect.closeTo(0.05, 12), expect.closeTo(0.05, 12)]);
  });

  it('puts every support point of the native envelope on its boundary, inside the box of the peaks', () => {
    const x = native.covariance;
    const peaks = [0, 1, 2].map((a) => Math.sqrt(x[a][a]));
    for (const u of sphere(8)) {
      const p = supportPoint(x, u);
      const h = Math.sqrt(u.reduce((s, ui, a) => s + ui * x[a].reduce((t, xab, b) => t + xab * u[b], 0), 0));
      expect(p.reduce((s, v, a) => s + v * u[a], 0)).toBeCloseTo(h, 9);
      p.forEach((v, a) => expect(Math.abs(v)).toBeLessThanOrEqual(peaks[a] * (1 + 1e-12)));
    }
    expect(corners(peaks as Vec3)).toHaveLength(8);
  });
});
