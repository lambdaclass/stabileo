/**
 * The worked examples of SP 16:1980, the Bureau of Indian Standards' design aids for IS 456, recomputed by the
 * sheet's own functions: flexure (Examples 1 and 3), the stress block past the section (Table H), axially loaded
 * and bent columns (Examples 5, 6, 8 and 9, Table I), shear (Example 10) and torsion (Example 11). SP 16 reads
 * its charts to two figures, so a chart value is matched to that reading; a value it computes is matched to its
 * printed digits.
 */
import { describe, expect, it } from 'vitest';
import { is456Mat, ktOf, minEccentricity, tauC, tauCMax, xuMaxRatio } from '../basis';
import { designFlexure, limitingArea, stripCapacity, stripState } from '../section';
import { balancedLoad, capacityAt, puzOf, utilisation, type Bar2, type RectSection } from '../biaxial';
import { shearState, torsionState, vrOf } from '../beam-shear';
import { axis } from '../column-design';
import { torsionMoment } from '../beam-flexure';
import type { ColumnCase, ColumnDemand } from '../../column-row';
import type { BeamContext } from '../../beam-row';
import type { Stirrups } from '../../types';

const M15 = is456Mat({ fc: 15, fy: 415 });
const bar = (dia: number) => Math.PI * dia * dia / 4e6;

/** Bars on the two faces normal to h, half the steel on each, `inset` from the faces. */
const twoFaces = (b: number, h: number, as: number, inset: number): RectSection => ({
  b, h, bars: [-1, 1].flatMap((sy) => [-1, 1].map((sx) => ({ x: sx * (b / 2 - inset), y: sy * (h / 2 - inset), area: as / 4 }))),
});

/** n bars to a side, corners shared, equally spaced round the four faces `inset` from them. */
function fourFaces(b: number, h: number, as: number, inset: number, perSide: number): RectSection {
  const ax = b / 2 - inset, ay = h / 2 - inset, pts: Array<[number, number]> = [];
  for (let i = 0; i < perSide; i++) {
    const u = -1 + 2 * i / (perSide - 1);
    pts.push([u * ax, -ay], [u * ax, ay]);
    if (i > 0 && i < perSide - 1) pts.push([-ax, u * ay], [ax, u * ay]);
  }
  return { b, h, bars: pts.map(([x, y]): Bar2 => ({ x, y, area: as / pts.length })) };
}

/** The steel ratio, %, at which the section just carries (n, mx, my). */
function ratioFor(make: (as: number) => RectSection, t: ReturnType<typeof is456Mat>, n: number, mx: number, my: number, area: number): number {
  let lo = 0.002 * area, hi = 0.06 * area;
  expect(utilisation(make(lo), t, n, mx, my)).toBeGreaterThan(1);
  expect(utilisation(make(hi), t, n, mx, my)).toBeLessThanOrEqual(1);
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (utilisation(make(mid), t, n, mx, my) > 1) lo = mid; else hi = mid;
  }
  return 100 * hi / area;
}

describe('SP 16 Example 1: a singly reinforced beam, 30 × 60 cm, M 15, Fe 415, Mu = 170 kN·m', () => {
  it('Mu,lim/bd² = 2.07 MPa of Table D, so Mu,lim = 196.5 kN·m, and Table 1\'s pt = 0.594 gives As = 10.02 cm²', () => {
    const d = 0.5625;
    const lim = stripCapacity({ b: 0.3, h: 0.6, layers: [{ depth: d, area: limitingArea({ b: 0.3, h: 0.6, layers: [] }, M15, d) }] }, M15);
    expect(lim / (0.3 * d * d * 1000)).toBeCloseTo(2.07, 2);
    expect(lim).toBeCloseTo(196.5, 0);
    const r = designFlexure({ b: 0.3, h: 0.6 }, M15, 170, 0, d, 0.05);
    expect(r.asComp).toBe(0);
    const g11b = (mu: number) => { const k = mu / (0.3 * 0.5625 ** 2 * 1000), a = 0.87 * 415 * 415 / 15, b = 0.87 * 415; return 100 * (b - Math.sqrt(b * b - 4 * a * k)) / (2 * a); };
    expect(Math.abs(g11b(170) - 0.594)).toBeLessThan(0.001);
    expect(Math.abs(r.as / 10.02 - 1)).toBeLessThan(0.005);
  });
  it('Table 1 is G-1.1(b)\'s 1 − Ast·fy/(b·d·fck); the sheet integrates 38.1\'s block, 0.42 × 0.87/0.36 = 1.015 in place of 1, 0.3 % more steel', () => {
    const r = designFlexure({ b: 0.3, h: 0.6 }, M15, 170, 0, 0.5625, 0.05);
    const p = r.as / (30 * 56.25);
    expect(0.87 * 415 * p * (1 - 0.42 * 0.87 / 0.36 * p * 415 / 15)).toBeCloseTo(170e6 / (300 * 562.5 ** 2), 2);
    expect(100 * p).toBeGreaterThan(0.594);
    expect(100 * p).toBeLessThan(0.594 * 1.005);
  });
});

