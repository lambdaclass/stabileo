import { describe, expect, it } from 'vitest';
import { buildLoadPlan } from '../../../engine/loads/load-plan';
import { frame, planInput, SEISMIC_ON } from '../../__tests__/family-plan-helpers';
import type { CombinationInputs } from '../../cirsoc101/combinations';
import { EngineMessageError } from '../../message';
import { bdOccupancies, bdPartition, bdRoofLive, findBdOccupancy, reduceBd, roofReduced, roofTableLoad } from '../bnbc-loads';
import { EXPOSURE, IMPORTANCE as WIND_IMPORTANCE, designPressure, kz, velocityPressure, wallCp, windInputRefusal } from '../bnbc-wind';
import { bdLowRise } from '../low-rise';
import {
  SITE, SYSTEMS, ZONE_Z, designAcceleration, distributionK, eta, findSystem, liveShare, normalizedSpectrum, period, seismicDesignCategory, staticAllowed,
  storeyForces, systemRefusal, verticalFactor, zoneOf,
} from '../bnbc-spectrum';
import { bdLiveInMass, seismicInputRefusal } from '../bnbc-seismic';
import { bdService, bdStrength } from '../bnbc-combinations';
import { PLACES, place, seismicPlaces, windPlaces } from '../places';
import type { BdExposure } from '../inputs';

const present = (...s: string[]) => Object.fromEntries(s.map((x) => [x, true])) as CombinationInputs['present'];
const labels = (ci: Partial<CombinationInputs>) => bdStrength(ci as CombinationInputs).combinations.map((c) => c.label);
const keys = (p: { blockedKeys: ReadonlyArray<{ key: string }> }) => p.blockedKeys.map((m) => m.key);
const windOn = { enabled: true, basicSpeed: 0, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: true } } as never;

describe('BNBC 2020 Table 6.2.3, Sec 2.3.6 and Sec 2.3.14', () => {
  it('the live loads of each use, as Table 6.2.3 prints them', () => {
    expect(bdOccupancies()).toHaveLength(64);
    expect(findBdOccupancy('bd_dwellings')).toMatchObject({ uniformKNm2: 2, concentratedKN: null });
    expect(findBdOccupancy('bd_offices')).toMatchObject({ uniformKNm2: 2.4, concentratedKN: 9 });
    expect(findBdOccupancy('bd_classrooms')).toMatchObject({ uniformKNm2: 2, concentratedKN: 4.5 });
    expect(findBdOccupancy('bd_stageFloors')).toMatchObject({ uniformKNm2: 7.2, garageOrPublicAssembly: true });
    expect(findBdOccupancy('bd_storageHeavy')).toMatchObject({ uniformKNm2: 12 });
    expect(findBdOccupancy('bd_garmentsStorage')).toMatchObject({ uniformKNm2: 6, concentratedKN: 10 });
    expect(findBdOccupancy('bd_garages')).toMatchObject({ uniformKNm2: 2, assemblyKind: 'passengerGarage' });
    expect(findBdOccupancy('bd_awningsFabric')).toMatchObject({ uniformKNm2: 0.24, noReduction: true });
    expect(bdOccupancies().every((o) => o.uniformKNm2 !== null && o.uniformKNm2 > 0)).toBe(true);
  });

  it('roofs: Table 6.2.4 by slope, lowered by Eq. 6.2.2 to no less than 0.60 kN/m²', () => {
    expect([0, 20, 33.3, 33.4, 99, 100, 150].map(roofTableLoad)).toEqual([1, 1, 1, 0.8, 0.8, 0.6, 0.6]);
    expect(roofReduced(10, 0)).toMatchObject({ lr: 1, r1: 1, r2: 1 });
    expect(roofReduced(30, 0).lr).toBeCloseTo(1.2 - 0.011 * 30, 12);
    expect(roofReduced(60, 0).lr).toBe(0.6);
    expect(roofReduced(10, 50).r2).toBeCloseTo(0.9, 12);
    expect(bdRoofLive({ weight: 'heavy', atM2: 10, slopePercent: 0 }).lr).toBe(1);
    expect(bdRoofLive({ weight: 'heavy', atM2: 10, slopePercent: 50 }).lr).toBe(0.8);
    expect(bdRoofLive({ weight: 'heavy', atM2: 40, slopePercent: 0 }).lr).toBeCloseTo(1.2 - 0.011 * 40, 12);
    expect(bdRoofLive({ weight: 'light', atM2: 100, slopePercent: 200 }).lr).toBe(0.6);
  });

  it('Sec 2.3.6: partitions at least 1.2 kN/m², none unless asked for', () => {
    expect(bdPartition(2, 0)).toMatchObject({ qKNm2: 0, message: { key: 'loads.bd.partition.off' } });
    expect(bdPartition(2, 0.5)).toMatchObject({ qKNm2: 1.2, message: { key: 'loads.bd.partition.belowMinimum' } });
    expect(bdPartition(2, 1.5)).toMatchObject({ qKNm2: 1.5, message: { key: 'loads.bd.partition.applied' } });
  });
});

