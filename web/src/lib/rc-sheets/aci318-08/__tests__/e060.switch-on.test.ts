import { describe, it, expect } from 'vitest';
import type { BeamDemand, SectionEnv } from '../../beam-row';
import type { ColumnDemand } from '../../column-row';
import type { SlabDemand } from '../../slab-row';
import type { WallDemand } from '../../wall-row';
import { concreteClassOf } from '../../concrete-classes';
import { aciDeflection, averagedInertia, crackedPastMcr, type DeflectionInput, type DeflectionSection, type LoadState } from '../../deflection';
import { optionRule } from '../../design-options';
import { makeFmt } from '../../format';
import { ribRules } from '../../rib-codes';
import { stairRules } from '../../stair-codes';
import { E060_SET, aci08Mat, balancedAxis, compressionLapOf, ldOf, minBeamSteel, phiOf, skinSpacing, zSpacing } from '../basis';
import { axialLimits, capacityAt, rectState } from '../biaxial';
import { crackingSteel, minArea } from '../beam-flexure';
import { crackZ } from '../beam';
import { shearState } from '../beam-shear';
import { axis } from '../column-design';
import { lineCodeOf } from '../line';
import { crackingMoment, designFlexure, stripAtAxial, stripCapacity, stripState } from '../section';
import { alphaC, wallLimits, wallShear } from '../wall-design';
import { e060Rules } from '..';

const f = makeFmt('.');
const M = { fc: 21, fy: 420 }, PE = aci08Mat(M, E060_SET);
const env = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const beamCtx = { mat: M, cover: 0.04, stirrupDia: 10, diameters: [12, 16, 20, 25], torsion: 'equilibrium' as const };
type Row = { verifications: Array<{ ok: boolean; label: string; clause?: string; capacity?: string }> };
const failed = (r: Row) => r.verifications.filter((v) => !v.ok).map((v) => v.label);
const line = (r: Row, label: string) => r.verifications.find((v) => v.label === label);

describe('E.060 φ (9.3.2)', () => {
  it('falls from 0.90 at no axial force to 0.70 at φPn = min(0.1·f\'c·Ag; φPb)', () => {
    const p0 = 0.1 * 21 * 0.15 * 1000;
    expect(phiOf(PE, 0.01, 0, 0.15, () => 1e4)).toBe(0.9);
    expect(phiOf(PE, 0.01, -50, 0.15, () => 1e4)).toBe(0.9);
    expect(phiOf(PE, 0.01, p0 / 2 / 0.8, 0.15, () => 1e4)).toBeCloseTo(0.8, 12);
    expect(phiOf(PE, 0.01, p0 / 0.7, 0.15, () => 1e4)).toBeCloseTo(0.7, 12);
    expect(phiOf(PE, 0.01, 2 * p0, 0.15, () => 1e4)).toBe(0.7);
    expect(phiOf(PE, 0.01, 100 / 0.8, 0.15, () => 200 / 0.7)).toBeCloseTo(0.8, 12);
  });

  it.each([-200, -1, 0, 40, 150, 260, 314, 400, 1200])('φ·Pn comes back as the %d kN it was asked for, on a strip and on a column', (pu) => {
    const st = stripAtAxial({ b: 0.3, h: 0.5, layers: [{ depth: 0.44, area: 8e-4 }, { depth: 0.06, area: 8e-4 }] }, PE, pu)!;
    expect(st.phi * st.n).toBeCloseTo(pu, 6);
    const sec = { b: 0.3, h: 0.5, bars: [-1, 1].flatMap((x) => [-1, 1].map((y) => ({ x: x * 0.09, y: y * 0.19, area: 4e-4 }))) };
    for (const theta of [0, 0.7, Math.PI / 2]) expect(rectState(sec, PE, theta, capacityAt(sec, PE, theta, pu)!.c).n).toBeCloseTo(pu, 5);
  });

  it('does not read the strain: a tension-controlled section in compression past the limit still takes 0.70', () => {
    const s = { b: 0.3, h: 0.5, layers: [{ depth: 0.44, area: 4e-4 }, { depth: 0.06, area: 4e-4 }] };
    const st = stripState(s, PE, 0.14);
    expect(st.epsT).toBeGreaterThan(0.005);
    expect(st.n).toBeGreaterThan(0.1 * 21 * 0.15 * 1000 / 0.7);
    expect(st.phi).toBe(0.7);
  });

  it('balances at c = d·0.003/(0.003 + fy/Es) and caps φPn at 0.80·0.70·Po', () => {
    expect(balancedAxis(PE, 0.34)).toBeCloseTo(0.34 * 3 / 5.1, 12);
    const sec = { b: 0.4, h: 0.4, bars: [-1, 1].flatMap((x) => [-1, 1].map((y) => ({ x: x * 0.14, y: y * 0.14, area: 5e-4 }))) };
    expect(axialLimits(sec, PE).max).toBeCloseTo(0.8 * 0.7 * (0.85 * 21 * (0.16 - 20e-4) + 420 * 20e-4) * 1000, 3);
    expect(rectState(sec, PE, Math.PI / 2, balancedAxis(PE, 0.34)).phi).toBe(0.7);
  });
});

