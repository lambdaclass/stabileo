import { describe, it, expect } from 'vitest';
import type { BeamComboForces, BeamDemand, SectionEnv } from '../../beam-row';
import type { SlabEdge, SlabEdges } from '../../deflection';
import type { PunchingDemand } from '../../punching-row';
import type { SlabDemand } from '../../slab-row';
import type { WallDemand } from '../../wall-row';
import { makeFmt } from '../../format';
import { ribRules } from '../../rib-codes';
import { wallTieRule } from '../../wall-detail';
import { TS500_BENDS, ts500Mat } from '../basis';
import { beamSizeCheck, endHoopsOf, endZoneOf, sideBars, withBeamBars } from '../beam-detail';
import { legNeed, shearState, torsionModulus, torsionState } from '../beam-shear';
import { kSwayOf, lapHoops, magnifierOf, slenderOf, tieDiaFor } from '../column-design';
import { criticalPerimeter } from '../punching-perimeter';
import { crossesShortBeams, edgeOfContinuous, leastThickness, slabMinima } from '../slab-rules';
import { ts500Rules } from '..';

const f = makeFmt('.');
const C25 = ts500Mat({ fc: 25, fy: 420 });
const FCTD = (0.35 * 5) / 1.5, FYD = 420 / 1.15;
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const sec = (x: number, pos: number, neg = 0): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const combo = (v: number, t = 0): BeamComboForces => ({ combo: 'U', mStart: 0, mSpan: 60, mEnd: 0, mPos: 60, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v, nV: 0, t });
const beam = (o: Partial<BeamDemand> = {}): BeamDemand => ({
  key: 'beam:1:0', name: 'K1', length: 6, b: 0.3, h: 0.5, start: sec(0, 0), span: sec(3, 60), end: sec(6, 0),
  negAny: { value: 0 }, nNegAny: 0, vu: { value: 80 }, nAtV: 0, tu: { value: 0 }, combos: [combo(80)], ...o,
});
const column = { kind: 'column' as const, half: 0.2 }, support = { kind: 'support' as const, half: 0.15 };
const failing = (r: { verifications: Array<{ label: string; ok: boolean }> }) => r.verifications.filter((v) => !v.ok).map((v) => v.label);

