/** Deflections of the sheets' beams and slabs: the depth that spares the calculation, and the cracked, long-term deflection against each code's limit. */
import { describe, it, expect } from 'vitest';
import { creepShrinkage } from '../../bridge/ec2';
import { aciDeflection, cantileverRoot, chordCurve, chordDeflectionEI, cirsocShrinkFailsDeflection, governingChordStations, ec2Deflection, slabEdges, slabSpanInput, ts500Deflection, ts500Inertia, type DeflectionInput, type ServiceSpan } from '../deflection';
import { crackedInertia, effectiveInertia } from '../../codes/cirsoc201/effective-inertia';
import { beamRow, type BeamDemand, type SectionEnv } from '../beam-row';
import { slabRow, type SlabDemand } from '../slab-row';
import { rulesFor } from '../codes';
import { groupsArea, meshArea } from '../bars';
import { makeFmt } from '../format';
import { readDeflectionSettings, migrateDesignOptions } from '../design-options';

const f = makeFmt('.');
const MECH = { crackedInertia, effectiveInertia };
const CIRSOC = aciDeflection(MECH, 'cirsoc');
const ACI = aciDeflection(MECH, 'aci');
const zero = { k: 0, m: 0 };
const svc = (dead: { k: number; m: number }, live: { k: number; m: number }, roof = zero): ServiceSpan => ({ dead, live, roof, names: { dead: 'D', live: 'L', roof: '' } });
const beamInput = (o: Partial<DeflectionInput> = {}): DeflectionInput => ({
  member: 'beam', section: { b: 0.3, h: 0.6, d: 0.55, dPrime: 0.05, As: 10e-4, AsPrime: 0, AsReq: 9e-4 }, L: 6, ends: 'both', fc: 25, fy: 420,
  service: svc({ k: 400, m: 80 }, { k: 200, m: 40 }), settings: { supports: 'fragile' }, ...o,
});

describe('the chord deflection from the moment diagram', () => {
  const L = 6, w = 10, xs = Array.from({ length: 65 }, (_, i) => (i / 64) * L);
  it('is 5wL⁴/384 at midspan of a simple span and wL⁴/384 of a fixed one, times EI', () => {
    expect(chordDeflectionEI(xs, xs.map((x) => (w * x * (L - x)) / 2), L)[32]).toBeCloseTo((5 * w * L ** 4) / 384, 0);
    expect(chordDeflectionEI(xs, xs.map((x) => (w * x * (L - x)) / 2 - (w * L * L) / 12), L)[32]).toBeCloseTo((w * L ** 4) / 384, 0);
  });
  it('is wL⁴/8 at the tip of a cantilever, held at either end', () => {
    expect(chordDeflectionEI(xs, xs.map((x) => (-w * (L - x) ** 2) / 2), L, 'start')[64]).toBeCloseTo((w * L ** 4) / 8, -1);
    expect(chordDeflectionEI(xs, xs.map((x) => (-w * x ** 2) / 2), L, 'end')[0]).toBeCloseTo((w * L ** 4) / 8, -1);
  });
});

