import { describe, expect, it } from 'vitest';
import { buildLoadPlan } from '../../../engine/loads/load-plan';
import { frame, planInput, SEISMIC_ON } from '../../__tests__/family-plan-helpers';
import { CITIES, K1, cityOf, cpe, k1, k2, ka, kd, pd, pz } from '../is-wind';
import { IMPORTANCE, MIN_SHARE, SYSTEMS, TOWNS, ZONE_FACTOR, ah, approximatePeriod, findSystem, imposedShare, saOverG, storeyForces, townZone } from '../is-spectrum';
import { isLiveInMass } from '../is-seismic';

const windOn = { enabled: true, basicSpeed: 30, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: false }, bothSenses: false } as never;
const windTotal = (p: ReturnType<typeof buildLoadPlan>) => p.nodal.filter((n) => n.caseType === 'W' && n.caseIndex === p.cases.findIndex((c) => c.type === 'W')).reduce((s, n) => s + n.fx, 0);
const keys = (p: { blockedKeys: ReadonlyArray<{ key: string }> }) => p.blockedKeys.map((m) => m.key);

describe('IS 875 (Part 3), the factors', () => {
  it('Annex A as Amendment No. 2 replaced it: Delhi and Lucknow at 50 m/s, Bengaluru at 33', () => {
    expect(CITIES).toHaveLength(77);
    expect([cityOf('Delhi'), cityOf('Lucknow'), cityOf('Bengaluru'), cityOf('Mumbai'), cityOf('Chennai'), cityOf('Bokaro')]).toEqual([50, 50, 33, 44, 50, 39]);
    expect(cityOf('Atlantis')).toBeUndefined();
  });

  it('Table 1: k1 by class and zone, 1.0 for general buildings', () => {
    expect([33, 39, 44, 47, 50, 55].map((v) => k1('important', v as never))).toEqual([1.05, 1.06, 1.07, 1.07, 1.08, 1.08]);
    expect(K1.general.every((x) => x === 1)).toBe(true);
    expect(k1('temporary', 55)).toBe(0.67);
  });

  it('Table 2: k2 constant up to 10 m and linear between its rows', () => {
    expect(k2(2, 3)).toBe(1);
    expect(k2(3, 10)).toBe(0.91);
    expect(k2(1, 25)).toBeCloseTo((1.12 + 1.15) / 2, 12);
    expect(k2(4, 20)).toBe(0.8);
    expect(k2(4, 40)).toBeCloseTo((0.97 + 1.1) / 2, 12);
    expect(k2(2, 600)).toBe(1.35);
  });

  it('7.2: Kd 0.90 for buildings, 1.0 on the cyclonic coast; Ka of Table 4; pd not below 0.70 pz', () => {
    expect([kd('none'), kd('other'), kd('postCyclone')]).toEqual([0.9, 1, 1]);
    expect([5, 10, 25, 100, 400].map(ka)).toEqual([1, 1, 0.9, 0.8, 0.8]);
    expect(ka(62.5)).toBeCloseTo(0.85, 12);
    const f = { vb: 50, k1: 1, terrain: 2 as const, k3: 1, k4: 1, kd: 0.9, ka: 0.75, kc: 0.9 };
    expect(pz(f, 9)).toBeCloseTo(1.5, 12);
    expect(pd(f, 9)).toBeCloseTo(0.7 * 1.5, 12);
  });

  it('Table 5: windward and leeward Cpe by h/w and l/w, nothing at l/w 4 or h/w 6', () => {
    expect(cpe(0.4, 1, 'long')).toEqual({ windward: 0.7, leeward: -0.2 });
    expect(cpe(0.4, 2, 'short')).toEqual({ windward: 0.7, leeward: -0.1 });
    expect(cpe(1, 1.5, 'long')).toEqual({ windward: 0.7, leeward: -0.25 });
    expect(cpe(1, 2, 'long')).toEqual({ windward: 0.7, leeward: -0.3 });
    expect(cpe(3, 1.2, 'short')).toEqual({ windward: 0.8, leeward: -0.25 });
    expect(cpe(3, 3, 'long')).toEqual({ windward: 0.7, leeward: -0.4 });
    expect(cpe(3, 3, 'short')).toEqual({ windward: 0.8, leeward: -0.1 });
    expect(cpe(1, 4, 'long')).toBeNull();
    expect(cpe(6, 1, 'long')).toBeNull();
  });
});

