import type { Category, PeriodStructure, Soil } from './inputs';

const FA_COLUMNS = [0.067, 0.133, 0.2, 0.267, 0.333, 0.4] as const;
const FV_COLUMNS = [0.053, 0.107, 0.16, 0.213, 0.267, 0.32] as const;
type Mapped = Exclude<Soil, 'S5'>;
/** Table 3. */
export const FA: Readonly<Record<Mapped, readonly number[]>> = {
  S0: [0.8, 0.8, 0.8, 0.8, 0.8, 0.8],
  S1: [0.9, 0.9, 0.9, 0.9, 0.9, 0.9],
  S2: [1.3, 1.3, 1.2, 1.1, 1.1, 1.1],
  S3: [1.6, 1.4, 1.2, 1.1, 1.1, 1.1],
  S4: [2.4, 1.7, 1.3, 1.2, 1.2, 1.2],
};
/** Table 4. */
export const FV: Readonly<Record<Mapped, readonly number[]>> = {
  S0: [0.64, 0.7, 0.8, 0.8, 0.8, 0.8],
  S1: [0.64, 0.7, 0.8, 0.8, 0.8, 0.8],
  S2: [1.2, 1.3, 1.5, 1.5, 1.5, 1.4],
  S3: [2.0, 2.0, 2.0, 1.9, 1.8, 1.7],
  S4: [3.5, 3.0, 2.8, 2.4, 2.4, 2.4],
};

/** Linear between columns and constant beyond the first and last. */
export function interpolate(columns: readonly number[], row: readonly number[], x: number): number {
  if (x <= columns[0]!) return row[0]!;
  if (x >= columns.at(-1)!) return row.at(-1)!;
  const k = columns.findIndex((c) => x <= c);
  return row[k - 1]! + ((row[k]! - row[k - 1]!) * (x - columns[k - 1]!)) / (columns[k]! - columns[k - 1]!);
}

export interface BoSpectrum { s0: number; fa: number; fv: number; t0: number; ts: number; tl: number }
/** Tables 3, 4 and 12; soil S5 asks for a study of its own. */
export function boSpectrum(soil: Soil, s0: number): BoSpectrum | 'soilStudy' {
  if (soil === 'S5') return 'soilStudy';
  const fa = interpolate(FA_COLUMNS, FA[soil], s0), fv = interpolate(FV_COLUMNS, FV[soil], s0);
  return { s0, fa, fv, t0: (0.15 * fv) / fa, ts: (0.5 * fv) / fa, tl: (4 * fv) / fa };
}

/** Table 11, the elastic spectrum Sae, g. */
export function elasticSa(t: number, s: BoSpectrum): number {
  if (t < s.t0) return s.fa * s.s0 * (1 + (1.5 * t) / s.t0);
  if (t <= s.ts) return 2.5 * s.fa * s.s0;
  return (1.25 * s.fv * s.s0 * (t <= s.tl ? 1 : s.tl / t)) / t;
}

/** Table 5; type I is left to the designer, who takes at least 1 here. */
export const IMPORTANCE: Readonly<Record<Category, number>> = { I: 1, II: 1, III: 1.3, IV: 1.5 };

export const MIN_FACTOR = 0.11;
export const MIN_CS = 0.01;
export const HIGH_S0 = 0.32;

export interface Coefficient { cs: number; governs: 'plateau' | 'period' | 'minimum' }
/** Article 22 § III, with τ of Article 7 multiplying S0 as Eq. (5) has it in the design spectrum. */
export function seismicCoefficient(i: { spectrum: BoSpectrum; t: number; r: number; ie: number; tau: number }): Coefficient {
  const { spectrum: s, t, r, ie, tau } = i;
  const s0 = s.s0 * tau, reduction = r / ie;
  const plateau = (2.5 * s.fa * s0) / reduction;
  const byPeriod = (1.25 * s.fv * s0 * (t <= s.tl ? 1 : s.tl / t)) / (t * reduction);
  const upper = Math.min(plateau, byPeriod);
  const lower = Math.max(MIN_FACTOR * s.fa * s0 * ie, MIN_CS, s.s0 > HIGH_S0 ? (15 * s0) / (16 * reduction) : 0);
  if (upper < lower) return { cs: lower, governs: 'minimum' };
  return { cs: upper, governs: plateau <= byPeriod ? 'plateau' : 'period' };
}

/** Table 14. */
export const PERIOD: Readonly<Record<PeriodStructure, { ct: number; x: number }>> = {
  steelFrames: { ct: 0.0724, x: 0.8 },
  concreteFrames: { ct: 0.0466, x: 0.9 },
  bracedFrames: { ct: 0.0731, x: 0.75 },
  other: { ct: 0.0488, x: 0.75 },
};

/** Article 22 § VI: k = 1 up to 0.5 s, 2 from 2.5 s, linear between. */
export const distributionK = (t: number): number => Math.min(2, Math.max(1, 1 + (t - 0.5) / 2));

