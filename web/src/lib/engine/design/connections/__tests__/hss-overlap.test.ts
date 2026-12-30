import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { cirsoc302TrussRows } from '../cirsoc302-truss';
import { gapAndEccentricity, overlapOf } from '../hss-overlap';
import { hssTrussRows, type HssTrussInput } from '../hss-truss';

/** Expected values: the expressions of Tablas 9.4.2 and 9.4.9 evaluated apart, in the text's cm, MPa and kN. */
const steel = { Fy: 250, Fu: 400 };
const square = (B: number, t: number, P: number, theta = 45) => ({ B, H: B, t, ...steel, theta, P });
const rect = (e: number): HssTrussInput => ({ joint: 'K', shape: 'rect', chord: { B: 150, H: 150, t: 8, ...steel }, e, branches: [square(100, 5, -120), square(100, 6, 120)] });
const round = (e: number): HssTrussInput => ({ joint: 'K', shape: 'round', chord: { D: 219.1, t: 8, ...steel }, e, branches: [-120, 120].map((P) => ({ D: 114.3, t: 6, ...steel, theta: 45, P })) });
const keyed = (i: HssTrussInput, rows = cirsoc302TrussRows(i)) => rows.slice(1).map((r) => [r.titleKey!.replace('check.hss.', ''), r.clause!, r.capacity!] as const);

describe('overlapped K joints', () => {
  it('rectangular: the three ranges of the overlap, and the branch below at the same efficiency', () => {
    for (const [e, ov, clause, over, under] of [[-30, 36.36, '9.4.34', 342.274, 406.4053], [-45, 57.574, '9.4.35', 400.5833, 475.64], [-69, 91.515, '9.4.36', 418, 496.32]] as const) {
      expect(overlapOf(rect(e))!.ratio).toBeCloseTo(ov, 2);
      const rows = keyed(rect(e));
      expect(rows.map((r) => r[0])).toEqual(['branchYield', 'overlapped']);
      expect(rows[0]![1]).toContain(clause);
      expect(rows[0]![2]).toBeCloseTo(over, 2);
      expect(rows[1]![2]).toBeCloseTo(under, 2);
    }
  });

  it('round: g = −q in kg and the mean of both diameters; no punching', () => {
    const rows = keyed(round(-60));
    expect(rows.map((r) => r[0])).toEqual(['plastification', 'plastification']);
    for (const r of rows) expect(r[2]).toBeCloseTo(400.8973, 2);
  });

  it('AISC 360 chapter K gives the rectangular pair the same strengths', () => {
    expect(keyed(rect(-45), hssTrussRows(rect(-45))).map((r) => r[2])).toEqual(keyed(rect(-45)).map((r) => r[2]));
  });

  it('a chord wider than deep has its shear checked', () => {
    const i = { ...rect(-45), chord: { B: 200, H: 150, t: 10, ...steel } };
    expect(keyed(i).map((r) => r[0])).toContain('chordShear');
  });

  it('an overlap under 25 %, a branch far narrower than the other, and a sharp angle between them give no strength', () => {
    const only = (i: HssTrussInput, text: string) => {
      const rows = cirsoc302TrussRows(i);
      expect(rows.map((r) => r.status)).toEqual(['unsupported']);
      expect(rows[0]!.derivation!.join(' ')).toContain(text);
    };
    only(rect(-15), '25 % ≤ λov');
    only({ ...rect(-45), branches: [square(60, 5, -120), square(100, 6, 120)] }, 'Bbi/Bbj = 0.6');
    only({ ...rect(0), gap: 60, branches: [square(100, 5, -120, 80), square(100, 6, 120, 80)] }, '180° − θ1 − θ2 = 20°');
  });
});

describe('properties of the K joints', () => {
  const joint = fc.record({ B: fc.double({ min: 80, max: 300, noNaN: true }), a: fc.double({ min: 30, max: 75, noNaN: true }), b: fc.double({ min: 30, max: 75, noNaN: true }), e: fc.double({ min: -0.55, max: 0.25, noNaN: true }), w: fc.double({ min: 0.4, max: 1, noNaN: true }), t: fc.double({ min: 3, max: 8, noNaN: true }), P: fc.double({ min: 1, max: 500, noNaN: true }) });
  const make = (v: { B: number; a: number; b: number; e: number; w: number; t: number; P: number }): HssTrussInput => ({ joint: 'K', shape: 'rect', chord: { B: v.B, H: v.B, t: v.t + 2, ...steel }, e: v.e * v.B, branches: [square(v.B * v.w, v.t, -v.P, v.a), square(v.B * v.w, v.t, v.P, v.b)] });
  const opts = { seed: 302, numRuns: 500 };

  it('the gap gives back the eccentricity it came from', () => {
    fc.assert(fc.property(joint, (v) => {
      const i = make(v), { gap } = gapAndEccentricity(i), { e: _e, ...bare } = i;
      expect(gapAndEccentricity({ ...bare, gap }).e).toBeCloseTo(i.e!, 6);
    }), opts);
  });

  it('naming the branches the other way round changes nothing', () => {
    fc.assert(fc.property(joint, (v) => {
      const i = make(v), rows = (x: HssTrussInput) => cirsoc302TrussRows(x).map((r) => `${r.titleKey} ${r.ratio} ${r.status}`).sort();
      expect(rows({ ...i, branches: [...i.branches].reverse() })).toEqual(rows(i));
    }), opts);
  });

  it('every row has a finite positive strength, or the joint has none and says why; the ratio grows with the force', () => {
    fc.assert(fc.property(joint, (v) => {
      for (const read of [cirsoc302TrussRows, hssTrussRows]) {
        const rows = read(make(v)), more = read(make({ ...v, P: v.P * 1.5 }));
        if (rows[0]!.status === 'unsupported') { expect(rows).toHaveLength(1); expect(rows[0]!.derivation!.length).toBeGreaterThan(0); continue; }
        expect(rows.length).toBeGreaterThan(1);
        rows.slice(1).forEach((r, n) => { expect(r.capacity!).toBeGreaterThan(0); expect(Number.isFinite(r.capacity!)).toBe(true); expect(more[n + 1]!.ratio!).toBeGreaterThanOrEqual(r.ratio!); });
      }
    }), opts);
  });
});
