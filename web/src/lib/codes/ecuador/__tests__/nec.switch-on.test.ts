import { describe, expect, it } from 'vitest';
import { buildLoadPlan } from '../../../engine/loads/load-plan';
import { planInput, SEISMIC_ON } from '../../__tests__/family-plan-helpers';
import { necSpectrum, sa, PERIOD, distributionK, storeyForces, FA, FD, FS, findSystem, systemRefusal } from '../nec-spectrum';
import { reduceNec, necRoofLive, necOccupancies, findNecOccupancy } from '../nec-loads';
import { necStrength, necService } from '../nec-combinations';
import { hailLoad, hailMinimum } from '../nec-hail';
import { pressureKNm2, sigma } from '../nec-wind';
import type { CombinationInputs } from '../../cirsoc101/combinations';

const present = (...s: string[]) => Object.fromEntries(s.map((x) => [x, true])) as CombinationInputs['present'];
const labels = (ci: Partial<CombinationInputs>) => necStrength({ present: {}, ...ci } as CombinationInputs).combinations.map((c) => c.label);

describe('NEC-SE-DS §3.3.1, the design spectrum', () => {
  it('Quito, zone V on soil D in the Sierra: η Z Fa = 2.48 · 0.40 · 1.20 = 1.19 g, Tc = 0.55 Fs Fd / Fa', () => {
    const s = necSpectrum('V', 'sierra', 'D');
    expect([s.z, s.eta, s.fa, s.fd, s.fs, s.r]).toEqual([0.4, 2.48, 1.2, 1.19, 1.28, 1]);
    expect(sa(s, 0.3)).toBeCloseTo(1.1904, 6);
    expect(s.tc).toBeCloseTo((0.55 * 1.28 * 1.19) / 1.2, 9);
    expect(sa(s, 1)).toBeCloseTo(1.1904 * s.tc, 9);
  });

  it('soil E decays with r = 1.5, and TL of soils D and E stops at 4 s', () => {
    const e = necSpectrum('I', 'coast', 'E');
    expect([e.fa, e.fd, e.fs, e.r]).toEqual([1.8, 2.1, 1.5, 1.5]);
    expect(sa(e, 2 * e.tc)).toBeCloseTo(1.8 * 0.15 * 1.8 * 0.5 ** 1.5, 9);
    expect(e.tl).toBe(4);
    expect(necSpectrum('I', 'coast', 'C').tl).toBeCloseTo(2.4 * 1.36, 9);
  });

  it('zone VI is 0.50 unless the project states more', () => {
    expect(necSpectrum('VI', 'coast', 'B').z).toBe(0.5);
    expect(necSpectrum('VI', 'coast', 'B', 0.6).z).toBe(0.6);
    expect(necSpectrum('VI', 'coast', 'B', 0.4).z).toBe(0.5);
  });

  it('Tablas 3 to 5 have one value per zone for each soil A to E', () => {
    for (const t of [FA, FD, FS]) for (const row of Object.values(t)) expect(row).toHaveLength(6);
    expect(FA.C).toEqual([1.4, 1.3, 1.25, 1.23, 1.2, 1.18]);
    expect(FD.E).toEqual([2.1, 1.75, 1.7, 1.65, 1.6, 1.5]);
    expect(FS.D).toEqual([1.02, 1.06, 1.11, 1.19, 1.28, 1.4]);
  });
});