describe('ACI 318-19 and CIRSOC 201-2025 §24.2', () => {
  it('spares the calculation at the depth of Table 9.3.1.1, scaled by 0.4 + fy/700', () => {
    const o = CIRSOC.check(beamInput({ settings: {} }), f);
    expect(o.computed).toBe(false);
    expect(o.ok).toBe(true);
    expect(o.line.label).toBe('rcSheets.v.deflectionDepth');
    expect(o.line.ratio).toBeCloseTo(6 / 21 / 0.6, 6);
    const o500 = CIRSOC.check(beamInput({ settings: {}, fy: 500, section: { b: 0.3, h: 0.35, d: 0.3, dPrime: 0.04, As: 6e-4, AsPrime: 0, AsReq: 5e-4 } }), f);
    expect(o500.line.ratio).toBeCloseTo(((6 / 21) * (0.4 + 500 / 700)) / 0.35, 6);
  });

  it('calculates under fragile partitions: Bischoff Ie at each load level, λΔ = ξ/(1 + 50ρ′), against ℓ/480', () => {
    const Ec = 4700 * 5 * 1000, n = 200000 / (Ec / 1000), Ig = (0.3 * 0.6 ** 3) / 12, Mcr = (0.62 * 5 * 1000 * Ig) / 0.3;
    const As = 10e-4, d = 0.55;
    const x = (-n * As + Math.sqrt((n * As) ** 2 + 2 * 0.3 * n * As * d)) / 0.3;
    const Icr = (0.3 * x ** 3) / 3 + n * As * (d - x) ** 2;
    const Ie = (M: number) => Math.min(Ig, Icr / (1 - ((2 / 3) * Mcr / M) ** 2 * (1 - Icr / Ig)));
    const dT = 600 / (Ec * Ie(120)), dD = 400 / (Ec * Ie(80)), dS = 460 / (Ec * Ie(120));
    const after = 2 * dS + (dT - dS);
    const o = CIRSOC.check(beamInput(), f);
    expect(o.computed).toBe(true);
    expect(o.ok).toBe(false);
    expect(o.line.label).toBe('rcSheets.v.deflection');
    expect(o.line.ratio).toBeCloseTo(after / (6 / 480), 4);
    expect(o.line.clause).toBe('§24.2, Tabla 24.2.2');
    expect(ACI.check(beamInput(), f).line.clause).toBe('§24.2, Table 24.2.2');
    expect(o.group.steps.find((x) => x.label === 'rcSheets.s.defl.camber')!.value).toBe(`${f(dD * 1000, 1)} mm`);
    expect(o.group.steps.find((x) => x.label === 'rcSheets.s.defl.frequency')!.value).toBe(`${f(5.6 / Math.sqrt(dS * 100), 1)} Hz`);
    const none = CIRSOC.check(beamInput({ settings: { supports: 'none', always: true } }), f);
    expect(none.line.ratio).toBeCloseTo((dT - dD) / (6 / 360), 4);
    expect(none.ok).toBe(true);
  });

  it('takes ξ by the load duration of Table 24.2.4.1.3 and the compression steel at midspan', () => {
    const at = (months: 3 | 60, AsPrime: number) => CIRSOC.check(beamInput({ settings: { supports: 'fragile', months }, section: { ...beamInput().section, AsPrime } }), f);
    const step = (o: ReturnType<typeof at>) => o.group.steps.find((s) => s.label === 'rcSheets.s.defl.longTerm')!.value;
    expect(step(at(60, 0))).toBe('λΔ = 2.00');
    expect(step(at(3, 0))).toBe('λΔ = 1.00');
    expect(step(at(60, 0.3 * 0.55 * 0.01))).toBe('λΔ = 1.33');
    expect(at(60, 0.3 * 0.55 * 0.01).line.ratio!).toBeLessThan(at(60, 0).line.ratio!);
  });

  it('fails a member short of the table whose service response is unknown, saying so', () => {
    const o = CIRSOC.check(beamInput({ settings: {}, L: 14, service: undefined }), f);
    expect(o.ok).toBe(false);
    expect(o.line.label).toBe('rcSheets.v.deflectionNoService');
    expect(o.group.steps.at(-1)!.label).toBe('rcSheets.s.defl.noService');
  });

  it('two-way slabs with beams: Table 8.3.1.2 with 120 mm in CIRSOC and 125 mm in ACI, 10 % more at a bare discontinuous edge', () => {
    const tw = { lnLong: 5.7, lnShort: 4.7, alphaFm: 1.0, exterior: false, edgeBeams: false, bareEdges: 0, flat: false, continuousShare: 1 };
    const slab = (twoWay: typeof tw, h: number): DeflectionInput => ({ member: 'slab', section: { b: 1, h, d: h - 0.03, dPrime: 0.03, As: 3e-4, AsPrime: 0, AsReq: 2e-4 }, L: 6, ends: 'both', twoWay, fc: 25, fy: 420, settings: {} });
    const beta = 5.7 / 4.7;
    const hb = (5.7 * (0.8 + 420 / 1400)) / (36 + 5 * beta * 0.8);
    expect(CIRSOC.check(slab(tw, 0.2), f).line.demand).toBe(`${f(hb * 100, 1)} cm`);
    const small = { ...tw, lnLong: 3, lnShort: 2.8 };
    expect(CIRSOC.check(slab(small, 0.2), f).line.demand).toBe('12.0 cm');
    expect(ACI.check(slab(small, 0.2), f).line.demand).toBe('12.5 cm');
    expect(CIRSOC.check(slab({ ...tw, bareEdges: 1, exterior: true }, 0.2), f).line.demand).toBe(`${f(hb * 1.1 * 100, 1)} cm`);
    const stiff = { ...tw, alphaFm: 3 };
    expect(CIRSOC.check(slab(stiff, 0.2), f).line.demand).toBe(`${f(((5.7 * 1.1) / (36 + 9 * beta)) * 100, 1)} cm`);
  });

  it('two-way slabs without beams: Table 8.3.1.1 interpolated in fy', () => {
    const flat = { lnLong: 6, lnShort: 5, alphaFm: null, exterior: false, edgeBeams: false, bareEdges: 0, flat: true, continuousShare: 1 };
    const slab = (fy: number): DeflectionInput => ({ member: 'slab', section: { b: 1, h: 0.25, d: 0.22, dPrime: 0.03, As: 5e-4, AsPrime: 0, AsReq: 4e-4 }, L: 6, ends: 'both', twoWay: flat, fc: 25, fy, settings: {} });
    expect(CIRSOC.check(slab(420), f).line.demand).toBe(`${f((6 / 33) * 100, 1)} cm`);
    expect(CIRSOC.check(slab(500), f).line.demand).toBe(`${f((6 / (33 - (3 * 80) / 130)) * 100, 1)} cm`);
    expect(CIRSOC.check({ ...slab(420), twoWay: { ...flat, exterior: true } }, f).line.demand).toBe(`${f((6 / 30) * 100, 1)} cm`);
  });
});

