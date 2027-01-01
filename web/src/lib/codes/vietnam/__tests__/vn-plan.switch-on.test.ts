import { describe, expect, it } from 'vitest';
import { buildLoadPlan, type LoadPlanInput } from '../../../engine/loads/load-plan';
import { frame, lateral, planInput, SEISMIC_ON } from '../../__tests__/family-plan-helpers';
import { kz, vnLowRise } from '../tcvn-wind';
import { VN_MESSAGES } from '../tcvn-seismic';
import { vnService, vnStrength } from '../tcvn-combinations';
import type { VnBasisInput } from '../inputs';

type Plan = ReturnType<typeof buildLoadPlan>;
const keys = (p: Plan) => p.blockedKeys.map((m) => m.key);
const all = (p: Plan) => [...p.derivation, ...p.assumptions, ...p.unsupportedKeys, ...p.blockedKeys].map((m) => m.key);
const indexOf = (p: Plan, type: string) => p.cases.map((c, i) => ({ c, i })).filter(({ c }) => c.type === type).map(({ i }) => i);
const sums = (list: ReadonlyArray<{ label: string }>) => list.map((c) => c.label);

const windOn = { enabled: true, basicSpeed: 30, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: true } } as LoadPlanInput['wind'];
const wind = (over: object = { w0: 0.95 }, more: Partial<LoadPlanInput> = {}, basis: VnBasisInput = {}) => buildLoadPlan(planInput('vietnam', { wind: windOn, codeInputs: { 'tcvn2737-wind': over, 'tcvn2737-basis': basis }, ...more }));

describe('TCVN 2737 combinations', () => {
  const present = (o: object) => ({ present: { D: true, L: true, Lr: false, W: true, E: false, S: false, R: false, F: false, H: false, T: false, ...o } }) as Parameters<typeof vnStrength>[0];
  const strength = (basis: VnBasisInput, over: Partial<LoadPlanInput> = {}, p: object = {}) => vnStrength(present(p), planInput('vietnam', { codeInputs: { 'tcvn2737-basis': basis }, ...over })).combinations;
  const factors = (c: { terms: ReadonlyArray<{ symbol: string; factor: number }> }) => c.terms.map((x) => `${x.factor} ${x.symbol}`).join(' + ');

  it('class C2: own weight 1.1, finishes 1.3, live 1.3 and wind 2.1, the second one at 0.9', () => {
    expect(strength({}).map(factors)).toEqual(expect.arrayContaining([
      '1.1 D + 1.3 D', '1.1 D + 1.3 D + 1.3 L', '1.1 D + 1.3 D + 2.1 W', '1.1 D + 1.3 D + 1.3 L + 1.89 W', '1.1 D + 1.3 D + 1.17 L + 2.1 W', '0.9 D + 0.9 D + 2.1 W',
    ]));
  });
  it('γn multiplies every load, never under 1 for class C1, and at least 1.2 for exceptional buildings', () => {
    expect(factors(strength({ consequence: 'C3' })[0]!)).toBe('1.265 D + 1.495 D');
    expect(factors(strength({ consequence: 'C1' })[0]!)).toBe('1 D + 1.131 D');
    expect(factors(strength({ exceptional: true })[0]!)).toBe('1.32 D + 1.56 D');
  });
  it('a class or a factor the code does not have stops the plan instead of reading as C2', () => {
    for (const basis of [{ consequence: 'C4' }, { ownWeightFactor: 1.2 }, { finishesFactor: 0.9 }, { exceptional: 'yes' }] as unknown as VnBasisInput[]) {
      const [field, value] = Object.entries(basis)[0]!;
      const plan = wind({ w0: 0.95 }, {}, basis);
      expect(plan.combinations).toEqual([]);
      expect(plan.blockedKeys).toContainEqual({ key: 'loadPlan.blocked.invalidCodeInput', params: { field, value: String(value) } });
    }
  });
  it('without finishes only the own weight is factored, and a caller with one dead load takes the larger', () => {
    expect(factors(strength({}, { dead: [] })[0]!)).toBe('1.1 D');
    expect(factors(vnStrength(present({})).combinations[0]!)).toBe('1.3 D');
  });
  it('a store keeps its whole load beside the wind', () => {
    const store = strength({}, { occupancyKey: 'vn_E1' }).map(factors);
    expect(store).toContain('1.1 D + 1.3 D + 1.2 L + 2.1 W');
    expect(store.some((x) => x.includes('1.08 L') || x.includes('1.89 W'))).toBe(false);
  });
  it('the earthquake at 1 with ψ2 of the area', () => {
    const quake = (occupancyKey: string) => strength({ consequence: 'C3' }, { occupancyKey }, { W: false, E: true }).map(factors);
    expect(quake('vn_B1')).toContain('1 D + 1 D + 0.3 L + 1 E');
    expect(quake('vn_C11')).toContain('1 D + 1 D + 0.6 L + 1 E');
    expect(quake('vn_E1')).toContain('1 D + 1 D + 0.8 L + 1 E');
  });
  it('service with every factor at 1 and the long-term set', () => {
    const service = vnService(present({}), planInput('vietnam')).map(factors);
    expect(service).toEqual(expect.arrayContaining(['1 D + 1 D', '1 D + 1 D + 1 L', '1 D + 1 D + 1 W', '1 D + 1 D + 1 L + 0.9 W', '1 D + 1 D + 0.9 L + 1 W', '1 D + 1 D + 0.35 L']));
  });
  it.each(['F', 'H', 'T', 'S', 'R'])('refuses %s', (s) => { expect(() => strength({}, {}, { [s]: true })).toThrow(); });
});

