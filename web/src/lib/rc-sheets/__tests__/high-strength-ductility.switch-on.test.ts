import { expect, it } from 'vitest';
import { ec2FlexuralSteel } from '../../engine/design/eurocode/ec2-beam';
import { EC2_SET, UK_SET, flexuralSteel, matOf, xuLimit } from '../ec2/basis';

const b = 0.3, h = 0.6, d = 0.55, d2 = 0.045;
it.each([[EC2_SET, 0.46, 1.25], [UK_SET, 0.6, 1]] as const)('known wrong result: #2670 grade-specific neutral axis governs member and sheet flexure, %o', (set, numerator, scale) => {
  for (const fck of [50, 50.01, 55, 75, 90]) {
    const m = matOf(fck, 500, set.p);
    const ecu = (2.6 + 35 * ((90 - fck) / 100) ** 4) / 1000;
    const limit = fck <= 50 ? (set === UK_SET ? 0.6 : 0.45) : numerator / (scale * (0.6 + 0.0014 / ecu));
    expect(xuLimit(fck, set.p)).toBeCloseTo(limit, 12);
    const lambda = 0.8 - Math.max(0, fck - 50) / 400, eta = 1 - Math.max(0, fck - 50) / 200;
    for (const ratio of [limit - 0.001, limit + 0.001, ...(fck === 55 && set === UK_SET ? [0.55] : [])]) {
      const block = lambda * d * ratio;
      const moment = eta * set.p.alphaCC * fck * 1000 / set.p.gammaC * b * block * (d - block / 2);
      const member = ec2FlexuralSteel(moment, b, d, d2, fck, 500, set.p);
      const sheet = flexuralSteel(moment, 0, { b, h }, d, d2, m, set.p);
      expect(member.as2 > 0).toBe(ratio > limit);
      expect(sheet.as2 > 0).toBe(ratio > limit);
    }
  }
});

it.each([[UK_SET, 0.55, true], [UK_SET, 0.58, false], [EC2_SET, 0.34, true], [EC2_SET, 0.38, false]] as const)('the adopted C55 slab face at x/d=%s is checked at the same material strain', async (set, ratio, ductile) => {
  const { makeSlabRow } = await import('../ec2/slab-row');
  const { makeFmt } = await import('../format');
  const h = 0.2, dia = 20, cover = 0.025, depth = h - cover - dia / 2000;
  const strain = (2.6 + 35 * 0.35 ** 4) / 1000;
  const stress = Math.min(500 / 1.15, 200000 * strain * (1 - ratio) / ratio);
  const area = (1 - 5 / 200) * set.p.alphaCC * 55 / 1.5 * (0.8 - 5 / 400) * ratio * depth / stress;
  const active = { dia, spacing: Math.PI * (dia / 1000) ** 2 / (4 * area) };
  const blank = { dia: 0, spacing: 0 }, zero = { value: 0 };
  const row = makeSlabRow(set)({ key: 's', name: 'S', lx: 3, ly: 4, h, m: { bottomX: { value: 2 }, topX: zero, bottomY: zero, topY: zero } },
    { mat: { fc: 55, fy: 500 }, cover, diameters: [dia] }, { bottomX: active, bottomY: blank, topX: blank, topY: blank }, makeFmt('.'));
  expect(row.faces.bottomX.mu).toBe(2);
  expect(row.verifications.some(check => check.label === 'rcSheets.ec2.v.xd' && !check.ok)).toBe(!ductile);
});

it('identifies saved high-strength EC2 design inputs on members and shells only when the referenced material qualifies', async () => {
  const { modelFeatures } = await import('../../provenance/model-features');
  for (const code of ['ec2', 'ec2-uk', 'aci']) {
    const designData = { foreignCodes: { concrete: code } };
    for (const fc of [50, 55, 90]) {
      const fixture = { materials: [[1, { id: 1, name: 'H' + fc, fc }]] as Array<[number, { id: number; name: string; fc: number }]>, designData };
      for (const part of [{ elements: [[1, { id: 1, materialId: 1, nodeI: 1, nodeJ: 2 }] as const] },
        { quads: [[1, { id: 1, materialId: 1 }] as const] }, { plates: [[1, { id: 1, materialId: 1 }] as const] }]) {
        const snapshot = JSON.parse(JSON.stringify({ ...fixture, ...part }));
        expect(modelFeatures(snapshot).has('highStrengthEc2Flexure')).toBe(fc > 50 && code !== 'aci');
      }
      expect(modelFeatures(fixture).has('highStrengthEc2Flexure')).toBe(false);
    }
  }
});