export type DesignCategory = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
const step = (x: number, limits: readonly number[]) => limits.filter((l) => x >= l - 1e-12).length;
/** Tables 6 and 7, the worse of the two; where a cell prints two categories, the higher. */
export function designCategory(s: BoSpectrum, type: Category): DesignCategory {
  if (s.s0 >= 0.33 - 1e-12) return type === 'IV' ? 'F' : 'E';
  const row = Math.max(step(s.fa * s.s0, [0.067, 0.133, 0.2]), step(s.fv * s.s0, [0.054, 0.106, 0.16]));
  return (type === 'IV' ? (['A', 'C', 'D', 'D'] as const) : (['A', 'B', 'C', 'D'] as const))[row]!;
}

export interface SystemRow { key: string; label: string; material: 'concrete' | 'steel' | 'coldFormed' | 'masonry'; r: number; cd: number; drift: number; maxHeightM?: number; maxStoreys?: number }
/** Table 8 and Article 11; timber's R is for allowable stresses and is not offered. */
export const SYSTEMS: readonly SystemRow[] = [
  { key: 'rcSmf', label: 'loads.bo.seismic.system.rcSmf', material: 'concrete', r: 8, cd: 5.5, drift: 0.012 },
  { key: 'rcImf', label: 'loads.bo.seismic.system.rcImf', material: 'concrete', r: 5, cd: 4.5, drift: 0.011 },
  { key: 'rcOmf', label: 'loads.bo.seismic.system.rcOmf', material: 'concrete', r: 3, cd: 2.5, drift: 0.01 },
  { key: 'rcFlatSlab', label: 'loads.bo.seismic.system.rcFlatSlab', material: 'concrete', r: 2.5, cd: 1.8, drift: 0.007, maxHeightM: 30 },
  { key: 'rcFlatSlabWalls', label: 'loads.bo.seismic.system.rcFlatSlabWalls', material: 'concrete', r: 4, cd: 3.6, drift: 0.008, maxHeightM: 30 },
  { key: 'rcWalls', label: 'loads.bo.seismic.system.rcWalls', material: 'concrete', r: 6, cd: 5, drift: 0.009 },
  { key: 'rcOrdinaryWalls', label: 'loads.bo.seismic.system.rcOrdinaryWalls', material: 'concrete', r: 5, cd: 4.5, drift: 0.008 },
  { key: 'rcDualSpecial', label: 'loads.bo.seismic.system.rcDualSpecial', material: 'concrete', r: 7, cd: 5.5, drift: 0.01 },
  { key: 'rcDualCoupled', label: 'loads.bo.seismic.system.rcDualCoupled', material: 'concrete', r: 8, cd: 8, drift: 0.01 },
  { key: 'rcDualSmfOrdinary', label: 'loads.bo.seismic.system.rcDualSmfOrdinary', material: 'concrete', r: 6, cd: 5, drift: 0.009 },
  { key: 'rcDualImfSpecial', label: 'loads.bo.seismic.system.rcDualImfSpecial', material: 'concrete', r: 6.5, cd: 5, drift: 0.009 },
  { key: 'rcDualImfOrdinary', label: 'loads.bo.seismic.system.rcDualImfOrdinary', material: 'concrete', r: 5.5, cd: 4.5, drift: 0.008 },
  { key: 'rcDualOmfOrdinary', label: 'loads.bo.seismic.system.rcDualOmfOrdinary', material: 'concrete', r: 4.5, cd: 4, drift: 0.007 },
  { key: 'rcLimitedWalls', label: 'loads.bo.seismic.system.rcLimitedWalls', material: 'concrete', r: 4, cd: 3.6, drift: 0.006, maxStoreys: 8 },
  { key: 'steelSmf', label: 'loads.pe.seismic.system.steelSmf', material: 'steel', r: 8, cd: 5.5, drift: 0.01 },
  { key: 'steelImf', label: 'loads.pe.seismic.system.steelImf', material: 'steel', r: 4.5, cd: 4, drift: 0.009 },
  { key: 'steelOmf', label: 'loads.pe.seismic.system.steelOmf', material: 'steel', r: 3.5, cd: 3, drift: 0.008 },
  { key: 'steelScbf', label: 'loads.pe.seismic.system.steelScbf', material: 'steel', r: 6, cd: 5, drift: 0.009 },
  { key: 'steelOcbf', label: 'loads.pe.seismic.system.steelOcbf', material: 'steel', r: 3.25, cd: 3.25, drift: 0.008 },
  { key: 'steelEbf', label: 'loads.pe.seismic.system.steelEbf', material: 'steel', r: 8, cd: 4, drift: 0.01 },
  { key: 'coldFormed', label: 'loads.bo.seismic.system.coldFormed', material: 'coldFormed', r: 3, cd: 2.5, drift: 0.007 },
  { key: 'masonry', label: 'loads.pe.seismic.system.masonry', material: 'masonry', r: 3, cd: 2.5, drift: 0.004 },
];
export const findSystem = (key: string | undefined) => SYSTEMS.find((s) => s.key === key);

export const STATIC_S0 = 0.1;
export const STATIC_HEIGHT_M = 30;
/** Article 22 § I. */
export const staticAllowed = (s0: number, hn: number, regular: boolean): boolean =>
  s0 <= STATIC_S0 + 1e-12 || (regular && hn <= STATIC_HEIGHT_M + 1e-9);
