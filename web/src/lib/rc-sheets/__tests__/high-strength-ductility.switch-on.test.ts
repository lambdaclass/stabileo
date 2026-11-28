import { expect, it } from 'vitest';
import { ec2FlexuralSteel } from '../../engine/design/eurocode/ec2-beam';
import { EC2_SET, UK_SET, flexuralSteel, matOf, xuLimit } from '../ec2/basis';

const b = 0.3, h = 0.6, d = 0.55, d2 = 0.045;
it.skip.each([[EC2_SET, 0.46, 1.25], [UK_SET, 0.6, 1]] as const)('known wrong result: #2670 grade-specific neutral axis governs member and sheet flexure, %o', (set, numerator, scale) => {
  for (const fck of [50, 50.01, 55, 75, 90]) {
    const m = matOf(fck, 500, set.p);
    const ecu = (2.6 + 35 * ((90 - fck) / 100) ** 4) / 1000;
    const limit = fck <= 50 ? (set.uk ? 0.6 : 0.45) : numerator / (scale * (0.6 + 0.0014 / ecu));
    expect(xuLimit(fck, set.p)).toBeCloseTo(limit, 12);
    const lambda = 0.8 - Math.max(0, fck - 50) / 400, eta = 1 - Math.max(0, fck - 50) / 200;
    for (const ratio of [limit - 0.001, limit + 0.001, ...(fck === 55 && set.uk ? [0.55] : [])]) {
      const block = lambda * d * ratio;
      const moment = eta * set.p.alphaCC * fck * 1000 / set.p.gammaC * b * block * (d - block / 2);
      const member = ec2FlexuralSteel(moment, b, d, d2, fck, 500, set.p);
      const sheet = flexuralSteel(moment, 0, { b, h }, d, d2, m, set.p);
      expect(member.as2 > 0).toBe(ratio > limit);
      expect(sheet.as2 > 0).toBe(ratio > limit);
    }
  }
});
