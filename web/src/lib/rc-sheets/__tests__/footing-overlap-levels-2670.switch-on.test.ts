import { describe, it, expect } from 'vitest';
import { footingOverlaps } from '../footing-overlaps';
import type { FootingRow } from '../footing-types';

const pad = (key: string, x: number, founding: number, h: number) =>
  ({ key, name: key, B: 2, L: 2, ex: 0, ey: 0, h, founding, demand: { at: { x, y: 0, z: 0 } } }) as unknown as FootingRow;

const meets = (a: FootingRow, b: FootingRow) => footingOverlaps([a, b]).pairs.length === 1;

describe('two footings overlapping in plan at different levels', () => {
  it('stand apart when the upper one\'s underside is above the lower one\'s top, though under the thicker one\'s depth', () => {
    expect(meets(pad('A', 0, 0, 0.3), pad('B', 1, 0.6, 0.8))).toBe(false);
    expect(meets(pad('B', 1, 0.6, 0.8), pad('A', 0, 0, 0.3))).toBe(false);
  });

  it('meet when the lower one reaches past the upper one\'s underside', () => {
    expect(meets(pad('A', 0, 0, 0.8), pad('B', 1, 0.6, 0.3))).toBe(true);
    expect(meets(pad('A', 0, 0, 0.5), pad('B', 1, 0, 0.5))).toBe(true);
  });

  it('meet when the upper one sits on the lower one\'s top, and stand apart a centimetre above it', () => {
    expect(meets(pad('A', 0, 0, 0.3), pad('B', 1, 0.3, 0.8))).toBe(true);
    expect(meets(pad('A', 0, 0, 0.3), pad('B', 1, 0.31, 0.8))).toBe(false);
  });

  it('meet when either level is unknown', () => {
    expect(meets(pad('A', 0, Number.NaN, 0.3), pad('B', 1, 5, 0.3))).toBe(true);
    expect(meets({ ...pad('A', 0, 0, 0.3), founding: undefined } as unknown as FootingRow, pad('B', 1, 5, 0.3))).toBe(true);
    expect(meets(pad('A', 0, 0, Number.NaN), pad('B', 1, 5, 0.3))).toBe(true);
  });

  it('stand apart when their plans do not meet, at any level', () => {
    expect(meets(pad('A', 0, 0, 0.5), pad('B', 5, 0, 0.5))).toBe(false);
  });
});
