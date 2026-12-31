import { describe, it, expect } from 'vitest';
import { bandReading, BandTrials } from '../footing-group';

const plan = { B: 3, L: 1 };
const col = (x: number, N: number, w: number) => ({ demand: {} as never, x, y: 0, b: 0.4, h: 0.4, anchor: [0, 0] as [number, number], N, w });

describe('a group strip\'s moment beside a column couple and between samples', () => {
  it('reads the sagging peak just past a couple where the shear is already negative', () => {
    const r = bandReading(plan, 'x', -0.5, 0.5, [col(-1, 600, 800), col(1, 400, -600)], 0.5);
    expect(r.mBottom).toBeCloseTo((1000 / 3) * 0.5 ** 2 / 2 - 300 * 0.1 + 800, 6);
  });

  it('reads a sagging peak between samples where the shear crosses zero', () => {
    const r = bandReading(plan, 'x', -0.5, 0.5, [col(-1, 500, 0), col(1, 500, 0)], 0.5);
    const q = 1000 / 3, u = (0.3 * 1250) / (1250 - q);
    expect(r.mBottom).toBeCloseTo(q * u ** 2 / 2 - 1250 * (u - 0.3) ** 2 / 2, 6);
    expect(r.mTop).toBeCloseTo(-(q * 1.5 ** 2 / 2 - 500), 6);
  });

  it('reuses the moments but checks shear at the new effective depth', () => {
    const trials = new BandTrials();
    const cols = [col(-1, 600, 80), col(1, 400, -60)];
    const read = (d: number) => trials.read(0, plan, 'x', -0.5, 0.5, cols, d);
    const initial = read(0.25);
    expect(read(0.25)).toBe(initial);
    expect(Object.isFrozen(initial)).toBe(true);
    const deeper = read(0.35);
    expect(deeper.mBottom).toBe(initial.mBottom);
    expect(deeper.mTop).toBe(initial.mTop);
    expect(deeper.vu).not.toBe(initial.vu);
    expect(deeper).toStrictEqual(bandReading(plan, 'x', -0.5, 0.5, cols, 0.35));
  });

  it('invalidates a strip after in-place load, geometry and ordering changes', () => {
    const trials = new BandTrials();
    const cols = [col(-1, 600, 80), col(1, 400, -60)];
    const read = (d: number) => trials.read(0, plan, 'x', -0.5, 0.5, cols, d);
    for (const key of ['N', 'w', 'x', 'b'] as const) {
      const before = read(0.35);
      cols[0]![key] += 0.01;
      expect(read(0.35)).not.toBe(before);
      expect(read(0.35)).toStrictEqual(bandReading(plan, 'x', -0.5, 0.5, cols, 0.35));
    }
    const before = read(0.35);
    cols.reverse();
    expect(read(0.35)).not.toBe(before);
    expect(read(0.35)).toStrictEqual(bandReading(plan, 'x', -0.5, 0.5, cols, 0.35));
    const longer = { ...plan, B: 4 };
    expect(trials.read(0, longer, 'x', -0.5, 0.5, cols, 0.35)).toStrictEqual(bandReading(longer, 'x', -0.5, 0.5, cols, 0.35));
    expect(trials.read(0, plan, 'y', -1, 1, cols, 0.2)).toStrictEqual(bandReading(plan, 'y', -1, 1, cols, 0.2));
  });

  it('keeps signed zero distinct and does not retain nonfinite inputs or overturning pressure', () => {
    const trials = new BandTrials();
    const load = col(0, 500, 0);
    const read = (d = 0.25) => trials.read(0, plan, 'x', -0.5, 0.5, [load], d);
    const first = read();
    load.w = -0;
    expect(read()).not.toBe(first);
    expect(read(NaN)).not.toBe(read(NaN));
    load.w = 1000;
    expect(read().qMax).toBe(Infinity);
    expect(read()).not.toBe(read());
  });
});