describe('IS 1893 (Part 1), the coefficient', () => {
  it('Annex E: 107 towns with their zone, Thiruvannamalai spelt as Amendment No. 1 has it', () => {
    expect(TOWNS).toHaveLength(107);
    expect([townZone('Delhi'), townZone('Bhuj'), townZone('Chennai'), townZone('Bangalore (Bengaluru)'), townZone('Guwahati')]).toEqual(['IV', 'V', 'III', 'II', 'V']);
    expect(townZone('Thiruvannamalai')).toBe('III');
    expect(townZone('Tiruvannamalai')).toBeUndefined();
  });

  it('Table 3, Table 7 and Table 8', () => {
    expect(ZONE_FACTOR).toEqual({ II: 0.1, III: 0.16, IV: 0.24, V: 0.36 });
    expect(MIN_SHARE).toEqual({ II: 0.007, III: 0.011, IV: 0.016, V: 0.024 });
    expect(IMPORTANCE).toEqual({ critical: 1.5, crowded: 1.2, other: 1 });
  });

  it('6.4.2 (a): Sa/g of the equivalent static method for the three soil types', () => {
    expect([0.3, 0.5, 1, 4.5].map((t) => saOverG('I', t))).toEqual([2.5, 2, 1, 0.25]);
    expect(saOverG('II', 0.5)).toBe(2.5);
    expect(saOverG('II', 1)).toBeCloseTo(1.36, 12);
    expect(saOverG('II', 5)).toBe(0.34);
    expect(saOverG('III', 0.6)).toBe(2.5);
    expect(saOverG('III', 2)).toBeCloseTo(0.835, 12);
    expect(saOverG('III', 4.01)).toBe(0.42);
    expect(ah(0.36, 2.5, 5, 1.5)).toBeCloseTo(0.135, 12);
  });

  it('7.6.2: Ta = k h^0.75 for bare frames, 0.09 h/√d for the rest', () => {
    expect(approximatePeriod('rcMrf', 16, 20)).toBeCloseTo(0.075 * 8, 12);
    expect(approximatePeriod('steelMrf', 16, 20)).toBeCloseTo(0.085 * 8, 12);
    expect(approximatePeriod('other', 30, 25)).toBeCloseTo(0.54, 12);
  });

  it('Table 9 with note 1 as Amendment No. 2 widened it', () => {
    expect(SYSTEMS.map((s) => [s.key, s.r])).toContainEqual(['rcSmrf', 5]);
    expect(findSystem('obf')).toMatchObject({ r: 4, ductileOnly: true });
    expect(findSystem('urm')).toMatchObject({ r: 1.5, ductileOnly: true });
    expect(findSystem('flatSlabWall')).toMatchObject({ r: 3, ductileOnly: false });
    expect(SYSTEMS.filter((s) => s.ductileOnly).map((s) => s.key)).toEqual(['rcOmrf', 'steelOmrf', 'obf', 'urm', 'rcWallOrdinary', 'dualOrdinaryOmrf', 'dualOrdinarySmrf', 'dualDuctileOmrf']);
  });

  it('Table 10 and 7.6.3 (a)', () => {
    expect([2.5, 3, 3.5].map(imposedShare)).toEqual([0.25, 0.25, 0.5]);
    expect(isLiveInMass('is_offices')).toBe(0.25);
    expect(isLiveInMass('is_warehouse')).toBe(0.5);
    const q = storeyForces([{ h: 3, w: 100 }, { h: 6, w: 100 }], 50);
    expect(q[0]! + q[1]!).toBeCloseTo(50, 12);
    expect(q[1]! / q[0]!).toBeCloseTo(4, 12);
  });
});

