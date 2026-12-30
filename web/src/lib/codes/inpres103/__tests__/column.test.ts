import { describe, expect, it } from 'vitest';
import { DEFAULT_103, clauses103, migrate103 } from '../basis';
import { alpha1, ash103, axialMost, axialReduction, barsApart, beamOverstrength, capacityMoment, columnHingeLength, columnHoops103, columnOverstrength, columnRho, columnShearMost, columnShearSpacing, columnSlenderness, columnVc, dynamicFactor, hingeRaise, hingedShear, hoopRule, momentFactor, momentReduction, omegaAt, omegaOf, rhoSpiral, shearFactor } from '../column';
import { columnShearAt, hingedJointShear, jointShear103, jointStressMost, jointWidth } from '../joint';

const full5 = { edition: '2005', ductility: 'full' } as const, full = { edition: '2021', ductility: 'full' } as const, limited = { edition: '2021', ductility: 'limited' } as const;
const LEVELS = [4.5, 7.7, 10.8, 13.9, 17, 20.1, 23.2, 26.3, 29.4, 32.5];

describe("INTI's worked example of the 2005 edition: columns", () => {
  it('gives φob at the axes of the joints', () => {
    expect(beamOverstrength(720.9, 467.8)).toBeCloseTo(1.54, 2);
    expect(beamOverstrength(741.8 + 929.3, 498.8 + 470.5)).toBeCloseTo(1.72, 2);
    expect(beamOverstrength(684.9 + 954.1, 375.1 + 510.7)).toBeCloseTo(1.85, 2);
    expect(beamOverstrength(684.9 + 982.4, 376.8 + 376.9)).toBeCloseTo(2.21, 2);
  });
  it('amplifies by the period and the level', () => {
    expect(dynamicFactor('space', 1.14)).toBeCloseTo(1.67, 2);
    expect(dynamicFactor('space', 1.1)).toBeCloseTo(1.65, 2);
    expect(omegaAt('space', LEVELS, 1, 1.1)).toBe(1.5);
    expect(omegaAt('space', LEVELS, 5, 1.1)).toBeCloseTo(1.65, 9);
    expect(omegaAt('space', LEVELS, 9, 1.1)).toBe(1.5);
    expect(omegaAt('space', LEVELS, 10, 1.1)).toBe(1.1);
  });
  it('gives the shears and the moments of C3, C403 and C903', () => {
    const list = [{ ve: 186.8, me: 304.5, phi: 1.54, w: 1.5, hb: 0.8, vu: 460.3, mu: 592.9 }, { ve: 150, me: 214.2, phi: 1.54, w: 1.65, hb: 0.7, vu: 369.6, mu: 466.7 }, { ve: 24.8, me: 54.3, phi: 5.79, w: 1.1, hb: 0.6, vu: 229.7, mu: 304.5 }];
    for (const x of list) {
      const vu = shearFactor('full', 'space') * x.phi * x.ve;
      expect(vu).toBeCloseTo(x.vu, 0);
      expect(Math.abs(capacityMoment({ phiOb: x.phi, factor: momentFactor('full', 'space', x.w), me: x.me, hb: x.hb, vu }) - x.mu)).toBeLessThan(0.5);
    }
  });
  it('reduces lightly loaded columns by the table', () => {
    const o = { rhoT: 0.0175, fc: 25, fy: 420 };
    expect(momentReduction(1.5, -0.04, o)).toBeCloseTo(0.69, 2);
    expect(momentReduction(1.65, 0, o)).toBeCloseTo(0.74, 2);
    expect(momentReduction(1.1, 0, o)).toBeCloseTo(0.94, 9);
    expect(momentReduction(1.8, 0.1, o)).toBe(1);
    expect(momentReduction(1.9, -0.5, o)).toBe(0.3);
    expect(momentReduction(1.7, -0.15, { rhoT: 0.0066, fc: 25, fy: 420 })).toBeGreaterThan(momentReduction(1.7, -0.15, o));
  });
  it('reduces the axial force of the storeys above', () => {
    expect(axialReduction('full', 1.5, 9)).toBeCloseTo(0.855, 9);
    expect(axialReduction('full', 1.65, 5)).toBeCloseTo(0.905, 9);
    expect(axialReduction('full', 1.5, 0)).toBe(1);
    expect(axialReduction('full', 1.9, 30)).toBeCloseTo(0.54, 9);
    expect(axialReduction('limited', 1.9, 30)).toBe(1);
    expect(Math.abs(2461.6 * axialReduction('full', 1.5, 9) - 2104.6)).toBeLessThan(0.5);
  });
  it('raises the foot of C3 with its axial force', () => {
    const nu = 5047.4 / (25 * 0.75 * 0.75 * 1000), moc = columnOverstrength(nu) * 2056.6;
    expect(nu).toBeCloseTo(0.359, 3);
    expect(Math.abs(moc - 3155)).toBeLessThan(2);
    expect(Math.abs(hingedShear(moc, moc, 3.7) - 1705.4)).toBeLessThan(1.5);
    expect(columnOverstrength(-0.2)).toBe(1.4);
  });
  it('confines C3 and C403, and needs nothing at the top', () => {
    const o = { fc: 25, fy: 420, fyt: 420 }, m2 = 0.75 * 0.75 * 25000;
    const rule = hoopRule(full5, { plastic: true, critical: true, whole: true });
    expect(ash103({ ...o, rhoT: 0.0175, nuPhi: 5063.9 / m2, coreRatio: 1.18 }, rule, 0.69, 0.1) * 100).toBeCloseTo(99.6, 0);
    expect(ash103({ ...o, rhoT: 0.0175, nuPhi: 5047.4 / m2 / 0.9, coreRatio: 1.18 }, rule, 0.69, 0.09) * 100).toBeCloseTo(139.3, 0);
    expect(ash103({ ...o, rhoT: 8404 / 490000, nuPhi: 2425.8 / (0.49 * 25000), coreRatio: 1.2 }, rule, 0.64, 0.1)).toBe(0);
    expect(columnHoops103(rule, 0.75, 25).value).toBeCloseTo(0.15, 9);
    expect(columnHoops103(rule, 0.7, 20).value).toBeCloseTo(0.12, 9);
  });
  it('gives vc from the axial force', () => {
    const at = { fc: 25, nu: 0.359, rhoEf: (0.68 / 5 - 0.07) / 10, aggregate: 20 };
    expect(columnVc(full5, at, true)).toBeCloseTo(4 * 0.68 * Math.sqrt(0.2), 2);
    expect(columnVc(full, at, true)).toBeCloseTo(3 * 0.68 * 0.2, 6);
    expect(columnVc(full5, { ...at, nu: 0.05 }, true)).toBe(0);
    expect(columnShearMost(25, 0.75, 0.6) / 450).toBeCloseTo(4, 9);
    expect(1705.4).toBeLessThan(columnShearMost(25, 0.75, 0.6));
  });
  it('measures the columns', () => {
    const x = columnSlenderness({ b: 0.75, h: 0.75, ln: 3.7 });
    expect([x.length.value, x.area.value].map((v) => +v.toFixed(1))).toEqual([4.9, 4.9]);
  });
  it('sizes the joints', () => {
    expect(jointWidth(0.75, 0.75, 0.4)).toBeCloseTo(0.75, 9);
    expect(jointWidth(0.7, 0.7, 0.35)).toBeCloseTo(0.7, 9);
    expect(jointWidth(0.55, 0.55, 0.3)).toBeCloseTo(0.55, 9);
    expect(jointStressMost('2005', 25, 'space')).toBeCloseTo(4, 9);
  });
});

