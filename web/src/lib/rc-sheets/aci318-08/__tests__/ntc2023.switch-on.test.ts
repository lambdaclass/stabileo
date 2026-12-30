import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import type { BeamDemand, SectionEnv } from '../../beam-row';
import type { ColumnDemand, StackPlace } from '../../column-row';
import type { SlabDemand } from '../../slab-row';
import type { WallDemand } from '../../wall-row';
import { minClearSpacing, setBeamAggregate } from '../../bars';
import { columnTieLayout } from '../../column-ties';
import { concreteClassOf } from '../../concrete-classes';
import { aciDeflection, type DeflectionInput, type LoadState } from '../../deflection';
import { optionRule } from '../../design-options';
import { makeFmt } from '../../format';
import { ribRules } from '../../rib-codes';
import { stairRules } from '../../stair-codes';
import { DS60_SET, E060_SET, NSR10_SET, NTC23_SET, aci08Mat, aggregateShareOf, compressionLapOf, ldOf, phiOf } from '../basis';
import { axialLimits } from '../biaxial';
import { shearState, torsionState, vcOf } from '../beam-shear';
import { axis, biaxialShear, eccentric } from '../column-design';
import { isNtcClause } from '../ntc2023';
import { balancedSteel, designFlexure, stripAtAxial, stripState } from '../section';
import { wallLimits, wallShear } from '../wall-design';
import { ntc23Rules } from '..';

const f = makeFmt('.');
const M = { fc: 25, fy: 420 }, MX = aci08Mat(M, NTC23_SET);
const env = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
type Row = { verifications: Array<{ ok: boolean; label: string; clause?: string; capacity?: string; demand?: string }> };
const failed = (r: Row) => r.verifications.filter((v) => !v.ok).map((v) => v.label);
const line = (r: Row, label: string) => r.verifications.find((v) => v.label === label);

describe('NTC 2023 materials and φ', () => {
  it('counts the Ø20 bar past the No. 6 in development', () => {
    const ld = (dia: number) => ldOf(aci08Mat({ fc: 25, fy: 420 }, NTC23_SET), dia, false, true) / dia;
    expect(ld(19)).toBeCloseTo(ld(16), 12);
    expect(ld(20) / ld(16)).toBeCloseTo(2.1 / 1.7, 12);
  });

  it('β1 leaves 0.85 at 30 MPa and reaches 0.65 at 56', () => {
    expect([25, 30, 42, 56, 70].map((fc) => +aci08Mat({ fc, fy: 420 }, NTC23_SET).beta1.toFixed(9))).toEqual([0.85, 0.85, 0.75, 0.65, 0.65]);
  });

  it('Ec of basaltic aggregate and the modulus of rupture change with the class at 40 MPa', () => {
    expect(MX.ec).toBeCloseTo(17500, 9);
    expect(aci08Mat({ fc: 49, fy: 420 }, NTC23_SET).ec).toBeCloseTo(2700 * 7 + 5000, 9);
    expect(NTC23_SET.ntc!.fr(25)).toBeCloseTo(3.15, 12);
    expect(NTC23_SET.ntc!.fr(49)).toBeCloseTo(5.6, 12);
  });

  it('φ runs from 0.65 at εy to 0.90 at εy + 0.003, whatever the steel', () => {
    for (const fy of [420, 550]) {
      const t = aci08Mat({ fc: 25, fy }, NTC23_SET), ey = fy === 420 ? 0.002 : 0.00275;
      expect(phiOf(t, ey, 0, 0.1, () => 0)).toBeCloseTo(0.65, 12);
      expect(phiOf(t, ey + 0.0015, 0, 0.1, () => 0)).toBeCloseTo(0.775, 12);
      expect(phiOf(t, ey + 0.003, 0, 0.1, () => 0)).toBeCloseTo(0.9, 12);
    }
  });

  it('a compressed section with uneven bars takes no more φ than the line of 3.8.2.3, and an even one is left alone', () => {
    const uneven = { b: 0.3, h: 0.5, layers: [{ depth: 0.44, area: 6e-4 }, { depth: 0.06, area: 3e-4 }] }, even = { ...uneven, layers: uneven.layers.map((l) => ({ ...l, area: 6e-4 })) };
    const p0 = 0.1 * 25 * 0.15 * 1000;
    const st = stripAtAxial(uneven, MX, 500)!;
    expect(st.phi * st.n).toBeCloseTo(500, 5);
    expect(st.epsT).toBeGreaterThan(0.005);
    const cb = 0.44 * 3 / 5.1, balanced = 0.65 * (0.85 * 25 * 0.3 * 0.85 * cb * 1000 + 3e-4 * (420 - 0.85 * 25) * 1000 - 6e-4 * 420e3);
    expect(st.phi).toBeCloseTo(0.9 - 0.25 * (500 - p0) / (balanced - p0), 6);
    expect(stripAtAxial(even, MX, 500)!.phi).toBe(0.9);
    expect(stripAtAxial(uneven, MX, p0 * 0.9)!.phi).toBe(0.9);
  });

  it('20 mm off the dimensions up to 200 mm, in strength only', () => {
    const r = NTC23_SET.ntc!.reduced;
    expect([0.15, 0.2, 0.201, 0.3].map((x) => +r(x).toFixed(9))).toEqual([0.13, 0.18, 0.201, 0.3]);
    const st = stripState({ b: 0.2, h: 0.4, layers: [{ depth: 0.35, area: 4e-4 }] }, MX, 0.1);
    expect(st.n).toBeCloseTo((0.85 * 25 * 0.18 * 0.085 - 4e-4 * 420) * 1000, 6);
  });

  it('keeps φPn up to 0.65·Po, without the 0.80 of a tied column', () => {
    const sec = { b: 0.4, h: 0.4, bars: [-1, 1].flatMap((x) => [-1, 1].map((y) => ({ x: x * 0.14, y: y * 0.14, area: 5e-4 }))) };
    expect(axialLimits(sec, MX).max).toBeCloseTo(0.65 * (0.85 * 25 * (0.16 - 20e-4) + 420 * 20e-4) * 1000, 3);
  });
});

