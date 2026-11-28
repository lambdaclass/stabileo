import { expect, it } from 'vitest';
import { reinforcementSheets } from '../../../../features';
import { ec2ColumnSolve, sectionResistance } from '../ec2-column';
import { ec2Material, EC2_RECOMMENDED, EC2_UK } from '../ec2-params';

it.skip.each([EC2_RECOMMENDED, EC2_UK])('known wrong result: #2670 balances concrete only where present for $code columns', params => {
  const material = ec2Material(30, 500, params);
  const concrete = params.alphaCC * 30 / 1.5 * 1000;
  const fy = 500 / 1.15 * 1000;
  const near = reinforcementSheets() ? 0.0015 : 0.001;
  const far = 0.002 - near;
  const steelNear = near * fy;
  const steelFar = -far * (0.36 - 0.25) / 0.25 * 0.0035 * 200000 * 1000;
  const n = concrete * (0.4 * 0.2 - near) + steelNear + steelFar;
  const moment = concrete * (0.4 * 0.2 * 0.1 - near * 0.16) + (steelNear - steelFar) * 0.16;
  const bars = [{ at: 0.16, as: near }, { at: -0.16, as: far }];
  const section = { b: 0.4, h: 0.4, d2: 0.04, as: 0.002, ...(reinforcementSheets() ? { bars } : {}) };
  const response = sectionResistance(0.25, section, material, 200000);
  expect(response.n).toBeCloseTo(n, 8);
  expect(response.m).toBeCloseTo(moment, 8);
  const col = ec2ColumnSolve({ planes: [{ ...section, l0: 1, phiEf: 0 }], cover: 0.025, linkDia: 5, barDia: 20,
    fck: 30, fyk: 500, params, braced: true, provided: { asTotal: 0.002, d2: 0.04 }, demands: [{ N: n, planes: [{ M: moment }] }] });
  expect(col.governing.planes[0]?.MRd).toBeCloseTo(moment, 8);
});

it.skip.each([0.1249, 0.125, 0.1251])('known wrong result: #2670 subtracts only bar layers within the block at depth parameter %s', x => {
  const mat = ec2Material(30, 500, EC2_RECOMMENDED);
  const area = 0.001;
  const plain = { b: 0.4, h: 0.4, d2: 0.1, as: 0 };
  const concrete = sectionResistance(x, plain, mat, 200000);
  expect(concrete.n).toBeCloseTo(20000 * 0.4 * 0.8 * x, 8);
  const top = Math.min(500 / 1.15, 200000 * 0.0035 * (x - 0.1) / x);
  const bottom = -500 / 1.15;
  const steel = area * 1000 * (top + bottom);
  const net = sectionResistance(x, { ...plain, as: 2 * area }, mat, 200000);
  expect(net.n - concrete.n).toBeCloseTo(steel - (x >= 0.125 ? area * 20000 : 0), 8);
});
