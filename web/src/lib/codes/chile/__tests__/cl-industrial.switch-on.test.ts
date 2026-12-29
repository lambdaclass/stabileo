import { describe, expect, it } from 'vitest';
import { buildLoadPlan, type LoadPlanInput } from '../../../engine/loads/load-plan';
import { frame, lateral, planInput, SEISMIC_ON } from '../../__tests__/family-plan-helpers';
import { IMPORTANCE, SITE, SYSTEMS, ZONE_AR, amplification, dampingFactor, dampingOf, findIndustrialSystem, industrialCoefficient, peakOrdinate, reduction, staticAllowed, verticalCoefficient } from '../nch2369-tables';
import { ZONE_A0 } from '../nch433-spectrum';
import type { ClIndustrialPlanDetail } from '../nch2369-seismic';

type Plan = ReturnType<typeof buildLoadPlan>;
const keys = (p: Plan) => p.blockedKeys.map((m) => m.key);
const notes = (p: Plan) => p.unsupportedKeys.map((m) => m.key);
const detailOf = (p: Plan) => (p.seismic as ClIndustrialPlanDetail).clIndustrial;

const plan = (over: object = {}, extra: Partial<LoadPlanInput> = {}, basis: object = {}) => {
  const input = planInput('chile', { seismic: SEISMIC_ON(false), codeInputs: { 'nch2369-seismic': over, 'nch3171-basis': basis }, ...extra });
  return buildLoadPlan({ ...input, regulations: { ...input.regulations, seismic: { ...input.regulations.seismic!, adapterId: 'nch2369-seismic' } } });
};
const CONCEPCION = { comuna: 'Biobío/Concepción', site: 'C' };

describe('NCh 2369:2025, the tables', () => {
  it('Tabla 3: Ar is 1.4 times the A0 of NCh 433 in every zone', () => {
    for (const z of [1, 2, 3] as const) expect(ZONE_AR[z]).toBeCloseTo(1.4 * ZONE_A0[z], 12);
  });
  it('Tabla 7: R and damping of systems across the table', () => {
    const of = (k: string) => { const s = findIndustrialSystem(k)!; return [s.r, dampingOf(s, 'welded'), dampingOf(s, 'bolted')]; };
    expect(of('steelMomentDuctile')).toEqual([5, 0.02, 0.03]);
    expect(of('steelBraced')).toEqual([3, 0.02, 0.03]);
    expect(of('rcWalls')).toEqual([5, 0.05, 0.05]);
    expect(of('precastDryWelded')).toEqual([3, 0.02, 0.02]);
    expect(of('timberGlulamFrames')).toEqual([2.5, 0.03, 0.03]);
    expect(of('other')).toEqual([1.5, 0.02, 0.02]);
    expect(new Set(SYSTEMS.map((s) => s.key)).size).toBe(SYSTEMS.length);
    expect(findIndustrialSystem('constructor')).toBeUndefined();
  });
  it('eq. 3 starts at 1, and R* reaches R at 0.16 R T1 from 1.5 at rest', () => {
    for (const site of Object.values(SITE)) expect(amplification(0, site)).toBe(1);
    expect(amplification(0.4, SITE.C)).toBeCloseTo((1 + 4.5) / 2, 12);
    expect(reduction(5, 0, SITE.C)).toBe(1.5);
    expect(reduction(5, 0.14, SITE.C)).toBeCloseTo(1.5 + 3.5 / 2, 12);
    expect(reduction(5, 0.28, SITE.C)).toBe(5);
    expect(reduction(1, 0, SITE.C)).toBe(1);
  });
  it('the coefficient, by hand: zone 3 on C, R = 3, welded, T* = 0.4 s and 1.5 s', () => {
    const at = (t?: number, uncapped?: boolean) => industrialCoefficient({ r: 3, damping: 0.02, site: SITE.C, ar: 0.56, importance: 1, t, uncapped });
    const k = 0.56 * 1.05, eta = 2.5 ** 0.4;
    expect(dampingFactor(0.02)).toBeCloseTo(eta, 12);
    expect(at(0.4).raw).toBeCloseTo((k * eta * 2.75) / 3, 12);
    expect(at(0.4).max).toBeCloseTo((2.75 * k * eta) / 4, 12);
    expect(at(0.4)).toMatchObject({ governs: 'maximum', c: at(0.4).max });
    expect(at(0.4, true)).toMatchObject({ governs: 'period', max: null, c: at(0.4).raw });
    const x = 1.5 / 0.4;
    expect(at(1.5).raw).toBeCloseTo((k * eta * (1 + 4.5 * x ** 1.5)) / (1 + x ** 3) / 3, 12);
    expect(at(3)).toMatchObject({ governs: 'minimum', c: 0.25 * k });
  });
  it('without T* nothing on the spectrum goes over it, for every system and soil', () => {
    for (const site of Object.values(SITE)) for (const s of SYSTEMS) {
      const peak = peakOrdinate({ r: s.r, site });
      for (let t = 0; t <= 6; t += 0.0137) expect(amplification(t, site) / reduction(s.r, t, site)).toBeLessThanOrEqual(peak * 1.001);
    }
  });
  it('5.13 leaves R of 2 or less without a maximum', () => {
    const max = (r: number) => industrialCoefficient({ r, damping: 0.03, site: SITE.D, ar: 0.42, importance: 1, t: 0.5 }).max;
    expect([max(1), max(1.5), max(2)]).toEqual([null, null, null]);
    expect(max(2.5)).toBeGreaterThan(0);
  });
  it('5.7.1 and 5.2.2', () => {
    expect(verticalCoefficient({ site: SITE.D, ar: 0.42, importance: 1.2 })).toBeCloseTo(1.1 * 1.2 * 0.42, 12);
    expect(staticAllowed({ category: 'II', levels: 4, heightM: 12 })).toBe(true);
    expect(staticAllowed({ category: 'II', levels: 5, heightM: 12 })).toBe(false);
    expect(staticAllowed({ category: 'I', levels: 1, heightM: 12.1 })).toBe(false);
    expect(staticAllowed({ category: 'III', levels: 1, heightM: 5 })).toBe(false);
    expect(IMPORTANCE).toEqual({ I: 0.8, II: 1, III: 1.2, IV: 1.2 });
  });
});