describe('E.060 beams', () => {
  it('Mcr on the gross section by hand, rectangular and T, the flange either side', () => {
    const fr = 0.62 * Math.sqrt(21) * 1000;
    expect(crackingMoment({ b: 0.3, h: 0.5 }, 21, true)).toBeCloseTo(fr * 0.3 * 0.25 / 6, 9);
    const t = { b: 0.2, h: 0.5, flange: { bf: 0.8, hf: 0.1 } };
    const top = (0.1 * 0.25 + 0.06 * 0.05) / 0.16, ig = 0.2 * 0.125 / 12 + 0.1 * (0.25 - top) ** 2 + 0.6 * 0.001 / 12 + 0.06 * (top - 0.05) ** 2;
    expect(crackingMoment(t, 21, true)).toBeCloseTo(fr * ig / (0.5 - top), 9);
    expect(crackingMoment(t, 21, false)).toBeCloseTo(fr * ig / top, 9);
  });

  it('least steel: 0.22·√f\'c/fy·bw·d in a rectangle, φMn = 1.2·Mcr where the flange is in tension', () => {
    expect(minBeamSteel(PE, 0.3, 0.44)).toBeCloseTo(0.22 * Math.sqrt(21) / 420 * 0.132 * 1e4, 9);
    expect(minArea(PE, { b: 0.3, h: 0.5 }, 0.44, 'pos')).toBeCloseTo(minBeamSteel(PE, 0.3, 0.44), 9);
    const t = { b: 0.2, h: 0.5, flange: { bf: 0.8, hf: 0.1 } }, as = crackingSteel(PE, t, 0.44, false, 1.2);
    expect(minArea(PE, t, 0.44, 'neg')).toBe(as);
    expect(as).toBeGreaterThan(minBeamSteel(PE, 0.2, 0.44));
    expect(stripCapacity({ b: 0.2, h: 0.5, layers: [{ depth: 0.44, area: as * 1e-4 }] }, PE)).toBeCloseTo(1.2 * crackingMoment(t, 21, false), 6);
    for (const sagging of [true, false]) expect(crackingSteel(PE, t, 0.44, sagging, 1.2)).toBeCloseTo(designFlexure({ b: 0.2, h: 0.5, ...(sagging ? { flange: t.flange } : {}) }, PE, 1.2 * crackingMoment(t, 21, sagging), 0, 0.44, 0.06).as, 6);
    expect(lineCodeOf(E060_SET).minBottom(beamCtx, 0.2, 0.44, { demand: t, sagging: false })).toBe(as);
  });

  it('φ = 0.85 in shear', () => {
    const s = shearState(PE, 0.3, 0.44, 150, 0);
    expect(s.avReq).toBeCloseTo((150 / 0.85 - 0.17 * Math.sqrt(21) * 132) / (420e3 * 0.44) * 1e4, 9);
  });

  it('Z = fs·∛(dc·Act) with fs = 0.60·fy: 2Ø20 in 30 cm by hand, and the spacing that reaches 26 kN/mm', () => {
    const { z, count } = crackZ([{ dia: 20, count: 2 }], { b: 0.3 }, { cover: 0.04 }, 420, 10);
    expect(z).toBeCloseTo(252 * Math.cbrt(60 * 2 * 60 * 300 / 2) / 1000, 9);
    expect(count).toBe(2);
    const s = zSpacing(420, 0.06);
    expect(252 * Math.cbrt(60 * 2 * 60 * s * 1000) / 1000).toBeCloseTo(26, 9);
    expect(crackZ([{ dia: 20, count: 2 }], { b: 0.4 }, { cover: 0.05 }, 420, 10).count).toBe(4);
    expect(skinSpacing(PE, 0.05)).toBeCloseTo((380 * 250 / 252 - 125) / 1000, 9);
  });

  it('ℓd by table 12.1 and 12.2.3, and the compression lap 1.3 times longer under 21 MPa', () => {
    const r = Math.sqrt(21);
    expect(ldOf(PE, 16, false, true)).toBeCloseTo(420 / (2.6 * r) * 0.016, 9);
    expect(ldOf(PE, 25, false, true)).toBeCloseTo(420 / (2.1 * r) * 0.025, 9);
    expect(ldOf(PE, 16)).toBeCloseTo(0.8 * 420 / (1.1 * r) * 0.016, 9);
    expect(ldOf(PE, 25)).toBeCloseTo(420 / (1.1 * r) * 0.025, 9);
    expect(compressionLapOf(aci08Mat({ fc: 17.5, fy: 420 }, E060_SET), 20)).toBeCloseTo(1.3 * 0.071 * 420 * 0.02, 9);
  });

  it('no bar ends in the tension zone on closer stirrups alone', () => {
    const input = { theoretical: 1, d: 0.44, diameterMm: 16, stations: [{ x: 1, v: 95 }, { x: 2, v: 95 }], vn: 100, b: 0.3, fy: 420, continuingDoubleArea: false, inTensionZone: true, towardEnd: true, pastNeed: { length: 1, development: 0.5 } };
    expect(lineCodeOf(E060_SET).cutoff(input).legality).toBe('illegal');
    expect(lineCodeOf({ ...E060_SET, cutWithStirrups: true }).cutoff(input).legality).toBe('extraStirrups');
  });

  const L = 6;
  const stations = Array.from({ length: 33 }, (_, i) => { const x = (i / 32) * L; return { x, pos: 120 * (1 - (2 * x / L - 1) ** 2), neg: 0, v: 80 * Math.abs(1 - 2 * x / L) }; });
  const beam: BeamDemand = {
    key: 'beam:1:0', name: 'V1', length: L, b: 0.3, h: 0.5,
    start: env(0, 0, 0), span: env(3, 120, 0), end: env(L, 0, 0),
    negAny: { value: 0 }, nNegAny: 0, vu: { value: 80 }, nAtV: 0, tu: { value: 0 },
    combos: [{ combo: 'U', mStart: 0, mSpan: 120, mEnd: 0, mPos: 120, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: 80, nV: 0, t: 0 }],
    env: stations, line: { group: 1, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'V' },
  };

  it('proposes a beam that verifies, by its own clauses, and more bars where Z asks them', () => {
    const r = e060Rules.beamRow(beam, beamCtx, undefined, f);
    expect(failed(r)).toEqual([]);
    expect(line(r, 'rcSheets.v.crack')).toMatchObject({ clause: '9.9.3', capacity: '≤ 26 kN/mm' });
    expect(line(r, 'rcSheets.v.minBottom')!.clause).toBe('10.5.1, 10.5.2, 10.5.3');
    expect(e060Rules.beamLine([r], beamCtx, undefined, f).utilization).toBeLessThanOrEqual(1 + 1e-6);
    const wide = e060Rules.beamRow({ ...beam, b: 0.6 }, beamCtx, undefined, f);
    expect(failed(wide)).toEqual([]);
    expect(crackZ(wide.adopted.bottom, { b: 0.6 }, beamCtx, 420, wide.adopted.stirrups.dia).z).toBeLessThanOrEqual(26);
  });
});

