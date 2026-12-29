import { describe, expect, it } from 'vitest';
import { buildLoadPlan } from '../../../engine/loads/load-plan';
import { frame, planInput, SEISMIC_ON } from '../../__tests__/family-plan-helpers';
import type { CombinationInputs } from '../../cirsoc101/combinations';
import { EngineMessageError } from '../../message';
import { LBF_KN, PSF } from '../../asce7/refs';
import { kz } from '../../asce7-16/wind';
import { findIdOccupancy, idOccupancies, idPartition, idRoofLive, idStorage, reduceId } from '../sni-loads';
import { idService, idStrength } from '../sni-combinations';
import { FA, FV, idSpectrum } from '../sni-spectrum';
import { heightLimitM, idLiveInMass } from '../sni-seismic';
import { idLowRise, windInputRefusal } from '../sni-wind';

const present = (...s: string[]) => Object.fromEntries(s.map((x) => [x, true])) as CombinationInputs['present'];
const labels = (ci: Partial<CombinationInputs>) => idStrength(ci as CombinationInputs).combinations.map((c) => c.label);
const keys = (p: { blockedKeys: ReadonlyArray<{ key: string }> }) => p.blockedKeys.map((m) => m.key);
const windOn = { enabled: true, basicSpeed: 0, exposure: 'C', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: true } } as never;

describe('SNI 1727:2020 Tabel 4.3-1', () => {
  it('the metric values the Indonesian theses print, rounded as they print them', () => {
    const PRINTED: ReadonlyArray<[string, number]> = [
      ['offices', 2.4], ['officeCorridors', 3.83], ['officeLobbies', 4.79], ['accessComputer', 4.79], ['roofOrdinary', 0.96], ['roofAssembly', 4.79], ['stairs', 4.79],
      ['hospitalOperating', 2.87], ['hospitalPatient', 1.92], ['hospitalCorridors', 3.83], ['garagePassenger', 1.92], ['libraryReading', 2.87], ['libraryStacks', 7.18],
      ['manufacturingLight', 6.0], ['warehouseLight', 6.0], ['schoolClassrooms', 1.92], ['schoolCorridorsUpper', 3.83], ['schoolCorridorsFirst', 4.79], ['residentialPrivate', 1.92], ['sidewalksTrucking', 11.97],
    ];
    for (const [key, q] of PRINTED) expect(Math.abs(findIdOccupancy(`id_${key}`)!.uniformKNm2! - q), key).toBeLessThan(0.015);
    expect(idOccupancies()).toHaveLength(52);
    expect(findIdOccupancy('id_offices')!.concentratedKN).toBeCloseTo(2000 * LBF_KN, 12);
    expect([...idStorage()].sort()).toEqual(['id_atticStorage', 'id_libraryStacks', 'id_storageAboveCeilings', 'id_warehouseHeavy', 'id_warehouseLight']);
  });
  it('Sections 4.7, 4.8.2 and 4.3.2', () => {
    const at = (key: string, area: number, floors = 1) => {
      const o = findIdOccupancy(key)!;
      return reduceId({ loKNm2: o.uniformKNm2!, tributaryAreaM2: area, elementKind: 'interiorColumn', floorsSupported: floors, passengerGarage: o.assemblyKind === 'passengerGarage', publicAssembly: o.assemblyKind === 'publicAssembly', noReduction: o.noReduction === true });
    };
    expect(at('id_offices', 20, 2).lKNm2).toBeCloseTo(50 * PSF * (0.25 + 4.57 / Math.sqrt(80)), 12);
    expect(at('id_warehouseHeavy', 100, 3).lKNm2).toBeCloseTo(0.8 * 250 * PSF, 12);
    expect(at('id_garagePassenger', 100).reason.key).toBe('loads.id.reduction.garage');
    expect(at('id_danceHalls', 100, 3).lKNm2).toBeCloseTo(100 * PSF, 12);
    expect(idRoofLive({ weight: 'heavy', atM2: 100, slopePercent: 0 }).lr).toBeCloseTo(12 * PSF, 12);
    expect(idPartition(50 * PSF, 0.3).qKNm2).toBeCloseTo(15 * PSF, 12);
  });
});

