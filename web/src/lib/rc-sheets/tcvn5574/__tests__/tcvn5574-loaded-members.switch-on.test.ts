import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import { barArea, faceLayout, groupsArea, minClearSpacing, setBeamAggregate } from '../../bars';
import type { BeamDemand, SectionEnv } from '../../beam-row';
import { columnArea, type ColumnDemand } from '../../column-row';
import { makeFmt } from '../../format';
import type { BeamAdopted } from '../../types';
import { tcvnMat } from '../basis';
import { clearFits, TOP_CLEAR } from '../beam-actions';
import { barsAround } from '../beam-report';
import { phiNOf, phiNWithBars, shearState, vrOf } from '../shear';
import { tcvn5574Rules } from '..';

const f = makeFmt('.');
const failing = (r: { verifications: Array<{ ok: boolean; label: string }> }) => r.verifications.filter((v) => !v.ok).map((v) => v.label);
const B30 = tcvnMat({ fc: 30, fy: 400 }, true);

describe('shear of a loaded column (8.1.3, SP 63.13330 8.1.34)', () => {
  it('σ on b·h + α·As with α = Es·0.002/Rb, by hand', () => {
    const as = 16 * barArea(20) * 1e-4, sigma = 3.963 / (0.25 + (400 / B30.rb) * as);
    expect(B30.rb).toBeCloseTo(17 * 0.9 * 0.85, 9);
    expect(phiNWithBars(B30, 3963, 0.25, as)).toBeCloseTo(2.5 * (1 - sigma / B30.rb), 9);
    expect(phiNOf(B30, 3963 / 250)).toBe(0);
    expect(shearState(B30, 0.5, 0.5, 0.45, 112, 3963).phiN).toBe(0);
    expect(shearState(B30, 0.5, 0.5, 0.45, 112, 3963, as).phiN).toBeCloseTo(0.615, 2);
  });

  it('more load never gives more, more bars never give less, and no bars leave the section as it was', () => {
    fc.assert(fc.property(fc.double({ min: 0, max: 6000, noNaN: true }), fc.double({ min: 0, max: 2000, noNaN: true }), fc.double({ min: 1e-4, max: 0.01, noNaN: true }), fc.double({ min: 0, max: 0.005, noNaN: true }), (n, more, as, extra) => {
      const phi = (nd: number, bars: number) => shearState(B30, 0.5, 0.5, 0.45, 100, nd, bars).phiN;
      expect(phi(n + more, as)).toBeLessThanOrEqual(phi(n, as) + 1e-9);
      expect(phi(n, as + extra)).toBeGreaterThanOrEqual(phi(n, as) - 1e-9);
      expect(phi(-n, as)).toBe(phi(-n, 0));
      expect(phi(n, as)).toBeLessThanOrEqual(1);
    }), { numRuns: 200, seed: 11 });
  });

  it('a column past Rb on its gross section is proposed with bars that carry its load and its shear', () => {
    const d: ColumnDemand = { key: 'column:1:0', name: 'C7', b: 0.5, h: 0.5, length: 3.4, lu: 2.8, psiTop: 1, psiBot: 1, cases: [{ combo: 'U', pu: 3963, mxTop: 5, mxBot: -5, myTop: 60, myBot: -60, vx: 112, vy: 2 }] };
    const r = tcvn5574Rules.columnRow(d, { mat: { fc: 30, fy: 400 }, cover: 0.03, tieDia: 8, diameters: [12, 16, 20, 25] }, undefined, f);
    expect(failing(r)).toEqual([]);
    const a = r.adopted, sh = shearState(B30, 0.5, 0.5, 0.5 - 0.03 - a.tieDia / 1000 - a.corner / 2000, 112, 3963, columnArea(a) * 1e-4);
    expect(vrOf(B30, 0.5, sh, { dia: a.tieDia, legs: 2, spacing: a.tieSpacing })).toBeGreaterThanOrEqual(112);
  });
});

describe('beams under torsion and bending together', () => {
  const env = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
  const L = 5, column = { kind: 'column' as const, half: 0.25 }, post = { b: 0.5, h: 0.5 };
  const beam: BeamDemand = {
    key: 'beam:18:2', name: 'V18-3', length: L, b: 0.3, h: 0.65, start: env(0, 0, 7), span: env(2.5, 48, 0), end: env(L, 0, 36),
    negAny: { value: 36 }, nNegAny: 0, vu: { value: 47 }, nAtV: 0, tu: { value: 15.7 },
    combos: [{ combo: 'U', mStart: -7, mSpan: 48, mEnd: -36, mPos: 48, mNeg: 36, xPos: 2.5, xNeg: L, nStart: 0, nSpan: 0, nEnd: 0, v: 47, nV: 0, t: 15.7 }],
    env: [], line: { group: 1, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'V18' },
    ends: { start: column, end: column }, posts: { start: post, end: post }, supportHalf: { start: 0.25, end: 0.25 },
  } as never;

  it('are held with bars along the span, not with stirrups past what the shear asks', () => {
    const r = tcvn5574Rules.beamRow(beam, { mat: { fc: 25, fy: 400 }, cover: 0.03, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' }, undefined, f);
    expect(failing(r)).toEqual([]);
    expect(r.req.twist).toBeDefined();
    expect(r.adopted.stirrups.legs).toBe(2);
    expect(r.adopted.stirrups.dia).toBe(8);
  });

  it('a peak between two sections reads the bars each side of it', () => {
    const run = { count: 3, dia: 10 }, both = [run, { count: 3, dia: 10 }], at = (bottom: typeof both) => ({ top: [run], bottom });
    const a: BeamAdopted = { bottom: [run], top: [run], stirrups: { dia: 8, legs: 2, spacing: 0.2 }, at: { start: at([run]), span: at(both), end: at([run]) }, stations: [{ x: 3.4, ...at(both) }, { x: 4.4, ...at([run]) }] };
    const least = (x: number) => Math.min(...barsAround(beam, a, x, 'end').map((b) => groupsArea(b.bottom)));
    expect(least(3)).toBeCloseTo(6 * barArea(10), 9);
    expect(least(4)).toBeCloseTo(3 * barArea(10), 9);
    expect(barsAround(beam, { ...a, stations: undefined }, 3, 'end')).toEqual([at([run])]);
    expect(barsAround(beam, a, undefined, 'span')).toEqual([at(both)]);
  });
});

describe('clear spacing of the top bars (10.3.2)', () => {
  afterEach(() => setBeamAggregate(19));

  it('a face laid out for the code keeps 30 mm between its bars, row by row', () => {
    setBeamAggregate(19, 4 / 3, TOP_CLEAR);
    expect([minClearSpacing(16), minClearSpacing(32)]).toEqual([0.03, 0.032]);
    for (const n of [3, 4, 5, 6, 8]) for (const b of [0.25, 0.3, 0.35]) {
      const groups = [{ count: 3, dia: 10 }, { count: n, dia: 16 }], l = faceLayout(groups, b, 0.025, 8);
      expect(l.fits).toBe(true);
      expect(Math.min(...l.clear)).toBeGreaterThanOrEqual(TOP_CLEAR - 1e-6);
      expect(clearFits(groups, b, 0.025, 8, true)).toBe(true);
    }
    setBeamAggregate(19);
    expect(minClearSpacing(16)).toBeCloseTo((4 / 3) * 0.019, 12);
  });
});