describe('columns by edition and ductility', () => {
  it('takes the figure of ω from the fixity up', () => {
    expect(omegaAt('plane', LEVELS, 0)).toBe(1);
    expect(omegaAt('plane', LEVELS, 1)).toBe(1.3);
    expect(omegaAt('plane', LEVELS, 2, 1.1)).toBeCloseTo(1.3 + (0.21 * (7.7 - 4.5)) / (9.75 - 4.5), 9);
    expect(omegaAt('plane', LEVELS, 3, 1.1)).toBeCloseTo(1.51, 9);
    expect(dynamicFactor('plane')).toBe(1.8);
    expect(dynamicFactor('plane', 0.2)).toBe(1.3);
    expect(omegaAt('space', [3], 1)).toBe(1.1);
    expect(omegaAt('space', [3, 6], 1)).toBe(1.5);
  });
  it('keeps the foot of the last storey amplified in 2021', () => {
    expect(omegaOf({ edition: '2021' }, 'space', LEVELS, 10, 'foot')).toBe(1.5);
    expect(omegaOf({ edition: '2005' }, 'space', LEVELS, 10, 'foot')).toBe(1.1);
    expect(omegaOf({ edition: '2021' }, 'space', LEVELS, 10, 'head')).toBe(1.1);
  });
  it('raises what a hinge is designed for', () => {
    expect(hingeRaise(full, 'space')).toBe(1.1);
    expect(hingeRaise(full, 'plane')).toBe(1);
    expect(hingeRaise(full5, 'space')).toBe(1);
    expect(hingeRaise({ edition: '2005', ductility: 'limited' }, 'space')).toBe(1.35);
  });
  it('gives the length of the hinge', () => {
    expect(columnHingeLength(0.7, 3, 0.2)).toEqual({ value: 0.7, sides: 1, share: 0.2 });
    expect(columnHingeLength(0.4, 3, 0.4).value).toBeCloseTo(0.9, 9);
    expect(columnHingeLength(0.5, 3, 0.6).value).toBeCloseTo(1.5, 9);
    expect(columnHingeLength(0.4, 3, 0.2, 0.5).value).toBeCloseTo(1.5, 9);
    expect(columnHingeLength(0.4, 3, 0.2, 1).value).toBeCloseTo(3, 9);
  });
  it('spaces and sizes the hoops by zone', () => {
    const z = (plastic: boolean, critical: boolean, whole = false) => ({ plastic, critical, whole });
    expect(hoopRule(full, z(true, true))).toMatchObject({ share: 1, k: 1.3, buckling: 1, db: 6, side: 4, floor: 0.1 });
    expect(hoopRule(full, z(true, false))).toMatchObject({ share: 0.7, buckling: 0.7, db: 10, side: 3, floor: 0.15 });
    expect(hoopRule(full, z(false, true))).toMatchObject({ share: 0.7, buckling: 1 });
    expect(hoopRule(full, z(false, true, true))).toMatchObject({ share: 1, buckling: 1 });
    expect(hoopRule(full, z(false, false))).toMatchObject({ share: 0.5, buckling: 0.7 });
    expect(hoopRule(limited, z(true, true))).toMatchObject({ share: 1, k: 1, off: 0.0065, buckling: 1, db: 10, side: 4 });
    expect(hoopRule(limited, z(false, true)).buckling).toBeCloseTo(96 / 135, 9);
    expect(columnHoops103(hoopRule(full, z(true, true)), 0.3, 20).value).toBeCloseTo(0.1, 9);
    expect(columnHoops103(hoopRule(full5, z(true, true)), 0.3, 20).value).toBeCloseTo(0.075, 9);
    expect(columnHoops103(hoopRule(limited, z(true, false)), 0.5, 32, true).value).toBeCloseTo(0.25, 9);
  });
  it('winds a spiral for the core and for the bars', () => {
    const rule = hoopRule(full, { plastic: true, critical: true, whole: false }), o = { fc: 25, fy: 420, fyt: 420, rhoT: 0.01, coreRatio: 1.25 };
    expect(rhoSpiral({ ...o, nuPhi: 0 }, rule, 0.44, 25, 20)).toBeCloseTo(0.0025 * 1000 / (110 * 0.44 * 20), 9);
    expect(rhoSpiral({ ...o, nuPhi: 0.7 }, rule, 0.44, 25, 20)).toBeCloseTo(((1.3 - 0.01 * 420 / 21.25) * 1.25 * (25 / 420) * 0.7) / 2.4 - 0.0084, 9);
  });
  it('bounds the axial force and the steel', () => {
    expect([25, 55, 60, 90].map(alpha1)).toEqual([0.85, 0.85, 0.83, 0.75]);
    expect(axialMost(25, 420, 0.5625, 98.2, 1)).toBeCloseTo(0.7 * (0.85 * 25 * (0.5625 - 0.00982) + 420 * 0.00982) * 1000, 6);
    expect(columnRho(420).most).toBeCloseTo(0.04286, 5);
    expect(barsApart('full', 1)).toBe(0.25);
    expect(barsApart('limited', 0.5)).toBe(0.2);
  });
  it('gives vc in tension, past the hinge and for limited ductility', () => {
    const at = { fc: 25, rhoEf: 0.005, aggregate: 20 }, vb = 0.6;
    expect(columnVc(full, { ...at, nu: -0.05 }, false)).toBeCloseTo(vb * 0.4, 9);
    expect(columnVc(full, { ...at, nu: -0.2 }, false)).toBe(0);
    expect(columnVc(full, { ...at, nu: 0.5 }, false)).toBeCloseTo(vb * 1.9, 9);
    expect(columnVc(limited, { ...at, nu: 0.1 }, true)).toBeCloseTo(vb * 0.5, 9);
    expect(columnVc(limited, { ...at, nu: -0.2 }, true)).toBe(0);
    expect(columnVc({ edition: '2005', ductility: 'limited' }, { ...at, nu: 0.04 }, true)).toBeCloseTo(vb * 0.8, 9);
    expect(columnVc({ edition: '2005', ductility: 'limited' }, { ...at, nu: -0.05 }, true)).toBeCloseTo(vb * 0.2, 9);
  });
  it('spaces the shear hoops as a beam where the force is small', () => {
    const beam = { value: 0.2, text: 'd/2' };
    expect(columnShearSpacing(0.1, 0.5, beam)).toBe(beam);
    expect(columnShearSpacing(0.2, 0.5, beam).value).toBeCloseTo(0.375, 9);
  });
});

