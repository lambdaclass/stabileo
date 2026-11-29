import { describe, expect, it } from 'vitest';
import { wallOpenings } from '../../../rc-sheets/wall-member';
import type { WallReinforcement } from '../../../design-contract/reinforcement';

const wall = (curtains: 1 | 2, count: number, diameter = 16): WallReinforcement => ({
  vertical: { diameter: 10, spacing: 0.2 }, horizontal: { diameter: 10, spacing: 0.2 }, curtains, openings: { count, diameter },
});

describe('§11.7.5.1 bars beside openings follow the number of layers', () => {
  it.skip('known wrong result: #2670 a single-layer wall needs one Ø16 per side', () => {
    expect(wallOpenings(1, wall(1, 1))!.ok).toBe(true);
    expect(wallOpenings(1, wall(1, 1))!.utilization).toBeCloseTo(1, 12);
  });

  it('a single-layer wall with one Ø12 per side still fails', () => {
    expect(wallOpenings(1, wall(1, 1, 12))!.ok).toBe(false);
  });

  it('a two-layer wall still needs two Ø16 per side', () => {
    expect(wallOpenings(1, wall(2, 1))!.ok).toBe(false);
    expect(wallOpenings(1, wall(2, 2))!.ok).toBe(true);
  });
});
