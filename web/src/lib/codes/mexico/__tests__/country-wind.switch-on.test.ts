import { describe, expect, it } from 'vitest';
import { buildLoadPlan, type LoadPlanInput } from '../../../engine/loads/load-plan';
import { frame, planInput } from '../../__tests__/family-plan-helpers';
import type { LowRiseBuilding, LowRiseWind, RoofPlace } from '../../families/low-rise-wind';
import { airFactor, countryLowRise, countryWind, flatRoofCp, leewardRoofCp, leewardWallCp, windwardRoofCp } from '../country-wind';
import type { NtcWindInput } from '../inputs';

const site: NtcWindInput = { place: 'country', vr: 150 / 3.6, roughness: 'R3', topography: 'T3', altitudeM: 2000, minTempC: 8 };
const wind = { enabled: true, basicSpeed: 36, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: false } } as LoadPlanInput['wind'];

describe('INIFED 2024, volume 4, part 3: speed and pressure', () => {
  it('G by altitude and temperature (Ec. 6, Tabla 4), qz with VD in km/h (Ec. 5)', () => {
    expect(airFactor(0, 25)).toBeCloseTo((0.392 * 760) / 298, 9);
    expect(airFactor(1250, 15)).toBeCloseTo((0.392 * 655) / 288, 9);
    const w = countryWind(site);
    if ('blocked' in w) throw new Error(w.blocked.key);
    expect(w.g).toBeCloseTo(0.837011, 6);
    expect(w.q(5)).toBeCloseTo(0.612714, 6);
    expect(w.q(40)).toBeCloseTo(0.612714 * 4 ** 0.28, 5);
  });

  it('FT is 0.9, 1 or the site’s own; the slopes of NTC-Viento are not read here', () => {
    const q = (more: Partial<NtcWindInput>) => { const w = countryWind({ ...site, ...more }); return 'blocked' in w ? w.blocked.key : w.q(5) / 0.612714; };
    expect(q({ topography: 'T2' })).toBeCloseTo(0.81, 5);
    expect(q({ topography: undefined, ft: 1.3 })).toBeCloseTo(1.69, 5);
    expect(q({ topography: 'T5b' })).toBe('loads.ntc.wind.country.blocked.ft');
    expect(q({ vr: undefined })).toBe('loads.ntc.wind.country.blocked.vr');
  });
});

describe('INIFED 2024, Tablas 5 to 9', () => {
  it('the leeward wall by the plan under 10° and by the slope above', () => {
    expect([0.5, 1, 1.5, 3, 6].map((bd) => leewardWallCp(bd))).toEqual([-0.5, -0.5, -0.4, -0.25, -0.2].map((v) => expect.closeTo(v, 9)));
    expect([12, 20, 22.5, 40].map((s) => leewardWallCp(2, s))).toEqual([-0.3, -0.4, -0.45, -0.5].map((v) => expect.closeTo(v, 9)));
    expect(leewardWallCp(0.1, 30)).toBeCloseTo(-0.75, 9);
  });
  it('roofs at the printed points and halfway between them', () => {
    expect([0.2, 1.5, 2.5, 4].map((x) => flatRoofCp(0.3, x))).toEqual([[-0.9, -0.4], [-0.5, 0], [-0.3, 0.1], [-0.2, 0.2]]);
    expect(flatRoofCp(2, 0.2)).toEqual([-1.3, -0.6]);
    expect(flatRoofCp(0.75, 0.7)).toEqual([-0.8, -0.35].map((v) => expect.closeTo(v, 9)));
    expect(windwardRoofCp(0.25, 20)).toEqual([-0.3, 0.2]);
    expect(windwardRoofCp(1.5, 25)).toEqual([-0.5, 0]);
    expect(windwardRoofCp(0.5, 60)).toEqual([0, expect.closeTo(0.69282, 5)]);
    expect([leewardRoofCp(0.25, 2, 10), leewardRoofCp(1, 2, 15), leewardRoofCp(0.5, 5, 30), leewardRoofCp(0.5, 9, 30)]).toEqual([-0.3, -0.6, -0.72, -0.9].map((v) => expect.closeTo(v, 9)));
  });
});

