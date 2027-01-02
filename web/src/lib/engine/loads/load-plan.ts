/**
 * The single authoritative regulation-backed load generator.
 *
 * ── What this replaces ─────────────────────────────────────────
 *
 * There were two generators. `ProAutoLoadsDialog` called the legacy `auto-loads.ts` and
 * `wind-loads.ts` — CIRSOC 101-2005 combinations, 102-2005 wind with no pressure
 * coefficients, an occupancy table with no clause references, and a seismic weight built
 * on a literal `× 50 // rough 50m² per floor`. The PR16 engines under `lib/codes/cirsoc101`
 * and `lib/codes/cirsoc102` were complete, tested, and had **zero callers**. The
 * regulation panel let a user pick a load edition that nothing read.
 *
 * This module is the one production path. It is driven by the bound regulation roles, it
 * produces a PLAN rather than mutating the model, and the plan is what the preview shows
 * and what Apply commits. Nothing else generates loads.
 *
 * ── Why a plan ─────────────────────────────────────────────────
 *
 * Because "changing a load regulation must not silently relabel existing loads" is only
 * enforceable if generation and mutation are separate steps. `buildLoadPlan` is pure and
 * side-effect free; `describePlanDelta` diffs it against what the model already has; the
 * caller applies it only after the user confirms.
 *
 * Pure: no store, no runes. Forces kN, lengths m, pressures kPa.
 */

import { engineFailureMessage } from '../engine-unavailable';
import { memberReferenceLine } from '../member-offsets';
import { memberMeanArea } from '../../section/variable';
import type { CombinationInputs, LoadCombinationSpec, LoadSymbol } from '../../codes/cirsoc101/combinations';
import { partitionLiveAllowance, type ElementKind, type OccupancyEntry } from '../../codes/cirsoc101/live-loads';
import type { Enclosure, Exposure, ServiceRecurrence } from '../../codes/cirsoc102/wind';
import type { WindCaseSet, WindDirection } from './wind-cases';
import { gravityLayout, widthSpans, type GravityLayout, type GravityModel } from './plan-gravity';
import { specialLoads, type ThermalInput, type SoilInput, type FluidInput } from './special-loads';
import type { OtherStructure } from './wind-other';
import { seismicInventory } from '../../model/loads/seismic-inventory';
import { buildSeismicModel, type SeismicModel } from './seismic-mass';
import { modalSeismicRefusal } from './seismic-generation';
import type { TorsionalIrregularity } from './seismic-cases';
import { planAreaLoads, type RoofLoads } from './plan-area-loads';
import { roofWeightClass, type RoofWeight } from '../../codes/cirsoc101/roof-live';
import type { RoofExposure, SnowCategory, SnowTerrain, ThermalCondition } from '../../codes/cirsoc104/snow';
import {
  assumed, clause, fromProject, type ClauseRef, type ProvenancedValue, fromCode,
} from '../../codes/regulation';
import type { DestinationGroup, OccupancyProbability, SeismicZone, SiteClass } from '../../codes/cirsoc103/spectrum';
import { SIMULTANEITY_F2 } from '../../codes/cirsoc103/spectrum';
import type { HeightRegularity, MassLevel, PeriodSystem, PlanRegularity } from '../../codes/cirsoc103/static-method';
import { EngineMessageError, dedupeMessages, msg, round, type EngineMessage } from '../../codes/message';
import type { ProjectRegulations } from '../../codes/roles';
import { findOption, optionLabel, roleUsable } from '../../codes/roles';
import { resolveLoadCodes, withOrigin } from '../../codes/families';

import { createSectionWeight } from '../../section/weight';
import type { DrawnSection } from '../../section/drawn';

// ─── Model slice ─────────────────────────────────────────────────

type PlanShell = { id: number; nodes: number[]; thickness?: number; materialId?: number; curved?: boolean; offset?: import('../../model/element-3d-metadata').ShellOffset };

export interface LoadModelData extends GravityModel {
  commonStairQuads?: readonly number[];
  unclassifiedStair?: number;
  floorMassDefinitions?: Array<{ id: number; generatedBy?: string }>;
  loads?: readonly import('../../store/model.svelte').Load[];
  massSource?: import('../dynamics/mass-source').MassSource;
  physicalPlateSource?: string;
  elements: Map<number, {
    id: number; nodeI: number; nodeJ: number; sectionId: number; materialId: number; type?: 'frame' | 'truss';
    offset?: import('../../model/element-3d-metadata').MemberOffset;
    localYx?: number; localYy?: number; localYz?: number; rollAngle?: number;
  }>;
  sections: Map<number, { id: number; a: number; rotation?: number; drawn?: DrawnSection }>;
  /**
   * Quads, for a floor or roof drawn with shells (`plan-gravity.ts`); their thickness and material
   * weigh a roof for §4.8.1.
   */
  quads?: Map<number, PlanShell>;
  plates?: Map<number, PlanShell>;
  materials: Map<number, { id: number; rho: number }>;
  /**
   * `alternatives`: the group a case belongs to, a generated full load among its patterns.
   * `reduction`: a live load reduced by hand (`LoadCase.reduction`), which reduced live loads
   * never go into.
   */
  loadCases: Array<{ id: number; type: string; name: string; alternatives?: string; pattern?: boolean; reduction?: unknown }>;
}

// ─── Inputs ──────────────────────────────────────────────────────

export type DeadComponent = { labelKey: string } & ({ q: number; error?: undefined } | { q: null; error: EngineMessage });

export function uniformOccupancy(entry: OccupancyEntry | undefined, key: string) {
  if (!entry) return { ok: false, reason: msg('loadPlan.blocked.unknownOccupancy', { key }) } as const;
  if (entry.uniformKNm2 === null) {
    return { ok: false, reason: msg('loadPlan.blocked.occupancyCrossReference', { article: entry.seeArticle ?? '', occupancy: entry.labelKey }) } as const;
  }
  return { ok: true, entry, pressure: entry.uniformKNm2 } as const;
}

export function totalDeadPressure(components: readonly DeadComponent[]): number | null {
  let total = 0;
  for (const component of components) {
    if (component.q === null) return null;
    total += component.q;
  }
  return total;
}

/**
 * Everything INPRES-CIRSOC 103's static method needs that the model cannot answer.
 *
 * The zone is here rather than derived because Anexo A assigns zones department by
 * department and a digitised version of that annex would be a table nobody checked —
 * see `codes/cirsoc103/spectrum.ts`. Everything else is a property of the structure the
 * reader is describing, not of its geometry.
 */
export interface SeismicCodeInputs {
  zone: SeismicZone;
  site: SiteClass;
  group: DestinationGroup;
  /** Tabla 5.1 row key for the system carrying the shear, e.g. `rc_frame_full_ductility`. */
  systemKey: string;
  /** Tabla 6.2 row for the approximate period. */
  periodSystem: PeriodSystem;
  regularity: PlanRegularity;
  /** Tabla 2.4. Absent: not stated, read as regular and said. */
  heightRegularity?: HeightRegularity;
  /** Tabla 2.3 lines 4b (re-entrant corners of 15 % or more) and 3b (elements neither perpendicular nor doubly symmetric). */
  reentrantCorners?: boolean;
  nonOrthogonal?: boolean;
  /** Tabla 3.3 — how much of the imposed load is present during the earthquake. */
  occupancy: OccupancyProbability;
  /** §5.1.2 — the owner elected elastic behaviour, so R = 1,5 whatever the system. */
  elastic?: boolean;
  na?: number;
  nv?: number;
  /** A period from a modal analysis, s. Capped by [6.7] when given. */
  computedT?: number;
}