describe('BNBC Sec 2.3.13, the reduction', () => {
  const at = (key: string, elementKind: Parameters<typeof reduceBd>[0]['elementKind'], tributaryAreaM2: number, floorsSupported = 1, slab?: Parameters<typeof reduceBd>[0]['slab']) => {
    const o = findBdOccupancy(key)!;
    return reduceBd({
      loKNm2: o.uniformKNm2!, tributaryAreaM2, elementKind, floorsSupported, slab,
      passengerGarage: o.assemblyKind === 'passengerGarage', publicAssembly: o.assemblyKind === 'publicAssembly', noReduction: o.noReduction === true,
    });
  };
  it('Eq. 6.2.1 where KLL AT reaches 37.16 m², not below 0.5 Lo for one floor and 0.4 Lo for more', () => {
    expect(at('bd_offices', 'interiorColumn', 20, 2).lKNm2).toBeCloseTo(2.4 * (0.25 + 4.57 / Math.sqrt(80)), 12);
    expect(at('bd_offices', 'interiorBeam', 18)).toMatchObject({ lKNm2: 2.4, reason: { key: 'loads.bd.reduction.below' } });
    expect(at('bd_offices', 'interiorBeam', 500)).toMatchObject({ lKNm2: 1.2, reason: { key: 'loads.bd.reduction.appliedFloor' } });
    expect(at('bd_offices', 'interiorColumn', 500, 3)).toMatchObject({ reason: { key: 'loads.bd.reduction.appliedFloor' } });
    expect(at('bd_offices', 'interiorColumn', 500, 3).lKNm2).toBeCloseTo(0.4 * 2.4, 12);
  });
  it('heavy loads and passenger garages only by 20 % over two floors; assembly up to 4.80 not at all', () => {
    expect(at('bd_storageHeavy', 'interiorBeam', 100)).toMatchObject({ lKNm2: 12, reason: { key: 'loads.bd.reduction.heavy' } });
    expect(at('bd_storageHeavy', 'interiorColumn', 100, 3).lKNm2).toBeCloseTo(0.8 * 12, 12);
    expect(at('bd_garages', 'interiorColumn', 100, 1)).toMatchObject({ lKNm2: 2, reason: { key: 'loads.bd.reduction.garage' } });
    expect(at('bd_garages', 'interiorColumn', 100, 2).lKNm2).toBeCloseTo(Math.max(1.6, 2 * (0.25 + 4.57 / 20)), 12);
    expect(at('bd_danceHalls', 'interiorColumn', 100, 3)).toMatchObject({ lKNm2: 4.8, reason: { key: 'loads.bd.reduction.assembly' } });
    expect(at('bd_stageFloors', 'interiorColumn', 100, 3).lKNm2).toBeCloseTo(0.8 * 7.2, 12);
    expect(at('bd_awningsFabric', 'interiorBeam', 200)).toMatchObject({ lKNm2: 0.24, reason: { key: 'loads.bd.reduction.notPermitted' } });
  });
  it('Sec 2.3.13.5: a one-way slab needs its span, and its AT is at most 1.5 span²', () => {
    expect(at('bd_offices', 'other', 100)).toMatchObject({ lKNm2: 2.4, reason: { key: 'loads.bd.reduction.slabSpan' } });
    expect(at('bd_offices', 'other', 100, 1, { kind: 'oneWay', spanM: 6 }).lKNm2).toBeCloseTo(2.4 * (0.25 + 4.57 / Math.sqrt(54)), 12);
  });
});