describe('EN 1992-1-1 §7.4', () => {
  const EC2 = ec2Deflection(MECH);
  it('spares the calculation within the span-to-depth ratio of (7.16a) and (7.17)', () => {
    const x = beamInput({ ends: 'simple', fc: 30, fy: 500, settings: {}, section: { b: 0.3, h: 0.6, d: 0.55, dPrime: 0.05, As: 0.005 * 0.3 * 0.55, AsPrime: 0, AsReq: 0.005 * 0.3 * 0.55 } });
    const r0 = 1e-3 * Math.sqrt(30), rho = 0.005;
    const ld = 11 + (1.5 * Math.sqrt(30) * r0) / rho + 3.2 * Math.sqrt(30) * (r0 / rho - 1) ** 1.5;
    const o = EC2.check(x, f);
    expect(o.computed).toBe(false);
    expect(o.line.ratio).toBeCloseTo((6 / 0.55) / ld, 4);
    const fragile = EC2.check({ ...x, L: 8, settings: { supports: 'fragile' } }, f);
    expect(fragile.line.ratio).toBeCloseTo((8 / 0.55) / (ld * 7 / 8), 4);
  });

  /*
   * A lightly reinforced slab strip, C30/37, B500, ρ = 0,3 % (ρ0 = 0,548 %), As = 1,5·As,req, simply supported:
   *   (7.16a) gives 11 + 1,5·√30·0,548/0,3 + 3,2·√30·(0,548/0,3 − 1)^1,5 = 11 + 15,0 + 13,1 = 39,2, times 1,5 = 58,7.
   *   The UK annex caps it at 40·K = 40 (NA Table NA.5, note 6): a slab at l/d = 45 must be calculated.
   */
  it('caps l/d at 40·K under the UK annex, and not under the recommended values', () => {
    const x = beamInput({ member: 'slab', ends: 'simple', fc: 30, fy: 500, L: 4.5, settings: {}, section: { b: 1, h: 0.13, d: 0.1, dPrime: 0.03, As: 1.5 * 0.003 * 0.1, AsPrime: 0, AsReq: 0.003 * 0.1 } });
    expect(EC2.check(x, f).line.label).toBe('rcSheets.v.deflectionDepth');
    const uk = ec2Deflection(MECH, { ldMaxK: 40 }).check(x, f);
    expect(uk.line.label).not.toBe('rcSheets.v.deflectionDepth');
    expect(ec2Deflection(MECH, { ldMaxK: 40 }).check({ ...x, L: 3.9 }, f).line.ratio).toBeCloseTo(39 / 40, 6);
  });

  it('calculates with ζ interpolation and Ec,eff = Ecm/(1 + φ) under the quasi-permanent loads, against l/250', () => {
    const x = beamInput({ fc: 30, fy: 500, settings: { always: true, creep: 2 } });
    const o = EC2.check(x, f);
    const Ecm = 22000 * (38 / 10) ** 0.3 * 1000, Eeff = Ecm / 3, fctm = 0.3 * 30 ** (2 / 3) * 1000;
    const Ig = 0.0054, Mcr = (fctm * Ig) / 0.3;
    const n = 200000 / (Eeff / 1000), As = 10e-4, d = 0.55;
    const kd = (-n * As + Math.sqrt((n * As) ** 2 + 2 * 0.3 * n * As * d)) / 0.3;
    const III = (0.3 * kd ** 3) / 3 + n * As * (d - kd) ** 2;
    const z = 1 - 0.5 * (Mcr / 92) ** 2;
    const dq = (460 / Eeff) * (z / III + (1 - z) / Ig);
    expect(o.computed).toBe(true);
    const ecs = creepShrinkage(30, 50, (300 * 600) / 900, 28).eps;
    const cs = 0.063 * 36 * ecs * n * ((z * As * (d - kd)) / III + ((1 - z) * As * (d - 0.3)) / Ig);
    expect(cs).toBeGreaterThan(0.001);
    expect(o.line.ratio).toBeCloseTo((dq + cs) / (6 / 250), 4);
    expect(o.group.steps.some((s) => s.label === 'rcSheets.s.defl.shrinkage')).toBe(true);
  });
});

