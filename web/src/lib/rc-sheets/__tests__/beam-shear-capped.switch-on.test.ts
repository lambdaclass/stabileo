import { describe, it, expect } from 'vitest';
import { beamRow, type BeamDemand, type SectionEnv } from '../beam-row';
import { makeFmt } from '../format';

const f = makeFmt('.');
const env = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U1', x } }, neg: { value: neg, source: { combo: 'U1', x } }, nPos: 0, nNeg: 0 });
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.03, stirrupDia: 8, diameters: [8, 10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const at = (x: number, m: number, v: number, t: number) => ({ x, m, n: 0, v, t, shear: true });
const u1 = {
  combo: 'U1', mStart: 173.3, mSpan: 173.3, mEnd: -33.9, mPos: 173.3, mNeg: 33.9, nStart: 0, nSpan: 0, nEnd: 0, v: 311, nV: 0, t: 0.7,
  stations: [at(0, 173.3, 311, 0.7), at(4.5, -33.9, 311, 0.7)],
};
const gradeU1 = {
  combo: 'U1', mStart: -64.5, mSpan: 217.7, mEnd: 217.7, mPos: 217.7, mNeg: 64.5, nStart: 0, nSpan: 0, nEnd: 0, v: 411.9, nV: 0, t: 2.3,
  stations: [at(0, -64.5, 411.9, 2.3), at(2.25, 217.7, 411.9, 2.3), at(4.5, 217.7, 411.9, 2.3)],
};
const grade: BeamDemand = {
  key: 'beam:60:3', name: 'V4-4', length: 4.5, b: 0.2, h: 0.6,
  start: env(0, 0, 64.5), span: env(2.25, 217.7, 0), end: env(4.5, 217.7, 0),
  negAny: { value: 64.5 }, nNegAny: 0, vu: { value: 411.9 }, nAtV: 0, tu: { value: 2.3 }, combos: [gradeU1],
};

describe('a beam whose shear the section cannot carry', () => {
  it('fails shear alone, with no more stirrup legs than bars to hold them', () => {
    const r = beamRow(grade, ctx, undefined, f);
    expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual(['rcSheets.v.shear', 'rcSheets.v.everyCombo']);
    expect(r.combos.rows.map((x) => [x.combo, x.ok])).toEqual([['U1', false]]);
    expect(r.proposed.stirrups.legs).toBeLessThanOrEqual(Math.max(2, r.proposed.bottom[0]!.count));
  });

  it('with chapter 18, leaves the capacity shear to a larger section rather than to more legs', () => {
    const r = beamRow({ ...grade, vu: { value: 300 } }, { ...ctx, seismic: { overstrength: 1.25 } }, undefined, f);
    expect(r.proposed.stirrups.legs).toBeLessThanOrEqual(Math.max(2, r.proposed.bottom[0]!.count));
  });

  it('with chapter 18, adds no bottom bars to a face §18.6.3.2 finds full, which would only raise Ve', () => {
    const d: BeamDemand = {
      key: 'beam:62:6', name: 'V6-7', length: 4.5, b: 0.2, h: 0.6,
      start: env(0, 173.3, 0), span: env(0, 173.3, 0), end: env(4.5, 0, 33.9),
      negAny: { value: 33.9 }, nNegAny: 0, vu: { value: 311 }, nAtV: 0, tu: { value: 0.7 }, combos: [u1],
    };
    const seismic = { ...ctx, seismic: { overstrength: 1.25 } };
    const narrow = beamRow(d, seismic, undefined, f);
    expect(narrow.proposed.bottom).toEqual([{ count: 2, dia: 25 }]);
    expect(narrow.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual(['rcSheets.v.seisBeamVe']);
    expect(beamRow({ ...d, b: 0.3 }, seismic, undefined, f).status).not.toBe('fail');
  });

  it('takes the legs Table 9.7.6.2.2 asks across the width, each held by a bottom bar of the same area in all', () => {
    const d: BeamDemand = {
      key: 'beam:62:6', name: 'V6-7', length: 4.5, b: 0.3, h: 0.6,
      start: env(0, 173.3, 0), span: env(0, 173.3, 0), end: env(4.5, 0, 33.9),
      negAny: { value: 33.9 }, nNegAny: 0, vu: { value: 311 }, nAtV: 0, tu: { value: 0.7 }, combos: [u1],
    };
    const r = beamRow(d, { ...ctx, seismic: { overstrength: 1.25 } }, undefined, f);
    expect(r.proposed.stirrups.legs).toBe(3);
    expect(r.proposed.bottom[0]!.count).toBeGreaterThanOrEqual(3);
    expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([]);
  });
});
