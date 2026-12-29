import { describe, it, expect } from 'vitest';
import type { BeamDemand, SectionEnv } from '../../beam-row';
import type { ColumnDemand } from '../../column-row';
import type { WallDemand } from '../../wall-row';
import type { SlabDemand } from '../../slab-row';
import type { PunchingDemand } from '../../punching-row';
import { makeFmt } from '../../format';
import { rulesFor } from '../../codes';
import { SHEET_CODES, sheetCodeOfOption, type SheetCode } from '../../types';
import { concreteClasses, concreteModulus } from '../../concrete-classes';
import { columnTieLayout } from '../../column-ties';
import { bransonInertia } from '../../deflection';
import { DS60_SET, E060_SET, NSR10_SET, aci08Mat, castOver300, compressionLapOf, crackSpacing, ldOf, ldcOf, ldhOf, minBeamSteel, phiOf, tensionLapOf, type Aci08Set } from '../basis';
import { designFlexure, stripAtAxial, stripCapacity } from '../section';
import { axialLimits } from '../biaxial';
import { leastSteel } from '../beam-flexure';
import { shearState, torsionState, vcOf } from '../beam-shear';
import { axis, tieMaxOf } from '../column-design';
import { wallShear } from '../wall-design';
import { vcPunching } from '../punching';
import { ds60Rules, nsr10Rules } from '..';