describe('TS 500', () => {
  const TS = ts500Deflection(MECH);
  it('spares a beam at the depth of Table 13.1: ℓ/10, ℓ/12, ℓ/15 and ℓ/5', () => {
    for (const [ends, over] of [['simple', 10], ['oneEnd', 12], ['both', 15], ['cantilever', 5]] as const) {
      const at = (h: number) => TS.check(beamInput({ settings: {}, ends, L: 6, section: { ...beamInput().section, h, d: h - 0.05 } }), f);
      const enough = at(6 / over + 0.001);
      expect(enough.computed, ends).toBe(false);
      expect(enough.line).toMatchObject({ label: 'rcSheets.v.deflectionDepth', ok: true, clause: '13.2.1, Çizelge 13.1' });
      expect(at(6 / over - 0.01).computed, ends).toBe(true);
    }
  });

  it('calculates under fragile partitions with Mcr = 2.5·fctd·Ic/y and λ = γt/(1 + 50ρ′), against ℓ/480', () => {
    const Ec = (3250 * 5 + 14000) * 1000, n = 200000 / (Ec / 1000), Ig = (0.3 * 0.6 ** 3) / 12, As = 10e-4, d = 0.55;
    const Mcr = ((2.5 * 0.35 * 5) / 1.5) * 1000 * Ig / 0.3;
    expect(Mcr).toBeCloseTo(52.5, 6);
    const kd = (-n * As + Math.sqrt((n * As) ** 2 + 2 * 0.3 * n * As * d)) / 0.3;
    const Icr = (0.3 * kd ** 3) / 3 + n * As * (d - kd) ** 2;
    const Ie = (Mcr / 120) ** 3 * Ig + (1 - (Mcr / 120) ** 3) * Icr;
    const delta = (600 + 2 * 460) / (Ec * Ie);
    const o = TS.check(beamInput(), f);
    expect(o.computed).toBe(true);
    expect(o.line).toMatchObject({ label: 'rcSheets.v.deflection', clause: '13.2, Çizelge 13.3' });
    expect(o.line.ratio).toBeCloseTo(delta / (6 / 480), 4);
    const compressed = TS.check(beamInput({ section: { ...beamInput().section, AsPrime: 8.25e-4 } }), f);
    expect(compressed.group.steps.find((x) => x.label === 'rcSheets.s.defl.longTerm')!.value).toBe('λ = 1.60');
  });

  it('averages midspan\'s inertia with the mean of its supports\' (13.2.2)', () => {
    expect(ts500Inertia(4, [])).toBe(4);
    expect(ts500Inertia(4, [2])).toBe(3);
    expect(ts500Inertia(4, [2, 6])).toBe(4);
    expect(ts500Inertia(4, [1, 2])).toBe((4 + 1.5) / 2);
  });

  it('spares a two-way slab at ℓn/35 of its shorter span where it is continuous all round, and one-way at ℓn/30', () => {
    const tw = { lnLong: 6, lnShort: 4, alphaFm: 2.5, exterior: true, edgeBeams: true, bareEdges: 0, flat: false, continuousShare: 0.5 };
    const slab = { member: 'slab' as const, section: { b: 1, h: 0.14, d: 0.11, dPrime: 0.03, As: 3e-4, AsPrime: 0, AsReq: 2e-4 }, L: 4, ends: 'both' as const, fc: 25, fy: 420, settings: {} };
    expect(TS.check({ ...slab, twoWay: tw }, f).line).toMatchObject({ label: 'rcSheets.v.deflectionDepth', ok: true, demand: `${f((4 / 35) * 100, 1)} cm` });
    expect(TS.check(slab, f).line.demand).toBe(`${f((4 / 30) * 100, 1)} cm`);
  });
});

describe('slab edges and spans', () => {
  const geom = { beams: [{ x1: 0, y1: 0, x2: 5, y2: 0, b: 0.2, h: 0.5, kind: 'beam' as const }, { x1: 0, y1: 4, x2: 5, y2: 4, b: 0.2, h: 0.5, kind: 'beam' as const }, { x1: 0, y1: 0, x2: 0, y2: 4, b: 0.2, kind: 'wall' as const }], columns: [{ x: 5, y: 0, b: 0.3, h: 0.3 }, { x: 5, y: 4, b: 0.3, h: 0.3 }] };
  it('reads continuity from the neighbouring panels and αf of a beam as a T against the slab strip', () => {
    const e = slabEdges({ x0: 0, x1: 5, y0: 0, y1: 4 }, 0.12, [{ x0: 0, x1: 5, y0: 4, y1: 8 }], geom);
    expect(e.y1.continuous).toBe(true);
    expect(e.y0.continuous).toBe(false);
    expect(e.x0.kind).toBe('wall');
    expect(e.x1.kind).toBe('free');
    const T = (sides: number) => {
      const p = Math.min(0.38, 0.48) * sides, A = 0.2 * 0.5 + p * 0.12, yc = (0.2 * 0.5 * 0.25 + p * 0.12 * 0.44) / A;
      return (0.2 * 0.5 ** 3) / 12 + 0.2 * 0.5 * (0.25 - yc) ** 2 + (p * 0.12 ** 3) / 12 + p * 0.12 * (0.44 - yc) ** 2;
    };
    expect(e.y1.alpha).toBeCloseTo(T(2) / ((4 * 0.12 ** 3) / 12), 6);
    expect(e.y0.alpha).toBeCloseTo(T(1) / ((2 * 0.12 ** 3) / 12), 6);
    const span = slabSpanInput({ lx: 5, ly: 4, oneWay: false }, e);
    expect(span.twoWay!.alphaFm).toBeNull();
    expect(span.twoWay!.lnLong).toBeCloseTo(5 - 0.1, 9);
  });
  it('counts the columns at a flat panel\'s corners as its edges\' supports, and not where a beam at that corner already rests on them', () => {
    const cols = [0, 5].flatMap((x) => [0, 4].map((y) => ({ x, y, b: 0.3, h: 0.4 })));
    const flat = slabEdges({ x0: 0, x1: 5, y0: 0, y1: 4 }, 0.2, [], { beams: [], columns: cols });
    expect(Object.values(flat).map((e) => e.kind)).toEqual(['columns', 'columns', 'columns', 'columns']);
    expect(flat.x0.half).toBeCloseTo(0.15, 9);
    expect(flat.y0.half).toBeCloseTo(0.2, 9);
    expect(slabSpanInput({ lx: 5, ly: 4, oneWay: false }, flat).twoWay).toMatchObject({ flat: true, alphaFm: null, exterior: true, edgeBeams: false });
    const balcony = slabEdges({ x0: 0, x1: 2, y0: 0, y1: 4 }, 0.15, [], { beams: [{ x1: 0, y1: 0, x2: 0, y2: 4, b: 0.3, h: 0.6, kind: 'beam' }], columns: [{ x: 0, y: 0, b: 0.3, h: 0.3 }, { x: 0, y: 4, b: 0.3, h: 0.3 }] });
    expect(balcony.y0.kind).toBe('free');
    expect(cantileverRoot(balcony)).toBe('x0');
  });
  it('finds a cantilever off its one held edge, with neighbouring panels allowed at its sides', () => {
    const free = { continuous: false, kind: 'free' as const, alpha: 0, half: 0 };
    expect(cantileverRoot({ x0: { ...free, kind: 'beam', alpha: 5, half: 0.1 }, x1: free, y0: { ...free, continuous: true }, y1: free })).toBe('x0');
    expect(cantileverRoot({ x0: { ...free, kind: 'beam', alpha: 5, half: 0.1 }, x1: free, y0: { ...free, kind: 'beam', alpha: 5, half: 0.1 }, y1: free })).toBeNull();
  });
});