describe('SP 16 Example 3: a doubly reinforced beam, 30 × 60 cm, M 15, Fe 415, Mu = 320 kN·m', () => {
  it('Table 49 at d\'/d = 0.1: pt = 1.117 and pc = 0.418, so Ast = 18.85 cm² and Asc = 7.05 cm²', () => {
    const r = designFlexure({ b: 0.3, h: 0.6 }, M15, 320, 0, 0.5625, 0.05625);
    expect(r.as).toBeCloseTo(18.85, 1);
    expect(r.asComp).toBeCloseTo(7.05, 1);
    expect(r.impossible).toBe(false);
    expect(xuMaxRatio(M15)).toBeCloseTo(0.48, 2);
  });
});

describe('SP 16 Table H: the stress block when the neutral axis lies outside the section', () => {
  const H: ReadonlyArray<readonly [number, number, number]> = [
    [1.05, 0.374, 0.432], [1.1, 0.384, 0.443], [1.2, 0.399, 0.458], [1.3, 0.409, 0.468], [1.4, 0.417, 0.475],
    [1.5, 0.422, 0.48], [2, 0.435, 0.491], [2.5, 0.44, 0.495], [3, 0.442, 0.497], [4, 0.444, 0.499],
  ];
  it.each(H)('k = xu/D = %f: area %f·fck·D, centroid %f·D from the most compressed edge', (k, area, centroid) => {
    const t = is456Mat({ fc: 20, fy: 415 });
    const s = stripState({ b: 1, h: 1, layers: [] }, t, k);
    expect(Math.abs(s.cc / (20 * 1000) - area)).toBeLessThan(0.0015);
    expect(Math.abs((0.5 - s.m / s.cc) - centroid)).toBeLessThan(0.0015);
  });
});

describe('SP 16 Example 5: an axially loaded column, 60 × 45 cm, ℓ = 3.0 m', () => {
  it('emin = ℓ/500 + D/30: 2.6 cm along the 60 cm side and 2.1 cm along the 45 cm one, both under 0.05·D', () => {
    expect(minEccentricity(3, 0.6)).toBeCloseTo(0.026, 12);
    expect(minEccentricity(3, 0.45)).toBeCloseTo(0.021, 12);
    expect(minEccentricity(3, 0.6) / 0.6).toBeLessThan(0.05);
    expect(minEccentricity(3, 0.45) / 0.45).toBeLessThan(0.05);
    expect(minEccentricity(0.5, 0.2)).toBe(0.02);
  });
});

describe('SP 16 Example 6: a square column, 45 × 45 cm, M 25, Fe 415, Pu = 2500 kN, Mu = 200 kN·m, d\'/D = 0.15', () => {
  const M25 = is456Mat({ fc: 25, fy: 415 });
  it('Chart 33, steel on two faces: p/fck = 0.09, so p = 2.25 % and As = 45.56 cm²', () => {
    const p = ratioFor((as) => twoFaces(0.45, 0.45, as, 0.0675), M25, 2500, 200, 0, 0.45 * 0.45);
    expect(Math.abs(p / 25 - 0.09)).toBeLessThanOrEqual(0.005);
  });
  it('Chart 45, steel on four faces (20 bars): p/fck = 0.10, so p = 2.5 % and As = 50.63 cm²', () => {
    const p = ratioFor((as) => fourFaces(0.45, 0.45, as, 0.0675, 6), M25, 2500, 200, 0, 0.45 * 0.45);
    expect(Math.abs(p / 25 - 0.1)).toBeLessThanOrEqual(0.005);
  });
});