describe('NEC-SE-DS §6.3, the static method', () => {
  it('Ct hn^α by structure, and k = 1 up to 0.5 s, 0.75 + 0.5 T to 2.5 s, 2 beyond', () => {
    expect(PERIOD.rcFrame.ct * 12 ** PERIOD.rcFrame.alpha).toBeCloseTo(0.055 * 12 ** 0.9, 12);
    expect([distributionK(0.4), distributionK(1), distributionK(3)]).toEqual([1, 1.25, 2]);
  });

  it('Fx = wx hx^k / Σ wi hi^k · V adds up to V', () => {
    const f = storeyForces([{ h: 3, w: 100 }, { h: 6, w: 100 }, { h: 9, w: 80 }], 100, 1.2);
    expect(f.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 9);
    expect(f[2]! / f[0]!).toBeCloseTo((80 * 9 ** 1.2) / (100 * 3 ** 1.2), 9);
  });

  it('limited ductility is refused with I > 1 or above its storeys (§6.3.4 e, Tabla 16)', () => {
    expect(systemRefusal(findSystem('masonryConfined')!, 3, 1)).toBe('storeys');
    expect(systemRefusal(findSystem('masonryConfined')!, 2, 1.3)).toBe('importance');
    expect(systemRefusal(findSystem('rcSmfDropped')!, 30, 1.5)).toBeNull();
  });
});

describe('NEC-SE-CG §3.2.2, live load reduction', () => {
  const base = { slab: undefined, passengerGarage: false, publicAssembly: false, noReduction: false } as const;
  it('reduces from KLL·AT = 35 m², not below 0.5 Lo on one floor and 0.4 Lo on more', () => {
    const r = reduceNec({ ...base, loKNm2: 2.4, tributaryAreaM2: 10, elementKind: 'interiorColumn', floorsSupported: 1 });
    expect(r.lKNm2).toBeCloseTo(2.4 * (0.25 + 4.57 / Math.sqrt(40)), 9);
    expect(reduceNec({ ...base, loKNm2: 2.4, tributaryAreaM2: 8, elementKind: 'interiorColumn', floorsSupported: 1 }).lKNm2).toBe(2.4);
    expect(reduceNec({ ...base, loKNm2: 2.4, tributaryAreaM2: 400, elementKind: 'interiorColumn', floorsSupported: 3 }).lKNm2).toBeCloseTo(0.96, 9);
  });

  it('a load above 4.8 kN/m² is reduced by 20 % at most, and only on members carrying two floors', () => {
    expect(reduceNec({ ...base, loKNm2: 6, tributaryAreaM2: 100, elementKind: 'interiorColumn', floorsSupported: 1 }).lKNm2).toBe(6);
    expect(reduceNec({ ...base, loKNm2: 6, tributaryAreaM2: 100, elementKind: 'interiorColumn', floorsSupported: 2 }).lKNm2).toBeCloseTo(4.8, 9);
  });

  it('places of public assembly are not reduced', () => {
    expect(reduceNec({ ...base, publicAssembly: true, loKNm2: 4.8, tributaryAreaM2: 400, elementKind: 'interiorColumn', floorsSupported: 3 }).lKNm2).toBe(4.8);
  });
});

describe('NEC-SE-CG §3.2.3, the roof live load', () => {
  const at = (a: number, slope = 0, altitudeM?: number) => necRoofLive({ weight: 'heavy', atM2: a, slopePercent: slope },
    altitudeM === undefined ? { codeInputs: {} } : { codeInputs: { 'nec15-hail': { altitudeM } } }).lr;
  it('0.70 R1 R2, not below 0.60, below 1000 m', () => {
    expect(at(10, 0, 500)).toBe(0.7);
    expect(at(60, 0, 500)).toBe(0.6);
    expect(at(30, 0, 500)).toBeCloseTo(Math.max(0.6, 0.7 * (1.2 - 0.011 * 30)), 9);
  });
  it('not reduced from 1000 m, nor where the altitude is not stated', () => {
    expect(at(60, 0, 2800)).toBe(0.7);
    expect(at(60, 0)).toBe(0.7);
  });
});

