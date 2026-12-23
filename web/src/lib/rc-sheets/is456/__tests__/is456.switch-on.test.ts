import { describe, it, expect } from 'vitest';
import type { BeamDemand, SectionEnv } from '../../beam-row';
import type { ColumnDemand } from '../../column-row';
import type { WallDemand } from '../../wall-row';
import type { SlabDemand } from '../../slab-row';
import type { PunchingDemand } from '../../punching-row';
import { makeFmt } from '../../format';
import { rulesFor } from '../../codes';
import { SHEET_CODES, sheetCodeOfOption } from '../../types';
import { concreteClasses, concreteModulus } from '../../concrete-classes';
import { axialFactor, is456Mat, ktOf, lapOf, ldOf, minEccentricity, rhoMinBeam, slabK, steelStress, tauC, tauCMax, xuMaxRatio } from '../basis';
import { designFlexure, limitingArea, stripCapacity } from '../section';
import { axialLimits, puzOf, rectState } from '../biaxial';
import { shearState, torsionState } from '../beam-shear';
import { stairRules } from '../../stair-codes';
import { ribRules } from '../../rib-codes';
import { axis, effectiveLengthRatio, heldFaceBars, tieDiaFor, tieMaxOf } from '../column-design';
import { equivalent, torsionMoment } from '../beam-flexure';
import { is456Rules } from '..';

