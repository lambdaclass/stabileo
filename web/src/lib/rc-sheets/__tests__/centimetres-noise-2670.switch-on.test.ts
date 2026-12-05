import { describe, it, expect } from 'vitest';
import { centimetres, makeFmt } from '../format';
import { meshLabel } from '../bars';
import { packageLabel } from '../slab-plan';

describe('#2670 a spacing in centimetres prints without float noise', () => {
  it('a 17,5 cm spacing reached by arithmetic reads 17,5 on the slab plan label', () => {
    const s = 0.35 / 2 + 1e-17 * 4;
    expect(s).not.toBe(0.175);
    expect(centimetres(s, ',')).toBe('17,5');
    expect(centimetres(0.17500000000000004, '.')).toBe('17.5');
    expect(centimetres(0.1 + 0.2, '.')).toBe('30');
    expect(meshLabel({ dia: 8, spacing: 0.17500000000000004 })).toMatch(/^Ø8 c\/17[,.]5$/);
    expect(packageLabel({ bars: { dia: 8, spacing: 0.17500000000000004 }, length: 7.13 }, makeFmt(','))).toMatch(/^Ø8 c\/17[,.]5 L=7,13$/);
  });

  it('keeps every real digit: 12,5 stays 12,5, a millimetre fraction stays', () => {
    expect(centimetres(0.125, ',')).toBe('12,5');
    expect(centimetres(0.1275, ',')).toBe('12,75');
    expect(centimetres(0.15, makeFmt(','))).toBe('15');
    expect(centimetres(0.175, makeFmt(','))).toBe('17,5');
  });
});