describe('the IS family plans a frame', () => {
  const wind = (over: object = {}) => ({ 'is875-3-wind': { city: 'Delhi', directions: { x: true, y: false }, ...over } });
  it('wind in Delhi: (0.7 + 0.25) pd over the 6 × 9 m face, pd = 0.9 · 0.6 · 50²', () => {
    const p = buildLoadPlan(planInput('india', { wind: windOn, codeInputs: wind() }));
    expect(keys(p)).toEqual([]);
    expect(p.cases.filter((c) => c.type === 'W')).toHaveLength(2);
    expect(windTotal(p)).toBeCloseTo(0.95 * 1.35 * 6 * 9, 9);
    expect(p.combinations.every((c) => c.origin?.family === 'india')).toBe(true);
  });

  it('with no directions given, both axes and both senses, as the panel shows them, whatever the hidden generic settings say', () => {
    const p = buildLoadPlan(planInput('india', { wind: windOn, codeInputs: { 'is875-3-wind': { city: 'Delhi' } } }));
    expect(p.cases.filter((c) => c.type === 'W').map((c) => c.nameParams?.dir)).toEqual(['+X', '−X', '+Y', '−Y']);
  });

  it('k1, k4 and Ka scale the pressure, and the 0.70 pz floor holds', () => {
    const base = windTotal(buildLoadPlan(planInput('india', { wind: windOn, codeInputs: wind() })));
    expect(windTotal(buildLoadPlan(planInput('india', { wind: windOn, codeInputs: wind({ structureClass: 'important' }) })))).toBeCloseTo(base * 1.08 ** 2, 9);
    expect(windTotal(buildLoadPlan(planInput('india', { wind: windOn, codeInputs: wind({ cyclonic: 'postCyclone' }) })))).toBeCloseTo((base / 0.9) * 1.3 ** 2, 9);
    expect(windTotal(buildLoadPlan(planInput('india', { wind: windOn, codeInputs: wind({ tributaryAreaM2: 400 }) })))).toBeCloseTo((base / 0.9) * 0.72, 9);
  });

  it('asks for the site, refuses a slender building and one stiff enough only for 9.1', () => {
    expect(keys(buildLoadPlan(planInput('india', { wind: windOn, codeInputs: {} })))).toContain('loads.is.wind.blocked.speed');
    expect(keys(buildLoadPlan(planInput('india', { wind: windOn, codeInputs: wind({ k3: 1.5 }) })))).toContain('loads.is.wind.blocked.k3');
    expect(keys(buildLoadPlan(planInput('india', { wind: windOn, model: frame(10, 6, 3.5), codeInputs: wind() })))).toContain('loads.is.wind.blocked.slender');
    expect(keys(buildLoadPlan(planInput('india', { wind: windOn, model: frame(11, 8, 3), codeInputs: wind() })))).toContain('loads.is.wind.blocked.flexible');
    expect(keys(buildLoadPlan(planInput('india', { wind: windOn, model: frame(10, 8, 3), codeInputs: wind() })))).toEqual([]);
  });

  it('takes the tributary width on a planar frame', () => {
    const plane = planInput('india').model;
    for (const [id, n] of [...plane.nodes]) if (n.y !== 0) plane.nodes.delete(id);
    for (const [id, e] of [...plane.elements]) if (!plane.nodes.has(e.nodeI) || !plane.nodes.has(e.nodeJ)) plane.elements.delete(id);
    const total = (w: number) => windTotal(buildLoadPlan(planInput('india', { model: plane, tributaryWidth: w, wind: windOn, codeInputs: wind() })));
    expect(total(3)).toBeGreaterThan(0);
    expect(total(6)).toBeCloseTo(2 * total(3), 9);
  });

  const seismic = (over: object = {}) => ({ 'is1893-seismic': { town: 'Delhi', soil: 'II', system: 'rcSmrf', structure: 'rcMrf', ...over } });
  it('VB = Ah W in Delhi, Ah = (0.24/2) 2.5 / (5/1), two cases a direction, and the dynamic analysis named', () => {
    const p = buildLoadPlan(planInput('india', { seismic: SEISMIC_ON(false), codeInputs: seismic() }));
    expect(keys(p)).toEqual([]);
    expect(p.cases.filter((c) => c.type === 'E')).toHaveLength(4);
    const w = p.factors.seismicWeight!.value, vb = p.factors.baseShear!.value;
    expect(vb / w).toBeCloseTo(0.06, 12);
    const ex = p.nodal.filter((n) => n.caseType === 'E' && n.caseIndex === p.cases.findIndex((c) => c.type === 'E'));
    expect(ex.reduce((s, n) => s + n.fx, 0)).toBeCloseTo(vb, 6);
    expect(p.unsupportedKeys.map((m) => m.key)).toContain('loads.is.seismic.note.dynamicRequired');
    expect(p.refs.some((r) => String(r.regulation).startsWith('inpres') || String(r.regulation).startsWith('cirsoc'))).toBe(false);
  });

  it('a low building in zone II stands on the static method alone', () => {
    const p = buildLoadPlan(planInput('india', { seismic: SEISMIC_ON(false), codeInputs: seismic({ town: undefined, seismicZone: 'II', soil: 'I', structure: 'other' }) }));
    expect(keys(p)).toEqual([]);
    expect(p.factors.baseShear!.value / p.factors.seismicWeight!.value).toBeCloseTo((0.05 * 2.5) / 5, 12);
    expect(p.unsupportedKeys.map((m) => m.key)).not.toContain('loads.is.seismic.note.dynamicRequired');
  });

  it('importance and Table 7\'s minimum', () => {
    const crit = buildLoadPlan(planInput('india', { seismic: SEISMIC_ON(false), codeInputs: seismic({ importance: 'critical' }) }));
    expect(crit.factors.baseShear!.value / crit.factors.seismicWeight!.value).toBeCloseTo(0.09, 12);
    expect(keys(buildLoadPlan(planInput('india', { seismic: SEISMIC_ON(false), codeInputs: seismic({ iGiven: 1.1, importance: 'crowded' }) })))).toContain('loads.is.seismic.blocked.importance');
    const tall = buildLoadPlan(planInput('india', { model: frame(18, 8, 3.2), seismic: SEISMIC_ON(false), codeInputs: seismic({ town: 'Bhuj', soil: 'I' }) }));
    expect(0.18 * saOverG('I', 0.075 * 57.6 ** 0.75) / 5).toBeLessThan(MIN_SHARE.V);
    expect(tall.factors.baseShear!.value / tall.factors.seismicWeight!.value).toBeCloseTo(MIN_SHARE.V, 12);
    expect(tall.derivation.map((m) => m.key)).toContain('loads.is.seismic.derivation.minimum');
  });

  it('refuses the non-ductile systems outside zone II, and asks for the zone', () => {
    expect(keys(buildLoadPlan(planInput('india', { seismic: SEISMIC_ON(false), codeInputs: seismic({ system: 'rcOmrf' }) })))).toContain('loads.is.seismic.blocked.ductile');
    expect(keys(buildLoadPlan(planInput('india', { seismic: SEISMIC_ON(false), codeInputs: seismic({ town: undefined, seismicZone: 'II', system: 'rcOmrf' }) })))).toEqual([]);
    expect(keys(buildLoadPlan(planInput('india', { seismic: SEISMIC_ON(false), codeInputs: {} })))).toContain('loads.is.seismic.blocked.zone');
    expect(keys(buildLoadPlan(planInput('india', { seismic: SEISMIC_ON(false), codeInputs: seismic({ town: 'Atlantis' }) })))).toContain('loads.is.seismic.blocked.town');
  });
});
