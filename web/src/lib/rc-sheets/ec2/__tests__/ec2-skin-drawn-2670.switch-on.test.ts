import { describe, it, expect } from 'vitest';
import type { BeamComboForces, BeamDemand, SectionEnv } from '../../beam-row';
import { makeFmt } from '../../format';
import type { Serviceable } from '../../deflection';
import { EC2_SET, UK_SET } from '../basis';
import { makeBeamRow } from '../beam-row';
import es from '../../../i18n/locales/es';
import en from '../../../i18n/locales/en';
import pt from '../../../i18n/locales/pt';
import de from '../../../i18n/locales/de';
import fr from '../../../i18n/locales/fr';
import tr from '../../../i18n/locales/tr';
import hu from '../../../i18n/locales/hu';
import zh from '../../../i18n/locales/zh';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 500 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const env = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const beam = (h: number): BeamDemand => {
  const stations = [{ x: 0, m: 0, n: 0, v: 200, t: 0, shear: true }, { x: 4, m: 600, n: 0, v: 200, t: 0, shear: true }, { x: 8, m: 0, n: 0, v: 200, t: 0, shear: true }];
  const combo: BeamComboForces = { combo: 'U', stations, mStart: 0, mSpan: 600, mEnd: 0, mPos: 600, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: 200, nV: 0, t: 0 };
  const d: BeamDemand & Serviceable = {
    service: { dead: { k: 0, m: 400 }, live: { k: 0, m: 0 }, roof: { k: 0, m: 0 }, names: { dead: 'D', live: 'L', roof: 'Lr' } },
    key: 'beam:1:0', name: 'V1', length: 8, b: 0.4, h,
    start: env(0, 0, 0), span: env(4, 600, 0), end: env(8, 0, 0),
    negAny: { value: 0 }, nNegAny: 0, vu: { value: 200 }, nAtV: 0, tu: { value: 0 }, combos: [combo],
  };
  return d;
};
const labels = (r: { verifications: Array<{ label: string; ok: boolean }> }) => r.verifications.map((v) => [v.label, v.ok] as const);

describe('#2670 EC2 skin reinforcement the drawings and the schedule do not carry', () => {
  it.skip.each([['EN', EC2_SET], ['BS EN', UK_SET]] as const)('known wrong result: #2670: %s: a 1.2 m deep beam asks for skin bars and fails them as not on the drawings', (_n, set) => {
    const r = makeBeamRow(set)(beam(1.2), ctx, undefined, f);
    expect(r.req.skin).not.toBeNull();
    expect(labels(r)).toContainEqual(['rcSheets.ec2.u.skinNotDrawn', false]);
    expect(r.status).toBe('fail');
  });

  it.each([['EN', EC2_SET], ['BS EN', UK_SET]] as const)('%s: a 0.6 m deep beam needs no skin bars and has no such line (negative)', (_n, set) => {
    const r = makeBeamRow(set)(beam(0.6), ctx, undefined, f);
    expect(r.req.skin).toBeNull();
    expect(r.verifications.some((v) => v.label === 'rcSheets.ec2.u.skinNotDrawn')).toBe(false);
  });

  it.skip('known wrong result: #2670: the line reads in every offered locale', () => {
    for (const [l, dict] of Object.entries({ es, en, pt, de, fr, tr, hu, zh } as Record<string, Record<string, string>>)) expect(dict['rcSheets.ec2.u.skinNotDrawn'], l).toBeTruthy();
  });
});
