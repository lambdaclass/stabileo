import { expect, it } from 'vitest';
import { frame, valueRange } from '../range';

it('spans the values and zero, and is never empty', () => {
  expect(valueRange([0.2, 1])).toEqual({ min: 0, max: 1 });
  expect(valueRange([-0.5, 0.25])).toEqual({ min: -0.5, max: 0.25 });
  expect(valueRange([0, 0])).toEqual({ min: 0, max: 1 });
  expect(valueRange([])).toEqual({ min: 0, max: 1 });
});

it('rounds a symmetric range so the legend reads zero in the middle', () => {
  expect(valueRange([-1, 1.0000000000002])).toEqual({ min: -1, max: 1 });
});

it('frames the swayed model in the left share of the view', () => {
  const [x0, y0, x1, y1] = frame([0, 0, 100, 0], [0, 8]);
  expect(x0).toBeLessThan(0);
  expect(y0).toBeLessThan(-8);
  expect(y1).toBeGreaterThan(8);
  expect((100 - x0) / (x1 - x0)).toBeLessThan(0.61);
});

it('frames the model in the upper share on phones, where the legend spans the bottom', () => {
  const [, y0, , y1] = frame([0, 0, 100, 0], [0, 8], true);
  expect(y1).toBeGreaterThan(8);
  expect((y1 - -8) / (y1 - y0)).toBeLessThan(0.61);
});
