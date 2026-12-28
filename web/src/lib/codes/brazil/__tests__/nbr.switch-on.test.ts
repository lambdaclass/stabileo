import { describe, expect, it } from 'vitest';
import { buildLoadPlan } from '../../../engine/loads/load-plan';
import { frame, planInput, SEISMIC_ON } from '../../__tests__/family-plan-helpers';
import type { CombinationInputs } from '../../cirsoc101/combinations';
import { EngineMessageError } from '../../message';
import { nbrService, nbrStrength } from '../nbr-combinations';
import { alphaN, findNbrOccupancy, nbrOccupancies, nbrPartition, nbrRoofLive, psiGroupOf, reduceNbr } from '../nbr-loads';
import { classOf, dynamicPressure, fundamentalPeriod, s2, wallCoefficients, S3 } from '../nbr-wind';
import { distributionK, nbrSpectrum, PERIOD, responseCoefficient, sa, storeyForces, SYSTEMS, zoneOf } from '../nbr-spectrum';
import type { LoadPlanInput } from '../../../engine/loads/load-plan';

const present = (...s: string[]) => Object.fromEntries(s.map((x) => [x, true])) as CombinationInputs['present'];
const plan = (table: string, occupancyKey = 'nbr_office') => ({ occupancyKey, codeInputs: { 'nbr8681-basis': { table } } }) as unknown as LoadPlanInput;
const labels = (ci: Partial<CombinationInputs>, input?: LoadPlanInput) => nbrStrength({ present: {}, ...ci } as CombinationInputs, input).combinations.map((c) => c.label);

describe('NBR 15421:2023, the design spectrum', () => {
  it('reproduces the 2025 UNILA example: ag = 0.05 g on class D gives ags0 = 0.08 g and ags1 = 0.75 · 2.4 · 0.05 = 0.09 g', () => {
    const s = nbrSpectrum(0.05, 'D');
    expect([s.ca, s.cv]).toEqual([1.6, 2.4]);
    expect(s.ags0 * 9.81).toBeCloseTo(0.7848, 4);
    expect(s.ags1 * 9.81).toBeCloseTo(0.8829, 4);
  });

  it('Ca and Cv at 0.15 g, and linear between 0.10 g and 0.15 g', () => {
    expect([nbrSpectrum(0.15, 'E').ca, nbrSpectrum(0.15, 'E').cv]).toEqual([2.1, 3.4]);
    const mid = nbrSpectrum(0.125, 'D');
    expect(mid.ca).toBeCloseTo(1.55, 9);
    expect(mid.cv).toBeCloseTo(2.3, 9);
    expect(nbrSpectrum(0.08, 'C').cv).toBe(1.7);
  });

  it('the four branches meet at 0.04, 0.3 and 2.0 times Cv/Ca', () => {
    const s = nbrSpectrum(0.05, 'D'), r = s.cv / s.ca;
    expect(sa(s, 0)).toBeCloseTo(s.ags0, 12);
    for (const t of [0.04 * r, 0.3 * r, 2 * r]) expect(sa(s, t - 1e-9)).toBeCloseTo(sa(s, t + 1e-9), 6);
    expect(sa(s, 0.3)).toBeCloseTo(2.5 * s.ags0, 12);
    expect(sa(s, 1)).toBeCloseTo(s.ags1, 12);
  });

  it('zones by ag, the two borders in zone 2', () => {
    expect([0.025, 0.04, 0.05, 0.1, 0.12, 0.15].map(zoneOf)).toEqual([0, 1, 2, 2, 3, 4]);
  });
});

describe('NBR 15421:2023, the equivalent lateral forces', () => {
  it('Cs = 2.5 ags0 / (R/I), at most ags1 / (T R/I), at least 0.01', () => {
    const s = nbrSpectrum(0.05, 'D');
    expect(responseCoefficient(s, 0.3, 3, 1)).toBeCloseTo(0.2 / 3, 12);
    expect(responseCoefficient(s, 2, 3, 1)).toBeCloseTo(0.09 / 6, 12);
    expect(responseCoefficient(nbrSpectrum(0.03, 'A'), 3, 4.5, 1)).toBe(0.01);
    expect(responseCoefficient(s, 0.3, 3, 1.5)).toBeCloseTo(0.2 / 2, 12);
  });

  it('CT hn^x by structure, k = 1 to 0.5 s, (T + 1.5)/2 to 2.5 s, 2 beyond, and forces that add up to H', () => {
    expect(PERIOD.concreteFrame).toEqual({ ct: 0.0466, x: 0.9 });
    expect(PERIOD.steelFrame).toEqual({ ct: 0.0724, x: 0.8 });
    expect([distributionK(0.4), distributionK(1.5), distributionK(3)]).toEqual([1, 1.5, 2]);
    const f = storeyForces([{ h: 3, w: 100 }, { h: 6, w: 100 }, { h: 9, w: 80 }], 50, 1.5);
    expect(f.reduce((a, b) => a + b, 0)).toBeCloseTo(50, 9);
  });

  it('the R, Ω0 and Cd of the usual systems', () => {
    expect(SYSTEMS.find((s) => s.key === 'rcFrame')).toMatchObject({ r: 3, omega0: 3, cd: 2.5 });
    expect(SYSTEMS.find((s) => s.key === 'dual')).toMatchObject({ r: 4.5, omega0: 2.5, cd: 4 });
    expect(SYSTEMS.find((s) => s.key === 'steelBraced')).toMatchObject({ r: 3.25, omega0: 2, cd: 3.25 });
  });
});

