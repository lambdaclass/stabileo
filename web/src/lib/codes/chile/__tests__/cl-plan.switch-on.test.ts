import { describe, expect, it } from 'vitest';
import { buildLoadPlan, type LoadModelData, type LoadPlanInput } from '../../../engine/loads/load-plan';
import { frame, planInput, SEISMIC_ON } from '../../__tests__/family-plan-helpers';
import { designPressure, kz, velocityPressure, wallCp } from '../nch432-wind';
import { driftHeight } from '../nch431-roof';
import { clLowRise } from '../low-rise';
import type { ClPlanDetail } from '../nch433-seismic';

type Plan = ReturnType<typeof buildLoadPlan>;
const keys = (p: Plan) => p.blockedKeys.map((m) => m.key);
const notes = (p: Plan) => p.unsupportedKeys.map((m) => m.key);
const indexOf = (p: Plan, type: string) => p.cases.map((c, i) => ({ c, i })).filter(({ c }) => c.type === type).map(({ i }) => i);

const windOn = { enabled: true, basicSpeed: 30, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: true } } as LoadPlanInput['wind'];
const SANTIAGO = { latitudeS: 33.45, altitudeM: 570 };
const wind = (over: object = {}, basis: object = {}, model = frame()) => buildLoadPlan(planInput('chile', { model, wind: windOn, codeInputs: { 'nch432-wind': { ...SANTIAGO, exposure: 'B', ...over }, 'nch3171-basis': basis } }));

function lateral(p: Plan, caseIndex: number, axis: 'x' | 'y'): number {
  const q = (d: Plan['distributed'][number]) => (axis === 'x' ? [d.qX ?? 0, d.qXJ ?? d.qX ?? 0] : [d.qY ?? 0, d.qYJ ?? d.qY ?? 0]);
  return p.distributed.filter((d) => d.caseIndex === caseIndex).reduce((s, d) => s + ((q(d)[0]! + q(d)[1]!) / 2) * ((d.b ?? 0) - (d.a ?? 0)), 0)
    + p.nodal.filter((n) => n.caseIndex === caseIndex).reduce((s, n) => s + (axis === 'x' ? n.fx : n.fy), 0);
}

describe('NCh 432 on a frame', () => {
  it('Santiago: V = 34 m/s, and the walls carry the pressure of 6.3.1 integrated over the height', () => {
    const p = wind();
    expect(keys(p)).toEqual([]);
    const site = { V: 34, importance: 1, exposure: 'B', kzt: 1, ke: 1 } as const;
    const qh = velocityPressure(9, site), cp = wallCp(1);
    expect(p.factors.windQh!.value).toBeCloseTo(0.613 * kz(9, 'B') * 0.85 * 34 * 34, 9);
    const n = 2000, dz = 9 / n;
    let integral = 0;
    for (let k = 0; k < n; k++) integral += (designPressure(velocityPressure((k + 0.5) * dz, site), qh, cp.windward, 0) - designPressure(qh, qh, cp.leeward, 0)) / 1000 * dz;
    expect(Math.abs(lateral(p, indexOf(p, 'W')[0]!, 'x'))).toBeCloseTo(integral * 6, 2);
  });
  it('both senses of a direction are opposite, and the loads scale with I and V²', () => {
    const p = wind(), w = indexOf(p, 'W');
    const xs = w.map((i) => lateral(p, i, 'x')), ys = w.map((i) => lateral(p, i, 'y'));
    expect(xs.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 8);
    expect(ys.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 8);
    expect(Math.max(...xs)).toBeGreaterThan(0);
    const qh = p.factors.windQh!.value;
    expect(wind({}, { category: 'IV' }).factors.windQh!.value / qh).toBeCloseTo(1.22, 12);
    expect(wind({ latitudeS: 53.16, altitudeM: 30 }).factors.windQh!.value / qh).toBeCloseTo((44 / 34) ** 2, 12);
    expect(wind({ useKe: true }).factors.windQh!.value / qh).toBeCloseTo(Math.exp(-0.000119 * 570), 12);
  });
  it('0.9 D + 1.6 W, the wind of NCh 3171, and the notes on the rigid building and the date', () => {
    const p = wind();
    expect(p.combinations.map((c) => c.label)).toContain('0.9 D + 1.6 W');
    expect(notes(p)).toEqual(expect.arrayContaining(['loads.cl.wind.note.rigid', 'loads.cl.wind.note.inForce']));
    expect(p.refs.some((r) => /^(inpres|cirsoc|asce)/i.test(String(r.regulation)))).toBe(false);
  });
  it('asks for the place and refuses what the tables do not hold', () => {
    const at = (over: object) => keys(buildLoadPlan(planInput('chile', { wind: windOn, codeInputs: { 'nch432-wind': over } })));
    expect(at({})).toEqual(['loads.cl.wind.blocked.place']);
    expect(at({ latitudeS: 10, altitudeM: 0 })).toEqual(['loads.cl.wind.blocked.latitude']);
    expect(at({ place: 'site' })).toEqual(['loads.cl.wind.blocked.speed']);
    expect(at({ ...SANTIAGO, kzt: 0.9 })).toEqual(['loads.cl.wind.blocked.kzt']);
    expect(at({ place: 'easterIsland', useKe: true })).toEqual(['loads.cl.wind.blocked.altitude']);
    expect(at({ ...SANTIAGO, exposure: 'A' })).toEqual(['loadPlan.blocked.invalidCodeInput']);
    expect(at({ place: 'constructor' })).toEqual(['loadPlan.blocked.invalidCodeInput']);
    expect(at({ place: 'antarctica' })).toEqual([]);
  });
  it('a shed takes the same speed and pressure, or the same refusal', () => {
    const shed = { wind: 'across', eaveM: 6, ridgeM: 8, meanRoofM: 7, alongM: 30, acrossM: 20, roof: 'duo', slopeDeg: 11, ontoHighWall: false, spanM: 20, enclosure: 'enclosed' } as const;
    const ok = clLowRise(shed, { 'nch432-wind': { ...SANTIAGO, exposure: 'C' } });
    if ('blocked' in ok) throw new Error('refused');
    expect(ok.q).toBeCloseTo(velocityPressure(ok.heightM, { V: 34, importance: 1, exposure: 'C', kzt: 1, ke: 1 }) / 1000, 12);
    expect(ok.minimum).toEqual({ wall: 0.25, roof: 0.13 });
    const no = clLowRise(shed, {});
    expect('blocked' in no && no.blocked?.map((m) => m.key)).toEqual(['loads.cl.wind.blocked.place']);
  });
});

