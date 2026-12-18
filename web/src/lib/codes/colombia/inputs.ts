import type { LoadPlanInput } from '../../engine/loads/load-plan';

export const CO_ADAPTER = {
  basis: 'nsr10-basis', loads: 'nsr10-loads', wind: 'nsr10-wind', snow: 'nsr10-hail', seismic: 'nsr10-seismic',
} as const;

export interface Axes { x: boolean; y: boolean }

export type WindRegion = 1 | 2 | 3 | 4 | 5;
export type Exposure = 'B' | 'C' | 'D';
export type UseGroup = 'I' | 'II' | 'III' | 'IV';
export interface NsrWindInput {
  region?: WindRegion;
  speed?: number;
  exposure?: Exposure;
  kzt?: number;
  directions?: Axes;
}
export const WIND_DEFAULTS = { exposure: 'B' as Exposure, kzt: 1 };
export const WIND_REGIONS: readonly WindRegion[] = [1, 2, 3, 4, 5];
export const EXPOSURES: readonly Exposure[] = ['B', 'C', 'D'];

export interface NsrHailInput {
  altitudeM?: number;
  /** The municipality asks for hail below 2000 m (B.4.8.3.1). */
  required?: boolean;
}

/** The project's use group (A.2.5): it sets the seismic and the wind importance factors alike. */
export interface NsrBasisInput { group?: UseGroup }
export const BASIS_DEFAULTS = { group: 'I' as UseGroup };
export const GROUPS: readonly UseGroup[] = ['I', 'II', 'III', 'IV'];

export type Soil = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export type PeriodStructure = 'rcFrame' | 'steelFrame' | 'steelEbf' | 'other';
export interface NsrSeismicInput {
  /** DIVIPOLA code of the municipality, from Apéndice A-4. */
  municipality?: string;
  aa?: number;
  av?: number;
  soil?: Soil;
  system?: string;
  systemY?: string;
  structure?: PeriodStructure;
  phiA?: number;
  phiP?: number;
  phiR?: number;
  tp?: number;
  directions?: Axes;
}
export const SEISMIC_DEFAULTS = { soil: 'D' as Soil, system: 'rcFrameDES', structure: 'rcFrame' as PeriodStructure, phiA: 1, phiP: 1, phiR: 1 };

export function codeInput<T>(input: Pick<LoadPlanInput, 'codeInputs'>, adapterId: string): T {
  return ((input.codeInputs?.[adapterId] as T | undefined) ?? {}) as T;
}

/** The use group stated in the combinations pane; one the code does not have reads as Group I here, and the wind and seismic plans refuse it. */
export function groupOf(input?: Pick<LoadPlanInput, 'codeInputs'>): UseGroup {
  const g = input ? codeInput<NsrBasisInput>(input, CO_ADAPTER.basis).group : undefined;
  return g !== undefined && GROUPS.includes(g) ? g : BASIS_DEFAULTS.group;
}
