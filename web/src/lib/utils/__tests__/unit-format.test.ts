/**
 * Fixed-decimal readouts in any unit system (the 2D canvas labels, the Basic report), and a
 * section property in a catalogue row: significant figures, so a small one keeps its digits in
 * inches as it does in centimetres.
 */
import { afterEach, describe, it, expect } from 'vitest';
import { bareNumber, significantNumber, extraDecimals, fixedNumber, fixedQuantity, ownDecimals, plainQuantity, smallDisplacement, displacementText } from '../unit-format';
import { plainNumber, setDisplayDecimals } from '../units';

describe('the same resolution in every system', () => {
  it('a larger unit takes more decimals', () => {
    expect(extraDecimals('force', 'SI')).toBe(0);
    expect(extraDecimals('force', 'MKS')).toBe(1);       // 1 tf ≈ 10 kN
    expect(extraDecimals('force', 'Imperial')).toBe(1);  // 1 kip ≈ 4.4 kN
    expect(extraDecimals('length', 'Imperial')).toBe(0);
  });
  it('fixed decimals, never «-0.0», a dash for no number', () => {
    expect(fixedNumber(12.5, 'force', 1, 'SI')).toBe('12.5');
    expect(fixedQuantity(12.5, 'force', 1, 'MKS')).toBe('1.27 tf');
    expect(fixedNumber(-0.001, 'force', 1, 'SI')).toBe('0.0');
    expect(fixedNumber(NaN, 'force', 1, 'SI')).toBe('—');
  });
  it('a typed value drops its trailing zeros', () => {
    expect(plainQuantity(10, 'force', 2, 'SI')).toBe('10 kN');
    expect(plainQuantity(10, 'force', 2, 'MKS')).toBe('1.02 tf');
  });
  it('displacements in mm, cm and in', () => {
    expect(smallDisplacement('SI')).toEqual({ factor: 1000, unit: 'mm', extra: 0 });
    expect(smallDisplacement('MKS')).toEqual({ factor: 100, unit: 'cm', extra: 1 });
    expect(displacementText(0.0125, 1, 'SI')).toBe('12.5 mm');
    expect(displacementText(0.0125, 1, 'MKS')).toBe('1.25 cm');
    expect(displacementText(-0.00001, 1, 'SI')).toBe('0.0 mm');
  });
});

describe('significantNumber', () => {
  it("an IPE 80's weak-axis inertia is not 0 in⁴", () => {
    // 8.49 cm⁴ is 0.204 in⁴: whole inches⁴ read it «0» (116 of the 777 catalogue profiles).
    expect(significantNumber(8.49e-8, 'sectionInertia', 'Imperial')).toBe('0.204');
    expect(significantNumber(8.49e-8, 'sectionInertia', 'SI')).toBe('8.49');
  });
  it('a large value reads whole, as the catalogue did', () => {
    expect(significantNumber(8356e-8, 'sectionInertia', 'SI')).toBe('8356');
    expect(significantNumber(8356e-8, 'sectionInertia', 'Imperial')).toBe('201');
    expect(significantNumber(116e-4, 'sectionArea', 'SI')).toBe('116');
  });
  it('three significant figures in between, without trailing zeros', () => {
    expect(significantNumber(80.1e-8, 'sectionInertia', 'SI')).toBe('80.1');
    expect(significantNumber(7.64e-4, 'sectionArea', 'Imperial')).toBe('1.18');
    expect(significantNumber(20e-6, 'sectionModulus', 'SI')).toBe('20');
    expect(significantNumber(20e-6, 'sectionModulus', 'Imperial')).toBe('1.22');
  });
  it('zero is 0, and not a number is a dash', () => {
    expect(significantNumber(0, 'sectionInertia', 'Imperial')).toBe('0');
    expect(significantNumber(NaN, 'sectionInertia', 'SI')).toBe('—');
  });
});

describe('a figure without the zeros that only fill', () => {
  it('a round one is bare, a small one is 0, and none is a dash', () => {
    expect(bareNumber(96e-4, 'sectionArea', 2, 'SI')).toBe('96');
    expect(bareNumber(96.5e-4, 'sectionArea', 2, 'SI')).toBe('96.5');
    expect(bareNumber(-1e-9, 'sectionArea', 2, 'SI')).toBe('0');
    expect(bareNumber(NaN, 'sectionArea', 2, 'SI')).toBe('—');
  });
  it('in SI it reads what the figure in cm², cm³, cm⁴ or kN always read', () => {
    for (const [q, scale] of [['sectionArea', 1e4], ['sectionModulus', 1e6], ['sectionInertia', 1e8], ['force', 1], ['moment', 1]] as const) {
      for (let k = 1; k <= 400; k++) {
        const v = (((k * 7919) % 100003) / 97) * (k % 3 ? 1 : -1);
        expect(bareNumber(v / scale, q, 2, 'SI')).toBe(plainNumber((v / scale) * scale, 2));
      }
    }
  });
});

describe('the decimals a project sets for a quantity', () => {
  afterEach(() => setDisplayDecimals({}));

  it('a displacement takes them in the unit it is written in, millimetres included', () => {
    for (const [us, text] of [['SI', '12.3456 mm'], ['SImm', '12.3456 mm'], ['MKS', '1.2346 cm'], ['Imperial', '0.4860 in']] as const) {
      setDisplayDecimals({});
      const auto = displacementText(0.0123456, 1, us);
      expect(displacementText(0.0123456, 1, us, 4)).toBe(text);
      setDisplayDecimals({ displacement: 4 });
      expect(displacementText(0.0123456, 1, us)).toBe(text);
      setDisplayDecimals({ force: 4, length: 4 });
      expect(displacementText(0.0123456, 1, us)).toBe(auto);
    }
  });
  it('the ones given and the ones on screen write the same figure', () => {
    for (let d = 0; d <= 8; d++) for (const v of [0, 12.3456789, -0.00004, 98765.4321]) {
      setDisplayDecimals({});
      const given = [fixedNumber(v, 'force', 2, 'MKS', d), bareNumber(v, 'force', 2, 'MKS', d)];
      setDisplayDecimals({ force: d });
      expect([fixedNumber(v, 'force', 2, 'MKS'), bareNumber(v, 'force', 2, 'MKS')]).toEqual(given);
    }
  });
  it('a figure that rounds to nothing has no sign, and without a choice it is written as before', () => {
    expect(ownDecimals(-0.0004, 4, 2)).toBe('0.00');
    expect(ownDecimals(-0.0004, 2, 4)).toBe('-0.0004');
    expect(ownDecimals(12.345, 4, 0)).toBe('12');
    for (const v of [0, -0, 1e-9, -1e-9, 12.345, -98765.4321]) expect(ownDecimals(v, 4, undefined)).toBe(v.toFixed(4));
  });
});
