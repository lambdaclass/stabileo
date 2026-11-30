import { describe, it, expect } from 'vitest';
import type { BeamDemand, SectionEnv } from '../../beam-row';
import { faceLayout } from '../../bars';
import { makeFmt } from '../../format';
import { ts500Mat } from '../basis';
import { shearState, vrOf } from '../beam-shear';
import { ts500Rules } from '..';

const f = makeFmt('.');
const C25 = ts500Mat({ fc: 25, fy: 420 });
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const env = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const L = 6;
const demand = (neg: number): BeamDemand => {
  const m = (x: number) => 60 * (1 - (2 * x / L - 1) ** 2) - neg * (2 * x / L - 1) ** 2;
  const stations = Array.from({ length: 33 }, (_, i) => { const x = (i / 32) * L; return { x, pos: Math.max(0, m(x)), neg: Math.max(0, -m(x)), v: 150 * Math.abs(1 - 2 * x / L) }; });
  return {
    key: 'beam:1:0', name: 'K1', length: L, b: 0.3, h: 0.5,
    start: env(0, 0, neg), span: env(3, 60, 0), end: env(L, 0, neg),
    negAny: { value: neg }, nNegAny: 0, vu: { value: 150 }, nAtV: 0, tu: { value: 0 },
    combos: [{ combo: 'U', mStart: -neg, mSpan: 60, mEnd: -neg, mPos: 60, mNeg: neg, nStart: 0, nSpan: 0, nEnd: 0, v: 150, nV: 0, t: 0 }],
    env: stations, line: { group: 1, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'K' },
  };
};
const bottom = [{ count: 3, dia: 16 }];
const twoLayersTop = [{ count: 9, dia: 25 }];
const depthOf = (bars: { count: number; dia: number }[]) => 0.5 - faceLayout(bars, 0.3, ctx.cover, 8).centroidFromFace;

describe('TS 500 beam shear depth from the tension face', () => {
  it.skip('known wrong result: #2670 a hogging beam with two layers of top bars works its stirrups over the top bars\' depth', () => {
    const a = { bottom, top: twoLayersTop, stirrups: { dia: 8, legs: 2, spacing: 0.1 } };
    const dTop = depthOf(twoLayersTop);
    expect(dTop).toBeLessThan(depthOf(bottom) - 0.02);
    const r = ts500Rules.beamRow(demand(220), ctx, a, f);
    const shear = r.verifications.find((v) => v.label === 'rcSheets.v.shear')!;
    expect(shear.capacity).toBe(`${f(vrOf(C25, shearState(C25, 0.3, 0.5, dTop, 150, 0), a.stirrups))} kN`);
  });

  it.skip('known wrong result: #2670 a stirrup spacing between the two depths\' limits fails', () => {
    const dTop = depthOf(twoLayersTop), dBottom = depthOf(bottom);
    const s = Math.round(((dTop + dBottom) / 4) * 1000) / 1000;
    expect(s).toBeGreaterThan(dTop / 2);
    expect(s).toBeLessThan(dBottom / 2);
    const r = ts500Rules.beamRow(demand(220), ctx, { bottom, top: twoLayersTop, stirrups: { dia: 8, legs: 2, spacing: s } }, f);
    expect(r.verifications.find((v) => v.label === 'rcSheets.ts500.u.stirrupSpacing')!.ok).toBe(false);
  });

  it.skip('known wrong result: #2670 the row reports the spacing limit and stirrup need of its final evaluation', () => {
    const a = { bottom, top: twoLayersTop, stirrups: { dia: 8, legs: 4, spacing: 0.1 } };
    const r = ts500Rules.beamRow(demand(220), ctx, a, f);
    const sh = shearState(C25, 0.3, 0.5, depthOf(twoLayersTop), 150, 0);
    expect(r.req.sMax).toBeCloseTo(sh.sMax, 9);
    expect(r.req.legs).toBe(4);
    expect(r.req.stirrupPerLeg).toBeCloseTo(Math.max(sh.swReq, sh.swMin) / 4, 9);
  });

  it('a beam with no hogging keeps the bottom bars\' depth', () => {
    const top = [{ count: 9, dia: 25 }];
    const a = { bottom, top, stirrups: { dia: 8, legs: 2, spacing: 0.1 } };
    const r = ts500Rules.beamRow(demand(0), ctx, a, f);
    const shear = r.verifications.find((v) => v.label === 'rcSheets.v.shear')!;
    expect(shear.capacity).toBe(`${f(vrOf(C25, shearState(C25, 0.3, 0.5, depthOf(bottom), 150, 0), a.stirrups))} kN`);
  });
});
