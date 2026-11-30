import { describe, it, expect } from 'vitest';
import { dowelPlaces, dowelShape, type DowelRow } from '../footing-dowels';
import { rulesFor } from '../codes';

const R = rulesFor('cirsoc201-2025').bends;

const combined = (dowels2?: { count: number; dia: number }): DowelRow => ({
  adopted: { B: 5, L: 2, h: 0.5, ex: 0, ey: 0, x: { dia: 12, spacing: 0.2 }, y: { dia: 12, spacing: 0.2 }, dowels: { count: 8, dia: 16 }, ...(dowels2 ? { dowels2 } : {}) },
  cover: 0.05,
  demand: { at: { x: 0, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 }, carried: { at: { x: 3, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 } } },
  dowels: { count: 8, dia: 16, ldc: 0.3, available: 0.4, lap: 0.48, tension: false, above: 0, offset: 0.016 },
  secondDowels: { count: dowels2?.count ?? 8, dia: dowels2?.dia ?? 16, ldc: 0.3, available: 0.4, lap: 0.6, tension: false, above: 0.3, offset: 0.02 },
}) as never;

const atSecond = (r: DowelRow) => dowelPlaces(r, R).filter((p) => p.x > 2);

describe('#2670 a combined footing places the dowels its second column is checked with', () => {
  it.skip('known wrong result: #2670: with no set of its own the second column is checked with the first set, and gets those 8 Ø16 placed', () => {
    const second = atSecond(combined());
    expect(second).toHaveLength(8);
    expect(second.every((p) => p.dia === 16)).toBe(true);
  });

  it.skip('known wrong result: #2670: the second set\'s lap starts where its own column\'s does: 0,3 m over the top, not the first column\'s 0', () => {
    const r = combined({ count: 4, dia: 20 }), second = atSecond(r);
    expect(second).toHaveLength(4);
    const z = 0.05 + 0.024 + 0.01;
    for (const p of second) {
      const s = dowelShape(r, p, R);
      expect(s.crankAt).toBeCloseTo(0.5 - z + 0.3, 9);
      expect(s.rise).toBeCloseTo(0.5 - z + 0.3 + 0.6, 9);
    }
  });

  it('the first column\'s dowels keep their own lap start (negative case)', () => {
    const r = combined({ count: 4, dia: 20 }), first = dowelPlaces(r, R).filter((p) => p.x < 1);
    expect(first).toHaveLength(8);
    for (const p of first) expect(dowelShape(r, p, R).crankAt).toBeCloseTo(0.5 - (0.05 + 0.024 + 0.008), 9);
  });
});
