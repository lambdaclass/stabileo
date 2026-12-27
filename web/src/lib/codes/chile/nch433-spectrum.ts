import type { Category, Site, Zone } from './inputs';

/** Table 7, A0 in g. */
export const ZONE_A0: Readonly<Record<Zone, number>> = { 1: 0.2, 2: 0.3, 3: 0.4 };
/** Table 6. */
export const IMPORTANCE: Readonly<Record<Category, number>> = { I: 0.6, II: 1.0, III: 1.2, IV: 1.2 };

export interface SiteRow { s: number; t0: number; tPrime: number; n: number; p: number }
/** Table 8. */
export const SITE: Readonly<Record<Exclude<Site, 'F'>, SiteRow>> = {
  A: { s: 0.9, t0: 0.15, tPrime: 0.2, n: 1.0, p: 2.0 },
  B: { s: 1.0, t0: 0.3, tPrime: 0.35, n: 1.33, p: 1.5 },
  C: { s: 1.05, t0: 0.4, tPrime: 0.45, n: 1.4, p: 1.6 },
  D: { s: 1.2, t0: 0.75, tPrime: 0.85, n: 1.8, p: 1.0 },
  E: { s: 1.3, t0: 1.2, tPrime: 1.35, n: 1.8, p: 1.0 },
};

export interface SystemRow { key: string; r: number; r0: number | null; drift: number; maxLevels?: number; maxHeightM?: number }
const row = (key: string, r: number, r0: number | null, drift: number, limits: Pick<SystemRow, 'maxLevels' | 'maxHeightM'> = {}): SystemRow => ({ key, r, r0, drift, ...limits });
/** Table 5: R of the static analysis, R0 of the modal one, the storey drift and the limits of its notes h) to j). */
export const SYSTEMS: readonly SystemRow[] = [
  row('steelOmf', 3.5, 3.5, 0.0025, { maxLevels: 2, maxHeightM: 15 }),
  row('steelImf', 5, 6, 0.0025),
  row('steelSmf', 7, 11, 0.0025),
  row('steelStmf', 6, 10, 0.0025),
  row('coldFormedFrames', 3.5, 3, 0.0025),
  row('rcSpecialFrames', 7, 11, 0.002),
  row('rcSpecialFramesPrecastGravity', 7, 11, 0.002),
  row('precastDuctileFrames', 7, 11, 0.002),
  row('precastStrongFrames', 5, 6, 0.002),
  row('steelOcbf', 3, 3, 0.0025, { maxLevels: 4, maxHeightM: 15 }),
  row('steelScbf', 5.5, 8, 0.0025),
  row('steelEbf', 6, 10, 0.0025),
  row('coldFormedS240', 3, 4, 0.002, { maxLevels: 3, maxHeightM: 12 }),
  row('coldFormedS400Sheathed', 5.5, 7, 0.002),
  row('coldFormedS400Strap', 4, 5, 0.002),
  row('rcSpecialWalls', 7, 11, 0.002),
  row('rcSpecialWallsPrecastGravity', 7, 11, 0.002),
  row('precastDuctileWalls', 7, 11, 0.002),
  row('precastStrongWalls', 5, 6, 0.002),
  row('precastIntermediateWalls', 4, 4, 0.002),
  row('rcOrdinaryWalls', 4, 4, 0.002),
  row('precastOrdinaryWalls', 3, 3, 0.002),
  row('rcConfinedMasonryA', 6, 9, 0.002),
  row('rcConfinedMasonry', 4, 4, 0.002),
  row('confinedMasonry', 4, 4, 0.002),
  row('groutedMasonry', 4, 4, 0.002),
  row('hollowMasonry', 3, 3, 0.002),
  row('timberWalls', 5.5, 7, 0.002),
  row('timberPlatform', 6.5, 7, 0.0025),
  row('timberClt', 2, 2, 0.002),
  row('other', 2, null, 0.002),
];
export const findSystem = (key: string): SystemRow | undefined => SYSTEMS.find((s) => s.key === key);
export function systemRefusal(s: SystemRow, levels: number, heightM: number): boolean {
  return (s.maxLevels !== undefined && levels > s.maxLevels) || (s.maxHeightM !== undefined && heightM > s.maxHeightM + 1e-9);
}

