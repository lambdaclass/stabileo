import type { Exposure } from '../cirsoc102/wind';
import { internalPressureCoefficient } from '../cirsoc102/wind';
import { derived, type ProvenancedValue } from '../regulation';
import { msg, round, type EngineMessage } from '../message';
import type { LevelMass, LoadPlanInput, PlanSink } from '../../engine/loads/load-plan';
import { designPressure as sharedPressure, directionalWindCases, wallCp, windBuilding, withoutPartialWind } from '../families/directional-wind';
import { invalidField } from '../families/code-input-guard';
import { CATEGORIES, CL_ADAPTER, CL_ENCLOSURES, CL_EXPOSURES, WIND_DEFAULTS, WIND_PLACES, categoryOf, codeInput, windInputOf, type Category, type ClBasisInput, type ClWindInput, type WindPlace } from './inputs';
import { N432 } from './refs';

/** Table 6, zg and zmin in m. */
export const EXPOSURE: Readonly<Record<'B' | 'C' | 'D', { alpha: number; zg: number; zmin: number }>> = Object.freeze({
  B: { alpha: 7.5, zg: 1000, zmin: 10 },
  C: { alpha: 9.8, zg: 750, zmin: 5 },
  D: { alpha: 11.5, zg: 590, zmin: 2 },
});
/** Table 2. */
export const IMPORTANCE: Readonly<Record<Category, number>> = { I: 0.87, II: 1, III: 1.15, IV: 1.22 };
/** Table 3, buildings. */
export const KD = 0.85;
export const G_RIGID = 0.85;
/** 6.1.5. */
export const MIN_WALL_KNM2 = 0.25;
export const MIN_ROOF_KNM2 = 0.13;

interface WindZone { south: number; altitude: number; low: { zone: string; v: number }; high: { zone: string; v: number } }
/** Table 1, from north to south: `south` is where the band ends, `altitude` where its second zone starts. */
const BANDS: readonly WindZone[] = [
  { south: 27 + 22 / 60, altitude: 2000, low: { zone: 'I-A', v: 27 }, high: { zone: 'I-B', v: 30 } },
  { south: 29 + 54 / 60, altitude: 1500, low: { zone: 'II-A', v: 27 }, high: { zone: 'II-B', v: 35 } },
  { south: 37 + 28 / 60, altitude: 1000, low: { zone: 'III-A', v: 34 }, high: { zone: 'III-B', v: 35 } },
  { south: 41 + 28 / 60, altitude: 600, low: { zone: 'IV-A', v: 37 }, high: { zone: 'IV-B', v: 40 } },
  { south: 50, altitude: Infinity, low: { zone: 'V', v: 40 }, high: { zone: 'V', v: 40 } },
  { south: 56 + 32 / 60, altitude: Infinity, low: { zone: 'VI', v: 44 }, high: { zone: 'VI', v: 44 } },
];
export const LATITUDE_NORTH = 17 + 29 / 60;
export const LATITUDE_SOUTH = 56 + 32 / 60;
const ISLANDS: Readonly<Record<Exclude<WindPlace, 'continent' | 'site'>, { zone: string; v: number }>> = {
  easterIsland: { zone: 'NC1', v: 32 }, juanFernandez: { zone: 'NC2', v: 50 }, antarctica: { zone: 'NC3', v: 60 },
};

/** Table 1 by latitude and altitude; a latitude where two bands meet takes the faster one. */
export function continentZone(latitudeS: number, altitudeM: number): { zone: string; v: number } | undefined {
  if (!(latitudeS >= LATITUDE_NORTH - 1e-9 && latitudeS <= LATITUDE_SOUTH + 1e-9)) return undefined;
  let north = LATITUDE_NORTH;
  let best: { zone: string; v: number } | undefined;
  for (const b of BANDS) {
    if (latitudeS >= north - 1e-9 && latitudeS <= b.south + 1e-9) {
      const z = altitudeM >= b.altitude ? b.high : b.low;
      if (!best || z.v > best.v) best = z;
    }
    north = b.south;
  }
  return best;
}

