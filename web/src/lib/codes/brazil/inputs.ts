import type { LoadPlanInput } from '../../engine/loads/load-plan';

export const BR_ADAPTER = {
  basis: 'nbr8681-basis', loads: 'nbr6120-loads', wind: 'nbr6123-wind', seismic: 'nbr15421-seismic',
} as const;

export interface Axes { x: boolean; y: boolean }

export type FactorTable = 'nbr6118' | 'nbr8800' | 'nbr8681';
export interface NbrBasisInput { table?: FactorTable }
export const BASIS_DEFAULTS = { table: 'nbr6118' as FactorTable };

export type Terrain = 'I' | 'II' | 'III' | 'IV' | 'V';
export type StatisticalGroup = 1 | 2 | 3 | 4 | 5;
export type WindStructure = 'concreteFrame' | 'concreteWalls' | 'steelWelded';
export const WIND_STRUCTURES: readonly WindStructure[] = ['concreteFrame', 'concreteWalls', 'steelWelded'];
export type WindTorsion = 'none' | 'isolated' | 'neighbours';
/** 6.1.4: the eccentricity of the drag as a fraction of the face the wind meets. */
export const WIND_ECCENTRICITY: Readonly<Record<WindTorsion, number>> = { none: 0, isolated: 0.075, neighbours: 0.15 };
export interface NbrWindInput {
  v0?: number;
  s1?: number;
  category?: Terrain;
  group?: StatisticalGroup;
  structure?: WindStructure;
  torsion?: WindTorsion;
  directions?: Axes;
}
export const WIND_DEFAULTS = { v0: 35, s1: 1, category: 'IV' as Terrain, group: 3 as StatisticalGroup, structure: 'concreteFrame' as WindStructure, torsion: 'isolated' as WindTorsion };

export type SiteClass = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export type UseCategory = 'I' | 'II' | 'III';
export type PeriodStructure = 'steelFrame' | 'concreteFrame' | 'steelBraced' | 'other';
export interface NbrSeismicInput {
  ag?: number;
  site?: SiteClass;
  use?: UseCategory;
  system?: string;
  systemY?: string;
  structure?: PeriodStructure;
  tp?: number;
  directions?: Axes;
}
export const SEISMIC_DEFAULTS = { site: 'D' as SiteClass, use: 'I' as UseCategory, system: 'rcFrame', structure: 'concreteFrame' as PeriodStructure };

export function codeInput<T>(input: Pick<LoadPlanInput, 'codeInputs'>, adapterId: string): T {
  return ((input.codeInputs?.[adapterId] as T | undefined) ?? {}) as T;
}