const column = (over: Partial<ColumnDemand> = {}): ColumnDemand => ({ key: 'column:1:0', name: 'C1', b: 0.35, h: 0.4, length: 3, lu: 2.6, psiTop: 1, psiBot: 1, cases: [
  { combo: 'U', pu: 900, mxTop: 60, mxBot: -40, myTop: 20, myBot: -15, vx: 30, vy: 15 },
], ...over });
const colCtx = { mat: M, cover: 0.04, tieDia: 10, diameters: [12, 16, 20, 25] };

describe('E.060 columns', () => {
  it('a column that verifies, ties of 8 mm, 3/8" and 1/2" by the bar, 6 % of steel at most', () => {
    const r = e060Rules.columnRow(column(), colCtx, undefined, f);
    expect(failed(r)).toEqual([]);
    expect([16, 19, 25, 32].map(E060_SET.tieDia)).toEqual([8, 9.5, 9.5, 12.7]);
    const cage = { corner: 25, nx: 4, dx: 25, ny: 4, dy: 25, tieDia: 10, tieSpacing: 0.15 };
    expect(line(e060Rules.columnRow(column({ b: 0.4, h: 0.4 }), colCtx, cage, f), 'rcSheets.v.rhoMax')).toMatchObject({ ok: false });
  });

  it('Cm no less than 0.4 in double curvature (10.12.3)', () => {
    const cs = { combo: 'U', pu: 600, puD: 0, mxTop: 60, mxBot: -60, myTop: 0, myBot: 0, vx: 0, vy: 0 };
    const a = axis({ ...column(), b: 0.25, h: 0.25, lu: 4 }, PE, cs, 'x');
    expect(a.slender).toBe(true);
    expect(a.delta).toBeCloseTo(Math.max(1, 0.4 / (1 - 600 / (0.75 * a.pc))), 9);
  });

  it('k·ℓu/r past 100 fails (10.11.5)', () => {
    const thin = e060Rules.columnRow(column({ b: 0.2, h: 0.4, lu: 6.2, length: 6.4 }), colCtx, undefined, f);
    expect(line(thin, 'rcSheets.aci08.v.slenderness')).toMatchObject({ ok: false, clause: '10.11.5' });
    expect(line(e060Rules.columnRow(column(), colCtx, undefined, f), 'rcSheets.aci08.v.slenderness')!.ok).toBe(true);
  });
});

