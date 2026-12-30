import type { LoadPlanInput } from '../../engine/loads/load-plan';

export const PE_ADAPTER = {
  basis: 'e060-basis',
  loads: 'e020-loads',
  wind: 'e020-wind',
  snow: 'e020-snow',
  seismic: 'e030-seismic',
} as const;

export interface Axes { x: boolean; y: boolean }

export type FactorTable = 'e060' | 'e090';
export const TABLES: readonly FactorTable[] = ['e060', 'e090'];
/** The building's category (E.030 Table 7): it sets U and the share of the live load in the seismic weight. */
export type Category = 'A1' | 'A2' | 'B' | 'C';
export const CATEGORIES: readonly Category[] = ['A1', 'A2', 'B', 'C'];
export interface PeBasisInput { table?: FactorTable; category?: Category }
export const BASIS_DEFAULTS = { table: 'e060' as FactorTable, category: 'C' as Category };

export type WindType = 1 | 2;
export interface PeWindInput {
  /** V up to 10 m, km/h (Annex 2). */
  speedKmh?: number;
  type?: WindType;
  directions?: Axes;
}
export const WIND_DEFAULTS = { type: 1 as WindType };

export interface PeSnowInput {
  /** Qs, kPa (11.2). */
  qs?: number;
}

export type Zone = 1 | 2 | 3 | 4;
export const ZONES: readonly Zone[] = [4, 3, 2, 1];
export type Soil = 'S0' | 'S1' | 'S2' | 'S3' | 'S4';
export const SOILS: readonly Soil[] = ['S0', 'S1', 'S2', 'S3', 'S4'];
export type PeriodStructure = 'frames' | 'framesWithCores' | 'walls';
/** The 2018 edition stays for projects begun under it. */
export type SeismicEdition = '2026' | '2018';
export const SEISMIC_EDITIONS: readonly SeismicEdition[] = ['2026', '2018'];
export interface PeSeismicInput {
  edition?: SeismicEdition;
  /** Department/province/district of Annex II. */
  district?: string;
  zone?: Zone;
  soil?: Soil;
  /** V̄s30, m/s: S, TP and TL of S2 and S3 interpolate on it (Tables 4 and 5, note). */
  vs30?: number;
  system?: string;
  systemY?: string;
  structure?: PeriodStructure;
  ia?: number;
  ip?: number;
  directions?: Axes;
}
export const SEISMIC_DEFAULTS = { soil: 'S2' as Soil, system: 'rcFrames', structure: 'frames' as PeriodStructure, ia: 1, ip: 1 };

export function codeInput<T>(input: Pick<LoadPlanInput, 'codeInputs'>, adapterId: string): T {
  return ((input.codeInputs?.[adapterId] as T | undefined) ?? {}) as T;
}

/** The category stated in the combinations pane; one the code does not have reads as C here, and the seismic plan refuses it. */
export function categoryOf(input?: Pick<LoadPlanInput, 'codeInputs'>): Category {
  const c = input ? codeInput<PeBasisInput>(input, PE_ADAPTER.basis).category : undefined;
  return c !== undefined && CATEGORIES.includes(c) ? c : BASIS_DEFAULTS.category;
}
