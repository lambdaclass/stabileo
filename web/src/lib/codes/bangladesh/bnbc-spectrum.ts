import { ZONES, type OccupancyCategory, type PeriodStructure, type SeismicZone, type SiteClass } from './inputs';

/** Sec 2.5.4.2 and Table 6.2.14. */
export const ZONE_Z: Readonly<Record<SeismicZone, number>> = { 1: 0.12, 2: 0.2, 3: 0.28, 4: 0.36 };
export const zoneOf = (z: number): SeismicZone | undefined => ZONES.find((k) => Math.abs(ZONE_Z[k] - z) < 1e-9);

export type SpectrumSite = Exclude<SiteClass, 'S1' | 'S2'>;
/** Table 6.2.16. S1 and S2 need a site-specific study. */
export const SITE: Readonly<Record<SpectrumSite, { s: number; tb: number; tc: number; td: number }>> = {
  SA: { s: 1.0, tb: 0.15, tc: 0.4, td: 2.0 },
  SB: { s: 1.2, tb: 0.15, tc: 0.5, td: 2.0 },
  SC: { s: 1.15, tb: 0.2, tc: 0.6, td: 2.0 },
  SD: { s: 1.35, tb: 0.2, tc: 0.8, td: 2.0 },
  SE: { s: 1.4, tb: 0.15, tc: 0.5, td: 2.0 },
};
export const isSpectrumSite = (s: SiteClass): s is SpectrumSite => s in SITE;

/** Table 6.2.17. */
export const IMPORTANCE: Readonly<Record<OccupancyCategory, number>> = { I: 1, II: 1, III: 1.25, IV: 1.5 };

/** Eq. 6.2.36: η = √(10/(5 + ξ)), not below 0.55. */
export const eta = (dampingPercent: number): number => Math.max(0.55, Math.sqrt(10 / (5 + dampingPercent)));

/** Eqs. 6.2.35a to d, the normalized acceleration response spectrum; beyond 4 s the code gives none. */
export function normalizedSpectrum(t: number, site: SpectrumSite, n = 1): number {
  const { s, tb, tc, td } = SITE[site];
  if (t <= tb) return s * (1 + (t / tb) * (2.5 * n - 1));
  if (t <= tc) return 2.5 * s * n;
  if (t <= td) return 2.5 * s * n * (tc / t);
  return 2.5 * s * n * ((tc * td) / (t * t));
}
export const SPECTRUM_END_S = 4;

/** Sec 2.5.4.3: β, the lower bound's coefficient. */
export const BETA = 0.11;

/** Eq. 6.2.34: Sa = (2/3)(Z I/R) Cs with I/R at most 1, and not below 0.67 β Z I S. */
export function designAcceleration(z: number, i: number, r: number, cs: number, s: number): { sa: number; raised: boolean } {
  const raw = (2 / 3) * z * Math.min(i / r, 1) * cs;
  const floor = 0.67 * BETA * z * i * s;
  return raw < floor ? { sa: floor, raised: true } : { sa: raw, raised: false };
}

/** Table 6.2.20 for Eq. 6.2.38, T = Ct hn^m. */
export const PERIOD: Readonly<Record<PeriodStructure, { ct: number; m: number }>> = {
  concreteFrames: { ct: 0.0466, m: 0.9 },
  steelFrames: { ct: 0.0724, m: 0.8 },
  steelEbf: { ct: 0.0731, m: 0.75 },
  other: { ct: 0.0488, m: 0.75 },
};
export const period = (hn: number, structure: PeriodStructure): number => PERIOD[structure].ct * hn ** PERIOD[structure].m;

/** Sec 2.5.7.4: k = 1 up to 0.5 s, 2 from 2.5 s, linear between. */
export const distributionK = (t: number): number => (t <= 0.5 ? 1 : t >= 2.5 ? 2 : 1 + (t - 0.5) / 2);

/** Eq. 6.2.41. */
export function storeyForces(levels: ReadonlyArray<{ h: number; w: number }>, v: number, k: number): number[] {
  const sum = levels.reduce((acc, l) => acc + l.w * l.h ** k, 0);
  return levels.map((l) => (sum > 0 ? (v * l.w * l.h ** k) / sum : 0));
}

export type Sdc = 'B' | 'C' | 'D';
/** Table 6.2.18: rows by site class, zones 1 to 4 for categories I to III, then for category IV. */
const SDC_TABLE: Readonly<Record<SiteClass, readonly [Sdc[], Sdc[]]>> = {
  SA: [['B', 'C', 'C', 'D'], ['C', 'D', 'D', 'D']],
  SB: [['B', 'C', 'D', 'D'], ['C', 'D', 'D', 'D']],
  SC: [['B', 'C', 'D', 'D'], ['C', 'D', 'D', 'D']],
  SD: [['C', 'D', 'D', 'D'], ['D', 'D', 'D', 'D']],
  SE: [['D', 'D', 'D', 'D'], ['D', 'D', 'D', 'D']],
  S1: [['D', 'D', 'D', 'D'], ['D', 'D', 'D', 'D']],
  S2: [['D', 'D', 'D', 'D'], ['D', 'D', 'D', 'D']],
};
export const seismicDesignCategory = (zone: SeismicZone, site: SiteClass, category: OccupancyCategory): Sdc =>
  SDC_TABLE[site][category === 'IV' ? 1 : 0][zone - 1]!;

