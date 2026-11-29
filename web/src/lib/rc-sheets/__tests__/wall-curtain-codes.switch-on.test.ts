import { expect, it } from 'vitest';
import { REBAR_DB } from '../../engine/codes/argentina/cirsoc201';
import { ec2Rules, ukRules } from '../ec2';
import { EC2_SET, UK_SET, matOf, momentCapacity } from '../ec2/basis';
import { ts500Rules } from '../ts500';
import { ts500Mat } from '../ts500/basis';
import { stripCapacity } from '../ts500/section';

const demand = { key: 'wall:1', name: 'W', length: 3, height: 3, thickness: 0.15, combos: [{ combo: 'U', pu: 0, mu: 0, vu: 0, muV: 0, muH: 10 }] };
const context = { mat: { fc: 25, fy: 420 }, cover: 0.05, barDia: 8, diameters: [8, 10] };
const adopted = { vertical: { diameter: 20, spacing: 0.2 }, horizontal: { diameter: 20, spacing: 0.2 }, curtains: 1 as const };
const area = REBAR_DB.find(bar => bar.diameter === 20)!.area * 1e-4 / adopted.horizontal.spacing;

it.each(['EN', 'UK', 'TS'] as const)('known wrong result: #2670 %s strip capacity uses the smaller face-to-bar distance of the actual curtain', code => {
  const rules = code === 'TS' ? ts500Rules : code === 'UK' ? ukRules : ec2Rules;
  const set = code === 'UK' ? UK_SET : EC2_SET;
  const section = { b: 1, h: 0.15 };
  const capacity = code === 'TS'
    ? stripCapacity({ ...section, layers: [{ depth: 0.06, area }] }, ts500Mat(context.mat), 0)
    : Math.min(...[0.06, 0.09].map(y => momentCapacity(0, section, [{ y, area }], matOf(25, 420, set.p))!.mrd));
  const row = rules.wallRow(demand, context, adopted, String);
  expect(row.verifications.find(v => v.label === 'rcSheets.v.wallOut')?.ratio).toBeCloseTo(10 / capacity, 8);
});