const f = makeFmt('.');
const M20 = is456Mat({ fc: 20, fy: 415 });
const env = (x: number, pos: number, neg: number, n = 0): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: n, nNeg: n });
const beamCtx = { mat: { fc: 20, fy: 415 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };

describe('IS 456 material basis (36.4.2, 38.1, Fig. 23)', () => {
  it('M20 / Fe 415: 0.67·fck/1.5, 0.87·fy, Ec = 5000·√fck, fcr = 0.7·√fck', () => {
    expect(M20.fcd).toBeCloseTo(8.933, 3);
    expect(M20.fyd).toBeCloseTo(360.87, 2);
    expect(M20.ec).toBeCloseTo(22360.7, 1);
    expect(M20.fcr).toBeCloseTo(3.1305, 4);
  });

  it('xu,max/d of the note to 38.1: 0.53, 0.48 and 0.46 for Fe 250, 415 and 500', () => {
    expect(xuMaxRatio(is456Mat({ fc: 20, fy: 250 }))).toBeCloseTo(0.53, 2);
    expect(xuMaxRatio(M20)).toBeCloseTo(0.48, 2);
    expect(xuMaxRatio(is456Mat({ fc: 20, fy: 500 }))).toBeCloseTo(0.46, 2);
  });

  it('Fig. 23A: elastic to 0.8·fyd, 0.85·fyd at 0.0001 of inelastic strain, fyd past 0.002', () => {
    expect(steelStress(M20, 0.001)).toBeCloseTo(200, 6);
    expect(steelStress(M20, 0.85 * M20.fyd / 2e5 + 0.0001)).toBeCloseTo(0.85 * M20.fyd, 6);
    expect(steelStress(M20, M20.fyd / 2e5 + 0.002)).toBeCloseTo(M20.fyd, 6);
    expect(steelStress(M20, -0.01)).toBeCloseTo(-M20.fyd, 6);
    const mild = is456Mat({ fc: 20, fy: 250 });
    expect(steelStress(mild, 0.001)).toBeCloseTo(200, 6);
    expect(steelStress(mild, 0.002)).toBeCloseTo(250 / 1.15, 6);
  });

  it('tension steel at least 0.85/fy of b·d (26.5.1.1(a))', () => {
    expect(rhoMinBeam(M20)).toBeCloseTo(0.85 / 415, 12);
  });
});

describe('flexure against Annex G', () => {
  it('Mu,lim = 0.36·(xu,max/d)·(1 − 0.42·xu,max/d)·fck·b·d² (G-1.1(c)) at the limiting steel', () => {
    const k = xuMaxRatio(M20);
    const mlim = 0.36 * k * (1 - 0.42 * k) * 20e3 * 0.3 * 0.45 ** 2;
    const as = limitingArea({ b: 0.3, h: 0.5, layers: [] }, M20, 0.45);
    expect(as * 1e4).toBeCloseTo(0.36 * 20 * 0.3 * k * 0.45 / M20.fyd * 1e4, 6);
    expect(stripCapacity({ b: 0.3, h: 0.5, layers: [{ depth: 0.45, area: as }] }, M20)).toBeCloseTo(mlim, 1);
    expect(mlim / (20e3 * 0.3 * 0.45 ** 2)).toBeCloseTo(0.138, 3);
  });

  it('an under-reinforced section: T·(d − 0.42·xu), xu = 0.87·fy·As/(0.36·fck·b) (G-1.1(b))', () => {
    const as = 8e-4, T = M20.fyd * as * 1000, xu = T / (0.36 * 20e3 * 0.3);
    expect(stripCapacity({ b: 0.3, h: 0.5, layers: [{ depth: 0.45, area: as }] }, M20)).toBeCloseTo(T * (0.45 - 0.42 * xu), 2);
  });

  it('designs the tension steel for Mu and adds compression steel past Mu,lim', () => {
    const r = designFlexure({ b: 0.3, h: 0.5 }, M20, 120, 0, 0.45, 0.05);
    expect(r.asComp).toBe(0);
    expect(stripCapacity({ b: 0.3, h: 0.5, layers: [{ depth: 0.45, area: r.as * 1e-4 }] }, M20)).toBeCloseTo(120, 1);
    expect(r.epsT).toBeGreaterThanOrEqual(M20.epsLimit - 1e-9);
    const big = designFlexure({ b: 0.3, h: 0.5 }, M20, 250, 0, 0.45, 0.05);
    expect(big.asComp).toBeGreaterThan(0);
    const cap = stripCapacity({ b: 0.3, h: 0.5, layers: [{ depth: 0.45, area: big.as * 1e-4 }, { depth: 0.05, area: big.asComp * 1e-4 }] }, M20);
    expect(cap).toBeGreaterThanOrEqual(250 - 1);
  });
});

describe('shear (40, Tables 19 and 20)', () => {
  it('reads Table 19 at its rows and interpolates between them, the weaker grade between columns', () => {
    expect(tauC(20, 1)).toBeCloseTo(0.62, 9);
    expect(tauC(25, 0.5)).toBeCloseTo(0.49, 9);
    expect(tauC(40, 3)).toBeCloseTo(1.01, 9);
    expect(tauC(60, 5)).toBeCloseTo(1.01, 9);
    expect(tauC(20, 0.1)).toBeCloseTo(0.28, 9);
    expect(tauC(25, 0.625)).toBeCloseTo(0.53, 9);
    expect(tauC(27, 1)).toBeCloseTo(0.64, 9);
  });

  it('Table 20 by grade', () => {
    expect(tauCMax(20)).toBe(2.8);
    expect(tauCMax(25)).toBe(3.1);
    expect(tauCMax(45)).toBe(4.0);
  });

  it('stirrups for Vu − τc·b·d at 0.87·fy, the least of 26.5.1.6, sv ≤ min(0.75·d; 300 mm)', () => {
    const s = shearState(M20, 0.3, 0.5, 0.45, 200, 0, 1);
    expect(s.vc).toBeCloseTo(0.62 * 0.3 * 0.45 * 1000, 6);
    expect(s.swReq).toBeCloseTo((200 - s.vc) / (0.87 * 415 * 1000 * 0.45) * 1e4, 2);
    expect(s.swMin).toBeCloseTo(0.4 * 0.3 / (0.87 * 415) * 1e4, 6);
    expect(s.sMax).toBeCloseTo(0.3, 9);
  });

  it('axial compression multiplies τc by 1 + 3·Pu/(Ag·fck) ≤ 1.5 (40.2.2); tension takes 1', () => {
    expect(axialFactor(600, 0.3 * 0.5, 20)).toBe(1.5);
    expect(axialFactor(200, 0.3 * 0.5, 20)).toBeCloseTo(1 + 3 * 200e3 / (150000 * 20), 9);
    expect(axialFactor(-200, 0.15, 20)).toBe(1);
  });

  it('solid slabs: k of 40.2.1.1 by depth', () => {
    expect(slabK(0.3)).toBe(1);
    expect(slabK(0.15)).toBe(1.3);
    expect(slabK(0.25)).toBeCloseTo(1.1, 9);
    expect(slabK(0.2125)).toBeCloseTo(1.175, 9);
  });
});

describe('torsion (41)', () => {
  it('Ve = Vu + 1.6·Tu/b and Mt = Tu·(1 + D/b)/1.7', () => {
    const s = shearState(M20, 0.3, 0.5, 0.45, 100, 0, 1, 20);
    expect(s.ve).toBeCloseTo(100 + 1.6 * 20 / 0.3, 9);
    expect(torsionMoment(20, 0.3, 0.5)).toBeCloseTo(20 * (1 + 0.5 / 0.3) / 1.7, 9);
  });

  it('Me1 = Mu + Mt on the face in tension, Me2 = Mt − Mu on the other where Mt passes Mu (41.4.2.1)', () => {
    expect(equivalent(50, 0, 30)).toBe(80);
    expect(equivalent(0, 50, 30)).toBe(0);
    expect(equivalent(0, 20, 30)).toBe(10);
  });

  it('26.5.1.7(a) spaces the torsion hoops by x1, the short side, also in a beam wider than it is deep', () => {
    const sh = shearState(M20, 1.0, 0.3, 0.25, 100, 0, 1, 30);
    const tor = torsionState(M20, beamCtx, 1.0, 0.3, sh, 30, 'equilibrium');
    const x1 = 0.3 - 2 * beamCtx.cover, y1 = 1.0 - 2 * beamCtx.cover;
    expect(tor.sMax).toBeCloseTo(Math.min(x1, (x1 + y1) / 4, 0.3), 9);
  });
});

describe('anchorage and laps (26.2)', () => {
  it('Ld = Ø·0.87·fy/(4·τbd): 47·Ø for Fe 415 deformed bars in M20', () => {
    expect(ldOf(M20, 16) / 0.016).toBeCloseTo(46.99, 2);
    expect(ldOf(M20, 16, true) / 0.016).toBeCloseTo(46.99 / 1.25, 2);
  });

  it('laps: max(Ld; 30·Ø) in tension, ×1.4 or ×2 where the cover is under 2·Ø; max(Ld,c; 24·Ø) in compression', () => {
    expect(lapOf(M20, 16, true)).toBeCloseTo(ldOf(M20, 16), 9);
    expect(lapOf(M20, 16, true, { cover: 0.025 })).toBeCloseTo(1.4 * ldOf(M20, 16), 9);
    expect(lapOf(M20, 16, true, { cover: 0.025, top: true })).toBeCloseTo(2 * ldOf(M20, 16), 9);
    expect(lapOf(M20, 16, true, { cover: 0.04 })).toBeCloseTo(ldOf(M20, 16), 9);
    expect(lapOf(M20, 16, false)).toBeCloseTo(Math.max(ldOf(M20, 16, true), 24 * 0.016), 9);
  });
});

describe('columns (25, 26.5.3, 39)', () => {
  it('emin = ℓ/500 + D/30, never under 20 mm (25.4)', () => {
    expect(minEccentricity(3, 0.4)).toBeCloseTo(0.02, 9);
    expect(minEccentricity(6, 0.6)).toBeCloseTo(0.012 + 0.02, 9);
  });

  it('effective length ratios of Figs. 26 and 27: 0.5 fixed and 1.0 hinged with no sway, at least 1.2 with sway', () => {
    expect(effectiveLengthRatio(0, 0, false)).toBeCloseTo(0.5, 9);
    expect(effectiveLengthRatio(Infinity, Infinity, false)).toBeCloseTo(1, 9);
    expect(effectiveLengthRatio(0, 0, true)).toBeCloseTo(1.2, 9);
    expect(effectiveLengthRatio(1, 1, true)).toBeGreaterThan(1.2);
  });

  it('Ma = Pu·D/2000·(ℓex/D)² for a slender braced column added to 0.4·M1 + 0.6·M2, never under M2', () => {
    const d: ColumnDemand = { key: 'c', name: 'C', b: 0.4, h: 0.4, length: 6, lu: 6, psiTop: Infinity, psiBot: Infinity, cases: [] };
    const r = axis(d, { combo: 'U', pu: 1000, mxTop: 60, mxBot: -30, myTop: 0, myBot: 0 }, 'x', false);
    expect(r.ratio).toBeCloseTo(15, 9);
    expect(r.slender).toBe(true);
    expect(r.ma).toBeCloseTo(1000 * 0.4 / 2000 * 225, 9);
    expect(r.mi).toBeCloseTo(Math.max(0.4 * -30 + 0.6 * 60, 0.4 * 60), 9);
    expect(r.total).toBeCloseTo(Math.max(r.mi + r.ma, 60), 9);
  });

  it('a short column takes no additional moment (ℓex/D < 12)', () => {
    const d: ColumnDemand = { key: 'c', name: 'C', b: 0.4, h: 0.4, length: 3, lu: 3, psiTop: 1, psiBot: 1, cases: [] };
    const r = axis(d, { combo: 'U', pu: 1000, mxTop: 60, mxBot: 30, myTop: 0, myBot: 0 }, 'x', false);
    expect(r.slender).toBe(false);
    expect(r.total).toBeCloseTo(60, 9);
  });

  it('Puz = 0.45·fck·Ac + 0.75·fy·Asc; under a uniform 0.002 the section carries 0.67·fck/1.5 and Fig. 23A at 0.002', () => {
    const bars = [-0.15, 0.15].flatMap((x) => [-0.15, 0.15].map((y) => ({ x, y, area: Math.PI * 0.01 ** 2 })));
    const sec = { b: 0.4, h: 0.4, bars };
    const as = 4 * Math.PI * 0.01 ** 2;
    expect(puzOf(sec, M20)).toBeCloseTo((0.45 * 20 * (0.16 - as) + 0.75 * 415 * as) * 1000, 6);
    expect(axialLimits(sec, M20).max).toBeCloseTo((M20.fcd * (0.16 - as) + steelStress(M20, 0.002) * as) * 1000, 6);
    expect(rectState(sec, M20, Math.PI / 2, 1e4).n).toBeCloseTo(axialLimits(sec, M20).max, 0);
  });

  it('ties of 26.5.3.2(c): Øt ≥ max(Øl/4; 6 mm), s ≤ min(least dimension; 16·Øl; 300 mm); every bar held past 75 mm apart', () => {
    expect(tieDiaFor(20)).toBe(6);
    expect(tieDiaFor(25)).toBe(8);
    expect(tieMaxOf(16, 0.3)).toBeCloseTo(0.256, 9);
    expect(tieMaxOf(25, 0.3)).toBeCloseTo(0.3, 9);
    const ctx = { mat: { fc: 20, fy: 415 }, cover: 0.04, tieDia: 8, diameters: [20] };
    expect(heldFaceBars(0.6, 3, 20, ctx, 8)).toEqual([1, 2, 3]);
    expect(heldFaceBars(0.4, 4, 20, ctx, 8)).toHaveLength(2);
  });

  it('proposes a column that verifies, with ρ between 0.8 % and 4 %', () => {
    const d: ColumnDemand = { key: 'column:1:0', name: 'C1', b: 0.4, h: 0.4, length: 3, lu: 2.6, psiTop: 1, psiBot: 1, cases: [
      { combo: 'U', pu: 1800, mxTop: 80, mxBot: -60, myTop: 30, myBot: -20, vx: 40, vy: 20 },
    ] };
    const r = is456Rules.columnRow(d, { mat: { fc: 25, fy: 500 }, cover: 0.04, tieDia: 8, diameters: [12, 16, 20, 25] }, undefined, f);
    expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([]);
    expect(r.checks.area / (0.16 * 1e4)).toBeGreaterThanOrEqual(0.008 - 1e-9);
    expect(r.checks.area / (0.16 * 1e4)).toBeLessThanOrEqual(0.04 + 1e-9);
  });

  it('a project listing only bars thinner than 12 mm still proposes from its own list, and 26.5.3.1(d) flags them', () => {
    const d: ColumnDemand = { key: 'column:1:0', name: 'C1', b: 0.3, h: 0.3, length: 3, lu: 2.6, psiTop: 1, psiBot: 1, cases: [
      { combo: 'U', pu: 300, mxTop: 10, mxBot: -8, myTop: 5, myBot: -4, vx: 10, vy: 5 },
    ] };
    const r = is456Rules.columnRow(d, { mat: { fc: 25, fy: 500 }, cover: 0.04, tieDia: 6, diameters: [8, 10] }, undefined, f);
    expect(Math.max(r.adopted.corner, r.adopted.dx, r.adopted.dy)).toBeLessThanOrEqual(10);
    expect(r.verifications.find((v) => v.label === 'rcSheets.is456.v.barDia')?.ok).toBe(false);
  });
});

describe('beam row and line', () => {
  const L = 6;
  const stations = Array.from({ length: 33 }, (_, i) => { const x = (i / 32) * L; return { x, pos: 150 * (1 - (2 * x / L - 1) ** 2), neg: 0, v: 100 * Math.abs(1 - 2 * x / L) }; });
  const d: BeamDemand = {
    key: 'beam:1:0', name: 'B1', length: L, b: 0.3, h: 0.5,
    start: env(0, 0, 0), span: env(3, 150, 0), end: env(L, 0, 0),
    negAny: { value: 0 }, nNegAny: 0, vu: { value: 100 }, nAtV: 0, tu: { value: 0 },
    combos: [{ combo: 'U', mStart: 0, mSpan: 150, mEnd: 0, mPos: 150, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: 100, nV: 0, t: 0 }],
    env: stations, line: { group: 1, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'B' },
  };

  it('proposes bars that carry Mu with xu ≤ xu,max and stirrups at sv ≤ min(0.75·d; 300 mm)', () => {
    const r = is456Rules.beamRow(d, beamCtx, undefined, f);
    expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([]);
    const span = r.flexure.find((x) => x.section === 'span' && x.sign === 'pos')!;
    expect(span.phiMn).toBeGreaterThanOrEqual(150);
    expect(span.epsT).toBeGreaterThanOrEqual(M20.epsLimit);
    expect(r.adopted.stirrups.spacing).toBeLessThanOrEqual(0.3 + 1e-9);
    expect(r.req.torsionNeglected).toBe(true);
  });

  it('torsion past τc adds Mt to the flexure and closed hoops of 41.4.3', () => {
    const plain = is456Rules.beamRow(d, beamCtx, undefined, f);
    const r = is456Rules.beamRow({ ...d, tu: { value: 25 }, combos: d.combos.map((k) => ({ ...k, t: 25 })) }, beamCtx, undefined, f);
    expect(r.req.torsionNeglected).toBe(false);
    expect(r.req.bottom).toBeGreaterThan(plain.req.bottom);
    expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([]);
    const side = r.verifications.find((v) => v.label === 'rcSheets.is456.v.sideBars')!;
    expect(side.clause, 'a 50 cm beam designed for torsion takes side bars past 450 mm').toBe('26.5.1.7(b), 26.5.1.3');
    expect(r.adopted.torsionLong!.count).toBeGreaterThanOrEqual(2);
    expect(r.adopted.torsionLong!.count * Math.PI * (r.adopted.torsionLong!.dia / 20) ** 2).toBeGreaterThanOrEqual(0.001 * 0.3 * 0.5 * 1e4 - 1e-9);
  });

  it('compatibility torsion asks no design (41.1)', () => {
    const r = is456Rules.beamRow({ ...d, tu: { value: 25 } }, { ...beamCtx, torsion: 'compatibility' }, undefined, f);
    expect(r.req.torsionNeglected).toBe(true);
    expect(r.verifications.some((v) => v.label === 'rcSheets.is456.v.torsionMinOnly' && v.clause === '41.1')).toBe(true);
  });

  it('lays out the line with Ld of 26.2.1 and covers the envelope', () => {
    const row = is456Rules.beamRow(d, beamCtx, undefined, f);
    const line = is456Rules.beamLine([row], beamCtx, undefined, f);
    expect(line.utilization).toBeLessThanOrEqual(1 + 1e-6);
    for (const a of line.anchorage) expect(a.ld, `Ø${a.dia}`).toBeCloseTo(ldOf(M20, a.dia), 6);
  });
});

describe('slab, wall and punching', () => {
  it('a two-way slab gets 0.12 % each way and bars no farther than min(3·d; 300 mm)', () => {
    const d: SlabDemand = { key: 'slab:1', name: 'S1', lx: 4, ly: 5, h: 0.15, m: { bottomX: { value: 15 }, bottomY: { value: 6 }, topX: { value: 0 }, topY: { value: 0 } }, q: { x: { value: 30 }, y: { value: 20 } } };
    const r = is456Rules.slabRow(d, { mat: { fc: 20, fy: 415 }, cover: 0.02, diameters: [8, 10, 12] }, undefined, f);
    expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([]);
    expect(r.faces.bottomY.asMin).toBeCloseTo(0.0012 * 0.15 * 1e4, 9);
    expect(r.faces.bottomX.sMax).toBeCloseTo(Math.min(3 * r.faces.bottomX.d, 0.3), 9);
  });

  it('a wall meets 32.5 and carries the base Pu–Mu', () => {
    const d: WallDemand = { key: 'wall:1', name: 'W1', length: 3, height: 3, thickness: 0.2, combos: [{ combo: 'U', pu: 1200, mu: 900, vu: 250, muV: 5, muH: 3 }] };
    const r = is456Rules.wallRow(d, { mat: { fc: 25, fy: 415 }, cover: 0.025, barDia: 10, diameters: [10, 12, 16] }, undefined, f);
    expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([]);
    expect(r.req.rhoL).toBeCloseTo(0.0012, 9);
  });

  it('punching at d/2 against ks·0.25·√fck (31.6.3.1)', () => {
    const grid = { 1: [0, 0], 2: [3, 0], 3: [6, 0], 4: [0, 3], 5: [3, 3], 6: [6, 3], 7: [0, 6], 8: [3, 6], 9: [6, 6] } as const;
    const pt = (n: keyof typeof grid) => ({ x: grid[n][0], y: grid[n][1], z: 3 });
    const shell = (id: number, nodes: Array<keyof typeof grid>) => ({ elementId: id, nodeIds: nodes, points: nodes.map(pt) });
    const demand: PunchingDemand = {
      key: 'punch:5', name: 'N5', thickness: 0.22,
      adjoining: [shell(1, [1, 2, 5, 4]), shell(2, [2, 3, 6, 5]), shell(3, [5, 6, 9, 8]), shell(4, [4, 5, 8, 7])],
      joint: { nodeId: 5, at: { x: 3, y: 3 }, columnElementId: 101, b: 0.4, h: 0.4, elementBelow: 101, elementAbove: 102,
        forces: [{ combinationId: 1, combinationName: 'U', axialBelow: 900, axialAbove: 600, directlyDelivered: 0, unbalancedMomentX: 0, unbalancedMomentY: 0 }] },
    };
    const r = is456Rules.punchingRow(demand, { fc: 20, fy: 415, cover: 0.025, topBarDia: 12 }, f);
    const d = 0.22 - 0.025 - 0.012;
    const bo = 4 * (0.4 + d);
    expect(r.vu).toBeCloseTo(300, 6);
    expect(r.utilization).toBeCloseTo(300 / (bo * d * 1000) / (0.25 * Math.sqrt(20)), 3);
    expect(r.status).toBe('ok');
  });
});

describe('registry', () => {
  it('a stair\'s depth by 23.2.1 with Fig. 4\'s kt, and a topping\'s mesh at 5·d and 450 mm (26.3.3(b)(2), 30.7)', () => {
    const stair = stairRules('is456-2000');
    const full = stair.depth({ developed: 4, ends: 'simple', h: 0.18, d: 0.15, asReq: 22.5e-4, asProv: 22.5e-4, m: { fc: 25, fy: 500 } });
    const kt = ktOf(500, 22.5e-4, 22.5e-4, 1.5).kt;
    expect(kt).toBeLessThan(1);
    expect(full.demand).toBeCloseTo(4 / (20 * kt), 9);
    expect(ribRules('is456-2000').topping(0.05, { fc: 25, fy: 500 }).sMax).toBeCloseTo(0.125, 9);
  });

  it('IS 456:2000 resolves to its own rules for India, its classes M20 … M60 with Ec = 5000·√fck', () => {
    expect(rulesFor('is456-2000').columnRow).toBe(is456Rules.columnRow);
    expect(rulesFor('is456-2000').seismic).toBe(false);
    expect(SHEET_CODES['is456-2000']).toMatchObject({ name: 'IS 456:2000', country: 'IN', maturity: 'provisional' });
    expect(sheetCodeOfOption('is456-2000')).toBe('is456-2000');
    expect(concreteClasses('is456-2000').map((k) => k.name)).toEqual(['M20', 'M25', 'M30', 'M35', 'M40', 'M45', 'M50', 'M55', 'M60']);
    expect(concreteModulus('is456-2000', 25)).toBe(25000);
  });
});