const env = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const beamCtx = { mat: { fc: 25, fy: 420 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };

describe('the rows', () => {
  const beam = (service: ServiceSpan | undefined): BeamDemand => ({
    key: 'beam:1:0', name: 'V1', length: 7, b: 0.25, h: 0.5,
    start: env(0, 0, 0), span: env(3.5, 160, 0), end: env(7, 0, 0),
    negAny: { value: 0 }, nNegAny: 0, vu: { value: 90 }, nAtV: 0, tu: { value: 0 },
    combos: [{ combo: 'U', mStart: 0, mSpan: 160, mEnd: 0, mPos: 160, xPos: 3.5, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: 90, nV: 0, t: 0 }],
    ...(service ? { service } : {}),
  } as BeamDemand);
  const heavy = svc({ k: 400, m: 95 }, { k: 200, m: 40 });

  it('only rejects unsolved trials below the same depth tolerance as the full CIRSOC check', () => {
    const service = { ...heavy, unsolved: true as const };
    const d = { ...beam(service), service };
    for (const fy of [420, 500]) {
      const limit = (d.length / 16) * (0.4 + fy / 700) - 1e-6;
      for (const h of [limit - 1e-9, limit, limit + 1e-9]) {
        const trial = { ...d, h };
        const ctx = { ...beamCtx, mat: { ...beamCtx.mat, fy } };
        const row = rulesFor('cirsoc201-2025').beamRow(trial, ctx, undefined, f);
        const refused = row.verifications.some(v => !v.ok && v.label === 'rcSheets.v.deflectionRoofService');
        expect(refused).toBe(h < limit);
        expect(cirsocShrinkFailsDeflection(trial, fy, f)).toBe(refused);
      }
    }
    const short = { ...d, h: 0.3 };
    expect(cirsocShrinkFailsDeflection({ ...short, serviceOff: true }, 420, f)).toBe(false);
    expect(cirsocShrinkFailsDeflection({ ...short, service: heavy }, 420, f)).toBe(false);
    expect(cirsocShrinkFailsDeflection({ ...short, service: { ...service, alternatives: [heavy] } }, 420, f)).toBe(false);
    expect(cirsocShrinkFailsDeflection(short, Infinity, f)).toBe(false);
    expect(cirsocShrinkFailsDeflection({ ...short, length: Number.MAX_VALUE }, Number.MAX_VALUE, f)).toBe(false);
  });

  it('matches the full depth check on continuous and cantilever beams, including when service is mandatory', () => {
    const service = { ...heavy, unsolved: true as const };
    const line = { group: 1, index: 0, spans: 3, startNode: 1, endNode: 2, lineName: 'V1' };
    const cases: [Partial<BeamDemand>, number][] = [
      [{ line, supportHalf: { start: 0.2, end: 0.2 } }, 18.5],
      [{ line: { ...line, index: 1 }, flange: { bf: 0.75, hf: 0.1 } }, 21],
      [{ ends: { start: { kind: 'column', half: 0.2 }, end: { kind: 'free', half: 0 } } }, 8],
    ];
    for (const [detail, divisor] of cases) {
      const d = { ...beam(service), ...detail, service };
      for (const h of [d.length / divisor - 2e-6, d.length / divisor]) {
        const trial = { ...d, h };
        const rejected = cirsocShrinkFailsDeflection(trial, beamCtx.mat.fy, f);
        expect(rejected).toBe(h < d.length / divisor);
        for (const deflection of [{ supports: 'none' }, { supports: 'nonFragile', always: true }, { supports: 'fragile' }] as const) {
          const ctx = { ...beamCtx, deflection };
          const row = rulesFor('cirsoc201-2025').beamRow(trial, ctx, undefined, f);
          const refused = row.verifications.some(v => !v.ok && v.label === 'rcSheets.v.deflectionRoofService');
          expect(refused).toBe(rejected || deflection.supports !== 'none');
        }
      }
    }
  });

  it('a proposal short of the deflection takes the steel that meets it, and its requirement says so for the run', () => {
    const plain = beamRow(beam(heavy), beamCtx, undefined, f);
    const wrapped = rulesFor('cirsoc201-2025').beamRow(beam(heavy), { ...beamCtx, deflection: { supports: 'nonFragile', always: true } } as never, undefined, f);
    const direct = CIRSOC.check({ ...beamInput(), member: 'beam', L: 7, ends: 'simple', service: heavy, settings: { supports: 'nonFragile', always: true }, section: { b: 0.25, h: 0.5, d: 0.5 - 0.025 - 0.008 - 0.008, dPrime: 0.045, As: groupsArea(plain.proposed.bottom) * 1e-4, AsPrime: groupsArea(plain.proposed.top) * 1e-4, AsReq: plain.req.bottom * 1e-4 } }, f);
    expect(direct.ok).toBe(false);
    const line = wrapped.verifications.find((v) => v.label === 'rcSheets.v.deflection')!;
    expect(line.ok).toBe(true);
    expect(wrapped.status).not.toBe('fail');
    expect(wrapped.isAdopted).toBe(false);
    expect(groupsArea(wrapped.proposed.bottom) + groupsArea(wrapped.proposed.top)).toBeGreaterThan(groupsArea(plain.proposed.bottom) + groupsArea(plain.proposed.top));
    expect(wrapped.req.bottom).toBeGreaterThan(plain.req.bottom);
    expect(wrapped.steps.find((g) => g.title === 'rcSheets.g.proposal')!.steps.some((s) => s.label === 'rcSheets.s.defl.proposal')).toBe(true);
    expect(wrapped.steps.some((g) => g.title === 'rcSheets.g.deflection')).toBe(true);
  });

  it('adopted bars short of the deflection fail; a member on the ground is not checked', () => {
    const plain = beamRow(beam(heavy), beamCtx, undefined, f);
    const r = rulesFor('aci318-19').beamRow(beam(heavy), { ...beamCtx, deflection: { supports: 'nonFragile', always: true } } as never, plain.proposed, f);
    expect(r.verifications.find((v) => v.label === 'rcSheets.v.deflection')!.ok).toBe(false);
    expect(r.status).toBe('fail');
    const off = rulesFor('aci318-19').beamRow({ ...beam(heavy), serviceOff: true } as BeamDemand, beamCtx as never, undefined, f);
    expect(off.verifications.some((v) => v.label.includes('deflection'))).toBe(false);
  });

  it('a slab proposal short of the deflection takes more steel in the strip it is read in', () => {
    const d = {
      key: 'slab:1', name: 'L1', lx: 5.5, ly: 5.5, h: 0.13,
      m: { bottomX: { value: 14 }, bottomY: { value: 14 }, topX: { value: 0 }, topY: { value: 0 } },
      service: { ...svc({ k: 20, m: 6 }, { k: 10, m: 3 }), strip: { face: 'bottomX' as const, reference: 'corners' as const } },
      edges: { x0: { continuous: false, kind: 'columns' as const, alpha: 0, half: 0.15 }, x1: { continuous: false, kind: 'columns' as const, alpha: 0, half: 0.15 }, y0: { continuous: false, kind: 'columns' as const, alpha: 0, half: 0.15 }, y1: { continuous: false, kind: 'columns' as const, alpha: 0, half: 0.15 } },
    } as SlabDemand;
    const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.02, diameters: [8, 10, 12, 16] };
    const plain = slabRow(d, ctx, undefined, f);
    const r = rulesFor('cirsoc201-2025').slabRow(d, ctx, undefined, f);
    const v = r.verifications.find((x) => x.label === 'rcSheets.v.deflection')!;
    expect(v.ok).toBe(true);
    expect(meshArea(r.proposed.bottomX)).toBeGreaterThan(meshArea(plain.proposed.bottomX));
    expect(r.status).not.toBe('fail');
  });
});

