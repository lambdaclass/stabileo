import { describe, expect, it } from 'vitest';
import { EC2_SET, matOf } from '../../ec2/basis';
import type { ColumnAdopted } from '../../types';
import { ec2Capacity } from '../ec2';
import { discArea, ringBars } from '../geometry';

/** Integrated apart in 8000 strips of the disc, the bars' concrete not taken out (`structuralcodes` 0.8.0 agrees to 0.02 % where fck ≤ 50). */
const CASES = [
  { D: 0.5, n: 8, dia: 20, r: 0.19, fck: 30, at: [[0, 190.166], [500, 248.71], [1500, 304.076], [2500, 277.018], [3500, 203.626]], max: 4882 },
  { D: 0.8, n: 14, dia: 25, r: 0.3425, fck: 70, at: [[0, 941.105], [4000, 1741.934], [9000, 2011.82], [16000, 1557.59]], max: 26124.4 },
] as const;

describe('round sections by the parabola and rectangle of EN 1992-1-1', () => {
  for (const c of CASES) {
    const tie = 10, cover = c.D / 2 - c.r - tie / 1000 - c.dia / 2000;
    const a = { ring: c.n, corner: c.dia, nx: 0, dx: 0, ny: 0, dy: 0, tieDia: tie, tieSpacing: 0.15 } satisfies ColumnAdopted;
    const cap = ec2Capacity({ ...matOf(c.fck, 500, EC2_SET.p), fcd: c.fck / 1.5 }, c.D, ringBars(c.D, a, cover));

    it(`⌀${c.D * 100} with ${c.n}Ø${c.dia} in C${c.fck}: the interaction diagram point by point`, () => {
      for (const [n, m] of c.at) expect(cap.momentAt(n) / m, `N = ${n}`).toBeCloseTo(1, 3);
      expect(cap.max / c.max).toBeCloseTo(1, 4);
      expect(cap.momentAt(cap.max * 0.999)).toBeLessThan(cap.momentAt(cap.max / 2));
    });

    it(`⌀${c.D * 100}: pure tension is the steel alone and pure compression the disc and its steel`, () => {
      const as = c.n * (Math.PI * (c.dia / 1000) ** 2) / 4;
      expect(-cap.min).toBeCloseTo((as * 500e3) / 1.15, 0);
      expect(cap.max).toBeLessThanOrEqual((discArea(c.D) * c.fck * 1e3) / 1.5 + (as * 500e3) / 1.15 + 1);
    });
  }
});
