import { describe, expect, it } from 'vitest';
import { buildLoadPlan } from '../../../engine/loads/load-plan';
import { frame, planInput, SEISMIC_ON } from '../../__tests__/family-plan-helpers';
import type { CombinationInputs } from '../../cirsoc101/combinations';
import { EngineMessageError } from '../../message';
import { LBF_KN, MPH, PSF } from '../../asce7/refs';
import { findPkOccupancy, pkOccupancies, pkPartition, pkRoofLive, pkStorage, reducePk } from '../bcp-loads';
import { basicSpeed, designPressure, kz, velocityPressure, wallCp, windInputRefusal } from '../bcp-wind';
import { pkLowRise } from '../low-rise';
import { pkSpectrum, siteFa, siteFv, siteSpecificException } from '../bcp-spectrum';
import { pkLiveInMass } from '../bcp-seismic';
import { pkService, pkStrength } from '../bcp-combinations';

const present = (...s: string[]) => Object.fromEntries(s.map((x) => [x, true])) as CombinationInputs['present'];
const labels = (ci: Partial<CombinationInputs>) => pkStrength(ci as CombinationInputs).combinations.map((c) => c.label);
const keys = (p: { blockedKeys: ReadonlyArray<{ key: string }> }) => p.blockedKeys.map((m) => m.key);
const windOn = { enabled: true, basicSpeed: 0, exposure: 'C', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: true } } as never;

describe('BCP 2021 Table 1607.1 and Section 1607', () => {
  it('the live loads of each use, as Table 1607.1 prints them in psf', () => {
    expect(pkOccupancies()).toHaveLength(63);
    expect(findPkOccupancy('pk_offices')!.uniformKNm2).toBeCloseTo(50 * PSF, 12);
    expect(findPkOccupancy('pk_offices')!.concentratedKN).toBeCloseTo(2000 * LBF_KN, 12);
    expect(findPkOccupancy('pk_residentialPrivate')!.uniformKNm2).toBeCloseTo(40 * PSF, 12);
    expect(findPkOccupancy('pk_iceRinks')!.uniformKNm2).toBeCloseTo(250 * PSF, 12);
    expect(findPkOccupancy('pk_followSpot')).toMatchObject({ labelKey: 'loads.pk.occ.followSpot' });
    expect(findPkOccupancy('pk_offices')).toMatchObject({ labelKey: 'loads.asce7.occ.offices' });
    expect(findPkOccupancy('pk_danceHalls')).toMatchObject({ noReduction: true, garageOrPublicAssembly: true });
    expect([...pkStorage()].sort()).toEqual(['pk_atticStorage', 'pk_libraryStacks', 'pk_storageAboveCeilings', 'pk_warehouseHeavy', 'pk_warehouseLight']);
  });

  it('Section 1607.12.1: Eq. 16-7 from 400 ft², heavy loads and passenger garages by 20 % over two floors, note a kept whole', () => {
    const at = (key: string, kind: Parameters<typeof reducePk>[0]['elementKind'], area: number, floors = 1) => {
      const o = findPkOccupancy(key)!;
      return reducePk({ loKNm2: o.uniformKNm2!, tributaryAreaM2: area, elementKind: kind, floorsSupported: floors, passengerGarage: o.assemblyKind === 'passengerGarage', publicAssembly: o.assemblyKind === 'publicAssembly', noReduction: o.noReduction === true });
    };
    expect(at('pk_offices', 'interiorColumn', 20, 2).lKNm2).toBeCloseTo(50 * PSF * (0.25 + 4.57 / Math.sqrt(80)), 12);
    expect(at('pk_offices', 'interiorBeam', 18)).toMatchObject({ reason: { key: 'loads.pk.reduction.below' } });
    expect(at('pk_warehouseHeavy', 'interiorBeam', 100)).toMatchObject({ reason: { key: 'loads.pk.reduction.heavy' } });
    expect(at('pk_warehouseHeavy', 'interiorColumn', 100, 3).lKNm2).toBeCloseTo(0.8 * 250 * PSF, 12);
    expect(at('pk_garagePassenger', 'interiorColumn', 100, 1)).toMatchObject({ reason: { key: 'loads.pk.reduction.garage' } });
    expect(at('pk_danceHalls', 'interiorColumn', 100, 3)).toMatchObject({ reason: { key: 'loads.pk.reduction.notPermitted' } });
  });

  it('Section 1607.14.2.1 for roofs, 12 to 20 psf; Section 1607.5 for partitions, at least 15 psf, none from 80 psf', () => {
    expect(pkRoofLive({ weight: 'heavy', atM2: 10, slopePercent: 0 }).lr).toBeCloseTo(20 * PSF, 12);
    expect(pkRoofLive({ weight: 'heavy', atM2: 100, slopePercent: 0 }).lr).toBeCloseTo(12 * PSF, 12);
    expect(pkRoofLive({ weight: 'heavy', atM2: 30, slopePercent: 0 }).lr).toBeCloseTo(20 * (1.2 - 0.011 * 30) * PSF, 12);
    expect(pkPartition(50 * PSF, 0.3)).toMatchObject({ message: { key: 'loads.pk.partition.belowMinimum' } });
    expect(pkPartition(50 * PSF, 0.3).qKNm2).toBeCloseTo(15 * PSF, 12);
    expect(pkPartition(100 * PSF, 1)).toMatchObject({ qKNm2: 0, exempt: true });
  });
});