describe('torsion (8.2)', () => {
  const sh = (vd: number) => shearState(C25, 0.3, 0.5, 0.45, vd, 0), cage = { stirrup: 8, corner: 12 };
  const S = (0.3 ** 2 * 0.5) / 3, tcr = 1.35 * FCTD * S * 1000;

  it('S is Σx²y/3 with the flange out to three times its thickness (Table 8.2)', () => {
    expect(torsionModulus(0.3, 0.5)).toBeCloseTo(S, 12);
    expect(torsionModulus(0.3, 0.5, { kind: 'T', bf: 1.5, hf: 0.1 } as never)).toBeCloseTo(S + (2 * 0.1 ** 2 * 0.3) / 3, 12);
    expect(torsionModulus(0.3, 0.5, { kind: 'L', bf: 0.4, hf: 0.12 } as never)).toBeCloseTo(S + (0.1 ** 2 * 0.12) / 3, 12);
  });

  it('is neglected up to 0.65·fctd·S and takes the least steel past it even where nothing cracks (8.2.3, 8.2.4)', () => {
    const limit = 0.65 * FCTD * S * 1000;
    expect(torsionState(C25, ctx, 0.3, 0.5, sh(40), limit * 0.999, 'equilibrium', cage).design).toBe(false);
    const t = torsionState(C25, ctx, 0.3, 0.5, sh(40), limit * 1.01, 'equilibrium', cage);
    expect(t).toMatchObject({ design: true, cracked: false, aot: 0 });
    expect(t.aoMin).toBeGreaterThan(0);
    expect(t.asl).toBeGreaterThan(0);
  });

  it('cracked, a leg takes Aov/(s·n) + Td/(2·Ae·fywd), Ae inside the corner bars (8.13 to 8.15)', () => {
    const vd = 120, td = 20, s = sh(vd), t = torsionState(C25, ctx, 0.3, 0.5, s, td, 'equilibrium', cage);
    const bk = 0.3 - 0.05 - 0.016 - 0.012, hk = 0.5 - 0.05 - 0.016 - 0.012, ae = bk * hk;
    expect(t.cracked).toBe(true);
    expect(t.ae).toBeCloseTo(ae, 12);
    const vcr = 0.65 * FCTD * 0.3 * 0.45 * 1000;
    const aov = ((vd - 0.8 * vcr) / (FYD * 1000 * 0.45)) * 1e4, aot = (td / (2 * ae * FYD * 1000)) * 1e4;
    expect(legNeed(s, t, 2)).toBeCloseTo(aov / 2 + aot, 6);
    expect(t.asl).toBeCloseTo(aot * 2 * (bk + hk), 6);
    expect(t.vt).toBeCloseTo(vd + (td / S) * 0.3 * 0.45, 6);
  });

  it('in compatibility takes Td = Tcr and no more than the least stirrups of (8.17)', () => {
    const s = sh(100), t = torsionState(C25, ctx, 0.3, 0.5, s, 5 * tcr, 'compatibility', cage);
    expect(t.tdDesign).toBeCloseTo(tcr, 9);
    expect(t.cracked).toBe(false);
    const share = Math.min(1, tcr / (100 * 0.3));
    const least = 0.3 * (FCTD / FYD) * 0.3 * 1e4 / 2 + 0.15 * (FCTD / FYD) * 1.3 * share * 0.3 * 1e4;
    expect(legNeed(s, t, 2)).toBeCloseTo(Math.max(least, s.swReq / 2), 9);
    expect(t.asl).toBeCloseTo((tcr * t.ue) / (2 * t.ae * FYD * 1000) * 1e4, 9);
  });

  it('spaces the stirrups at ue/8, d/2 and 300 mm, and the bars at 300 mm with one in each corner (8.2.6)', () => {
    const t = torsionState(C25, ctx, 0.3, 0.5, sh(40), 20, 'equilibrium', cage);
    expect(t.sMax).toBeCloseTo(Math.min(0.225, t.ue / 8), 12);
    expect(sideBars(1.1)).toBe(4);
    expect(sideBars(1.3)).toBe(6);
  });
});