describe('NCh 2369:2025 on a frame', () => {
  it('Concepción: the commune gives the zone, Q0 = C P and the storeys add up to it', () => {
    const p = plan({ ...CONCEPCION, tx: 0.4, ty: 1.5 });
    expect(keys(p)).toEqual([]);
    const d = detailOf(p), P = p.factors.seismicWeight!.value;
    expect(d).toMatchObject({ zone: 3, ar: 0.56, importance: 1, site: 'C' });
    expect(p.factors.baseShear!.value).toBeCloseTo(((2.75 * 0.56 * 1.05 * 2.5 ** 0.4) / 4) * P, 8);
    for (const axis of ['x', 'y'] as const) {
      const a = d.byAxis[axis]!;
      expect(a.forces.reduce((s, f) => s + f, 0)).toBeCloseTo(a.v, 9);
      expect(a.v).toBeCloseTo(a.c * P, 9);
    }
  });
  it('the six cases of 4.5.2: one direction whole with 0.3 of the other, and 0.3 of both for the vertical', () => {
    const p = plan({ ...CONCEPCION, tx: 0.4, ty: 1.5 }), { x, y } = detailOf(p).byAxis;
    const vx = x!.v, vy = y!.v;
    const cases = p.cases.map((c, i) => ({ group: c.group, type: c.type, x: lateral(p, i, 'x'), y: lateral(p, i, 'y') })).filter((c) => c.type === 'E');
    const expected = [['EH', 1, 0.3], ['EH', 1, -0.3], ['EH', 0.3, 1], ['EH', -0.3, 1], ['0.3EH', 0.3, 0.3], ['0.3EH', 0.3, -0.3]] as const;
    expect(cases).toHaveLength(6);
    expected.forEach(([group, fx, fy], i) => {
      expect(cases[i]!.group).toBe(group);
      expect(cases[i]!.x).toBeCloseTo(fx * vx, 8);
      expect(cases[i]!.y).toBeCloseTo(fy * vy, 8);
    });
  });
  it('one direction alone carries no force across it', () => {
    const p = plan({ ...CONCEPCION, directions: { x: false, y: true } });
    const e = p.cases.map((c, i) => ({ c, i })).filter(({ c }) => c.type === 'E');
    expect(e).toHaveLength(2);
    for (const { i } of e) { expect(lateral(p, i, 'x')).toBe(0); expect(lateral(p, i, 'y')).not.toBe(0); }
    expect(keys(plan({ ...CONCEPCION, directions: { x: false, y: false } }))).toEqual(['loads.tr.noDirection']);
  });
  it('4.5.1: the earthquake takes 1.0, the weight 1.2 or 0.9 with the vertical, and nothing of NCh 3171 keeps E', () => {
    const p = plan(CONCEPCION), cv = 1.2 * 0.56 * 1.05, seismic = p.combinations.filter((c) => c.terms.some((t) => t.symbol === 'E'));
    const strength = seismic.filter((c) => c.purpose !== 'service');
    expect(strength).toHaveLength(12);
    expect(strength.every((c) => c.origin?.code === 'nch2369-seismic' && c.origin.purpose === 'strength' && String(c.refs[0]!.regulation) === 'nch-2369')).toBe(true);
    expect(strength.every((c) => c.terms.find((t) => t.symbol === 'E')!.factor === 1)).toBe(true);
    const dead = (group: string) => strength.filter((c) => c.terms.some((t) => t.group === group)).map((c) => c.terms.find((t) => t.symbol === 'D')!.factor).sort((a, b) => a - b);
    const around = (share: number) => [0.9 - share * cv, 0.9 + share * cv, 1.2 - share * cv, 1.2 - share * cv, 1.2 + share * cv, 1.2 + share * cv].sort((a, b) => a - b);
    dead('EH').forEach((f, i) => expect(f).toBeCloseTo(around(0.3)[i]!, 3));
    dead('0.3EH').forEach((f, i) => expect(f).toBeCloseTo(around(1)[i]!, 3));
    const live = strength.flatMap((c) => c.terms.filter((t) => t.symbol === 'L').map((t) => t.factor)).sort((a, b) => a - b);
    [0.25 * (1 - cv), 0.25 * (1 - 0.3 * cv), 0.25 * (1 + 0.3 * cv), 0.25 * (1 + cv)].forEach((f, i) => expect(live[i]).toBeCloseTo(f, 3));
    expect(p.combinations.some((c) => c.origin?.code === 'nch3171-basis' && c.terms.every((t) => t.symbol !== 'E'))).toBe(true);
  });
  it('5.1.2: half the live load in a warehouse, whether its use or the reader says so', () => {
    const w = (over: object, occupancyKey = 'cl_offices') => plan({ ...CONCEPCION, ...over }, { occupancyKey });
    expect(detailOf(w({})).share).toBe(0.25);
    expect(detailOf(w({ storage: true })).share).toBe(0.5);
    expect(detailOf(w({}, 'cl_storageLight')).share).toBe(0.5);
    expect(detailOf(w({ storage: false }, 'cl_storageLight')).share).toBe(0.25);
    expect(w({ storage: true }).factors.seismicWeight!.value).toBeGreaterThan(w({}).factors.seismicWeight!.value);
  });
  it('says when the static analysis is out of its scope, and always what it leaves out', () => {
    const at = (storeys: number, category = 'II') => notes(plan(CONCEPCION, { model: frame(storeys, 6, 3) }, { category }));
    expect(at(3)).not.toContain('loads.cl.seismic.ind.note.static');
    expect(at(5)).toContain('loads.cl.seismic.ind.note.static');
    expect(at(3, 'III')).toContain('loads.cl.seismic.ind.note.static');
    expect(at(3)).toEqual(expect.arrayContaining(['loads.cl.seismic.ind.note.drift', 'loads.cl.seismic.ind.note.operation', 'loads.cl.seismic.ind.note.notCovered']));
  });
  it('asks for the place and refuses what the tables do not hold', () => {
    expect(keys(plan({}))).toEqual(['loads.cl.seismic.ind.blocked.zone']);
    expect(keys(plan({ comuna: 'Biobío/Atlantis' }))).toEqual(['loads.cl.seismic.ind.blocked.comuna']);
    expect(keys(plan({ nchZone: 2, site: 'F' }))).toEqual(['loads.cl.seismic.ind.blocked.siteStudy']);
    expect(keys(plan({ nchZone: 2, system: 'steelLightShed' }))).toEqual(['loads.cl.seismic.ind.blocked.oneStorey']);
    expect(keys(plan({ nchZone: 2, system: 'steelLightShed' }, { model: frame(1) }))).toEqual([]);
    for (const bad of [{ system: 'toString' }, { systemY: 'x' }, { joints: 'glued' }, { nchZone: 4 }, { tx: -1 }, { ty: 0 }]) {
      expect(keys(plan({ nchZone: 2, ...bad }))).toEqual(['loadPlan.blocked.invalidCodeInput']);
    }
  });
  it('NCh 433 stays the default of Chile and shares nothing of this input', () => {
    const p = buildLoadPlan(planInput('chile', { seismic: SEISMIC_ON(false), codeInputs: { 'nch433-seismic': CONCEPCION } }));
    expect(keys(p)).toEqual([]);
    expect(p.refs.some((r) => String(r.regulation) === 'nch-2369')).toBe(false);
    expect(p.combinations.some((c) => c.origin?.code === 'nch2369-seismic')).toBe(false);
  });
});