export interface LoadPlanInput {
  regulations: ProjectRegulations;
  /**
   * What a code other than CIRSOC asks for, by the adapter id of its module (its wind speed and
   * terrain, its spectrum, its snow load…): each module reads and types its own entry.
   */
  codeInputs?: Readonly<Record<string, unknown>>;
  model: LoadModelData;
  /** Superimposed dead components, kPa. */
  dead: DeadComponent[];
  /** Occupancy key from the CIRSOC 101 Table 4.1 catalogue. */
  occupancyKey: string;
  /**
   * The CIRSOC 101-2025 §4.3.2 partition live load asked for, kN/m² of floor (absent or 0: none).
   * A live load: it goes into L with the floor's Lo, unreduced (§4.7.1 reduces Tabla 4.1 values
   * only), patterned with it, and not at all when Lo is over 3,85 kN/m² (`partitionLiveAllowance`).
   */
  partitionLive?: number;
  /**
   * The weight of the known partitions already in `dead`, kN/m² of floor. CIRSOC 101-2025 counts
   * it toward the §4.3.2 minimum (`partitionLiveAllowance`); the other families' allowances do not.
   */
  partitionKnown?: number;
  /** Tributary width used to convert area loads to line loads on beams, m. */
  tributaryWidth: number;
  /**
   * How area loads reach the structure (`plan-gravity.ts`): by the real tributary area of the
   * panels the beams close, or with `tributaryWidth` on every beam. Absent: the width.
   */
  gravity?: { mode: 'panels' | 'width'; slab?: 'twoWay' | 'oneWay'; slabSpanM?: number; spanAxis?: 'x' | 'y'; loadEveryPanel?: boolean };
  /**
   * The roof's own loads (`plan-area-loads.ts`): its superimposed dead load and either the roof
   * live load Lr of §4.8.1 (`maintenance`) or the live load of an occupancy (`occupancy`, §4.8.2).
   * Absent: roofs are loaded as floors. `weight` absent: from the roof's own structure and its
   * dead load (`roofWeightOf`).
   */
  roof?: { use: 'maintenance' | 'occupancy'; weight?: RoofWeight; dead: number; occupancyKey?: string; slopeDeg: number; deadFromFloors?: boolean };
  /**
   * Partial live loading of §4.3.3 (`plan-area-loads.ts`): L and Lr also as two checkerboards and,
   * with `all`, on the spans each side of every interior grid line. `true` is the checkerboard.
   */
  patterns?: boolean | 'none' | 'checkerboard' | 'all';
  /** T, H and F (`special-loads.ts`). `soil.permanent`: the soil's pressure is permanent (§2.3.2's 0,9). */
  thermal?: ThermalInput;
  soil?: SoilInput & { permanent?: boolean };
  fluid?: FluidInput;
  /** Element kind for the §4.7.2 live-load reduction. */
  reductionElementKind: ElementKind;
  /** Floors the reduced member supports, for the 0,5/0,4 Lo floor. */
  floorsSupported: number;
  /** Apply the §4.7.2 reduction at all. */
  applyLiveReduction: boolean;
  wind?: {
    enabled: boolean;
    basicSpeed: number;
    exposure: Exposure;
    enclosure: Enclosure;
    siteAltitudeM: number;
    kzt: number;
    kztSurveyed: boolean;
    roofSlopeDeg: number;
    /** Declared rigid, read only without `dynamics` (the older plans). */
    rigid: boolean;
    /** Where each direction's frequency comes from, damping and the rigid G (§1.9, `wind-dynamics.ts`). */
    dynamics?: import('./wind-dynamics').WindDynamics;
    directions: { x: boolean; y: boolean };
    /** Which cases of Fig. 2.4-8 to generate. Absent: all four (§2.4.6). */
    caseSet?: WindCaseSet;
    /** Wind from −X and −Y as well. Absent: true. Read only when `senses` is absent. */
    bothSenses?: boolean;
    /**
     * The directions to generate, any of +X, −X, +Y and −Y. Absent: the axes of `directions`,
     * in both senses unless `bothSenses` is false.
     */
    senses?: WindDirection[];
    /** Service-level wind Wa (B.4.2): the 50-year speed and the recurrence to convert it to. */
    service?: { enabled: boolean; v50: number; mri: ServiceRecurrence };
    /** What the structure is, when not a closed building (`wind-other.ts`). Absent: a building. */
    structure?: { kind: 'building' } | OtherStructure;
    /**
     * A net lateral pressure against height, [z m, kPa] (windward plus leeward), in place of the
     * code's: any code's wind, read off its own tables. Case 1 only, no roof pressures, no minimum.
     */
    profile?: Array<[number, number]>;
    /** The nodes the wind acts on (a zone, a box of coordinates): the front and the levels are theirs. */
    region?: number[];
  };
  /** CIRSOC 104-2005 roof snow (`snow-loads.ts`). */
  snow?: {
    enabled: boolean;
    /** Ground snow load, kN/m²: from Tablas 1.1 a 1.15 or a site value. */
    pg: number;
    /** Where p_g came from, for the derivation: a table locality or a site value. */
    source: string;
    terrain: SnowTerrain;
    exposure: RoofExposure;
    thermal: ThermalCondition;
    category: SnowCategory;
    roofKind: 'mono' | 'gable' | 'curved' | 'multiple' | 'dome';
    slippery: boolean;
    /** A curved roof abutting the ground or another roof at its eaves (CIRSOC 104 §6.2). */
    abutting?: boolean;
    /** The roof slope, degrees; absent: read from the roof members. */
    roofSlopeDeg?: number;
    /** The roof's members, when chosen; absent: those nothing higher covers. */
    roof?: number[];
    /** The partial loads of Cap. 5 (default on), parapets (Cap. 8) and separate structures (§7.2). */
    partial?: boolean;
    parapet?: { height: number };
    adjacent?: Array<{ side: '+x' | '-x' | '+y' | '-y'; topZ: number; separation: number; length: number }>;
  };
  seismic?: {
    enabled: boolean;
    /**
     * Design seismic coefficient C, typed by the reader.
     *
     * Kept, and no longer the only way in: `code` below derives C from
     * INPRES-CIRSOC 103 instead. A typed coefficient is somebody's calculation done
     * elsewhere, which is legitimate and is recorded as a project value rather than as
     * something read off a table.
     */
    coefficient: number;
    /**
     * Derive C from INPRES-CIRSOC 103 Capítulo 6 instead of using `coefficient`.
     *
     * When present this wins, because it is the one of the two that can be checked.
     */
    code?: SeismicCodeInputs;
    /** Fraction of the imposed load in the seismic weight; null → recorded assumption. */
    liveParticipation: number | null;
    directions: { x: boolean; y: boolean };
    method?: 'static' | 'modal';
    modal?: unknown;
    /** E = EH ± EV with EV = (Ca/2)·γr·D (§3.5.2, [3.18]), as the D factor of each seismic combination. */
    vertical?: boolean;
    /** Tabla 6.3: the accidental eccentricity by torsional irregularity (§6.2.4.2). */
    torsion?: TorsionalIrregularity;
    /** §3.2: also at 45°, for lateral systems not in two perpendicular directions. */
    diagonal?: boolean;
    /**
     * Tabla 3.3's f2: whether the roof is horizontal or does not shed its snow (0,70) or sheds it
     * (0,20). Absent: read from the planned roof's C_s, and 0,70 when there is none to read.
     */
    snowRetaining?: boolean;
  };
  generateCombinations: boolean;
  /**
   * Which combinations to generate when `generateCombinations` is on: the strength ones of
   * §2.3.2 (the default), the characteristic service ones, or both.
   */
  combinationSet?: 'ultimate' | 'service' | 'both';
  /**
   * The project's own combination rules, as specs, in place of the regulation's when given
   * (`combination-rules.ts`). They are expanded over the planned cases the same way.
   */
  projectCombinations?: LoadCombinationSpec[];
}

/** The wind directions a plan input asks for (see `senses`). */
export function windDirectionsOf(w: { directions: { x: boolean; y: boolean }; bothSenses?: boolean; senses?: WindDirection[] }): WindDirection[] {
  if (w.senses) return [...w.senses];
  const both = w.bothSenses ?? true;
  return [
    ...(w.directions.x ? (['+x', ...(both ? ['-x'] : [])] as WindDirection[]) : []),
    ...(w.directions.y ? (['+y', ...(both ? ['-y'] : [])] as WindDirection[]) : []),
  ];
}

// ─── Plan ────────────────────────────────────────────────────────

export interface PlannedCase {
  /**
   * The part of its action this case holds, where the code combines the parts at their own
   * factors (`CombinationTerm.group`): the live load of a roof whose category of use is not the
   * floors' (EN 1990 ψ by category). Absent: the action whole.
   */
  group?: string;
  snowBasis?: 'flatRoof';
  /** Existing case id when one matches, else null → a new case is needed. */
  existingId: number | null;
  type: 'D' | 'L' | 'Lr' | 'S' | 'W' | 'Wa' | 'E' | 'T' | 'H' | 'F';
  /** i18n key for the case name. */
  nameKey: string;
  nameParams?: Record<string, string | number>;
  /** Patterns of one action, taken one at a time in a combination (see LoadCase.alternatives). */
  alternatives?: string;
  /** An arrangement over part of the structure (see LoadCase.pattern). */
  pattern?: boolean;
  /** What the action is, code-neutral (`codes/families/load-codes.ts`): set by the plan. */
  category?: import('../../codes/families/origin').ActionCategory;
  /**
   * The case holds the generated load and nothing else: Apply never files it into a user's case
   * of the same name (`ensureLoadCase`), and the user's own cases of its type, outside the group,
   * enter the combinations beside it (`applyLoadPlan`).
   */
  own?: boolean;
  /**
   * Its loads are reduced already (the live load with `applyLiveReduction`): Apply never writes
   * them into a case reduced by hand (`LoadCase.reduction`), which would reduce them again.
   */
  reduced?: boolean;
}

export interface PlannedDistributed {
  elementId: number;
  caseType: PlannedCase['type'];
  /** Index into `LoadPlan.cases` when a type has several cases (wind, seismic). */
  caseIndex?: number;
  /**
   * Line load, kN/m, negative downward: along local z by default, along global Z per metre of
   * member (`global`) or per metre of horizontal projection (`projected`) when `frame` says so.
   * `qJ` and the stretch [a, b] from node I when it is not uniform over the whole member.
   */
  q: number;
  qJ?: number;
  a?: number;
  b?: number;
  frame?: 'local' | 'global' | 'projected';
  qX?: number;
  qXJ?: number;
  qY?: number;
  qYJ?: number;
}

/** An area load on a quad, kN/m², positive downward (`SurfaceLoad3D`). */
export interface PlannedSurface {
  quadId: number;
  on?: 'plate';
  caseType: PlannedCase['type'];
  caseIndex?: number;
  q: number;
  /** A pressure that is not a plain downward one (a wall's soil or fluid): as `SurfaceLoad3D` keeps it. */
  frame?: 'global';
  dir?: [number, number, number];
  vary?: { dir: [number, number, number]; c1: number; q1: number; c2: number; q2: number };
}

