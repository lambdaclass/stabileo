import { describe, expect, it } from 'vitest';
import { buildLoadPlan, type LoadPlanInput } from '../../../engine/loads/load-plan';
import { frame, lateral, planInput, SEISMIC_ON } from '../../__tests__/family-plan-helpers';
import { designPressure, kz, velocityPressure, wallCp } from '../nb-wind';
import { boLowRise } from '../low-rise';
import type { BoPlanDetail } from '../nbds-seismic';

type Plan = ReturnType<typeof buildLoadPlan>;
const keys = (p: Plan) => p.blockedKeys.map((m) => m.key);
const notes = (p: Plan) => p.unsupportedKeys.map((m) => m.key);
const indexOf = (p: Plan, type: string) => p.cases.map((c, i) => ({ c, i })).filter(({ c }) => c.type === type).map(({ i }) => i);

const windOn = { enabled: true, basicSpeed: 30, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: true } } as LoadPlanInput['wind'];
const wind = (over: object = { windCity: 'Cochabamba', exposure: 'B' }, basis: object = {}) => buildLoadPlan(planInput('bolivia', { wind: windOn, codeInputs: { 'nb1225003-wind': over, 'nb1225002-basis': basis } }));

describe('APNB 1225003 on a frame', () => {
  it('Cochabamba: V = 44.3 m/s, and the walls carry the pressure of 7.2.1 integrated over the height', () => {
    const p = wind();
    expect(keys(p)).toEqual([]);
    const site = { V: 44.3, importance: 1, exposure: 'B', kzt: 1 } as const;
    const qh = velocityPressure(9, site), cp = wallCp(1);
    expect(p.factors.windQh!.value).toBeCloseTo(0.613 * kz(9, 'B') * 0.85 * 44.3 ** 2, 9);
    const n = 2000, dz = 9 / n;
    let integral = 0;
    for (let k = 0; k < n; k++) integral += (designPressure(velocityPressure((k + 0.5) * dz, site), qh, cp.windward, 0) - designPressure(qh, qh, cp.leeward, 0)) / 1000 * dz;
    expect(Math.max(...indexOf(p, 'W').map((i) => Math.abs(lateral(p, i, 'x'))))).toBeCloseTo(integral * 6, 2);
  });
  it('scales with I and V², with the factor 1.0 of the draft and its note', () => {
    const qh = wind().factors.windQh!.value;
    expect(wind(undefined, { category: 'IV' }).factors.windQh!.value / qh).toBeCloseTo(1.15, 12);
    expect(wind(undefined, { category: 'I' }).factors.windQh!.value / qh).toBeCloseTo(0.87, 12);
    expect(wind({ V: 30, exposure: 'B' }).factors.windQh!.value / qh).toBeCloseTo((30 / 44.3) ** 2, 12);
    const p = wind();
    expect(p.combinations.map((c) => c.label)).toContain('0.9 D + 1.0 W');
    expect(notes(p)).toEqual(expect.arrayContaining(['loads.bo.wind.note.rigid', 'loads.bo.combo.windReturn']));
    expect(p.refs.some((r) => /^(inpres|cirsoc|asce)/i.test(String(r.regulation)))).toBe(false);
  });
  it('a low speed is held by the 0.5 kN/m² minimum of 1.4.1', () => {
    const p = wind({ windCity: 'Tarija', exposure: 'B' });
    expect(notes(p)).toContain('loads.bo.wind.minimumGoverns');
    expect(Math.max(...indexOf(p, 'W').map((i) => Math.abs(lateral(p, i, 'x'))))).toBeGreaterThanOrEqual(0.5 * 6 * 9 - 1e-6);
  });
  it('refuses what the tables do not hold', () => {
    expect(keys(wind({}))).toEqual(['loads.bo.wind.blocked.speed']);
    for (const kzt of [0.9, Infinity, NaN]) expect(keys(wind({ V: 40, kzt }))).toEqual(['loads.bo.wind.blocked.kzt']);
    expect(keys(wind({ windCity: 'constructor' }))).toEqual(['loadPlan.blocked.invalidCodeInput']);
    expect(keys(wind({ V: 40, exposure: 'A' }))).toEqual(['loadPlan.blocked.invalidCodeInput']);
    expect(keys(wind({ V: 40 }, { category: 'V' }))).toContain('loadPlan.blocked.invalidCodeInput');
  });
  it('a shed takes the same speed and pressure, or the same refusal', () => {
    const shed = { wind: 'across', eaveM: 6, ridgeM: 8, meanRoofM: 7, alongM: 30, acrossM: 20, roof: 'duo', slopeDeg: 11, ontoHighWall: false, spanM: 20, enclosure: 'enclosed' } as const;
    const ok = boLowRise(shed, { 'nb1225003-wind': { windCity: 'Oruro' } });
    if ('blocked' in ok) throw new Error('refused');
    expect(ok.q).toBeCloseTo(velocityPressure(ok.heightM, { V: 29.4, importance: 1, exposure: 'C', kzt: 1 }) / 1000, 12);
    expect(ok.minimum).toEqual({ wall: 0.5, roof: 0.5 });
    const no = boLowRise(shed, {});
    expect('blocked' in no && no.blocked?.map((m) => m.key)).toEqual(['loads.bo.wind.blocked.speed']);
  });
});

