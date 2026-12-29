import { tableAt, type LowRiseBuilding, type LowRiseWindResult, type RoofPlace } from '../families/low-rise-wind';
import { msg, round, type EngineMessage } from '../message';
import { WIND_DEFAULTS, type NtcWindInput, type Roughness } from './inputs';
import { frz } from './ntc-wind';
import { INIFED_VIENTO } from './refs';

/**
 * Wind outside Mexico City: Normas y Especificaciones de INIFED, volumen 4, tomo 3, Diseño por
 * Viento (June 2024), the static method of CFE's Manual de Diseño de Obras Civiles 2020. Frz is the
 * one of NTC-Viento (same Tabla 2). Table and clause numbers are INIFED's.
 */

/** Tabla 4: barometric pressure by altitude, mm Hg. */
const BAROMETER = [[0, 760], [500, 720], [1000, 675], [1500, 635], [2000, 600], [2500, 565], [3000, 530], [3500, 495]] as const;
/** Tabla 3. An exposed site takes the FT of Figuras 4 to 6, given by the user. */
export const COUNTRY_FT = { T2: 0.9, T3: 1 } as const;
export const COUNTRY_AIR = { altitudeM: 0, minTempC: 10 } as const;
export const COUNTRY_CP_WINDWARD = 0.8;

/** Ec. 6, G = 0,392 Ω/(273 + τ). */
export const airFactor = (altitudeM: number, minTempC: number): number => (0.392 * tableAt(BAROMETER, altitudeM)[0]!) / (273 + minTempC);

export interface CountryWind { vr: number; ft: number; g: number; roughness: Roughness; altitudeM: number; minTempC: number; q: (z: number) => number }

/** VR in m/s; Ec. 5 reads VD in km/h: qz = 0,047 G VD², Pa. */
export function countryWind(wi: NtcWindInput): CountryWind | { blocked: EngineMessage } {
  if (!(wi.vr !== undefined && wi.vr > 0)) return { blocked: msg('loads.ntc.wind.country.blocked.vr') };
  const ft = wi.ft ?? COUNTRY_FT[(wi.topography ?? WIND_DEFAULTS.topography) as keyof typeof COUNTRY_FT];
  if (!(ft > 0)) return { blocked: msg('loads.ntc.wind.country.blocked.ft') };
  const vr = wi.vr, roughness = wi.roughness ?? WIND_DEFAULTS.roughness;
  const altitudeM = wi.altitudeM ?? COUNTRY_AIR.altitudeM, minTempC = wi.minTempC ?? COUNTRY_AIR.minTempC, g = airFactor(altitudeM, minTempC);
  return { vr, ft, g, roughness, altitudeM, minTempC, q: (z) => (0.047 * g * (3.6 * ft * frz(roughness, z) * vr) ** 2) / 1000 };
}

/** Tabla 5, leeward wall; b across the wind, d along it. A slope only counts with the wind normal to the ridge. */
export function leewardWallCp(bd: number, slopeDeg = 0): number {
  if (slopeDeg < 10) return tableAt([[1, -0.5], [2, -0.3], [4, -0.2]], bd)[0]!;
  return tableAt([[15, -0.3], [20, -0.4], [25, tableAt([[0.1, -0.75], [0.3, -0.5]], bd)[0]!]], slopeDeg)[0]!;
}

/** Tabla 6, by the distance from the windward edge over the reference height. */
const sideWallCp = (x: number): number => (x < 1 ? -0.65 : x < 2 ? -0.5 : x < 3 ? -0.3 : -0.2);

type Pair = readonly [suction: number, push: number];
const byRatio = (hd: number, columns: ReadonlyArray<readonly [number, ...number[]]>): Pair => tableAt(columns, hd) as unknown as Pair;

/** Tabla 8: roofs under 10°, and any roof the wind runs along. */
export function flatRoofCp(hd: number, x: number): Pair {
  const low: Pair = x < 1 ? [-0.9, -0.4] : x < 2 ? [-0.5, 0] : x < 3 ? [-0.3, 0.1] : [-0.2, 0.2];
  return byRatio(hd, [[0.5, ...low], [1, ...(x < 0.5 ? [-1.3, -0.6] : [-0.7, -0.3])]]);
}

const push45 = 0.8 * Math.SQRT1_2;
/** Tabla 7: the slope facing the wind, from 10°. */
const WINDWARD_ROOF: ReadonlyArray<readonly [number, ReadonlyArray<readonly [number, number, number]>]> = [
  [0.25, [[10, -0.7, -0.3], [15, -0.5, 0], [20, -0.3, 0.2], [25, -0.2, 0.3], [30, -0.2, 0.4], [35, 0, 0.5], [45, 0, push45]]],
  [0.5, [[10, -0.9, -0.4], [15, -0.7, -0.3], [20, -0.4, 0], [25, -0.3, 0.2], [30, -0.2, 0.3], [35, -0.2, 0.4], [45, 0, push45]]],
  [1, [[10, -1.3, -0.6], [15, -1, -0.5], [20, -0.7, -0.3], [25, -0.5, 0], [30, -0.3, 0.2], [35, -0.2, 0.3], [45, 0, push45]]],
];
export function windwardRoofCp(hd: number, slopeDeg: number): Pair {
  if (slopeDeg >= 45) return [0, 0.8 * Math.sin((slopeDeg * Math.PI) / 180)];
  return byRatio(hd, WINDWARD_ROOF.map(([r, rows]) => [r, ...tableAt(rows, slopeDeg)] as const));
}

