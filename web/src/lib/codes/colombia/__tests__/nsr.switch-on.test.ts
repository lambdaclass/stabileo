import { describe, expect, it } from 'vitest';
import { buildLoadPlan } from '../../../engine/loads/load-plan';
import { planInput, SEISMIC_ON } from '../../__tests__/family-plan-helpers';
import type { CombinationInputs } from '../../cirsoc101/combinations';
import { EngineMessageError } from '../../message';
import { nsrService, nsrStrength } from '../nsr-combinations';
import { findNsrOccupancy, nsrOccupancies, nsrPartition, nsrRoofLive, reduceNsr } from '../nsr-loads';
import { kz, leewardCp, velocityPressure } from '../nsr-wind';
import { hailLoad } from '../nsr-hail';
import { FA, FV, cu, distributionK, findSystem, hazardZone, interpolate, nsrSpectrum, sa, storeyForces, systemRefusal } from '../nsr-spectrum';
import { DEPARTMENTS, municipality, municipalitiesOf, municipalityCount } from '../nsr-municipios';

const present = (...s: string[]) => Object.fromEntries(s.map((x) => [x, true])) as CombinationInputs['present'];
const labels = (ci: Partial<CombinationInputs>) => nsrStrength(ci as CombinationInputs).combinations.map((c) => c.label);

describe('NSR-10 Tablas B.4.2.1-1 and B.4.2.1-2', () => {
  it('the live loads of each use, as the tables print them', () => {
    expect(nsrOccupancies()).toHaveLength(35);
    const q = (key: string) => findNsrOccupancy(key)?.uniformKNm2;
    expect([q('nsr_residentialRooms'), q('nsr_residentialStairs'), q('nsr_offices'), q('nsr_officeCorridors'), q('nsr_classrooms'), q('nsr_stacks')]).toEqual([1.8, 3, 2, 3, 2, 7]);
    expect([q('nsr_stages'), q('nsr_storageHeavy'), q('nsr_industryHeavy'), q('nsr_garageCars'), q('nsr_garageTrucks'), q('nsr_surgery')]).toEqual([7.5, 12, 10, 2.5, 5, 4]);
    expect([q('nsr_roofGarden'), q('nsr_roofLightFlat'), q('nsr_roofLightSteep')]).toEqual([5, 0.5, 0.35]);
    expect(nsrOccupancies().every((o) => o.concentratedKN === null || o.concentratedKN === undefined)).toBe(true);
  });

  it('light metal or timber roofs: 0.50 kN/m² up to 15°, 0.35 kN/m² steeper', () => {
    const at = (deg: number) => nsrRoofLive({ weight: 'light', atM2: 30, slopePercent: Math.tan((deg * Math.PI) / 180) * 100 }).lr;
    expect([at(0), at(15), at(16), at(40)]).toEqual([0.5, 0.5, 0.35, 0.35]);
  });

  it('partitions are dead load: an allowance only where the project asks for one', () => {
    expect(nsrPartition(2, 0)).toMatchObject({ qKNm2: 0, message: { key: 'loads.nsr.partitionOff' } });
    expect(nsrPartition(2, 1.2)).toMatchObject({ qKNm2: 1.2, message: { key: 'loads.nsr.partitionApplied' } });
  });
});

describe('NSR-10 B.4.5.1, the reduction by influence area', () => {
  const r = (loKNm2: number, tributaryAreaM2: number, elementKind: Parameters<typeof reduceNsr>[0]['elementKind'], floorsSupported = 1, noReduction = false) =>
    reduceNsr({ loKNm2, tributaryAreaM2, elementKind, floorsSupported, noReduction });

  it('L = Lo (0.25 + 4.6/√Ai), Ai four panels about a column and two about a beam', () => {
    expect(r(2, 20, 'interiorColumn').lKNm2).toBeCloseTo(2 * (0.25 + 4.6 / Math.sqrt(80)), 12);
    expect(r(2, 20, 'interiorBeam').lKNm2).toBeCloseTo(2 * (0.25 + 4.6 / Math.sqrt(40)), 12);
    expect(r(2, 20, 'interiorColumn').reason.key).toBe('loads.nsr.reduction.applied');
  });

  it('only where Ai ≥ 35 m² and 1.80 < Lo < 3.00 kN/m²', () => {
    expect(r(2, 8, 'interiorColumn')).toMatchObject({ lKNm2: 2, reason: { key: 'loads.nsr.reduction.below' } });
    expect(r(1.8, 50, 'interiorColumn')).toMatchObject({ lKNm2: 1.8, reason: { key: 'loads.nsr.reduction.outOfRange' } });
    expect(r(3, 50, 'interiorColumn')).toMatchObject({ lKNm2: 3, reason: { key: 'loads.nsr.reduction.outOfRange' } });
    expect(r(5, 50, 'interiorColumn').lKNm2).toBe(5);
  });

  it('not below 0.5 Lo on one floor or 0.4 Lo on two or more; slabs are not reduced', () => {
    expect(r(2.5, 1000, 'interiorColumn', 1)).toMatchObject({ lKNm2: 1.25, reason: { key: 'loads.nsr.reduction.appliedFloor' } });
    expect(r(2.5, 200, 'interiorColumn', 3).lKNm2).toBeCloseTo(2.5 * (0.25 + 4.6 / Math.sqrt(800)), 12);
    expect(r(2.5, 5000, 'interiorColumn', 3).lKNm2).toBe(1);
    expect(r(2.5, 100, 'other').reason.key).toBe('loads.nsr.reduction.slab');
    expect(r(2.5, 100, 'interiorColumn', 1, true).reason.key).toBe('loads.nsr.reduction.notPermitted');
  });
});

