import { expect, it } from 'vitest';
import { ec2FlexuralSteel } from '../ec2-beam';
import { EC2_RECOMMENDED, EC2_UK } from '../ec2-params';

it.skip.each([
  [EC2_RECOMMENDED, 90, 0.34, true], [EC2_RECOMMENDED, 90, 0.32, false],
  [EC2_UK, 55, 0.55, false], [EC2_UK, 55, 0.58, true],
] as const)('known wrong result: #2670 %o at C%s and x/d=%s needs compression steel: %s', (p, fc, ratio, needs) => {
  const b = 0.3, d = 0.55;
  const lambda = 0.8 - (fc - 50) / 400, eta = 1 - (fc - 50) / 200;
  const depth = lambda * d * ratio;
  const moment = b * depth * eta * (p.alphaCC * fc / 1.5) * 1000 * (d - depth / 2);
  expect(ec2FlexuralSteel(moment, b, d, 0.045, fc, 500, p).as2 > 0).toBe(needs);
});
