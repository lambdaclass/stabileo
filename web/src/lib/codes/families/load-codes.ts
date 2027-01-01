/**
 * What a family of codes supplies the load generator: one module per load role, each behind an
 * interface, so a code of another family plugs in as a module and the flow around it (tributary
 * areas, level masses, the wind's integration in height, torsion, modal forces, combination
 * expansion, applying the plan) stays as it is.
 *
 *   basis     CombinationCode   strength and service combinations, in symbols × factors
 *   loads     ImposedLoadCode   occupancies, the live load reduction
 *   wind      WindCode          the wind of a plan
 *   snow      SnowCode          the snow of a plan
 *   seismic   SeismicCode       the seismic action of a plan, its live load in the mass
 *   thermal   ThermalCode       the restraint actions' clause
 *
 * The generator resolves each module from the adapter bound to its role (`index.ts`); a bound
 * role with no module blocks the plan by name rather than borrowing another code's numbers.
 *
 * Every case a module plans carries a neutral action category, and every combination its code,
 * edition, rule and purpose, so the design modules read which combinations are theirs.
 *
 * Pure: no store.
 */
import type { ClauseRef } from '../regulation';
import type { EngineMessage } from '../message';
import type { CombinationInputs, LoadCombinationSpec, LoadSymbol } from '../cirsoc101/combinations';
import type { OccupancyEntry, ElementKind } from '../cirsoc101/live-loads';
import type { RegulationRole } from '../roles';
import type { SeismicModel } from '../../engine/loads/seismic-mass';
import type { LevelMass, LoadPlanInput, PlanSink, SeismicPlanSink, SeismicPlanDetail } from '../../engine/loads/load-plan';
import type { ProvenancedValue } from '../regulation';
import type { GravityLayout } from '../../engine/loads/plan-gravity';
import type { GustResult } from '../cirsoc102/gust';
import type { LowRiseBuilding, LowRiseWindResult } from './low-rise-wind';

export type { ActionCategory, CodeFamilyId, CombinationOrigin } from './origin';
import type { ActionCategory, CodeFamilyId } from './origin';

export interface CodeModule {
  adapterId: string;
  role: RegulationRole;
  family: CodeFamilyId;
  edition: string;
  /** The code's name as the dialog heads its sections with it (a proper noun, the same in every language). */
  title: string;
  /** The clause each dialog section stands on, keyed by section: the dialog shows them, never writes them. */
  sections?: Readonly<Record<string, string>>;
}

export interface CombinationCode extends CodeModule {
  role: 'basis';
  /** `input`: the whole plan input, for what a code's combinations read beyond the actions present (an occupancy's category, the site's altitude). */
  strength(ci: CombinationInputs, input?: LoadPlanInput): { combinations: LoadCombinationSpec[]; refs: ClauseRef[]; notes: EngineMessage[] };
  service(ci: CombinationInputs, input?: LoadPlanInput): LoadCombinationSpec[];
  /**
   * How a combination this code wrote earlier by `rule` reads today, where the project's own settings change it (the country of a national
   * annex): the rule it stands for and the factor of its permanent actions. Null, or absent: as it was written.
   */
  today?(rule: string, input?: Pick<LoadPlanInput, 'codeInputs'>): { rule: string; permanent(factor: number): number } | null;
  /** The action category of a symbol the code combines. */
  categoryOf(symbol: LoadSymbol | string): ActionCategory;
}

type RoofLoadItem = { caseType: string; caseIndex?: number; roof?: true };

export type SlabReductionBasis = { kind: 'oneWay'; spanM?: number } | { kind: 'other' };