const SHED: LowRiseBuilding = { wind: 'across', eaveM: 6, ridgeM: 7.2, meanRoofM: 6.6, alongM: 12, acrossM: 24, roof: 'duo', slopeDeg: 11.309932, ontoHighWall: false, spanM: 12, enclosure: 'enclosed' };
const place = (slope: RoofPlace['slope'], fromEdge: number): RoofPlace => ({ slope, fromEdge, fromSpanEdge: fromEdge, behindRidge: 0, fromSide: 6 });

describe('a 12 × 24 m shed 6 m at the eaves', () => {
  it('walls and roof across the ridge, by hand', () => {
    const w = countryLowRise(SHED, site) as LowRiseWind;
    const faces = w.cases.map((c) => [c.windward(6), c.leeward(6), c.side(8), c.roof(place('windward', 3)), c.roof(place('leeward', 9))]);
    expect(faces[0]).toEqual([0.36763, -0.30636, -0.4289, -0.66478, -0.43955].map((v) => expect.closeTo(v, 4)));
    expect(faces[1]).toEqual([0.67399, 0, -0.12254, -0.05747, -0.13319].map((v) => expect.closeTo(v, 4)));
  });
  it('along the ridge the roof is read strip by strip', () => {
    const w = countryLowRise({ ...SHED, wind: 'along', alongM: 24, acrossM: 12 }, site) as LowRiseWind;
    expect(w.cases[0]!.leeward(6)).toBeCloseTo(-0.4289, 4);
    expect([1, 10, 15, 22].map((x) => w.cases[0]!.roof(place('along', x)))).toEqual([-0.9, -0.5, -0.3, -0.2].map((cp) => expect.closeTo(0.612714 * (cp - 0.2), 4)));
    expect(w.cuts.fromEdge).toEqual([3.3, 6.6, 13.2, 19.8].map((x) => expect.closeTo(x, 9)));
  });
});

describe('the wind of a plan', () => {
  const plan = (input: NtcWindInput) => buildLoadPlan(planInput('mexico', { wind, model: frame(3), codeInputs: { 'ntc23-wind': { ...input, directions: { x: true, y: false } } } }));
  it('loads each storey with 0.8 and the leeward coefficient of its plan, and cites INIFED', () => {
    const p = plan(site);
    expect(p.blockedKeys).toEqual([]);
    expect(p.cases.filter((c) => c.type === 'W').map((c) => c.nameKey)).toEqual(['loads.ntc.wind.country.case', 'loads.ntc.wind.country.case']);
    const xs = [...frame(3).nodes.values()], across = Math.max(...xs.map((n) => n.y)) - Math.min(...xs.map((n) => n.y)), along = Math.max(...xs.map((n) => n.x)) - Math.min(...xs.map((n) => n.x));
    const h = Math.max(...xs.map((n) => n.z ?? 0)) - Math.min(...xs.map((n) => n.z ?? 0));
    expect(h).toBeLessThanOrEqual(10);
    const total = p.nodal.filter((n) => n.caseType === 'W' && n.fx > 0).reduce((a, n) => a + n.fx, 0);
    expect(total).toBeCloseTo(0.612714 * (0.8 - leewardWallCp(across / along)) * across * h, 2);
    expect(p.refs.some((r) => String(r.regulation) === 'inifed-4-3')).toBe(true);
    expect(p.refs.some((r) => String(r.regulation) === 'ntc-viento')).toBe(false);
  });
  it('waits for VR, and refuses a place it does not know', () => {
    expect(plan({ place: 'country' }).blockedKeys.map((m) => m.key)).toEqual(['loads.ntc.wind.country.blocked.vr']);
    expect(plan({ ...site, place: 'jalisco' as never }).blockedKeys.map((m) => m.key)).toEqual(['loadPlan.blocked.invalidCodeInput']);
  });
});
