import type { LoadPlanInput } from '../../engine/loads/load-plan';

export const IN_ADAPTER = {
  basis: 'is456-basis',
  loads: 'is875-loads',
  wind: 'is875-3-wind',
  seismic: 'is1893-seismic',
} as const;

export type FactorTable = 'is456' | 'is800';
export const TABLES: readonly FactorTable[] = ['is456', 'is800'];
export interface IsBasisInput { table?: FactorTable }
export const BASIS_DEFAULTS = { table: 'is456' as FactorTable };

export interface Axes { x: boolean; y: boolean }

export type BasicSpeed = 33 | 39 | 44 | 47 | 50 | 55;
export const BASIC_SPEEDS: readonly BasicSpeed[] = [33, 39, 44, 47, 50, 55];
export type Terrain = 1 | 2 | 3 | 4;
export const TERRAINS: readonly Terrain[] = [1, 2, 3, 4];
export type StructureClass = 'general' | 'temporary' | 'lowHazard' | 'important';
export const STRUCTURE_CLASSES: readonly StructureClass[] = ['general', 'temporary', 'lowHazard', 'important'];
export type Cyclonic = 'none' | 'other' | 'industrial' | 'postCyclone';
export const CYCLONIC: readonly Cyclonic[] = ['none', 'other', 'industrial', 'postCyclone'];
export interface IsWindInput {
  /** A city of Annex A, as amended in 2020. */
  city?: string;
  zone?: BasicSpeed;
  terrain?: Terrain;
  structureClass?: StructureClass;
  k3?: number;
  /** Within 60 km of the east coast or the Gujarat coast (6.3.4): k4 by importance, and Kd = 1.0 (7.2.1). */
  cyclonic?: Cyclonic;
  /** Frame spacing times panel dimension (7.2.2.1 a), for Ka. */
  tributaryAreaM2?: number;
  directions?: Axes;
}
export const WIND_DEFAULTS = { terrain: 2 as Terrain, structureClass: 'general' as StructureClass, k3: 1, cyclonic: 'none' as Cyclonic };

export type SeismicZone = 'II' | 'III' | 'IV' | 'V';
export const ZONES: readonly SeismicZone[] = ['II', 'III', 'IV', 'V'];
export type SoilType = 'I' | 'II' | 'III';
export const SOIL_TYPES: readonly SoilType[] = ['I', 'II', 'III'];
export type ImportanceClass = 'critical' | 'crowded' | 'other';
export const IMPORTANCE_CLASSES: readonly ImportanceClass[] = ['critical', 'crowded', 'other'];
export type PeriodStructure = 'rcMrf' | 'compositeMrf' | 'steelMrf' | 'other';
export interface IsSeismicInput {
  /** A town of Annex E. */
  town?: string;
  seismicZone?: SeismicZone;
  soil?: SoilType;
  importance?: ImportanceClass;
  /** A larger I than Table 8's, as its note 1 allows. */
  iGiven?: number;
  system?: string;
  systemY?: string;
  structure?: PeriodStructure;
  directions?: Axes;
}
export const SEISMIC_DEFAULTS = { soil: 'II' as SoilType, importance: 'other' as ImportanceClass, system: 'rcSmrf', structure: 'rcMrf' as PeriodStructure };

export function codeInput<T>(input: Pick<LoadPlanInput, 'codeInputs'>, adapterId: string): T {
  return ((input.codeInputs?.[adapterId] as T | undefined) ?? {}) as T;
}