describe('joints', () => {
  it('takes the columns off what the bars push', () => {
    const vcol = columnShearAt(1600, 3.2, 4.5);
    expect(vcol).toBeCloseTo(415.6, 1);
    expect(jointShear103(420, 23.6, vcol)).toBeCloseTo(1.4 * 420 * 23.6 * 0.1 - vcol, 9);
    expect(hingedJointShear(500, 700, 0.6, 400)).toBeCloseTo(1600, 9);
  });
  it('limits by the frame in 2021 and by the concrete in 2005', () => {
    expect(jointStressMost('2021', 30, 'plane')).toBeCloseTo(7.5, 9);
    expect(jointStressMost('2021', 60, 'space')).toBeCloseTo(10, 9);
    expect(jointStressMost('2005', 40, 'plane')).toBeCloseTo(5.2, 9);
    expect(jointStressMost('2005', 48, 'plane')).toBe(6);
  });
  it('narrows for an eccentric beam and for a wide one', () => {
    expect(jointWidth(0.6, 0.6, 0.2, 0.2)).toBeCloseTo(0.35, 9);
    expect(jointWidth(0.3, 0.6, 0.8)).toBeCloseTo(0.6, 9);
  });
});

describe('settings', () => {
  it('reads what is stored and drops what is not well formed', () => {
    expect(migrate103(undefined)).toBeUndefined();
    expect(migrate103({ edition: '1991', ductility: 'limited', r: 0.5, t1: 0.8 })).toEqual({ ...DEFAULT_103, ductility: 'limited', t1: 0.8 });
    expect(migrate103({ edition: '2005', mechanism: 'storey', r: 5, t1: 'x' })).toEqual({ edition: '2005', ductility: 'full', mechanism: 'storey', r: 5 });
  });
  it('names the articles of the edition and of chapter 7', () => {
    expect(clauses103(full).column.ash).toBe('2.3.7.1 (a)');
    expect(clauses103(full5).column.ash).toBe('2.3.9.1 (b)');
    expect(clauses103(limited).beam.vc).toBe('7.3.2.6.3');
    expect(clauses103(limited).joint.most).toBe('2.4.3');
  });
});