describe('SP 16 Example 8: a column in biaxial bending, 40 × 60 cm, M 15, Fe 415, Pu = 1600 kN, Mux = 120 kN·m, Muy = 90 kN·m', () => {
  const sec = fourFaces(0.4, 0.6, 12 * bar(18), 0.0525, 4);
  it('12 bars of 18 mm (30.53 cm², p = 1.27 %): set 6 cm in, the d\'/D of both charts, Chart 44 Mux1 = 205.2 kN·m and Chart 45 Muy1 = 122.4 kN·m at Pu', () => {
    expect(sec.bars.reduce((s, b) => s + b.area, 0) * 1e4).toBeCloseTo(30.53, 1);
    const charted = fourFaces(0.4, 0.6, 12 * bar(18), 0.06, 4);
    const mx1 = capacityAt(charted, M15, Math.PI / 2, 1600)!.mx, my1 = capacityAt(charted, M15, 0, 1600)!.my;
    expect(Math.abs(mx1 / (15e3 * 0.4 * 0.6 * 0.6) - 0.095)).toBeLessThanOrEqual(0.005);
    expect(Math.abs(my1 / (15e3 * 0.6 * 0.4 * 0.4) - 0.085)).toBeLessThanOrEqual(0.005);
  });
  it('with the example\'s 5.25 cm inset: Puz = 0.45·fck·Ac + 0.75·fy·Asc, which Chart 63 reads as 10.4 MPa on Ag, and the section carries the three forces', () => {
    const puz = puzOf(sec, M15);
    const asc = sec.bars.reduce((s, b) => s + b.area, 0) * 1e6;
    expect(puz).toBeCloseTo(0.45 * 15 * (2400e2 - asc) / 1000 + 0.75 * 415 * asc / 1000, 6);
    expect(Math.abs(puz / (0.4 * 0.6 * 1000) - 10.4)).toBeLessThan(0.25);
    expect(utilisation(sec, M15, 1600, 120, 90)).toBeLessThan(1);
    expect(utilisation(sec, M15, 1600, 120 * 1.6, 90 * 1.6)).toBeGreaterThan(1);
  });
});

describe('SP 16 Example 9: a braced slender column, 40 × 30 cm, M 30, Fe 415, Pu = 1500 kN, ℓex = 6.0 m, ℓey = 5.0 m, ℓ = 7.0 m', () => {
  const M30 = is456Mat({ fc: 30, fy: 415 });
  const cs: ColumnCase = { combo: 'U', pu: 1500, mxTop: 40, mxBot: -22.5, myTop: 30, myBot: -20 };
  const demand = (lex: number): ColumnDemand => ({ key: 'C1', name: 'C1', b: 0.3, h: 0.4, length: lex, lu: lex, psiTop: Infinity, psiBot: Infinity, cases: [cs] });
  it('Table I: eax/D = (ℓex/D)²/2000, so Max = 67.5 kN·m (SP 16 reads 0.113 and writes 67.8) and May = 62.5 kN·m', () => {
    for (const [ratio, e] of [[12, 0.072], [15, 0.113], [20, 0.2], [30, 0.45], [40, 0.8], [60, 1.8]] as const) {
      const r = axis(demand(ratio * 0.4), { ...cs, mxTop: 0, mxBot: 0 }, 'x', false);
      expect(Math.abs(r.ma / (1500 * 0.4) - e)).toBeLessThanOrEqual(0.0005 + 1e-12);
    }
    const x = axis(demand(6), cs, 'x', false), y = axis(demand(5), cs, 'y', false);
    expect(x.k).toBeCloseTo(1, 12);
    expect(x.ma).toBeCloseTo(67.5, 9);
    expect(y.ma).toBeCloseTo(62.5, 9);
    expect([x.slender, y.slender]).toEqual([true, true]);
  });
  it('emin = 2.73 cm and 2.4 cm; at p = 3 %, Puz = 2700 kN (Chart 63), Pbx = 779 kN and Pby = 672 kN (Table 60, whose steel is spread along the faces: twenty bars give 1.5 % less)', () => {
    expect(minEccentricity(7, 0.4)).toBeCloseTo(0.0273, 4);
    expect(minEccentricity(7, 0.3)).toBeCloseTo(0.024, 12);
    const sec = fourFaces(0.3, 0.4, 0.03 * 0.12, 0.06, 6);
    expect(Math.abs(puzOf(sec, M30) - 2700) / 2700).toBeLessThan(0.005);
    expect(Math.abs(balancedLoad(sec, M30, 'x') - 779) / 779).toBeLessThan(0.02);
    expect(Math.abs(balancedLoad(sec, M30, 'y') - 672) / 672).toBeLessThan(0.02);
  });
});