describe('the design data', () => {
  it('keeps only valid deflection settings, and keeps them through the options migration', () => {
    expect(readDeflectionSettings({ supports: 'fragile', months: 12, sustained: 0.5, creep: 2.2, always: true })).toEqual({ supports: 'fragile', months: 12, sustained: 0.5, creep: 2.2, always: true });
    expect(readDeflectionSettings({ supports: 'brick', months: 7, sustained: 2 })).toBeUndefined();
    expect(migrateDesignOptions({ torsion: 'compatibility', deflection: { supports: 'none' } }, undefined)).toEqual({ torsion: 'compatibility', deflection: { supports: 'none' } });
  });
});

it('known wrong result: #2670 — the triangular point-load moment diagram gives PL³/48 at midspan', () => {
  const L = 6, P = 12;
  const EI = chordDeflectionEI([0,L/2,L], [0,P*L/4,0], L);
  expect(EI[1]).toBeCloseTo(P * L**3 / 48, 10);
  expect(EI[0]).toBe(0);
  expect(EI[2]).toBe(0);
  for (const root of ['start','end'] as const) {
    const moments = root === 'start' ? [-P*L,0] : [0,-P*L];
    expect(chordDeflectionEI([0,L], moments, L, root)[root === 'start' ? 1 : 0]).toBeCloseTo(P * L**3 / 3, 10);
  }
});