describe('NEC-SE-CG §3.2.5, hail', () => {
  it('at least 1.0 kN/m² under 5 % slope, 0.50 under 15 %, none given above', () => {
    expect([hailMinimum(0), hailMinimum(10), hailMinimum(20)]).toEqual([1, 0.5, 0]);
    expect(hailLoad(20, 0.1)).toBeCloseTo(0.981, 9);
    expect(hailLoad(0, 0.05)).toBe(1);
  });
  it('below sea level is still below the hail altitude, and an altitude not given is asked for', () => {
    const snow = { enabled: true, pg: 0, source: 'site', terrain: 'C', exposure: 'partial', thermal: 'normal', category: 'II', roofKind: 'gable', slippery: false } as const;
    const keys = (altitudeM?: number) => buildLoadPlan(planInput('ecuador', { snow, codeInputs: { 'nec15-hail': altitudeM === undefined ? {} : { altitudeM } } })).blockedKeys.map((m) => m.key);
    expect(keys(-20)).not.toContain('loads.nec.hail.blocked.altitude');
    expect(keys()).toContain('loads.nec.hail.blocked.altitude');
  });
});

describe('NEC-SE-CG §3.2.4, wind', () => {
  it('σ of Tabla 5, linear between its heights', () => {
    expect([sigma('A', 10), sigma('B', 10), sigma('C', 10)]).toEqual([1, 0.9, 0.8]);
    expect(sigma('B', 15)).toBeCloseTo(0.935, 9);
    expect(sigma('B', 2)).toBe(0.86);
    expect(sigma('C', 300)).toBe(1.15);
  });
  it('P = ½ ρ (V σ)² ce, in kN/m²', () => {
    expect(pressureKNm2(21, 'B', 10, 1.25, 1)).toBeCloseTo((0.5 * 1.25 * (21 * 0.9) ** 2) / 1000, 12);
  });
});

describe('NEC-SE-CG §3.2.4, wind on a planar frame', () => {
  it('takes the tributary width across the wind when the model has none', () => {
    const plane = planInput('ecuador').model;
    for (const id of [...plane.nodes.keys()]) if (plane.nodes.get(id)!.y !== 0) plane.nodes.delete(id);
    for (const [id, e] of [...plane.elements]) if (!plane.nodes.has(e.nodeI) || !plane.nodes.has(e.nodeJ)) plane.elements.delete(id);
    const wind = { enabled: true, basicSpeed: 25, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: false } } as const;
    const total = (w: number) => {
      const p = buildLoadPlan(planInput('ecuador', { model: plane, tributaryWidth: w, wind, codeInputs: { 'nec15-wind': { speed: 25 } } }));
      const i = p.cases.findIndex((c) => c.type === 'W');
      return p.nodal.filter((n) => n.caseIndex === i).reduce((s, n) => s + n.fx, 0);
    };
    expect(total(3)).toBeGreaterThan(0);
    expect(total(6)).toBeCloseTo(2 * total(3), 9);
  });
});

describe('NEC-SE-CG §3.4.3, the combinations', () => {
  it('prints the seven combinations with L at 0.5 in 3, 4 and 5 where Lo ≤ 4.8 kN/m²', () => {
    const l = labels({ present: present('D', 'L', 'Lr', 'W', 'E', 'S'), maxLoKNm2: 2.4, hasGarageOrPublicAssembly: false, notActing: false });
    expect(l).toEqual([
      '1.4 D', '1.2 D + 1.6 L + 0.5 Lr', '1.2 D + 1.6 L + 0.5 S', '1.2 D + 1.6 Lr + 0.5 L', '1.2 D + 1.6 Lr + 0.5 W', '1.2 D + 1.6 S + 0.5 L',
      '1.2 D + 1.6 S + 0.5 W', '1.2 D + 1.0 W + 0.5 L + 0.5 Lr', '1.2 D + 1.0 W + 0.5 L + 0.5 S', '0.9 D + 1.0 W', '1.2 D + 1.0 E + 0.5 L + 0.2 S', '0.9 D + 1.0 E',
    ]);
  });
  it('L at 1.0 with a garage or public assembly', () => {
    const l = labels({ present: present('D', 'L', 'E'), maxLoKNm2: 2, hasGarageOrPublicAssembly: true, notActing: false });
    expect(l).toContain('1.2 D + 1.0 E + 1.0 L');
  });
  it('service checks take the actions unfactored, and say so', () => {
    const s = necService({ present: present('D', 'L', 'Lr') });
    expect(s.map((c) => c.label)).toEqual(['1.0 D', '1.0 D + 1.0 L', '1.0 D + 1.0 L + 1.0 Lr']);
    expect(s.every((c) => c.notes?.[0]?.key === 'loads.nec.service.criterion')).toBe(true);
  });
});

