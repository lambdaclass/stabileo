import type { ImportanceClass, PeriodStructure, SeismicZone, SoilType } from './inputs';
import towns from './is-seismic-towns.json';

/** Annex E: towns of more than three lakh people and their seismic zone. */
export const TOWN_ZONE: Readonly<Record<string, SeismicZone>> = towns as Record<string, SeismicZone>;
export const TOWNS: readonly string[] = Object.keys(TOWN_ZONE);
export const townZone = (name: string | undefined): SeismicZone | undefined => (name !== undefined && Object.hasOwn(TOWN_ZONE, name) ? TOWN_ZONE[name] : undefined);

/** Table 3. */
export const ZONE_FACTOR: Readonly<Record<SeismicZone, number>> = { II: 0.1, III: 0.16, IV: 0.24, V: 0.36 };
/** Table 7, (VB)min as a share of W. */
export const MIN_SHARE: Readonly<Record<SeismicZone, number>> = { II: 0.007, III: 0.011, IV: 0.016, V: 0.024 };
/** Table 8 (Amendment No. 2 reads educational buildings for schools). */
export const IMPORTANCE: Readonly<Record<ImportanceClass, number>> = { critical: 1.5, crowded: 1.2, other: 1 };

/** 6.4.2 (a), the equivalent static method: plateau to Tc, Sa/g = k/T to 4 s, constant beyond. */
const SOIL: Readonly<Record<SoilType, { tc: number; k: number; tail: number }>> = {
  I: { tc: 0.4, k: 1, tail: 0.25 },
  II: { tc: 0.55, k: 1.36, tail: 0.34 },
  III: { tc: 0.67, k: 1.67, tail: 0.42 },
};
export function saOverG(soil: SoilType, t: number): number {
  const s = SOIL[soil];
  if (t < s.tc) return 2.5;
  if (t <= 4) return s.k / t;
  return s.tail;
}
export const cornerPeriod = (soil: SoilType): number => SOIL[soil].tc;

/** 6.4.2: Ah = (Z/2) (Sa/g) / (R/I). */
export const ah = (z: number, sa: number, r: number, i: number): number => ((z / 2) * sa * i) / r;

export interface SystemRow { key: string; row: string; r: number; ductileOnly: boolean }
/**
 * Table 9. Systems its note 1 marks (as Amendment No. 2 extends the note to every structure, and to
 * ordinary braced frames) are not allowed in zones III, IV and V.
 */
export const SYSTEMS: readonly SystemRow[] = [
  { key: 'rcOmrf', row: 'i) a)', r: 3, ductileOnly: true },
  { key: 'rcSmrf', row: 'i) b)', r: 5, ductileOnly: false },
  { key: 'steelOmrf', row: 'i) c)', r: 3, ductileOnly: true },
  { key: 'steelSmrf', row: 'i) d)', r: 5, ductileOnly: false },
  { key: 'obf', row: 'ii) a)', r: 4, ductileOnly: true },
  { key: 'sbfConcentric', row: 'ii) b)', r: 4.5, ductileOnly: false },
  { key: 'sbfEccentric', row: 'ii) c)', r: 5, ductileOnly: false },
  { key: 'urm', row: 'iii) a) 1)', r: 1.5, ductileOnly: true },
  { key: 'urmBands', row: 'iii) a) 2)', r: 2, ductileOnly: false },
  { key: 'urmBandsBars', row: 'iii) a) 3)', r: 2.5, ductileOnly: false },
  { key: 'reinforcedMasonry', row: 'iii) a) 4)', r: 3, ductileOnly: false },
  { key: 'confinedMasonry', row: 'iii) a) 5)', r: 3, ductileOnly: false },
  { key: 'rcWallOrdinary', row: 'iii) b)', r: 3, ductileOnly: true },
  { key: 'rcWallDuctile', row: 'iii) c)', r: 4, ductileOnly: false },
  { key: 'dualOrdinaryOmrf', row: 'iv) a)', r: 3, ductileOnly: true },
  { key: 'dualOrdinarySmrf', row: 'iv) b)', r: 4, ductileOnly: true },
  { key: 'dualDuctileOmrf', row: 'iv) c)', r: 4, ductileOnly: true },
  { key: 'dualDuctileSmrf', row: 'iv) d)', r: 5, ductileOnly: false },
  { key: 'flatSlabWall', row: 'v)', r: 3, ductileOnly: false },
];
export const findSystem = (key: string | undefined) => SYSTEMS.find((s) => s.key === key);

/** 7.6.2 (a): bare moment frames, Ta = k h^0.75. */
export const FRAME_K: Readonly<Record<Exclude<PeriodStructure, 'other'>, number>> = { rcMrf: 0.075, compositeMrf: 0.08, steelMrf: 0.085 };

/**
 * 7.6.2 (a) for bare moment frames, (c) for all others. Walls take (c) too: 7.6.2.1 (Amendment No. 2)
 * keeps the walls' own formula (b) from falling below it, so (c) is the shorter, safer period.
 */
export function approximatePeriod(structure: PeriodStructure, h: number, d: number): number {
  if (structure !== 'other') return FRAME_K[structure] * h ** 0.75;
  return d > 0 ? (0.09 * h) / Math.sqrt(d) : Number.NaN;
}

/** 7.6.3 (a): Qi = VB Wi hi² / Σ Wj hj². */
export function storeyForces(levels: ReadonlyArray<{ h: number; w: number }>, vb: number): number[] {
  const sum = levels.reduce((s, l) => s + l.w * l.h * l.h, 0);
  return levels.map((l) => (sum > 0 ? (vb * l.w * l.h * l.h) / sum : 0));
}

/** Table 10: 25 % of imposed floor loads up to 3.0 kN/m², 50 % above. */
export const imposedShare = (q: number): number => (q > 3 + 1e-9 ? 0.5 : 0.25);

/** 7.6 and 7.7.1: the equivalent static method stands alone only for regular buildings under 15 m in zone II. */
export const STATIC_HEIGHT = 15;
