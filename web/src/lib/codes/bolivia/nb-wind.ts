import type { Exposure } from '../cirsoc102/wind';
import { internalPressureCoefficient } from '../cirsoc102/wind';
import { derived, type ProvenancedValue } from '../regulation';
import { msg, round, type EngineMessage } from '../message';
import type { LevelMass, LoadPlanInput, PlanSink } from '../../engine/loads/load-plan';
import { designPressure as sharedPressure, directionalWindCases, wallCp, windBuilding, withoutPartialWind } from '../families/directional-wind';
import { invalidField } from '../families/code-input-guard';
import { BO_ADAPTER, BO_ENCLOSURES, BO_EXPOSURES, CATEGORIES, WIND_DEFAULTS, categoryOf, codeInput, type BoBasisInput, type BoWindInput, type Category } from './inputs';
import { NB3 } from './refs';

/** Table 5.3, m/s. */
export const CITY_SPEED: Readonly<Record<string, number>> = {
  Cochabamba: 44.3, 'La Paz': 29.5, Oruro: 29.4, Potosí: 30.2, 'Santa Cruz': 42.6, Sucre: 32.4, Tarija: 24, Trinidad: 40, Cobija: 26.5,
};
export const CITIES: readonly string[] = Object.keys(CITY_SPEED);
/** Table 5.5.4-2, zg in m. */
export const EXPOSURE_CONSTANTS: Readonly<Record<Exposure, { alpha: number; zg: number }>> = {
  B: { alpha: 7, zg: 366 },
  C: { alpha: 9.5, zg: 274 },
  D: { alpha: 11.5, zg: 213 },
};
/** Table 5.4-2. */
export const WIND_IMPORTANCE: Readonly<Record<Category, number>> = { I: 0.87, II: 1, III: 1.15, IV: 1.15 };
export const Z_MIN_M = 5;
export const KD = 0.85;
export const G_RIGID = 0.85;
/** 1.4.1, on the building's vertical projection. */
export const MIN_WALL_KNM2 = 0.5;

export const REF = {
  speed: NB3('Tabla 5.3', 'velocidades básicas del viento en ciudades'),
  importance: NB3('Tabla 5.4-2', 'factor de importancia'),
  kz: NB3('Tabla 5.5.4-1', 'coeficiente de exposición Kz'),
  kd: NB3('Tabla 5.3.4', 'factor de direccionalidad'),
  kzt: NB3('5.6', 'efectos topográficos'),
  qz: NB3('5.8', 'presión dinámica'),
  g: NB3('5.2', 'factor de efecto de ráfaga'),
  gcpi: NB3('Tabla 7.2.1-1', 'presión interna'),
  cp: NB3('Tabla 7.2.1-2 y Tabla 7.2.1-3', 'coeficientes de presión externa'),
  cases: NB3('Figura 7.3-1 y Figura 7.3-2', 'casos de carga total y parcial'),
  min: NB3('1.4.1', 'carga de viento mínima'),
};

export function kz(zM: number, exposure: Exposure): number {
  const { alpha, zg } = EXPOSURE_CONSTANTS[exposure];
  return 2.01 * (Math.min(Math.max(zM, Z_MIN_M), zg) / zg) ** (2 / alpha);
}

export interface WindSite { V: number; exposure: Exposure; kzt: number; importance: number }
/** qz = 0.613 Kz Kzt Kd V² I, N/m². */
export const velocityPressure = (zM: number, w: WindSite): number => 0.613 * kz(zM, w.exposure) * w.kzt * KD * w.V ** 2 * w.importance;
export const designPressure = (q: number, qi: number, cp: number, gcpi: number): number => sharedPressure(q, qi, cp, gcpi, G_RIGID);
export { wallCp };

export function basicSpeed(wi: BoWindInput): number | undefined {
  if (wi.windCity !== undefined) return Object.hasOwn(CITY_SPEED, wi.windCity) ? CITY_SPEED[wi.windCity] : undefined;
  return wi.V !== undefined && Number.isFinite(wi.V) && wi.V > 0 ? wi.V : undefined;
}

export function windInputRefusal(wi: BoWindInput): EngineMessage | undefined {
  const invalid = invalidField(wi, { windCity: [...CITIES], exposure: [...BO_EXPOSURES], enclosure: [...BO_ENCLOSURES] });
  if (invalid) return invalid;
  if (basicSpeed(wi) === undefined) return msg('loads.bo.wind.blocked.speed');
  if (wi.kzt !== undefined && !(wi.kzt >= 1 && Number.isFinite(wi.kzt))) return msg('loads.bo.wind.blocked.kzt');
  return undefined;
}

