import { describe, expect, it } from 'vitest';
import { CONCRETE } from '../../data/non-metal-grades';
import { concreteClasses, concreteModulus, cubeGradeOf, sheetStrength } from '../../rc-sheets/concrete-classes';
import { SHEET_CODE_LIST, type SheetCode } from '../../rc-sheets/types';

const material = (id: string) => { const g = CONCRETE.find((c) => c.id === id)!; return { fc: g.fck, fy: g.fck, gradeId: g.id }; };
const CUBE: Partial<Record<SheetCode, [string, string]>> = { 'is456-2000': ['is-m', 'M'], 'tcvn5574-2018': ['tcvn-b', 'B'] };

describe('the strength a concrete sheet reads from a material', () => {
  it('is the cube strength of a catalogue grade under a code that names its classes by it', () => {
    expect(sheetStrength('is456-2000', material('is-m25'))).toBe(25);
    expect(sheetStrength('is456-2000', material('en-c25'))).toBe(30);
    expect(sheetStrength('tcvn5574-2018', material('tcvn-b25'))).toBe(25);
    expect(sheetStrength('tcvn5574-2018', material('cirsoc-h25'))).toBe(25);
  });

  it('is the cylinder strength under every other code', () => {
    for (const code of SHEET_CODE_LIST.filter((c) => !CUBE[c])) for (const id of ['is-m25', 'tcvn-b25', 'en-c25', 'nbr-c25']) expect(sheetStrength(code, material(id)), `${code} ${id}`).toBe(material(id).fc);
  });

  it('is what the user typed when it is no longer the grade’s', () => {
    expect(sheetStrength('is456-2000', { ...material('is-m25'), fc: 32 })).toBe(32);
    expect(sheetStrength('is456-2000', { fc: 30 })).toBe(30);
    expect(sheetStrength('is456-2000', undefined)).toBeUndefined();
  });

  it.each(Object.entries(CUBE))('every class of %s the catalogue holds is read back as itself, with the modulus of the code', (code, [prefix, letter]) => {
    let found = 0;
    for (const k of concreteClasses(code as SheetCode)) {
      const g = cubeGradeOf(code as SheetCode, k.fc);
      if (!g) continue;
      found++;
      expect(g.id).toBe(`${prefix}${k.fc}`);
      expect(g.designation).toBe(`${letter}${k.fc}`);
      expect(sheetStrength(code as SheetCode, material(g.id))).toBe(k.fc);
      expect(concreteModulus(code as SheetCode, k.fc)).toBe(g.e);
    }
    expect(found).toBeGreaterThanOrEqual(7);
  });
});