describe('SP 16 Example 10: shear, 30 × 60 cm, M 15, stirrups Fe 250, pt = 0.8 %, Vu = 180 kN', () => {
  it('τv = 1.07 MPa under τc,max = 2.5; Table 61 τc = 0.55 MPa; two legs of 8 mm at 14 cm carry the rest', () => {
    const t = is456Mat({ fc: 15, fy: 250 });
    const s = shearState(t, 0.3, 0.6, 0.5625, 180, 0, 0.8);
    expect(s.tauV).toBeCloseTo(1.07, 2);
    expect(s.tauCMax).toBe(2.5);
    expect(s.tauC).toBeCloseTo(0.55, 2);
    expect(180 - s.vc).toBeCloseTo(87.2, 0);
    const hoops = (spacing: number): Stirrups => ({ dia: 8, legs: 2, spacing });
    expect(vrOf(t, s, hoops(0.14))).toBeGreaterThanOrEqual(180);
    expect(vrOf(t, s, hoops(0.15))).toBeLessThan(180);
  });
  it('Table 19 is the Code\'s τc = 0.85·√(0.8·fck)·(√(1 + 5β) − 1)/(6β), β = 0.8·fck/(6.89·pt) ≥ 1, to its two decimals', () => {
    const formula = (fck: number, pt: number) => {
      const beta = Math.max(1, 0.8 * fck / (6.89 * pt));
      return 0.85 * Math.sqrt(0.8 * fck) * (Math.sqrt(1 + 5 * beta) - 1) / (6 * beta);
    };
    for (const fck of [15, 20, 25, 30, 35, 40]) {
      for (const pt of [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3]) {
        expect(Math.abs(tauC(fck, pt) - formula(fck, pt)), `M${fck} at ${pt} %`).toBeLessThanOrEqual(0.0101);
      }
    }
    expect([15, 20, 25, 30, 35, 40].map(tauCMax)).toEqual([2.5, 2.8, 3.1, 3.5, 3.7, 4.0]);
  });
});

describe('SP 16 Example 11: torsion, 30 × 60 cm, M 15, Fe 415, Vu = 95 kN, Tu = 45 kN·m, Mu = 115 kN·m', () => {
  const s = shearState(M15, 0.3, 0.6, 0.5625, 95, 0, 0.71, 45);
  it('Ve = Vu + 1.6·Tu/b = 335 kN, τve = 1.99 MPa; Me1 = Mu + Tu·(1 + D/b)/1.7 = 194.4 kN·m, so pt = 0.708 and Ast = 11.95 cm²', () => {
    expect(s.ve).toBeCloseTo(335, 9);
    expect(s.tauV).toBeCloseTo(335e3 / (300 * 562.5), 9);
    expect(Math.round(s.tauV * 100) / 100).toBe(1.99);
    expect(s.tauC).toBeCloseTo(0.53, 2);
    const me1 = 115 + torsionMoment(45, 0.3, 0.6);
    expect(me1).toBeCloseTo(194.4, 1);
    expect(me1 / (0.3 * 0.5625 ** 2 * 1000)).toBeCloseTo(2.05, 2);
    expect(designFlexure({ b: 0.3, h: 0.6 }, M15, me1, 0, 0.5625, 0.05).as).toBeCloseTo(11.95, 1);
  });
  it('the closed hoop, Asv·0.87·fy/sv = Tu/(b1·d1) + Vu/(2.5·d1) = 437.6 N/mm, its least (τve − τc)·b = 438 N/mm, and a pitch no wider than SP 16\'s 20.5 cm, which measures the hoop on its centre line where the sheet takes its outside', () => {
    const ctx: BeamContext = { mat: { fc: 15, fy: 415 }, cover: 0.025, stirrupDia: 10, diameters: [12, 20], torsion: 'equilibrium' };
    const tor = torsionState(M15, ctx, 0.3, 0.6, s, 45, 'equilibrium', 10, 0);
    expect([tor.b1, tor.d1].map((v) => Math.round(v * 100) / 100)).toEqual([0.23, 0.53]);
    const fys = 0.87 * 415;
    expect(Math.abs(tor.asv * 1e-4 * fys * 1000 - 437.6) / 437.6).toBeLessThan(0.01);
    expect(tor.asvMin * 1e-4 * fys * 1000).toBeCloseTo(438, -1);
    expect(tor.sMax).toBeLessThanOrEqual(0.205);
  });
});

describe('IS 456 Fig. 4, read off the figure as printed', () => {
  const READ: ReadonlyArray<readonly [number, number, number]> = [
    [145, 0.7, 1.654], [190, 0.7, 1.342], [240, 0.7, 1.094], [145, 1.1, 1.374], [190, 1.1, 1.157], [240, 1.1, 0.968],
    [145, 1.5, 1.238], [190, 1.5, 1.051], [240, 1.5, 0.896], [145, 2.1, 1.107], [190, 2.1, 0.946], [240, 2.1, 0.828],
    [145, 2.9, 1.014], [190, 2.9, 0.88], [240, 2.9, 0.786],
  ];
  it.each(READ)('fs = %f MPa at pt = %f %%: kt = %f within 2 %%', (fs, pt, kt) => {
    expect(Math.abs(ktOf(fs / 0.58, 1, 1, pt).kt - kt) / kt).toBeLessThan(0.02);
  });
});