describe('BCP 2021 Section 1609 with ASCE 7-16 Chapters 26 and 27', () => {
  it('ASCE 7-16 Table 26.10-1 is the formula of its note with the constants of Table 26.11-1', () => {
    const TABLE: ReadonlyArray<[number, number, number, number]> = [[15, 0.57, 0.85, 1.03], [30, 0.7, 0.98, 1.16], [60, 0.85, 1.13, 1.31], [100, 0.99, 1.26, 1.43], [200, 1.2, 1.46, 1.61], [500, 1.56, 1.77, 1.89]];
    for (const [ft, b, c, d] of TABLE) {
      expect(kz(ft * 0.3048, 'B')).toBeCloseTo(b, 1);
      expect(kz(ft * 0.3048, 'C')).toBeCloseTo(c, 1);
      expect(kz(ft * 0.3048, 'D')).toBeCloseTo(d, 1);
      for (const [e, v] of [['B', b], ['C', c], ['D', d]] as const) expect(Math.abs(kz(ft * 0.3048, e) - v)).toBeLessThan(0.008);
    }
  });
  it('Section 1609.3: 100 mph inland and 120 mph along the coast, a site value only where asked', () => {
    expect(basicSpeed({})).toEqual({ v: 100 * MPH, region: 'interior' });
    expect(basicSpeed({ speedRegion: 'coast' })!.v).toBeCloseTo(120 * MPH, 12);
    expect(basicSpeed({ speedRegion: 'site' })).toBeUndefined();
    expect(basicSpeed({ speedRegion: 'site', V: 60 })).toEqual({ v: 60, region: 'site' });
    expect(velocityPressure(10, { V: 44.704, exposure: 'C', kzt: 1, ke: 1 })).toBeCloseTo(0.613 * kz(10, 'C') * 0.85 * 44.704 ** 2, 9);
  });
});

describe('BCP 2021 Section 1613.2, the site coefficients', () => {
  it('Tables 1613.2.3(1) and (2), linear between columns', () => {
    expect(siteFa('D', 0.6)).toBeCloseTo(1.4 + (1.2 - 1.4) * (0.1 / 0.25), 12);
    expect(siteFv('D', 0.25)).toBeCloseTo(2.1, 12);
    expect([siteFa('A', 2), siteFa('C', 0.1), siteFv('E', 0.05), siteFv('C', 0.8)]).toEqual([0.8, 1.3, 4.2, 1.4]);
    expect(siteFa('E', 1.1)).toBeNull();
  });
  it('Eqs. 16-20 to 16-23; Site Class D by default keeps Fa ≥ 1.2; E above SS 1.0 takes C\'s Fa; F needs the site response', () => {
    expect(pkSpectrum('D', 1.5, 0.6, false)).toMatchObject({ fa: 1, fv: 1.7, sms: 1.5 });
    const d = pkSpectrum('D', 1.5, 0.6, false);
    if (typeof d === 'object') { expect(d.sds).toBeCloseTo(1, 12); expect(d.sd1).toBeCloseTo(0.68, 12); }
    expect(pkSpectrum('D', 1.5, 0.6, true)).toMatchObject({ fa: 1.2 });
    expect(pkSpectrum('E', 1.2, 0.3, false)).toMatchObject({ fa: 1.2, fv: 2.8, faFromC: true });
    expect(pkSpectrum('F', 0.5, 0.2, false)).toBe('siteResponse');
    expect([siteSpecificException('D', 0.3), siteSpecificException('E', 0.2), siteSpecificException('C', 0.6), siteSpecificException('D', 0.1)]).toEqual(['dRule', 'eRule', null, null]);
  });
  it('ASCE 7-16 Section 12.7.2: 25 % of the live load in storage areas', () => {
    expect([pkLiveInMass('pk_warehouseLight'), pkLiveInMass('pk_offices')]).toEqual([0.25, 0]);
  });
});

