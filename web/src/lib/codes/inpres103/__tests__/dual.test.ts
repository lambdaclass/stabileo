import { describe, expect, it } from 'vitest';
import { dualAxialReduction, dualFootShear, dualMomentReduction, dualOmega, dualShearFactor } from '../dual';

const EIGHT = Array.from({ length: 8 }, (_, i) => 3 * (i + 1));

describe('columns beside walls to chapter 4, by hand', () => {
  it('raises ω to 1.20 at three tenths of the height and gives it back at the roof', () => {
    expect(dualOmega('plane', EIGHT, 0, 24)).toBe(1);
    expect(dualOmega('plane', EIGHT, 1, 24)).toBeCloseTo(1.083333, 6);
    expect(dualOmega('plane', EIGHT, 2, 24)).toBeCloseTo(1.166667, 6);
    expect(dualOmega('plane', EIGHT, 3, 24)).toBe(1.2);
    expect(dualOmega('plane', EIGHT, 7, 24)).toBe(1.2);
    expect(dualOmega('plane', EIGHT, 8, 24)).toBe(1);
  });

  it('goes back toward the frame over walls that stop halfway', () => {
    expect(dualOmega('plane', EIGHT, 2, 12, 1)).toBeCloseTo(1.166667, 6);
    expect(dualOmega('plane', EIGHT, 4, 12, 1)).toBeCloseTo(1.325, 6);
    expect(dualOmega('plane', EIGHT, 6, 12, 1)).toBeCloseTo(1.325, 6);
  });

  it('reduces the moment and the axial force', () => {
    expect(dualMomentReduction(1.2, 0.05)).toBeCloseTo(0.95, 9);
    expect(dualMomentReduction(1.2, -0.4)).toBeCloseTo(0.75, 9);
    expect(dualMomentReduction(1.2, 0.3)).toBe(1);
    expect(dualAxialReduction(10)).toBeCloseTo(0.850746, 6);
    expect(dualAxialReduction(30)).toBe(0.7);
  });

  it('gives each storey its shear', () => {
    expect([1, 2, 7, 8].map((i) => dualShearFactor(i, 8))).toEqual([2.5, 1.3, 1.3, 2]);
    expect(dualFootShear({ moc: 400, head: 300, ln: 3, hb: 0.6 })).toBeCloseTo(239.394, 3);
  });
});
