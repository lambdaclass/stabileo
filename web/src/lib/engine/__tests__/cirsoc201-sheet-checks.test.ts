import { expect, it } from 'vitest';
import { checkShear, checkSheetShear, checkSheetTorsion, checkTorsion } from '../codes/argentina/cirsoc201';
import { declaredTestDemands } from './helpers/declared-demands';

const beam = { b: 0.3, h: 0.6, fc: 25, fy: 420, cover: 0.025, stirrupDia: 8 };

it.each([0, 100, 800])('retains every shear field at Vu = %s, including spacing refusals', vu => {
  const opts = { edition: '2025' as const, effectiveDepth: 0.54, AsTensionCm2: 12, primaryBeamSpacing: true };
  for (const cage of [undefined, { legs: 2, spacing: 0.15 }, { legs: 1, spacing: 0.5 }]) {
    const { steps, ...fields } = checkShear(beam, vu, 0, opts, cage);
    expect(checkSheetShear(beam, vu, 0, opts, cage)).toStrictEqual(fields);
    expect(steps[0]).toBe(`Vu = ${vu.toFixed(2)} kN`);
    if (cage?.legs === 1) {
      expect(fields.refusal).toBe('diag.rcShearLegs');
      expect(steps.some(step => step.includes('9.7.6.2.2'))).toBe(true);
    }
  }
});

it.each([0, 6, 100])('retains every torsion field at Tu = %s, including combined shear checks', torsion => {
  const demand = declaredTestDemands([{ comboId: 1, comboName: 'U1', forces: {
    t: 0, x: 0, n: 20, my: 0, mz: 0, vy: 50, vz: 0, torsion,
  } }])[0]!.section('Mz');
  for (const evidence of [undefined, { evaluatedShear: { primary: { phiVc: 90, d: 0.54 } } }]) {
    const { steps, ...fields } = checkTorsion(beam, demand, '2025', undefined, evidence, 0.54);
    expect(checkSheetTorsion(beam, demand, '2025', undefined, evidence, 0.54)).toStrictEqual(fields);
    expect(steps[0]).toBe(`Tu = ${torsion.toFixed(3)} kN·m`);
    if (fields.refusal) expect(steps.at(-1)).toBe(fields.refusal);
  }
});
