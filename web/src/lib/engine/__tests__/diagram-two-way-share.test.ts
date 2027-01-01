import { describe, expect, it } from 'vitest';
import { computeDiagram3D } from '../diagrams-3d';
import type { ElementForces3D } from '../types-3d';

/** A simply supported beam under the 45° share of a two-way slab: up over `s`, level, down over `s`. */
function trapezoidBeam(L: number, s: number, q: number): ElementForces3D {
  const loads = [{ qI: 0, qJ: -q, a: 0, b: s }, ...(L - 2 * s > 1e-9 ? [{ qI: -q, qJ: -q, a: s, b: L - s }] : []), { qI: -q, qJ: 0, a: L - s, b: L }];
  const half = q * (L - s) / 2;
  return {
    elementId: 1, length: L, nStart: 0, nEnd: 0, vyStart: 0, vyEnd: 0, vzStart: half, vzEnd: -half, mxStart: 0, mxEnd: 0, myStart: 0, myEnd: 0, mzStart: 0, mzEnd: 0,
    releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false,
    qYI: 0, qYJ: 0, distributedLoadsY: [], pointLoadsY: [], qZI: 0, qZJ: 0, distributedLoadsZ: loads, pointLoadsZ: [],
  } as unknown as ElementForces3D;
}

describe('the bending diagram of a beam carrying its share of a two-way slab', () => {
  it('has its mid-span moment, q(3L² − 4s²)/24, whatever the spans', () => {
    const refused: string[] = [];
    for (let i = 0; i < 40; i++) {
      for (let j = 1; j <= 25; j++) {
        const L = 3 + i * 0.173, s = (L / 2) * (j / 25), q = 1 + 0.37 * j;
        try {
          const d = computeDiagram3D(trapezoidBeam(L, s, q), 'momentY');
          expect(d.maxValue).toBeCloseTo(q * (3 * L * L - 4 * s * s) / 24, 9);
        } catch (e) { refused.push(`L ${L} s ${s}: ${(e as Error).message}`); }
      }
    }
    expect(refused).toEqual([]);
  });
});