export interface PlannedNodal {
  nodeId: number;
  caseType: PlannedCase['type'];
  /** Index into `LoadPlan.cases` when a type has several cases (wind, seismic). */
  caseIndex?: number;
  fx: number;
  fy: number;
  fz: number;
  /** Moments about X and Y, kN·m (a crane's horizontal forces at the rail above the beam's axis). */
  mx?: number;
  my?: number;
  /** Moment about the vertical, kN·m (a wind torsion on a one-node level). */
  mz?: number;
  /** The member a floor's share at a re-entrant corner belongs to (`NodalLoad3D.carrier`). */
  carrier?: number;
}

/** The lists a planning step appends to: the plan's cases, loads and what it says about them. */
export interface PlanSink {
  massContext?: { layout: GravityLayout; area: ReturnType<typeof planAreaLoads>; levelOfNode: Map<number, number> };
  cases: PlannedCase[];
  nodal: PlannedNodal[];
  distributed: PlannedDistributed[];
  derivation: EngineMessage[];
  refs: ClauseRef[];
  assumptions: EngineMessage[];
  unsupportedKeys: LoadPlan['unsupportedKeys'];
  blockedKeys: LoadPlan['blockedKeys'];
  /**
   * Set by the snow module: whether the planned roof keeps its snow (C_s = 1 on some surface), the
   * "cubiertas que no permitan la evacuación de la nieve" of INPRES-CIRSOC 103 Tabla 3.3.
   */
  snowRetains?: boolean;
  snowFlat?: { caseIndex: number; pf: number; distributed: PlannedDistributed[]; nodal: PlannedNodal[] };
}

export type SeismicPlanSink = PlanSink & { surface: PlannedSurface[]; levelRefusals: EngineMessage[] };

export interface LevelMass {
  centreOfMass?: { x: number; y: number };
  elevation: number;
  nodeIds: number[];
  planAreaM2: number;
  selfWeightKN: number;
  superimposedKN: number;
  liveTotalKN: number;
  /**
   * The part of `liveTotalKN` from a roof with an occupancy of its own (§4.8.2 and the like): a
   * code that weighs the live load by occupancy weighs it with the roof's (EN 1998-1 ψE per
   * category, TBDY Tablo 4.3, ASCE 7 §12.7.2).
   */
  liveRoofKN?: number;
  liveParticipatingKN: number;
  weightKN: number;
}

export type PlanOutcome = 'READY' | 'BLOCKED';

/** What the static method concluded, so the report can show the derivation. */
export interface SeismicPlanDetail {
  source: 'cirsoc103' | 'manual';
  stories: readonly MassLevel[];
  zone?: SeismicZone;
  spectralType?: 1 | 2 | 3;
  ca?: number;
  cv?: number;
  t1?: number;
  t2?: number;
  t3?: number;
  /** Period used, s, and the approximate period it was checked against. */
  t?: number;
  ta?: number;
  periodCapped?: boolean;
  r?: number;
  gammaR?: number;
  c: number;
  /** Which floor of §6.2.2 governed, if one did. */
  floorApplied?: 'nearFault' | 'lowZone' | null;
  /** True when [6.12]/[6.13] placed a tenth of the shear on the top mass. */
  topHeavy?: boolean;
  /** §3.6 Tabla 3.3 simultaneity factor actually used. */
  f1?: number;
}

export interface LoadPlan {
  physicalPlateSource?: string;
  seismicGeneration?: 'static';
  seismicMassInventory?: ReturnType<typeof seismicInventory>;
  outcome: PlanOutcome;
  cases: PlannedCase[];
  distributed: PlannedDistributed[];
  nodal: PlannedNodal[];
  surface: PlannedSurface[];
  /** Temperature on members and shells, on the T case `caseIndex` (one per sense, §2.3.4). */
  thermal: Array<{ elementId?: number; quadId?: number; dtUniform: number; dtGradient: number; caseIndex?: number }>;
  combinations: LoadCombinationSpec[];
  /** Provenanced scalars for the report's basis-of-calculation block. */
  factors: {
    occupancy: ProvenancedValue<number>;
    liveReduced: ProvenancedValue<number>;
    deadTotal: ProvenancedValue<number>;
    /** The §4.3.2 partition live load added to the floor's L, when one was asked for. */
    partitionLive?: ProvenancedValue<number>;
    windQh?: ProvenancedValue<number>;
    /** Each wind axis's gust effect factor and its derivation, when computed (§1.9). */
    windGust?: Partial<Record<'x' | 'y', import('../../codes/cirsoc102/gust').GustResult>>;
    seismicWeight?: ProvenancedValue<number>;
    baseShear?: ProvenancedValue<number>;
  };
  levels: LevelMass[];
  seismicModel?: SeismicModel;
  /** The weight class of the roof §4.8.1 used: the one given, or the one `roofWeightOf` found. */
  roofWeight?: RoofWeight;
  /** The 103 derivation, when the code path produced the coefficient. */
  seismic?: SeismicPlanDetail;
  assumptions: EngineMessage[];
  /** Conditions the plan could not cover. */
  unsupportedKeys: EngineMessage[];
  refs: ClauseRef[];
  /** The derivation, one message per decision, in the order the decisions were made. */
  derivation: EngineMessage[];
  /** The basis code that wrote the plan, marked on the loads it applies. */
  generatedBy?: string;
  /** Reasons the plan is BLOCKED. */
  blockedKeys: EngineMessage[];
}

const DEFAULT_LIVE_PARTICIPATION = 0.25;

const R101 = (c: string, l?: string) => clause('cirsoc-101', '2025', c, l);

/** The alternatives groups of the live load and roof live load with their checkerboards (§4.3.3). */
export const LIVE_PATTERNS = 'live-patterns';
export const ROOF_LIVE_PATTERNS = 'roof-live-patterns';
/** The alternatives group of the two senses of the temperature change (§2.3.4). */
export const THERMAL_SENSES = 'thermal-senses';

function elevationOf(n: { z?: number }): number { return n.z ?? 0; }

/** Group nodes into levels and compute each level's true plan extent. */
export function levelsWithPlanArea(
  model: LoadModelData, tolerance = 0.05,
): Array<{ elevation: number; nodeIds: number[]; planAreaM2: number }> {
  const buckets: Array<{ elevation: number; nodeIds: number[]; planAreaM2: number }> = [];
  const sorted = [...model.nodes.values()].sort((a, b) => elevationOf(a) - elevationOf(b));
  for (const n of sorted) {
    const z = elevationOf(n);
    const last = buckets[buckets.length - 1];
    if (last && Math.abs(last.elevation - z) <= tolerance) last.nodeIds.push(n.id);
    else buckets.push({ elevation: z, nodeIds: [n.id], planAreaM2: 0 });
  }
  for (const b of buckets) {
    b.nodeIds.sort((x, y) => x - y);
    const pts = b.nodeIds.map((id) => model.nodes.get(id)!).filter(Boolean);
    if (pts.length < 3) { b.planAreaM2 = 0; continue; }
    // Axis-aligned extent of the nodes at this level. Real geometry, not an assumption.
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    b.planAreaM2 = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
  }
  return buckets;
}

/** A shell's weight is spread evenly over the levels its corners are on, so a wall weighs half on each floor. */
export function selfWeightByLevel(
  model: LoadModelData, levelOfNode: Map<number, number>, count: number,
  observe?: { member: (id: number, weight: number) => void; shell: (id: number, weight: number) => void },
): { weights: number[]; skipped: number; skippedShells: number } {
  const weights = new Array(count).fill(0);
  const sectionWeight = createSectionWeight(model.materials);
  let skipped = 0;
  for (const el of model.elements.values()) {
    const nI = model.nodes.get(el.nodeI);
    const nJ = model.nodes.get(el.nodeJ);
    const sec = model.sections.get(el.sectionId);
    const mat = model.materials.get(el.materialId);
    if (!nI || !nJ || !sec || !mat || !(sec.a > 0)) { skipped++; continue; }
    const { i, j } = memberReferenceLine(el, nI, nJ, model.sections);
    const L = Math.hypot(j.x - i.x, j.y - i.y, j.z - i.z);
    // A member of variable section weighs its mean area along it (`section/variable.ts`).
    const meanRatio = (el as { variableSection?: unknown }).variableSection ? (memberMeanArea(model.sections as never, el as never) ?? sec.a) / sec.a : 1;
    const ends = [el.nodeI, el.nodeJ].map((id) => levelOfNode.get(id)).filter((lv) => lv !== undefined);
    if (ends.length === 0) { skipped++; continue; }
    let w: number;
    try { w = sectionWeight(sec, el.materialId) * L * meanRatio; }
    catch { skipped++; continue; }
    observe?.member(el.id, w);
    for (const lv of ends) weights[lv] += w / ends.length;
  }
  let skippedShells = 0;
  for (const q of model.quads?.values() ?? []) {
    const pts = q.nodes.map((id) => model.nodes.get(id));
    const rho = q.materialId !== undefined ? model.materials.get(q.materialId)?.rho : undefined;
    if (pts.some((p) => !p) || !(q.thickness! > 0) || rho === undefined || !(rho >= 0)) { skippedShells++; continue; }
    const xyz = pts.map((p) => [p!.x, p!.y, elevationOf(p!)] as [number, number, number]);
    const corners = q.nodes.map((id) => levelOfNode.get(id)).filter((lv) => lv !== undefined);
    if (corners.length === 0) { skippedShells++; continue; }
    const w = q.thickness! * rho * surfaceArea(xyz);
    observe?.shell(q.id, w);
    for (const lv of corners) weights[lv] += w / corners.length;
  }
  return { weights, skipped, skippedShells };
}