describe('SNI 1726:2019 Section 4.2.2', () => {
  it('has no snow, and keeps L whole at 100 psf, above the printed 4.78 kN/m²', () => {
    const ci = { present: present('D', 'L', 'Lr', 'W', 'E'), hasGarageOrPublicAssembly: false, notActing: false };
    expect(labels({ ...ci, maxLoKNm2: 2.4 })).toEqual([
      '1.4 D', '1.2 D + 1.6 L + 0.5 Lr', '1.2 D + 1.6 Lr + 0.5 L', '1.2 D + 1.6 Lr + 0.5 W', '1.2 D + 1.0 W + 0.5 L + 0.5 Lr', '0.9 D + 1.0 W',
      '1.2 D + 1.0 E + 0.5 L', '0.9 D + 1.0 E',
    ]);
    expect(labels({ ...ci, maxLoKNm2: 100 * PSF })).toContain('1.2 D + 1.0 E + 1.0 L');
    expect(() => idStrength({ present: present('D', 'S') } as CombinationInputs)).toThrow(EngineMessageError);
    expect(idService({ present: present('D', 'L') }).map((c) => c.label)).toEqual(['1.0 D', '1.0 D + 1.0 L', '1.0 D + 0.5 L']);
  });
});

describe('SNI 1726:2019 Section 6', () => {
  const s = (ss: number, s1: number, site: Parameters<typeof idSpectrum>[2]) => { const r = idSpectrum(ss, s1, site); if (r === 'siteResponse') throw new Error(r); return r; };
  it('Tabel 6 and 7, SE printed in every column, linear between columns', () => {
    expect(FA.E).toEqual([2.4, 1.7, 1.3, 1.1, 0.9, 0.8]);
    expect(FV.E).toEqual([4.2, 3.3, 2.8, 2.4, 2.2, 2.0]);
    expect(s(1.125, 0.55, { siteClass: 'E' }).fa).toBeCloseTo(1.0, 12);
    expect(s(1.125, 0.55, { siteClass: 'E' }).fv).toBeCloseTo(2.1, 12);
    const d = s(1.5, 0.6, { siteClass: 'D' });
    expect(d.sds).toBeCloseTo(1, 12);
    expect(d.sd1).toBeCloseTo(0.68, 12);
  });
  it('SE by default with Fa ≥ 1.2, SB at 1.0 until measured, SF by site response', () => {
    expect(s(1.5, 0.6, {})).toMatchObject({ fa: 1.2, fv: 2 });
    expect(s(0.5, 0.2, {})).toMatchObject({ fa: 1.7, fv: 3.3 });
    expect(s(1, 0.3, { siteClass: 'B' })).toMatchObject({ fa: 1, fv: 1 });
    expect(s(1, 0.3, { siteClass: 'B', rockMeasured: true })).toMatchObject({ fa: 0.9, fv: 0.8 });
    expect(idSpectrum(1, 0.3, { siteClass: 'F' })).toBe('siteResponse');
  });
  it('Tabel 12 prints 48, 30 and 10 m; Section 7.7.2 takes 25 % of storage', () => {
    expect([160, 100, 35].map(heightLimitM)).toEqual([48, 30, 10]);
    expect([idLiveInMass('id_warehouseLight'), idLiveInMass('id_offices')]).toEqual([0.25, 0]);
  });
});