describe('NBR 6123:2023, wind', () => {
  it('S2 = bm Fr (z/10)^p: 1.10 in category I and 0.74 in category V at 10 m, class A', () => {
    expect(s2('I', 'A', 10)).toBeCloseTo(1.1, 12);
    expect(s2('V', 'A', 10)).toBeCloseTo(0.74, 12);
    expect(s2('V', 'A', 4)).toBeCloseTo(0.74, 12);
    expect(s2('II', 'C', 30)).toBeCloseTo(1.0 * 0.95 * 3 ** 0.1, 12);
    expect(s2('IV', 'B', 1000)).toBeCloseTo(0.85 * 0.98 * 42 ** 0.125, 12);
  });

  it('class by the largest dimension, S3 by group, q = 0.613 Vk²', () => {
    expect([classOf(20), classOf(35), classOf(60)]).toEqual(['A', 'B', 'C']);
    expect(S3).toEqual({ 1: 1.11, 2: 1.06, 3: 1, 4: 0.95, 5: 0.83 });
    expect(dynamicPressure(40)).toBeCloseTo(0.9808, 9);
  });

  it('the wall coefficients of Tabela 6: windward +0.7 or +0.8, leeward by h/b and a/b', () => {
    expect(wallCoefficients(10, 40, 20)).toEqual({ windward: 0.7, leeward: -0.5, outside: false });
    expect(wallCoefficients(10, 20, 40)).toEqual({ windward: 0.7, leeward: -0.3, outside: false });
    expect(wallCoefficients(60, 20, 20)).toMatchObject({ windward: 0.8, leeward: -0.6 });
    expect(wallCoefficients(20, 20, 35).leeward).toBeCloseTo(-0.4, 12);
    expect(wallCoefficients(200, 20, 20).outside).toBe(true);
  });
});