describe('Tabla 9', () => {
  it('lists its rows with the ASCE 7 row they are, and the NEC roof of 0.70 kN/m²', () => {
    expect(necOccupancies().length).toBe(56);
    expect(findNecOccupancy('nec_roofOrdinary')?.uniformKNm2).toBe(0.7);
    expect(findNecOccupancy('nec_offices')).toMatchObject({ uniformKNm2: 2.4, concentratedKN: 9, labelKey: 'loads.asce7.occ.offices' });
    expect(findNecOccupancy('nec_balconies')?.labelKey).toBe('loads.nec.occ.balconies');
  });
});

describe('the NEC-15 family plans a frame', () => {
  const seismic = { 'nec15-seismic': { zone: 'V', region: 'sierra', soil: 'D', system: 'rcSmfDropped', structure: 'rcFrame' } };
  it('base shear V = I Sa W / (R φP φE), two cases a direction, and combinations of its own', () => {
    const p = buildLoadPlan(planInput('ecuador', { seismic: SEISMIC_ON(false), codeInputs: seismic }));
    expect(p.blockedKeys).toEqual([]);
    expect(p.cases.filter((c) => c.type === 'E')).toHaveLength(4);
    const w = p.factors.seismicWeight!.value, v = p.factors.baseShear!.value;
    expect(v / w).toBeCloseTo(1.1904 / 8, 6);
    const ex = p.nodal.filter((n) => n.caseType === 'E' && n.caseIndex === p.cases.findIndex((c) => c.type === 'E'));
    expect(ex.reduce((s, n) => s + n.fx, 0)).toBeCloseTo(v, 6);
    expect(p.refs.some((r) => String(r.regulation).startsWith('inpres') || String(r.regulation).startsWith('cirsoc'))).toBe(false);
    expect(p.combinations.length).toBeGreaterThan(0);
    expect(p.combinations.every((c) => c.origin?.family === 'ecuador')).toBe(true);
  });

  it('asks for the zone and the region before it plans', () => {
    const p = buildLoadPlan(planInput('ecuador', { seismic: SEISMIC_ON(false), codeInputs: { 'nec15-seismic': { region: 'sierra' } } }));
    expect(p.blockedKeys.map((m) => m.key)).toContain('loads.nec.seismic.blocked.zone');
  });

  it('judges only the system of a direction it loads', () => {
    const codeInputs = { 'nec15-seismic': { ...seismic['nec15-seismic'], importance: 1.5, systemY: 'masonryConfined' } };
    const xOnly = buildLoadPlan(planInput('ecuador', { seismic: SEISMIC_ON(false), codeInputs: { 'nec15-seismic': { ...codeInputs['nec15-seismic'], directions: { x: true, y: false } } } }));
    expect(xOnly.blockedKeys).toEqual([]);
    expect(xOnly.cases.filter((c) => c.type === 'E')).toHaveLength(2);
    const both = buildLoadPlan(planInput('ecuador', { seismic: SEISMIC_ON(false), codeInputs }));
    expect(both.blockedKeys.map((m) => m.key)).toContain('loads.nec.seismic.blocked.limited.importance');
  });

  it('refuses limited ductility in an essential building', () => {
    const p = buildLoadPlan(planInput('ecuador', { seismic: SEISMIC_ON(false), codeInputs: { 'nec15-seismic': { ...seismic['nec15-seismic'], system: 'masonryConfined', importance: 1.5 } } }));
    expect(p.blockedKeys.map((m) => m.key)).toContain('loads.nec.seismic.blocked.limited.importance');
  });
});