describe('E.060 walls and slabs', () => {
  const W = aci08Mat({ fc: 25, fy: 420 }, E060_SET);
  const wallCtx = { mat: { fc: 25, fy: 420 }, cover: 0.02, barDia: 10, diameters: [8, 10, 12, 16] };
  const w: WallDemand = { key: 'wall:1', name: 'T1', length: 3, height: 3, thickness: 0.2, combos: [{ combo: 'U', pu: 900, mu: 900, vu: 300, muV: 3, muH: 2 }] };

  it('Vn = Acw·(αc·√f\'c + ρh·fy) ≤ 0.83·√f\'c·Acw, αc from 0.25 at hm/ℓm = 1.5 to 0.17 at 2', () => {
    expect([1, 1.5, 1.75, 2, 5].map((x) => +alphaC(x).toFixed(9))).toEqual([0.25, 0.25, 0.21, 0.17, 0.17]);
    expect(wallShear(W, 3, 0.2, 0.0025, 0, 1).phiVn).toBeCloseTo(0.85 * (0.25 * 5 + 0.0025 * 420) * 600, 6);
    expect(wallShear(W, 3, 0.2, 0.0025, 0, 3).phiVn).toBeCloseTo(0.85 * (0.17 * 5 + 0.0025 * 420) * 600, 6);
    expect(wallShear(W, 3, 0.2, 0.03, 0, 1).phiVn).toBeCloseTo(0.85 * 0.83 * 5 * 600, 6);
    expect(wallShear(W, 3, 0.2, 0.0025, -300, 3).vc).toBeCloseTo(0.17 * 5 * 600 * (1 - 0.29 * 0.5), 6);
  });

  it('0.0020 and 0.0015 up to 0.085·φ·√f\'c·Acw, 0.0025 past it, and two curtains over 20 cm', () => {
    const limit = 0.085 * 0.85 * 5 * 600;
    const rho = (vu: number, thickness = 0.2) => e060Rules.wallRow({ ...w, thickness, combos: [{ ...w.combos[0]!, vu }] }, wallCtx, undefined, f);
    const low = rho(limit * 0.99), high = rho(limit * 1.01);
    expect(failed(low)).toEqual([]);
    expect(failed(high)).toEqual([]);
    const limits = (vu: number) => wallLimits({ ...w, combos: [{ ...w.combos[0]!, vu }] }, wallCtx, W, { vertical: 10, horizontal: 10 }, 0.0025);
    expect(limits(limit * 0.99)).toMatchObject({ rhoT: 0.002, rhoL: 0.0015 });
    expect(limits(limit * 1.01)).toMatchObject({ rhoT: 0.0025, rhoL: 0.0025 });
    expect([low.adopted.curtains, rho(200, 0.25).adopted.curtains]).toEqual([1, 2]);
  });

  it('a wall thinner than a twenty-fifth of its height fails (21.9.3.2)', () => {
    const r = e060Rules.wallRow({ ...w, thickness: 0.11 }, wallCtx, undefined, f);
    expect(line(r, 'rcSheets.v.wallThickness')).toMatchObject({ ok: false, clause: '21.9.3.2' });
  });

  it('a slab takes 0.0018·b·h at 40 cm at most', () => {
    const s: SlabDemand = { key: 'slab:1', name: 'L1', lx: 4, ly: 5, h: 0.25, m: { bottomX: { value: 10 }, bottomY: { value: 1 }, topX: { value: 0 }, topY: { value: 0 } }, q: { x: { value: 20 }, y: { value: 15 } } };
    const r = e060Rules.slabRow(s, { mat: M, cover: 0.02, diameters: [8, 10, 12] }, undefined, f);
    expect(failed(r)).toEqual([]);
    expect(r.faces.bottomY.asReq).toBeCloseTo(4.5, 9);
    expect(r.faces.bottomX.sMax).toBeCloseTo(0.4, 12);
  });

  it('stairs under 1.4·CM + 1.7·CV, and more steel over a rib\'s support than under its span', () => {
    expect(stairRules('e060-2009').wu(5, 2)).toBeCloseTo(10.4, 12);
    expect(stairRules('nsr10-c-2010').wu(5, 2)).toBeCloseTo(9.2, 12);
    const shape = { bw: 0.1, h: 0.2, hf: 0.05, bf: 0.4 }, ribs = ribRules('e060-2009');
    expect(ribs.asMin(0.1, 0.17, M, { shape, sagging: false })).toBeGreaterThan(ribs.asMin(0.1, 0.17, M, { shape, sagging: true }));
  });
});

