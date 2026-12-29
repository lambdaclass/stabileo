import type { LoadPlanInput } from '../../engine/loads/load-plan';
import type { WindCaseSet } from '../../engine/loads/wind-cases';
import type { Enclosure, Exposure } from '../cirsoc102/wind';

export const BO_ADAPTER = {
  basis: 'nb1225002-basis',
  loads: 'nb1225002-loads',
  wind: 'nb1225003-wind',
  seismic: 'nbds2023-seismic',
} as const;

/** The structure type of NBDS Article 8, which the wind standard's Table 5.4-1 classifies alike. */
export type Category = 'I' | 'II' | 'III' | 'IV';
export const CATEGORIES: readonly Category[] = ['I', 'II', 'III', 'IV'];
export interface BoBasisInput { category?: Category }
export const BASIS_DEFAULTS = { category: 'II' as Category };

export type BoEnclosure = Extract<Enclosure, 'enclosed' | 'partiallyEnclosed'>;
export const BO_EXPOSURES: readonly Exposure[] = ['B', 'C', 'D'];
export const BO_ENCLOSURES: readonly BoEnclosure[] = ['enclosed', 'partiallyEnclosed'];
export interface BoWindInput {
  /** A city of Table 5.3; it goes before V. */
  windCity?: string;
  /** m/s, of a regional study (5.3.2). */
  V?: number;
  exposure?: Exposure;
  kzt?: number;
  enclosure?: BoEnclosure;
  directions?: { x: boolean; y: boolean };
  caseSet?: WindCaseSet;
  roofSlopeDeg?: number;
}
export const WIND_DEFAULTS = { exposure: 'C' as Exposure, kzt: 1, enclosure: 'enclosed' as BoEnclosure, caseSet: 'all' as WindCaseSet };

export type Soil = 'S0' | 'S1' | 'S2' | 'S3' | 'S4' | 'S5';
export const SOILS: readonly Soil[] = ['S0', 'S1', 'S2', 'S3', 'S4', 'S5'];
export type PeriodStructure = 'steelFrames' | 'concreteFrames' | 'bracedFrames' | 'other';
export const PERIOD_STRUCTURES: readonly PeriodStructure[] = ['concreteFrames', 'steelFrames', 'bracedFrames', 'other'];
export interface BoSeismicInput {
  /** A town of Annex I, as `department/town`: it gives S0 and goes before it. */
  nbdsTown?: string;
  /** S0, the peak ground acceleration of 475 years, g. */
  s0?: number;
  soil?: Soil;
  /** τ of Article 7. */
  topography?: number;
  system?: string;
  systemY?: string;
  structure?: PeriodStructure;
  /** No irregularity of Tables 9 and 10. */
  regular?: boolean;
  /** People or furniture usually crowd the floors (Article 13). Absent, the occupancy says it. */
  crowded?: boolean;
  directions?: { x: boolean; y: boolean };
}
export const SEISMIC_DEFAULTS = { soil: 'S3' as Soil, topography: 1, system: 'rcSmf', structure: 'concreteFrames' as PeriodStructure, regular: true };

export function codeInput<T>(input: Pick<LoadPlanInput, 'codeInputs'>, adapterId: string): T {
  return ((input.codeInputs?.[adapterId] as T | undefined) ?? {}) as T;
}

/** The type stated in the combinations pane; one the code does not have reads as II here, and the plans refuse it. */
export function categoryOf(input?: Pick<LoadPlanInput, 'codeInputs'>): Category {
  const c = input ? codeInput<BoBasisInput>(input, BO_ADAPTER.basis).category : undefined;
  return c !== undefined && CATEGORIES.includes(c) ? c : BASIS_DEFAULTS.category;
}
