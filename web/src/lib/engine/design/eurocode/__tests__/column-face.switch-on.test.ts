import { expect, it } from 'vitest';
import { ec2ColumnSolve, type Ec2ColumnDemand } from '../ec2-column';
import { EC2_RECOMMENDED } from '../ec2-params';

function read(demands: Ec2ColumnDemand[], mirror = false, biaxial = false) {
  const direction = mirror ? -1 : 1;
  const bars = [{ at: direction * 0.16, as: 0.0005 }, { at: -direction * 0.16, as: 0.003 }];
  const plane = { b: 0.4, h: 0.4, l0: 1, phiEf: 0, bars };
  return ec2ColumnSolve({ planes: biaxial ? [plane, plane] : [plane], cover: 0.025, linkDia: 5, barDia: 20,
    fck: 30, fyk: 500, params: EC2_RECOMMENDED, braced: true, provided: { asTotal: 0.0035, d2: 0.04 }, demands }).governing;
}

it.skip.each([false, true])('known wrong result: #2670 resolves both EC2 compressed faces with reflected cage %s', mirror => {
  const sign = mirror ? -1 : 1;
  const strong = read([{ N: 0, planes: [{ M: sign * 100 }] }], mirror);
  const weak = read([{ N: 0, planes: [{ M: -sign * 100 }] }], mirror);
  expect(strong.planes[0]?.MRd).toBeCloseTo(386.062465, 5);
  expect(weak.planes[0]?.MRd).toBeCloseTo(75.675072, 5);
  expect(strong.u).toBeLessThan(1);
  expect(weak.u).toBeGreaterThan(1);
});

it.skip.each([false, true])('known wrong result: #2670 retains a smaller reversed moment at an end or station (interior %s)', interior => {
  const ends: [number, number] = interior ? [200, 200] : [200, -100];
  const demands = [200, -100].map(M => ({ N: 0, planes: [{ M, ends }] }));
  const worst = read(demands);
  expect(worst.u).toBeCloseTo(100 / 75.675072, 7);
  expect(worst.planes[0]?.MEd).toBe(100);
});

it.skip('known wrong result: #2670 selects the compressed face independently in each EC2 bending plane', () => {
  const combined = read([{ N: 0, planes: [{ M: 100 }, { M: -100 }] }], false, true);
  expect(combined.biaxial).toBe(true);
  expect(combined.u).toBeCloseTo(100 / 386.062465 + 100 / 75.675072, 7);
});
