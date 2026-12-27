import type { Exposure } from '../cirsoc102/wind';
import { internalPressureCoefficient } from '../cirsoc102/wind';
import { derived, type ProvenancedValue } from '../regulation';
import { msg, round, type EngineMessage } from '../message';
import type { LevelMass, LoadPlanInput, PlanSink } from '../../engine/loads/load-plan';
import { designPressure as sharedPressure, directionalWindCases, wallCp, windBuilding, withoutPartialWind } from '../families/directional-wind';
import { invalidField } from '../families/code-input-guard';
import { FT, MPH, PSF } from '../asce7/refs';
import { PK_ADAPTER, PK_ENCLOSURES, PK_EXPOSURES, WIND_DEFAULTS, WIND_REGIONS, codeInput, type PkWindInput, type WindRegion } from './inputs';
import { A716, BCP } from './refs';

/** ASCE 7-16 Table 26.11-1, zg in ft as printed. */
export const EXPOSURE_7_16: Readonly<Record<Exposure, { alpha: number; zgFt: number }>> = Object.freeze({
  B: { alpha: 7.0, zgFt: 1200 },
  C: { alpha: 9.5, zgFt: 900 },
  D: { alpha: 11.5, zgFt: 700 },
});
export const Z_MIN_M = 15 * FT;
/** ASCE 7-16 Table 26.6-1, buildings' main wind-force resisting system. */
export const KD = 0.85;
export const G_RIGID = 0.85;
/** ASCE 7-16 Section 27.1.5. */
export const MIN_WALL_KNM2 = 16 * PSF;
export const MIN_ROOF_KNM2 = 8 * PSF;
/** Section 1609.3. */
export const REGION_SPEED_MPH: Readonly<Record<Exclude<WindRegion, 'site'>, number>> = { interior: 100, coast: 120 };

export const REF = {
  speed: BCP('1609.3', 'basic design wind speed'),
  kz: A716('Table 26.10-1', 'velocity pressure exposure coefficients'),
  exposure: A716('Table 26.11-1', 'terrain exposure constants'),
  kd: A716('Table 26.6-1', 'wind directionality factor'),
  ke: A716('Table 26.9-1', 'ground elevation factor'),
  kzt: A716('26.8', 'topographic effects'),
  g: A716('26.11.1', 'gust-effect factor, rigid'),
  qz: A716('26.10-1', 'velocity pressure'),
  gcpi: A716('Table 26.13-1', 'internal pressure coefficient'),
  cp: A716('Figure 27.3-1', 'external pressure coefficients'),
  p: A716('27.3-1', 'design wind pressure, MWFRS'),
  cases: A716('Figure 27.3-8', 'design wind load cases'),
  min: A716('27.1.5', 'minimum design wind loads'),
};

/** Note 2 of Table 26.10-1: Kz = 2.01 (z/zg)^(2/α), z not below 15 ft. */
export function kz(zM: number, exposure: Exposure): number {
  const { alpha, zgFt } = EXPOSURE_7_16[exposure];
  const zg = zgFt * FT;
  return 2.01 * Math.pow(Math.min(Math.max(zM, Z_MIN_M), zg) / zg, 2 / alpha);
}

/** The highest ground elevation taken, m: above any building site in Pakistan. */
export const MAX_ELEVATION_M = 6000;
export const groundElevationKe = (zeM: number) => Math.exp(-0.000119 * zeM);

/** Eq. 26.10-1 in SI, N/m² with V in m/s: qz = 0.613 Kz Kzt Kd Ke V². */
export function velocityPressure(zM: number, w: { V: number; exposure: Exposure; kzt: number; ke: number }): number {
  return 0.613 * kz(zM, w.exposure) * w.kzt * KD * w.ke * w.V * w.V;
}

export const designPressure = (q: number, qi: number, cp: number, gcpi: number): number => sharedPressure(q, qi, cp, gcpi, G_RIGID);
export { wallCp };

/** V of the region, m/s, or the site value typed; undefined where a site value is asked for and none given. */
export function basicSpeed(wi: PkWindInput): { v: number; region: WindRegion } | undefined {
  const region = wi.speedRegion ?? WIND_DEFAULTS.region;
  if (region === 'site') return wi.V !== undefined && wi.V > 0 ? { v: wi.V, region } : undefined;
  return { v: REGION_SPEED_MPH[region] * MPH, region };
}

export function planPkWind(input: LoadPlanInput, allLevels: LevelMass[], sink: PlanSink): { windQh: ProvenancedValue<number> | undefined } {
  const none = { windQh: undefined };
  return withoutPartialWind(sink, none, (work) => planUnchecked(input, allLevels, work) ?? none);
}