describe('beams of a frame (7.3, 8.1.6)', () => {
  it('close the stirrups over 2h at d/4, 8Ø and 150 mm at each column', () => {
    const d = beam({ ends: { start: column, end: support } });
    expect(endZoneOf(d)).toEqual([1, 0]);
    expect(endHoopsOf(d, { bottom: [{ count: 3, dia: 16 }], top: [{ count: 2, dia: 12 }] }, 0.45)).toEqual({ barMin: 12, sEnd: 0.45 / 4 > 0.096 ? 0.096 : 0.45 / 4 });
    expect(endHoopsOf(d, { bottom: [{ count: 3, dia: 25 }], top: [{ count: 2, dia: 20 }] }, 0.9).sEnd).toBe(0.15);
    expect(endHoopsOf(beam({ ends: { start: support, end: support } }), { bottom: [{ count: 3, dia: 16 }], top: [{ count: 2, dia: 12 }] }, 0.45).sEnd).toBe(Infinity);
  });

  it('are proposed with no bar under Ø12, and none so thin that 8Ø passes under the least spacing', () => {
    expect(withBeamBars(ctx).diameters).toEqual([12, 16, 20, 25]);
    const r = ts500Rules.beamRow(beam({ ends: { start: column, end: column } }), ctx, undefined, f);
    expect(failing(r)).toEqual([]);
    expect(Math.min(...[...r.adopted.top, ...r.adopted.bottom].map((g) => g.dia))).toBeGreaterThanOrEqual(12);
    const thin = ts500Rules.beamRow(beam({ ends: { start: column, end: column } }), ctx, { ...r.adopted, top: [{ count: 2, dia: 10 }] }, f);
    expect(failing(thin)).toContain('rcSheets.v.colMinBar');
  });

  it('are 300 mm and three slabs deep, 200 mm wide and no wider than the column and their depth', () => {
    const ok = (o: Partial<BeamDemand>) => beamSizeCheck(beam({ ends: { start: column, end: column }, ...o }), f)[0]!.ok;
    expect(ok({})).toBe(true);
    expect(ok({ h: 0.29 })).toBe(false);
    expect(ok({ h: 0.4, flange: { bf: 1, hf: 0.14 } as never })).toBe(false);
    expect(ok({ b: 0.19 })).toBe(false);
    const posts = { start: { b: 0.4, h: 0.4 }, end: { b: 0.4, h: 0.4 } } as never;
    expect(ok({ b: 0.9, posts })).toBe(true);
    expect(ok({ b: 0.95, posts })).toBe(false);
    expect(beamSizeCheck(beam({ ends: { start: support, end: support }, h: 0.2 }), f)).toEqual([]);
  });

  it('bend a stirrup on 4Ø with 135° hooks of 6Ø and 50 mm, a longitudinal bar on 6Ø with 12Ø', () => {
    expect(TS500_BENDS.mandrel(8, 'transverse')).toBeCloseTo(0.032, 12);
    expect(TS500_BENDS.extension(8, 135, 'transverse')).toBe(0.05);
    expect(TS500_BENDS.extension(10, 135, 'transverse')).toBeCloseTo(0.06, 12);
    expect(TS500_BENDS.mandrel(20, 'longitudinal')).toBeCloseTo(0.12, 12);
    expect(TS500_BENDS.extension(20, 90, 'longitudinal')).toBeCloseTo(0.24, 12);
  });
});

describe('columns (7.4, 7.6, 9.2)', () => {
  it('k of a storey that sways is (7.15): below αm = 2 (20 − αm)/20·√(1 + αm), past it 0.9·√(1 + αm)', () => {
    expect(kSwayOf(1, 1)).toBeCloseTo((19 / 20) * Math.SQRT2, 12);
    expect(kSwayOf(3, 5)).toBeCloseTo(0.9 * Math.sqrt(5), 12);
  });

  it('multiplies β and βs only where ℓn/i passes 35/√(Nd/(fck·Ac)); otherwise takes the larger (7.6.2.5)', () => {
    const sect = { area: 0.16, inertia: 0.4 ** 4 / 12, radius: 0.12 }, m = { m1: 40, m2: 50, pu: 1000, loaded: false };
    const short = slenderOf(C25, sect, m, 3, 1.4, true), long = slenderOf(C25, sect, m, 9, 1.4, true);
    expect(35 / Math.sqrt(1000 / (25 * 160))).toBeCloseTo(70, 9);
    expect([short.both, long.both]).toEqual([false, true]);
    expect(short.lim).toBe(22);
    expect(short.cm).toBe(1);
    expect(magnifierOf(short, 1.5)).toBeCloseTo(Math.max(short.beta, 1.5), 12);
    expect(magnifierOf({ ...long, beta: 1.2 }, 1.5)).toBeCloseTo(1.8, 12);
  });

  it('lapped bars take ties of Ø8 at least, a quarter of the side, 200 mm and six of them apart', () => {
    expect([tieDiaFor(16), tieDiaFor(16, true), tieDiaFor(32, true)]).toEqual([6, 8, 12]);
    expect(lapHoops(0.3, 1)).toBeCloseTo(0.075, 12);
    expect(lapHoops(1, 2)).toBe(0.2);
    expect(lapHoops(0.6, 0.4)).toBeCloseTo(0.08, 12);
    expect(wallTieRule('ts500-2000')).toBe(tieDiaFor);
  });
});

