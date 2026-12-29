import { expect, it } from 'vitest';
import { peakOf } from '../figures/figure';

it('marks the largest ordinate of a curve and where it is', () => {
  expect(peakOf([[0, 1], [1, -3], [2, 2]])).toEqual([1, -3]);
  expect(peakOf([])).toEqual([0, 0]);
});
