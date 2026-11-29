import { describe, it, expect } from 'vitest';
import type { WallDemand } from '../wall-row';
import { wallDetail, WallTieUnavailable } from '../wall-detail';
import { ec2Rules } from '../ec2';
import { makeFmt } from '../format';
import type { WallAdopted } from '../types';

const fmt = makeFmt('.');
const adopted: WallAdopted = { vertical: { diameter: 10, spacing: 0.2 }, horizontal: { diameter: 10, spacing: 0.2 }, curtains: 2, boundary: { count: 8, diameter: 25 } };
const demand: WallDemand = { key: 'wall:1:0', name: 'M1', length: 3, height: 3, thickness: 0.2, combos: [{ combo: 'U', pu: 600, mu: 300, vu: 50, muV: 0, muH: 0 }] };
const row = (tieDiameters: number[]) => ec2Rules.wallRow(demand, { mat: { fc: 25, fy: 500 }, cover: 0.025, barDia: 10, diameters: [10, 12, 16, 25], tieDiameters } as never, adopted, fmt);

describe('#2670 an EC2 wall whose boundary links the tie list cannot supply fails', () => {
  it.skip('known wrong result: #2670 links of Ø25 boundary bars need max(6, 25/4) mm, which a list of Ø6 lacks', () => {
    expect(() => wallDetail(row([6]), 'en1992-1-1')).toThrow(WallTieUnavailable);
    const r = row([6]);
    expect(r.verifications.find((v) => v.label === 'rcSheets.v.tieList')).toMatchObject({ ok: false, demand: '≥ Ø6.25' });
    expect(r.status).toBe('fail');
  });

  it('draws Ø8 links and reports no missing tie when the list has Ø8', () => {
    const r = row([6, 8]);
    expect(r.verifications.some((v) => v.label === 'rcSheets.v.tieList')).toBe(false);
    expect(wallDetail(r, 'en1992-1-1').boundary?.ties?.dia).toBe(8);
  });
});