export interface ImposedLoadCode extends CodeModule {
  role: 'loads';
  occupancy(key: string): OccupancyEntry | undefined;
  /** The occupancy a project of this code starts from. Absent: CIRSOC 101's dwellings. */
  defaultOccupancy?: string;
  /** The code's table of occupancies, as the dialog lists them. Absent: CIRSOC 101 Table 4.1. */
  occupancies?(): readonly OccupancyEntry[];
  /** What the generator does not evaluate and the code asks for: `messages` block the plan, `notes` are said beside it. */
  generationBlockers(input: { occupancies: readonly OccupancyEntry[]; roof: boolean }): { messages: EngineMessage[]; refs: ClauseRef[]; notes?: EngineMessage[] };
  reduce(o: {
    loKNm2: number; tributaryAreaM2: number; elementKind: ElementKind; floorsSupported: number;
    slab?: SlabReductionBasis;
    passengerGarage: boolean; publicAssembly: boolean; noReduction: boolean;
    /** The occupancy the load is of, where the code reduces by use. */
    occupancyKey?: string;
  }): { lKNm2: number; refs: ClauseRef[]; reason: EngineMessage };
  /** The rows a roof with an occupancy may take. Absent: CIRSOC 101 §4.8.2's, from Table 4.1. */
  roofOccupancies?(): readonly OccupancyEntry[];
  /**
   * The part of the imposed action an occupancy's load is, where the code combines the parts at
   * their own factors (EN 1990 ψ by category of use): a roof of another part than the floors' gets
   * cases of its own (`load-plan.ts`). Absent: the imposed load is one action at one set of factors.
   */
  groupRoofLoads?(floorKey: string, roofKey: string | undefined, plan: Pick<PlanSink, 'cases' | 'derivation'> & {
    distributed: RoofLoadItem[];
    nodal: RoofLoadItem[];
    surface: RoofLoadItem[];
  }): void;
  /** The partition allowance, by the code's own rule (`partitions.ts`). Absent: CIRSOC 101 §4.3.2. */
  partition?(loKNm2: number, requestedKNm2: number, knownKNm2?: number): import('../cirsoc101/live-loads').PartitionLiveAllowance;
  /** What the dialog offers for the allowance. Absent: CIRSOC 101's minimum of 0,75 kN/m². */
  partitionInput?: import('./partitions').PartitionInput;
  /** The roof's imposed load for maintenance, where the code has its own; such a code has no heavy and light roofs. Absent: CIRSOC 101 §4.8.1. */
  roofLive?(i: import('../cirsoc101/roof-live').RoofLiveInputs, input?: LoadPlanInput): import('../cirsoc101/roof-live').RoofLiveResult;
}

export interface WindCode extends CodeModule {
  role: 'wind';
  plan(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): {
    windQh: ProvenancedValue<number> | undefined; windGust?: Partial<Record<'x' | 'y', GustResult>>;
  };
  /** The pressures on a rectangular building with a pitched roof, walls and roof, for a structure whose cladding is known. */
  lowRise(building: LowRiseBuilding, codeInputs: Readonly<Record<string, unknown>>): LowRiseWindResult;
  /** The dialog's starting values for a project that has stated none. */
  defaults: { basicSpeed: number; exposure: string; enclosure: string };
}

export interface SnowCode extends CodeModule {
  role: 'snow';
  plan(input: LoadPlanInput, sink: PlanSink, layout?: GravityLayout): boolean;
}

type SeismicPlanResult = {
  seismicWeight: ProvenancedValue<number> | undefined; baseShear: ProvenancedValue<number> | undefined; seismicDetail: SeismicPlanDetail | undefined;
};

export type SeismicCode = SeismicCodeMetadata & (
  | { plan(input: LoadPlanInput, model: SeismicModel, sink: SeismicPlanSink): SeismicPlanResult }
  | { planFromLevels(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): SeismicPlanResult }
);

interface SeismicCodeMetadata extends CodeModule {
  role: 'seismic';
  /** The share of the live load in the seismic mass for an occupancy, when the code gives one; a code that also reads a category takes it from the plan's inputs. */
  liveInMass(occupancy: string, input?: Pick<LoadPlanInput, 'codeInputs'>): number | undefined;
  /** The share of a maintenance roof's live load in the seismic mass, by its slope in percent. Absent: none. */
  roofLiveInMass?(slopePercent: number): number;
  /** The combinations with the vertical component, when the code asks for it. */
  vertical?(combinations: LoadCombinationSpec[], detail: SeismicPlanDetail | undefined, sink: PlanSink): LoadCombinationSpec[];
  /**
   * The code decides itself whether the vertical component enters (TBDY always, ASCE 7 by SDS,
   * EN 1998-1 by avg and its own input): `vertical` runs whatever the dialog's CIRSOC toggle says.
   * Absent: the project's toggle decides (INPRES-CIRSOC 103 §3.5.2).
   */
  verticalByCode?: boolean;
  /** The dialog's starting values. */
  defaults: { zone: number; site: string; group: string };
}

export interface ThermalCode extends CodeModule {
  role: 'thermal';
  /** The clause the restraint actions' combinations stand on. */
  combinationRef: ClauseRef;
}

export interface LoadCodes {
  basis: CombinationCode;
  loads: ImposedLoadCode;
  wind?: WindCode;
  snow?: SnowCode;
  seismic?: SeismicCode;
  thermal?: ThermalCode;
}

export type AnyLoadCode = CombinationCode | ImposedLoadCode | WindCode | SnowCode | SeismicCode | ThermalCode;