function surfaceArea(p: Array<[number, number, number]>): number {
  let s = 0;
  for (let i = 1; i + 1 < p.length; i++) {
    const a = p[0]!, b = p[i]!, c = p[i + 1]!;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    s += Math.hypot(u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!) / 2;
  }
  return s;
}

/**
 * The weight class of a roof for CIRSOC 101 §4.8.1, which counts "the supporting structure and
 * the cladding": the roof members' self-weight (each by the share of its tributary area that is
 * roof) and the roof shells' (thickness × density × surface), over the roof's plan area, plus its
 * superimposed dead load. Classifying by the dead load alone took a concrete roof slab with
 * 0,4 kN/m² of finishes for a light roof, and its Lr at most 0,765 kN/m² instead of 0,96. When a
 * part of the structure cannot be weighed (a shell with no thickness, a material with no density)
 * the roof is taken as heavy, the larger Lr.
 */
export function roofWeightOf(model: LoadModelData, layout: GravityLayout, dead: number): { weight: RoofWeight; structure: number | null } {
  let kN = 0, area = 0, known = true;
  const sectionWeight = createSectionWeight(model.materials);
  try {
    for (const id of layout.roof) {
      const roofArea = layout.roofAreaOf.get(id) ?? 0;
      const share = roofArea / (roofArea + (layout.areaOf.get(id) ?? 0) || 1);
      area += roofArea;
      const el = model.elements.get(id), sec = el && model.sections.get(el.sectionId);
      const nI = el && model.nodes.get(el.nodeI), nJ = el && model.nodes.get(el.nodeJ);
      if (!el || !sec || !nI || !nJ || !(sec.a > 0)) { known = false; continue; }
      const L = Math.hypot(nJ.x - nI.x, nJ.y - nI.y, elevationOf(nJ) - elevationOf(nI));
      kN += sectionWeight(sec, el.materialId) * L * share;
    }
    const roofShells = layout.shellQuads.filter(shell => layout.roofQuads.has(shell.quadId));
    for (const shell of roofShells) area += shell.area;
    const structure = roofShells.map(shell => ({ quadId: shell.quadId, surface: shell.area / shell.cos }));
    for (const shell of structure) {
      const q = model.quads?.get(shell.quadId);
      const rho = q?.materialId !== undefined ? model.materials.get(q.materialId)?.rho : undefined;
      if (!q || !(q.thickness! > 0) || rho === undefined || !(rho >= 0)) { known = false; continue; }
      kN += q.thickness! * rho * shell.surface;
    }
  } catch { known = false; }
  if (!known) return { weight: 'heavy', structure: null };
  const structure = area > 0 ? kN / area : 0;
  return { weight: roofWeightClass(structure + dead), structure };
}

/**
 * The weight class the plan would give the roof (`roofWeightOf` over the same layout), for the
 * roof's readouts before any plan is built: the dialog showed the dead load's class alone there,
 * which called a concrete roof slab with light finishes light.
 */
export function roofWeightFor(
  model: LoadModelData, gravity: LoadPlanInput['gravity'], tributaryWidth: number, dead: number,
): RoofWeight {
  const layout = gravityLayout(model, {
    mode: gravity?.mode === 'panels' ? 'panels' : 'width', slab: gravity?.slab, spanAxis: gravity?.spanAxis, tributaryWidth, loadEveryPanel: gravity?.loadEveryPanel,
  });
  return roofWeightOf(model, layout, dead).weight;
}

export function findCase(model: LoadModelData, type: string, nameMatch?: string): number | null {
  const c = model.loadCases.find((x) =>
    x.type === type && (nameMatch === undefined || x.name.includes(nameMatch)));
  return c?.id ?? null;
}

/**
 * Build the load plan.
 *
 * BLOCKED, with reasons, when the bound roles cannot produce loads — an unusable role is
 * reported rather than silently substituted with a default.
 */
/**
 * The plan for `input`. The code arithmetic runs in the engine (combinations and seismic,
 * `engine/src/loads`): without it, or when it refuses, the plan is BLOCKED by name with the
 * engine's message, never a plan computed some other way and never an exception for the dialog.
 */
/** A roof at this slope or steeper is pitched: sheeting on purlins, not a deck that takes a floor's finishes. */
export const PITCHED_ROOF_DEG = 5;

export function buildLoadPlan(input: LoadPlanInput): LoadPlan {
  try {
    return buildLoadPlanWithEngine(input);
  } catch (err) {
    const m = engineFailureMessage(err);
    if (!m) throw err;
    return {
      outcome: 'BLOCKED', cases: [], distributed: [], nodal: [], surface: [], thermal: [], combinations: [],
      factors: {
        occupancy: fromProject(0, 'kN/m²'),
        liveReduced: fromProject(0, 'kN/m²'),
        deadTotal: fromProject(0, 'kN/m²'),
      },
      levels: [], assumptions: [], unsupportedKeys: [], refs: [], derivation: [],
      blockedKeys: [msg(m.key, m.params)],
    };
  }
}