function shed(profile: ReadonlyArray<[number, number]>, shift = 0): LoadModelData {
  const nodes = new Map<number, { id: number; x: number; y: number; z?: number }>();
  const elements = new Map<number, { id: number; nodeI: number; nodeJ: number; sectionId: number; materialId: number }>();
  let n = 1, e = 1;
  const node = (x: number, y: number, z: number) => { nodes.set(n, { id: n, x, y: y + shift, z }); return n++; };
  const bar = (i: number, j: number) => { elements.set(e, { id: e, nodeI: i, nodeJ: j, sectionId: 1, materialId: 1 }); return e++; };
  let before: number[] = [];
  for (const x of [0, 4, 8]) {
    const row = profile.map(([y, z]) => node(x, y, z));
    for (let k = 1; k < row.length; k++) bar(row[k - 1]!, row[k]!);
    for (const end of [0, profile.length - 1]) bar(node(x, profile[end]![0], 0), row[end]!);
    before.forEach((id, k) => bar(id, row[k]!));
    before = row;
  }
  return { nodes, elements, sections: new Map([[1, { id: 1, a: 0.01 }]]), materials: new Map([[1, { id: 1, rho: 78.5 }]]), loadCases: [] };
}
const snow = (model: LoadModelData, over: object, basis: object = {}, extra: Partial<LoadPlanInput> = {}) => buildLoadPlan(planInput('chile', {
  model, tributaryWidth: 1, gravity: { mode: 'width' }, codeInputs: { 'nch431-snow': over, 'nch3171-basis': basis },
  snow: { enabled: true, pg: 1, source: 'site', terrain: 'C', exposure: 'partial', thermal: 'normal', category: 'II', roofKind: 'gable', slippery: false, partial: false } as LoadPlanInput['snow'], ...extra,
}));
/** Load on the middle frame's rafters by horizontal metre at y, per metre of roof. */
function across(p: Plan, model: LoadModelData, caseIndex: number, y: number, x = 4): number {
  let q = 0, count = 0;
  for (const el of model.elements.values()) {
    const a = model.nodes.get(el.nodeI)!, b = model.nodes.get(el.nodeJ)!;
    if (a.x !== x || b.x !== x || a.y === b.y || y < Math.min(a.y, b.y) || y > Math.max(a.y, b.y)) continue;
    const length = Math.hypot(b.y - a.y, (b.z ?? 0) - (a.z ?? 0)), s = ((y - a.y) / (b.y - a.y)) * length;
    for (const d of p.distributed) {
      if (d.caseIndex !== caseIndex || d.elementId !== el.id) continue;
      const from = d.a ?? 0, to = d.b ?? length;
      if (s < from || s > to) continue;
      q -= d.q + ((d.qJ ?? d.q) - d.q) * ((s - from) / (to - from)); count++;
    }
  }
  expect(count).toBeGreaterThan(0);
  return q;
}
const GABLE: Array<[number, number]> = [[0, 3], [6, 5], [12, 3]];

