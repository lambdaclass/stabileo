import { expect, it } from 'vitest';
import { valueRange } from '../range';

it('spans the values and zero, and is never empty', () => {
  expect(valueRange([0.2, 1])).toEqual({ min: 0, max: 1 });
  expect(valueRange([-0.5, 0.25])).toEqual({ min: -0.5, max: 0.25 });
  expect(valueRange([0, 0])).toEqual({ min: 0, max: 1 });
  expect(valueRange([])).toEqual({ min: 0, max: 1 });
});