describe('BCP 2021 Section 1605.1, the ASCE 7-16 combinations', () => {
  it('Section 2.3.1 and 2.3.6 with exception 1, S at 0.2 with the earthquake', () => {
    expect(labels({ present: present('D', 'L', 'Lr', 'W', 'E'), maxLoKNm2: 2.4, hasGarageOrPublicAssembly: false, notActing: false })).toEqual([
      '1.4 D', '1.2 D + 1.6 L + 0.5 Lr', '1.2 D + 1.6 Lr + 0.5 L', '1.2 D + 1.6 Lr + 0.5 W', '1.2 D + 1.0 W + 0.5 L + 0.5 Lr', '0.9 D + 1.0 W',
      '1.2 D + 1.0 E + 0.5 L', '0.9 D + 1.0 E',
    ]);
    expect(labels({ present: present('D', 'L', 'S', 'E'), maxLoKNm2: 6, hasGarageOrPublicAssembly: false, notActing: false })).toContain('1.2 D + 1.0 E + 1.0 L + 0.2 S');
    expect(() => pkStrength({ present: present('D', 'T') } as CombinationInputs)).toThrow(EngineMessageError);
    expect(pkService({ present: present('D', 'L') }).map((c) => c.label)).toEqual(['1.0 D', '1.0 D + 1.0 L', '1.0 D + 0.5 L']);
  });
});

describe('the BCP family plans a frame', () => {
  const seismic = (over: object = {}) => ({ 'bcp2021-seismic': { ss: 1.5, s1: 0.6, siteClass: 'C', systemKey: 'concreteSMF', periodKey: 'concreteMRF', ...over } });
  it('Quetta-like SS 1.5, S1 0.6 on C: SDS 1.2, D category, Cs = SDS/R, ρ = 1.3 on the storey forces, Ev = 0.2 SDS', () => {
    const p = buildLoadPlan(planInput('pakistan', { seismic: SEISMIC_ON(true), codeInputs: seismic() }));
    expect(keys(p)).toEqual([]);
    expect(p.cases.filter((c) => c.type === 'E')).toHaveLength(4);
    const W = p.factors.seismicWeight!.value, V = p.factors.baseShear!.value;
    expect(V / W).toBeCloseTo(1.2 / 8, 12);
    const ex = p.nodal.filter((n) => n.caseType === 'E' && n.caseIndex === p.cases.findIndex((c) => c.type === 'E'));
    expect(ex.reduce((s, n) => s + n.fx, 0)).toBeCloseTo(1.3 * V, 6);
    const l = p.combinations.map((c) => c.label);
    expect(l).toContain('1.44 D + 1.0 E');
    expect(l).toContain('0.66 D + 1.0 E');
    expect(p.combinations.every((c) => c.origin?.family === 'pakistan')).toBe(true);
    expect(p.refs.some((r) => /^(inpres|cirsoc)/.test(String(r.regulation)))).toBe(false);
  });
  it('Section 12.7.2: the storage share is of the floors; the live load of a roof under maintenance stays out of W', () => {
    const w = (occupancyKey: string, storeys: number) => buildLoadPlan(planInput('pakistan', { occupancyKey, model: frame(storeys, 3), roof: { use: 'maintenance', dead: 1, slopeDeg: 0 }, seismic: SEISMIC_ON(false), codeInputs: seismic() })).factors.seismicWeight!.value;
    expect(w('pk_warehouseLight', 1)).toBeCloseTo(w('pk_offices', 1), 9);
    expect(w('pk_warehouseLight', 2)).toBeGreaterThan(w('pk_offices', 2) + 1);
  });
  it('ASCE 7-16 Section 11.4.8: on D with S1 ≥ 0.2 a long period takes 1.5 times Eq. 12.8-3; on E beyond Ts it is refused', () => {
    const tall = (over: object) => buildLoadPlan(planInput('pakistan', { model: frame(20, 8, 3), seismic: SEISMIC_ON(false), codeInputs: seismic({ ss: 1.0, s1: 0.4, ...over }) }));
    const d = tall({ siteClass: 'D' });
    expect(keys(d)).toEqual([]);
    const sds = (2 / 3) * 1.1, sd1 = (2 / 3) * 1.9 * 0.4, t = 0.0466 * 60 ** 0.9;
    expect(t).toBeGreaterThan(1.5 * (sd1 / sds));
    expect(d.factors.baseShear!.value / d.factors.seismicWeight!.value).toBeCloseTo(Math.min(sds / 8, (1.5 * sd1) / (t * 8)), 12);
    expect(d.derivation.map((m) => m.key)).toContain('loads.pk.seismic.derivation.dRule');
    expect(keys(tall({ siteClass: 'E', ss: 0.75 }))).toContain('loads.pk.seismic.blocked.siteE');
  });
  it('asks for SS and S1, refuses F and a system not permitted in its category', () => {
    expect(keys(buildLoadPlan(planInput('pakistan', { seismic: SEISMIC_ON(false), codeInputs: {} })))).toContain('loads.pk.seismic.blocked.noSpectrum');
    expect(keys(buildLoadPlan(planInput('pakistan', { seismic: SEISMIC_ON(false), codeInputs: seismic({ siteClass: 'F' }) })))).toContain('loads.pk.seismic.blocked.siteResponse');
    expect(keys(buildLoadPlan(planInput('pakistan', { seismic: SEISMIC_ON(false), codeInputs: seismic({ systemKey: 'concreteOMF' }) })))).toContain('loads.pk.seismic.blocked.systemEligibility');
  });
  it('wind inland: qh by Eq. 26.10-1 and the windward + leeward pressure carried up the columns; the coast scales qh by (120/100)²', () => {
    const p = buildLoadPlan(planInput('pakistan', { wind: windOn, codeInputs: { 'bcp2021-wind': { exposure: 'C' } } }));
    expect(keys(p)).toEqual([]);
    const V = 100 * MPH;
    expect(p.factors.windQh!.value).toBeCloseTo(0.613 * kz(9, 'C') * 0.85 * V * V, 6);
    const first = p.cases.findIndex((c) => c.type === 'W' && c.nameKey.startsWith('autoLoad.windCase1'));
    const lateral = p.distributed.filter((d) => d.caseType === 'W' && d.caseIndex === first)
      .reduce((s, d) => s + ((d.qX ?? 0) + (d.qXJ ?? d.qX ?? 0)) / 2 * ((d.b ?? 0) - (d.a ?? 0)), 0);
    const qh = p.factors.windQh!.value, cp = wallCp(1);
    const net = (z: number) => (designPressure(velocityPressure(z, { V, exposure: 'C', kzt: 1, ke: 1 }), qh, cp.windward, 0) - designPressure(qh, qh, cp.leeward, 0)) / 1000;
    const n = 2000, dz = 9 / n;
    let integral = 0;
    for (let k = 0; k < n; k++) integral += net((k + 0.5) * dz) * dz;
    expect(Math.abs(lateral)).toBeCloseTo(integral * 6, 1);
    const coast = buildLoadPlan(planInput('pakistan', { wind: windOn, codeInputs: { 'bcp2021-wind': { exposure: 'C', speedRegion: 'coast' } } }));
    expect(coast.factors.windQh!.value / qh).toBeCloseTo(1.44, 9);
    expect(keys(buildLoadPlan(planInput('pakistan', { wind: windOn, codeInputs: { 'bcp2021-wind': { speedRegion: 'site' } } })))).toContain('loads.pk.wind.blocked.speed');
    expect(p.combinations.map((c) => c.label)).toContain('0.9 D + 1.0 W');
  });
});