describe('NCh 431 on a roof', () => {
  it('a gable: ps balanced, then 0.3 ps windward and the surcharge of 8.2 leeward over its own width, both ways', () => {
    for (const shift of [0, -25]) {
      const model = shed(GABLE, shift), p = snow(model, { pg: 2 });
      expect(keys(p)).toEqual([]);
      const [balanced, plus, minus] = indexOf(p, 'S');
      expect(p.cases.filter((c) => c.type === 'S').map((c) => c.nameKey)).toEqual(['snow.case.balanced', 'snow.case.unbalanced', 'snow.case.unbalanced']);
      const S = 3, hd = driftHeight(2, 6), gamma = 0.426 * 2 + 2.2, extra = (hd * gamma) / Math.sqrt(S), width = (8 * Math.sqrt(S) * hd) / 3;
      const at = (k: number, y: number) => across(p, model, k, y + shift);
      for (const y of [1, 5, 7, 11]) expect(at(balanced!, y)).toBeCloseTo(1.4, 9);
      expect([at(plus!, 3), at(minus!, 9)].map((v) => +v.toFixed(9))).toEqual([0.42, 0.42]);
      expect(at(plus!, 6 + width - 0.01)).toBeCloseTo(1.4 + extra, 9);
      expect(at(plus!, 6 + width + 0.01)).toBeCloseTo(1.4, 9);
      expect(at(minus!, 6 - width + 0.01)).toBeCloseTo(1.4 + extra, 9);
      expect(at(minus!, 6 - width - 0.01)).toBeCloseTo(1.4, 9);
    }
  });
  it('Santiago reads pg = 0.25 from the table; the coast at sea level has none; the high Andes ask for a study', () => {
    const model = shed(GABLE);
    const p = snow(model, SANTIAGO);
    expect(across(p, model, indexOf(p, 'S')[0]!, 3)).toBeCloseTo(0.175, 9);
    expect(p.derivation.map((m) => m.key)).toContain('loads.cl.snow.derivation.table');
    const coast = snow(model, { latitudeS: 33.04, altitudeM: 10, coast: true });
    expect(indexOf(coast, 'S')).toEqual([]);
    expect(coast.derivation.map((m) => m.key)).toContain('loads.cl.snow.derivation.none');
    expect(keys(snow(model, { latitudeS: 34.5, altitudeM: 2800 }))).toEqual(['loads.cl.snow.blocked.noInformation']);
    expect(keys(snow(model, { latitudeS: 12, altitudeM: 100 }))).toEqual(['loads.cl.snow.blocked.outside']);
    expect(keys(snow(model, {}))).toEqual(['loads.cl.snow.blocked.place']);
    expect(keys(snow(model, { pg: -1 }))).toEqual(['loads.cl.snow.blocked.positive']);
    expect(keys(snow(model, { pg: 1, terrain: 'aboveTreeline', exposure: 'sheltered' }))).toEqual(['loads.cl.snow.blocked.exposureNA']);
    expect(keys(snow(model, { pg: 1, terrain: 'A' }))).toEqual(['loadPlan.blocked.invalidCodeInput']);
  });
  it('the place of the wind serves the snow, and its own overrides it', () => {
    const model = shed(GABLE);
    const shared = snow(model, {}, {}, { codeInputs: { 'nch432-wind': SANTIAGO, 'nch431-snow': {} } });
    expect(across(shared, model, indexOf(shared, 'S')[0]!, 3)).toBeCloseTo(0.175, 9);
    const own = snow(model, {}, {}, { codeInputs: { 'nch432-wind': SANTIAGO, 'nch431-snow': { latitudeS: 54.8, altitudeM: 20 } } });
    expect(across(own, model, indexOf(own, 'S')[0]!, 3)).toBeCloseTo(0.35, 9);
  });
  it('Ce, Ct, I and the least pf of a low roof', () => {
    const flat = shed([[0, 3], [12, 3.05]]), gable = shed(GABLE);
    const p = snow(flat, { pg: 2, terrain: 'B', exposure: 'full', thermal: 'unheated' }, { category: 'III' });
    expect(across(p, flat, indexOf(p, 'S')[0]!, 6)).toBeCloseTo(Math.max(0.7 * 0.9 * 1.2 * 1.1 * 2, 1.1), 9);
    const least = snow(flat, { pg: 0.8 });
    expect(across(least, flat, indexOf(least, 'S')[0]!, 6)).toBeCloseTo(0.8 + 0.25, 9);
    expect(notes(least)).toContain('loads.cl.snow.note.ponding');
    const steep = snow(gable, { pg: 0.8 });
    expect(across(steep, gable, indexOf(steep, 'S')[0]!, 3)).toBeCloseTo(0.56, 9);
  });
  it('several ridges: pf balanced and 0.5 pf at the ridge to 2 pf/Ce in the valley (8.4)', () => {
    const model = shed([[0, 3], [3, 4.5], [6, 3], [9, 4.5], [12, 3]]), p = snow(model, { pg: 2 });
    expect(keys(p)).toEqual([]);
    const [balanced, valleys] = indexOf(p, 'S');
    expect(p.cases[valleys!]!.nameKey).toBe('snow.case.unbalancedValleys');
    expect(across(p, model, balanced!, 5)).toBeCloseTo(1.4, 6);
    expect(across(p, model, valleys!, 5.999)).toBeCloseTo(2.8, 2);
    expect(across(p, model, valleys!, 3.001)).toBeCloseTo(0.7, 2);
    expect(across(p, model, valleys!, 4.5)).toBeCloseTo((0.7 + 2.8) / 2, 2);
  });
  it('snow enters the combinations of NCh 3171 with the earthquake at 0.2', () => {
    const p = snow(shed(GABLE), { pg: 2 }, {}, { seismic: SEISMIC_ON(false), codeInputs: { 'nch431-snow': { pg: 2 }, 'nch433-seismic': { nchZone: 2 } } });
    expect(keys(p)).toEqual([]);
    expect(p.combinations.some((c) => /1\.2 D \+ 1\.4 E.*0\.2 S/.test(c.label))).toBe(true);
    expect(notes(p)).toContain('loads.cl.snow.note.notCovered');
  });
});