describe('NBR 6120:2019, live loads', () => {
  it('the rows a 2019 source reproduces', () => {
    expect(findNbrOccupancy('nbr_resRooms')?.uniformKNm2).toBe(1.5);
    expect(findNbrOccupancy('nbr_office')?.uniformKNm2).toBe(2.5);
    expect(findNbrOccupancy('nbr_classroom')?.uniformKNm2).toBe(3);
    expect(findNbrOccupancy('nbr_store')?.uniformKNm2).toBe(4);
    expect(findNbrOccupancy('nbr_balconyPublic')?.uniformKNm2).toBe(4);
    expect(findNbrOccupancy('nbr_garageI')).toMatchObject({ uniformKNm2: 3, concentratedKN: 12, noReduction: true });
    expect(nbrOccupancies().every((o) => o.labelKey.startsWith('loads.nbr.occ.'))).toBe(true);
  });

  it('each row says which ψ it takes', () => {
    expect([psiGroupOf('nbr_resRooms'), psiGroupOf('nbr_office'), psiGroupOf('nbr_storage')]).toEqual(['restricted', 'public', 'storage']);
    expect(nbrOccupancies().every((o) => psiGroupOf(o.key) !== undefined)).toBe(true);
  });

  it('Tabela 19: αn = 1.0 to three floors, 0.8, 0.6, then 0.4; only columns and footings, and not where §6.12 forbids it', () => {
    expect([3, 4, 5, 6, 12].map(alphaN)).toEqual([1, 0.8, 0.6, 0.4, 0.4]);
    expect(reduceNbr({ loKNm2: 2.5, elementKind: 'interiorColumn', floorsSupported: 5, noReduction: false }).lKNm2).toBeCloseTo(1.5, 12);
    expect(reduceNbr({ loKNm2: 2.5, elementKind: 'interiorBeam', floorsSupported: 5, noReduction: false }).lKNm2).toBe(2.5);
    expect(reduceNbr({ loKNm2: 3, elementKind: 'interiorColumn', floorsSupported: 8, noReduction: true }).lKNm2).toBe(3);
  });

  it('§6.4: the roof for maintenance, 0.50 kN/m² below 2 %, 0.25 kN/m² from 3 %', () => {
    const at = (slopePercent: number) => nbrRoofLive({ weight: 'light', atM2: 20, slopePercent }).lr;
    expect([at(1), at(2.5), at(3), at(10)]).toEqual([0.5, 0.375, 0.25, 0.25]);
  });

  it('§6.12 and footnote a of Tabela 10: schools, hospital operating rooms, hotel common areas, restaurants, shops and libraries are not reduced', () => {
    for (const key of ['nbr_attic', 'nbr_classroom', 'nbr_schoolCorridor', 'nbr_laboratory', 'nbr_hospitalOperating', 'nbr_hotelCommon', 'nbr_restaurant', 'nbr_store', 'nbr_supermarket', 'nbr_libraryReading', 'nbr_libraryShelves']) {
      expect(findNbrOccupancy(key)?.noReduction, key).toBe(true);
    }
    expect(findNbrOccupancy('nbr_office')?.noReduction ?? false).toBe(false);
  });

  it('Tabela 10 has no production areas: the industrial floor takes Tabela 17, 20 kN/m² and 15 kN', () => {
    expect(findNbrOccupancy('nbr_industryLight')).toBeUndefined();
    expect(findNbrOccupancy('nbr_industryMedium')).toBeUndefined();
    expect(findNbrOccupancy('nbr_industryHeavy')).toMatchObject({ uniformKNm2: 20, concentratedKN: 15, noReduction: true });
  });

  it('Tabela 11: partitions add 0.5, 0.75 or 1.0 kN/m², none where q ≥ 4 kN/m²', () => {
    expect(nbrPartition(2.5, 0.75).refs.map((r) => r.clause)).toEqual(['Tabela 11']);
    expect(nbrPartition(2.5, 0.75)).toMatchObject({ qKNm2: 0.75, exempt: false });
    expect(nbrPartition(4, 1)).toMatchObject({ qKNm2: 0, exempt: true });
  });
});

describe('NBR 8681, the combinations', () => {
  it('NBR 6118 Tabela 11.1: 1.4 everywhere, ψ0 by use, and D at 1.0 where wind leads', () => {
    expect(labels({ present: present('L', 'W') }, plan('nbr6118'))).toEqual([
      '1.4 D + 1.4 L + 0.84 W', '1.4 D + 1.4 W + 0.98 L', '1.0 D + 1.4 W + 0.98 L',
    ]);
    expect(labels({ present: present('L', 'W') }, plan('nbr6118', 'nbr_resRooms'))).toContain('1.4 D + 1.4 W + 0.7 L');
  });

  it('NBR 8800:2024 Tabela 1: permanent grouped at 1.35 whatever the live load, 1.15 with the earthquake, wind 1.4, the rest 1.5', () => {
    expect(labels({ present: present('L', 'W') }, plan('nbr8800'))).toEqual([
      '1.35 D + 1.5 L + 0.84 W', '1.35 D + 1.4 W + 1.05 L', '1.0 D + 1.4 W + 1.05 L',
    ]);
    expect(labels({ present: present('L', 'W'), maxLoKNm2: 7.5 }, plan('nbr8800'))[0]).toBe('1.35 D + 1.5 L + 0.84 W');
    expect(labels({ present: present('L', 'E') }, plan('nbr8800'))).toContain('1.15 D + 1.0 E + 0.7 L');
    expect(labels({ present: present('L', 'E'), maxLoKNm2: 7.5 }, plan('nbr8800'))).toContain('1.15 D + 1.0 E + 0.7 L');
  });

  it('NBR 6118 Tabela 11.1 takes temperature at γε = 0 with the earthquake; NBR 8681 keeps it at ψ0', () => {
    const with6118 = nbrStrength({ present: present('L', 'T', 'E') } as CombinationInputs, plan('nbr6118'));
    const exceptional = with6118.combinations.filter((c) => c.terms.some((t) => t.symbol === 'E'));
    expect(exceptional.length).toBeGreaterThan(0);
    expect(exceptional.some((c) => c.terms.some((t) => t.symbol === 'T'))).toBe(false);
    expect(with6118.notes.map((n) => n.key)).toContain('loads.nbr.combo.seismicNoTemperature');
    const with8681 = labels({ present: present('L', 'T', 'E') }, plan('nbr8681'));
    expect(with8681.filter((l) => l.includes('E')).some((l) => l.includes('T'))).toBe(true);
  });

  it('NBR 8681 grouped: type 2 up to 5 kN/m², type 1 above', () => {
    expect(labels({ present: present('L', 'W'), maxLoKNm2: 2.5 }, plan('nbr8681'))[0]).toBe('1.4 D + 1.4 L + 0.84 W');
    expect(labels({ present: present('L', 'W'), maxLoKNm2: 7.5 }, plan('nbr8681'))[0]).toBe('1.35 D + 1.5 L + 0.9 W');
  });

  it('the earthquake: exceptional, the variable actions at ψ0 as NBR 8681 writes it, never with wind', () => {
    const l = labels({ present: present('L', 'W', 'E') }, plan('nbr6118'));
    expect(l).toContain('1.2 D + 1.0 E + 0.7 L');
    expect(l).toContain('1.0 D + 1.0 E + 0.7 L');
    expect(l.filter((x) => x.includes('E')).some((x) => x.includes('W'))).toBe(false);
  });

  it('service: rare, frequent and quasi-permanent', () => {
    const l = nbrService({ present: present('L', 'W') } as CombinationInputs, plan('nbr6118')).map((c) => c.label);
    expect(l).toEqual(['1.0 D + 1.0 L + 0.3 W', '1.0 D + 0.6 L', '1.0 D + 1.0 W + 0.6 L', '1.0 D + 0.3 W + 0.4 L', '1.0 D + 0.4 L']);
  });

  it('refuses the actions Brazil does not combine', () => {
    expect(() => nbrStrength({ present: present('L', 'S') } as CombinationInputs)).toThrow(EngineMessageError);
  });
});

