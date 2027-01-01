/**
 * A tension that pulls through the whole section reaches both faces: with little moment beside it,
 * the face bending relieves still needs its share, by the lever rule about the other face's bars.
 * Expected values by hand, 25×55 cm, cover 3 cm, Ø8 stirrups, φ·fy = 0,9 · 420 MPa.
 */
import { describe, it, expect } from 'vitest';
import { beamRow, type BeamDemand } from '../beam-row';
import { relievedFaceRatio } from '../pulled-through';
import type { BeamAdopted } from '../types';
import { fmt } from './fixtures/pulled-line';

const sec = { b: 0.25, h: 0.55, cover: 0.03, stirrupDia: 8 };
const bottom = [{ count: 4, dia: 16 }], top = [{ count: 2, dia: 10 }];
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.03, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };

describe('the face bending relieves, in a beam pulled through', () => {
  it('asks (260·0,229 − 20) / 0,461 = 85,8 kN of two Ø10, 1,57 cm² that hold 59,3', () => {
    expect(relievedFaceRatio(-260, 20, sec, bottom, top, 378)).toBeCloseTo(85.77 / (1.57 * 37.8), 3);
  });

  it('asks nothing once the moment alone unloads it, or without tension', () => {
    expect(relievedFaceRatio(-260, 260 * 0.229 + 0.1, sec, bottom, top, 378)).toBe(0);
    expect(relievedFaceRatio(50, 0, sec, bottom, top, 378)).toBe(0);
  });

  it('cannot hold without bars', () => {
    expect(relievedFaceRatio(-260, 20, sec, bottom, [], 378)).toBe(Infinity);
  });
});

type Load = { n: number; m: number; t: number };
function demandOf(loads: Load[]): BeamDemand {
  const L = 6, xs = [0, 1.5, 3, 4.5, 6], peak = loads.reduce((w, k) => (k.m > w.m ? k : w));
  const at = (x: number) => ({ x, pos: { value: peak.m }, neg: { value: 0 }, nPos: peak.n, nNeg: peak.n });
  const most = (f: (k: Load) => number) => Math.max(...loads.map(f));
  return {
    key: 'beam:1:0', name: 'V1', length: L, b: sec.b, h: sec.h, start: at(0), span: at(3), end: at(6), negAny: { value: 0 }, nNegAny: 0,
    vu: { value: 10 }, nAtV: Math.min(...loads.map((k) => k.n)), tu: { value: most((k) => k.t) },
    env: xs.map((x) => ({ x, pos: peak.m, neg: 0, v: 10, t: most((k) => k.t), nPos: peak.n, nNeg: peak.n })),
    combos: loads.map((k, i) => ({ combo: `U${i + 1}`, mStart: k.m, mSpan: k.m, mEnd: k.m, mPos: k.m, mNeg: 0, nStart: k.n, nSpan: k.n, nEnd: k.n, v: 10, nV: k.n, t: k.t, stations: xs.map((x) => ({ x, m: k.m, v: 10, n: k.n, t: k.t, shear: true })) })),
  } as never as BeamDemand;
}
const cage = (face: BeamAdopted['top'], extra: Partial<BeamAdopted> = {}): BeamAdopted => ({ bottom, top: face, stirrups: { dia: 8, legs: 2, spacing: 0.1 }, ...extra });
const combo = (loads: Load[], a: BeamAdopted) => beamRow(demandOf(loads), ctx as never, a, fmt).verifications.find((v) => v.label === 'rcSheets.v.everyCombo')!;

describe('the beam sheet reads both faces in every combination', () => {
  const U1 = { n: -260, m: 20, t: 0 };

  it('fails two Ø10 above and passes three Ø12', () => {
    const light = combo([U1], cage(top));
    expect(light.ok).toBe(false);
    expect(light.ratio).toBeCloseTo(1.444, 2);
    expect(combo([U1], cage([{ count: 3, dia: 12 }])).ok).toBe(true);
  });

  it('proposes bars on the relieved face that hold', () => {
    const row = beamRow(demandOf([U1]), ctx as never, undefined, fmt);
    expect(row.verifications.find((v) => v.label === 'rcSheets.v.everyCombo')!.ok).toBe(true);
    expect(relievedFaceRatio(-260, 20, sec, row.adopted.bottom, row.adopted.top, 378)).toBeLessThanOrEqual(1);
  });
});

describe('the steel torsion takes of the faces is taken in the combinations that twist (9.5.4.3)', () => {
  const face = [{ count: 3, dia: 12 }], shared = { torsionLong: { count: 2, dia: 12, onFace: 1.75, faceLeast: 2, perSide: 1 } } as Partial<BeamAdopted>;
  const pulled = { n: -260, m: 20, t: 0 }, twisted = { n: 0, m: 30, t: 9 };

  it('leaves the faces whole where the code neglects the torsion', () => {
    const c = combo([pulled, twisted], cage(face, shared));
    expect(c.ok, `${c.demand} ${c.ratio}`).toBe(true);
  });

  it('takes its share where the same combination twists', () => {
    const c = combo([{ ...pulled, t: 0.5 }, twisted], cage(face, shared));
    expect(c.ok).toBe(false);
    expect(c.demand).toBe('U1');
    expect(c.ratio).toBeGreaterThan(1.3);
  });
});