describe('NSR-10 B.2.4 and B.2.3, the combinations', () => {
  it('prints B.2.4-1 to B.2.4-7 with L at 0.5 in 3, 4 and 5 where B.2.4.2.2 allows it', () => {
    expect(labels({ present: present('D', 'L', 'Lr', 'W', 'E'), maxLoKNm2: 2, hasGarageOrPublicAssembly: false, notActing: false })).toEqual([
      '1.4 D', '1.2 D + 1.6 L + 0.5 Lr', '1.2 D + 1.6 Lr + 0.5 L', '1.2 D + 1.6 Lr + 0.8 W', '1.2 D + 1.6 W + 0.5 L + 0.5 Lr', '0.9 D + 1.6 W',
      '1.2 D + 1.0 E + 0.5 L', '0.9 D + 1.0 E',
    ]);
  });

  it('L at 1.0 in parking, public assembly or above 4.8 kN/m², and hail G as a roof action', () => {
    expect(labels({ present: present('D', 'L', 'E'), maxLoKNm2: 2, hasGarageOrPublicAssembly: true, notActing: false })).toContain('1.2 D + 1.0 E + 1.0 L');
    expect(labels({ present: present('D', 'L', 'E'), maxLoKNm2: 5, hasGarageOrPublicAssembly: false, notActing: false })).toContain('1.2 D + 1.0 E + 1.0 L');
    expect(labels({ present: present('D', 'L', 'S'), maxLoKNm2: 2, hasGarageOrPublicAssembly: false, notActing: false })).toEqual(['1.4 D', '1.2 D + 1.6 L + 0.5 S', '1.2 D + 1.6 S + 0.5 L']);
  });

  it('refuses F, H and T, which it does not combine yet', () => {
    expect(() => nsrStrength({ present: present('D', 'H') } as CombinationInputs)).toThrow(EngineMessageError);
  });

  it('B.2.3 for service: gravity and wind, unfactored or at 0.75', () => {
    expect(nsrService({ present: present('D', 'L', 'Lr', 'W') }).map((c) => c.label)).toEqual([
      '1.0 D', '1.0 D + 1.0 L', '1.0 D + 1.0 Lr', '1.0 D + 0.75 L + 0.75 Lr', '1.0 D + 1.0 W', '1.0 D + 0.75 W + 0.75 L + 0.75 Lr',
    ]);
  });
});

describe('NSR-10 B.6.5, wind', () => {
  it('Kz of Tabla B.6.5-3, caso 2, from the formula with the table\'s 4.5 m floor', () => {
    const rows: Array<[Parameters<typeof kz>[0], number, number]> = [
      ['B', 3, 0.57], ['B', 4.5, 0.57], ['B', 6, 0.62], ['B', 9, 0.7], ['B', 12, 0.76], ['B', 18, 0.85], ['B', 30.5, 0.99], ['B', 60, 1.2], ['B', 122, 1.47], ['B', 152, 1.56],
      ['C', 4.5, 0.85], ['C', 9, 0.98], ['C', 18, 1.13], ['C', 30.5, 1.26], ['C', 152, 1.77],
      ['D', 4.5, 1.03], ['D', 9, 1.16], ['D', 15, 1.27], ['D', 30.5, 1.43], ['D', 152, 1.89],
    ];
    for (const [e, z, k] of rows) expect(Math.abs(kz(e, z) - k), `${e} ${z}`).toBeLessThanOrEqual(0.006);
  });

  it('qz = 0.613 Kz Kzt Kd V² I, and the leeward Cp of Figura B.6.5-3 by L/B', () => {
    expect(velocityPressure(28, 'B', 10, 1, 1)).toBeCloseTo((0.613 * kz('B', 10) * 0.85 * 28 * 28) / 1000, 12);
    [-0.5, -0.5, -0.3, -0.25, -0.2, -0.2].forEach((cp, i) => expect(leewardCp([0.5, 1, 2, 3, 4, 6][i]!)).toBeCloseTo(cp, 12));
  });
});