const seismic = (over: object, extra: Partial<LoadPlanInput> = {}, basis: object = {}) =>
  buildLoadPlan(planInput('chile', { seismic: SEISMIC_ON(false), codeInputs: { 'nch433-seismic': over, 'nch3171-basis': basis }, ...extra }));

describe('NCh 433 on a frame', () => {
  const VALPARAISO = { comuna: 'Valparaíso/Valparaíso', site: 'C', system: 'rcSpecialFrames' };
  it('Valparaíso, soil C, special concrete frames: Q0 = Cmax I P spread by 6.2.5', () => {
    const p = seismic(VALPARAISO, { model: frame(4) });
    expect(keys(p)).toEqual([]);
    const P = p.factors.seismicWeight!.value, V = p.factors.baseShear!.value;
    expect(V / P).toBeCloseTo(0.35 * 1.05 * 0.4, 12);
    const detail = (p.seismic as ClPlanDetail).cl;
    expect(detail).toMatchObject({ zone: 3, a0: 0.4, s: 1.05, height: 12 });
    expect(detail.byAxis.x!.forces.reduce((a, b) => a + b, 0)).toBeCloseTo(V, 9);
    const a = [0, 1, 2, 3].map((k) => Math.sqrt(1 - k / 4) - Math.sqrt(1 - (k + 1) / 4));
    expect(detail.byAxis.x!.forces[0]! / detail.byAxis.x!.forces[1]!).toBeCloseTo(a[0]! / a[1]!, 9);
  });
  it('the torsion of each level grows with its height, ±0.10 b Zk/H', () => {
    const p = seismic(VALPARAISO), [plus, minus] = indexOf(p, 'E');
    const forces = (p.seismic as ClPlanDetail).cl.byAxis.x!.forces;
    const about = (k: number) => {
      const levels = new Map<number, { f: number; t: number }>();
      const nodes = planInput('chile').model.nodes;
      for (const n of p.nodal.filter((q) => q.caseIndex === k)) {
        const at = nodes.get(n.nodeId)!, l = levels.get(at.z!) ?? { f: 0, t: 0 };
        l.f += n.fx; l.t += (n.mz ?? 0) - n.fx * (at.y - 3) + n.fy * (at.x - 3);
        levels.set(at.z!, l);
      }
      return [...levels].sort((a, b) => a[0] - b[0]).map(([, l]) => l);
    };
    about(plus!).forEach((l, j) => {
      expect(l.f).toBeCloseTo(forces[j]!, 9);
      expect(Math.abs(l.t)).toBeCloseTo(0.1 * 6 * ((j + 1) / 3) * forces[j]!, 9);
      expect(about(minus!)[j]!.t).toBeCloseTo(-l.t, 9);
    });
  });
  it('the mass takes 25 % of the live load, or 50 % where people crowd or the user says so', () => {
    const w = (over: object, occupancyKey = 'cl_offices') => seismic({ ...VALPARAISO, ...over }, { occupancyKey }).factors.seismicWeight!.value;
    const dead = w({ crowded: false }) - 0.25 * (w({ crowded: true }) - w({ crowded: false })) / 0.25;
    expect(w({})).toBeCloseTo(w({ crowded: false }), 9);
    expect((w({ crowded: true }) - dead) / (w({ crowded: false }) - dead)).toBeCloseTo(2, 9);
    expect(w({}, 'cl_diningRooms')).toBeCloseTo(w({ crowded: true }, 'cl_diningRooms'), 9);
  });
  it('a period, the category, one storey with a diaphragm and a second system in Y', () => {
    const at = (over: object, extra: Partial<LoadPlanInput> = {}, basis: object = {}) => { const p = seismic({ ...VALPARAISO, ...over }, extra, basis); return p.factors.baseShear!.value / p.factors.seismicWeight!.value; };
    expect(at({ tx: 1 })).toBeCloseTo(((2.75 * 1.05 * 0.4) / 7) * 0.4 ** 1.6 < (1.05 * 0.4) / 6 ? (1.05 * 0.4) / 6 : ((2.75 * 1.05 * 0.4) / 7) * 0.4 ** 1.6, 12);
    expect(at({}, {}, { category: 'IV' }) / at({})).toBeCloseTo(1.2, 12);
    expect(at({ diaphragm: true }, { model: frame(1) }) / at({}, { model: frame(1) })).toBeCloseTo(0.8, 12);
    expect(at({ diaphragm: true }, { model: frame(2) })).toBeCloseTo(at({}, { model: frame(2) }), 12);
    const two = (seismic({ ...VALPARAISO, systemY: 'confinedMasonry' }).seismic as ClPlanDetail).cl.byAxis;
    expect(two.y!.c / two.x!.c).toBeCloseTo(0.55 / 0.35, 12);
  });
  it('tall buildings: the static analysis is conditional or out of 6.2.1, and says it', () => {
    const at = (storeys: number, over: object = {}) => notes(seismic({ ...VALPARAISO, ...over }, { model: frame(storeys, 6, 3) }));
    expect(at(5).some((k) => /conditional|notAllowed/.test(k))).toBe(false);
    expect(at(8)).toContain('loads.cl.seismic.note.conditional');
    expect(at(16)).toContain('loads.cl.seismic.note.notAllowed');
    expect(at(16, { comuna: 'Magallanes y de la Antártica Chilena/Primavera' }).some((k) => /conditional|notAllowed/.test(k))).toBe(false);
  });
  it('asks for the zone, and refuses F, an unknown commune or system, and a system over its height', () => {
    expect(keys(seismic({}))).toEqual(['loads.cl.seismic.blocked.zone']);
    expect(keys(seismic({ comuna: 'Atacama/Freirina' }))).toEqual(['loads.cl.seismic.blocked.comuna']);
    expect(keys(seismic({ nchZone: 2, site: 'F' }))).toEqual(['loads.cl.seismic.blocked.siteStudy']);
    expect(keys(seismic({ nchZone: 2, system: 'steelOmf' }, { model: frame(3) }))).toEqual(['loads.cl.seismic.blocked.system']);
    for (const system of ['constructor', 'toString', 'x']) expect(keys(seismic({ nchZone: 2, system }))).toEqual(['loadPlan.blocked.invalidCodeInput']);
    expect(keys(seismic({ nchZone: 4 }))).toEqual(['loadPlan.blocked.invalidCodeInput']);
    expect(keys(seismic({ nchZone: 2, tx: -1 }))).toEqual(['loadPlan.blocked.invalidCodeInput']);
    expect(keys(seismic({ nchZone: 2 }))).toEqual([]);
  });
});