describe('the SNI family plans a frame', () => {
  const seismic = (over: object = {}) => ({ 'sni1726-seismic': { ss: 1.5, s1: 0.6, siteClass: 'C', systemKey: 'concreteSMF', periodKey: 'concreteMRF', ...over } });
  const plan = (over: object, model = frame(2, 6)) => buildLoadPlan(planInput('indonesia', { model, seismic: SEISMIC_ON(false), codeInputs: seismic(over) }));
  it('SS 1.5, S1 0.6 on SC: Cs = SDS/R, ρ = 1.3 on the forces, Ev = 0.2 SDS', () => {
    const p = plan({});
    expect(keys(p)).toEqual([]);
    const W = p.factors.seismicWeight!.value, V = p.factors.baseShear!.value;
    expect(V / W).toBeCloseTo(1.2 / 8, 12);
    const first = p.cases.findIndex((c) => c.type === 'E');
    expect(p.nodal.filter((n) => n.caseType === 'E' && n.caseIndex === first).reduce((a, n) => a + n.fx, 0)).toBeCloseTo(1.3 * V, 6);
    expect(p.combinations.map((c) => c.label)).toEqual(expect.arrayContaining(['1.44 D + 1.0 E', '0.66 D + 1.0 E']));
    expect(p.refs.some((r) => /^(inpres|cirsoc|bcp|asce)/.test(String(r.regulation)))).toBe(false);
  });
  it('a long period on SD or SE keeps Eq. 7.8.1.1 without ASCE 7-16 11.4.8, which SNI does not print', () => {
    const p = plan({ siteClass: 'D', ss: 1, s1: 0.4 }, frame(20, 8, 3));
    const t = 0.0466 * 60 ** 0.9, sd1 = (2 / 3) * 1.9 * 0.4;
    expect(p.factors.baseShear!.value / p.factors.seismicWeight!.value).toBeCloseTo(sd1 / (t * 8), 12);
    expect(keys(plan({ siteClass: 'E', ss: 1, s1: 0.4 }, frame(20, 8, 3)))).toEqual([]);
  });
  it('Section 7.4.2.2: Ev is zero in category B, by category and not by SDS', () => {
    const p = plan({ siteClass: 'C', ss: 0.3, s1: 0.05 });
    expect(p.derivation.map((m) => m.key)).toContain('loads.id.seismic.derivation.evZero');
    expect(p.combinations.map((c) => c.label)).toContain('0.9 D + 1.0 E');
  });
  it('a braced frame past 48 m is refused in category D', () => {
    const tall = (storeys: number) => keys(plan({ systemKey: 'steelSCBF' }, frame(storeys, 6, 4)));
    expect(tall(12)).toEqual([]);
    expect(tall(13)).toEqual(['loads.id.seismic.blocked.systemEligibility']);
  });
  it('states the default soil and TL, and asks for what no table gives', () => {
    const p = buildLoadPlan(planInput('indonesia', { seismic: SEISMIC_ON(false), codeInputs: { 'sni1726-seismic': { ss: 1, s1: 0.4 } } }));
    expect(p.assumptions.map((m) => m.key)).toEqual(expect.arrayContaining(['loads.id.seismic.assumption.site', 'loads.id.seismic.assumption.tl', 'loads.id.seismic.assumption.system']));
    expect(keys(buildLoadPlan(planInput('indonesia', { seismic: SEISMIC_ON(false), codeInputs: {} })))).toEqual(['loads.id.seismic.blocked.noSpectrum']);
    expect(keys(buildLoadPlan(planInput('indonesia', { wind: windOn, codeInputs: {} })))).toEqual(['loads.id.wind.blocked.speed']);
  });
  it('wind: qh = 0.613 Kh Kd V² of the speed typed', () => {
    const p = buildLoadPlan(planInput('indonesia', { wind: windOn, codeInputs: { 'sni1727-wind': { V: 40, exposure: 'C' } } }));
    expect(keys(p)).toEqual([]);
    expect(p.factors.windQh!.value).toBeCloseTo(0.613 * kz(9, 'C') * 0.85 * 40 * 40, 6);
  });
  it('the shed path refuses what the planner refuses', () => {
    const shed = { wind: 'across', eaveM: 6, ridgeM: 8, meanRoofM: 7, alongM: 30, acrossM: 20, roof: 'duo', slopeDeg: 11, ontoHighWall: false, spanM: 20, enclosure: 'enclosed' } as const;
    const blocked = (wind: Record<string, unknown>) => { const r = idLowRise(shed, { 'sni1727-wind': wind }); return 'blocked' in r && r.blocked ? r.blocked.map((m) => m.key) : []; };
    expect(blocked({})).toEqual(['loads.id.wind.blocked.speed']);
    expect(blocked({ V: 40, kzt: 0.9 })).toEqual(['loads.id.wind.blocked.kzt']);
    expect(blocked({ V: 40 })).toEqual([]);
    expect(windInputRefusal({ V: 40, exposure: 'A' as never })?.key).toBe('loadPlan.blocked.invalidCodeInput');
  });
});