describe('the BCP shed path and the planner refuse what they cannot read', () => {
  const shed = { wind: 'across', eaveM: 6, ridgeM: 8, meanRoofM: 7, alongM: 30, acrossM: 20, roof: 'duo', slopeDeg: 11, ontoHighWall: false, spanM: 20, enclosure: 'enclosed' } as const;
  const blocked = (wind: Record<string, unknown>) => { const r = pkLowRise(shed, { 'bcp2021-wind': wind }); return 'blocked' in r && r.blocked ? r.blocked.map((m) => m.key) : []; };
  it('a stale exposure or region and Kzt under 1 come back refused on the shed path, as the planner refuses them', () => {
    expect(blocked({ exposure: 'A' })).toEqual(['loadPlan.blocked.invalidCodeInput']);
    expect(blocked({ speedRegion: 'mountain' })).toEqual(['loadPlan.blocked.invalidCodeInput']);
    expect(blocked({ kzt: 0.9 })).toEqual(['loads.pk.wind.blocked.kzt']);
    expect(blocked({ groundElevationM: -5 })).toEqual(['loads.pk.wind.blocked.elevation']);
    expect(blocked({ groundElevationM: 16800 })).toEqual(['loads.pk.wind.blocked.elevation']);
    expect(blocked({ groundElevationM: 1680 })).toEqual([]);
    expect(blocked({})).toEqual([]);
    expect(windInputRefusal({ speedRegion: 'site' })?.key).toBe('loads.pk.wind.blocked.speed');
  });
  it('an unknown period key is refused, not read off the object prototype or swapped for another', () => {
    const plan = (periodKey: string) => buildLoadPlan(planInput('pakistan', {
      model: frame(4, 6, 3), seismic: SEISMIC_ON(false),
      codeInputs: { 'bcp2021-seismic': { ss: 1, s1: 0.4, periodKey } },
    }));
    for (const k of ['constructor', 'toString', 'nonsense']) expect(plan(k).blockedKeys.map((m) => m.key)).toEqual(['loadPlan.blocked.invalidCodeInput']);
    expect(plan('concreteMRF').blockedKeys).toEqual([]);
  });
});
