/**
 * IS 875 (Part 2):1987 Appendix A, the code's own worked example: the imposed load a central
 * column of a fifteen-level building carries below each level, its floors loaded differently.
 */
import { describe, expect, it } from 'vitest';
import { columnLoads } from '../is-loads';

const FLOORS_KN = [30, 40, 50, 50, 40, 45, 50, 50, 40, 40, 40, 55, 55, 70, 80];
const DESIGNED_KN = [30, 63, 96, 119, 126, 153, 183, 213, 237, 261, 261, 265, 292.5, 327.5, 367.5];

describe('IS 875 (Part 2) Appendix A, Fig. 1', () => {
  it('the loads each storey of the column is designed for', () => {
    const got = columnLoads(FLOORS_KN);
    got.forEach((v, i) => expect(v, `below level ${i + 1}`).toBeCloseTo(DESIGNED_KN[i]!, 9));
  });

  it('below the eleventh level the reduced 237.5 kN is less than the 261 kN above, which is adopted', () => {
    const sum = FLOORS_KN.slice(0, 11).reduce((a, b) => a + b, 0);
    expect(sum * 0.5).toBe(237.5);
    expect(columnLoads(FLOORS_KN)[10]).toBe(261);
  });
});