export type Material = 'concrete' | 'steel' | 'masonry';
/** A height limit of Table 6.2.19, m: Infinity where NL, null where NP. */
type Limit = number | null;
export interface SystemRow { key: string; group: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G'; material: Material; r: number; omega0: number; cd: number; limits: Readonly<Record<Sdc, Limit>> }
const NL = Infinity, NP = null;
const row = (key: string, material: Material, r: number, omega0: number, cd: number, b: Limit, c: Limit, d: Limit): SystemRow =>
  ({ key, group: key[0] as SystemRow['group'], material, r, omega0, cd, limits: { B: b, C: c, D: d } });

/** Table 6.2.19. */
export const SYSTEMS: readonly SystemRow[] = [
  row('A1', 'concrete', 5, 2.5, 5, NL, NL, 50),
  row('A2', 'concrete', 4, 2.5, 4, NL, NL, NP),
  row('A3', 'masonry', 2, 2.5, 1.75, NL, 50, NP),
  row('A4', 'masonry', 1.5, 2.5, 1.25, 18, NP, NP),
  row('B1', 'steel', 8, 2, 4, NL, NL, 50),
  row('B2', 'steel', 7, 2, 4, NL, NL, 50),
  row('B3', 'steel', 6, 2, 5, NL, NL, 50),
  row('B4', 'steel', 3.25, 2, 3.25, NL, NL, 11),
  row('B5', 'concrete', 6, 2.5, 5, NL, NL, 50),
  row('B6', 'concrete', 5, 2.5, 4.25, NL, NL, NP),
  row('B7', 'masonry', 2, 2.5, 2, NL, 50, NP),
  row('B8', 'masonry', 1.5, 2.5, 1.25, 18, NP, NP),
  row('C1', 'steel', 8, 3, 5.5, NL, NL, NL),
  row('C2', 'steel', 4.5, 3, 4, NL, NL, 35),
  row('C3', 'steel', 3.5, 3, 3, NL, NL, NP),
  row('C4', 'concrete', 8, 3, 5.5, NL, NL, NL),
  row('C5', 'concrete', 5, 3, 4.5, NL, NL, NP),
  row('C6', 'concrete', 3, 3, 2.5, NL, NP, NP),
  row('D1', 'steel', 8, 2.5, 4, NL, NL, NL),
  row('D2', 'steel', 7, 2.5, 5.5, NL, NL, NL),
  row('D3', 'concrete', 7, 2.5, 5.5, NL, NL, NL),
  row('D4', 'concrete', 6, 2.5, 5, NL, NL, NP),
  row('E1', 'steel', 6, 2.5, 5, NL, NL, 11),
  row('E2', 'concrete', 6.5, 2.5, 5, NL, NL, 50),
  row('E3', 'masonry', 3, 3, 3, NL, 50, NP),
  row('E4', 'concrete', 5.5, 2.5, 4.5, NL, NL, NP),
  row('F', 'concrete', 4.5, 2.5, 4, NL, NP, NP),
  row('G', 'steel', 3, 3, 3, NL, NL, NP),
];
export const findSystem = (key: string | undefined) => SYSTEMS.find((s) => s.key === key);

/** Whether Table 6.2.19 lets the system stand in the category at that height. */
export function systemRefusal(s: SystemRow, sdc: Sdc, hn: number): 'notPermitted' | 'height' | null {
  const limit = s.limits[sdc];
  if (limit === null) return 'notPermitted';
  return hn > limit + 1e-9 ? 'height' : null;
}

/** Sec 2.5.6: the static method stands for a period below both 4 TC and 2 s (and no vertical irregularity, which the plan cannot see). */
export const staticAllowed = (t: number, site: SpectrumSite): boolean => t < 4 * SITE[site].tc && t < 2;

/** Sec 2.5.13.2: Ev = 0.50 ah D with ah = (2/3) Z S, so the dead load's factor moves by Z S/3. */
export const verticalFactor = (z: number, s: number): number => 0.5 * (2 / 3) * z * s;

/** Sec 2.5.7.3: 25 % of a live load up to 3 kN/m², 50 % above. */
export const liveShare = (loKNm2: number): number => (loKNm2 <= 3 + 1e-9 ? 0.25 : 0.5);
