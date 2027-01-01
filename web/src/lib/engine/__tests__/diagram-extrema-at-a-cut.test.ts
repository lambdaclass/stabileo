/**
 * The largest moment of a member often stands where one load ends and another begins: the two triangles a two-way
 * panel puts on its beam meet at mid-span. The peak and the cut are then the same station, whatever the last bit says,
 * and the reading must neither be refused nor lose the peak that governs.
 */
import { describe, expect, it } from 'vitest';
import { criticalDiagramStations3D } from '../diagrams-3d';
import { extractForcesAtStation } from '../station-forces';
import type { ElementForces3D } from '../types-3d';

type Load = { a: number; b: number; qI: number; qJ: number };
let seed = 20261230;
const random = (lo: number, hi: number) => lo + (hi - lo) * ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

const member = (o: Partial<ElementForces3D> & { length: number }): ElementForces3D => ({
  elementId: 1, nStart: 0, nEnd: 0, vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, mxStart: 0, mxEnd: 0, myStart: 0, myEnd: 0, mzStart: 0, mzEnd: 0,
  qYI: 0, qYJ: 0, qZI: 0, qZJ: 0, distributedLoadsY: [], distributedLoadsZ: [], pointLoadsY: [], pointLoadsZ: [],
  releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false, ...o,
});

/** Equilibrium of the piece to the left, summed load by load in 400 steps a stretch: exact for a linear load at every step. */
function byHand(L: number, V0: number, M0: number, loads: Load[]): { max: number; x: number; step: number } {
  const xs = [...new Set([0, L, ...loads.flatMap((d) => [d.a, d.b])])].sort((p, q) => p - q);
  const q = (x: number) => loads.reduce((s, d) => s + (x > d.a && x < d.b ? d.qI + (d.qJ - d.qI) * (x - d.a) / (d.b - d.a) : 0), 0);
  let V = V0, M = M0, max = Math.abs(M0), at = 0, step = 0;
  for (let k = 1; k < xs.length; k++) {
    const h = (xs[k]! - xs[k - 1]!) / 400; step = Math.max(step, h);
    for (let i = 0; i < 400; i++) {
      const x = xs[k - 1]! + i * h, mid = q(x + h / 2), near = q(x + h / 4), slope = (mid - near) / (h / 4), first = mid - slope * h / 2;
      M += V * h + first * h * h / 2 + slope * h ** 3 / 6; V += mid * h;
      if (Math.abs(M) > max) { max = Math.abs(M); at = x + h; }
    }
  }
  return { max, x: at, step };
}
const read = (ef: ElementForces3D) => criticalDiagramStations3D(ef).map((s) => extractForcesAtStation(ef, s));
const governing = (ef: ElementForces3D) => read(ef).reduce((best, s) => (Math.abs(s.my) > Math.abs(best.my) ? s : best));

describe('a moment peak where one load ends and another begins', () => {
  it('the reference: a simple beam under two triangles, qL²/12 at mid-span', () => {
    const { max, x } = byHand(6, 9 / 2 * 1, 0, [{ a: 0, b: 3, qI: 0, qJ: -3 }, { a: 3, b: 6, qI: -3, qJ: 0 }]);
    expect(max).toBeCloseTo(3 * 36 / 12, 10);
    expect(x).toBeCloseTo(3, 10);
  });

  it('two loads that meet under the peak: always read, and it is the peak', () => {
    for (let i = 0; i < 1500; i++) {
      const L = random(2, 12), a = i % 3 ? L / 2 : random(0.2, 0.8) * L, q = random(0.5, 60), M0 = random(-0.03, 0) * q * L * L;
      const loads: Load[] = [{ a: 0, b: a, qI: 0, qJ: -q }, { a, b: L, qI: -q, qJ: 0 }];
      const V0 = q * a / 2, want = byHand(L, V0, M0, loads), got = governing(member({ length: L, vzStart: V0, myStart: M0, distributedLoadsZ: loads }));
      expect(Math.abs(got.my)).toBeGreaterThanOrEqual(want.max * (1 - 1e-12));
      expect(Math.abs(got.my)).toBeLessThanOrEqual(want.max + q * want.step ** 2);
      expect(Math.abs(got.x - want.x)).toBeLessThanOrEqual(want.step + 1e-4);
    }
  });

  it('a peak to either side of the meeting point is still a station of its own', () => {
    for (const side of [-1, 1]) for (let i = 0; i < 300; i++) {
      const L = random(3, 12), a = L / 2, q = random(1, 60), loads: Load[] = [{ a: 0, b: a, qI: 0, qJ: -q }, { a, b: L, qI: -q, qJ: 0 }];
      const V0 = q * a / 2 * (1 + side * random(0.02, 0.15)), ef = member({ length: L, vzStart: V0, distributedLoadsZ: loads });
      const want = byHand(L, V0, 0, loads), got = governing(ef), atCuts = Math.max(...[0, 0.5, 1].map((t) => Math.abs(extractForcesAtStation(ef, t).my)));
      expect(Math.sign(got.x - a)).toBe(side);
      expect(Math.abs(got.my)).toBeGreaterThan(atCuts);
      expect(Math.abs(got.my)).toBeGreaterThanOrEqual(want.max * (1 - 1e-12));
    }
  });

  it('a load in the other plane at the peak of this one: both are read there, the shear on both sides', () => {
    const L = 6, q = 10, P = 4;
    const ef = member({ length: L, vzStart: q * L / 2, vyStart: P / 2, qZI: -q, qZJ: -q, distributedLoadsZ: [{ a: 0, b: L, qI: -q, qJ: -q }], pointLoadsY: [{ a: L / 2, p: -P }] });
    const mid = read(ef).filter((s) => s.t === 0.5);
    expect(mid.map((s) => s.vy)).toEqual([P / 2, -P / 2]);
    for (const s of mid) expect(s.my).toBeCloseTo(q * L * L / 8, 10);
  });
});
