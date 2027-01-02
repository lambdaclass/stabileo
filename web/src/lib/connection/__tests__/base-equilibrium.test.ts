/**
 * A plate of 400 × 300 mm with an anchor 50 mm in from each corner, under 10 MPa at most.
 *
 *   One axis, 100 kN and 40 kN·m about the other: M + P·f = q·Y·(f + N/2 − Y/2), q = 3 kN/mm, f = 150:
 *   55000 = 3·Y·(350 − Y/2), Y = 350 − √(350² − 2·55000/3) = 57,03 mm, T = 3·57,03 − 100 = 71,08 kN.
 *   Two axes within the kern of the block: 400 kN at 50 and 25 mm, on (400 − 100)·(300 − 50) at 5,333 MPa.
 *   Lifted 100 kN with 5 and 3 kN·m: 25 ∓ 5000·150/(4·150²) ∓ 3000·100/(4·100²): 25 ∓ 8,33 ∓ 7,5 kN.
 */
import { describe, expect, it } from 'vitest';
import { plateForces, type Point } from '../base-equilibrium';

const corners: Point[] = [[-150, -100], [-150, 100], [150, -100], [150, 100]];
const six: Point[] = [[-150, -100], [-150, 0], [-150, 100], [150, -100], [150, 0], [150, 100]];
const centroid = (p: readonly Point[]) => {
  let A = 0, x = 0, y = 0;
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]!, k = a[0] * b[1] - b[0] * a[1]; A += k; x += (a[0] + b[0]) * k; y += (a[1] + b[1]) * k; });
  return [x / (3 * A), y / (3 * A), Math.abs(A) / 2] as const;
};

describe('the forces under a plate', () => {
  it('about one axis are the block at its edge and the line of anchors opposite', () => {
    for (const [mx, my] of [[40000, 0], [-40000, 0]] as const) {
      const r = plateForces(400, 300, corners, 10, 100, mx, my)!;
      expect(r.area / 300).toBeCloseTo(57.03, 2);
      const far = mx > 0 ? [0, 1] : [2, 3];
      r.pulls.forEach((t, i) => expect(t).toBeCloseTo(far.includes(i) ? 71.08 / 2 : 0, 2));
    }
  });
  it('about both, within the block centred on the load, pull no anchor', () => {
    const r = plateForces(400, 300, corners, 10, 400, 20000, -10000)!;
    expect([r.pressure, r.area]).toEqual([expect.closeTo(400000 / 75000, 9), 75000]);
    expect(centroid(r.region).slice(0, 2)).toEqual([expect.closeTo(50, 9), expect.closeTo(-25, 9)]);
    expect(r.pulls).toEqual([0, 0, 0, 0]);
  });
  it('lifted without touching, are shared as in a group of bolts', () => {
    const r = plateForces(400, 300, corners, 10, -100, 5000, 3000)!;
    expect(r.area).toBe(0);
    expect(r.pulls).toEqual([25 + 8.333 + 7.5, 25 + 8.333 - 7.5, 25 - 8.333 + 7.5, 25 - 8.333 - 7.5].map((t) => expect.closeTo(t, 2)));
  });
  it('hold what they are given, whatever it is, or say that nothing does', () => {
    let held = 0, open = 0;
    for (const anchors of [corners, six]) for (const P of [-150, -20, 0, 30, 200, 600, 1000, 1300]) for (const mx of [0, 3, 15, 40, 90]) for (const my of [0, 0.01, 2, 10, 30, 60]) for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1]] as const) {
      const r = plateForces(400, 300, anchors, 10, P, sx * mx * 1000, sy * my * 1000);
      if (!r) { open++; continue; }
      held++;
      expect(Math.min(...r.pulls)).toBeGreaterThanOrEqual(0);
      expect(r.pressure).toBeLessThanOrEqual(10 + 1e-9);
      const C = (r.pressure * r.area) / 1000, T = r.pulls.reduce((a, t) => a + t, 0), [gx, gy] = r.area ? centroid(r.region) : [0, 0];
      const x = C * gx - r.pulls.reduce((a, t, i) => a + t * anchors[i]![0], 0), y = C * gy - r.pulls.reduce((a, t, i) => a + t * anchors[i]![1], 0);
      expect(Math.abs(C - T - P)).toBeLessThan(1e-3);
      if (T > 0) expect(Math.hypot(x - sx * mx * 1000, y - sy * my * 1000)).toBeLessThan(1);
      else if (r.area) { expect(sx * x).toBeGreaterThanOrEqual(mx * 1000 - 1); }
    }
    expect([held > 800, open > 50]).toEqual([true, true]);
  });
  it('change little when what it carries does', () => {
    for (const P of [-60, 0.001, 80, 300]) for (let my = 0; my < 20; my += 0.25) {
      const a = plateForces(400, 300, corners, 10, P, 25000, my * 1000), b = plateForces(400, 300, corners, 10, P, 25000, (my + 0.05) * 1000);
      if (!a || !b) continue;
      a.pulls.forEach((t, i) => expect(Math.abs(t - b.pulls[i]!)).toBeLessThan(1));
    }
  });
});