const CBBA = { nbdsTown: 'Cochabamba/Cochabamba', soil: 'S3' };
const quake = (over: object = CBBA, more: Partial<LoadPlanInput> = {}, basis: object = {}) => buildLoadPlan(planInput('bolivia', { seismic: SEISMIC_ON(false), codeInputs: { 'nbds2023-seismic': over, 'nb1225002-basis': basis }, ...more }));
const detail = (p: Plan) => (p.seismic as BoPlanDetail).bo;
const weight = (p: Plan) => p.factors.seismicWeight!.value;

describe('NBDS 2023 on a frame', () => {
  it('Cochabamba on S3: Fa by interpolation, T of concrete frames and V = Cs W worked by hand', () => {
    const p = quake();
    expect(keys(p)).toEqual([]);
    const fa = 1.2 - (0.1 * (0.224 - 0.2)) / 0.067, d = detail(p);
    expect(d.fa).toBeCloseTo(fa, 9);
    expect(d.byAxis.x!.t).toBeCloseTo(0.0466 * 9 ** 0.9, 12);
    expect(d.byAxis.x!.cs).toBeCloseTo((2.5 * fa * 0.224) / 8, 9);
    expect(p.factors.baseShear!.value).toBeCloseTo(d.byAxis.x!.cs * weight(p), 9);
  });
  it('four cases in equilibrium with V, and the forces by w h below 0.5 s', () => {
    const p = quake(), e = indexOf(p, 'E'), v = p.factors.baseShear!.value;
    expect(e).toHaveLength(4);
    expect(e.map((i) => Math.max(Math.abs(lateral(p, i, 'x')), Math.abs(lateral(p, i, 'y'))))).toEqual(e.map(() => expect.closeTo(v, 6)));
    const f = detail(p).byAxis.x!.forces;
    expect(f.reduce((a, b) => a + b, 0)).toBeCloseTo(v, 9);
    expect(f[1]! / f[0]!).toBeCloseTo(2, 9);
  });
  it('the live load weighs 25 %, 50 % where people crowd and 80 % in stores', () => {
    const w0 = weight(quake(CBBA, { occupancyKey: 'bo_offices' }));
    expect(weight(quake({ ...CBBA, crowded: true }, { occupancyKey: 'bo_offices' }))).toBeGreaterThan(w0);
    const live = (weight(quake({ ...CBBA, crowded: true }, { occupancyKey: 'bo_offices' })) - w0) / 0.25;
    const q3 = weight(quake(CBBA, { occupancyKey: 'bo_classrooms' }));
    expect(q3).toBeCloseTo(w0 + 0.25 * live, 6);
    expect(weight(quake(CBBA, { occupancyKey: 'bo_storageLight' }))).toBeCloseTo(w0 - 0.25 * live + 0.8 * 2 * live, 6);
  });
  it('Ie divides R, τ multiplies S₀ and each direction takes its system', () => {
    const v = quake().factors.baseShear!.value;
    expect(quake(CBBA, {}, { category: 'IV' }).factors.baseShear!.value / v).toBeCloseTo(1.5, 9);
    expect(quake({ ...CBBA, topography: 1.2 }).factors.baseShear!.value / v).toBeCloseTo(1.2, 9);
    const d = detail(quake({ ...CBBA, system: 'steelScbf', systemY: 'steelOmf', structure: 'steelFrames' }));
    expect([d.byAxis.x!.r, d.byAxis.y!.r]).toEqual([6, 3.5]);
    expect(d.byAxis.y!.cs / d.byAxis.x!.cs).toBeCloseTo(6 / 3.5, 9);
  });
  it('tells when Article 22 does not reach the building, and what it leaves out', () => {
    expect(notes(quake())).not.toContain('loads.bo.seismic.note.dynamicRequired');
    expect(notes(quake(CBBA, { model: frame(11) }))).toContain('loads.bo.seismic.note.dynamicRequired');
    expect(notes(quake({ ...CBBA, regular: false }))).toEqual(expect.arrayContaining(['loads.bo.seismic.note.dynamicRequired', 'loads.bo.seismic.note.irregular']));
    expect(notes(quake())).toEqual(expect.arrayContaining(['loads.bo.seismic.note.vertical', 'loads.bo.seismic.note.orthogonal', 'loads.bo.seismic.note.drift']));
  });
  it('refuses what NBDS does not allow or does not say', () => {
    expect(keys(quake({}))).toEqual(['loads.bo.seismic.blocked.s0']);
    expect(keys(quake({ s0: 20 }))).toEqual(['loads.bo.seismic.blocked.s0Range']);
    expect(keys(quake({ s0: 0 }))).toEqual(['loads.bo.seismic.blocked.s0Range']);
    expect(keys(quake({ nbdsTown: 'La Paz/Lima', s0: 0.1 }))).toEqual(['loads.bo.seismic.blocked.town']);
    expect(keys(quake({ s0: 0.2, soil: 'S5' }))).toEqual(['loads.bo.seismic.blocked.soilStudy']);
    expect(keys(quake({ ...CBBA, topography: 1.5 }))).toEqual(['loads.bo.seismic.blocked.topography']);
    expect(keys(quake({ ...CBBA, system: 'rcFlatSlab' }, { model: frame(11) }))).toEqual(['loads.bo.seismic.blocked.height']);
    expect(keys(quake({ ...CBBA, systemY: 'rcLimitedWalls' }, { model: frame(9) }))).toEqual(['loads.bo.seismic.blocked.storeys']);
    expect(keys(quake({ ...CBBA, system: 'timber' }))).toEqual(['loadPlan.blocked.invalidCodeInput']);
    expect(keys(quake({ ...CBBA, directions: { x: false, y: false } }))).toEqual(['loads.tr.noDirection']);
  });
});