describe('NSR-10 B.4.8.3, hail', () => {
  it('1.0 kN/m², 0.5 kN/m² on roofs steeper than 15°', () => {
    expect([hailLoad(0), hailLoad(15), hailLoad(20)]).toEqual([1, 1, 0.5]);
  });
});

describe('NSR-10 A.2, the spectrum', () => {
  it('Fa and Fv of Tablas A.2.4-3 and A.2.4-4, linear between columns', () => {
    expect(interpolate(FA.D, 0.15)).toBeCloseTo(1.5, 12);
    expect(interpolate(FV.D, 0.2)).toBe(2);
    expect(interpolate(FA.E, 0.05)).toBe(2.5);
    expect(interpolate(FV.C, 0.45)).toBeCloseTo(1.35, 12);
    expect(interpolate(FV.E, 0.6)).toBe(2.4);
  });

  it('the zones of A.2.3', () => {
    expect([hazardZone(0.1, 0.1), hazardZone(0.15, 0.2), hazardZone(0.25, 0.2), hazardZone(0.1, 0.25)]).toEqual(['low', 'intermediate', 'high', 'high']);
  });

  it('Sa = 2.5 Aa Fa I up to TC, 1.2 Av Fv I/T up to TL = 2.4 Fv, 1.2 Av Fv TL I/T² beyond', () => {
    const s = nsrSpectrum(0.15, 0.2, 'D', 'I');
    expect(s.tc).toBeCloseTo((0.48 * 0.2 * 2) / (0.15 * 1.5), 12);
    expect(s.tl).toBeCloseTo(4.8, 12);
    expect(sa(s, 0.3)).toBeCloseTo(0.5625, 12);
    expect(sa(s, 1.5)).toBeCloseTo((1.2 * 0.2 * 2) / 1.5, 12);
    expect(sa(s, 6)).toBeCloseTo((1.2 * 0.2 * 2 * 4.8) / 36, 12);
    expect(nsrSpectrum(0.15, 0.2, 'D', 'IV').i).toBe(1.5);
    expect(cu(s)).toBe(1.27);
    expect(cu(nsrSpectrum(0.35, 0.3, 'D', 'I'))).toBe(1.2);
  });

  it('k of A.4.3.2 and Fx = Cvx Vs', () => {
    expect([distributionK(0.4), distributionK(1.5), distributionK(3)]).toEqual([1, 1.5, 2]);
    const f = storeyForces([{ h: 3, w: 100 }, { h: 6, w: 100 }], 90, 1);
    expect(f).toEqual([30, 60]);
  });

  it('Tablas A.3-1 to A.3-4: DMO is refused in the high zone, DMI outside the low one, confined masonry beyond group I', () => {
    expect(systemRefusal(findSystem('rcFrameDMO')!, 'high', 'I', 9, 3)).toBe('zone');
    expect(systemRefusal(findSystem('rcFrameDMI')!, 'intermediate', 'I', 9, 3)).toBe('zone');
    expect(systemRefusal(findSystem('rcWallDES')!, 'high', 'I', 60, 20)).toBe('height');
    expect(systemRefusal(findSystem('masonryConfined')!, 'low', 'II', 6, 2)).toBe('group');
    expect(systemRefusal(findSystem('masonryConfined')!, 'high', 'I', 9, 3)).toBe('storeys');
    expect(systemRefusal(findSystem('rcFrameDES')!, 'high', 'IV', 80, 25)).toBeNull();
  });
});

