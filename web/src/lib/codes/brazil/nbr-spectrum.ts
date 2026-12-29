import type { PeriodStructure, SiteClass, UseCategory } from './inputs';

export const G = 9.81;

/** Tabela 1: zone by the characteristic acceleration ag, in g; 0.05 g and 0.10 g fall in zone 2, a reading of Stabileo's where the code's ranges meet. */
export function zoneOf(ag: number): 0 | 1 | 2 | 3 | 4 {
  if (ag <= 0.025 + 1e-9) return 0;
  if (ag < 0.05 - 1e-9) return 1;
  if (ag <= 0.10 + 1e-9) return 2;
  if (ag < 0.15 - 1e-9) return 3;
  return 4;
}

/** Tabela 3: Ca and Cv at ag ≤ 0.10 g and at ag = 0.15 g; linear between, a reading of Stabileo's. */
export const AMPLIFICATION: Readonly<Record<Exclude<SiteClass, 'F'>, { ca: [number, number]; cv: [number, number] }>> = {
  A: { ca: [0.8, 0.8], cv: [0.8, 0.8] },
  B: { ca: [1.0, 1.0], cv: [1.0, 1.0] },
  C: { ca: [1.2, 1.2], cv: [1.7, 1.7] },
  D: { ca: [1.6, 1.5], cv: [2.4, 2.2] },
  E: { ca: [2.5, 2.1], cv: [3.5, 3.4] },
};

export interface NbrSpectrum { ag: number; zone: number; site: Exclude<SiteClass, 'F'>; ca: number; cv: number; ags0: number; ags1: number }

/** ags0 = Ca·ag and, new in 2023, ags1 = 0.75·Cv·ag; both in g. */
export function nbrSpectrum(ag: number, site: Exclude<SiteClass, 'F'>): NbrSpectrum {
  const t = Math.min(1, Math.max(0, (ag - 0.10) / 0.05));
  const row = AMPLIFICATION[site];
  const ca = row.ca[0] + t * (row.ca[1] - row.ca[0]), cv = row.cv[0] + t * (row.cv[1] - row.cv[0]);
  return { ag, zone: zoneOf(ag), site, ca, cv, ags0: ca * ag, ags1: 0.75 * cv * ag };
}

/** The 2023 design spectrum, in g. Its corners are where the branches meet: 0.04, 0.3 and 2.0 times Cv/Ca. */
export function sa(s: NbrSpectrum, t: number): number {
  const r = s.cv / s.ca;
  if (t <= 0.04 * r) return s.ags0 * (37.5 * t / r + 1);
  if (t <= 0.3 * r) return 2.5 * s.ags0;
  if (t <= 2 * r) return s.ags1 / t;
  return 2 * r * s.ags1 / (t * t);
}

/** Tabela 6: R, Ω0 and Cd of the basic systems with usual detailing. */
export interface SystemRow { key: string; r: number; omega0: number; cd: number }
export const SYSTEMS: readonly SystemRow[] = [
  { key: 'rcWalls', r: 4, omega0: 2.5, cd: 4 },
  { key: 'rcFrame', r: 3, omega0: 3, cd: 2.5 },
  { key: 'steelFrame', r: 3.5, omega0: 3, cd: 3 },
  { key: 'steelBraced', r: 3.25, omega0: 2, cd: 3.25 },
  { key: 'dual', r: 4.5, omega0: 2.5, cd: 4 },
  { key: 'masonry', r: 1.5, omega0: 2.5, cd: 1.25 },
  { key: 'composite', r: 3, omega0: 3, cd: 2.5 },
  { key: 'cantilever', r: 2.5, omega0: 2, cd: 2.5 },
];
export const findSystem = (key: string): SystemRow | undefined => SYSTEMS.find((s) => s.key === key);

export const IMPORTANCE: Readonly<Record<UseCategory, number>> = { I: 1, II: 1.25, III: 1.5 };

/** Ta = CT·hn^x. */
export const PERIOD: Readonly<Record<PeriodStructure, { ct: number; x: number }>> = {
  steelFrame: { ct: 0.0724, x: 0.8 }, concreteFrame: { ct: 0.0466, x: 0.9 }, steelBraced: { ct: 0.0731, x: 0.75 }, other: { ct: 0.0488, x: 0.75 },
};
export const CUP: Readonly<Record<2 | 3 | 4, number>> = { 2: 1.7, 3: 1.6, 4: 1.5 };

export const CS_MIN = 0.01;
/** Cs = 2.5 ags0/(R/I), not above ags1/(T R/I), not below 0.01. */
export function responseCoefficient(s: NbrSpectrum, t: number, r: number, importance: number): number {
  const ri = r / importance;
  return Math.max(CS_MIN, Math.min(2.5 * s.ags0 / ri, s.ags1 / (t * ri)));
}

export function distributionK(t: number): number {
  return t <= 0.5 ? 1 : t >= 2.5 ? 2 : (t + 1.5) / 2;
}

export function storeyForces(levels: ReadonlyArray<{ h: number; w: number }>, v: number, k: number): number[] {
  const sum = levels.reduce((s, l) => s + l.w * l.h ** k, 0);
  return levels.map((l) => (sum > 0 ? (v * l.w * l.h ** k) / sum : 0));
}