function buildLoadPlanWithEngine(input: LoadPlanInput): LoadPlan {
  const derivation: EngineMessage[] = [];
  const assumptions: EngineMessage[] = [];
  const refs: ClauseRef[] = [];
  const unsupportedKeys: LoadPlan['unsupportedKeys'] = [];
  const blockedKeys: LoadPlan['blockedKeys'] = [];

  // ── Role gates ──
  for (const role of ['basis', 'loads'] as const) {
    if (!roleUsable(input.regulations, role)) {
      blockedKeys.push(msg('loadPlan.blocked.roleUnusable', {
        role: `regulations.role.${role}`,
        name: input.regulations[role].adapterId ?? '',
      }));
    }
  }
  if (input.wind?.enabled && !roleUsable(input.regulations, 'wind')) {
    blockedKeys.push(msg('loadPlan.blocked.windRoleUnusable'));
  }
  if (input.snow?.enabled && !roleUsable(input.regulations, 'snow')) {
    blockedKeys.push(msg('loadPlan.blocked.snowRoleUnusable'));
  }
  if (input.seismic?.enabled && !roleUsable(input.regulations, 'seismic')) {
    blockedKeys.push(msg('loadPlan.blocked.seismicRoleUnusable'));
  }

  const empty: LoadPlan = {
    outcome: 'BLOCKED', cases: [], distributed: [], nodal: [], surface: [], thermal: [], combinations: [],
    factors: {
      occupancy: fromProject(0, 'kN/m²'),
      liveReduced: fromProject(0, 'kN/m²'),
      deadTotal: fromProject(0, 'kN/m²'),
    },
    levels: [], assumptions, unsupportedKeys, refs, derivation, blockedKeys,
  };
  const modalRefusal = modalSeismicRefusal(input.seismic);
  if (modalRefusal) blockedKeys.push(modalRefusal);
  if (blockedKeys.length > 0) return empty;

  // ── The code modules of the bound roles (`codes/families`): a role with none blocks by name ──
  const resolved = resolveLoadCodes(input.regulations);
  if ('missing' in resolved) {
    for (const role of resolved.missing) {
      blockedKeys.push(msg('loadPlan.blocked.noCodeModule', { role: `regulations.role.${role}`, name: input.regulations[role].adapterId ?? '' }));
    }
    return { ...empty, blockedKeys };
  }
  const codes = resolved.codes;
  if (input.wind?.enabled && !codes.wind) { blockedKeys.push(msg('loadPlan.blocked.windRoleUnusable')); return { ...empty, blockedKeys }; }
  if (input.snow?.enabled && !codes.snow) { blockedKeys.push(msg('loadPlan.blocked.snowRoleUnusable')); return { ...empty, blockedKeys }; }
  if (input.seismic?.enabled && !codes.seismic) { blockedKeys.push(msg('loadPlan.blocked.seismicRoleUnusable')); return { ...empty, blockedKeys }; }

  const loadsOpt = findOption(input.regulations.loads.adapterId!)!;
  derivation.push(msg('loadPlan.derivation.basis', { regulation: optionLabel(loadsOpt) }));

  // ── Dead ──
  const deadTotal = totalDeadPressure(input.dead);
  if (deadTotal === null) return { ...empty, blockedKeys: input.dead.flatMap(d => d.error ? [d.error] : []) };
  if (codes.basis.family === 'cirsoc') refs.push(R101('3.1.1', 'definición de cargas permanentes'));

  // ── Live: Table 4.1 then §4.7.2 ──
  const occupancy = uniformOccupancy(codes.loads.occupancy(input.occupancyKey), input.occupancyKey);
  if (!occupancy.ok) {
    blockedKeys.push(occupancy.reason);
    return { ...empty, blockedKeys };
  }
  const { entry: occ, pressure: lo } = occupancy;
  if (input.model.unclassifiedStair !== undefined) {
    return { ...empty, blockedKeys: [msg('loadPlan.blocked.stairOccupancy', { id: input.model.unclassifiedStair })] };
  }
  const stair = input.model.commonStairQuads === undefined ? undefined
    : uniformOccupancy(codes.loads.occupancy('escalera_otros'), 'escalera_otros');
  if (stair && !stair.ok) return { ...empty, blockedKeys: [stair.reason] };
  if (stair) refs.push(...stair.entry.refs);
  refs.push(...occ.refs);
  derivation.push(msg('loadPlan.derivation.occupancy', {
    occupancy: msg(occ.labelKey), lo,
  }));
  derivation.push(msg('loadPlan.derivation.dead', { total: round(deadTotal, 3) }));

  const levelsRaw = levelsWithPlanArea(input.model);
  const levelOfNode = new Map<number, number>();
  levelsRaw.forEach((lv, i) => { for (const id of lv.nodeIds) levelOfNode.set(id, i); });

  // Tributary area for the reduction: the largest level plan area is the honest upper
  // bound for a member of this kind in this model.
  const tributaryAreaM2 = Math.max(
    input.tributaryWidth * input.tributaryWidth,
    ...levelsRaw.map((l) => l.planAreaM2 / Math.max(1, l.nodeIds.length / 4)),
  );

  const slab = input.reductionElementKind !== 'other' ? undefined
    : input.gravity && (input.gravity.slab === 'oneWay' || input.gravity.mode === 'width' && input.gravity.slabSpanM !== undefined) ? { kind: 'oneWay' as const, spanM: input.gravity.slabSpanM }
    : input.gravity?.mode === 'panels' && input.gravity.slab === 'twoWay' ? { kind: 'other' as const } : undefined;
  let liveDesign = lo;
  if (input.applyLiveReduction) {
    const red = codes.loads.reduce({ slab, occupancyKey: input.occupancyKey,
      loKNm2: lo, tributaryAreaM2, elementKind: input.reductionElementKind,
      floorsSupported: input.floorsSupported,
      // Structured, not sniffed from the label: `garaje_camiones` is a garage but not a
      // *passenger* garage, and §4.7.4's 20 % applies only to passenger vehicles.
      passengerGarage: occ.assemblyKind === 'passengerGarage',
      publicAssembly: occ.assemblyKind === 'publicAssembly',
      // Table 4.1 note (a) and the rows printed "(No se puede reducir)".
      noReduction: occ.noReduction === true,
    });
    liveDesign = red.lKNm2;
    refs.push(...red.refs);
    derivation.push(red.reason);
  } else {
    derivation.push(msg('loadPlan.derivation.reductionDisabled'));
  }

  /*
   * §4.3.2 — the partition live load, on the floors' L beside Lo. Unreduced, so it is added after
   * the reduction, member by member; the roofs take their own loads, not this one.
   */
  const partitionAsked = input.partitionLive ?? 0;
  // The code's own partition allowance (`ImposedLoadCode.partition`); CIRSOC 101 §4.3.2 where it has none.
  const partition = (codes.loads.partition ?? partitionLiveAllowance)(lo, partitionAsked, input.partitionKnown ?? 0);
  const knownCounts = !codes.loads.partition && (input.partitionKnown ?? 0) > 0;
  if (partitionAsked > 0 || partition.qKNm2 > 0 || knownCounts) {
    derivation.push(partition.message);
    refs.push(...partition.refs);
  }
  const partitionQ = partition.qKNm2;
  /** The floor's live load before §4.7, kN/m²: Lo and the partition allowance. */
  const floorLo = lo + partitionQ;

  // ── Cases ──
  /*
   * The live load, reduced here, never goes into a live case the user reduces by hand: the case's
   * ratio would reduce it again (240 kN read 144 under a hand ratio of 0,6). It goes to the first
   * live case without one, or to a case of its own, and a case reduced by hand stays the user's,
   * entering the combinations beside it (`own`). The other order, a hand reduction on a case
   * holding the generator's loads, is refused where it is asked for (`case-reduction.ts`).
   */
  const handReduced = input.applyLiveReduction ? input.model.loadCases.filter((c) => c.type === 'L' && c.reduction !== undefined) : [];
  const live: PlannedCase = input.applyLiveReduction
    ? {
        existingId: input.model.loadCases.find((c) => c.type === 'L' && c.reduction === undefined)?.id ?? null,
        type: 'L', nameKey: 'autoLoad.liveCase', reduced: true, ...(handReduced.length ? { own: true } : {}),
      }
    : { existingId: findCase(input.model, 'L'), type: 'L', nameKey: 'autoLoad.liveCase' };
  if (handReduced.length) derivation.push(msg('loadPlan.derivation.liveBesideHandReduced', { names: handReduced.map((c) => c.name).join(', ') }));
  const cases: PlannedCase[] = [
    { existingId: findCase(input.model, 'D'), type: 'D', nameKey: 'autoLoad.deadCase' },
    live,
  ];

  // ── Dead, live and roof live, where the area loads go (`plan-gravity.ts`, `plan-area-loads.ts`) ──
  const panelMode = input.gravity?.mode === 'panels';
  const layout = gravityLayout(input.model, {
    massFootprints: !!input.seismic?.enabled && !!codes.seismic && 'planFromLevels' in codes.seismic,
    mode: panelMode ? 'panels' : 'width', slab: input.gravity?.slab, spanAxis: input.gravity?.spanAxis, loadEveryPanel: input.gravity?.loadEveryPanel,
    tributaryWidth: input.tributaryWidth, uniformPressure: !input.roof && !input.snow?.enabled,
  });
  derivation.push(...layout.notes);
  if (layout.oneSided.length > 0) {
    const note = msg('loadPlan.assumption.oneSidedTorsion', { n: layout.oneSided.length, ids: layout.oneSided.join(', ') });
    assumptions.push(note);
    derivation.push(note);
  }
  // A flat roof may well carry the floors' screed and tiles; a pitched one with no slab, on rafters or trusses, may not.
  if (input.roof?.deadFromFloors && input.roof.slopeDeg >= PITCHED_ROOF_DEG && ![...layout.areaOf.values()].some((a) => a > 0) && layout.shellQuads.length === 0) {
    return { ...empty, blockedKeys: [msg('loadPlan.blocked.roofDeadWithoutFloors')] };
  }
  /*
   * The design live load of a member for an occupancy, by its own tributary area: in panel mode the
   * area of the panels it carries; by width, the width times its length in plan, which is the area
   * the width loads it with. By width every member used to take one reduction, read off the largest
   * area any member of the model could carry (`tributaryAreaM2` above): an edge beam 6 m long under
   * a 3 m width, KLL·AT = 36 m² < 37 m² and so not reducible by §4.7.2, came out 21 % lighter.
   */
  const widthArea = new Map(layout.widthMembers.map((m) => [m.elementId, widthSpans(m, input.tributaryWidth).reduce((s, w) => s + w.width * (w.t1 - w.t0), 0) * m.horizontalLength]));
  const reducedFor = (entry: OccupancyEntry, loKNm2: number, _uniform: number, areas: Map<number, number>) => (elementId: number): number => {
    if (!input.applyLiveReduction) return loKNm2;
    return codes.loads.reduce({ slab, occupancyKey: entry.key,
      loKNm2, tributaryAreaM2: (panelMode ? areas.get(elementId) : widthArea.get(elementId)) ?? 0, elementKind: input.reductionElementKind,
      floorsSupported: input.floorsSupported,
      passengerGarage: entry.assemblyKind === 'passengerGarage', publicAssembly: entry.assemblyKind === 'publicAssembly',
      noReduction: entry.noReduction === true,
    }).lKNm2;
  };
  // Without roof settings a roof is a floor: its area counts as floor area.
  const floorAreas = input.roof ? layout.areaOf : new Map([...layout.areaOf].map(([id, a]) => [id, a + (layout.roofAreaOf.get(id) ?? 0)]));
  for (const [id, a] of layout.roofAreaOf) if (!input.roof && !floorAreas.has(id)) floorAreas.set(id, a);
  const liveOfTable = reducedFor(occ, lo, liveDesign, floorAreas);
  const liveOf = partitionQ > 0 ? (id: number) => liveOfTable(id) + partitionQ : liveOfTable;
  if (input.applyLiveReduction) {
    const ls = [...floorAreas.keys()].map(liveOfTable);
    if (ls.length) derivation.push(msg('loadPlan.derivation.reductionPerMember', { min: round(Math.min(...ls), 3), max: round(Math.max(...ls), 3), n: ls.length }));
  }
  let roofLoads: RoofLoads | undefined;
  let roofWeight: RoofWeight | undefined;
  /** The roof's own occupancy (§4.8.2), when it has one: the combinations read it with the floors'. */
  let roofOccupancy: OccupancyEntry | undefined;
  if (input.roof) {
    const r = input.roof;
    const ownRoofLive = !!codes.loads.roofLive;
    roofWeight = r.weight;
    if (roofWeight === undefined && !ownRoofLive) {
      const w = roofWeightOf(input.model, layout, r.dead);
      roofWeight = w.weight;
      derivation.push(w.structure === null
        ? msg('loadPlan.derivation.roofWeightUnknown')
        : msg('loadPlan.derivation.roofWeight', {
            structure: round(w.structure, 3), dead: round(r.dead, 3), total: round(w.structure + r.dead, 3),
            weight: msg(`loads.cirsoc101.roofWeight.${w.weight}`),
          }));
    }
    const calculationWeight = roofWeight ?? 'heavy';
    const slopePercent = Math.tan((r.slopeDeg * Math.PI) / 180) * 100;
    if (r.use === 'occupancy') {
      const roofOcc = codes.loads.occupancy(r.occupancyKey ?? '');
      if (!roofOcc || roofOcc.uniformKNm2 === null) {
        blockedKeys.push(msg('loadPlan.blocked.unknownOccupancy', { key: r.occupancyKey ?? '' }));
        return { ...empty, blockedKeys };
      }
      const rlo = roofOcc.uniformKNm2;
      roofOccupancy = roofOcc;
      refs.push(...roofOcc.refs, ...(ownRoofLive ? [] : [clause('cirsoc-101', '2025', '4.8.2', 'cubiertas para propósitos especiales')]));
      const uniform = input.applyLiveReduction
        ? codes.loads.reduce({ slab, occupancyKey: roofOcc.key, loKNm2: rlo, tributaryAreaM2, elementKind: input.reductionElementKind, floorsSupported: 1,
            passengerGarage: roofOcc.assemblyKind === 'passengerGarage', publicAssembly: roofOcc.assemblyKind === 'publicAssembly',
            noReduction: roofOcc.noReduction === true }).lKNm2
        : rlo;
      roofLoads = { dead: r.dead, use: 'occupancy', weight: calculationWeight, slopePercent, lo: rlo, liveOf: reducedFor(roofOcc, rlo, uniform, layout.roofAreaOf) };
      derivation.push(msg('loadPlan.derivation.roofOccupancy', { occupancy: msg(roofOcc.labelKey), lo: rlo, dead: round(r.dead, 3), n: layout.roof.size }));
    } else {
      roofLoads = { dead: r.dead, use: 'maintenance', weight: calculationWeight, slopePercent };
      derivation.push(msg('loadPlan.derivation.roofDead', { dead: round(r.dead, 3), n: layout.roof.size + layout.roofQuads.size }));
    }
  }
  const area = planAreaLoads({
    layout, tributaryWidth: input.tributaryWidth, markRoofLoads: !!codes.loads.groupRoofLoads, ...(codes.loads.roofLive ? { roofLive: (r) => codes.loads.roofLive!(r, input) } : {}),
    shellLive: stair ? new Map(input.model.commonStairQuads!.map(id => [id, stair.pressure])) : undefined,
    floor: { dead: deadTotal, lo: floorLo, liveOf }, roof: roofLoads, patterns: input.patterns, model: input.model,
  });
  derivation.push(...area.derivation);
  refs.push(...area.refs);
  const surface: PlannedSurface[] = area.surface.map((d) => ({ ...d }));
  if (area.planned.has('Lr')) cases.push({ existingId: findCase(input.model, 'Lr'), type: 'Lr', nameKey: 'autoLoad.roofLiveCase' });
  // A building that is only a maintenance roof has no L; its case would be empty.
  if (input.roof && !area.planned.has('L')) cases.splice(cases.findIndex((c) => c.type === 'L'), 1);
  // The checkerboards, one case each: alternatives to the full load, never added to it.
  // The full load and its two checkerboards are one action three ways: an alternatives group
  // (`LoadCase.alternatives`), so a combination takes one of the three.
  //
  // The full case of a group holds the generated load and nothing else. The user's own case of
  // the type, found by type alone, would join the group with its loads, and a combination that
  // takes a pattern in place of the full case would drop them: the full load goes to a case of
  // its own, or to the one an earlier apply made (already of the group). The user's cases of the
  // type stay outside the group, as plain cases, and Apply puts them in every combination of the
  // type at its factor, beside whichever alternative of the group the combination takes.
  for (const sym of area.arranged) {
    const full = cases.find((c) => c.type === sym && c.alternatives === undefined);
    if (!full) continue;
    full.alternatives = sym === 'L' ? LIVE_PATTERNS : ROOF_LIVE_PATTERNS;
    full.own = true;
    full.existingId = input.model.loadCases.find((c) => c.type === sym && c.alternatives === full.alternatives && !c.pattern && !(full.reduced && c.reduction !== undefined))?.id ?? null;
  }
  // One case per arrangement, a pattern of its group: it varies where its action is principal.
  const arrangementCase = area.arrangements.map((a) => {
    cases.push({
      existingId: null, type: a.symbol, pattern: true, own: true,
      nameKey: `autoLoad.${a.symbol === 'L' ? 'liveCase' : 'roofLiveCase'}${a.kind === 'checkerboard' ? 'Pattern' : 'Adjacent'}`,
      nameParams: a.nameParams, alternatives: a.symbol === 'L' ? LIVE_PATTERNS : ROOF_LIVE_PATTERNS,
    });
    return cases.length - 1;
  });
  // A slab of shells is a mesh, not panels the checkerboard can colour: its live load is in the
  // full case only, and every arrangement leaves those bays unloaded. Said, so the patterns are not
  // read as covering the shells.
  const shellsArranged = [...area.arranged].filter((sym) => area.surface.some((s) => s.caseType === sym));
  if (shellsArranged.length > 0) unsupportedKeys.push(msg('loadPlan.note.patternsSkipShells', { symbols: shellsArranged.join(', ') }));
  const distributed: PlannedDistributed[] = area.distributed.map(({ arrangement, ...d }) =>
    (arrangement !== undefined ? { ...d, caseIndex: arrangementCase[arrangement]! } : d));

  // ── Level masses from real geometry ──
  const sw = selfWeightByLevel(input.model, levelOfNode, levelsRaw.length);
  if (sw.skipped > 0) {
    const note = msg('loadPlan.assumption.selfWeightSkipped', { count: sw.skipped });
    assumptions.push(note);
    derivation.push(note);
  }
  if (sw.skippedShells > 0) {
    const note = msg('loadPlan.assumption.shellWeightSkipped', { count: sw.skippedShells });
    assumptions.push(note);
    derivation.push(note);
  }

  /*
   * How much of the imposed load is present when the earthquake arrives.
   *
   * Tabla 3.3 answers this by OCCUPANCY — a warehouse carries three quarters of its
   * imposed load and a flat a quarter — so where the code path names one, it is read off
   * the table rather than assumed. A typed value still wins over both, and the 0,25
   * fallback is what it always was: an assumption, and reported as one.
   */
  const inpres = codes.seismic?.adapterId === 'inpres103-2018';
  const codeF1 = input.seismic?.code
    ? codes.seismic?.liveInMass(input.seismic.code.occupancy, input)
    : undefined;
  const participation: ProvenancedValue<number> = input.seismic?.liveParticipation !== null
    && input.seismic?.liveParticipation !== undefined
    ? fromProject(input.seismic.liveParticipation)
    : codeF1 !== undefined
      ? fromCode(codeF1, inpres ? [clause('inpres-cirsoc-103-i', '2018', 'Tabla 3.3',
          'factor de simultaneidad para sobrecargas')] : [])
      : assumed(DEFAULT_LIVE_PARTICIPATION, msg('loadPlan.assumption.liveParticipation', { fraction: DEFAULT_LIVE_PARTICIPATION }),
          inpres ? [clause('inpres-cirsoc-103-i', '2018', '3.6', 'acciones gravitatorias para la acción sísmica')] : []);
  if (participation.origin === 'assumed' && input.seismic?.enabled && inpres) {
    assumptions.push(participation.assumption!);
  }

  const levelIndexOf = (z: number) => {
    let best = 0;
    levelsRaw.forEach((lv, k) => { if (Math.abs(lv.elevation - z) < Math.abs(levelsRaw[best]!.elevation - z)) best = k; });
    return best;
  };
  const byArea = levelsRaw.map(() => ({ area: 0, dead: 0, live: 0, liveRoof: 0 }));
  /** A roof's live load is of its own occupancy only when it has one: else the roof is weighed as a floor. */
  const roofOwnLive = roofLoads?.use === 'occupancy';
  const slopeOf = new Map(layout.widthMembers.map(m => [m.elementId, m.length / m.horizontalLength]));
  for (const [areas, pressures, atRoof] of [[layout.areaOf, area.floorMass, false], [layout.roofAreaOf, area.roofMass, true]] as const) {
    for (const [id, carried] of areas) {
      const level = byArea[levelIndexOf(layout.zOf.get(id) ?? 0)]!;
      level.area += carried;
      level.dead += carried * (slopeOf.get(id) ?? 1) * pressures.dead;
      level.live += carried * pressures.live;
      if (atRoof && roofOwnLive) level.liveRoof += carried * pressures.live;
    }
  }
  for (const shell of layout.shellQuads) {
    const level = byArea[levelIndexOf(shell.z)]!;
    const pressures = area.massOfQuad(shell.quadId);
    level.area += shell.area;
    level.dead += shell.area / shell.cos * pressures.dead;
    level.live += shell.area * pressures.live;
    if (roofOwnLive && layout.roofQuads.has(shell.quadId)) level.liveRoof += shell.area * pressures.live;
  }
  const windLevels: LevelMass[] = levelsRaw.map((lv, i) => {
    const { area, dead: superimposed, live: liveTotal, liveRoof } = byArea[i]!;
    const liveP = liveTotal * DEFAULT_LIVE_PARTICIPATION;
    return {
      elevation: lv.elevation, nodeIds: lv.nodeIds, planAreaM2: area,
      selfWeightKN: sw.weights[i], superimposedKN: superimposed,
      liveTotalKN: liveTotal, ...(liveRoof > 0 ? { liveRoofKN: liveRoof } : {}), liveParticipatingKN: liveP,
      weightKN: sw.weights[i] + superimposed + liveP,
    };
  });


  // ── Wind (load-plan-wind.ts) ──
  const nodal: PlannedNodal[] = area.nodal.map(({ arrangement, ...n }) =>
    ({ ...n, fx: 0, fy: 0, ...(arrangement !== undefined ? { caseIndex: arrangementCase[arrangement]! } : {}) }));

  codes.loads.groupRoofLoads?.(input.occupancyKey, roofOccupancy?.key, { cases, distributed, nodal, surface, derivation });

  const sink: PlanSink = { cases, nodal, distributed, derivation, refs, assumptions, unsupportedKeys, blockedKeys };
  const { windQh, windGust } = codes.wind && input.wind?.enabled ? codes.wind.plan(input, windLevels, sink) : { windQh: undefined, windGust: undefined };

  // ── Snow (load-plan-snow.ts) ──
  const snowPlanned = codes.snow ? codes.snow.plan(input, sink, panelMode ? layout : undefined) : false;

  /*
   * ── Snow in the seismic weight and combination, INPRES-CIRSOC 103-2018 ──
   *
   * [3.15] weighs each level as Wi = Di + f1·Li + f2·Si, and [3.16] combines 1,2 D ± 1,0 E +
   * f1 L + f2 S, f2 from Tabla 3.3: 0,70 on a roof that is horizontal or does not shed its snow,
   * 0,20 otherwise. The levels left the snow out and the combination took CIRSOC 101's 0,2 S.
   * The roof sheds snow when the planned roof's C_s is below 1 everywhere; the project can say
   * otherwise (`seismic.snowRetaining`).
   */
  let seismicF2: number | undefined;
  let snowMass: Parameters<typeof buildSeismicModel>[5];
  if (snowPlanned && input.seismic?.enabled && inpres) {
    const retains = input.seismic.snowRetaining ?? sink.snowRetains ?? true;
    seismicF2 = retains ? SIMULTANEITY_F2.retaining : SIMULTANEITY_F2.other;
    const balanced = cases.findIndex((c) => c.type === 'S' && (c.nameKey === 'snow.case.balanced' || c.nameKey === 'snow.case.balancedShaped'));
    snowMass = { distributed, nodal, index: balanced, factor: seismicF2, panels: panelMode };
    refs.push(clause('inpres-cirsoc-103-i', '2018', '3.6', 'acciones gravitatorias para la acción sísmica [3.15]'), clause('inpres-cirsoc-103-i', '2018', 'Tabla 3.3', 'factor de simultaneidad f2'));
  }

  /*
   * ── Seismic ────────────────────────────────────────────────────
   *
   * Two ways to a coefficient. The reader can type C — somebody's calculation done
   * elsewhere, which is legitimate — or give the building's zone, site, destination
   * group and structural system, and have INPRES-CIRSOC 103 Capítulo 6 produce it. The
   * second is the one that can be checked, so it wins when both are present, and the
   * derivation is carried out of here message by message rather than reduced to a
   * number.
   *
   * The distribution in height is the same 6.11 it always was, with one addition that
   * only the code path can make: past T > 2·T2, [6.12]/[6.13] move a tenth of the base
   * shear onto the topmost mass. Nothing in a typed coefficient says what T is, so that
   * branch is unreachable without the spectrum.
   */
  const seismicCode = input.seismic?.enabled ? codes.seismic : undefined;
  const seismicModel = seismicCode && 'plan' in seismicCode
    ? buildSeismicModel(input.model, layout, area, input.tributaryWidth, participation.value, snowMass)
    : undefined;
  const seismicLevels = seismicModel?.levels ?? (seismicCode && 'planFromLevels' in seismicCode
    ? windLevels.map(level => ({ ...level }))
    : undefined);
  if (snowMass && seismicModel) {
    const snow = seismicModel.levels.reduce((s, l) => s + l.snowWeightKN, 0);
    derivation.push(msg('loadPlan.derivation.seismicSnow', { f2: snowMass.factor, snow: round(snow, 1), added: round(snowMass.factor * snow, 1) }));
  }
  const levelRefusals: EngineMessage[] = [];
  const seismicSink = { ...sink, surface, levelRefusals };
  const { seismicWeight, baseShear, seismicDetail } = seismicCode && seismicModel && 'plan' in seismicCode
    ? seismicCode.plan(input, seismicModel, seismicSink)
    : seismicCode && seismicLevels && 'planFromLevels' in seismicCode
      ? (() => {
        try {
          return seismicCode.planFromLevels(input, seismicLevels, { ...seismicSink, massContext: { layout, area, levelOfNode } });
        } catch (error) {
          if (!(error instanceof EngineMessageError) || error.key !== 'loadPlan.blocked.seismicMassLocation') throw error;
          levelRefusals.push(msg(error.key));
          return { seismicWeight: undefined, baseShear: undefined, seismicDetail: undefined };
        }
      })()
      : { seismicWeight: undefined, baseShear: undefined, seismicDetail: undefined };

  /*
   * Blocked conditions found while generating, not only while gating.
   *
   * The role gate above returns early; everything discovered afterwards — zone 0, site
   * SF, a system Tabla 5.1 gives no R, a building past Tabla 2.5 — used to be collected
   * into `blockedKeys` and then returned alongside `outcome: 'READY'`. A plan that
   * carries its own refusal and calls itself ready is worse than one that fails: the
   * caller applies it.
   */
  if (blockedKeys.length > 0) return { ...empty, seismicModel };

  for (const lv of seismicLevels ?? windLevels) {
    derivation.push(msg('loadPlan.derivation.level', {
      elevation: round(lv.elevation, 2), area: round(lv.planAreaM2, 1),
      selfWeight: round(lv.selfWeightKN, 1), superimposed: round(lv.superimposedKN, 1),
      weight: round(lv.weightKN, 1),
    }));
  }

  // ── T, H and F (`special-loads.ts`) ──
  const special = specialLoads(input.model, { thermal: input.thermal, soil: input.soil, fluid: input.fluid });
  derivation.push(...special.derivation);
  unsupportedKeys.push(...special.notes);
  /*
   * §2.3.4: a temperature change goes either way about the temperature the structure was built
   * at, and its combinations take T with a positive factor. So T is two cases, ΔT and its
   * reverse (the gradient reversed with it), alternatives of one action: each combination with
   * T is made once with each. It used to be the one ΔT typed, so the opposite change, which
   * reverses every restraint force, was never combined.
   *
   * The two cases hold the generated loads and nothing else, like the full live load of its
   * patterns: the user's own T case, joining the group, would have its loads dropped from every
   * combination that takes the reverse. They reuse only the cases an earlier apply made (already
   * of the group, the +ΔT one first); the user's T cases stay outside, as plain cases, and Apply
   * puts them in every combination with T beside either sense.
   */
  const thermal: LoadPlan['thermal'] = [];
  if (special.thermal.length) {
    const heat = cases.length;
    const earlier = input.model.loadCases.filter((c) => c.type === 'T' && c.alternatives === THERMAL_SENSES).sort((a, b) => a.id - b.id);
    cases.push({ existingId: earlier[0]?.id ?? null, type: 'T', nameKey: 'autoLoad.thermalCase', alternatives: THERMAL_SENSES, own: true });
    cases.push({ existingId: earlier[1]?.id ?? null, type: 'T', nameKey: 'autoLoad.thermalCaseReversed', alternatives: THERMAL_SENSES, own: true });
    for (const th of special.thermal) thermal.push({ ...th, caseIndex: heat }, { ...th, dtUniform: -th.dtUniform || 0, dtGradient: -th.dtGradient || 0, caseIndex: heat + 1 });
    derivation.push(msg('loadPlan.derivation.thermalSenses'));
    // The thermal role's clause; a family with no thermal code cites none of another family's.
    const thermalRef = codes.thermal?.combinationRef ?? (codes.basis.family === 'cirsoc' ? clause('cirsoc-101', '2025', '2.3.4', 'cargas de coacción T') : undefined);
    if (thermalRef) refs.push(thermalRef);
  }
  if (special.soil.length) {
    const index = cases.length;
    cases.push({ existingId: findCase(input.model, 'H'), type: 'H', nameKey: 'autoLoad.soilCase' });
    for (const w of special.soil) surface.push({ quadId: w.quadId, caseType: 'H', caseIndex: index, q: 0, frame: 'global', dir: w.dir, vary: w.vary });
  }
  if (special.fluid.length || special.fluidBottom.length) {
    const index = cases.length;
    cases.push({ existingId: findCase(input.model, 'F'), type: 'F', nameKey: 'autoLoad.fluidCase' });
    for (const w of special.fluid) surface.push({ quadId: w.quadId, caseType: 'F', caseIndex: index, q: 0, frame: 'global', dir: w.dir, vary: w.vary });
    for (const b of special.fluidBottom) surface.push({ quadId: b.quadId, caseType: 'F', caseIndex: index, q: b.q });
  }

  // ── Combinations from the basis role ──
  let combinations: LoadCombinationSpec[] = [];
  if (input.generateCombinations && levelRefusals.length === 0) {
    const present: CombinationInputs['present'] = {
      L: area.planned.has('L') || !input.roof, Lr: area.planned.has('Lr'), S: snowPlanned, R: false,
      W: !!input.wind?.enabled && [...nodal, ...distributed].some((n) => n.caseType === 'W'),
      Wa: [...nodal, ...distributed].some((n) => n.caseType === 'Wa'),
      E: !!input.seismic?.enabled && [nodal, distributed, surface].some(loads => loads.some(load => load.caseType === 'E')),
      F: special.fluid.length > 0 || special.fluidBottom.length > 0, H: special.soil.length > 0,
      T: special.thermal.length > 0,
    };
    // Exception 1 of §2.3.2 asks for the largest Lo the structure carries and whether any of it is
    // a garage or a place of public assembly: a roof used for an occupancy (§4.8.2) is part of
    // that. Reading the floors alone took a public roof terrace over dwellings for 0,5 L.
    const ci: CombinationInputs = {
      present, maxLoKNm2: Math.max(lo, roofOccupancy?.uniformKNm2 ?? 0), earthPressurePermanent: input.soil?.permanent ?? true,
      hasGarageOrPublicAssembly: occ.garageOrPublicAssembly === true || roofOccupancy?.garageOrPublicAssembly === true,
      // [3.16]'s companions, where the seismic action is planned by the code path or the
      // participation the mass took: the combination keeps the share of L the mass has.
      ...(present.E ? { seismicCompanions: { f1: participation.value, ...(seismicF2 !== undefined ? { f2: seismicF2 } : {}) } } : {}),
    };
    const set = input.combinationSet ?? 'ultimate';
    if (input.projectCombinations) {
      combinations = [...input.projectCombinations];
    } else if (set !== 'service') {
      const strength = codes.basis.strength(ci, input);
      combinations = strength.combinations;
      derivation.push(...strength.notes);
      refs.push(...strength.refs);
    }
    if (set !== 'ultimate' && !input.projectCombinations) combinations = [...combinations, ...codes.basis.service(ci, input)];
    // The seismic code's vertical component: by the project's toggle (INPRES-CIRSOC 103 §3.5.2), or by the code's own rule.
    if (input.seismic?.enabled && codes.seismic?.vertical && (codes.seismic.verticalByCode || input.seismic.vertical)) combinations = codes.seismic.vertical(combinations, seismicDetail, sink);
    // Each combination says which code, edition and rule wrote it, and what for.
    combinations = combinations.map((c) => withOrigin(c, codes.basis, !!input.projectCombinations));
    derivation.push(msg('loadPlan.derivation.combinationCount', { count: combinations.length }));
  }

  /*
   * The generator's own steps are said in CIRSOC 101's clauses (Table 4.1, §4.3.3, §4.7, §4.8.2,
   * §2.3.4). Under another family the same steps are said without them: that family's own modules
   * cite their clauses, and a CIRSOC clause there would be another code's.
   */
  if (codes.loads.family !== 'cirsoc') {
    const code = [codes.loads.title, codes.loads.sections?.live ?? ''].filter(Boolean).join(' ');
    for (const list of [derivation, assumptions, unsupportedKeys]) {
      for (let i = 0; i < list.length; i++) {
        const m = list[i]!;
        if (NEUTRAL_KEYS.has(m.key)) list[i] = { ...m, key: `${m.key}Code`, params: { ...(m.params ?? {}), ...(m.key === 'loadPlan.derivation.occupancy' ? { code } : {}) } };
      }
    }
  }

  const limits = codes.loads.generationBlockers({ occupancies: [occ, ...(stair ? [stair.entry] : []), ...(roofOccupancy ? [roofOccupancy] : [])], roof: input.roof !== undefined });
  blockedKeys.push(...limits.messages, ...levelRefusals);
  // A negative shell is a plate not meshed yet (`store/saved-loads.ts`): only a plain area load becomes its definition.
  if (surface.some((s) => s.quadId < 0 && s.vary)) blockedKeys.push(msg('loadPlan.blocked.unmeshedPlatePressure'));
  if (thermal.some((t) => t.quadId !== undefined && t.quadId < 0)) blockedKeys.push(msg('loadPlan.blocked.unmeshedPlateThermal'));
  refs.push(...limits.refs);
  assumptions.push(...(limits.notes ?? []));

  // Each case with the action category of its type, as the basis code reads it.
  for (const c of cases) if (!c.category) c.category = codes.basis.categoryOf(String(c.type));
  return {
    outcome: blockedKeys.length ? 'BLOCKED' : 'READY',
    cases, distributed, nodal, surface, thermal, combinations,
    factors: {
      occupancy: fromProject(lo, 'kN/m²'),
      liveReduced: fromProject(liveDesign, 'kN/m²'),
      deadTotal: fromProject(deadTotal, 'kN/m²'),
      ...(partitionQ > 0 ? { partitionLive: fromProject(partitionQ, 'kN/m²') } : {}),
      windQh, ...(windGust ? { windGust } : {}), seismicWeight, baseShear,
    },
    levels: seismicCode && 'planFromLevels' in seismicCode ? seismicLevels! : windLevels,
    ...(seismicModel ? { seismicModel } : {}),
    ...(roofWeight ? { roofWeight } : {}),
    seismic: seismicDetail,
    ...(seismicLevels?.some(l => l.centreOfMass) && cases.some(c => c.type === 'E') ? { seismicMassInventory: seismicInventory(input.model) } : {}),
    ...(cases.some(c => c.type === 'E') ? { seismicGeneration: 'static' as const } : {}),
    ...(input.model.physicalPlateSource ? { physicalPlateSource: input.model.physicalPlateSource } : {}),
    generatedBy: codes.basis.adapterId,
    assumptions: dedupeMessages(assumptions),
    unsupportedKeys, refs, derivation, blockedKeys,
  };
}

