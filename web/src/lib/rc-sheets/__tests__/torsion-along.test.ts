import { describe, expect, it } from 'vitest';
import { twistShare } from '../torsion-along';

const stations = (t: (x: number) => number, v: (x: number) => number = () => 0) => Array.from({ length: 13 }, (_, i) => ({ x: i * 0.5, pos: 0, neg: 0, v: v(i * 0.5), t: t(i * 0.5) }));

describe('how much of the torsion steel a section asks', () => {
  it('is all of it where nothing says how the torsion runs', () => {
    expect(twistShare(undefined, { none: 5 }, 1, 0.5)).toBe(1);
    expect(twistShare([], { none: 5 }, 1, 0.5)).toBe(1);
    expect(twistShare(stations(() => 9), undefined, 1, 0.5)).toBe(1);
    expect(twistShare([{ x: 0, pos: 0, neg: 0, v: 0 }, { x: 1, pos: 0, neg: 0, v: 0, t: 0 }], { none: 5 }, 0, 0.5)).toBe(1);
  });

  it('is none where the code neglects the torsion, and all of it a run past the last section it does not', () => {
    const env = stations((x) => (x <= 2 ? 8 : 4));
    expect(twistShare(env, { none: 5 }, 2, 0.6)).toBe(1);
    expect(twistShare(env, { none: 5 }, 2.6, 0.6)).toBe(1);
    expect(twistShare(env, { none: 5 }, 2.65, 0.6)).toBe(0);
    expect(twistShare(stations(() => 5), { none: 5 }, 3, 0.6)).toBe(0);
    expect(twistShare(stations(() => 0), { none: 0 }, 3, 0.6)).toBe(0);
  });

  it('screens torsion and shear together where the code does', () => {
    const twist = { none: 10, v: 100 };
    expect(twistShare(stations(() => 5, () => 50), twist, 3, 0.6)).toBe(0);
    expect(twistShare(stations(() => 5, () => -60), twist, 3, 0.6)).toBe(1);
  });

  it('follows the torsion up to the one that works all of the steel, whatever its sign', () => {
    const env = stations((x) => -20 + 5 * x), twist = { none: 2, full: 16 };
    expect(twistShare(env, twist, 0, 0.4)).toBe(1);
    expect(twistShare(env, twist, 2, 0.4)).toBeCloseTo(10 / 16, 12);
    expect(twistShare(env, twist, 2, 0.6)).toBeCloseTo(12.5 / 16, 12);
    expect(twistShare(env, twist, 4, 0.4)).toBe(0);
  });
});