/** What keeps the wind inputs from a plan: a value outside its options, no speed, Kzt under 1, or a ground elevation out of range. */
export function windInputRefusal(wi: PkWindInput): EngineMessage | undefined {
  const invalid = invalidField(wi, { speedRegion: [...WIND_REGIONS], exposure: [...PK_EXPOSURES], enclosure: [...PK_ENCLOSURES] });
  if (invalid) return invalid;
  if (!basicSpeed(wi)) return msg('loads.pk.wind.blocked.speed');
  if (wi.kzt !== undefined && !(wi.kzt >= 1)) return msg('loads.pk.wind.blocked.kzt');
  if (wi.groundElevationM !== undefined && !(wi.groundElevationM >= 0 && wi.groundElevationM <= MAX_ELEVATION_M)) return msg('loads.pk.wind.blocked.elevation', { max: MAX_ELEVATION_M });
  return undefined;
}

function planUnchecked(input: LoadPlanInput, allLevels: LevelMass[], sink: PlanSink): { windQh: ProvenancedValue<number> | undefined } | undefined {
  if (!input.wind?.enabled) return undefined;
  const wi = codeInput<PkWindInput>(input, PK_ADAPTER.wind);
  const { derivation, refs, unsupportedKeys, blockedKeys, assumptions } = sink;
  const refusal = windInputRefusal(wi);
  if (refusal) { blockedKeys.push(refusal); return undefined; }
  const speed = basicSpeed(wi)!;
  if (input.wind.structure && input.wind.structure.kind !== 'building') { unsupportedKeys.push(msg('loads.pk.wind.unsupported.otherStructure')); return undefined; }
  const b = windBuilding(input, allLevels);
  if (!b) { unsupportedKeys.push(msg('loadPlan.note.windEmptyRegion')); return undefined; }

  const exposure = wi.exposure ?? WIND_DEFAULTS.exposure;
  const kzt = wi.kzt ?? WIND_DEFAULTS.kzt;
  const ke = wi.groundElevationM !== undefined ? groundElevationKe(wi.groundElevationM) : 1;
  const enclosure = wi.enclosure ?? WIND_DEFAULTS.enclosure;
  const w = { V: speed.v, exposure, kzt, ke };
  const qh = velocityPressure(b.h, w);
  const gcpi = internalPressureCoefficient(enclosure);
  refs.push(REF.speed, REF.qz, REF.kz, REF.exposure, REF.kd, REF.kzt, REF.ke, REF.g, REF.gcpi, REF.cp, REF.p);
  derivation.push(msg(`loads.pk.wind.derivation.${speed.region}`, { v: round(speed.v, 2), mph: round(speed.v / MPH, 1) }));
  derivation.push(msg('loads.pk.wind.derivation.qh', {
    exposure, h: round(b.h, 2), kh: round(kz(b.h, exposure), 3), kzt: round(kzt, 3), kd: KD, ke: round(ke, 3), qh: round(qh, 0), g: G_RIGID, gcpi,
  }));
  if (wi.exposure === undefined) assumptions.push(msg('loads.pk.wind.assumption.exposure', { exposure }));
  if (wi.speedRegion === undefined) assumptions.push(msg('loads.pk.wind.assumption.region'));
  const done = directionalWindCases(input, b, {
    qz: (z) => velocityPressure(z, w), breaks: [Z_MIN_M, EXPOSURE_7_16[exposure].zgFt * FT], g: G_RIGID, gcpi, minimum: { wall: MIN_WALL_KNM2, roof: MIN_ROOF_KNM2 },
    enclosure, exposure, kzt, speed: speed.v, roofSlopeDeg: wi.roofSlopeDeg ?? input.wind.roofSlopeDeg ?? 0,
    axes: wi.directions ?? { x: true, y: true }, caseSet: wi.caseSet ?? WIND_DEFAULTS.caseSet,
  }, {
    walls: 'loads.pk.wind.derivation.walls', minimumGoverns: 'loads.pk.wind.minimumGoverns', cases: 'loads.pk.wind.derivation.cases', cases34: 'loads.pk.wind.cases34NeedBothAxes',
    refs: { min: REF.min, cases: REF.cases },
  }, sink);
  if (!done) { blockedKeys.push(msg('loads.tr.noDirection')); return undefined; }
  unsupportedKeys.push(msg('loads.pk.wind.note.rigid'));
  return { windQh: derived(qh, [REF.qz], 'N/m²') };
}
