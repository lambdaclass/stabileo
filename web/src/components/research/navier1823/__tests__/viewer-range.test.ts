import { expect, it } from 'vitest';
import { fieldRange } from '../model';

it('includes upward motion and the reference in the viewer colour range', () => {
  expect(fieldRange([-1, 0, 0.5], 1)).toEqual({min: -1, max: 1});
  expect(fieldRange([0.25, 2], 1)).toEqual({min: 0, max: 2});
});