describe('NSR-10 Apéndice A-4', () => {
  /** Tabla A.2.3-2, the capitals: the appendix must give them the same Aa and Av. */
  const CAPITALS: Array<[string, number, number]> = [
    ['Arauca', 0.15, 0.15], ['Armenia', 0.25, 0.25], ['Barranquilla', 0.1, 0.1], ['Bogotá D. C.', 0.15, 0.2], ['Bucaramanga', 0.25, 0.25],
    ['Cali', 0.25, 0.25], ['Cartagena', 0.1, 0.1], ['Cúcuta', 0.35, 0.3], ['Florencia', 0.2, 0.15], ['Ibagué', 0.2, 0.2], ['Leticia', 0.05, 0.05],
    ['Manizales', 0.25, 0.25], ['Medellín', 0.15, 0.2], ['Mitú', 0.05, 0.05], ['Mocoa', 0.3, 0.25], ['Montería', 0.1, 0.15], ['Neiva', 0.25, 0.25],
    ['Pasto', 0.25, 0.25], ['Pereira', 0.25, 0.25], ['Popayán', 0.25, 0.2], ['Puerto Carreño', 0.05, 0.05], ['Puerto Inírida', 0.05, 0.05], ['Quibdó', 0.35, 0.35],
    ['Riohacha', 0.1, 0.15], ['San Andrés', 0.1, 0.1], ['Santa Marta', 0.15, 0.1], ['San José Del Guaviare', 0.05, 0.05], ['Sincelejo', 0.1, 0.15],
    ['Tunja', 0.2, 0.2], ['Valledupar', 0.1, 0.1], ['Villavicencio', 0.35, 0.3], ['Yopal', 0.3, 0.2],
  ];

  it('lists the 33 departments and districts and every municipality once', () => {
    expect(DEPARTMENTS).toHaveLength(33);
    expect(municipalityCount()).toBe(1117);
    expect(municipalitiesOf('Antioquia')).toHaveLength(125);
    expect(municipality('05001')).toMatchObject({ name: 'Medellín', department: 'Antioquia', aa: 0.15, av: 0.2 });
    expect(municipality('99999')).toBeUndefined();
    expect(municipality('54001')).toMatchObject({ name: 'Cúcuta', aa: 0.35, av: 0.3, appendix: { aa: 0.35, av: 0.25 } });
    expect(municipality('50001')).toMatchObject({ name: 'Villavicencio', aa: 0.35, av: 0.3, appendix: { aa: 0.25, av: 0.3 } });
    expect(municipality('23001')).toMatchObject({ name: 'Montería', aa: 0.1, av: 0.2, appendix: { aa: 0.1, av: 0.2 } });
    expect(municipality('11001')?.appendix).toBeUndefined();
  });

  it('gives each departmental capital the Aa and Av of Tabla A.2.3-2', () => {
    const all = DEPARTMENTS.flatMap((d) => municipalitiesOf(d));
    for (const [name, aa, av] of CAPITALS) {
      const found = all.filter((m) => m.name === name || m.name.startsWith(`${name} `));
      expect(found.length, name).toBeGreaterThan(0);
      expect(found.some((m) => (m.appendix ? m.aa >= aa && m.av >= av : m.aa === aa && m.av === av)), name).toBe(true);
    }
  });
});