describe('BNBC Sec 2.4, wind', () => {
  const TABLE_6_2_11: ReadonlyArray<[number, number, number, number]> = [
    [4.6, 0.57, 0.85, 1.03], [6.1, 0.62, 0.9, 1.08], [7.6, 0.66, 0.94, 1.12], [9.1, 0.7, 0.98, 1.16], [12.2, 0.76, 1.04, 1.22], [15.2, 0.81, 1.09, 1.27],
    [18, 0.85, 1.13, 1.31], [21.3, 0.89, 1.17, 1.34], [24.4, 0.93, 1.21, 1.38], [27.41, 0.96, 1.24, 1.4], [30.5, 0.99, 1.26, 1.43], [36.6, 1.04, 1.31, 1.48],
    [42.7, 1.09, 1.36, 1.52], [48.8, 1.13, 1.39, 1.55], [54.9, 1.17, 1.43, 1.58], [61, 1.2, 1.46, 1.61], [76.2, 1.28, 1.53, 1.68], [91.4, 1.35, 1.59, 1.73],
    [106.7, 1.41, 1.64, 1.78], [121.9, 1.47, 1.69, 1.82], [137.2, 1.52, 1.73, 1.86], [152.4, 1.56, 1.77, 1.89],
  ];
  it('Table 6.2.11 (Case 2) is the formula of its note 2 with the constants of Table 6.2.10, row by row, to the table\'s mostly truncated second decimal', () => {
    for (const [z, a, b, c] of TABLE_6_2_11) {
      ([['A', a], ['B', b], ['C', c]] as Array<[BdExposure, number]>).forEach(([e, k]) => {
        expect(kz(z, e) - k).toBeGreaterThan(-0.003);
        expect(kz(z, e) - k).toBeLessThan(0.008);
      });
    }
    expect(kz(0, 'B')).toBe(kz(4.57, 'B'));
    expect(kz(400, 'C')).toBeCloseTo(2.01, 12);
    expect(EXPOSURE.B).toEqual({ alpha: 9.5, zg: 274.32 });
  });
  it('Eq. 6.2.17: qz = 0.000613 Kz Kzt Kd V² I, with I of Table 6.2.9', () => {
    expect(velocityPressure(10, { V: 65.7, exposure: 'B', kzt: 1, importance: 1 })).toBeCloseTo(0.613 * kz(10, 'B') * 0.85 * 65.7 ** 2, 9);
    expect(WIND_IMPORTANCE).toEqual({ I: 0.87, II: 1, III: 1.15, IV: 1.15 });
    expect(wallCp(1)).toEqual({ windward: 0.8, leeward: -0.5, side: -0.7 });
    expect(wallCp(4).leeward).toBe(-0.2);
  });
  it('Tables 6.2.8 and 6.2.15 by town: 74 wind locations and 66 seismic towns, joined under one spelling', () => {
    expect(windPlaces()).toHaveLength(74);
    expect(seismicPlaces()).toHaveLength(66);
    expect(new Set(PLACES.map((p) => p.name)).size).toBe(PLACES.length);
    expect(place('Dhaka')).toEqual({ name: 'Dhaka', v: 65.7, z: 0.2 });
    expect(place('Sylhet')).toMatchObject({ v: 61.1, z: 0.36 });
    expect(place('Chapai Nawabganj')).toMatchObject({ v: 41.4, z: 0.12, seismicName: 'Chapainababganj' });
    expect(place('Mongla')).toEqual({ name: 'Mongla', z: 0.12 });
    expect(PLACES.every((p) => (p.z === undefined || zoneOf(p.z) !== undefined) && (p.v === undefined || (p.v >= 41.4 && p.v <= 80)))).toBe(true);
  });
});