it('evaluates the governing deflection between stations under an eccentric point load', () => {
  const L = 6, a = 2, P = 12;
  const curve = chordCurve([0,a,L], [0,P*a*(L-a)/L,0], L);
  const peak = governingChordStations([curve]);
  const distanceFromRight = Math.sqrt((L*L - a*a) / 3);
  expect(peak.displacement).toBeCloseTo(L - distanceFromRight, 11);
  expect(curve.at(peak.displacement).k).toBeCloseTo(P*a*distanceFromRight*(L*L-a*a-distanceFromRight**2)/(6*L), 10);
  expect(peak.moment).toBe(a);
});

it.each([['ACI', ACI], ['CIRSOC', CIRSOC], ['TS500', ts500Deflection(MECH)], ['EC2', ec2Deflection(MECH)]] as const)('known wrong result: #2670 %s checks upward service deflections at their full magnitude', (_, code) => {
  for (const supports of ['none', 'fragile'] as const) {
    const input = (sign: number, k: number) => beamInput({ service: svc({ k: sign * 0.2 * k, m: 0 }, { k: -sign * k, m: 0 }), settings: { supports, sustained: 1, always: true } });
    const up = code.check(input(1, 10000), f), down = code.check(input(-1, 10000), f);
    expect(up.line.ratio).toBeCloseTo(down.line.ratio!, 10);
    expect(up.ok).toBe(false);
    expect(code.check(input(1, 10), f).ok).toBe(true);
  }
});

it('known wrong result: #2670 selects the upward peak of a simply supported beam', () => {
  const curve = chordCurve([0, 3, 6], [0, -90, 0], 6);
  expect(governingChordStations([curve])).toEqual({ displacement: 3, moment: 3 });
  expect(curve.at(3).k).toBeCloseTo(-90 * 6 ** 2 / 12, 9);
});

it.each([[ACI, 0.125], [CIRSOC, 0.12]] as const)('known wrong result: #2670 bumps the governing slab table floor at a discontinuous edge (%o)', (code, floor) => {
  const slab = (h: number, bareEdges: number) => beamInput({ member: 'slab', settings: {}, service: undefined, section: { ...beamInput().section, h }, twoWay: { lnLong: 3, lnShort: 2.7, alphaFm: 1, exterior: true, edgeBeams: false, bareEdges, flat: false, continuousShare: 0 } });
  expect(code.check(slab(floor, 0), f).ok).toBe(true);
  expect(code.check(slab(floor * 1.1 - 0.0001, 1), f).ok).toBe(false);
  expect(code.check(slab(floor * 1.1, 1), f).ok).toBe(true);
});

it.each(['x', 'y'] as const)('known wrong result: #2670 the two supported edges determine the one-way %s span', dir => {
  const free = { continuous: false, kind: 'free' as const, alpha: 0, half: 0 };
  const held = { continuous: false, kind: 'beam' as const, alpha: 1, half: 0.1 };
  const ed = { x0: free, x1: free, y0: free, y1: free, [dir + '0']: held, [dir + '1']: { ...held, continuous: true } };
  expect(slabSpanInput({ lx: dir === 'x' ? 6 : 4, ly: dir === 'x' ? 4 : 6, oneWay: true }, ed)).toMatchObject({ L: 6, ends: 'oneEnd' });
  const span = slabSpanInput({ lx: 4, ly: 6, oneWay: false }, undefined);
  expect(span.L).toBe(6);
  for (const code of [ACI, CIRSOC, ec2Deflection(MECH), ts500Deflection(MECH)]) {
    expect(code.check(beamInput({ ...span, member: 'slab', service: undefined, settings: {} }), f).ok).toBe(false);
  }
});

describe('known wrong result: #2670 actual supported length of a slab edge', () => {
  const rect = { x0: 0, x1: 4, y0: 0, y1: 4 };
  const beam = { x1: 0, x2: 4, y1: 0, y2: 0, kind: 'beam' as const, b: 0.4, h: 0.2 };
  const wall = { ...beam, x2: 1, kind: 'wall' as const, b: 0.2 };
  it('credits the wall on its own metre and the beam on the other three', () => {
    for (const beams of [[beam, wall], [wall, beam]]) {
      const edge = slabEdges(rect, 0.2, [], { beams, columns: [] }).y0;
      expect(edge.kind).toBe('beam');
      expect(edge.alpha).toBeCloseTo((10 + 3 * 0.4 / 2) / 4, 10);
    }
  });

  it('uses the union for both beam coverage and continuity at the half-edge boundary', () => {
    for (const [length, held] of [[1.99, false], [2, true], [2.01, true]] as const) {
      const member = { ...beam, x2: length }, neighbour = { x0: 0, x1: length, y0: -4, y1: 0 };
      const edge = slabEdges(rect, 0.2, [neighbour, neighbour], { beams: [member, member], columns: [] }).y0;
      expect(edge.continuous).toBe(held);
      expect(edge.kind).toBe(held ? 'beam' : 'free');
    }
  });
});

it.each(['aci', 'cirsoc'] as const)('known wrong result: #2670 %s distinguishes an explicitly identified flat roof from a floor', code => {
  for (const member of ['beam', 'slab'] as const) for (const flatRoof of [true, false]) {
    const result = aciDeflection(MECH, code).check(beamInput({ member, flatRoof, settings: { supports: 'none', always: true } }), f);
    expect(result.line.capacity).toContain(flatRoof ? 'ℓ/180' : 'ℓ/360');
    expect(result.group.steps.find(step => step.label === 'rcSheets.s.defl.reading.none')?.formula).toContain(flatRoof ? 'ℓ/180' : 'ℓ/360');
  }
});