describe('the NBR family plans a frame', () => {
  const seismic = (inputs: Record<string, unknown>) => buildLoadPlan(planInput('brazil', { seismic: SEISMIC_ON(false), codeInputs: { 'nbr15421-seismic': inputs } }));

  it('zone 2 on class D: H = Cs W with Cs = 2.5 · 0.08 / 3, two cases a direction, and combinations of its own', () => {
    const p = seismic({ ag: 0.05, site: 'D' });
    expect(p.blockedKeys).toEqual([]);
    expect(p.cases.filter((c) => c.type === 'E')).toHaveLength(4);
    const w = p.factors.seismicWeight!.value, v = p.factors.baseShear!.value;
    expect(v / w).toBeCloseTo(0.2 / 3, 9);
    const ex = p.nodal.filter((n) => n.caseType === 'E' && n.caseIndex === p.cases.findIndex((c) => c.type === 'E'));
    expect(ex.reduce((s, n) => s + n.fx, 0)).toBeCloseTo(v, 6);
    expect(p.refs.some((r) => /^(inpres|cirsoc)/.test(String(r.regulation)))).toBe(false);
    expect(p.combinations.length).toBeGreaterThan(0);
    expect(p.combinations.every((c) => c.origin?.family === 'brazil')).toBe(true);
  });

  it('zone 1 takes 1 % of the weight, and zone 0 generates nothing', () => {
    const one = seismic({ ag: 0.04 });
    expect(one.factors.baseShear!.value / one.factors.seismicWeight!.value).toBeCloseTo(0.01, 12);
    const zero = seismic({ ag: 0.02 });
    expect(zero.cases.some((c) => c.type === 'E')).toBe(false);
    expect(zero.unsupportedKeys.map((m) => m.key)).toContain('loads.nbr.seismic.note.zoneZero');
  });

  it('asks for ag before it plans, and refuses class F', () => {
    expect(seismic({}).blockedKeys.map((m) => m.key)).toContain('loads.nbr.seismic.blocked.ag');
    expect(seismic({ ag: 0.1, site: 'F' }).blockedKeys.map((m) => m.key)).toContain('loads.nbr.seismic.blocked.siteF');
    const zero = seismic({ ag: 0.02, site: 'F' });
    expect(zero.blockedKeys).toEqual([]);
    expect(zero.unsupportedKeys.map((m) => m.key)).toContain('loads.nbr.seismic.note.zoneZero');
  });

  it('Tabela 31: T1 of a concrete frame 0.05 + 0.015 h, with walls 0.05 + 0.012 h, welded steel 0.29 √h − 0.4; above 1 s the plan asks for Section 9', () => {
    expect(fundamentalPeriod('concreteFrame', 40)).toBeCloseTo(0.65, 12);
    expect(fundamentalPeriod('concreteWalls', 40)).toBeCloseTo(0.53, 12);
    expect(fundamentalPeriod('steelWelded', 16)).toBeCloseTo(0.76, 12);
    const wind = { enabled: true, basicSpeed: 40, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: true } } as LoadPlanInput['wind'];
    const at = (structure: string, storeys: number) => buildLoadPlan(planInput('brazil', { model: frame(storeys, 6, 3), wind, codeInputs: { 'nbr6123-wind': { v0: 40, structure } } }));
    expect(at('steelWelded', 9).blockedKeys.map((m) => m.key)).toContain('loads.nbr.wind.blocked.dynamic');
    const low = at('concreteFrame', 6);
    expect(low.blockedKeys).toEqual([]);
    expect(low.derivation.map((m) => m.key)).toContain('loads.nbr.wind.derivation.period');
    expect(low.unsupportedKeys.map((m) => m.key)).toEqual(expect.arrayContaining(['loads.nbr.wind.note.eccentricity', 'loads.nbr.wind.note.drag']));
  });

  it('Tabela 31: the welded steel period never goes below zero, and a structure left unstated is an assumption', () => {
    expect(fundamentalPeriod('steelWelded', 1)).toBe(0);
    const wind = { enabled: true, basicSpeed: 40, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: true } } as LoadPlanInput['wind'];
    const plan = (nbr: Record<string, unknown>) => buildLoadPlan(planInput('brazil', { model: frame(3, 6, 3), wind, codeInputs: { 'nbr6123-wind': nbr } }));
    const keys = (nbr: Record<string, unknown>) => plan(nbr).assumptions.map((m) => m.key);
    expect(keys({ v0: 40 })).toContain('loads.nbr.wind.assumption.structure');
    expect(keys({ v0: 40, structure: 'concreteWalls' })).not.toContain('loads.nbr.wind.assumption.structure');
  });

  it('wind: one case a sense, and the force of each storey is (Ce windward − Ce leeward) q(z) b Δz', () => {
    const wind = { enabled: true, basicSpeed: 40, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: false } } as LoadPlanInput['wind'];
    const p = buildLoadPlan(planInput('brazil', { wind, codeInputs: { 'nbr6123-wind': { v0: 40, category: 'IV', directions: { x: true, y: false } } } }));
    expect(p.blockedKeys).toEqual([]);
    expect(p.cases.filter((c) => c.type === 'W')).toHaveLength(2);
    expect(p.derivation.some((m) => m.key === 'loads.nbr.wind.derivation.axis')).toBe(true);
    expect(p.factors.windQh?.value).toBeGreaterThan(0);
  });

  const windOn = { enabled: true, basicSpeed: 40, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: true } } as LoadPlanInput['wind'];
  it('wind with no direction ticked is refused, not planned empty', () => {
    const p = buildLoadPlan(planInput('brazil', { wind: windOn, codeInputs: { 'nbr6123-wind': { v0: 40, directions: { x: false, y: false } } } }));
    expect(p.blockedKeys.map((m) => m.key)).toContain('loads.tr.noDirection');
  });

  it('reports the larger q at the top of the two axes, and takes the tributary width on a planar frame', () => {
    const both = buildLoadPlan(planInput('brazil', { wind: windOn, codeInputs: { 'nbr6123-wind': { v0: 40, category: 'IV' } } }));
    const x = buildLoadPlan(planInput('brazil', { wind: windOn, codeInputs: { 'nbr6123-wind': { v0: 40, category: 'IV', directions: { x: true, y: false } } } }));
    const y = buildLoadPlan(planInput('brazil', { wind: windOn, codeInputs: { 'nbr6123-wind': { v0: 40, category: 'IV', directions: { x: false, y: true } } } }));
    expect(both.factors.windQh!.value).toBeCloseTo(Math.max(x.factors.windQh!.value, y.factors.windQh!.value), 9);
    const plane = planInput('brazil').model;
    for (const id of [...plane.nodes.keys()]) if (plane.nodes.get(id)!.y !== 0) plane.nodes.delete(id);
    for (const [id, e] of [...plane.elements]) if (!plane.nodes.has(e.nodeI) || !plane.nodes.has(e.nodeJ)) plane.elements.delete(id);
    const p = buildLoadPlan(planInput('brazil', { model: plane, wind: windOn, codeInputs: { 'nbr6123-wind': { v0: 40, directions: { x: true, y: false } } } }));
    const i = p.cases.findIndex((c) => c.type === 'W');
    expect(p.nodal.filter((n) => n.caseIndex === i).reduce((s, n) => s + n.fx, 0)).toBeGreaterThan(0);
  });
});