describe('the finishes on a frame', () => {
  it('go in a dead case of their own, and the own weight stays in the first', () => {
    const p = wind();
    const dead = indexOf(p, 'D');
    expect(dead).toHaveLength(2);
    expect(p.cases[dead[1]!]).toMatchObject({ group: 'finishes', own: true });
    const laid = p.distributed.filter((d) => d.caseType === 'D');
    expect(laid.length).toBeGreaterThan(0);
    expect(laid.every((d) => d.caseIndex === dead[1])).toBe(true);
    expect(sums(p.combinations).length).toBe(new Set(sums(p.combinations)).size);
  });
  it('without any there is one dead case', () => {
    expect(indexOf(wind(undefined, { dead: [] }), 'D')).toHaveLength(1);
  });
});

describe('TCVN 2737 wind on a frame', () => {
  it('zone II: the walls carry 0.852 W0 k c Gf over the height', () => {
    const p = wind();
    expect(keys(p)).toEqual([]);
    expect(p.factors.windQh!.value).toBeCloseTo(852 * 0.95 * kz(9, 'B'), 9);
    const e = indexOf(p, 'W');
    expect(e).toHaveLength(4);
    const hd = 9 / 6, D = 0.8, E = -(0.5 + (0.2 * (hd - 1)) / 4), n = 3000, dz = 9 / n;
    let front = 0;
    for (let k = 0; k < n; k++) front += kz((k + 0.5) * dz, 'B') * dz;
    const upper = 0.852 * 0.95 * 0.85 * 6 * (D * kz(9, 'B') * 9 - E * kz(9, 'B') * 9), lower = 0.852 * 0.95 * 0.85 * 6 * (D * front - E * kz(9, 'B') * 9);
    const f = Math.max(...e.map((i) => Math.abs(lateral(p, i, 'x'))));
    expect(f).toBeGreaterThanOrEqual(lower - 1e-6);
    expect(f).toBeLessThanOrEqual(upper + 1e-6);
  });
  it('the district gives W0, and terrain A pushes more than C', () => {
    const at = (o: object) => wind(o).factors.windQh!.value;
    expect(at({ windPlace: 'Hà Nội/Huyện Phú Xuyên (các địa danh hành chính còn lại)', w0: 5 })).toBeCloseTo(at({ w0: 1.25 }), 9);
    expect(at({ w0: 0.95, vnTerrain: 'A' })).toBeGreaterThan(at({ w0: 0.95 }));
    expect(at({ w0: 0.95, vnTerrain: 'C' })).toBeLessThan(at({ w0: 0.95 }));
  });
  it('a tall building asks for its period, and a flexible one for the gust', () => {
    const tall = { model: frame(14, 6, 3.5) };
    expect(new Set(keys(wind({ w0: 0.95 }, tall)))).toEqual(new Set(['loads.vn.wind.blocked.period']));
    expect(keys(wind({ w0: 0.95, windT1x: 2.3, windT1y: 2.5 }, tall))).toEqual(['loads.vn.wind.blocked.gustSpeed']);
    const p = wind({ w0: 0.95, v3s50: 44, windT1x: 2.3, windT1y: 2.5 }, tall);
    expect(keys(p)).toEqual([]);
    expect(all(p)).toContain('loads.vn.wind.derivation.gust');
    const stiff = wind({ w0: 0.95, windT1x: 0.9, windT1y: 0.9 }, tall), e = indexOf(p, 'W');
    expect(Math.abs(lateral(p, e[0]!, 'x'))).toBeGreaterThan(Math.abs(lateral(stiff, indexOf(stiff, 'W')[0]!, 'x')));
  });
  it('refuses what the tables do not hold', () => {
    expect(keys(wind({}))).toEqual(['loads.vn.wind.blocked.pressure']);
    for (const bad of [{ windPlace: 'constructor/x' }, { w0: 1, vnTerrain: 'D' }, { w0: 1, enclosure: 'open' }, { w0: -1 }, { w0: 1, windT1x: 0 }]) expect(keys(wind(bad))).toEqual(['loadPlan.blocked.invalidCodeInput']);
  });
  it('a shed takes the same pressure, or the same refusal', () => {
    const shed = { wind: 'across', eaveM: 6, ridgeM: 8, meanRoofM: 7, alongM: 30, acrossM: 20, roof: 'duo', slopeDeg: 11, ontoHighWall: false, spanM: 20, enclosure: 'enclosed' } as const;
    const ok = vnLowRise(shed, { 'tcvn2737-wind': { w0: 1.25, vnTerrain: 'A' } });
    if ('blocked' in ok) throw new Error('refused');
    expect(ok.q).toBeCloseTo(0.852 * 1.25 * kz(8, 'A') * 0.85, 12);
    const no = vnLowRise(shed, {});
    expect('blocked' in no && no.blocked?.map((m) => m.key)).toEqual(['loads.vn.wind.blocked.pressure']);
  });
});