export const windSite = (wi: BoWindInput, category: Category): WindSite => ({
  V: basicSpeed(wi)!, exposure: wi.exposure ?? WIND_DEFAULTS.exposure, kzt: wi.kzt ?? WIND_DEFAULTS.kzt, importance: WIND_IMPORTANCE[category],
});
export const speedMessage = (wi: BoWindInput): EngineMessage =>
  (wi.windCity !== undefined ? msg('loads.bo.wind.derivation.city', { city: wi.windCity, v: basicSpeed(wi)! }) : msg('loads.bo.wind.derivation.speed', { v: round(basicSpeed(wi)!, 2) }));
export const pressureMessage = (w: WindSite, h: number, gcpi: number): EngineMessage => msg('loads.bo.wind.derivation.qh', {
  exposure: w.exposure, h: round(h, 2), kh: round(kz(h, w.exposure), 3), kzt: round(w.kzt, 3), kd: KD, i: w.importance, qh: round(velocityPressure(h, w), 0), g: G_RIGID, gcpi,
});

export function planBoWind(input: LoadPlanInput, allLevels: LevelMass[], sink: PlanSink): { windQh: ProvenancedValue<number> | undefined } {
  const none = { windQh: undefined };
  return withoutPartialWind(sink, none, (work) => planUnchecked(input, allLevels, work) ?? none);
}

function planUnchecked(input: LoadPlanInput, allLevels: LevelMass[], sink: PlanSink): { windQh: ProvenancedValue<number> | undefined } | undefined {
  if (!input.wind?.enabled) return undefined;
  const wi = codeInput<BoWindInput>(input, BO_ADAPTER.wind);
  const refusal = windInputRefusal(wi) ?? invalidField(codeInput<BoBasisInput>(input, BO_ADAPTER.basis), { category: [...CATEGORIES] });
  if (refusal) { sink.blockedKeys.push(refusal); return undefined; }
  if (input.wind.structure && input.wind.structure.kind !== 'building') { sink.unsupportedKeys.push(msg('loads.bo.wind.note.otherStructure')); return undefined; }
  const b = windBuilding(input, allLevels);
  if (!b) { sink.unsupportedKeys.push(msg('loadPlan.note.windEmptyRegion')); return undefined; }
  const w = windSite(wi, categoryOf(input));
  const enclosure = wi.enclosure ?? WIND_DEFAULTS.enclosure;
  const gcpi = internalPressureCoefficient(enclosure);
  const qh = velocityPressure(b.h, w);
  sink.refs.push(REF.speed, REF.importance, REF.qz, REF.kz, REF.kd, REF.kzt, REF.g, REF.gcpi, REF.cp);
  sink.derivation.push(speedMessage(wi), pressureMessage(w, b.h, gcpi));
  if (wi.exposure === undefined) sink.assumptions.push(msg('loads.cl.wind.assumption.exposure', { exposure: w.exposure }));
  const done = directionalWindCases(input, b, {
    qz: (z) => velocityPressure(z, w), breaks: [Z_MIN_M, EXPOSURE_CONSTANTS[w.exposure].zg], g: G_RIGID, gcpi, minimum: { wall: MIN_WALL_KNM2, roof: MIN_WALL_KNM2 },
    enclosure, exposure: w.exposure, kzt: w.kzt, speed: w.V, roofSlopeDeg: wi.roofSlopeDeg ?? input.wind.roofSlopeDeg ?? 0,
    axes: wi.directions ?? { x: true, y: true }, caseSet: wi.caseSet ?? WIND_DEFAULTS.caseSet,
  }, {
    walls: 'loads.bo.wind.derivation.walls', minimumGoverns: 'loads.bo.wind.minimumGoverns', cases: 'loads.bo.wind.derivation.cases', cases34: 'loads.bo.wind.cases34NeedBothAxes',
    refs: { min: REF.min, cases: REF.cases },
  }, sink);
  if (!done) { sink.blockedKeys.push(msg('loads.tr.noDirection')); return undefined; }
  sink.unsupportedKeys.push(msg('loads.bo.wind.note.rigid'), msg('loads.bo.combo.windReturn'));
  return { windQh: derived(qh, [REF.qz], 'N/m²') };
}
