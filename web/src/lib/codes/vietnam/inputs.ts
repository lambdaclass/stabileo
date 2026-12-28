import type { LoadPlanInput } from '../../engine/loads/load-plan';
import { invalidField } from '../families/code-input-guard';
import type { EngineMessage } from '../message';
import type { Directions, GroundType, ImportanceClass, Occupancy, PeriodSystem } from '../eurocode/inputs';
import type { Enclosure } from '../cirsoc102/wind';

export const VN_ADAPTER = {
  basis: 'tcvn2737-basis',
  loads: 'tcvn2737-loads',
  wind: 'tcvn2737-wind',
  seismic: 'tcvn9386-seismic',
} as const;

/** The consequence class of QCVN 03:2022, which gives γn and γI. */
export type ConsequenceClass = 'C1' | 'C2' | 'C3';
export const CONSEQUENCE_CLASSES: readonly ConsequenceClass[] = ['C1', 'C2', 'C3'];
export interface VnBasisInput {
  consequence?: ConsequenceClass;
  /** Over 250 m tall or with a roof span over 120 m: γn is at least 1.2. */
  exceptional?: boolean;
  ownWeightFactor?: number;
  finishesFactor?: number;
}
export const OWN_WEIGHT_FACTORS: readonly number[] = [1.1, 1.05];
export const FINISHES_FACTORS: readonly number[] = [1.3, 1.2, 1.1, 1.05];
export const BASIS_DEFAULTS = { consequence: 'C2' as ConsequenceClass, exceptional: false, ownWeightFactor: 1.1, finishesFactor: 1.3 };

export type VnTerrain = 'A' | 'B' | 'C';
export const VN_TERRAINS: readonly VnTerrain[] = ['A', 'B', 'C'];
export type VnEnclosure = Extract<Enclosure, 'enclosed' | 'partiallyEnclosed'>;
export const VN_ENCLOSURES: readonly VnEnclosure[] = ['enclosed', 'partiallyEnclosed'];
export type WindStructure = 'concreteFrame' | 'concreteWalls' | 'steelFrame' | 'compositeFrame';
export const WIND_STRUCTURES: readonly WindStructure[] = ['concreteFrame', 'concreteWalls', 'steelFrame', 'compositeFrame'];
export interface VnWindInput {
  /** A row of QCVN 02 Table 5.1, as `province/place`; it goes before W0. */
  windPlace?: string;
  /** Basic wind pressure, kN/m². */
  w0?: number;
  /** 3 s gust of 50 years, m/s, for the gust factor of a flexible building with a typed W0. */
  v3s50?: number;
  vnTerrain?: VnTerrain;
  enclosure?: VnEnclosure;
  windStructure?: WindStructure;
  /** The first natural period in each direction, s. */
  windT1x?: number;
  windT1y?: number;
  directions?: Directions;
}
export const WIND_DEFAULTS = { vnTerrain: 'B' as VnTerrain, enclosure: 'enclosed' as VnEnclosure, windStructure: 'concreteFrame' as WindStructure };

export const GROUND_TYPES: readonly GroundType[] = ['A', 'B', 'C', 'D', 'E'];
export const PERIOD_SYSTEMS: readonly PeriodSystem[] = ['concreteMrf', 'steelMrf', 'other'];
export interface VnSeismicInput {
  /** A district of QCVN 02 Table 6.1, as `province/district`: it gives agR and the spectrum, and goes before them. */
  seismicPlace?: string;
  agR?: number;
  spectrumType?: 1 | 2;
  groundType?: GroundType;
  /** Absent, the class of the consequences. IV is class 3b. */
  importance?: ImportanceClass;
  q?: number;
  periodSystem?: PeriodSystem;
  t1?: number;
  occupancy?: Occupancy;
  combine30?: boolean;
  vertical?: boolean;
  directions?: Directions;
}
export const SEISMIC_DEFAULTS = { spectrumType: 1 as 1 | 2, periodSystem: 'concreteMrf' as PeriodSystem };
export const IMPORTANCE_OF: Readonly<Record<ConsequenceClass, ImportanceClass>> = { C1: 'I', C2: 'II', C3: 'III' };

export function codeInput<T>(input: Pick<LoadPlanInput, 'codeInputs'>, adapterId: string): T {
  return ((input.codeInputs?.[adapterId] as T | undefined) ?? {}) as T;
}

/** A value the code does not have reads as the default here, and the combinations refuse it (`basisRefusal`). */
export function basisOf(input?: Pick<LoadPlanInput, 'codeInputs'>): Required<VnBasisInput> {
  const b = input ? codeInput<VnBasisInput>(input, VN_ADAPTER.basis) : {};
  const one = <T>(v: T | undefined, allowed: readonly T[], fallback: T): T => (v !== undefined && allowed.includes(v) ? v : fallback);
  return {
    consequence: one(b.consequence, CONSEQUENCE_CLASSES, BASIS_DEFAULTS.consequence), exceptional: b.exceptional === true,
    ownWeightFactor: one(b.ownWeightFactor, OWN_WEIGHT_FACTORS, BASIS_DEFAULTS.ownWeightFactor),
    finishesFactor: one(b.finishesFactor, FINISHES_FACTORS, BASIS_DEFAULTS.finishesFactor),
  };
}

export const basisRefusal = (input: Pick<LoadPlanInput, 'codeInputs'>): EngineMessage | null =>
  invalidField(codeInput<VnBasisInput>(input, VN_ADAPTER.basis), { consequence: CONSEQUENCE_CLASSES, exceptional: [true, false], ownWeightFactor: OWN_WEIGHT_FACTORS, finishesFactor: FINISHES_FACTORS });