describe('BNBC Sec 2.5, the spectrum and the equivalent static analysis', () => {
  it('Eqs. 6.2.35 and 6.2.36: the four branches of Cs, η = 1 at 5 % and not below 0.55', () => {
    expect(normalizedSpectrum(0, 'SD')).toBeCloseTo(1.35, 12);
    expect(normalizedSpectrum(0.2, 'SD')).toBeCloseTo(2.5 * 1.35, 12);
    expect(normalizedSpectrum(0.5, 'SD')).toBeCloseTo(2.5 * 1.35, 12);
    expect(normalizedSpectrum(1.6, 'SD')).toBeCloseTo((2.5 * 1.35 * 0.8) / 1.6, 12);
    expect(normalizedSpectrum(3, 'SD')).toBeCloseTo((2.5 * 1.35 * 0.8 * 2) / 9, 12);
    expect(eta(5)).toBe(1);
    expect(eta(10)).toBeCloseTo(Math.sqrt(10 / 15), 12);
    expect(eta(40)).toBe(0.55);
    expect(SITE.SE).toEqual({ s: 1.4, tb: 0.15, tc: 0.5, td: 2 });
  });
  it('Eq. 6.2.34: Sa = (2/3)(Z I/R) Cs with I/R at most 1, not below 0.67 β Z I S', () => {
    expect(designAcceleration(0.2, 1, 8, 3.375, 1.35)).toEqual({ sa: (2 / 3) * 0.2 * (1 / 8) * 3.375, raised: false });
    expect(designAcceleration(0.36, 1.5, 1.5, 2.5, 1)).toEqual({ sa: (2 / 3) * 0.36 * 1 * 2.5, raised: false });
    const low = designAcceleration(0.2, 1, 8, 0.3, 1.35);
    expect(low.raised).toBe(true);
    expect(low.sa).toBeCloseTo(0.67 * 0.11 * 0.2 * 1.35, 12);
  });
  it('Tables 6.2.18 to 6.2.20, k of Sec 2.5.7.4 and Ev of Sec 2.5.13.2', () => {
    expect([seismicDesignCategory(1, 'SA', 'II'), seismicDesignCategory(2, 'SC', 'II'), seismicDesignCategory(1, 'SD', 'II'), seismicDesignCategory(1, 'SA', 'IV')]).toEqual(['B', 'C', 'C', 'C']);
    expect(seismicDesignCategory(2, 'SD', 'III')).toBe('D');
    expect(SYSTEMS).toHaveLength(28);
    expect(findSystem('C4')).toMatchObject({ r: 8, omega0: 3, cd: 5.5 });
    expect(findSystem('E2')).toMatchObject({ r: 6.5, omega0: 2.5, cd: 5 });
    expect(systemRefusal(findSystem('C6')!, 'C', 10)).toBe('notPermitted');
    expect(systemRefusal(findSystem('B4')!, 'D', 12)).toBe('height');
    expect(systemRefusal(findSystem('C4')!, 'D', 200)).toBeNull();
    expect(period(9, 'concreteFrames')).toBeCloseTo(0.0466 * 9 ** 0.9, 12);
    expect([0.3, 0.5, 1.5, 2.5, 4].map(distributionK)).toEqual([1, 1, 1.5, 2, 2]);
    const f = storeyForces([{ h: 3, w: 100 }, { h: 6, w: 100 }], 30, 1);
    expect(f[0]! + f[1]!).toBeCloseTo(30, 12);
    expect(verticalFactor(0.2, 1.35)).toBeCloseTo(0.09, 12);
    expect(staticAllowed(0.5, 'SA')).toBe(true);
    expect(staticAllowed(1.7, 'SA')).toBe(false);
    expect(staticAllowed(2.1, 'SD')).toBe(false);
  });
  it('Sec 2.5.7.3: 25 % of a live load up to 3 kN/m², 50 % above', () => {
    expect([liveShare(2), liveShare(3), liveShare(4.8)]).toEqual([0.25, 0.25, 0.5]);
    expect(bdLiveInMass('bd_offices')).toBe(0.25);
    expect(bdLiveInMass('bd_retailFirst')).toBe(0.5);
    expect(bdLiveInMass('cirsoc_unknown')).toBeUndefined();
    expect(ZONE_Z).toEqual({ 1: 0.12, 2: 0.2, 3: 0.28, 4: 0.36 });
  });
});

