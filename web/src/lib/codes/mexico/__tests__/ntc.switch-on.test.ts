import { describe, expect, it } from 'vitest';
import { buildLoadPlan, type LoadPlanInput } from '../../../engine/loads/load-plan';
import { frame, planInput, SEISMIC_ON } from '../../__tests__/family-plan-helpers';
import type { CombinationInputs } from '../../cirsoc101/combinations';
import { EngineMessageError } from '../../message';
import { ntcService, ntcStrength } from '../ntc-combinations';
import { findNtcOccupancy, ntcOccupancies, ntcRoofLive, ratiosOf, reduceNtc } from '../ntc-loads';
import { basePressure, frz } from '../ntc-wind';
import { ALCALDIAS, RETURN_PERIOD, coloniaSpeeds, coloniaVr, coloniasOf } from '../ntc-colonias';
import { hailLoad, slopeFactor } from '../ntc-hail';
import { accidentalShare, heightLimit, overstrength, qPrime, storeyForces } from '../ntc-seismic';

const present = (...s: string[]) => Object.fromEntries(s.map((x) => [x, true])) as CombinationInputs['present'];
const input = (group?: string, occupancyKey = 'ntc_office') => ({ occupancyKey, roof: { use: 'maintenance', dead: 0, slopeDeg: 0 }, codeInputs: group ? { 'ntc23-basis': { group } } : {} }) as unknown as LoadPlanInput;
const labels = (ci: Partial<CombinationInputs>, i: LoadPlanInput) => ntcStrength({ present: {}, ...ci } as CombinationInputs, i).combinations.map((c) => c.label);

describe('NTC-Criterios Tabla 6.1.2.2, live loads', () => {
  it('Wm with the mean W and instantaneous Wa beside it', () => {
    expect(findNtcOccupancy('ntc_dwelling')?.uniformKNm2).toBe(1.9);
    expect(ratiosOf('ntc_dwelling')).toEqual({ wa: 1 / 1.9, w: 0.8 / 1.9 });
    expect(ratiosOf('ntc_office')).toEqual({ wa: 1.8 / 2.5, w: 1 / 2.5 });
    expect(ratiosOf('ntc_commercial')).toEqual({ wa: 0.9, w: 0.8 });
    expect(findNtcOccupancy('ntc_garage')).toMatchObject({ uniformKNm2: 2.5, concentratedKN: 15 });
    expect(ntcOccupancies()).toHaveLength(13);
  });

  it('the roof rows read in kg/m², whose kN/m² lost their decimal point', () => {
    expect(ratiosOf('ntc_roofFlat')).toEqual({ wa: 0.7, w: 0.15 });
    expect([3, 8, 15, 30].map((i) => ntcRoofLive({ weight: 'light', atM2: 10, slopePercent: i }).lr)).toEqual([1, 0.6, 0.4, 0.3]);
  });

  it('notes [1] and [2] are reported, 0.6 + 7.8/√A for dwellings and 1.1 + 8.5/√A for offices, and Wm is kept: Wa and W, taken from the same case, are not reduced', () => {
    const at = (occupancyKey: string, a: number) => reduceNtc({ loKNm2: findNtcOccupancy(occupancyKey)!.uniformKNm2!, tributaryAreaM2: a, noReduction: false, occupancyKey });
    expect(at('ntc_dwelling', 100).lKNm2).toBe(1.9);
    expect(at('ntc_dwelling', 100).reason).toMatchObject({ key: 'loads.ntc.reduction.kept', params: { a: 100, l: 1.38, note: '[1]' } });
    expect(at('ntc_office', 100).reason.params?.l).toBeCloseTo(1.95, 12);
    expect(at('ntc_office', 30).reason.key).toBe('loads.ntc.reduction.below');
    expect(at('ntc_classroom', 100).reason.key).toBe('loads.ntc.reduction.none');
  });
});

describe('NTC-Criterios §2.3 and §3.4, the combinations', () => {
  it('Group B: 1.3 and 1.5, the other variable action at Wa; accidental at 1.1, and 0.9 where the permanent load helps', () => {
    expect(labels({ present: present('L', 'Lr', 'W', 'E') }, input())).toEqual([
      '1.3 D + 1.5 L + 1.05 Lr', '1.3 D + 1.5 Lr + 1.08 L',
      '1.1 D + 0.792 L + 0.77 Lr + 1.1 W', '0.9 D + 1.1 W',
      '1.1 D + 0.792 L + 0.77 Lr + 1.1 E', '0.9 D + 1.1 E',
    ]);
  });

  it('Group A: 1.5 and 1.7', () => {
    expect(labels({ present: present('L', 'Lr') }, input('A'))[0]).toBe('1.5 D + 1.7 L + 1.19 Lr');
  });

  it('hail without the roof live load (§7.3.1.3)', () => {
    expect(labels({ present: present('L', 'Lr', 'S') }, input())).toContain('1.1 D + 0.792 L + 1.1 S');
  });

  it('service at factor 1, and the long-term one at the mean intensity', () => {
    const l = ntcService({ present: present('L', 'Lr') } as CombinationInputs, input()).map((c) => c.label);
    expect(l).toEqual(['1.0 D + 1.0 L + 1.0 Lr', '1.0 D + 0.4 L + 0.15 Lr']);
  });

  it('refuses the actions it does not combine', () => {
    expect(() => ntcStrength({ present: { ...present('L'), T: true } } as CombinationInputs, input())).toThrow(EngineMessageError);
  });
});

