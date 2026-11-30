import { describe, it, expect } from 'vitest';
import { bandReading } from '../footing-group';

const plan = { B: 3, L: 1 };
const col = (x: number, N: number, w: number) => ({ demand: {} as never, x, y: 0, b: 0.4, h: 0.4, anchor: [0, 0] as [number, number], N, w });

describe('a group strip\'s moment beside a column couple and between samples', () => {
  it.skip('known wrong result: #2670: reads the sagging peak just past a couple where the shear is already negative', () => {
    const r = bandReading(plan, 'x', -0.5, 0.5, [col(-1, 600, 800), col(1, 400, -600)], 0.5);
    expect(r.mBottom).toBeCloseTo((1000 / 3) * 0.5 ** 2 / 2 - 300 * 0.1 + 800, 6);
  });

  it.skip('known wrong result: #2670: reads a sagging peak between samples where the shear crosses zero', () => {
    const r = bandReading(plan, 'x', -0.5, 0.5, [col(-1, 500, 0), col(1, 500, 0)], 0.5);
    const q = 1000 / 3, u = (0.3 * 1250) / (1250 - q);
    expect(r.mBottom).toBeCloseTo(q * u ** 2 / 2 - 1250 * (u - 0.3) ** 2 / 2, 6);
    expect(r.mTop).toBeCloseTo(-(q * 1.5 ** 2 / 2 - 500), 6);
  });
});