export const REF = {
  speed: N432('Tabla 1', 'velocidad básica del viento por zona'),
  importance: N432('Tabla 2', 'factor de importancia'),
  kd: N432('Tabla 3', 'factor de direccionalidad'),
  kzt: N432('5.6', 'efectos topográficos'),
  ke: N432('Tabla 4', 'factor de elevación del suelo'),
  qz: N432('5.8.2', 'presión de velocidad'),
  kz: N432('Tabla 5', 'coeficiente de exposición Kz'),
  exposure: N432('Tabla 6', 'constantes de exposición al terreno'),
  g: N432('5.9.2', 'efecto de ráfaga, estructura rígida'),
  gcpi: N432('Tabla 7', 'coeficiente de presión interna'),
  min: N432('6.1.5', 'cargas mínimas de viento'),
  p: N432('6.3.1', 'presión de diseño del SPRFV'),
  cp: N432('Figura 4', 'coeficientes de presión externa'),
  cases: N432('Figura 11', 'casos de carga de viento'),
};

/** Table 5, note 1: Kz = 2,41 (z/zg)^(2/α), z between zmin and zg. */
export function kz(zM: number, exposure: Exposure): number {
  const { alpha, zg, zmin } = EXPOSURE[exposure as 'B' | 'C' | 'D'];
  return 2.41 * Math.pow(Math.min(Math.max(zM, zmin), zg) / zg, 2 / alpha);
}

export const groundElevationKe = (zeM: number) => Math.exp(-0.000119 * zeM);

export interface ClWindSite { V: number; importance: number; exposure: Exposure; kzt: number; ke: number }
/** 5.8.2 with the Kd that 6.3.1 takes in both terms of the pressure, N/m² with V in m/s. */
export const velocityPressure = (zM: number, w: ClWindSite): number => 0.613 * w.importance * kz(zM, w.exposure) * w.kzt * w.ke * KD * w.V * w.V;

export const designPressure = (q: number, qi: number, cp: number, gcpi: number): number => sharedPressure(q, qi, cp, gcpi, G_RIGID);
export { wallCp };

export interface BasicSpeed { v: number; zone: string; place: WindPlace }
/** V of the place, m/s; undefined where latitude and altitude, or the site's own speed, are still missing or outside Chile. */
export function basicSpeed(wi: ClWindInput): BasicSpeed | undefined {
  const place = wi.place ?? WIND_DEFAULTS.place;
  if (place === 'site') return wi.V !== undefined && wi.V > 0 ? { v: wi.V, zone: '', place } : undefined;
  if (place !== 'continent') return { ...ISLANDS[place], place };
  if (wi.latitudeS === undefined || wi.altitudeM === undefined) return undefined;
  const z = continentZone(wi.latitudeS, wi.altitudeM);
  return z && { ...z, place };
}

/** What keeps the wind inputs from a plan. */
export function windInputRefusal(wi: ClWindInput): EngineMessage | undefined {
  const invalid = invalidField(wi, { place: [...WIND_PLACES], exposure: [...CL_EXPOSURES], enclosure: [...CL_ENCLOSURES] });
  if (invalid) return invalid;
  const place = wi.place ?? WIND_DEFAULTS.place;
  if (place === 'continent' && wi.latitudeS !== undefined && !continentZone(wi.latitudeS, 0)) return msg('loads.cl.wind.blocked.latitude', { from: round(LATITUDE_NORTH, 2), to: round(LATITUDE_SOUTH, 2) });
  if (!basicSpeed(wi)) return msg(place === 'site' ? 'loads.cl.wind.blocked.speed' : 'loads.cl.wind.blocked.place');
  if (wi.kzt !== undefined && !(wi.kzt >= 1)) return msg('loads.cl.wind.blocked.kzt');
  if (wi.useKe && wi.altitudeM === undefined) return msg('loads.cl.wind.blocked.altitude');
  return undefined;
}

export function windSite(wi: ClWindInput, category: Category, speed: BasicSpeed): ClWindSite {
  return {
    V: speed.v, importance: IMPORTANCE[category], exposure: wi.exposure ?? WIND_DEFAULTS.exposure, kzt: wi.kzt ?? WIND_DEFAULTS.kzt,
    ke: wi.useKe && wi.altitudeM !== undefined ? groundElevationKe(wi.altitudeM) : 1,
  };
}

