import type { PeriodStructure, Soil, UseGroup } from './inputs';

export type HazardZone = 'low' | 'intermediate' | 'high';
type SiteSoil = Exclude<Soil, 'F'>;

/** A.2.3: low where Aa and Av are both 0.10 or less, high where either exceeds 0.20. */
export function hazardZone(aa: number, av: number): HazardZone {
  if (aa > 0.2 + 1e-9 || av > 0.2 + 1e-9) return 'high';
  if (aa > 0.1 + 1e-9 || av > 0.1 + 1e-9) return 'intermediate';
  return 'low';
}

const STEPS = [0.1, 0.2, 0.3, 0.4, 0.5];
/** Tabla A.2.4-3, by Aa ≤ 0.1, 0.2, 0.3, 0.4, ≥ 0.5. */
export const FA: Readonly<Record<SiteSoil, readonly number[]>> = {
  A: [0.8, 0.8, 0.8, 0.8, 0.8], B: [1, 1, 1, 1, 1], C: [1.2, 1.2, 1.1, 1, 1], D: [1.6, 1.4, 1.2, 1.1, 1], E: [2.5, 1.7, 1.2, 0.9, 0.9],
};
/** Tabla A.2.4-4, by Av ≤ 0.1, 0.2, 0.3, 0.4, ≥ 0.5. */
export const FV: Readonly<Record<SiteSoil, readonly number[]>> = {
  A: [0.8, 0.8, 0.8, 0.8, 0.8], B: [1, 1, 1, 1, 1], C: [1.7, 1.6, 1.5, 1.4, 1.3], D: [2.4, 2, 1.8, 1.6, 1.5], E: [3.5, 3.2, 2.8, 2.4, 2.4],
};

/** A.2.4.5.5 and A.2.4.5.6: linear between the columns. */
export function interpolate(row: readonly number[], a: number): number {
  if (a <= STEPS[0]!) return row[0]!;
  if (a >= STEPS[STEPS.length - 1]!) return row[row.length - 1]!;
  const k = STEPS.findIndex((s) => a <= s + 1e-12);
  const t = (a - STEPS[k - 1]!) / (STEPS[k]! - STEPS[k - 1]!);
  return row[k - 1]! + t * (row[k]! - row[k - 1]!);
}

/** Tabla A.2.5-1. */
export const IMPORTANCE: Readonly<Record<UseGroup, number>> = { I: 1, II: 1.1, III: 1.25, IV: 1.5 };

export interface NsrSpectrum { aa: number; av: number; fa: number; fv: number; i: number; tc: number; tl: number; zone: HazardZone }

export function nsrSpectrum(aa: number, av: number, soil: SiteSoil, group: UseGroup): NsrSpectrum {
  const fa = interpolate(FA[soil], aa), fv = interpolate(FV[soil], av);
  return { aa, av, fa, fv, i: IMPORTANCE[group], tc: (0.48 * av * fv) / (aa * fa), tl: 2.4 * fv, zone: hazardZone(aa, av) };
}

/** A.2.6.1: 2.5 Aa Fa I up to TC, 1.2 Av Fv I / T up to TL, 1.2 Av Fv TL I / T² beyond. */
export function sa(s: NsrSpectrum, t: number): number {
  if (t <= s.tc) return 2.5 * s.aa * s.fa * s.i;
  if (t <= s.tl) return (1.2 * s.av * s.fv * s.i) / t;
  return (1.2 * s.av * s.fv * s.tl * s.i) / (t * t);
}

/** Tabla A.4.2-1. */
export const PERIOD: Readonly<Record<PeriodStructure, { ct: number; alpha: number }>> = {
  rcFrame: { ct: 0.047, alpha: 0.9 }, steelFrame: { ct: 0.072, alpha: 0.8 }, steelEbf: { ct: 0.073, alpha: 0.75 }, other: { ct: 0.049, alpha: 0.75 },
};

/** Ec. A.4.2-2: Cu = 1.75 − 1.2 Av Fv, not below 1.2. */
export const cu = (s: NsrSpectrum): number => Math.max(1.2, 1.75 - 1.2 * s.av * s.fv);