const beamCtx = { mat: M, cover: 0.04, stirrupDia: 10, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const L = 6;
const beamOf = (mu: number, vu: number, over: Partial<BeamDemand> = {}): BeamDemand => ({
  key: 'beam:1:0', name: 'V1', length: L, b: 0.3, h: 0.5,
  start: env(0, 0, 0), span: env(3, mu, 0), end: env(L, 0, 0),
  negAny: { value: 0 }, nNegAny: 0, vu: { value: vu }, nAtV: 0, tu: { value: 0 },
  combos: [{ combo: 'U', mStart: 0, mSpan: mu, mEnd: 0, mPos: mu, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: vu, nV: 0, t: 0 }],
  env: Array.from({ length: 33 }, (_, i) => { const x = (i / 32) * L; return { x, pos: mu * (1 - (2 * x / L - 1) ** 2), neg: 0, v: vu * Math.abs(1 - 2 * x / L) }; }),
  line: { group: 1, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'V' }, ...over,
});

describe('NTC 2023 shear', () => {
  it('Vc with stirrups: 0.17·√f\'c + Pu/6Ag, the axial share held at 0.05·f\'c and the sum at 0.42·√f\'c', () => {
    expect(vcOf(MX, 0.3, 0.44)).toBeCloseTo(0.17 * 5 * 132, 9);
    expect(vcOf(MX, 0.3, 0.44, 300, 0.15)).toBeCloseTo((0.85 + 2 / 6) * 132, 9);
    expect(vcOf(MX, 0.3, 0.44, 3000, 0.15)).toBeCloseTo(0.42 * 5 * 132, 9);
    expect(vcOf(MX, 0.3, 0.44, -300, 0.15)).toBeCloseTo((0.85 - 2 / 6) * 132, 9);
    expect(vcOf(MX, 0.3, 0.44, -3000, 0.15)).toBe(0);
  });

  it('Vc without stirrups: 0.66·λs·∛ρ·√f\'c, no less than 0.08·√f\'c', () => {
    expect(vcOf(MX, 1, 0.2, 0, 0.2, 0.008)).toBeCloseTo(0.66 * 0.2 * 5 * 200, 6);
    expect(vcOf(MX, 1, 0.75, 0, 0.75, 0.008)).toBeCloseTo(0.66 * Math.sqrt(0.5) * 0.2 * 5 * 750, 6);
    expect(vcOf(MX, 1, 0.75, 0, 0.75, 0.0005)).toBeCloseTo(0.08 * 5 * 750, 6);
    expect(vcOf(MX, 0.2, 0.44)).toBeCloseTo(0.17 * 5 * 0.18 * 440, 9);
  });

  it('both ways past half of the strength add to 1.5', () => {
    expect(biaxialShear({ x: 0.5, y: 0.9 })).toBe(0);
    expect(biaxialShear({ x: 0.6, y: 0.9 })).toBeCloseTo(1, 12);
    expect(biaxialShear({ x: 0.8, y: 0.85 })).toBeCloseTo(1.1, 12);
  });

  it('holds torsion on the reduced width of a narrow beam', () => {
    const at = (b: number) => torsionState(MX, { cover: 0.03, stirrupDia: 10 }, b, 0.5, shearState(MX, b, 0.44, 60, 0), 8, 'equilibrium');
    expect(at(0.18).aoh).toBeCloseTo((0.18 - 0.02 - 0.07) * 0.43, 12);
    expect(at(0.3).aoh).toBeCloseTo((0.3 - 0.07) * 0.43, 12);
    expect(shearState(MX, 0.3, 0.44, 200, 0).avReq).toBeCloseTo((200 / 0.75 - 0.17 * 5 * 132) / (420e3 * 0.44) * 1e4, 9);
  });
});

describe('NTC 2023 beams', () => {
  it('a beam that verifies by its own clauses, with Ø12 for the No. 4 at least', () => {
    const r = ntc23Rules.beamRow(beamOf(140, 90), beamCtx, undefined, f);
    expect(failed(r)).toEqual([]);
    expect(Math.min(...[...r.adopted.bottom, ...r.adopted.top].map((g) => g.dia))).toBeGreaterThanOrEqual(12);
    const thin = ntc23Rules.beamRow(beamOf(140, 90), beamCtx, { ...r.adopted, bottom: [{ count: 9, dia: 10 }], at: undefined } as never, f);
    expect(line(thin, 'rcSheets.aci08.v.leastBar')).toMatchObject({ ok: false, demand: '2 Ø10' });
    expect(line(r, 'rcSheets.v.minBottom')!.clause).toBe('6.3.5.1.2, 6.3.5.1.3');
    expect(line(r, 'rcSheets.aci08.v.mostSteel')).toMatchObject({ ok: true, clause: '6.3.5.2.1' });
    expect(ntc23Rules.beamLine([r], beamCtx, undefined, f).utilization).toBeLessThanOrEqual(1 + 1e-6);
  });

  it('designs to εt = εy + 0.003 with the balanced steel by hand', () => {
    const cb = 0.44 * 3 / 5.1;
    expect(balancedSteel({ b: 0.3, h: 0.5, layers: [{ depth: 0.44, area: 1e-3 }] }, MX)).toBeCloseTo(0.85 * 25 * 0.3 * 0.85 * cb / 420, 9);
    const q = designFlexure({ b: 0.3, h: 0.5 }, MX, 140, 0, 0.44, 0.06), a = q.as * 1e-4 * 420 / (0.85 * 25 * 0.3);
    expect(0.9 * q.as * 1e-4 * 420e3 * (0.44 - a / 2)).toBeCloseTo(140, 4);
  });

  it('a third leg where d/2 is narrower than the core at d/4', () => {
    const vs = 0.4 * 5 * 0.6 * 440, vu = 0.75 * (0.17 * 5 * 264 + vs);
    const r = ntc23Rules.beamRow(beamOf(300, vu, { b: 0.6 }), beamCtx, undefined, f);
    expect(failed(r)).toEqual([]);
    expect(r.adopted.stirrups.legs).toBeGreaterThanOrEqual(4);
    const two = ntc23Rules.beamRow(beamOf(300, vu, { b: 0.6 }), beamCtx, { ...r.adopted, stirrups: { ...r.adopted.stirrups, legs: 2 } }, f);
    expect(failed(two)).toContain('rcSheets.v.stirrupSpacing');
  });

  it('refuses f\'c under 25 MPa, fy over 560 MPa and a beam under 25 cm deep', () => {
    const weak = ntc23Rules.beamRow(beamOf(60, 40), { ...beamCtx, mat: { fc: 21, fy: 420 } }, undefined, f);
    expect(line(weak, 'rcSheets.aci08.v.materials')).toMatchObject({ ok: false, clause: 'Tabla 6.2.1.1, Tabla 2.4.2.2.4.a' });
    const hard = ntc23Rules.beamRow(beamOf(60, 40), { ...beamCtx, mat: { fc: 25, fy: 600 } }, undefined, f);
    expect(line(hard, 'rcSheets.aci08.v.materials')!.ok).toBe(false);
    expect(line(ntc23Rules.beamRow(beamOf(10, 10, { h: 0.2 }), beamCtx, undefined, f), 'rcSheets.aci08.v.size')!.ok).toBe(false);
  });

  it('keeps 1.5 times the aggregate clear between bars', () => {
    const before = minClearSpacing(16);
    setBeamAggregate(25, aggregateShareOf('ntc-concreto-2023'));
    expect(minClearSpacing(16)).toBeCloseTo(0.0375, 12);
    setBeamAggregate(25, aggregateShareOf('nsr10-c-2010'));
    expect(minClearSpacing(16)).toBeCloseTo(0.1 / 3, 4);
    setBeamAggregate(19);
    expect(minClearSpacing(16)).toBeCloseTo(before, 12);
  });
});

const column = (over: Partial<ColumnDemand> = {}): ColumnDemand => ({ key: 'column:1:0', name: 'C1', b: 0.35, h: 0.4, length: 3, lu: 2.6, psiTop: 1, psiBot: 1, cases: [
  { combo: 'U', pu: 900, mxTop: 60, mxBot: -40, myTop: 20, myBot: -15, vx: 30, vy: 15 },
], ...over });
const colCtx = { mat: M, cover: 0.04, tieDia: 9.5, diameters: [16, 20, 25] };
const above: StackPlace = { fromBelow: true };

describe('NTC 2023 columns', () => {
  it('a column that verifies, with hoops at the ends of a storey', () => {
    const r = ntc23Rules.columnRow(column(), colCtx, undefined, f, above);
    expect(failed(r)).toEqual([]);
    const thinnest = Math.min(...[r.adopted.corner, ...(r.adopted.nx ? [r.adopted.dx] : []), ...(r.adopted.ny ? [r.adopted.dy] : [])]);
    expect(r.endHoops!.lo).toBeCloseTo(0.6, 12);
    expect(r.endHoops!.so).toBeLessThanOrEqual(Math.min(8 * thinnest / 1000, 0.2, 0.35 / 4) + 1e-9);
    const zones = columnTieLayout(r, { endZones: false, code: 'ntc-concreto-2023' } as never).zones;
    expect(zones.filter((z) => z.clause === '6.4.4.4.2.4').length).toBeGreaterThanOrEqual(2);
  });

  it('half of the clear height on the ground storey', () => {
    expect(ntc23Rules.columnRow(column(), colCtx, undefined, f, {}).endHoops!.lo).toBeCloseTo(1.3, 12);
  });

  it('past 0.3·Ag·f\'c a crosstie holds every bar', () => {
    const heavy = column({ b: 0.5, h: 0.5, cases: [{ combo: 'U', pu: 2600, mxTop: 60, mxBot: -40, myTop: 20, myBot: -15, vx: 30, vy: 15 }] });
    const r = ntc23Rules.columnRow(heavy, colCtx, undefined, f, above);
    expect(failed(r)).toEqual([]);
    expect(r.adopted.confined).toEqual(r.adopted.nx + r.adopted.ny ? { x: r.adopted.nx, y: r.adopted.ny } : undefined);
    expect(ntc23Rules.columnRow(column({ cases: [{ ...column().cases[0]!, pu: 800 }] }), colCtx, undefined, f, above).adopted.confined).toBeUndefined();
  });

  it('gives every section max(0.05·h; 20 mm), about one axis at a time', () => {
    const q = [{ combo: 'U', pu: 1000, mx: 5, my: 3 }];
    expect(eccentric(q as never, { b: 0.35, h: 0.6 }, MX)).toEqual([{ combo: 'U', pu: 1000, mx: 30, my: 3 }, { combo: 'U', pu: 1000, mx: 5, my: 20 }]);
    expect(eccentric([{ combo: 'U', pu: -100, mx: 0, my: 0 }] as never, { b: 0.35, h: 0.6 }, MX)).toHaveLength(1);
    expect(eccentric(q as never, { b: 0.35, h: 0.6 }, aci08Mat(M, NSR10_SET))).toBe(q);
  });

  it('neglects slenderness up to 34 − 12·M1/M2 with no ceiling of 40', () => {
    const cs = { combo: 'U', pu: 300, puD: 0, mxTop: 60, mxBot: 60, myTop: 0, myBot: 0, vx: 0, vy: 0 };
    const at = (set: typeof NTC23_SET) => axis({ ...column(), b: 0.3, h: 0.3, lu: 3.9 }, aci08Mat(M, set), cs, 'x');
    const other = axis({ ...column(), b: 0.3, h: 0.3, lu: 3.9 }, MX, { ...cs, mxBot: -60 }, 'x');
    expect([at(NTC23_SET).slender, other.slender].sort()).toEqual([false, true]);
    expect([at(NSR10_SET).slender, axis({ ...column(), b: 0.3, h: 0.3, lu: 3.9 }, aci08Mat(M, NSR10_SET), { ...cs, mxBot: -60 }, 'x').slender]).toEqual([true, true]);
  });

  it('a side under 25 cm or four times the other fails, and the lap grows under 25 MPa', () => {
    expect(line(ntc23Rules.columnRow(column({ b: 0.2, h: 0.4 }), colCtx, undefined, f, above), 'rcSheets.aci08.v.size')!.ok).toBe(false);
    expect(compressionLapOf(aci08Mat({ fc: 24, fy: 420 }, NTC23_SET), 20)).toBeCloseTo(4 / 3 * 0.071 * 420 * 0.02, 9);
    expect(compressionLapOf(MX, 20)).toBeCloseTo(0.071 * 420 * 0.02, 9);
  });
});

describe('NTC 2023 walls', () => {
  const wallCtx = { mat: M, cover: 0.02, barDia: 10, diameters: [10, 12, 16] };
  const w: WallDemand = { key: 'wall:1', name: 'M1', length: 3, height: 3, thickness: 0.25, combos: [{ combo: 'U', pu: 900, mu: 900, vu: 300, muV: 3, muH: 2 }] };

  it('VR = φ·(αc·√f\'c + ρt·fy)·Acv, Vu at most 0.63·√f\'c·Acv, on 20 mm less of a thin one', () => {
    expect(wallShear(MX, 3, 0.25, 0.0025, 0, 1).phiVn).toBeCloseTo(0.75 * (0.25 * 5 + 1.05) * 750, 6);
    expect(wallShear(MX, 3, 0.25, 0.03, 0, 1).phiVn).toBeCloseTo(0.63 * 5 * 750, 6);
    expect(wallShear(MX, 3, 0.2, 0.0025, 0, 3).phiVn).toBeCloseTo(0.75 * (0.17 * 5 + 1.05) * 540, 6);
    expect(wallShear(MX, 3, 0.25, 0.0025, -750, 3).vc).toBeCloseTo(0.17 * (1 - 1 / 3.5) * 5 * 750, 6);
  });

  it('the least steel of table 6.5.6.1 up to 0.04·φ·αc·√f\'c·Acv and 0.0025 past it', () => {
    const limit = 0.04 * 0.75 * 0.25 * 5 * 750;
    const at = (vu: number) => wallLimits({ ...w, combos: [{ ...w.combos[0]!, vu }] }, wallCtx, MX, { vertical: 10, horizontal: 10 }, 0.0025);
    expect(at(limit * 0.99)).toMatchObject({ rhoT: 0.002, rhoL: 0.0012 });
    expect(at(limit * 1.01)).toMatchObject({ rhoT: 0.0025, rhoL: 0.0025 });
    expect(at(0.189 * 5 * 750).curtains).toBe(1);
    expect(at(0.191 * 5 * 750).curtains).toBe(2);
  });

  it('a wall that verifies, and one longer than 70 times its thickness that does not', () => {
    expect(failed(ntc23Rules.wallRow(w, wallCtx, undefined, f))).toEqual([]);
    const long = ntc23Rules.wallRow({ ...w, length: 18, combos: [{ ...w.combos[0]!, pu: 500 }] }, wallCtx, undefined, f);
    expect(line(long, 'rcSheets.aci08.v.wallProportion')).toMatchObject({ ok: false, clause: 'Tabla 6.5.3.1' });
  });
});

describe('NTC 2023 slabs, ribs, stairs and deflection', () => {
  it('a slab that verifies, its shear on the steel ratio', () => {
    const s: SlabDemand = { key: 'slab:1', name: 'L1', lx: 4, ly: 5, h: 0.15, m: { bottomX: { value: 12 }, bottomY: { value: 8 }, topX: { value: 14 }, topY: { value: 10 } }, q: { x: { value: 20 }, y: { value: 15 } } };
    const r = ntc23Rules.slabRow(s, { mat: M, cover: 0.02, diameters: [9.5, 12.7] }, undefined, f);
    expect(failed(r)).toEqual([]);
    expect(r.faces.bottomY.asReq).toBeGreaterThanOrEqual(0.0018 * 0.15 * 1e4 - 1e-9);
  });

  it('1.3·CM + 1.5·CV on a stair and hf ≥ ℓc/13 on ribs', () => {
    expect(stairRules('ntc-concreto-2023').wu(5, 2)).toBeCloseTo(9.5, 12);
    expect(ribRules('ntc-concreto-2023').vc(0.12, 0.25, 0.008 * 0.03, M)).toBeCloseTo(0.75 * 1.1 * 0.66 * 0.2 * 5 * 0.1 * 250, 6);
  });

  const state = (k: number, m: number): LoadState => ({ k, m });
  const input: DeflectionInput = {
    member: 'beam', section: { b: 0.3, h: 0.5, d: 0.44, dPrime: 0.06, As: 1e-3, AsPrime: 0, AsReq: 1e-3 }, L: 8, ends: 'simple', fc: 25, fy: 420, settings: { supports: 'none', always: true },
    service: { dead: state(100, 50), live: state(60, 30), roof: state(0, 0), along: { dead: [0, 50, 0], live: [0, 30, 0], roof: [0, 0, 0] }, names: { dead: 'D', live: 'L', roof: '' } },
  };
  const rule = aciDeflection({ crackedInertia: () => ({ Icr: 1e-3, kd: 0 }), effectiveInertia: () => 2e-3 }, NTC23_SET);

  it('the whole long-term deflection against ℓ/240 + 5 mm, by hand', () => {
    const r = rule.check({ ...input, settings: { supports: 'none', always: true, sustained: 0.3, months: 60 } }, f);
    const total = (160 + 2 * (100 + 0.3 * 60)) / (17500e3 * 2e-3);
    expect(r.line).toMatchObject({ demand: `Δ = ${f(total * 1000, 1)} mm`, capacity: `≤ ℓ/240 + 5 mm = ${f(8000 / 240 + 5, 1)} mm`, clause: '13.4.1.1' });
  });

  it('under damageable elements also what follows against ℓ/480 + 3 mm, whichever is worse', () => {
    const r = rule.check({ ...input, settings: { supports: 'fragile', always: true, sustained: 0.3, months: 60 } }, f);
    const k = 17500e3 * 2e-3, total = (160 + 236) / k, after = (236 + 42) / k;
    expect(r.line.ratio).toBeCloseTo(Math.max(total / (8 / 240 + 0.005), after / (8 / 480 + 0.003)), 6);
  });

  it('exempts by its own tables', () => {
    const twoWay = { lnLong: 3, lnShort: 3, alphaFm: 1, exterior: false, edgeBeams: true, bareEdges: 0, flat: false, continuousShare: 1 };
    const slab = rule.check({ ...input, member: 'slab', settings: { supports: 'none' }, section: { ...input.section, h: 0.15 }, L: 3, twoWay }, f);
    expect(slab.line).toMatchObject({ ok: true, clause: 'Tabla 6.7.3.1.2', ratio: 0.13 / 0.15 });
    expect(rule.check({ ...input, L: 6.4, settings: { supports: 'none' } }, f).line).toMatchObject({ ok: true });
  });
});

describe('NTC 2023 clauses', () => {
  const dir = join(process.cwd(), 'src/lib/rc-sheets');
  const cited = [...readdirSync(join(dir, 'aci318-08')).filter((x) => x.endsWith('.ts')).map((x) => join('aci318-08', x)), 'column-ties.ts', 'rib-codes.ts', 'stair-codes.ts', 'deflection.ts', 'design-options.ts']
    .flatMap((file) => {
      const text = readFileSync(join(dir, file), 'utf8');
      return [...text.matchAll(/\b(?:ref|aci08)\('([^']+)'\)/g), ...(file === 'deflection.ts' ? text.matchAll(/\bT\('[^']*', '[^']*', '([^']+)'\)/g) : [])].flatMap((m) => m[1]!.split(', '));
    });

  it('every clause the family cites has its place in the NTC', () => {
    expect(cited.length).toBeGreaterThan(80);
    expect([...new Set(cited)].filter((x) => !isNtcClause(x) && !x.startsWith('21.9'))).toEqual([]);
  });

  it('are the NTC\'s own, and the other codes keep theirs', () => {
    expect(NTC23_SET.ref('8.13.2, 7.12.2, 7.12.2.1')).toBe('6.7.8.1.2, 6.7.8.1.3, 13.8.2.1.1');
    expect(optionRule('torsion', 'ntc-concreto-2023').clause).toBe('NTC-Concreto 5.8.2.3.1');
    expect([NSR10_SET, DS60_SET, E060_SET].every((s) => !s.ntc)).toBe(true);
    expect(concreteClassOf('ntc-concreto-2023', 25).name).toBe("f'c 250 kg/cm²");
  });
});