describe('BNBC Sec 2.7, the combinations', () => {
  it('Sec 2.7.3.1, with L at 0.5 in 3 to 5 for Lo up to 5.0 kN/m² outside garages and assembly', () => {
    expect(labels({ present: present('D', 'L', 'Lr', 'W', 'E'), maxLoKNm2: 2.4, hasGarageOrPublicAssembly: false, notActing: false })).toEqual([
      '1.4 D', '1.2 D + 1.6 L + 0.5 Lr', '1.2 D + 1.6 Lr + 0.5 L', '1.2 D + 1.6 Lr + 0.8 W', '1.2 D + 1.6 W + 0.5 L + 0.5 Lr', '0.9 D + 1.6 W',
      '1.2 D + 1.0 E + 0.5 L', '0.9 D + 1.0 E',
    ]);
    expect(labels({ present: present('D', 'L', 'E'), maxLoKNm2: 6, hasGarageOrPublicAssembly: false, notActing: false })).toContain('1.2 D + 1.0 E + 1.0 L');
    expect(labels({ present: present('D', 'L', 'E'), maxLoKNm2: 2, hasGarageOrPublicAssembly: true, notActing: false })).toContain('1.2 D + 1.0 E + 1.0 L');
    expect(labels({ present: present('D', 'L', 'W'), maxLoKNm2: 2 }).length).toBeGreaterThan(labels({ present: present('D', 'L', 'W'), maxLoKNm2: 2, notActing: false }).length);
  });
  it('refuses F, H, T and S; serviceability by Sec 2.7.5', () => {
    expect(() => bdStrength({ present: present('D', 'H') } as CombinationInputs)).toThrow(EngineMessageError);
    expect(() => bdStrength({ present: present('D', 'S') } as CombinationInputs)).toThrow(EngineMessageError);
    expect(bdService({ present: present('D', 'L', 'W') }).map((c) => c.label)).toEqual(['1.0 D', '1.0 D + 1.0 L', '1.0 D + 0.5 L', '1.0 D + 0.5 L + 0.7 W']);
  });
});