/** Per zone: false where the system is not allowed, null where it has no height limit, else the limit in metres. */
type Limit = false | null | number;
export interface SystemRow { key: string; table: string; r0: number; low: Limit; intermediate: Limit; high: Limit; groupI?: true; highStoreys?: number }

/** Tablas A.3-1 to A.3-4, the systems the generator offers. */
export const SYSTEMS: readonly SystemRow[] = [
  { key: 'rcFrameDES', table: 'A.3-3', r0: 7, low: null, intermediate: null, high: null },
  { key: 'rcFrameDMO', table: 'A.3-3', r0: 5, low: null, intermediate: null, high: false },
  { key: 'rcFrameDMI', table: 'A.3-3', r0: 2.5, low: null, intermediate: false, high: false },
  { key: 'steelFrameDES', table: 'A.3-3', r0: 7, low: null, intermediate: null, high: null },
  { key: 'steelFrameDMO', table: 'A.3-3', r0: 5, low: null, intermediate: null, high: false },
  { key: 'steelFrameDMI', table: 'A.3-3', r0: 3, low: null, intermediate: false, high: false },
  { key: 'slabColumnDMO', table: 'A.3-3', r0: 2.5, low: 21, intermediate: 15, high: false },
  { key: 'slabColumnDMI', table: 'A.3-3', r0: 1.5, low: 15, intermediate: false, high: false },
  { key: 'rcWallDES', table: 'A.3-1', r0: 5, low: null, intermediate: null, high: 50 },
  { key: 'rcWallDMO', table: 'A.3-1', r0: 4, low: null, intermediate: 50, high: false },
  { key: 'rcWallDMI', table: 'A.3-1', r0: 2.5, low: 50, intermediate: false, high: false },
  { key: 'masonryConfined', table: 'A.3-1', r0: 2, low: 18, intermediate: 12, high: null, groupI: true, highStoreys: 2 },
  { key: 'steelCbfDES', table: 'A.3-1', r0: 5, low: null, intermediate: 30, high: 24 },
  { key: 'rcWallFrameDES', table: 'A.3-2', r0: 7, low: null, intermediate: null, high: 72 },
  { key: 'rcWallFrameDMO', table: 'A.3-2', r0: 5, low: null, intermediate: 72, high: false },
  { key: 'rcWallFrameDMI', table: 'A.3-2', r0: 2.5, low: 72, intermediate: false, high: false },
  { key: 'steelEbfDES', table: 'A.3-2', r0: 7, low: null, intermediate: 60, high: 45 },
  { key: 'dualRcDES', table: 'A.3-4', r0: 8, low: null, intermediate: null, high: null },
  { key: 'dualRcDMO', table: 'A.3-4', r0: 6, low: null, intermediate: null, high: false },
];
export const findSystem = (key: string | undefined) => SYSTEMS.find((s) => s.key === key);

export function systemRefusal(s: SystemRow, zone: HazardZone, group: UseGroup, hn: number, storeys: number): 'zone' | 'height' | 'group' | 'storeys' | null {
  const limit = s[zone];
  if (limit === false) return 'zone';
  if (s.groupI && group !== 'I') return 'group';
  if (zone === 'high' && s.highStoreys !== undefined && storeys > s.highStoreys) return 'storeys';
  if (limit !== null && hn > limit + 1e-9) return 'height';
  return null;
}

/** A.4.3.2: k = 1 up to 0.5 s, 0.75 + 0.5 T up to 2.5 s, 2 beyond. */
export function distributionK(t: number): number {
  return t <= 0.5 ? 1 : t <= 2.5 ? 0.75 + 0.5 * t : 2;
}

/** Ec. A.4.3-2 and A.4.3-3: Fx = Cvx Vs, Cvx = mx hx^k / Σ mi hi^k. */
export function storeyForces(levels: ReadonlyArray<{ h: number; w: number }>, v: number, k: number): number[] {
  const sum = levels.reduce((s, l) => s + l.w * l.h ** k, 0);
  return levels.map((l) => (sum > 0 ? (v * l.w * l.h ** k) / sum : 0));
}
