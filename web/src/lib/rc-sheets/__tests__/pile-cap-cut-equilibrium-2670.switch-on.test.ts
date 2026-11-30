import { describe, it, expect } from 'vitest';
import { capCut, pileLoads, type CapColumn } from '../pile-cap';
import type { FootingAction, FootingDemand } from '../footing-types';

const col = (x: number): CapColumn => ({ demand: {} as FootingDemand, x, y: 0, b: 0.4, h: 0.4 });
const act = (N: number, My: number): FootingAction => ({ combo: 'U', N, Mx: 0, My, Vx: 0, Vy: 0 });
const piles: Array<[number, number]> = [[-1.8, 0], [-0.6, 0], [0.6, 0], [1.8, 0]];
const S = 4.4, W = 1.0, h = 0.8, weight = 25 * S * W * h, lever = h;

function setup(My2: number) {
  const cols = [col(-1.2), col(1.2)], acts = [act(900, 0), act(500, My2)];
  const { R, unheld } = pileLoads(cols, acts, piles, weight, [], lever);
  expect(unheld).toBeCloseTo(0, 9);
  return { cols, k: { R, acts, w: weight } };
}

describe('#2670 a pile cap\'s cut sees the column couples and the cap\'s weight on its side', () => {
  it.skip('known wrong result: #2670: a combined cap with 300 kN·m on its second column: the moment at a cut is the same from either side', () => {
    const { cols, k } = setup(300);
    for (const s of [-1.0, 0, 0.3, 1.0]) {
      const right = capCut('x', s, 1, k, piles, cols, 0.5, S, lever), left = capCut('x', s, -1, k, piles, cols, 0.5, S, lever);
      expect(right.m).toBeCloseTo(left.m, 6);
    }
  });

  it.skip('known wrong result: #2670: by hand at s = 0 with no couple: piles 2 and 3 beyond, C2 at 1,2 m, cap weight 1,1 m long at 1,1 m', () => {
    const { cols, k } = setup(0);
    const hand = k.R[2]! * 0.6 + k.R[3]! * 1.8 - 500 * 1.2 - weight * (2.2 / S) * 1.1;
    expect(capCut('x', 0, 1, k, piles, cols, 0.5, S, lever).m).toBeCloseTo(hand, 6);
  });
});
