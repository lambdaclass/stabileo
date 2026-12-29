import type { Category, Site, Zone } from './inputs';

/** Table 3, Ar in g: 1,4 times A0. */
export const ZONE_AR: Readonly<Record<Zone, number>> = { 1: 0.28, 2: 0.42, 3: 0.56 };
/** 4.3.2. */
export const IMPORTANCE: Readonly<Record<Category, number>> = { I: 0.8, II: 1.0, III: 1.2, IV: 1.2 };

export interface SiteRow { s: number; r: number; t0: number; p: number; q: number; t1: number; vertical: number }
/** Table 6, and the vertical coefficient of 5.7.1 over I Ar S/g. */
export const SITE: Readonly<Record<Exclude<Site, 'F'>, SiteRow>> = {
  A: { s: 0.9, r: 4.5, t0: 0.15, p: 1.85, q: 3, t1: 0.15, vertical: 1.2 },
  B: { s: 1.0, r: 4.5, t0: 0.3, p: 1.6, q: 3, t1: 0.27, vertical: 1.2 },
  C: { s: 1.05, r: 4.5, t0: 0.4, p: 1.5, q: 3, t1: 0.35, vertical: 1.2 },
  D: { s: 1.0, r: 3.5, t0: 0.6, p: 1, q: 2.5, t1: 0.41, vertical: 1.1 },
  E: { s: 1.0, r: 3, t0: 1.2, p: 1, q: 2.7, t1: 0.79, vertical: 1 },
};

export type Joints = 'welded' | 'bolted';
export const JOINTS: readonly Joints[] = ['welded', 'bolted'];
const JOINT_DAMPING: Readonly<Record<Joints, number>> = { welded: 0.02, bolted: 0.03 };

export interface SystemRow { key: string; r: number; damping: number | 'joints'; oneStorey?: true }
const row = (key: string, r: number, damping: SystemRow['damping'], oneStorey?: true): SystemRow => ({ key, r, damping, ...(oneStorey ? { oneStorey } : {}) });
/** Table 7, the systems a plan by levels can stand for: no chimneys, ground tanks, ducts, cabinets nor cooling towers. */
export const SYSTEMS: readonly SystemRow[] = [
  row('steelMomentDuctile', 5, 'joints'),
  row('steelMoment', 3, 'joints'),
  row('steelBracedDuctile', 5, 'joints'),
  row('steelBraced', 3, 'joints'),
  row('steelShedRoofBraced', 5, 'joints', true),
  row('steelShed', 3, 'joints', true),
  row('steelLightShed', 4, 'joints', true),
  row('rcFramesIsolated', 5, 0.05),
  row('rcFramesInfilled', 3, 0.05),
  row('rcWalls', 5, 0.05),
  row('rcShedRoofBraced', 5, 0.05, true),
  row('rcShed', 3, 0.05, true),
  row('precastWetInfilled', 3, 0.05),
  row('precastWetIsolated', 5, 0.03),
  row('precastDryBolted', 3, 0.03),
  row('precastDryWelded', 3, 0.02),
  row('precastCantilever', 3, 0.02),
  row('precastBraced', 4, 0.03),
  row('masonryGrouted', 4, 0.05),
  row('masonryPartial', 3, 0.05),
  row('masonryConfined', 4, 0.05),
  row('siloOnColumns', 4, 'joints'),
  row('processTower', 3, 0.03),
  row('rack', 2, 0.03),
  row('rackDuctile', 4, 0.03),
  row('timberPlatform', 4, 0.05),
  row('timberGlulamFrames', 2.5, 0.03),
  row('timberBracedDuctile', 3.5, 0.03),
  row('timberBracedSemiDuctile', 2.5, 0.03),
  row('timberBracedBrittle', 1, 0.03),
  row('invertedPendulum', 2, 0.03),
  row('determinate', 2, 0.03),
  row('elastic', 1, 0.03),
  row('other', 1.5, 0.02),
];
export const findIndustrialSystem = (key: string): SystemRow | undefined => SYSTEMS.find((s) => s.key === key);
export const dampingOf = (s: SystemRow, joints: Joints): number => (s.damping === 'joints' ? JOINT_DAMPING[joints] : s.damping);

/** 5.4.2: the reference spectra are given at 5 %. */
export const dampingFactor = (damping: number): number => Math.pow(0.05 / damping, 0.4);

/** Eq. 3 over Ar S. */
export const amplification = (t: number, site: SiteRow): number => (1 + site.r * Math.pow(t / site.t0, site.p)) / (1 + Math.pow(t / site.t0, site.q));

/** Eq. 1b. */
export function reduction(r: number, t: number, site: SiteRow): number {
  if (r === 1) return 1;
  const limit = 0.16 * r * site.t1;
  return t >= limit ? r : 1.5 + (r - 1.5) * (t / limit);
}

/** 5.13 leaves out the systems designed with R of 2 or less. */
export const CAPPED_ABOVE_R = 2;
export const MIN_SHARE = 0.25;
export type Governs = 'period' | 'peak' | 'maximum' | 'minimum';
export interface Coefficient { c: number; raw: number; rStar: number | null; min: number; max: number | null; governs: Governs }

const PEAK_STEP_S = 0.005, PEAK_LAST_S = 3;
const ordinate = (i: { r: number; site: SiteRow }, t: number): number => amplification(t, i.site) / reduction(i.r, t, i.site);

/** The highest ordinate of the design spectrum over Ar S: what no period of the structure exceeds. */
export function peakOrdinate(i: { r: number; site: SiteRow }): number {
  let peak = 0;
  for (let k = 0; k * PEAK_STEP_S <= PEAK_LAST_S; k++) peak = Math.max(peak, ordinate(i, k * PEAK_STEP_S));
  return peak;
}

/** 5.5.1 between 5.12 and 5.13, Q0/P with I; without T* the peak of the spectrum stands for it. */
export function industrialCoefficient(i: { r: number; damping: number; site: SiteRow; ar: number; importance: number; t?: number; uncapped?: boolean }): Coefficient {
  const k = i.importance * i.ar * i.site.s, eta = dampingFactor(i.damping);
  const min = MIN_SHARE * k;
  const max = i.r > CAPPED_ABOVE_R && !i.uncapped ? (2.75 * k * eta) / (i.r + 1) : null;
  const raw = k * eta * (i.t === undefined ? peakOrdinate(i) : ordinate(i, i.t));
  const rStar = i.t === undefined ? null : reduction(i.r, i.t, i.site);
  if (max !== null && raw >= max) return { c: Math.max(max, min), raw, rStar, min, max, governs: max >= min ? 'maximum' : 'minimum' };
  if (raw <= min) return { c: min, raw, rStar, min, max, governs: 'minimum' };
  return { c: raw, raw, rStar, min, max, governs: i.t === undefined ? 'peak' : 'period' };
}

/** 5.7.1. */
export const verticalCoefficient = (i: { site: SiteRow; ar: number; importance: number }): number => i.site.vertical * i.importance * i.ar * i.site.s;

/** 5.2.2: categories I and II, up to 4 levels and 12 m. */
export const STATIC_LEVELS = 4;
export const STATIC_HEIGHT_M = 12;
export const staticAllowed = (i: { category: Category; levels: number; heightM: number }): boolean =>
  (i.category === 'I' || i.category === 'II') && i.levels <= STATIC_LEVELS && i.heightM <= STATIC_HEIGHT_M + 1e-9;