describe('punching perimeters (8.3.1)', () => {
  const d = 0.18;

  it('a loaded area over three times as long as wide counts as three', () => {
    expect(criticalPerimeter({ b: 1.5, h: 0.3 }, d, 'interior', null).up).toBeCloseTo(2 * (0.9 + d + 0.3 + d), 9);
  });

  it('a round column has π·(D + d) and γ = 1/(1 + 2e/(d + d0)) (8.25)', () => {
    const D = 0.5, side = (Math.PI * D) / 4, p = criticalPerimeter({ b: side, h: side, round: true }, d, 'interior', null);
    expect(p.up).toBeCloseTo(Math.PI * (D + d), 9);
    expect(p.share(30, 40)).toBeCloseTo((2 * 50) / (D + d), 9);
  });

  it('at an edge and a corner loses the free sides, and Wm is the perimeter\'s own (8.22, 8.23)', () => {
    const edge = criticalPerimeter({ b: 0.4, h: 0.4 }, d, 'edge', 0), corner = criticalPerimeter({ b: 0.4, h: 0.4 }, d, 'corner', 45);
    expect(edge.up).toBeCloseTo(2 * (0.4 + d / 2) + 0.4 + d, 9);
    expect(corner.up).toBeCloseTo(2 * (0.4 + d / 2), 9);
    const b1 = 0.4 + d / 2, b2 = 0.4 + d, up = 2 * b1 + b2, c = b1 ** 2 / up;
    const inertia = 2 * (b1 ** 3 / 12 + b1 * (b1 / 2 - c) ** 2) + b2 * c ** 2, eta = 1 / (1 + Math.sqrt(b2 / b1));
    expect(edge.share(1, 0)).toBeCloseTo((eta * up * (b1 - c)) / inertia, 9);
  });

  it('is what the row divides by, and past 1.5·fctd·up·d or under 25 cm no steel saves it (8.3.2)', () => {
    const grid = [[0, 0], [3, 0], [6, 0], [0, 3], [3, 3], [6, 3], [0, 6], [3, 6], [6, 6]] as const;
    const shell = (id: number, n: number[]) => ({ elementId: id, nodeIds: n, points: n.map((i) => ({ x: grid[i - 1]![0], y: grid[i - 1]![1], z: 3 })) });
    const at = (axialBelow: number, thickness = 0.3): PunchingDemand => ({
      key: 'punch:5', name: 'N5', thickness, adjoining: [shell(1, [1, 2, 5, 4]), shell(2, [2, 3, 6, 5]), shell(3, [5, 6, 9, 8]), shell(4, [4, 5, 8, 7])],
      joint: { nodeId: 5, at: { x: 3, y: 3 }, columnElementId: 1, b: 0.4, h: 0.4, elementBelow: 1, elementAbove: null, forces: [{ combinationId: 1, combinationName: 'U', axialBelow, axialAbove: 0, directlyDelivered: 0, unbalancedMomentX: 0, unbalancedMomentY: 0 }] },
    });
    const dd = 0.3 - 0.025 - 0.012, vpr = FCTD * 4 * (0.4 + dd) * dd * 1000, c = { fc: 25, fy: 420, cover: 0.025, topBarDia: 12 };
    expect(ts500Rules.punchingRow(at(0.99 * vpr), c, f).status).toBe('ok');
    const steel = (r: ReturnType<typeof ts500Rules.punchingRow>) => r.verifications.find((v) => v.label === 'rcSheets.ts500.v.punchingSteel');
    expect(steel(ts500Rules.punchingRow(at(0.99 * vpr), c, f))).toBeUndefined();
    expect(steel(ts500Rules.punchingRow(at(1.4 * vpr), c, f))!.ok).toBe(true);
    expect(ts500Rules.punchingRow(at(1.4 * vpr), c, f).status).toBe('fail');
    expect(steel(ts500Rules.punchingRow(at(1.6 * vpr), c, f))!.ok).toBe(false);
    expect(steel(ts500Rules.punchingRow(at(900, 0.2), c, f))!.ok).toBe(false);
  });
});

