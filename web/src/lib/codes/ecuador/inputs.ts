import type { LoadPlanInput } from '../../engine/loads/load-plan';

export const EC_ADAPTER = {
  basis: 'nec15-basis', loads: 'nec15-loads', wind: 'nec15-wind', snow: 'nec15-hail', seismic: 'nec15-seismic',
} as const;

export interface Axes { x: boolean; y: boolean }

export type WindExposure = 'A' | 'B' | 'C';
export interface NecWindInput {
  speed?: number;
  exposure?: WindExposure;
  density?: number;
  ce?: number;
  leeward?: number;
  directions?: Axes;
}
export const WIND_DEFAULTS = { speed: 21, exposure: 'B' as WindExposure, density: 1.25, ce: 1, windward: 0.8, leeward: 0.6 };

export interface NecHailInput {
  altitudeM?: number;
  depthM?: number;
}

export type Zone = 'I' | 'II' | 'III' | 'IV' | 'V' | 'VI';
export type Region = 'coast' | 'sierra' | 'east';
export type Soil = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export type Importance = 1 | 1.3 | 1.5;
export type PeriodStructure = 'steelUnbraced' | 'steelBraced' | 'rcFrame' | 'rcWalls';

export interface NecSeismicInput {
  zone?: Zone;
  zVI?: number;
  region?: Region;
  soil?: Soil;
  importance?: Importance;
  system?: string;
  systemY?: string;
  structure?: PeriodStructure;
  phiP?: number;
  phiE?: number;
  tp?: number;
  directions?: Axes;
}
export const SEISMIC_DEFAULTS = { soil: 'D' as Soil, importance: 1 as Importance, system: 'rcSmfDropped', structure: 'rcFrame' as PeriodStructure, phiP: 1, phiE: 1 };

export function codeInput<T>(input: Pick<LoadPlanInput, 'codeInputs'>, adapterId: string): T {
  return ((input.codeInputs?.[adapterId] as T | undefined) ?? {}) as T;
}