/** Tabla 9: the slope behind the ridge, from 10°. Its first and third columns print 0,60 without the minus sign the second carries. */
export function leewardRoofCp(hd: number, bd: number, slopeDeg: number): number {
  const steep = bd <= 3 ? -0.6 : bd < 8 ? -0.06 * (7 + bd) : -0.9;
  return tableAt([[0.25, -0.3, -0.5], [0.5, -0.5, -0.5], [1, -0.7, -0.6]].map(([r, at10, at15]) => [r!, tableAt([[10, at10!], [15, at15!], [20, -0.6], [25, steep]], slopeDeg)[0]!] as const), hd)[0]!;
}

/** Tabla 13, the least and the greatest of its permeable and sealed walls; Tabla 14 for one dominant opening, windward or in a side wall. */
const INTERNAL = { enclosed: [0.2, -0.3], partiallyEnclosed: [COUNTRY_CP_WINDWARD, -0.65] } as const;

export function countryDerivation(w: CountryWind, wi: NtcWindInput): { derivation: EngineMessage[]; assumptions: EngineMessage[] } {
  return {
    derivation: [msg('loads.ntc.wind.country.derivation', { kmh: round(3.6 * w.vr, 1), vr: round(w.vr, 2), roughness: w.roughness, ft: round(w.ft, 3), g: round(w.g, 3), altitude: round(w.altitudeM, 0), temp: round(w.minTempC, 1) })],
    assumptions: [
      ...(wi.roughness ? [] : [msg('loads.ntc.wind.assumption.roughness', { roughness: w.roughness })]),
      ...(wi.topography || wi.ft !== undefined ? [] : [msg('loads.ntc.wind.assumption.topography')]),
      ...(wi.altitudeM === undefined || wi.minTempC === undefined ? [msg('loads.ntc.wind.country.assumption.air', { altitude: round(w.altitudeM, 0), temp: round(w.minTempC, 1) })] : []),
      msg('loads.ntc.wind.country.assumption.factor'),
    ],
  };
}

export const COUNTRY_SPEED_REFS = [INIFED_VIENTO('1.6.1', 'velocidad de diseño VD'), INIFED_VIENTO('1.6.2', 'presión dinámica de base'), INIFED_VIENTO('Tabla 5', 'muros de barlovento y sotavento')];

export function countryLowRise(b: LowRiseBuilding, wi: NtcWindInput): LowRiseWindResult {
  const w = countryWind(wi);
  if ('blocked' in w) return { blocked: [w.blocked] };
  const h = b.meanRoofM, top = w.q(h), hd = h / b.alongM, bd = b.acrossM / b.alongM, pitched = b.wind === 'across' && b.slopeDeg >= 10;
  const leewardWall = leewardWallCp(bd, b.wind === 'across' ? b.slopeDeg : 0);
  const windward = windwardRoofCp(hd, b.slopeDeg), leeward = leewardRoofCp(hd, bd, b.slopeDeg);
  const external = (p: RoofPlace, k: 0 | 1) => (pitched && p.slope === 'windward' ? windward[k] : pitched && p.slope === 'leeward' ? leeward : flatRoofCp(hd, p.fromEdge / h)[k]);
  const make = (nameKey: string, k: 0 | 1) => {
    const ci = INTERNAL[b.enclosure][k];
    return {
      nameKey, nameParams: { cpi: `${ci > 0 ? '+' : '−'}${Math.abs(ci)}` },
      windward: (z: number) => COUNTRY_CP_WINDWARD * w.q(Math.max(z, 0)) - ci * top, leeward: () => (leewardWall - ci) * top,
      side: (x: number) => (sideWallCp(x / h) - ci) * top, roof: (p: RoofPlace) => (external(p, k) - ci) * top,
    };
  };
  const said = countryDerivation(w, wi);
  return {
    cases: [make('autoLoad.windRoofUplift', 0), make('autoLoad.windRoofDown', 1)],
    cuts: { side: [h, 2 * h, 3 * h], ...(pitched ? {} : { fromEdge: [h / 2, h, 2 * h, 3 * h] }) },
    q: top, heightM: h,
    derivation: [...said.derivation, msg('loads.ntc.wind.derivation.top', { h: round(h, 2), q: round(top, 3) })],
    assumptions: said.assumptions, notCovered: [],
    refs: [...COUNTRY_SPEED_REFS, INIFED_VIENTO('Tabla 6', 'muros laterales'), INIFED_VIENTO(pitched ? 'Tablas 7 y 9' : 'Tabla 8', 'cubiertas'), INIFED_VIENTO(b.enclosure === 'enclosed' ? 'Tabla 13' : 'Tabla 14', 'presión interior')],
  };
}