describe('slabs (11.2, 11.4)', () => {
  const edge = (kind: SlabEdge['kind'], continuous = false, half = 0.15): SlabEdge => ({ continuous, kind, alpha: 2, half });
  const edges = (x0: SlabEdge, x1: SlabEdge, y0: SlabEdge, y1: SlabEdge): SlabEdges => ({ x0, x1, y0, y1 });
  const slab = (o: Partial<SlabDemand> = {}): SlabDemand => ({ key: 's', name: 'S', lx: 3.3, ly: 8, h: 0.13, m: { bottomX: { value: 12 }, bottomY: { value: 1 }, topX: { value: 14 }, topY: { value: 0 } }, ...o });
  const c = { mat: { fc: 25, fy: 420 }, cover: 0.02, diameters: [8, 10, 12] };

  it('least steel by grade: 0.003 and 0.004 in S220, 0.002 and 0.0035 in S420; Ø8/200, Ø8/300 and Ø5/150 over the short beams', () => {
    const at = (fy: number) => slabMinima(ts500Mat({ fc: 25, fy }));
    expect(at(220)).toMatchObject({ main: 0.003, sum: 0.004, each: 0.0015, distribution: 0.2 });
    expect(at(420)).toMatchObject({ main: 0.002, sum: 0.0035 });
    expect(at(220).crossTop).toBeCloseTo((Math.PI * 0.16) / 0.2, 9);
    expect(at(420).crossTop).toBeCloseTo((Math.PI * 0.16) / 0.3, 9);
    expect(at(500).crossTop).toBeCloseTo((Math.PI * 0.0625) / 0.15, 9);
  });

  it('least thickness: ℓn/25 simple, ℓn/30 continuous, ℓn/12 cantilever, 80 mm; (11.1) two-way', () => {
    const one = { oneWay: true, mainIsX: true };
    const simple = edges(edge('beam'), edge('beam'), edge('beam'), edge('beam')), cont = edges(edge('beam', true), edge('beam'), edge('beam'), edge('beam'));
    expect(leastThickness(slab({ edges: simple }), one, f).h).toBeCloseTo(3 / 25, 9);
    expect(leastThickness(slab({ edges: cont }), one, f).h).toBeCloseTo(3 / 30, 9);
    expect(leastThickness(slab({ lx: 1.8, edges: cont }), one, f).h).toBe(0.08);
    expect(leastThickness(slab(), { ...one, cantilever: { dir: 'x', length: 1.5 } }, f).h).toBeCloseTo(0.125, 9);
    const two = leastThickness(slab({ lx: 5.3, ly: 6.3, edges: simple }), { oneWay: false, mainIsX: true }, f);
    expect(two.h).toBeCloseTo(5 / (15 + 20 / (6 / 5)), 9);
  });

  it('a thin one fails the row and says what it needs', () => {
    const simple = edges(edge('beam'), edge('beam'), edge('beam'), edge('beam'));
    const thick = (h: number) => ts500Rules.slabRow(slab({ h, edges: simple }), c, undefined, f).verifications.find((v) => v.label === 'rcSheets.v.wallThickness')!;
    expect(thick(0.13).ok).toBe(true);
    expect(thick(0.11).ok).toBe(false);
    expect(thick(0.11).clause).toBe('11.2.2');
  });

  it('over the beams of its short sides carries 0.6 of the main steel and Ø8/300, and at an edge half of the span\'s', () => {
    const cont = edges(edge('beam', true), edge('beam'), edge('beam'), edge('beam')), bare = edges(edge('beam', true), edge('beam'), edge('free'), edge('free'));
    expect([crossesShortBeams(undefined, true), crossesShortBeams(cont, true), crossesShortBeams(bare, true)]).toEqual([true, true, false]);
    expect([edgeOfContinuous(cont, true), edgeOfContinuous(edges(edge('beam'), edge('beam'), edge('beam'), edge('beam')), true)]).toEqual([true, false]);
    const area = (m: { dia: number; spacing: number }) => (m.dia ? (Math.PI * (m.dia / 20) ** 2) / m.spacing : 0);
    const r = ts500Rules.slabRow(slab({ edges: cont }), c, undefined, f), main = area(r.adopted.bottomX);
    expect(failing(r).filter((l) => !l.includes('deflection'))).toEqual([]);
    expect(area(r.adopted.topY)).toBeGreaterThanOrEqual(Math.max(0.6 * main, (Math.PI * 0.16) / 0.3) - 1e-6);
    expect(area(r.adopted.topX)).toBeGreaterThanOrEqual(0.5 * main - 1e-6);
  });
});

