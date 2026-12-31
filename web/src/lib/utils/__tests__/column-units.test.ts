import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { columnReader, columnUnit, type ColumnOf } from '../column-units';
import { systemOf } from '../unit-choice';
import { anyChoice, EVERY_PAIR, resolution, worth } from './reference-units';

const TOKENS: Array<[string, string, ColumnOf]> = [
  ['kN', '', {}], ['kN·m', '', {}], ['kN/m', 'q', {}], ['kN/m', 'kz', {}], ['kN/m²', 'q', {}], ['kN/m³', '', {}], ['MPa', '', {}], ['m', 'x', {}], ['m', 'b', {}], ['m', '', { displacement: true }],
  ['m²', 'A', {}], ['m²', 'area', {}], ['m³', '', {}], ['m⁴', 'Iz', {}], ['mm', '', {}], ['kN·m/rad', '', {}], ['kN·m/m', '', { shell: true }], ['kN/m²', '', { shell: true }], ['kN/m', '', { shell: true }], ['kN/m²', 'modulus', {}],
];
const plain = (v: number) => v.toFixed(3);

describe('a column of a document', () => {
  it('holds figures in the unit its heading names, in any units', () => {
    fc.assert(fc.property(anyChoice(), fc.constantFrom(...TOKENS), fc.double({ min: -1e6, max: 1e6, noNaN: true }), (c, [token, key, of], v) => {
      const own = columnUnit(token, key, systemOf(c), of);
      if (!own) return;
      expect(own.to(v) * worth(own.unit)).toBeCloseTo(v * worth(token), 6);
      expect(own.to(1) * worth(own.unit) / worth(token)).toBeCloseTo(1, 11);
    }), { seed: 20261230, numRuns: 1500 });
  });

  it('goes out in SI exactly as it was written', () => {
    const r = columnReader('SI');
    for (const [token, key, of] of TOKENS) {
      expect(columnUnit(token, key, 'SI', of)).toBeNull();
      expect(r.unit(token, key, of)).toBe(token);
      expect(r.text(12.3456, token, 3, plain, key, of)).toBe('12.346');
    }
    expect(r.said('Total: {n} kN/m² over {a} m²')).toBe('Total: {n} kN/m² over {a} m²');
  });

  it('writes the value to the resolution its text shows, and none that is there as 0', () => {
    for (const us of EVERY_PAIR) for (const [token, key, of] of TOKENS) {
      const own = columnUnit(token, key, us, of), r = columnReader(us);
      if (!own) continue;
      for (const v of [0.012345, 1.5, -12.3456, 987.654, 123456.7]) {
        const s = r.text(v, token, 3, plain, key, of), n = Number(s);
        expect(n, `${v} ${token} in ${own.unit}: ${s}`).not.toBe(0);
        expect(Math.abs(n - own.to(v)), `${v} ${token} in ${own.unit}: ${s}`).toBeLessThanOrEqual(resolution(s) * 1.0001);
      }
      expect(Number(r.text(0, token, 3, plain, key, of))).toBe(0);
    }
  });

  it('takes the decimals the project sets for the quantity, in SI too', () => {
    expect(columnReader('SI', { force: 1 }).text(12.3456, 'kN', 3, plain)).toBe('12.3');
    expect(columnReader('SI', { force: 1 }).text(12.3456, 'kN·m', 3, plain)).toBe('12.346');
    expect(columnReader('MKS', { force: 4 }).text(12.3456, 'kN', 2, plain)).toBe('1.2589');
  });

  it('puts the same units in a sentence as in the column beside it', () => {
    for (const us of EVERY_PAIR) {
      const r = columnReader(us);
      expect(r.said('{q} kN/m², {m} kN·m/m', '', { shell: true })).toBe(`{q} ${r.unit('kN/m²', '', { shell: true })}, {m} ${r.unit('kN·m/m', '', { shell: true })}`);
    }
  });
});