it('known wrong result: #2670 checks EC2 required compression steel on the high-ratio branch and names the applied equation', () => {
  const run = (tension: number, compression: number) => {
    const section = { b: 0.3, h: 0.6, d: 0.5, dPrime: 0.04, As: tension, AsReq: tension, AsPrime: 0.001, AsPrimeReq: compression };
    return ec2Deflection(MECH).check(beamInput({ section, fy: 500, ends: 'simple', settings: {}, service: undefined }), f);
  };
  const high = run(0.0015, 0.0003);
  const limit = 11 + 1.5 * 5 * 0.005 / (0.01 - 0.002) + 5 / 12 * Math.sqrt(0.002 / 0.005);
  expect(high.line.ratio).toBeCloseTo((6 / 0.5) / limit, 10);
  expect(high.group.steps[0]!.formula).toContain('7.16b');
  expect(run(0.00075, 0.0003).group.steps[0]!.formula).toContain('7.16a');
  expect(run(0.0015, 0.0015).ok).toBe(false);
});

it.each([['ACI', ACI], ['CIRSOC', CIRSOC], ['EC2', ec2Deflection(MECH)], ['TS500', ts500Deflection(MECH)]] as const)('known wrong result: #2670 %s uses the flanged neutral axis for each bending direction', (code, rules) => {
  for (const sign of [-1, 1]) for (const steel of [0.0008, 0.005]) {
    const section = { b: 0.3, h: 0.6, d: 0.55, dPrime: 0.05, As: steel, AsPrime: steel, AsReq: steel, flange: { bf: 0.9, hf: 0.12 } };
    const input = beamInput({ section, settings: { always: true, supports: 'none', creep: 0 }, service: svc({ k: sign * 500, m: sign * 300 }, zero) });
    const result = rules.check(input, f);
    const E = code === 'EC2' ? 22000 * (33 / 10) ** 0.3 : code === 'TS500' ? 3250 * 5 + 14000 : 4700 * 5;
    const fr = code === 'EC2' ? 0.3 * 25 ** (2 / 3) : code === 'TS500' ? (2.5 * 0.35 * 5) / 1.5 : 0.62 * 5;
    const yc = (0.3 * 0.6 * 0.3 + 0.6 * 0.12 * 0.06) / (0.3 * 0.6 + 0.6 * 0.12);
    const Ig = 0.3 * 0.6 ** 3 / 12 + 0.3 * 0.6 * (0.3 - yc) ** 2 + 0.6 * 0.12 ** 3 / 12 + 0.6 * 0.12 * (0.06 - yc) ** 2;
    const Mcr = fr * 1000 * Ig / (sign > 0 ? 0.6 - yc : yc);
    expect(result.group.steps.find(s => s.label.endsWith('.mcr'))?.value).toContain(f(Mcr, 1) + ' kN·m');
    const cells = 12000, dy = 0.6 / cells, n = 200000 / E;
    let area = 2 * n * steel, first = n * steel * 0.6, second = n * steel * (0.05 ** 2 + 0.55 ** 2);
    let kd = 0;
    for (let i = 0; i < cells; i++) {
      const y = (i + 0.5) * dy, width = (sign > 0 ? y < 0.12 : y > 0.48) ? 0.9 : 0.3;
      if (i === 1000 || i === 11000) { const barY = i * dy; area -= steel; first -= steel * barY; second -= steel * barY ** 2; }
      const da = width * dy;
      area += da; first += da * y; second += da * (y ** 2 + dy ** 2 / 12);
      kd = first / area;
      if ((i + 1) * dy >= kd) break;
    }
    const Icr = second - area * kd ** 2;
    expect(result.group.steps.find(s => s.label.endsWith('.icr'))?.value).toContain(f(Icr * 1e8, 0));
  }
});

it.each([ACI, CIRSOC, ec2Deflection(MECH), ts500Deflection(MECH)])('known wrong result: #2670 withholds an ambiguous roof load sum for a beam and slab', rules => {
  for (const member of ['beam', 'slab'] as const) {
    const base = beamInput({ member, settings: { always: true } });
    const service = svc({ k: 10, m: 2 }, zero, { k: 5, m: 1 });
    expect(rules.check({ ...base, service }, f).computed).toBe(false);
    expect(rules.check({ ...base, service }, f).ok).toBe(false);
    expect(rules.check(base, f).computed).toBe(true);
  }
});

it.each([ACI, CIRSOC, ec2Deflection(MECH), ts500Deflection(MECH)])('known wrong result: #2670 prints the actual tension steel and depth under reversed flange bending', rules => {
  const input = beamInput({ section: {...beamInput().section, As: 0.0012, AsPrime: 0.0004, dPrime: 0.08, flange: {bf: 0.9, hf: 0.12}},
    service: svc({k: -200, m: -120}, zero), settings: {always: true} });
  const step = rules.check(input, f).group.steps.find(s => s.label.endsWith('.icr'))!;
  expect(step.formula).toContain('As = 4.00 cm²');
  expect(step.formula).toContain("A's = 12.00 cm²");
  expect(step.formula).toContain('d = 52.0 cm');
});
