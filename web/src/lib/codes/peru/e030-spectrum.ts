import type { Category, PeriodStructure, SeismicEdition, Soil, Zone } from './inputs';
import { EMDL_2018, ESSENTIAL_2018, site2018 } from './e030-2018';

/** Table 1. */
export const ZONE_Z: Readonly<Record<Zone, number>> = { 4: 0.45, 3: 0.35, 2: 0.25, 1: 0.1 };
/** Table 7; A1 in zones 3 and 4 is base-isolated (E.031) and takes U = 1 there, which this plan does not cover. */
export const USE_FACTOR: Readonly<Record<Category, number>> = { A1: 1.5, A2: 1.5, B: 1.3, C: 1 };

type Range = number | readonly [number, number];
/** Table 4: S by zone and soil; S2 and S3 give the interval their note interpolates on V̄s30. S4 in zone 4 asks for a site response analysis. */
export const SOIL_FACTOR: Readonly<Record<Zone, Readonly<Record<Soil, Range | null>>>> = {
  4: { S0: 0.8, S1: 1, S2: [1, 1.1], S3: [1.1, 1.2], S4: null },
  3: { S0: 0.8, S1: 1, S2: [1, 1.15], S3: [1.15, 1.2], S4: 1.3 },
  2: { S0: 0.8, S1: 1, S2: [1, 1.3], S3: [1.3, 1.4], S4: 1.7 },
  1: { S0: 0.8, S1: 1, S2: [1, 1.3], S3: [1.3, 1.6], S4: 2.4 },
};
/** Table 5. */
export const TP: Readonly<Record<Soil, Range>> = { S0: 0.3, S1: 0.4, S2: [0.4, 0.6], S3: [0.6, 0.9], S4: 1.2 };
export const TL: Readonly<Record<Soil, Range>> = { S0: 3, S1: 2.5, S2: [2.5, 2], S3: [2, 1.6], S4: 1.6 };
/** Table 3: the V̄s30 interval of S2 and S3, from the stiff end to the soft one. */
export const VS30: Readonly<Partial<Record<Soil, readonly [number, number]>>> = { S2: [550, 350], S3: [350, 200] };

export interface Site { s: number; tp: number; tl: number; interpolated: boolean }

/**
 * Tables 4 and 5 with their note: S, TP and TL of S2 and S3 interpolate linearly on V̄s30 across the
 * soil's interval; without V̄s30 they take the larger S, and TP and TL of the soft end.
 */
export function site(zone: Zone, soil: Soil, vs30?: number, edition: SeismicEdition = '2026'): Site | 'siteStudy' | 'vs30Range' {
  if (edition === '2018') return site2018(zone, soil);
  const sRange = SOIL_FACTOR[zone][soil];
  if (sRange === null) return 'siteStudy';
  const at = (r: Range, t: number) => (typeof r === 'number' ? r : r[0] + t * (r[1] - r[0]));
  const vs = VS30[soil];
  if (!vs) return { s: at(sRange, 0), tp: at(TP[soil], 0), tl: at(TL[soil], 0), interpolated: false };
  if (vs30 === undefined) return { s: at(sRange, 1), tp: at(TP[soil], 1), tl: at(TL[soil], 1), interpolated: false };
  const [stiff, soft] = vs;
  if (!(vs30 <= stiff + 1e-9 && vs30 >= soft - 1e-9)) return 'vs30Range';
  const t = (stiff - vs30) / (stiff - soft);
  return { s: at(sRange, t), tp: at(TP[soil], t), tl: at(TL[soil], t), interpolated: true };
}

/** Table 6 as 18.3 and 34.1 read it for the static analysis: C = 2.5 up to TP. */
export function staticC(t: number, tp: number, tl: number): number {
  if (t <= tp) return 2.5;
  if (t < tl) return (2.5 * tp) / t;
  return (2.5 * tp * tl) / (t * t);
}

/** 34.2. */
export const MIN_C_OVER_R = 0.11;

/** 36.1: T = hn / CT. */
export const CT: Readonly<Record<PeriodStructure, number>> = { frames: 35, framesWithCores: 45, walls: 60 };