describe('E.060 deflection (9.6.2.3, 9.6.2.4)', () => {
  it('Ig up to Mcr, Icr past it, and midspan counted twice with each continuous end', () => {
    expect([crackedPastMcr(10, 4, 20, 20), crackedPastMcr(10, 4, 20, 21)]).toEqual([10, 4]);
    expect(averagedInertia(6, [])).toBe(6);
    expect(averagedInertia(6, [3])).toBeCloseTo((3 + 12) / 3, 12);
    expect(averagedInertia(6, [3, 9])).toBeCloseTo((3 + 9 + 12) / 4, 12);
  });

  it('a span continuous at one end by hand: Δ = K/(Ec·Ie) with Ie = (Ie2 + 2·Ie3)/3', () => {
    const icr = 1e-3, rule = aciDeflection({ crackedInertia: ({ As }) => ({ Icr: As, kd: 0 }), effectiveInertia: () => NaN }, E060_SET);
    const section = (As: number, AsPrime: number): DeflectionSection => ({ b: 0.3, h: 0.5, d: 0.44, dPrime: 0.06, As, AsPrime, AsReq: As });
    const state = (k: number, m: number): LoadState => ({ k, m });
    const input: DeflectionInput = {
      member: 'beam', section: section(icr, 0), atSupports: { end: section(0, 2 * icr) }, L: 8, ends: 'oneEnd', fc: 21, fy: 420, settings: { supports: 'none', always: true },
      service: { dead: state(100, 50), live: state(60, 30), roof: state(0, 0), along: { dead: [0, 50, -20], live: [0, 30, -60], roof: [0, 0, 0] }, names: { dead: 'D', live: 'L', roof: '' } },
    };
    const ig = 0.3 * 0.125 / 12, ec = 4700 * Math.sqrt(21) * 1000;
    const total = 160 / (ec * (2 * icr + 2 * icr) / 3), dead = 100 / (ec * (ig + 2 * icr) / 3);
    expect(rule.check(input, f).line.demand).toBe(`Δ = ${f((total - dead) * 1000, 1)} mm`);
    const { atSupports: _, ...alone } = input;
    expect(rule.check(alone, f).line.demand).toBe(`Δ = ${f((160 - 100) / (ec * icr) * 1000, 1)} mm`);
  });
});

describe('E.060 clauses', () => {
  it('follow its own numbering, never an 318-08 clause it moved', () => {
    expect(E060_SET.ref('11.2.1.1, 11.4.5')).toBe('11.3.1.1, 11.5.5');
    expect(E060_SET.ref('11.11.2.1, 11.11.7.2')).toBe('11.12.2.1, 11.12.6.2');
    expect(E060_SET.ref('11.9')).toBe('11.10');
    expect(E060_SET.ref('10.5.1, 10.5.3')).toBe('10.5.1, 10.5.2, 10.5.3');
    expect(E060_SET.ref('7.12.2, 7.12.2.1')).toBe('9.7.2');
    expect(E060_SET.ref('9.5.2, Tabla 9.5(b)')).toBe('9.6.2, Tabla 9.2');
    expect(optionRule('torsion', 'e060-2009').clause).toBe('E.060 11.6.2.2');
  });

  it('names its concretes in kg/cm²', () => {
    expect(concreteClassOf('e060-2009', 21).name).toBe("f'c 210 kg/cm²");
  });
});