/** The generator's steps said in CIRSOC 101's clauses, each with a neutral `…Code` twin for the other families. */
const NEUTRAL_KEYS: ReadonlySet<string> = new Set([
  'loadPlan.derivation.occupancy', 'loadPlan.derivation.patterns', 'loadPlan.derivation.adjacentSpans',
  'loadPlan.derivation.reductionPerMember', 'loadPlan.derivation.roofOccupancy', 'loadPlan.derivation.thermalSenses',
  'loadPlan.derivation.soil',
]);

export { describePlanDelta, type CaseAction, type CaseDisposition, type PlanDelta, type CurrentLoadState } from './load-plan-delta';

/**
 * The vertical load of one planned case on each level, kN: its line loads over their horizontal
 * projection and its nodal forces, by the level nearest each member's midpoint or node.
 */
export function snowWeightByLevel(
  model: LoadModelData, distributed: readonly PlannedDistributed[], nodal: readonly PlannedNodal[],
  caseIndex: number, elevations: readonly number[], scale: (item: object) => number = () => 1,
  observe?: (k: number, weight: number, x: number, y: number) => void,
): number[] {
  const out = elevations.map(() => 0);
  if (caseIndex < 0 || elevations.length === 0) return out;
  const nearest = (z: number) => {
    let best = 0;
    elevations.forEach((e, k) => { if (Math.abs(e - z) < Math.abs(elevations[best]! - z)) best = k; });
    return best;
  };
  for (const d of distributed) {
    if (d.caseType !== 'S' || d.caseIndex !== caseIndex) continue;
    const el = model.elements.get(d.elementId);
    const a = el && model.nodes.get(el.nodeI), b = el && model.nodes.get(el.nodeJ);
    if (!a || !b) {
      if (observe) throw new EngineMessageError(msg('loadPlan.blocked.seismicMassLocation'));
      continue;
    }
    const L = Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0));
    const Lh = Math.hypot(b.x - a.x, b.y - a.y);
    if (L <= 0) {
      if (observe) throw new EngineMessageError(msg('loadPlan.blocked.seismicMassLocation'));
      continue;
    }
    const span = (d.b ?? L) - (d.a ?? 0);
    const qj = d.qJ ?? d.q;
    if (observe && (!Number.isFinite(d.q + qj) || d.q * qj < 0 || span < 0 || (d.a ?? 0) < 0 || (d.b ?? L) > L)) throw new EngineMessageError(msg('loadPlan.blocked.seismicMassLocation'));
    const q = Math.abs((d.q + qj) / 2);
    const verticalLength = d.frame === 'global' ? span : span * (Lh / L);
    const k = nearest(((a.z ?? 0) + (b.z ?? 0)) / 2), weight = q * verticalLength * scale(d);
    out[k]! += weight;
    if (observe && weight > 0) {
      const t = ((d.a ?? 0) + span * (d.q + 2 * qj) / (3 * (d.q + qj))) / L;
      const { i, j } = memberReferenceLine(el, a, b, model.sections);
      observe(k, weight, i.x + t * (j.x - i.x), i.y + t * (j.y - i.y));
    }
  }
  for (const n of nodal) {
    if (n.caseType !== 'S' || n.caseIndex !== caseIndex) continue;
    const node = model.nodes.get(n.nodeId);
    if (!node && observe) throw new EngineMessageError(msg('loadPlan.blocked.seismicMassLocation'));
    if (node) {
      const k = nearest(node.z ?? 0), weight = Math.abs(n.fz) * scale(n);
      out[k]! += weight;
      observe?.(k, weight, node.x, node.y);
    }
  }
  return out;
}

/** Symbols a combination references, for mapping onto real case ids at apply time. */
export function combinationSymbols(spec: LoadCombinationSpec): LoadSymbol[] {
  return spec.terms.map((t) => t.symbol);
}