/** 35.2: k = 1 up to 0.5 s, 0.75 + 0.5 T beyond, at most 2. */
export const distributionK = (t: number): number => (t <= 0.5 ? 1 : Math.min(2, 0.75 + 0.5 * t));

/** 35.1: Fi = αi V, αi = Pi hi^k / Σ Pj hj^k. */
export function storeyForces(levels: ReadonlyArray<{ h: number; w: number }>, v: number, k: number): number[] {
  const sum = levels.reduce((s, l) => s + l.w * l.h ** k, 0);
  return levels.map((l) => (sum > 0 ? (v * l.w * l.h ** k) / sum : 0));
}

export type Material = 'steel' | 'concrete' | 'masonry';
export interface SystemRow { key: string; material: Material; r0: number; maxStoreys?: number; bearingWalls?: true }
/** Table 10, the systems the static method serves; timber's R0 is for allowable stresses and is not offered. */
export const SYSTEMS: readonly SystemRow[] = [
  { key: 'steelSmf', material: 'steel', r0: 8 },
  { key: 'steelImf', material: 'steel', r0: 5 },
  { key: 'steelOmf', material: 'steel', r0: 4 },
  { key: 'steelScbf', material: 'steel', r0: 7 },
  { key: 'steelOcbf', material: 'steel', r0: 4 },
  { key: 'steelEbf', material: 'steel', r0: 8 },
  { key: 'rcFrames', material: 'concrete', r0: 8 },
  { key: 'rcDual', material: 'concrete', r0: 7 },
  { key: 'rcWalls', material: 'concrete', r0: 6, bearingWalls: true },
  { key: 'rcEmdl', material: 'concrete', r0: 3.5, maxStoreys: 5, bearingWalls: true },
  { key: 'masonry', material: 'masonry', r0: 3, bearingWalls: true },
];
const SYSTEMS_2018: readonly SystemRow[] = SYSTEMS.map((s) => (s.key === 'rcEmdl' ? { ...s, ...EMDL_2018 } : s));
export const systemsOf = (edition: SeismicEdition): readonly SystemRow[] => (edition === '2018' ? SYSTEMS_2018 : SYSTEMS);
export const findSystem = (key: string | undefined, edition: SeismicEdition = '2026') => systemsOf(edition).find((s) => s.key === key);

const ESSENTIAL = new Set(['steelScbf', 'steelEbf', 'rcDual', 'rcWalls', 'masonry']);
const IMPORTANT = new Set(['steelSmf', 'steelImf', 'steelScbf', 'steelOcbf', 'steelEbf', 'rcFrames', 'rcDual', 'rcWalls', 'masonry']);

/** Table 9 and the limit Table 8 sets on walls of limited ductility. */
export function systemRefusal(s: SystemRow, category: Category, zone: Zone, storeys: number, edition: SeismicEdition = '2026'): 'isolation' | 'category' | 'storeys' | null {
  if (category === 'A1' && zone >= 3) return 'isolation';
  const essential = (category === 'A1' && zone <= 2) || (category === 'A2' && zone >= 2);
  const important = category === 'B' && zone >= 2;
  if ((essential && !(edition === '2018' ? ESSENTIAL_2018 : ESSENTIAL).has(s.key)) || (important && !IMPORTANT.has(s.key))) return 'category';
  if (s.maxStoreys !== undefined && storeys > s.maxStoreys) return 'storeys';
  return null;
}

/** 33.2: the static method stands alone in zone 1, for regular buildings up to 30 m, and for bearing walls of concrete or masonry up to 15 m. */
export const STATIC_REGULAR_M = 30;
export const STATIC_WALLS_M = 15;
export function staticAllowed(zone: Zone, hn: number, systems: readonly SystemRow[], regular: boolean): boolean {
  if (zone === 1) return true;
  if (systems.every((s) => s.bearingWalls) && hn <= STATIC_WALLS_M + 1e-9) return true;
  return regular && hn <= STATIC_REGULAR_M + 1e-9;
}
