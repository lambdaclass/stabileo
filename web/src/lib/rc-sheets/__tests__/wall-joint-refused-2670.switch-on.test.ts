import { describe, it, expect } from 'vitest';
import type { WallDemand, WallRow } from '../wall-row';
import { wallDetail, WallTieUnavailable } from '../wall-detail';
import { withWallJoint } from '../wall-joint';
import { ec2Rules } from '../ec2';
import { makeFmt } from '../format';
import type { WallAdopted } from '../types';
import es from '../../i18n/locales/es';
import en from '../../i18n/locales/en';
import pt from '../../i18n/locales/pt';
import de from '../../i18n/locales/de';
import fr from '../../i18n/locales/fr';
import tr from '../../i18n/locales/tr';
import hu from '../../i18n/locales/hu';
import zh from '../../i18n/locales/zh';

const dicts = { es, en, pt, de, fr, tr, hu, zh } as Record<string, Record<string, string>>;

const fmt = makeFmt('.');
const plan = { x1: 0, y1: 0, x2: 3, y2: 0 };
const combos = [{ combo: 'U', pu: 600, mu: 300, vu: 20, muV: 0, muH: 0 }];
const demand = (key: string, z: number): WallDemand => ({ key, name: key, length: 3, height: 3, thickness: 0.2, plan, z, combos });
const adopted: WallAdopted = { vertical: { diameter: 10, spacing: 0.2 }, horizontal: { diameter: 10, spacing: 0.15 }, curtains: 2, boundary: { count: 8, diameter: 25 } };
const row = (key: string, z: number, tieDiameters: number[]) =>
  ec2Rules.wallRow(demand(key, z), { mat: { fc: 25, fy: 500 }, cover: 0.025, barDia: 10, diameters: [10, 12, 16, 25], tieDiameters } as never, adopted, fmt);

function stack(lowerTies: number[], upperTies: number[]): { lo: WallRow; hi: WallRow; rows: WallRow[] } {
  const lo = row('wall:1:0', 0, lowerTies), hi = row('wall:2:0', 3, upperTies);
  const rows: WallRow[] = [{ ...lo, stack: { above: hi.key } }, { ...hi, stack: { below: lo.key } }];
  return { lo: rows[0]!, hi: rows[1]!, rows };
}

const jointLines = (r: WallRow) => r.verifications.filter((v) => v.label.startsWith('rcSheets.v.wallJoint'));

describe('#2670 a wall whose joint cannot be built shows the joint check refused, never omitted', () => {
  it.skip('known wrong result: #2670: the storey above cannot draw its boundary links: the lower wall fails with the joint refused, naming that storey', () => {
    const { lo, rows } = stack([6, 8], [6]);
    expect(() => wallDetail(rows[1]!, 'en1992-1-1')).toThrow(WallTieUnavailable);
    expect(lo.status).not.toBe('fail');
    const r = withWallJoint(lo, rows, 'en1992-1-1', fmt);
    expect(jointLines(r)).toEqual([{ label: 'rcSheets.v.wallJointRefused', ok: false, demand: 'wall:2:0', capacity: '≥ Ø6.25' }]);
    expect(r.status).toBe('fail');
  });

  it.skip('known wrong result: #2670: the lower storey cannot draw its own links: its joint is refused too, naming itself', () => {
    const { lo, rows } = stack([6], [6, 8]);
    const r = withWallJoint(lo, rows, 'en1992-1-1', fmt);
    expect(jointLines(r)).toEqual([{ label: 'rcSheets.v.wallJointRefused', ok: false, demand: 'wall:1:0', capacity: '≥ Ø6.25' }]);
    expect(r.status).toBe('fail');
  });

  it('both storeys drawable: the joint is checked, not refused', () => {
    const { lo, rows } = stack([6, 8], [6, 8]);
    const r = withWallJoint(lo, rows, 'en1992-1-1', fmt);
    expect(jointLines(r).map((v) => v.label)).toEqual(['rcSheets.v.wallJoint']);
  });

  it.skip('known wrong result: #2670: every offered locale names the refusal', () => {
    for (const [l, dict] of Object.entries(dicts)) expect(dict['rcSheets.v.wallJointRefused'], l).toMatch(/\S/);
  });
});