const f = makeFmt('.');
const M = { fc: 21, fy: 420 };
const CO = aci08Mat(M, NSR10_SET), CL = aci08Mat({ fc: 25, fy: 420 }, DS60_SET);
const SETS = [['nsr10-c-2010', nsr10Rules], ['ds60-2011', ds60Rules]] as const;
const env = (x: number, pos: number, neg: number, n = 0): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: n, nNeg: n });
const beamCtx = { mat: M, cover: 0.04, stirrupDia: 10, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const failed = (r: { verifications: Array<{ ok: boolean; label: string }> }) => r.verifications.filter((v) => !v.ok).map((v) => v.label);

describe('ACI 318-08 materials (8.5.1, 9.3.2, 10.2.7.3)', () => {
  it('β1 = 0.85 up to 28 MPa, 0.05 less each 7 MPa, 0.65 at the least; Ec = 4700·√f\'c', () => {
    expect(aci08Mat({ fc: 28, fy: 420 }, NSR10_SET).beta1).toBe(0.85);
    expect(aci08Mat({ fc: 35, fy: 420 }, NSR10_SET).beta1).toBeCloseTo(0.8, 12);
    expect(aci08Mat({ fc: 70, fy: 420 }, NSR10_SET).beta1).toBe(0.65);
    expect(CO.ec).toBeCloseTo(21538.1, 1);
    expect(concreteModulus('nsr10-c-2010', 21)).toBe(21538);
  });

  it('φ = 0.65 up to εt = 0.002, 0.90 from 0.005 and linear between, which 318-19 moves to εty + 0.003', () => {
    expect(phiOf(CO, 0.001)).toBe(0.65);
    expect(phiOf(CO, 0.004)).toBeCloseTo(0.65 + 0.25 * 2 / 3, 12);
    expect(phiOf(CO, 0.005)).toBeCloseTo(0.9, 12);
    expect(phiOf(aci08Mat({ fc: 21, fy: 280 }, NSR10_SET), 0.0014)).toBe(0.65);
  });

  it('clauses carry NSR-10\'s C and stay bare under DS 60', () => {
    expect(NSR10_SET.ref('10.5.1, Tabla 9.5(a)')).toBe('C.10.5.1, Tabla C.9.5(a)');
    expect(DS60_SET.ref('10.5.1, Tabla 9.5(a)')).toBe('10.5.1, Tabla 9.5(a)');
  });
});

describe('flexure (10.2, 10.3, 10.5)', () => {
  it('φMn of a singly reinforced section by hand: 4Ø16 in 30×50, d = 0.44, f\'c 21', () => {
    const as = 4 * Math.PI * 0.016 ** 2 / 4, a = as * 420 / (0.85 * 21 * 0.3);
    expect(stripCapacity({ b: 0.3, h: 0.5, layers: [{ depth: 0.44, area: as }] }, CO)).toBeCloseTo(0.9 * as * 420e3 * (0.44 - a / 2), 1);
  });

  it('designs back the moment it was given, with compression steel once εt = 0.005 would be passed', () => {
    const one = designFlexure({ b: 0.3, h: 0.5 }, CO, 120, 0, 0.44, 0.06);
    expect(one.asComp).toBe(0);
    expect(stripCapacity({ b: 0.3, h: 0.5, layers: [{ depth: 0.44, area: one.as * 1e-4 }] }, CO)).toBeCloseTo(120, 0);
    const two = designFlexure({ b: 0.3, h: 0.5 }, CO, 330, 0, 0.44, 0.06);
    expect(two.asComp).toBeGreaterThan(0);
    expect(two.epsT).toBeGreaterThanOrEqual(0.004 - 1e-9);
    expect(stripCapacity({ b: 0.3, h: 0.5, layers: [{ depth: 0.44, area: two.as * 1e-4 }, { depth: 0.06, area: two.asComp * 1e-4 }] }, CO)).toBeGreaterThanOrEqual(330 * 0.995);
  });

  it('compression raises φMn below balance and tension lowers it', () => {
    const s = { b: 0.3, h: 0.5, layers: [{ depth: 0.44, area: 8e-4 }] };
    expect(stripAtAxial(s, CO, 200)!.phiMn).toBeGreaterThan(stripAtAxial(s, CO, 0)!.phiMn);
    expect(stripAtAxial(s, CO, -100)!.phiMn).toBeLessThan(stripAtAxial(s, CO, 0)!.phiMn);
  });

  it('As,min = max(0.25·√f\'c; 1.4)/fy·bw·d, or a third over what the analysis asks', () => {
    expect(minBeamSteel(CO, 0.3, 0.44)).toBeCloseTo(1.4 / 420 * 0.3 * 0.44 * 1e4, 9);
    expect(minBeamSteel(aci08Mat({ fc: 49, fy: 420 }, NSR10_SET), 0.3, 0.44)).toBeCloseTo(0.25 * 7 / 420 * 0.3 * 0.44 * 1e4, 9);
    expect(leastSteel(1, 4.4)).toBeCloseTo(4 / 3, 12);
    expect(leastSteel(10, 4.4)).toBe(4.4);
  });

  it('7.12.2.1: 0.0020 under grade 420, 0.0018 at it, 0.0018·420/fy past it', () => {
    expect(NSR10_SET.shrinkage(280)).toBe(0.002);
    expect(NSR10_SET.shrinkage(420)).toBeCloseTo(0.0018, 12);
    expect(NSR10_SET.shrinkage(520)).toBeCloseTo(0.0018 * 420 / 520, 12);
  });

  it('10.6.4: s = min(380·280/fs − 2.5·cc; 300·280/fs) with fs = ⅔·fy', () => {
    expect(crackSpacing(420, 0.05)).toBeCloseTo((380 - 125) / 1000, 9);
    expect(crackSpacing(420, 0.02)).toBeCloseTo(0.3, 9);
  });
});

describe('shear and torsion (11.2, 11.4, 11.5)', () => {
  it('Vc = 0.17·√f\'c·bw·d, up with compression by Nu/14Ag and down with tension by 0.29·Nu/Ag, √f\'c at 8.3 at most', () => {
    const vc = 0.17 * Math.sqrt(21) * 0.3 * 0.44 * 1000;
    expect(vcOf(CO, 0.3, 0.44)).toBeCloseTo(vc, 9);
    expect(vcOf(CO, 0.3, 0.44, 300, 0.15)).toBeCloseTo(vc * (1 + 2 / 14), 9);
    expect(vcOf(CO, 0.3, 0.44, -300, 0.15)).toBeCloseTo(vc * (1 - 0.58), 9);
    expect(vcOf(CO, 0.3, 0.44, -900, 0.15)).toBe(0);
    expect(vcOf(aci08Mat({ fc: 80, fy: 420 }, NSR10_SET), 0.3, 0.44)).toBeCloseTo(0.17 * 8.3 * 0.132 * 1000, 9);
  });

  it('Av/s = (Vu/φ − Vc)/(fyt·d); the spacing halves past 0.33·√f\'c·bw·d', () => {
    const s = shearState(CO, 0.3, 0.44, 150, 0);
    expect(s.avReq).toBeCloseTo((200 - s.vc) / (420e3 * 0.44) * 1e4, 9);
    expect(s.sMax).toBeCloseTo(0.22, 12);
    expect(shearState(CO, 0.3, 0.44, 260, 0).sMax).toBeCloseTo(0.11, 12);
    expect(s.avMin).toBeCloseTo(0.35 * 0.3 / 420 * 1e4, 9);
  });

  it('torsion past φ·0.083·√f\'c·Acp²/pcp; compatibility stops at φ·0.33·√f\'c·Acp²/pcp', () => {
    const sh = shearState(CO, 0.3, 0.44, 60, 0), k = 0.75 * Math.sqrt(21) * 0.0225 / 1.6 * 1000;
    const t = torsionState(CO, beamCtx, 0.3, 0.5, sh, 30, 'equilibrium', 10);
    expect(t.threshold).toBeCloseTo(0.083 * k, 9);
    const aoh = (0.3 - 0.09) * (0.5 - 0.09), ph = 2 * (0.21 + 0.41);
    expect(t.atS).toBeCloseTo(30 / (0.75 * 2 * 0.85 * aoh * 420e3) * 1e4, 9);
    expect(t.sMax).toBeCloseTo(ph / 8, 12);
    expect(torsionState(CO, beamCtx, 0.3, 0.5, sh, 30, 'compatibility', 10).tuDesign).toBeCloseTo(0.33 * k, 9);
    expect(torsionState(CO, beamCtx, 0.3, 0.5, sh, 0.082 * k, 'equilibrium', 10).design).toBe(false);
  });
});

describe('development and laps (12.2, 12.3, 12.5, 12.15, 12.16)', () => {
  it('puts the Ø20 bar with the small ones only where the code names it there', () => {
    const at = (set: Aci08Set, dia: number, well = true) => ldOf(aci08Mat({ fc: 25, fy: 420 }, set), dia, false, well) / dia;
    expect(at(NSR10_SET, 20)).toBeCloseTo(at(NSR10_SET, 16), 12);
    for (const [set, good, poor] of [[DS60_SET, 2.1 / 1.7, 1.4 / 1.1], [E060_SET, 2.6 / 2.1, 1 / 0.8]] as const) {
      expect(at(set, 19)).toBeCloseTo(at(set, 16), 12);
      expect(at(set, 20) / at(set, 16)).toBeCloseTo(good, 12);
      expect(at(set, 20, false) / at(set, 16, false)).toBeCloseTo(poor, 12);
    }
  });

  it('ℓd: fy/(2.1·√f\'c)·db up to Ø19 and fy/(1.7·√f\'c)·db past it, 1.3 over 300 mm of concrete, half as much again without room', () => {
    const r = Math.sqrt(21);
    expect(ldOf(CO, 16, false, true)).toBeCloseTo(420 / (2.1 * r) * 0.016, 9);
    expect(ldOf(CO, 25, false, true)).toBeCloseTo(420 / (1.7 * r) * 0.025, 9);
    expect(ldOf(CO, 16, true, true)).toBeCloseTo(1.3 * 420 / (2.1 * r) * 0.016, 9);
    expect(ldOf(CO, 16)).toBeCloseTo(420 / (1.4 * r) * 0.016, 9);
    expect(ldOf(CO, 25)).toBeCloseTo(420 / (1.1 * r) * 0.025, 9);
    expect(castOver300(0.5, 0.04, 16)).toBe(true);
    expect(castOver300(0.3, 0.04, 16)).toBe(false);
  });

  it('hooks, compression and laps', () => {
    expect(ldhOf(M, 20)).toBeCloseTo(0.24 * 420 / Math.sqrt(21) * 0.02, 9);
    expect(ldcOf(M, 20)).toBeCloseTo(Math.max(0.24 * 420 / Math.sqrt(21), 0.043 * 420) * 0.02, 9);
    expect(compressionLapOf(CO, 20)).toBeCloseTo(0.071 * 420 * 0.02, 9);
    expect(tensionLapOf(0.8)).toBeCloseTo(1.04, 12);
    expect(tensionLapOf(0.1)).toBe(0.3);
  });
});

const column = (over: Partial<ColumnDemand> = {}, pu = 900): ColumnDemand => ({ key: 'column:1:0', name: 'C1', b: 0.35, h: 0.4, length: 3, lu: 2.6, psiTop: 1, psiBot: 1, cases: [
  { combo: 'U', pu, mxTop: 60, mxBot: -40, myTop: 20, myBot: -15, vx: 30, vy: 15 },
], ...over });
const colCtx = { mat: M, cover: 0.04, tieDia: 10, diameters: [12, 16, 20, 25] };

describe('columns (7.10.5, 10.3.6, 10.9, 10.10)', () => {
  it('φPn,max: 0.75·0.65·Po under NSR-10 and 0.80·0.65·Po under DS 60', () => {
    const sec = { b: 0.4, h: 0.4, bars: [-1, 1].flatMap((x) => [-1, 1].map((y) => ({ x: x * 0.14, y: y * 0.14, area: 5e-4 }))) };
    const po = (0.85 * 21 * (0.16 - 20e-4) + 420 * 20e-4) * 1000;
    expect(axialLimits(sec, CO).max).toBeCloseTo(0.75 * 0.65 * po, 3);
    expect(axialLimits(sec, aci08Mat(M, DS60_SET)).max).toBeCloseTo(0.8 * 0.65 * po, 3);
  });

  it('slender past 34 − 12·M1/M2 ≤ 40, and then δns = Cm/(1 − Pu/(0.75·Pc)) on EI = 0.4·Ec·Ig/(1 + βdns)', () => {
    const cs = { combo: 'U', pu: 600, puD: 360, mxTop: 40, mxBot: 40, myTop: 0, myBot: 0, vx: 0, vy: 0 };
    const r = axis({ ...column(), b: 0.3, h: 0.3, lu: 3.5 }, CO, cs, 'x');
    expect(r.lim).toBeCloseTo(22, 12);
    expect(r.klr).toBeCloseTo(3.5 / 0.09, 9);
    const pc = Math.PI ** 2 * (0.4 * CO.ec * 1000 * 0.3 ** 4 / 12 / 1.6) / 3.5 ** 2;
    expect(r.pc).toBeCloseTo(pc, 6);
    expect(r.delta).toBeCloseTo(1 / (1 - 600 / (0.75 * pc)), 9);
    expect(r.total).toBeCloseTo(r.delta * 40, 9);
    expect(axis({ ...column(), b: 0.3, h: 0.3, lu: 3.5 }, CO, { ...cs, mxBot: -40 }, 'x').slender).toBe(false);
  });

  it('ties: 16·db, 48·de and the least side; Ø10 up to Ø32 under NSR-10, a third of the bar under DS 60', () => {
    expect(tieMaxOf(16, 10, 0.4)).toBeCloseTo(0.256, 12);
    expect(tieMaxOf(25, 8, 0.4)).toBeCloseTo(0.384, 12);
    expect(tieMaxOf(25, 10, 0.3)).toBe(0.3);
    expect([16, 25, 32, 36].map(NSR10_SET.tieDia)).toEqual([10, 10, 10, 12]);
    expect([16, 18, 22, 25, 32, 36].map(DS60_SET.tieDia)).toEqual([6, 6, 8, 10, 12, 12]);
  });

  it.each(SETS)('%s proposes a column that verifies with 1 % to 4 % of steel, its ties cited by its own clause', (code, rules) => {
    const r = rules.columnRow(column(), colCtx, undefined, f);
    expect(failed(r)).toEqual([]);
    expect(r.checks.area / (0.14 * 1e4)).toBeGreaterThanOrEqual(0.01 - 1e-9);
    expect(r.checks.area / (0.14 * 1e4)).toBeLessThanOrEqual(0.04 + 1e-9);
    const layout = columnTieLayout(r, code);
    expect(layout.notes).toContain('rcSheets.elev.n.oneSpacingAci08');
    expect(layout.zones.map((z) => z.clause).join(' ')).toContain(code === 'nsr10-c-2010' ? 'C.7.10.5.2' : '7.10.5.2');
    expect(layout.zones.map((z) => z.clause).join(' ')).not.toContain('§');
  });

  it('5 % of steel fails NSR-10\'s 4 % and passes DS 60\'s 8 %, until the bars lap', () => {
    const cage = { corner: 25, nx: 3, dx: 25, ny: 3, dy: 25, tieDia: 10, tieSpacing: 0.15 };
    const d = column({ b: 0.4, h: 0.4 }), rho = (r: ReturnType<typeof nsr10Rules.columnRow>, label = 'rcSheets.v.rhoMax') => r.verifications.find((v) => v.label === label);
    expect(rho(nsr10Rules.columnRow(d, colCtx, cage, f))!.ok).toBe(false);
    expect(rho(ds60Rules.columnRow(d, colCtx, cage, f))!.ok).toBe(true);
    expect(rho(ds60Rules.columnRow(d, colCtx, cage, f, { fromBelow: true, belowDia: 25 }), 'rcSheets.aci08.v.rhoSplice')!.ok).toBe(false);
  });

  it('more axial force never lowers the use past balance', () => {
    const cage = { corner: 20, nx: 1, dx: 20, ny: 1, dy: 20, tieDia: 10, tieSpacing: 0.15 };
    const use = (pu: number) => nsr10Rules.columnRow(column({}, pu), colCtx, cage, f).verifications.find((v) => v.label === 'rcSheets.v.biaxial')!.ratio!;
    expect(use(1700)).toBeGreaterThan(use(1400));
  });
});

describe('beam, slab, wall and punching rows', () => {
  const L = 6;
  const stations = Array.from({ length: 33 }, (_, i) => { const x = (i / 32) * L; return { x, pos: 120 * (1 - (2 * x / L - 1) ** 2), neg: 0, v: 80 * Math.abs(1 - 2 * x / L) }; });
  const d: BeamDemand = {
    key: 'beam:1:0', name: 'V1', length: L, b: 0.3, h: 0.5,
    start: env(0, 0, 0), span: env(3, 120, 0), end: env(L, 0, 0),
    negAny: { value: 0 }, nNegAny: 0, vu: { value: 80 }, nAtV: 0, tu: { value: 0 },
    combos: [{ combo: 'U', mStart: 0, mSpan: 120, mEnd: 0, mPos: 120, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: 80, nV: 0, t: 0 }],
    env: stations, line: { group: 1, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'V' },
  };

  it.each(SETS)('%s proposes a beam that verifies and a line that covers its envelope', (code, rules) => {
    const r = rules.beamRow(d, beamCtx, undefined, f);
    expect(failed(r)).toEqual([]);
    expect(r.flexure.find((x) => x.section === 'span' && x.sign === 'pos')!.phiMn).toBeGreaterThanOrEqual(120);
    expect(rules.beamLine([r], beamCtx, undefined, f).utilization).toBeLessThanOrEqual(1 + 1e-6);
    const clauses = r.verifications.map((v) => v.clause ?? '');
    expect(clauses.every((c) => !c.includes('§'))).toBe(true);
    if (code === 'nsr10-c-2010') expect(clauses.filter((c) => /^\d/.test(c))).toEqual([]);
  });

  it('a beam too small for its shear fails instead of taking closer stirrups', () => {
    const r = nsr10Rules.beamRow({ ...d, vu: { value: 520 }, combos: d.combos.map((k) => ({ ...k, v: 520 })), env: stations.map((s) => ({ ...s, v: s.v * 6.5 })) }, beamCtx, undefined, f);
    expect(failed(r)).toContain('rcSheets.aci08.v.ceiling');
  });

  it('a beam under torsion gets closed stirrups and longitudinal bars', () => {
    const r = nsr10Rules.beamRow({ ...d, tu: { value: 15 }, combos: d.combos.map((k) => ({ ...k, t: 15 })) }, beamCtx, undefined, f);
    expect(r.req.torsionNeglected).toBe(false);
    expect(r.req.al).toBeGreaterThan(0);
    expect(failed(r)).toEqual([]);
  });

  it.each(SETS)('%s: a slab gets 0.0018·b·h and verifies', (_code, rules) => {
    const s: SlabDemand = { key: 'slab:1', name: 'L1', lx: 4, ly: 5, h: 0.12, m: { bottomX: { value: 10 }, bottomY: { value: 1 }, topX: { value: 0 }, topY: { value: 0 } }, q: { x: { value: 20 }, y: { value: 15 } } };
    const r = rules.slabRow(s, { mat: M, cover: 0.02, diameters: [8, 10, 12] }, undefined, f);
    expect(failed(r)).toEqual([]);
    expect(r.faces.bottomY.asReq).toBeCloseTo(0.0018 * 0.12 * 1e4, 6);
  });

  const w: WallDemand = { key: 'wall:1', name: 'T1', length: 3, height: 3, thickness: 0.2, combos: [{ combo: 'U', pu: 900, mu: 900, vu: 300, muV: 3, muH: 2 }] };
  const wallCtx = { mat: { fc: 25, fy: 420 }, cover: 0.02, barDia: 10, diameters: [8, 10, 12, 16, 20] };

  it.each(SETS)('%s: a wall that verifies; DS 60 puts two curtains in 20 cm', (code, rules) => {
    const r = rules.wallRow(w, wallCtx, undefined, f);
    expect(failed(r)).toEqual([]);
    if (code === 'ds60-2011') expect(r.adopted.curtains).toBe(2);
  });

  it('wall shear: φ = 0.75 on 0.8·ℓw (11.9) and φ = 0.60 on ℓw under DS 60 (21.9.4.1)', () => {
    const co = aci08Mat({ fc: 25, fy: 420 }, NSR10_SET);
    expect(wallShear(co, 3, 0.2, 0.0025, 0).phiVn).toBeCloseTo(0.75 * (0.17 * 5 + 0.0025 * 420) * 0.2 * 2.4 * 1000, 6);
    expect(wallShear(CL, 3, 0.2, 0.0025, 0).phiVn).toBeCloseTo(0.6 * (0.17 * 5 + 0.0025 * 420) * 0.2 * 3 * 1000, 6);
    expect(wallShear(CL, 3, 0.2, 0.03, 0).phiVn).toBeCloseTo(0.6 * 0.83 * 5 * 0.6 * 1000, 6);
  });

  it('DS 60 stops a wall at Pu = 0.35·f\'c·Ag (21.9.5.3); NSR-10 has no such line', () => {
    const heavy = { ...w, combos: [{ ...w.combos[0]!, pu: 0.36 * 25 * 0.6 * 1000, mu: 100 }] };
    expect(failed(ds60Rules.wallRow(heavy, wallCtx, undefined, f))).toContain('rcSheets.aci08.v.wallAxial');
    expect(nsr10Rules.wallRow(heavy, wallCtx, undefined, f).verifications.map((v) => v.label)).not.toContain('rcSheets.aci08.v.wallAxial');
  });

  it('punching: the least of (11-31), (11-32) and (11-33), with no size factor', () => {
    const r = Math.sqrt(25);
    expect(vcPunching(25, 1, 40, 0.16, 4 * 0.56)).toBeCloseTo(0.33 * r, 9);
    expect(vcPunching(25, 4, 40, 0.16, 4 * 0.56)).toBeCloseTo(0.17 * 1.5 * r, 9);
    expect(vcPunching(25, 1, 20, 0.1, 4)).toBeCloseTo(0.083 * (2 + 20 * 0.1 / 4) * r, 9);
  });

  it('a slab over an interior column reaches the same shear stress as by hand', () => {
    const at = (x: number, y: number) => ({ x, y, z: 3 });
    const xy = [0, 1, 2].flatMap((j) => [0, 1, 2].map((i) => [i * 3, j * 3] as const));
    const shell = (id: number, nodes: number[]) => ({ elementId: id, nodeIds: nodes, points: nodes.map((n) => at(...xy[n - 1]!)) });
    const demand: PunchingDemand = {
      key: 'punch:5', name: 'N5', thickness: 0.2, adjoining: [shell(1, [1, 2, 5, 4]), shell(2, [2, 3, 6, 5]), shell(3, [5, 6, 9, 8]), shell(4, [4, 5, 8, 7])],
      joint: { nodeId: 5, at: { x: 3, y: 3 }, columnElementId: 101, b: 0.4, h: 0.4, elementBelow: 101, elementAbove: 102,
        forces: [{ combinationId: 1, combinationName: 'U', axialBelow: 700, axialAbove: 400, directlyDelivered: 0, unbalancedMomentX: 0, unbalancedMomentY: 0 }] },
    };
    const r = nsr10Rules.punchingRow(demand, { fc: 25, fy: 420, cover: 0.02, topBarDia: 10 }, f), dd = 0.2 - 0.02 - 0.01;
    expect(r.status).toBe('ok');
    expect(r.utilization).toBeCloseTo(300 / (4 * (0.4 + dd) * dd * 1000) / (0.75 * 0.33 * 5), 3);
  });
});

describe('deflection (9.5.2.3)', () => {
  it('Branson: the gross section up to Mcr, (Mcr/Ma)³ between both past it', () => {
    expect(bransonInertia(10, 4, 20, 15)).toBe(10);
    expect(bransonInertia(10, 4, 20, 40)).toBeCloseTo(4 + 6 / 8, 12);
  });
});

describe('registry', () => {
  it.each([['nsr10-c-2010', 'CO', nsr10Rules], ['ds60-2011', 'CL', ds60Rules]] as const)('%s resolves to its own rules', (code: SheetCode, country, rules) => {
    expect(rulesFor(code).columnRow).toBe(rules.columnRow);
    expect(SHEET_CODES[code]).toMatchObject({ country, maturity: 'provisional' });
    expect(sheetCodeOfOption(code)).toBe(code);
    expect(concreteClasses(code).length).toBeGreaterThan(5);
  });
});
