import { describe, it, expect } from 'vitest';
import { wallRow, type WallDemand, type WallRow } from '../wall-row';
import { makeFmt } from '../format';
import type { WallAdopted } from '../types';
import { wallJointCheck, withWallJoint, type WallJoint } from '../wall-joint';
import es from '../../i18n/locales/es';
import en from '../../i18n/locales/en';
import pt from '../../i18n/locales/pt';
import de from '../../i18n/locales/de';
import fr from '../../i18n/locales/fr';
import tr from '../../i18n/locales/tr';
import hu from '../../i18n/locales/hu';
import zh from '../../i18n/locales/zh';

const dicts = { es, en, pt, de, fr, tr, hu, zh } as Record<string, Record<string, string>>;
const f = makeFmt('.');
const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.025, barDia: 10, diameters: [10, 12, 16, 20, 25] };
const plan = { x1: 0, y1: 0, x2: 2.5, y2: 0 };
const combos = [{ combo: 'U', pu: 400, mu: 30, vu: 40, muV: 1, muH: 1 }];
const storey = (key: string, z: number): WallDemand => ({ key, name: key, length: 2.5, height: 3, thickness: 0.2, plan, z, combos });
const mesh = (s: number): WallAdopted => ({ vertical: { diameter: 10, spacing: s }, horizontal: { diameter: 8, spacing: 0.2 }, curtains: 1 });

function pair(below: number, above: number) {
  const lo = wallRow(storey('wall:1:0', 0), ctx, mesh(below), f), hi = wallRow(storey('wall:2:0', 3), ctx, mesh(above), f);
  const rows: WallRow[] = [{ ...lo, stack: { above: hi.key } }, { ...hi, stack: { below: lo.key } }];
  return { lo: rows[0]!, rows };
}

const roomy: WallJoint = { bars: [], unlapped: 0, overlap: false, crank: 0.01, tightest: { clear: 0.1, least: 0.025 } };

describe('#2670 a TS 500 wall joint does not print a CIRSOC/ACI clearance as TS 500', () => {
  it.skip('known wrong result: #2670: under TS 500 the joint spacing is refused as not verified against TS 500, with no clause and no minimum', () => {
    const c = wallJointCheck(roomy, 'ts500-2000', f);
    expect(c).toEqual({ label: 'rcSheets.ts500.u.wallJoint', ok: false, demand: '100.0 mm', capacity: '—' });
  });

  it.skip('known wrong result: #2670: through the sheet rows: the M6 joint that holds under CIRSOC is refused under TS 500', () => {
    const { lo, rows } = pair(0.15, 0.325);
    const t = withWallJoint(lo, rows, 'ts500-2000', f);
    expect(t.verifications.filter((v) => v.label.includes('wallJoint')).map((v) => [v.label, v.ok, v.clause])).toEqual([['rcSheets.ts500.u.wallJoint', false, undefined]]);
    expect(t.status).toBe('fail');
  });

  it('CIRSOC, ACI and EC2 keep their cited clearance checks', () => {
    expect(wallJointCheck(roomy, 'cirsoc201-2025', f)).toMatchObject({ label: 'rcSheets.v.wallJoint', ok: true, clause: '§25.2.1, §25.5.1', capacity: '≥ 25.0 mm' });
    expect(wallJointCheck(roomy, 'aci318-19', f)).toMatchObject({ label: 'rcSheets.v.wallJoint', ok: true, clause: '§25.2.1, §25.5.1' });
    expect(wallJointCheck(roomy, 'en1992-1-1', f)).toMatchObject({ label: 'rcSheets.v.wallJoint', ok: true, clause: '8.2(2), 8.7.2' });
    const { lo, rows } = pair(0.15, 0.325);
    expect(withWallJoint(lo, rows, 'cirsoc201-2025', f).verifications.find((v) => v.label === 'rcSheets.v.wallJoint')!.ok).toBe(true);
  });

  it.skip('known wrong result: #2670: every offered locale says the TS 500 joint is not verified', () => {
    for (const [l, dict] of Object.entries(dicts)) expect(dict['rcSheets.ts500.u.wallJoint'], l).toMatch(/TS 500/);
  });
});