/** Table 9, over S A0/g; an R between its rows takes the table's own expression, not a line between them. */
const CMAX: ReadonlyMap<number, number> = new Map([[2, 0.9], [3, 0.6], [4, 0.55], [5.5, 0.4]]);
export function maxCoefficient(r: number, s: number, a0: number): number {
  const share = r >= 6 ? 0.35 : CMAX.get(r) ?? 2.5 / (r + 0.8);
  return share * s * a0;
}
/** 6.2.3.1.1. */
export const minCoefficient = (s: number, a0: number): number => (a0 * s) / 6;

export type Governs = 'period' | 'maximum' | 'minimum';
/** 6.2.3.1: C = 2,75 S A0/(g R) (T'/T*)^n between the minimum and Table 9; without T*, Table 9, which no period exceeds. */
export function seismicCoefficient(i: { r: number; site: SiteRow; a0: number; t?: number }): { c: number; raw: number | null; min: number; max: number; governs: Governs } {
  const max = maxCoefficient(i.r, i.site.s, i.a0), min = minCoefficient(i.site.s, i.a0);
  if (i.t === undefined) return { c: max, raw: null, min, max, governs: 'maximum' };
  const raw = ((2.75 * i.site.s * i.a0) / i.r) * Math.pow(i.site.tPrime / i.t, i.site.n);
  const governs: Governs = raw >= max ? 'maximum' : raw <= min ? 'minimum' : 'period';
  return { c: Math.min(max, Math.max(min, raw)), raw, min, max, governs };
}

/** 6.2.5: Ak = √(1 − Z(k−1)/H) − √(1 − Zk/H), Fk = Ak Pk/Σ Aj Pj · Q0. */
export function storeyForces(levels: ReadonlyArray<{ h: number; w: number }>, q0: number): number[] {
  const H = Math.max(...levels.map((l) => l.h));
  const order = levels.map((_, i) => i).sort((a, b) => levels[a]!.h - levels[b]!.h);
  const a = new Array<number>(levels.length).fill(0);
  let below = 0;
  for (const i of order) { a[i] = Math.sqrt(Math.max(0, 1 - below / H)) - Math.sqrt(Math.max(0, 1 - levels[i]!.h / H)); below = levels[i]!.h; }
  const sum = levels.reduce((s, l, i) => s + a[i]! * l.w, 0);
  return levels.map((l, i) => (sum > 0 ? (a[i]! * l.w * q0) / sum : 0));
}

/** Eq. 9. */
export const amplification = (t: number, site: SiteRow): number => (1 + 4.5 * Math.pow(t / site.t0, site.p)) / (1 + Math.pow(t / site.t0, 3));
/** Eq. 10. */
export const reductionR = (tStar: number, site: SiteRow, r0: number): number => 1 + tStar / (0.1 * site.t0 + tStar / r0);
/** Eq. 8, in g: the design spectrum of the modal analysis. */
export const designSpectrum = (t: number, i: { tStar: number; site: SiteRow; r0: number; a0: number; importance: number }): number =>
  (i.importance * i.site.s * i.a0 * amplification(t, i.site)) / reductionR(i.tStar, i.site, i.r0);

/** 6.2.1: zone 1 for categories I and II, or up to 5 levels and 20 m; from 6 to 15 levels it also asks for H/T above 40 m/s and the overturning of a modal analysis. */
export type StaticScope = 'allowed' | 'conditional' | 'notAllowed';
export function staticScope(i: { zone: Zone; category: Category; levels: number; heightM: number; periods: ReadonlyArray<number | undefined> }): StaticScope {
  if (i.zone === 1 && (i.category === 'I' || i.category === 'II')) return 'allowed';
  if (i.levels <= 5 && i.heightM <= 20 + 1e-9) return 'allowed';
  if (i.levels > 15 || i.levels < 6) return 'notAllowed';
  return i.periods.some((t) => t !== undefined && i.heightM / t <= 40) ? 'notAllowed' : 'conditional';
}