const SITE = { seismicPlace: 'Hà Nội/Quận Ba Đình', groundType: 'C', q: 3 };
const quake = (over: object = SITE, more: Partial<LoadPlanInput> = {}, basis: VnBasisInput = {}) => buildLoadPlan(planInput('vietnam', { seismic: SEISMIC_ON(false), codeInputs: { 'tcvn9386-seismic': over, 'tcvn2737-basis': basis }, ...more }));

describe('TCVN 9386-1 on a frame', () => {
  it('Ba Đình on ground C: Fb = Sd(T1) W λ worked by hand', () => {
    const p = quake();
    expect(keys(p)).toEqual([]);
    const t1 = 0.075 * 9 ** 0.75;
    expect(t1).toBeGreaterThan(0.2);
    expect(t1).toBeLessThan(0.6);
    expect(p.factors.baseShear!.value).toBeCloseTo((0.1 * 1.15 * 2.5) / 3 * 0.85 * p.factors.seismicWeight!.value, 6);
    expect(all(p)).toContain('loads.vn.seismic.place');
  });
  it('the class of consequences sets γI, and an explicit class goes before it', () => {
    const v = quake().factors.baseShear!.value;
    expect(quake(SITE, {}, { consequence: 'C3' }).factors.baseShear!.value / v).toBeCloseTo(1.2, 9);
    expect(quake(SITE, {}, { consequence: 'C1' }).factors.baseShear!.value / v).toBeCloseTo(0.8, 9);
    expect(quake({ ...SITE, importance: 'IV' }).factors.baseShear!.value / v).toBeCloseTo(1.4, 9);
  });
  it('both dead cases weigh', () => {
    const w = (q: number) => quake(SITE, { dead: [{ labelKey: 'a', q }] }).factors.seismicWeight!.value;
    expect(w(3) - w(2)).toBeCloseTo(3 * 4 * 6 * 3, 6);
    expect(w(2) - w(0)).toBeCloseTo(2 * 3 * 4 * 6 * 3, 6);
  });
  it('says TCVN 9386-1 and never EN 1998-1', () => {
    const p = quake();
    expect(all(p).filter((k) => k in VN_MESSAGES)).toEqual([]);
    expect(p.refs.filter((r) => /^en|eurocode/i.test(String(r.regulation)))).toEqual([]);
  });
  it('says when the seismicity is low or very low', () => {
    expect(all(quake({ agR: 0.08, groundType: 'A', q: 1.5 }))).toContain('loads.vn.seismic.low');
    expect(all(quake({ agR: 0.03, groundType: 'A', q: 1.5 }))).toContain('loads.vn.seismic.veryLow');
    expect(all(quake()).filter((k) => /[lL]ow$/.test(k) && k.startsWith('loads.vn.seismic.') && !k.endsWith('verticalBelow'))).toEqual([]);
  });
  it('refuses without the site or the behavior factor', () => {
    expect(keys(quake({}))).toContain('loads.vn.seismic.blocked.agR');
    expect(keys(quake({ ...SITE, groundType: undefined }))).toContain('loads.vn.seismic.blocked.groundType');
    expect(keys(quake({ ...SITE, q: undefined }))).toContain('loads.vn.seismic.blocked.q');
    expect(keys(quake({ ...SITE, seismicPlace: 'Hà Nội/Lima' }))).toEqual(['loadPlan.blocked.invalidCodeInput']);
    expect(keys(quake({ ...SITE, importance: 'V' }))).toEqual(['loadPlan.blocked.invalidCodeInput']);
  });
});
