import type { LoadPlanInput } from '../../engine/loads/load-plan';
import type { WindCaseSet } from '../../engine/loads/wind-cases';

export const BD_ADAPTER = {
  basis: 'bnbc2020-basis',
  loads: 'bnbc2020-loads',
  wind: 'bnbc2020-wind',
  seismic: 'bnbc2020-seismic',
} as const;

/** Table 6.1.1: the occupancy category sets the wind's I (Table 6.2.9), the earthquake's I (Table 6.2.17) and the seismic design category (Table 6.2.18). */
export type OccupancyCategory = 'I' | 'II' | 'III' | 'IV';
export const CATEGORIES: readonly OccupancyCategory[] = ['I', 'II', 'III', 'IV'];
export interface BdBasisInput { category?: OccupancyCategory }
export const BASIS_DEFAULTS = { category: 'II' as OccupancyCategory };

/** Sec 2.4.6.3: A urban and suburban, B open terrain, C flat and unobstructed. */
export type BdExposure = 'A' | 'B' | 'C';
export const EXPOSURES: readonly BdExposure[] = ['A', 'B', 'C'];
export type BdEnclosure = 'enclosed' | 'partiallyEnclosed';
export const ENCLOSURES: readonly BdEnclosure[] = ['enclosed', 'partiallyEnclosed'];

export interface BdWindInput {
  /** A location of Table 6.2.8; it sets V. */
  location?: string;
  /** V, m/s, where no location is chosen (Figure 6.2.1). */
  V?: number;
  exposure?: BdExposure;
  kzt?: number;
  enclosure?: BdEnclosure;
  directions?: { x: boolean; y: boolean };
  caseSet?: WindCaseSet;
  roofSlopeDeg?: number;
}
export const WIND_DEFAULTS = {
  exposure: 'B' as BdExposure, kzt: 1, enclosure: 'enclosed' as BdEnclosure,
  caseSet: 'all' as WindCaseSet,
};

export type SeismicZone = 1 | 2 | 3 | 4;
export const ZONES: readonly SeismicZone[] = [1, 2, 3, 4];
export type SiteClass = 'SA' | 'SB' | 'SC' | 'SD' | 'SE' | 'S1' | 'S2';
export const SITE_CLASSES: readonly SiteClass[] = ['SA', 'SB', 'SC', 'SD', 'SE', 'S1', 'S2'];
/** Table 6.2.20. */
export type PeriodStructure = 'concreteFrames' | 'steelFrames' | 'steelEbf' | 'other';
export const PERIOD_STRUCTURES: readonly PeriodStructure[] = ['concreteFrames', 'steelFrames', 'steelEbf', 'other'];

export interface BdSeismicInput {
  /** A town of Table 6.2.15; it sets Z. */
  location?: string;
  /** Named apart from the other families' `zone`, whose values the load dialog's section list would read as theirs. */
  bnbcZone?: SeismicZone;
  site?: SiteClass;
  system?: string;
  systemY?: string;
  structure?: PeriodStructure;
  /** Viscous damping, % of critical (Eq. 6.2.36). */
  damping?: number;
  directions?: { x: boolean; y: boolean };
}
export const SEISMIC_DEFAULTS = { site: 'SD' as SiteClass, system: 'C4', structure: 'concreteFrames' as PeriodStructure, damping: 5 };

export function codeInput<T>(input: Pick<LoadPlanInput, 'codeInputs'>, adapterId: string): T {
  return ((input.codeInputs?.[adapterId] as T | undefined) ?? {}) as T;
}

/** The category stated in the combinations pane; one the code does not have reads as II, and the plans refuse it. */
export function categoryOf(input?: Pick<LoadPlanInput, 'codeInputs'>): OccupancyCategory {
  const c = input ? codeInput<BdBasisInput>(input, BD_ADAPTER.basis).category : undefined;
  return c !== undefined && CATEGORIES.includes(c) ? c : BASIS_DEFAULTS.category;
}
