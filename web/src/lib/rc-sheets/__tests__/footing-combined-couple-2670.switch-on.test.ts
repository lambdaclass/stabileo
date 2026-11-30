import { describe, it, expect } from 'vitest';
import { pressureField } from '../../engine/foundation/pressure-field';
import { lineReading } from '../footing-combined';

const field = pressureField(3, 1, 1000, 0, 0);
const plan = { B: 3, L: 1 };
const col = (x: number, N: number, w: number) => ({ demand: {} as never, x, y: 0, b: 0.4, h: 0.4, N, w });

describe('a combined footing\'s moment beside a column couple and outside the column axes', () => {
  it.skip('known wrong result: #2670: reads the sagging peak just past a couple where the shear is already negative', () => {
    const r = lineReading(field, plan, 'x', [col(-1, 700, 0), col(1, 300, 600)], 0.5);
    expect(r.mBottom).toBeCloseTo((1000 / 3) * 2.5 ** 2 / 2 - 700 * 2 - 150 * 0.1 + 600, 6);
  });

  it.skip('known wrong result: #2670: reads the hogging peak just past a couple outside the column axes', () => {
    const r = lineReading(field, plan, 'x', [col(-1, 500, 0), col(1, 500, -600)], 0.5);
    expect(r.mTop).toBeCloseTo(-((1000 / 3) * 2.5 ** 2 / 2 - 500 * 2 - 250 * 0.1 - 600), 6);
    expect(r.atTop).toBeGreaterThan(1);
  });

  it.skip('known wrong result: #2670: reads a sagging peak between samples where the shear crosses zero', () => {
    const r = lineReading(field, plan, 'x', [col(-1, 500, 0), col(1, 500, 100)], 0.5);
    const m1 = (1000 / 3) * 2.5 ** 2 / 2 - 500 * 2 - 250 * 0.1 + 100, v1 = 1000 / 3 * 2.5 - 750, k = 1250 - 1000 / 3;
    expect(r.mBottom).toBeCloseTo(m1 + v1 ** 2 / (2 * k), 9);
  });

  it.skip('known wrong result: #2670: a footing without couples reads its peak between samples', () => {
    const r = lineReading(field, plan, 'x', [col(-1, 500, 0), col(1, 500, 0)], 0.5);
    const q = 1000 / 3, u = (0.3 * 1250) / (1250 - q);
    expect(r.mBottom).toBeCloseTo(q * u ** 2 / 2 - 1250 * (u - 0.3) ** 2 / 2, 3);
    expect(r.mTop).toBeCloseTo(-(q * 1.5 ** 2 / 2 - 500), 6);
  });
});