describe('NTC-Viento 2023', () => {
  it('Frz = c to 10 m, c (z/10)^α to δ, constant above', () => {
    expect(frz('R2', 5)).toBe(1);
    expect(frz('R3', 20)).toBeCloseTo(0.832 * 2 ** 0.14, 12);
    expect(frz('R4', 600)).toBeCloseTo(0.668 * 47 ** 0.192, 12);
  });

  it('qz = 0.52 VD² with VD = FT Frz VR', () => {
    expect(basePressure(36, 'R2', 'T3', 10)).toBeCloseTo(0.52 * 36 * 36 / 1000, 12);
    expect(basePressure(36, 'R2', 'T5b', 10)).toBeCloseTo(0.52 * 54 * 54 / 1000, 12);
  });
});

describe('NTC-Criterios §7.3, hail', () => {
  it('Wg = 9.0 Hs Cs: 1.125 kN/m² for Group B on a flat roof, as the commentary says, and never below 0.25', () => {
    expect(hailLoad('B', 2)).toBeCloseTo(1.125, 12);
    expect(hailLoad('A', 2)).toBeCloseTo(1.485, 12);
    expect(slopeFactor(37.5)).toBeCloseTo(0.5, 12);
    expect(hailLoad('B', 80)).toBe(0.25);
  });

  it('names the group in the reader\'s words, a temporary building included', () => {
    const snow = { enabled: true, pg: 0, source: 'site', terrain: 'C', exposure: 'partial', thermal: 'normal', category: 'II', roofKind: 'gable', slippery: false } as const;
    const p = buildLoadPlan(planInput('mexico', { snow, codeInputs: { 'ntc23-basis': { group: 'temporary' } } }));
    const hs = p.derivation.find((m) => m.key === 'loads.ntc.hail.derivation.hs');
    expect(hs?.params?.group).toMatchObject({ key: 'loads.ntc.basis.group.temporary' });
  });
});

describe('NTC-Sismo 2023, the static method', () => {
  it("Q' = 1 + (Q − 1)/√k on the plateau, R = k1 R0, and Vo/Wo = c/(Q'R')", () => {
    expect(qPrime(3, 1)).toBe(3);
    expect(qPrime(4, 0.36)).toBeCloseTo(1 + 3 / 0.6, 12);
    expect(overstrength('concreteSteel', 3, 1)).toEqual({ r0: 2, r: 2 });
    expect(overstrength('concreteSteel', 2, 0.8).r0).toBe(1.75);
    expect(overstrength('concreteSteel', 2, 0.8).r).toBeCloseTo(1.4, 12);
    expect(overstrength('masonry', 1.5, 0.8)).toEqual({ r0: 2, r: 2 });
    const f = storeyForces([{ h: 3, w: 100 }, { h: 6, w: 100 }, { h: 9, w: 80 }], 0.075);
    expect(f.reduce((a, b) => a + b, 0)).toBeCloseTo(0.075 * 280, 9);
  });

  it('height limits of §6.2, and the accidental eccentricity growing to 0.10 b at the top', () => {
    expect([heightLimit('B', false), heightLimit('B', true), heightLimit('A', false), heightLimit('A', true)]).toEqual([30, 20, 40, 30]);
    [0.05, 0.075, 0.1].forEach((e, i) => expect(accidentalShare(i + 1, 3)).toBeCloseTo(e, 12));
  });
});

