import { expect, it } from 'vitest';
import { rulesFor } from '../codes';
import { withMissingForces, type SheetCode } from '../types';

const CODES: SheetCode[] = ['cirsoc201-2025', 'aci318-19', 'en1992-1-1', 'bs-en1992-1-1', 'ts500-2000', 'is456-2000', 'nbr6118-2023', 'tcvn5574-2018', 'nsr10-c-2010', 'ds60-2011', 'e060-2009', 'ntc-concreto-2023', 'bnbc2020-concrete', 'sni2847-2019', 'ce2021-concrete', 'ntc2018-concrete'];
const wall = (combos: Array<{ combo: string; pu: number; mu: number; vu: number; muV: number; muH: number }>) =>
  ({ key: 'wall:1', name: 'W', length: 3, height: 3, thickness: 0.2, combos });
const context = { mat: { fc: 25, fy: 420 }, cover: 0.03, barDia: 10, diameters: [8, 10, 12] };
const adopted = { vertical: { diameter: 10, spacing: 0.2 }, horizontal: { diameter: 10, spacing: 0.2 }, curtains: 2 as const };

it.each(CODES)('known wrong result: #2670 a %s wall that read no force combination is withheld, not passed', (code) => {
  const d = wall([]);
  const row = withMissingForces(rulesFor(code).wallRow(d as never, context as never, adopted as never, String), undefined, d.combos.length);
  expect(row.status).toBe('fail');
  expect(row.verifications[0]).toMatchObject({ label: 'rcSheets.v.noForceCombos', ok: false });
});

it.each(CODES)('a %s wall with one light combination read is not withheld for missing forces', (code) => {
  const d = wall([{ combo: 'U', pu: 50, mu: 1, vu: 1, muV: 0.5, muH: 0.5 }]);
  const row = withMissingForces(rulesFor(code).wallRow(d as never, context as never, adopted as never, String), undefined, d.combos.length);
  expect(row.verifications.some((v) => v.label === 'rcSheets.v.noForceCombos' || v.label === 'rcSheets.v.forcesMissing')).toBe(false);
  if (code === 'ce2021-concrete') {
    expect(row.verifications.filter((v) => !v.ok).map((v) => v.label), 'A19 9.6.3 asks 0.004 of horizontal steel for fyk 400, over the 0.0039 of this mesh').toEqual(['rcSheets.v.wallRhoT']);
    return;
  }
  expect(row.status, 'verified; NBR 6118 and TS 500 read the 10 mm mesh as generous against their lower minimums').toBe(code === 'nbr6118-2023' || code === 'ts500-2000' ? 'warn' : 'ok');
});

it('a row whose combinations were read but some are named missing still fails with them named', () => {
  const d = wall([{ combo: 'U1', pu: 50, mu: 1, vu: 1, muV: 0.5, muH: 0.5 }]);
  const row = withMissingForces(rulesFor('aci318-19').wallRow(d as never, context as never, adopted as never, String), ['U2'], d.combos.length);
  expect(row.status).toBe('fail');
  expect(row.verifications[0]).toMatchObject({ label: 'rcSheets.v.forcesMissing', ok: false, demand: 'U2' });
});