describe('the BNBC family plans a frame', () => {
  const seismic = (over: object = {}) => ({ 'bnbc2020-seismic': { location: 'Dhaka', site: 'SD', system: 'C4', structure: 'concreteFrames', ...over } });
  it('Dhaka on SD with special concrete frames: V = Sa W with Sa = (2/3)(Z I/R) Cs, two cases a direction, Ev on combinations 5 and 7', () => {
    const p = buildLoadPlan(planInput('bangladesh', { seismic: SEISMIC_ON(true), codeInputs: seismic() }));
    expect(keys(p)).toEqual([]);
    expect(p.cases.filter((c) => c.type === 'E')).toHaveLength(4);
    const t = 0.0466 * 9 ** 0.9;
    expect(t).toBeLessThan(0.8);
    expect(p.factors.baseShear!.value / p.factors.seismicWeight!.value).toBeCloseTo((2 / 3) * 0.2 * (1 / 8) * 2.5 * 1.35, 12);
    const ex = p.nodal.filter((n) => n.caseType === 'E' && n.caseIndex === p.cases.findIndex((c) => c.type === 'E'));
    expect(ex.reduce((s, n) => s + n.fx, 0)).toBeCloseTo(p.factors.baseShear!.value, 6);
    const labelsOf = p.combinations.map((c) => c.label);
    expect(labelsOf).toContain('1.29 D + 1.0 E + 0.5 L');
    expect(labelsOf).toContain('0.81 D + 1.0 E');
    expect(p.combinations.every((c) => c.origin?.family === 'bangladesh')).toBe(true);
    expect(p.refs.some((r) => /^(inpres|cirsoc)/.test(String(r.regulation)))).toBe(false);
  });
  it('the category raises I; Sylhet raises Z; the town fixes the zone over a typed one', () => {
    const base = buildLoadPlan(planInput('bangladesh', { seismic: SEISMIC_ON(false), codeInputs: seismic() }));
    const iv = buildLoadPlan(planInput('bangladesh', { seismic: SEISMIC_ON(false), codeInputs: { ...seismic(), 'bnbc2020-basis': { category: 'IV' } } }));
    const ratio = (p: typeof base) => p.factors.baseShear!.value / p.factors.seismicWeight!.value;
    expect(ratio(iv) / ratio(base)).toBeCloseTo(1.5, 12);
    expect(ratio(buildLoadPlan(planInput('bangladesh', { seismic: SEISMIC_ON(false), codeInputs: seismic({ location: 'Sylhet' }) }))) / ratio(base)).toBeCloseTo(1.8, 12);
    expect(ratio(buildLoadPlan(planInput('bangladesh', { seismic: SEISMIC_ON(false), codeInputs: seismic({ bnbcZone: 4 }) })))).toBeCloseTo(ratio(base), 12);
    expect(ratio(buildLoadPlan(planInput('bangladesh', { seismic: SEISMIC_ON(false), codeInputs: seismic({ location: undefined, bnbcZone: 4 }) }))) / ratio(base)).toBeCloseTo(1.8, 12);
  });
  it('asks for the zone, refuses S1 and S2, a system not permitted and a town outside Table 6.2.15', () => {
    expect(keys(buildLoadPlan(planInput('bangladesh', { seismic: SEISMIC_ON(false), codeInputs: {} })))).toContain('loads.bd.seismic.blocked.zone');
    expect(keys(buildLoadPlan(planInput('bangladesh', { seismic: SEISMIC_ON(false), codeInputs: seismic({ site: 'S1' }) })))).toContain('loads.bd.seismic.blocked.siteStudy');
    expect(keys(buildLoadPlan(planInput('bangladesh', { seismic: SEISMIC_ON(false), codeInputs: seismic({ system: 'C6' }) })))).toContain('loads.bd.seismic.blocked.notPermitted');
    expect(keys(buildLoadPlan(planInput('bangladesh', { seismic: SEISMIC_ON(false), codeInputs: seismic({ location: 'Teknaf' }) })))).toContain('loads.bd.seismic.blocked.location');
  });
  it('a tall frame leaves the static method of Sec 2.5.6 and meets the floor of Eq. 6.2.34', () => {
    const tall = buildLoadPlan(planInput('bangladesh', { model: frame(30, 8, 3), seismic: SEISMIC_ON(false), codeInputs: seismic({ location: 'Rajshahi', site: 'SA', system: 'C1', structure: 'steelFrames' }) }));
    expect(keys(tall)).toEqual([]);
    expect(tall.unsupportedKeys.map((m) => m.key)).toContain('loads.bd.seismic.note.dynamicRequired');
    const t = 0.0724 * 90 ** 0.8;
    const sa = Math.max((2 / 3) * 0.12 * (1 / 8) * ((2.5 * 0.4 * 2) / (t * t)), 0.67 * 0.11 * 0.12 * 1);
    expect(tall.factors.baseShear!.value / tall.factors.seismicWeight!.value).toBeCloseTo(sa, 12);
  });
  it('wind of Dhaka: qh by Eq. 6.2.17 and the windward + leeward pressure carried up the columns', () => {
    const p = buildLoadPlan(planInput('bangladesh', { wind: windOn, codeInputs: { 'bnbc2020-wind': { location: 'Dhaka', exposure: 'B' } } }));
    expect(keys(p)).toEqual([]);
    expect(p.factors.windQh!.value).toBeCloseTo(0.613 * kz(9, 'B') * 0.85 * 65.7 ** 2, 6);
    const first = p.cases.findIndex((c) => c.type === 'W' && c.nameKey.startsWith('autoLoad.windCase1'));
    const lateral = p.distributed.filter((d) => d.caseType === 'W' && d.caseIndex === first)
      .reduce((s, d) => s + ((d.qX ?? 0) + (d.qXJ ?? d.qX ?? 0)) / 2 * ((d.b ?? 0) - (d.a ?? 0)), 0);
    const qh = p.factors.windQh!.value, cp = wallCp(1);
    const net = (z: number) => (designPressure(velocityPressure(z, { V: 65.7, exposure: 'B', kzt: 1, importance: 1 }), qh, cp.windward, 0) - designPressure(qh, qh, cp.leeward, 0)) / 1000;
    const n = 2000, dz = 9 / n;
    let integral = 0;
    for (let k = 0; k < n; k++) integral += net((k + 0.5) * dz) * dz;
    expect(Math.abs(lateral)).toBeCloseTo(integral * 6, 1);
    expect(p.combinations.map((c) => c.label)).toContain('0.9 D + 1.6 W');
  });
  it('wind: the category scales qh by I; a typed V stands where no location is chosen; none of either blocks', () => {
    const qh = (over: object) => buildLoadPlan(planInput('bangladesh', { wind: windOn, codeInputs: { 'bnbc2020-wind': { exposure: 'B', ...over } } })).factors.windQh?.value;
    expect(qh({ V: 50 })! / qh({ V: 40 })!).toBeCloseTo(50 ** 2 / 40 ** 2, 9);
    const iii = buildLoadPlan(planInput('bangladesh', { wind: windOn, codeInputs: { 'bnbc2020-wind': { V: 50, exposure: 'B' }, 'bnbc2020-basis': { category: 'III' } } })).factors.windQh!.value;
    expect(iii / qh({ V: 50 })!).toBeCloseTo(1.15, 9);
    expect(keys(buildLoadPlan(planInput('bangladesh', { wind: windOn, codeInputs: {} })))).toContain('loads.bd.wind.blocked.speed');
    expect(keys(buildLoadPlan(planInput('bangladesh', { wind: windOn, codeInputs: { 'bnbc2020-wind': { location: 'Mongla' } } })))).toContain('loads.bd.wind.blocked.location');
  });
});