describe('walls (12)', () => {
  const wall = (o: Partial<WallDemand> = {}): WallDemand => ({ key: 'wall:1', name: 'P1', length: 3, height: 3, thickness: 0.2, combos: [{ combo: 'U', pu: 800, mu: 300, vu: 150, muV: 2, muH: 2 }], ...o });
  const c = { mat: { fc: 25, fy: 420 }, cover: 0.025, barDia: 10, diameters: [10, 12, 16] };
  const at = (r: ReturnType<typeof ts500Rules.wallRow>, l: string) => r.verifications.find((v) => v.label === l)!;

  it('are seven times as long as thick, 150 mm, with 0.0015 each way at 1.5t and 300 mm', () => {
    const r = ts500Rules.wallRow(wall(), c, undefined, f);
    expect(failing(r)).toEqual([]);
    expect(r.req.sMaxV).toBeCloseTo(0.3, 9);
    expect(ts500Rules.wallRow(wall({ thickness: 0.15 }), c, undefined, f).req.sMaxV).toBeCloseTo(0.225, 9);
    expect(at(ts500Rules.wallRow(wall({ length: 1.4 }), c, undefined, f), 'rcSheets.ts500.v.wallAspect').ok).toBe(true);
    expect(at(ts500Rules.wallRow(wall({ length: 1.35 }), c, undefined, f), 'rcSheets.ts500.v.wallAspect').ok).toBe(false);
    expect(at(ts500Rules.wallRow(wall({ length: 1.35 }), { ...c, pier: {} }, undefined, f), 'rcSheets.ts500.v.wallAspect')).toBeUndefined();
    const mesh = (dia: number, spacing: number) => ({ vertical: { diameter: dia, spacing }, horizontal: { diameter: dia, spacing }, curtains: 2 as const });
    expect(at(ts500Rules.wallRow(wall(), c, mesh(8, 0.3), f), 'rcSheets.v.wallRhoL').ok).toBe(true);
    expect(at(ts500Rules.wallRow(wall({ thickness: 0.25 }), c, mesh(8, 0.3), f), 'rcSheets.v.wallRhoL').ok).toBe(false);
  });
});

describe('ribbed floors (11.3)', () => {
  const R = ribRules('ts500-2000');

  it('d/2, or d/4 over 3·Vcr; open stirrups at 250 mm below Vcr; one cross rib past 4 m and two past 7 m', () => {
    expect(R.stirrupSpacing(0.3, 50, 40)).toBe(0.15);
    expect(R.stirrupSpacing(0.3, 121, 40)).toBe(0.075);
    expect(R.openStirrups).toEqual({ spacing: 0.25, clause: '§11.3.3' });
    expect([4, 4.1, 7, 7.1].map((s) => R.crossRibs!(s).count)).toEqual([0, 1, 1, 2]);
  });

  it('are as deep as Table 13.1 asks: ℓ/15, ℓ/18, ℓ/20 and ℓ/8', () => {
    for (const [ends, over] of [['simple', 15], ['oneEnd', 18], ['both', 20], ['cantilever', 8]] as const) {
      expect(R.depth({ span: 6, ends, h: 6 / over + 0.001 } as never)!.ok, ends).toBe(true);
      expect(R.depth({ span: 6, ends, h: 6 / over - 0.001 } as never)!.ok, ends).toBe(false);
    }
  });
});
