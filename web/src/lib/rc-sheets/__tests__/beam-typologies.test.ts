import { describe, it, expect } from 'vitest';
import type { BeamDemand, SectionEnv } from '../beam-row';
import { makeFmt } from '../format';
import { ts500Rules } from '../ts500';
import { legsAcross } from '../ts500/beam';
import { beamDimensionLimits } from '../seismic';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const env = (x: number, pos: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: 0 }, nPos: 0, nNeg: 0 });
const L = 5;
const flat = (b: number, h: number): BeamDemand => ({
  key: 'beam:1:0', name: 'VP1', length: L, b, h,
  start: env(0, 0), span: env(L / 2, 60), end: env(L, 0),
  negAny: { value: 0 }, nNegAny: 0, vu: { value: 120 }, nAtV: 0, tu: { value: 0 },
  combos: [{ combo: 'U', mStart: 0, mSpan: 60, mEnd: 0, mPos: 60, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: 120, nV: 0, t: 0 }],
  env: Array.from({ length: 33 }, (_, i) => { const x = (i / 32) * L; return { x, pos: 60 * (1 - (2 * x / L - 1) ** 2), neg: 0, v: 120 * Math.abs(1 - 2 * x / L) }; }),
  line: { group: 1, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'VP' },
});

describe('a flat beam', () => {
  it('under TS 500 takes stirrups with legs no farther apart than its depth, as ACI 318-19 §9.7.6.2.2 asks', () => {
    expect(legsAcross(0.8, 0.025, 8, 0.22)).toBe(5);
    expect(legsAcross(0.3, 0.025, 8, 0.45)).toBe(2);
    const r = ts500Rules.beamRow(flat(0.8, 0.25), ctx, undefined, f);
    const line = r.verifications.find((v) => v.label === 'rcSheets.v.stirrupLegs')!;
    expect(line.clause).toContain('ACI 318-19 §9.7.6.2.2');
    expect(r.adopted.stirrups.legs).toBeGreaterThanOrEqual(r.req.legs);
    expect(r.req.legs).toBeGreaterThanOrEqual(4);
    expect(line.ok).toBe(true);
    const two = ts500Rules.beamRow(flat(0.8, 0.25), ctx, { ...r.adopted, stirrups: { ...r.adopted.stirrups, legs: 2 } }, f);
    expect(two.verifications.find((v) => v.label === 'rcSheets.v.stirrupLegs')!.ok).toBe(false);
    expect(two.status).toBe('fail');
  });

  it('in a special moment frame stands out past its columns no more than min(c2; 0.75·c1) each side, and is no narrower than min(0.3h; 250 mm)', () => {
    const at = (b: number, h: number, ln = 5) => beamDimensionLimits({ b, h, ends: { start: { kind: 'column', half: 0.2 }, end: { kind: 'column', half: 0.2 } }, posts: { start: { b: 0.4, h: 0.4 }, end: { b: 0.4, h: 0.4 } } }, ln, h - 0.05);
    expect(at(0.8, 0.3).bMax).toBeCloseTo(0.4 + 2 * 0.3, 9);
    expect(at(1, 0.3).ok).toBe(true);
    expect(at(1.1, 0.3).ok).toBe(false);
    expect(at(0.15, 0.6).ok, '0.15 < min(0.18; 0.25)').toBe(false);
    expect(at(0.3, 0.6, 2).ok, 'ln < 4d').toBe(false);
    expect(beamDimensionLimits({ b: 2, h: 0.3 }, 5, 0.25).bMax, 'no column at its ends: nothing to stand out past').toBe(Infinity);
  });
});