describe('the NTC family plans a frame', () => {
  const spectrum = { zone: 'B', a0: 0.15, c: 0.45, ta: 0.5, tb: 1.5, k: 1, q: 3 };
  const seismic = (codeInputs: Record<string, unknown>, over: Partial<LoadPlanInput> = {}) => buildLoadPlan(planInput('mexico', { seismic: SEISMIC_ON(false), codeInputs, ...over }));

  it('Vo/Wo = 0.45/(3 · 2) with W at the instantaneous live load, four cases, and combinations of its own', () => {
    const p = seismic({ 'ntc23-seismic': spectrum });
    expect(p.blockedKeys).toEqual([]);
    expect(p.cases.filter((c) => c.type === 'E')).toHaveLength(4);
    const w = p.factors.seismicWeight!.value, v = p.factors.baseShear!.value;
    expect(v / w).toBeCloseTo(0.075, 9);
    expect(p.refs.some((r) => /^(inpres|cirsoc)/.test(String(r.regulation)))).toBe(false);
    expect(p.combinations.every((c) => c.origin?.family === 'mexico')).toBe(true);
  });

  it('refuses the static method for Group A and above its height', () => {
    expect(seismic({ 'ntc23-seismic': spectrum, 'ntc23-basis': { group: 'A' } }).blockedKeys.map((m) => m.key)).toContain('loads.ntc.seismic.blocked.groupA');
    expect(seismic({ 'ntc23-seismic': spectrum }, { model: frame(12) }).blockedKeys.map((m) => m.key)).toContain('loads.ntc.seismic.blocked.height');
    expect(seismic({ 'ntc23-seismic': { zone: 'B' } }).blockedKeys.map((m) => m.key)).toContain('loads.ntc.seismic.blocked.spectrum');
  });

  it('wind asks for VR, then gives one case a sense', () => {
    const wind = { enabled: true, basicSpeed: 36, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: false } } as LoadPlanInput['wind'];
    expect(buildLoadPlan(planInput('mexico', { wind })).blockedKeys.map((m) => m.key)).toContain('loads.ntc.wind.blocked.vr');
    const p = buildLoadPlan(planInput('mexico', { wind, codeInputs: { 'ntc23-wind': { vr: 36, directions: { x: true, y: false } } } }));
    expect(p.blockedKeys).toEqual([]);
    expect(p.cases.filter((c) => c.type === 'W')).toHaveLength(2);
  });
  it('VR of a colonia from Tabla A.1, at the return period of the structure\'s group, over any VR typed', () => {
    const wind = { enabled: true, basicSpeed: 36, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: false } } as LoadPlanInput['wind'];
    const colonia = { alcaldia: 'Álvaro Obregón', name: 'Corpus Christy' };
    const at = (group: string, vr?: number) => buildLoadPlan(planInput('mexico', { wind, codeInputs: { 'ntc23-basis': { group }, 'ntc23-wind': { colonia, ...(vr ? { vr } : {}) } } }));
    const typed = (group: string, vr: number) => buildLoadPlan(planInput('mexico', { wind, codeInputs: { 'ntc23-basis': { group }, 'ntc23-wind': { vr } } }));
    for (const [group, vr] of [['A', 39.53], ['B', 35.03], ['temporary', 29.83]] as const) {
      const p = at(group, 20);
      expect(p.blockedKeys).toEqual([]);
      expect(p.factors.windQh!.value).toBeCloseTo(typed(group, vr).factors.windQh!.value, 9);
      expect(p.derivation.find((m) => m.key === 'loads.ntc.wind.derivation.colonia')?.params).toMatchObject({ colonia: 'Corpus Christy', vr, period: RETURN_PERIOD[group] });
    }
    const unknown = buildLoadPlan(planInput('mexico', { wind, codeInputs: { 'ntc23-wind': { colonia: { alcaldia: 'Álvaro Obregón', name: 'Atlántida' }, vr: 30 } } }));
    expect(unknown.blockedKeys.map((m) => m.key)).toEqual(['loadPlan.blocked.invalidCodeInput']);
  });
});

describe('NTC-Viento 2023 Tabla A.1, VR by colonia', () => {
  it('sixteen alcaldías, 1513 colonias, each faster at a longer return period', () => {
    expect(ALCALDIAS).toHaveLength(16);
    expect(ALCALDIAS.reduce((n, a) => n + coloniasOf(a).length, 0)).toBe(1513);
    for (const a of ALCALDIAS) for (const name of coloniasOf(a)) {
      const v = coloniaSpeeds({ alcaldia: a, name })!;
      expect(v[10] < v[50] && v[50] < v[200], `${a} / ${name}`).toBe(true);
    }
  });

  it('rows read from the printed pages, a name the table repeats kept apart', () => {
    expect(coloniaSpeeds({ alcaldia: 'Álvaro Obregón', name: '2da Ampliación La Mexicana' })).toEqual({ 10: 28.93, 50: 33.83, 200: 38.06 });
    expect(coloniaSpeeds({ alcaldia: 'Álvaro Obregón', name: 'Lomas de Cápula' })).toEqual({ 10: 28.47, 50: 33.2, 200: 37.28 });
    expect(coloniaSpeeds({ alcaldia: 'Álvaro Obregón', name: 'Las Águilas II Parque' })).toEqual({ 10: 29.99, 50: 35.24, 200: 39.76 });
    expect(coloniaSpeeds({ alcaldia: 'Álvaro Obregón', name: 'Las Águilas II Parque (2)' })).toEqual({ 10: 29.37, 50: 34.43, 200: 38.79 });
    expect(coloniasOf('Xochimilco').every((n) => !/PARA|POR|NORMA/.test(n))).toBe(true);
  });

  it('200 years for Group A, 50 for Group B, 10 for temporary buildings', () => {
    const c = { alcaldia: 'Álvaro Obregón', name: 'Corpus Christy' };
    expect([coloniaVr(c, 'A'), coloniaVr(c, 'B'), coloniaVr(c, 'temporary')]).toEqual([39.53, 35.03, 29.83]);
    expect(coloniaVr({ alcaldia: 'Coyoacán', name: 'Corpus Christy' }, 'B')).toBeUndefined();
  });
});