describe('the NSR-10 family plans a frame', () => {
  const seismic = { 'nsr10-seismic': { municipality: '11001', soil: 'D', system: 'rcFrameDES', structure: 'rcFrame' } };
  it('E = Sa W / R with the municipality\'s Aa and Av, two cases a direction, combinations of its own', () => {
    const p = buildLoadPlan(planInput('colombia', { seismic: SEISMIC_ON(false), codeInputs: seismic }));
    expect(p.blockedKeys).toEqual([]);
    expect(p.cases.filter((c) => c.type === 'E')).toHaveLength(4);
    const w = p.factors.seismicWeight!.value, e = p.factors.baseShear!.value;
    expect(e / w).toBeCloseTo(0.5625 / 7, 9);
    const ex = p.nodal.filter((n) => n.caseType === 'E' && n.caseIndex === p.cases.findIndex((c) => c.type === 'E'));
    expect(ex.reduce((s, n) => s + n.fx, 0)).toBeCloseTo(e, 6);
    expect(p.refs.some((r) => String(r.regulation).startsWith('inpres') || String(r.regulation).startsWith('cirsoc'))).toBe(false);
    expect(p.combinations.every((c) => c.origin?.family === 'colombia')).toBe(true);
  });

  it('the use group raises I and asks for DES where the hazard is high', () => {
    const iv = buildLoadPlan(planInput('colombia', { seismic: SEISMIC_ON(false), codeInputs: { ...seismic, 'nsr10-basis': { group: 'IV' } } }));
    expect(iv.factors.baseShear!.value / iv.factors.seismicWeight!.value).toBeCloseTo((0.5625 * 1.5) / 7, 9);
    const cali = buildLoadPlan(planInput('colombia', { seismic: SEISMIC_ON(false), codeInputs: { 'nsr10-seismic': { municipality: '76001', system: 'rcFrameDMO' } } }));
    expect(cali.blockedKeys.map((m) => m.key)).toContain('loads.nsr.seismic.blocked.limited.zone');
  });

  it('asks for the site before it plans', () => {
    const p = buildLoadPlan(planInput('colombia', { seismic: SEISMIC_ON(false), codeInputs: {} }));
    expect(p.blockedKeys.map((m) => m.key)).toContain('loads.nsr.seismic.blocked.hazard');
  });

  it('wind by region, at least 0.40 kN/m² over the projected area', () => {
    const wind = { enabled: true, basicSpeed: 30, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: false }, bothSenses: false } as never;
    const p = buildLoadPlan(planInput('colombia', { wind, codeInputs: { 'nsr10-wind': { region: 1 } } }));
    expect(p.blockedKeys).toEqual([]);
    const loads = p.nodal.filter((n) => n.caseType === 'W');
    const total = loads.reduce((s, n) => s + n.fx, 0);
    expect(total).toBeGreaterThanOrEqual(0.4 * 6 * 9 - 1e-9);
    expect(p.derivation.some((m) => m.key === 'loads.nsr.wind.derivation.levelMin')).toBe(true);
    const strong = buildLoadPlan(planInput('colombia', { wind, codeInputs: { 'nsr10-wind': { region: 5, exposure: 'C' } } }));
    expect(strong.nodal.filter((n) => n.caseType === 'W').reduce((s, n) => s + n.fx, 0)).toBeGreaterThan(total);
  });

  const windOn = { enabled: true, basicSpeed: 30, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: false }, bothSenses: false } as never;
  const windTotal = (p: ReturnType<typeof buildLoadPlan>) => p.nodal.filter((n) => n.caseType === 'W' && n.caseIndex === p.cases.findIndex((c) => c.type === 'W')).reduce((s, n) => s + n.fx, 0);

  it('a wind region without its foot still loads the strip from the ground to the first half storey', () => {
    const all = buildLoadPlan(planInput('colombia', { wind: windOn, codeInputs: { 'nsr10-wind': { region: 1 } } }));
    const model = planInput('colombia').model;
    const upper = [...model.nodes.values()].filter((n) => (n.z ?? 0) > 0).map((n) => n.id);
    const above = buildLoadPlan(planInput('colombia', { wind: { ...(windOn as object), region: upper } as never, codeInputs: { 'nsr10-wind': { region: 1 } } }));
    expect(windTotal(above)).toBeCloseTo(windTotal(all), 9);
  });

  it('refuses wind with no direction, and says so on a model with no level above its base', () => {
    const none = buildLoadPlan(planInput('colombia', { wind: windOn, codeInputs: { 'nsr10-wind': { region: 1, directions: { x: false, y: false } } } }));
    expect(none.blockedKeys.map((m) => m.key)).toContain('loads.tr.noDirection');
    const flat = planInput('colombia').model;
    for (const [id, n] of [...flat.nodes]) if ((n.z ?? 0) > 0) flat.nodes.delete(id);
    for (const [id, e] of [...flat.elements]) if (!flat.nodes.has(e.nodeI) || !flat.nodes.has(e.nodeJ)) flat.elements.delete(id);
    const p = buildLoadPlan(planInput('colombia', { model: flat, wind: windOn, codeInputs: { 'nsr10-wind': { region: 1 } } }));
    expect(p.cases.some((c) => c.type === 'W')).toBe(false);
    expect(p.unsupportedKeys.map((m) => m.key)).toContain('loads.nsr.wind.note.noStorey');
  });

  it('takes the tributary width on a planar frame, and refuses Aa below the 0.05 its message names', () => {
    const plane = planInput('colombia').model;
    for (const [id, n] of [...plane.nodes]) if (n.y !== 0) plane.nodes.delete(id);
    for (const [id, e] of [...plane.elements]) if (!plane.nodes.has(e.nodeI) || !plane.nodes.has(e.nodeJ)) plane.elements.delete(id);
    const total = (w: number) => windTotal(buildLoadPlan(planInput('colombia', { model: plane, tributaryWidth: w, wind: windOn, codeInputs: { 'nsr10-wind': { region: 1 } } })));
    expect(total(3)).toBeGreaterThan(0);
    expect(total(6)).toBeCloseTo(2 * total(3), 9);
    const low = buildLoadPlan(planInput('colombia', { seismic: SEISMIC_ON(false), codeInputs: { 'nsr10-seismic': { ...seismic['nsr10-seismic'], aa: 0.01, av: 0.1 } } }));
    expect(low.blockedKeys.map((m) => m.key)).toContain('loads.nsr.seismic.blocked.hazardRange');
  });
});
