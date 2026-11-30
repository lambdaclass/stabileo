import { describe, it, expect } from 'vitest';
import { groupRoom } from '../footing-group';

type Cols = Parameters<typeof groupRoom>[0];
const cols = (xs: number[], b = 0.4, h = 0.4) => xs.map((x) => ({ x, y: 0, b, h })) as unknown as Cols;

describe('§13.2.8: a group footing\'s bars develop from the outer column\'s face to the edge', () => {
  it.skip('known wrong result: #2670 does not credit the outer column\'s width to its cantilever', () => {
    expect(groupRoom(cols([-1, 1]), { B: 3, L: 1.6 }, 0.05)).toBeCloseTo(1.5 - 1.2 - 0.05, 9);
  });

  it.skip('known wrong result: #2670 reads the cantilever across the line from the columns\' faces too', () => {
    expect(groupRoom(cols([-1.3, 1.3]), { B: 3, L: 1.6 }, 0.05)).toBeCloseTo(0.8 - 0.2 - 0.05, 9);
  });

  it('with no cantilever on any side, the bars reach the half width', () => {
    expect(groupRoom(cols([-1.3, 1.3], 0.4, 1.6), { B: 3, L: 1.6 }, 0.05)).toBeCloseTo(0.8 - 0.05, 9);
  });
});