export const speedMessage = (s: BasicSpeed): EngineMessage =>
  msg(s.place === 'site' ? 'loads.cl.wind.derivation.site' : 'loads.cl.wind.derivation.zone', { v: round(s.v, 1), zone: s.zone });

export const pressureMessage = (w: ClWindSite, h: number, gcpi: number): EngineMessage => msg('loads.cl.wind.derivation.qh', {
  exposure: w.exposure, h: round(h, 2), i: w.importance, kh: round(kz(h, w.exposure), 3), kzt: round(w.kzt, 3), ke: round(w.ke, 3), kd: KD, qh: round(velocityPressure(h, w), 0), g: G_RIGID, gcpi,
});

export function planClWind(input: LoadPlanInput, allLevels: LevelMass[], sink: PlanSink): { windQh: ProvenancedValue<number> | undefined } {
  const none = { windQh: undefined };
  return withoutPartialWind(sink, none, (work) => planUnchecked(input, allLevels, work) ?? none);
}

function planUnchecked(input: LoadPlanInput, allLevels: LevelMass[], sink: PlanSink): { windQh: ProvenancedValue<number> | undefined } | undefined {
  if (!input.wind?.enabled) return undefined;
  const wi = windInputOf(input);
  const { derivation, refs, unsupportedKeys, blockedKeys, assumptions } = sink;
  const refusal = windInputRefusal(wi) ?? invalidField(codeInput<ClBasisInput>(input, CL_ADAPTER.basis), { category: [...CATEGORIES] });
  if (refusal) { blockedKeys.push(refusal); return undefined; }
  if (input.wind.structure && input.wind.structure.kind !== 'building') { unsupportedKeys.push(msg('loads.cl.wind.unsupported.otherStructure')); return undefined; }
  const b = windBuilding(input, allLevels);
  if (!b) { unsupportedKeys.push(msg('loadPlan.note.windEmptyRegion')); return undefined; }

  const speed = basicSpeed(wi)!;
  const w = windSite(wi, categoryOf(input), speed);
  const enclosure = wi.enclosure ?? WIND_DEFAULTS.enclosure;
  const gcpi = internalPressureCoefficient(enclosure);
  const qh = velocityPressure(b.h, w);
  refs.push(REF.speed, REF.importance, REF.qz, REF.kz, REF.exposure, REF.kd, REF.kzt, REF.ke, REF.g, REF.gcpi, REF.cp, REF.p);
  derivation.push(speedMessage(speed), pressureMessage(w, b.h, gcpi));
  if (wi.exposure === undefined) assumptions.push(msg('loads.cl.wind.assumption.exposure', { exposure: w.exposure }));
  const { zmin, zg } = EXPOSURE[w.exposure as 'B' | 'C' | 'D'];
  const done = directionalWindCases(input, b, {
    qz: (z) => velocityPressure(z, w), breaks: [zmin, zg], g: G_RIGID, gcpi, minimum: { wall: MIN_WALL_KNM2, roof: MIN_ROOF_KNM2 },
    enclosure, exposure: w.exposure, kzt: w.kzt, speed: speed.v, roofSlopeDeg: wi.roofSlopeDeg ?? input.wind.roofSlopeDeg ?? 0,
    axes: wi.directions ?? { x: true, y: true }, caseSet: wi.caseSet ?? WIND_DEFAULTS.caseSet,
  }, {
    walls: 'loads.cl.wind.derivation.walls', minimumGoverns: 'loads.cl.wind.minimumGoverns', cases: 'loads.cl.wind.derivation.cases', cases34: 'loads.cl.wind.cases34NeedBothAxes',
    refs: { min: REF.min, cases: REF.cases },
  }, sink);
  if (!done) { blockedKeys.push(msg('loads.tr.noDirection')); return undefined; }
  unsupportedKeys.push(msg('loads.cl.wind.note.rigid'), msg('loads.cl.wind.note.inForce'));
  return { windQh: derived(qh, [REF.qz], 'N/m²') };
}