describe('the shed path and the panels refuse the wind and seismic inputs the planner refuses', () => {
  const shed = { wind: 'across', eaveM: 6, ridgeM: 8, meanRoofM: 7, alongM: 30, acrossM: 20, roof: 'duo', slopeDeg: 11, ontoHighWall: false, spanM: 20, enclosure: 'enclosed' } as const;
  const lowRise = (wind: Record<string, unknown>) => bdLowRise(shed, { 'bnbc2020-wind': wind });
  it('a stale exposure, a place Table 6.2.8 lacks and Kzt under 1 come back refused, not thrown or silently replaced', () => {
    const blocked = (r: ReturnType<typeof lowRise>) => ('blocked' in r && r.blocked ? r.blocked.map((m) => m.key) : []);
    expect(blocked(lowRise({ location: 'Dhaka', exposure: 'D' }))).toEqual(['loadPlan.blocked.invalidCodeInput']);
    expect(blocked(lowRise({ location: 'Mongla', V: 60 }))).toEqual(['loads.bd.wind.blocked.location']);
    expect(blocked(lowRise({ location: 'Dhaka', kzt: 0.9 }))).toEqual(['loads.bd.wind.blocked.kzt']);
    expect(blocked(lowRise({}))).toEqual(['loads.bd.wind.blocked.speed']);
    expect(blocked(lowRise({ location: 'Dhaka' }))).toEqual([]);
    expect(windInputRefusal({ location: 'Dhaka' }, {})).toBeUndefined();
  });
  it('the seismic refusal reads what the planner reads: an unknown zone, a town Table 6.2.15 lacks, a site that needs a study, damping not above 0', () => {
    expect(seismicInputRefusal({ bnbcZone: 5 as never }, {})?.key).toBe('loadPlan.blocked.invalidCodeInput');
    expect(seismicInputRefusal({ location: 'Atlantis' }, {})?.key).toBe('loads.bd.seismic.blocked.location');
    expect(seismicInputRefusal({}, {})?.key).toBe('loads.bd.seismic.blocked.zone');
    expect(seismicInputRefusal({ bnbcZone: 2, site: 'S1' }, {})?.key).toBe('loads.bd.seismic.blocked.siteStudy');
    expect(seismicInputRefusal({ bnbcZone: 2, damping: -6 }, {})?.key).toBe('loads.bd.seismic.blocked.damping');
    expect(seismicInputRefusal({ location: 'Sylhet' }, {})).toBeUndefined();
  });
  it('a system the code forbids in Y does not block a plan that asks only for X', () => {
    const at = (directions: { x: boolean; y: boolean }) => buildLoadPlan(planInput('bangladesh', {
      model: frame(5, 6, 3), seismic: SEISMIC_ON(false),
      codeInputs: { 'bnbc2020-seismic': { location: 'Sylhet', site: 'SD', system: 'C1', systemY: 'C6', directions } },
    }));
    expect(keys(at({ x: true, y: false }))).toEqual([]);
    expect(keys(at({ x: true, y: true })).some((k) => k.startsWith('loads.bd.seismic.blocked.'))).toBe(true);
  });
});
