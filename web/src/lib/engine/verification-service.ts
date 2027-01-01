import { criticalDiagramStations3D, evaluateDiagramAt } from './diagrams-3d';
import { extractForcesAtStation } from './station-forces';
import { isSolidCircle } from '../section/solid-circle';
import type { DiagramStation } from './member-diagram';
import { ConcurrentDemand } from './concurrent-demand';
import { CompleteDemandSet, IncompleteConcurrentDemandError, requireDemandInventories, demandCoverage, memberDemandScope, type DemandCoverage } from './complete-demand-set';
import { completeResultDemands } from './result-demand-gate';
/**
 * Shared verification service — centralized station-based demand computation
 * and verification orchestration for PRO mode.
 *
 * Phase 1 (current): Eliminates the divergence between ProDesignTab (station-based)
 * and the former verification tab (endpoint-only) by routing both through the same
 * station-based force extraction and CIRSOC JS verification.
 *
 * Phase 2 target (requires solver changes — not implemented here):
 *   The solver (Rust/WASM) should own the full pipeline via a unified
 *   `verify_members` WASM export.
 *   When that exists, this service becomes a thin wrapper:
 *     computeStationDemands → deleted (solver does it internally)
 *     runUnifiedVerification → calls WASM verify_members instead of JS autoVerifyFromResults
 *
 * Temporary app-side bridges in this module:
 *   - Station interpolation is solver-side; governing demand selection remains JS-side
 *   - CIRSOC verification is JS-side cirsoc201.ts (~600 LOC that Phase 3 would delete)
 *   - autoVerifyFromResults is the JS orchestrator (Phase 3 replaces with WASM call)
 */

import { UNBOUNDED_DEFLECTION, bendingStiffness, cutsOf, withMemberDeflection, type MemberDeflection } from './steel/member-second-order';
import type { EngineMessage } from '../codes/message';
import { materialFamilyOf } from './steel/material-family';
import { catalogueGradeFamily } from './steel/grade-family';
import type { AnalysisResults3D, BeamStationInput3D, GroupedBeamStationResult3D, MemberStationGroup3D } from './types-3d';
import { decodeStationBuffer } from './station-buffer';
import { steelSectionConstants } from './steel/section-constants';
import type { LoadCombination, SteelSlendernessData } from '../store/model.svelte';
import { EngineUnavailableError } from './engine-unavailable';
import {
  extractGoverningDemands,
  type ElementDesignDemands,
  type ElementStationResult,
  type StationForces,
} from './station-design-forces';
import { extractBeamStationBuffer3D, extractBeamStationsGrouped3D, isSolverReady } from './wasm-solver';
import { autoVerifyFromResults, type AutoVerifyModelData, type AutoVerifyOptions } from './auto-verify';
import type { ElementVerification } from './codes/argentina/cirsoc201';
import {
  checkSteelInteraction, engineSpec, steelShapeOf, verifyFlangeCases, withUndeclaredData, worseSteelVerification, steelParamsForDemand,
  type SteelVerification, type SteelDesignParams, type SteelSpec, type SteelInteractionResult, type TensionConnection,
  steelTorsion,
} from './codes/argentina/cirsoc301';
import { steelNotEvaluated, steelRatio, steelResultLine, steelSeverity, steelVerdict, worseSteel } from './codes/argentina/cirsoc301-verdict';
import { angleSection, type AngleCompressionInput } from './steel/angle-section';
import { shearLagBySpec } from './steel/shear-lag';
import { engineGateSteelCases, type SteelEngineRecheck } from './codes/argentina/cirsoc301-engine-gate';
import { elementFlanges, flangeSegmentsAt, flangesStated, staysAssumed, STAYS_REASON, type MemberFlanges, type SteelBracing } from './steel/flange-bracing';
import { steelCheckerFor } from './steel/member-checkers';
import { cirsoc301InputsAvailable, momentGradient, momentGradientStations, type MomentReader, type StationMoment } from './steel/moment-gradient';
import { memberNetArea, memberEndsFor, type MemberEnd, type TensionSectionInput } from './steel/tension-connection';
import { withTypicalAngle, withTypicalEnds } from './steel/typical-ends';
import type { GoverningPerElement3D } from './governing-case';
import type { MemberDesignResult, DesignCheckSummary } from './design-check-results';
import { isDesigned, isDesignedMember, maskAxialDemand } from './design/behaviour-demands';
import { isVariableMember, steelSectionAt } from '../section/variable';
import { BNBC_CB_MAX } from './design/bnbc-steel';
import { withDesignWall } from './design/tube-design-wall';

// ─── Station Demands ─────────────────────────────────────────

export interface StationDemandData {
  demands: Map<number, ElementDesignDemands>;
  stations: Map<number, ElementStationResult>;
}

let compactStationTransfer = true;
/** Reference-path switch for differential tests and browser benchmarks. */
export function setCompactStationTransfer(enabled: boolean): void { compactStationTransfer = enabled; }

/**
 * Compute station-based demands for all elements from per-combination 3D results.
 *
 * The engine's compact station force buffer (solver-side station interpolation), or its grouped
 * JSON path on an older build. There is no TypeScript fallback: without the engine, or without
 * the model the engine needs, this throws `EngineUnavailableError`, and the screen that asked
 * says "engine not available". (It used to compute the stations with a TypeScript copy,
 * `extractElementStations`, and say nothing; that copy is now the tests' oracle.)
 *
 * The WASM path evaluates beam diagrams at interior stations natively in Rust,
 * eliminating ~300 LOC of JS station interpolation logic.
 *
 * Thin adapter: converts a numeric WASM buffer → app-side StationDemandData
 * because `design_demands` is not exported as WASM (the demand extraction step
 * still runs in JS via `extractGoverningDemands`).
 */
export function computeStationDemands(
  perCombo3D: Map<number, AnalysisResults3D>,
  combinations: LoadCombination[],
  model?: AutoVerifyModelData,
): StationDemandData {
  const demands = new Map<number, ElementDesignDemands>();
  const stations = new Map<number, ElementStationResult>();

  if (perCombo3D.size === 0 && combinations.length === 0) return { demands, stations };
  const scopedIds = model ? [...model.elements].filter(([, e]) => isDesigned((e as { behaviour?: string }).behaviour)).map(([id]) => id) : [];
  CompleteDemandSet.require({ combinations: combinations.map(c => ({ comboId: c.id, comboName: c.name,
      members: scopedIds.map(elementId => ({ elementId, stationTs: [0] })) })) },
    [...perCombo3D].flatMap(([comboId, result]) => result.elementForces.map(ef => ({ comboId, elementId: ef.elementId, stationT: 0 }))), [...perCombo3D.keys()]);

  if (!model || !isSolverReady()) throw new EngineUnavailableError('the station design forces');
  return computeStationDemandsWasm(perCombo3D, combinations, model);
}

/**
 * Transfer only element forces and decode directly into combo-major station diagrams.
 * Older WASM bundles retain the grouped JSON path below.
 */
function computeStationDemandsWasm(
  perCombo3D: Map<number, AnalysisResults3D>,
  combinations: LoadCombination[],
  model: AutoVerifyModelData,
): StationDemandData {
  const numStations = 11;
  const requestedStationTs = Array.from({ length: numStations }, (_, i) => i / (numStations - 1));
  // Build member list from model
  const members: Array<{ elementId: number; sectionId: number; materialId: number; length: number }> = [];
  for (const [id, elem] of model.elements) {
    if (!isDesigned((elem as { behaviour?: string }).behaviour)) continue;
    const nI = model.nodes.get(elem.nodeI);
    const nJ = model.nodes.get(elem.nodeJ);
    if (!nI || !nJ) continue;
    const dx = nJ.x - nI.x, dy = nJ.y - nI.y, dz = (nJ.z ?? 0) - (nI.z ?? 0);
    const L = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (L <= 0) continue;
    members.push({ elementId: id, sectionId: elem.sectionId, materialId: elem.materialId, length: L });
  }

  if (members.length === 0) return { demands: new Map(), stations: new Map() };

  const forcesByCombo = new Map([...perCombo3D].map(([id, r]) => [id, new Map(r.elementForces.map(ef => [ef.elementId, ef]))]));
  const expectedCombinationIds = Object.freeze(combinations.map(c => c.id));
  const gridMembers = members.map(({ elementId }) => ({ elementId, stationTs: requestedStationTs }));
  const complete = (data: StationDemandData): StationDemandData => {
    const grid: { elementId: number; comboId: number; stationT: number }[] = [];
    const indexed = [...data.stations.values()].map(row => {
      const byCombo = new Map<number, ElementStationResult['comboResults'][number]>();
      for (const c of row.comboResults) {
        const { comboId, stations } = c;
        if (!byCombo.has(comboId)) byCombo.set(comboId, c);
        for (const { t } of stations) grid.push({ elementId: row.elementId, comboId, stationT: t });
      }
      return { row, byCombo };
    });
    CompleteDemandSet.require({
      combinations: combinations.map(({ id: comboId, name: comboName }) => ({ comboId, comboName, members: gridMembers })),
    }, grid);

    for (const { row, byCombo } of indexed) {
      const element = model.elements.get(row.elementId);
      const material = element && model.materials?.get(element.materialId);
      const purpose = materialFamilyOf(material, catalogueGradeFamily).family === 'concrete'
        ? 'concrete-design' : 'diagram';
      const comboResults = combinations.map(({ id: comboId, name }) => {
        const c = byCombo.get(comboId);
        const ef = forcesByCombo.get(comboId)?.get(row.elementId);
        const transverseLoading = ef && ConcurrentDemand.loadingOf(ef);
        const stations = ef && c ? stationsWithExtrema(ef, c.stations, purpose) : [];
        return { comboId, comboName: c?.comboName ?? name ?? `Combo ${comboId}`, stations, transverseLoading,
          ...(purpose === 'diagram' && ef ? { diagramForces: ef } : {}) };
      });
      const stationTs = [...new Set([...requestedStationTs, ...row.stationTs])];
      data.stations.set(row.elementId, { ...row, stationTs, expectedCombinationIds, comboResults });
    }

    const inventory = ConcurrentDemand.inventoryForStations(members.map(member => data.stations.get(member.elementId) ?? {
      elementId: member.elementId, length: member.length, expectedCombinationIds,
      stationTs: requestedStationTs, comboResults: [],
    }));
    const checked = CompleteDemandSet.require(inventory.scope, [...data.stations.values()].flatMap(esr => esr.comboResults.flatMap(c =>
      c.stations.map(s => ({ elementId: esr.elementId, comboId: c.comboId, stationT: s.t, inventory })))));
    for (const [id, source] of data.stations) {
      const esr = { ...source, inventory: checked.inventory };
      data.stations.set(id, esr);
      data.demands.set(id, extractGoverningDemands(esr));
    }
    return data;
  };

  // Build labeled combinations from per-combo results
  const comboNameMap = new Map<number, string>();
  for (const c of combinations) comboNameMap.set(c.id, c.name);
  if (compactStationTransfer) {
    const buffer = extractBeamStationBuffer3D({
      members: members.map(({ elementId, length }) => ({ elementId, length })),
      combinations: [...perCombo3D].map(([comboId, results]) => ({ comboId, elementForces: results.elementForces })),
      numStations,
    });
    if (buffer) {
      const stations = new Map<number, ElementStationResult>();
      const demands = new Map<number, ElementDesignDemands>();
      for (const row of decodeStationBuffer(buffer, comboNameMap)) stations.set(row.elementId, row);
      return complete({ demands, stations });
    }
  }

  const labeledCombos: Array<{ comboId: number; comboName?: string; results: AnalysisResults3D }> = [];
  for (const [comboId, results] of perCombo3D) {
    labeledCombos.push({ comboId, comboName: comboNameMap.get(comboId), results });
  }

  const input: BeamStationInput3D = { members, combinations: labeledCombos, numStations };
  const grouped: GroupedBeamStationResult3D = extractBeamStationsGrouped3D(input);

  // Adapt WASM output → app-side StationDemandData
  // The WASM gives us per-member per-station per-combo forces.
  // We convert to ElementStationResult shape (for compatibility with existing consumers)
  // and extract governing demands via the existing JS adapter (thin — no interpolation).
  const demands = new Map<number, ElementDesignDemands>();
  const stationMap = new Map<number, ElementStationResult>();

  for (const member of grouped.members) {
    stationMap.set(member.memberId, wasmMemberToStationResult(member, comboNameMap));
  }

  return complete({ demands, stations: stationMap });
}

function stationsWithExtrema(
  ef: AnalysisResults3D['elementForces'][number],
  grid: StationForces[],
  purpose: Parameters<typeof criticalDiagramStations3D>[1],
): StationForces[] {
  const at = (cut: DiagramStation) => ({ ...extractForcesAtStation(ef, cut), x: cut.t * ef.length });
  const represented = new Set(grid.map(s => s.t));
  const cuts = criticalDiagramStations3D(ef, purpose).filter(cut => cut.right || !represented.has(cut.t));
  const base = ef.pieces?.length || ef.combined ? grid.map(({ t }) => at({ t })) : grid;
  return [...base, ...cuts.map(at)].sort((a, b) => a.t - b.t);
}

/** Adapt one WASM MemberStationGroup3D → app-side ElementStationResult. */
function wasmMemberToStationResult(
  member: MemberStationGroup3D,
  comboNames: Map<number, string>,
): ElementStationResult {
  // Group stations by combo to build the comboResults shape.
  // The full force tuple — including torsion — must be preserved; downstream
  // extractGoverningDemands reads s.torsion to populate the Torsion demand category.
  // If torsion is dropped, the Torsion demand entry has value=undefined, which
  // crashes the Design tab when expandedDemands.demands is rendered (`d.value.toFixed`).
  const comboMap = new Map<number, StationForces[]>();

  // Stations come from WASM in order; capture distinct t-values for ElementStationResult.stationTs
  const tValues: number[] = [];
  const seenT = new Set<number>();

  for (const station of member.stations) {
    if (!seenT.has(station.t)) { seenT.add(station.t); tValues.push(station.t); }
    for (const cf of station.comboForces) {
      let arr = comboMap.get(cf.comboId);
      if (!arr) { arr = []; comboMap.set(cf.comboId, arr); }
      arr.push({
        x: station.stationX, t: station.t,
        n: cf.n, vy: cf.vy, vz: cf.vz, my: cf.my, mz: cf.mz,
        torsion: cf.torsion,
      });
    }
  }

  const comboResults: ElementStationResult['comboResults'] = [];
  for (const [comboId, stationForces] of comboMap) {
    comboResults.push({
      comboId,
      comboName: comboNames.get(comboId) ?? `Combo ${comboId}`,
      stations: stationForces,
    });
  }

  return {
    elementId: member.memberId,
    length: member.length,
    stationTs: tValues,
    comboResults,
  };
}

// ─── Unified Verification ────────────────────────────────────

/**
 * Run CIRSOC 201 verification for all concrete elements using station-based
 * demands when available (the preferred path).
 *
 * This replaces the two divergent verification calls that previously lived in
 * ProDesignTab (station-aware) and the former verification tab (endpoint-only).
 *
 * @param results3D Solver analysis results
 * @param model Model data (elements, nodes, sections, materials, supports)
 * @param governing Optional governing combo metadata
 * @param stationDemands Pre-computed station demands (from computeStationDemands)
 * @returns Array of ElementVerification results
 */
export function runUnifiedVerification(
  results3D: AnalysisResults3D,
  model: AutoVerifyModelData,
  governing: Map<number, GoverningPerElement3D> | null,
  stationDemands?: Map<number, ElementDesignDemands>,
  options?: AutoVerifyOptions,
): ElementVerification[] {
  const { concrete } = autoVerifyFromResults(
    results3D,
    model,
    governing,
    options,
    stationDemands,
  );
  return concrete;
}

// ─── Full Design Orchestration ────────────────────────────────

import {
  normalizeCirsoc201, buildDesignSummary,
  type MemberDesignResult as MemberResult,
} from './design-check-results';

/**
 * Run the complete CIRSOC design pipeline: verification + normalization + store update.
 *
 * This is the single entry point for Design tab's "Run Design" action when using
 * CIRSOC. It replaces the multi-step inline logic that was in ProDesignTab.
 *
 * TEMPORARY Phase 1 bridge: Orchestrates JS-side verification + normalization.
 * Phase 2 target: WASM verify_members returns VerificationReport directly;
 * this function becomes a thin wrapper that stores the result.
 */
export function runCirsocDesign(
  results3D: AnalysisResults3D,
  model: AutoVerifyModelData,
  stationDemands: Map<number, ElementDesignDemands> | undefined,
  sectionNames: Map<number, string>,
  governing: Map<number, GoverningPerElement3D> | null,
  options?: AutoVerifyOptions,
): { normalized: MemberResult[]; concrete: ElementVerification[]; summary: DesignCheckSummary | null } {
  const concrete = runUnifiedVerification(results3D, model, governing, stationDemands, options);
  const normalized = normalizeCirsoc201(concrete, sectionNames);

  // PURE: this function no longer writes to any store. Publishing the code-check
  // baseline is the command layer's job (`verificationStore.setDesignBaseline`), so
  // `lib/engine` stays store-free and the design-code seam is honest. An empty run
  // (e.g. an all-steel model, nothing checkable by CIRSOC 201) returns a null
  // summary so callers surface an error instead of a "0 members" success.
  if (normalized.length === 0) return { normalized, concrete, summary: null };
  const summary = buildDesignSummary(normalized, 'cirsoc', 'CIRSOC 201/301');
  return { normalized: summary.results, concrete, summary };
}

// ─── Steel Verification (reduced divergence) ─────────────────

/**
 * Run CIRSOC 301 steel verification for all steel elements.
 *
 * TEMPORARY Phase 1 bridge: Uses station-based demands for force extraction
 * (same source as RC), reducing the divergence with the RC path. The verification
 * itself is still JS-side cirsoc301.ts.
 *
 * Phase 2 target: Unified WASM verify_members handles both RC and steel.
 */
/**
 * The inputs the CIRSOC 301 checker needs and this app does not always have.
 *
 * ── Why this is a list and not a boolean ──────────────────────────
 *
 * A member skipped for want of a flange thickness and a member skipped for want of an ultimate
 * strength are two different problems with two different fixes: the first is a section from the
 * catalogue away, the second a material property. Reporting "not verified" for both is the kind
 * of answer that makes a user re-run the analysis, which changes nothing.
 *
 * `SteelDesignParams` types every one of these as required, so before this existed the call site
 * filled the gaps with guesses. Naming them is what let the guesses go.
 */
export type SteelInputGap =
  /** `Fu`. Needed for the tension rupture limit state. */
  | 'ultimateStrength'
  /** `h`, the overall depth. Needed for the shear area and for `ho` in the LTB length. */
  | 'depth'
  /** `b`, the flange width. */
  | 'flangeWidth'
  /** `tw`. Decides the shear area and the web slenderness. */
  | 'webThickness'
  /** `tf`. Decides the flange slenderness and the plastic modulus. */
  | 'flangeThickness'
  /**
   * `Iy` — the strong-axis inertia, in this app's naming.
   *
   * Its absence used to be papered over with `Iz`, substituting one principal inertia for the
   * other. On an IPE 200 that is a factor of 13.7, so it is listed rather than defaulted.
   */
  | 'strongAxisInertia'
  /** `Iz` — the weak-axis inertia. Every limit state starts from it. */
  | 'weakAxisInertia'
  /** `A`, the gross area. */
  | 'area';

/**
 * Section fields the steel path reads.
 *
 * Every one optional, because `AutoVerifyModelData.sections` declares only `{ id, name, b?, h? }`
 * while the runtime object carries the rest. Writing them as optional extras makes the real object
 * ASSIGNABLE to this type — no cast — where the previous code reached for `as any` and lost every
 * check on the way.
 */
type SteelSectionData = {
  a?: number; iz?: number; iy?: number; h?: number; b?: number;
  tw?: number; tf?: number; j?: number; t?: number; shape?: string;
  composition?: { profileName: string; arrangement: string; gapMm: number };
  /** Rolled or welded, as the section declares it (`Section.fabrication`). */
  fabrication?: 'rolled' | 'welded';
};
/** Material fields the steel path reads, on the same footing. */
type SteelMaterialData = { fy?: number; e?: number; fu?: number };

/**
 * Which inputs are missing for one element. Empty means the checker can run.
 *
 * Pure and exported so a surface can ask the same question the verification path asks, rather
 * than inferring it from an absent result.
 */
/** A tube's wall, which stands for its webs and its flanges: the catalogue stores the one thickness `t`. */
export function tubeWall(section: { shape?: string; t?: number }): number | undefined {
  return (section.shape === 'RHS' || section.shape === 'CHS') && section.t !== undefined && section.t > 0 ? section.t : undefined;
}

export function missingSteelInputs(
  section: SteelSectionData,
  material: SteelMaterialData,
): SteelInputGap[] {
  const gaps: SteelInputGap[] = [];
  if (material.fu == null || material.fu <= 0) gaps.push('ultimateStrength');
  if (section.h == null || section.h <= 0) gaps.push('depth');
  if (section.b == null || section.b <= 0) gaps.push('flangeWidth');
  // An angle has ONE thickness, `t` (or its catalogue part's, for a double angle): asking it for a
  // web and a flange thickness left every angle out of the steel check (`steel/angle-section.ts`).
  const ang = angleSection(section);
  if (ang.kind === 'angle') {
    // legs and thickness are known
  } else if (ang.kind === 'refused' && ang.reason === 'thickness') {
    gaps.push('flangeThickness');
  } else if (ang.kind === 'none') {
    const wall = tubeWall(section);
    if ((section.tw ?? wall) == null || (section.tw ?? wall)! <= 0) gaps.push('webThickness');
    if ((section.tf ?? wall) == null || (section.tf ?? wall)! <= 0) gaps.push('flangeThickness');
  }
  if (section.iy == null || section.iy <= 0) gaps.push('strongAxisInertia');
  // The weak axis and the area are what every limit state starts from; a section without them is
  // not a section this checker can see at all.
  if (section.iz == null || section.iz <= 0) gaps.push('weakAxisInertia');
  if (section.a == null || section.a <= 0) gaps.push('area');
  return gaps;
}

/** i18n key for a gap, so a surface never prints a raw enum. */
export const steelInputGapKey = (gap: SteelInputGap): string => `steel.inputGap.${gap}`;

export interface SteelInputCompleteness {
  elementId: number;
  gaps: SteelInputGap[];
}

/**
 * Every metallic element whose inputs are incomplete, with what is missing.
 *
 * The counterpart to the `continue` in `runSteelVerification`: skipping is defensible only if
 * something can say what was skipped. A surface that shows this is showing the difference between
 * «we checked and it failed» and «we could not check», which is the distinction the whole metallic
 * state machine exists to keep.
 */
export function steelInputCompleteness(model: AutoVerifyModelData): SteelInputCompleteness[] {
  const out: SteelInputCompleteness[] = [];
  for (const [, elem] of model.elements) {
    const section = model.sections.get(elem.sectionId);
    const material = model.materials.get(elem.materialId);
    if (!section || !material) continue;
    if (!material.fy || material.fy <= 80) continue;  // concrete, not steel
    if (materialFamilyOf(material as never, catalogueGradeFamily).family !== 'steel' || (elem as { composite?: unknown }).composite) continue;
    const gaps = missingSteelInputs(section as SteelSectionData, material as SteelMaterialData);
    if (gaps.length > 0) out.push({ elementId: elem.id, gaps });
  }
  return out;
}

/**
 * Whether the engine flagged any result's linear moments as possibly amplified past 10 % by
 * compression (#1551). The amplification runs through the joints, so it holds every member's check.
 */
export function amplifiedByCompression(results: Iterable<{ structuredDiagnostics?: ReadonlyArray<{ code?: string; phase?: string }> }>): boolean {
  for (const r of results) {
    if ((r.structuredDiagnostics ?? []).some((d) => d.code === 'known_issue' && (d.phase === 'LIN-SECOND-ORDER' || d.phase === 'LIN-SECOND-ORDER-UNBOUNDED'))) return true;
  }
  return false;
}

/** H.1 takes Mr as second-order (C.1), so a check on first-order moments the engine flagged is held, never passed. A failure stays one. */
export function heldOnFirstOrder(v: SteelVerification, amplified: boolean): SteelVerification {
  if (!amplified || v.overallStatus === 'fail') return v;
  const hold = { check: 'interaction' as const, clause: 'C.1', key: 'c301.refuse.firstOrderMoments', upperBound: false };
  return { ...v, overallStatus: 'held', notEvaluated: [...(v.notEvaluated ?? []), hold] };
}

function heldOnStays<V extends SteelVerification & { engineRecheck?: SteelEngineRecheck }>(v: V, flanges: MemberFlanges | undefined): V {
  if (v.overallStatus === 'fail' || !staysAssumed(flanges)) return v;
  return { ...v, ...(v.engineRecheck ? { engineRecheck: { ...v.engineRecheck, certifiedOk: false } } : {}), overallStatus: 'held', notEvaluated: [...(v.notEvaluated ?? []), { check: 'flexureZ' as const, clause: 'F.1', key: STAYS_REASON, upperBound: false }] };
}

/** Every steel member the checker can read has a complete set of demands, or this throws. */
export function gateSteelDemands(results3D: AnalysisResults3D, model: AutoVerifyModelData, stationDemands?: Map<number, ElementDesignDemands>): void {
  const ids = [...model.elements].filter(([, elem]) => {
    const material = model.materials.get(elem.materialId), section = model.sections.get(elem.sectionId);
    return material && section && material.fy && material.fy > 80
      && materialFamilyOf(material as never, catalogueGradeFamily).family === 'steel'
      && !(elem as { composite?: unknown }).composite && isDesigned((elem as { behaviour?: string }).behaviour)
      && steelCheckerFor(section as never).implemented;
  }).map(([id]) => id);
  completeResultDemands(results3D, ids, stationDemands, undefined, ids);
}

export function runSteelVerification(
  results3D: AnalysisResults3D,
  model: AutoVerifyModelData,
  stationDemands?: Map<number, ElementDesignDemands>,
  /**
   * The full station diagrams, when the caller has them.
   *
   * Separate from `stationDemands`, which carries only the GOVERNING station per category. F.1.1
   * needs the moment at the quarter, mid and three-quarter points of the unbraced segment, and
   * interpolating those from a handful of governing stations would produce a number that looks
   * computed and rests on a coarse sample. So the real diagram is asked for, and its absence means
   * `Cb = 1` — which the clause permits — rather than a worse estimate.
   */
  stationDiagrams?: Map<number, ElementStationResult>,
  /**
   * The length the checker uses per member, and the unbraced length for lateral-torsional
   * buckling (`engine/steel/unbraced-length.ts`). Absent: both are the element's own length.
   */
  lengths?: ReadonlyMap<number, { L: number; Lb: number; chain?: readonly number[]; freeEnd?: boolean; flanges?: MemberFlanges }>,
  amplified = false,
  spec?: SteelSpec,
  /** Check only these members, the whole model still read for their chains and ends; the caller has gated the demands (`gateSteelDemands`). */
  only?: ReadonlySet<number>,
  stiffness?: number,
): SteelVerification[] {
  const verifs: SteelVerification[] = [];
  amplified ||= !stationDemands && amplifiedByCompression([results3D]);

  if (!only) gateSteelDemands(results3D, model, stationDemands);
  for (const ef of results3D.elementForces) {
    if (only && !only.has(ef.elementId)) continue;
    const elem = model.elements.get(ef.elementId);
    if (!elem) continue;
    const section = model.sections.get(elem.sectionId);
    const material = model.materials.get(elem.materialId);
    if (!section || !material) continue;
    if (!material.fy || material.fy <= 80) continue; // RC, not steel
    // Aluminium, timber and composite members have checkers of their own (`design/materials`).
    if (materialFamilyOf(material as never, catalogueGradeFamily).family !== 'steel' || (elem as { composite?: unknown }).composite) continue;

    const nI = model.nodes.get(elem.nodeI);
    const nJ = model.nodes.get(elem.nodeJ);
    if (!nI || !nJ) continue;
    const dx = nJ.x - nI.x, dy = nJ.y - nI.y, dz = (nJ.z ?? 0) - (nI.z ?? 0);
    const L = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (L <= 0) continue;

    // A cold-formed section is CIRSOC 303's, not implemented: not checked by 301 (`member-checkers.ts`).
    if (!steelCheckerFor(section as never).implemented) continue;
    // Design follows the member's behaviour (`design/behaviour-demands.ts`).
    const behaviour = (elem as { behaviour?: string }).behaviour;
    const len = lengths?.get(ef.elementId);
    const memberLengths = () => steelMemberLengths(withTypicalAngle(elem as never, model as never, len?.L ?? L), len ?? { L, Lb: L }, withTypicalEnds(ef.elementId, memberEndsFor(ef.elementId, model as never, len?.chain), model as never));
    if (!isDesignedMember(elem as never, model.sections as never)) {
      // A member of variable section: checked station by station (`checkVariableSteelMember`).
      const vm = isDesigned((elem as { behaviour?: string }).behaviour as never) && isVariableMember(model.sections as never, elem as never)
        ? checkVariableSteelMember(ef.elementId, elem as never, model.sections as never, material as SteelMaterialData, stationDiagrams?.get(ef.elementId), taperedLengths(memberLengths(), model, spec), stiffness, spec)
        : null;
      if (vm) verifs.push(heldOnFirstOrder(vm, amplified));
      continue;
    }
    const demand = { ...maskAxialDemand(steelDemandOf(ef, stationDemands?.get(ef.elementId), stationDiagrams?.get(ef.elementId)), behaviour), stiffness };
    const segment = steelSegmentDiagram(ef.elementId, len, stationDiagrams, model);
    const v = checkSteelMember(ef.elementId, demand, section as SteelSectionData, material as SteelMaterialData,
      memberLengths(), segment, spec ? { spec } : {});
    if (v) verifs.push(heldOnFirstOrder(v, amplified));
  }

  return verifs;
}

/**
 * What one steel member has to carry: the governing compression and tension apart, the two
 * moments, the shear, and the strong-axis moment diagram for Cb.
 *
 * Compression and tension are kept APART. They used to be folded into one magnitude,
 * `max(|N_compression|, |N_tension|)`, and handed to a checker that reads a positive `Nu` as
 * compression — so every tension member was checked for buckling under its tensile force. A
 * slender brace that only ever pulls failed a compression check it never faces, and a search for
 * the lightest passing profile would have climbed the catalogue to satisfy it.
 */
export interface SteelMemberDemand {
  readonly memberId?: number;
  /** Largest compression, kN, ≥ 0. */
  Nc: number;
  /** Largest tension, kN, ≥ 0. */
  Nt: number;
  MuStrong: number;
  MuWeak: number;
  Vu: number;
  /** Shear paired with each axis (`vz` with the strong `my`, `vy` with the weak `mz`), and the strong moment by sign. */
  VuStrong?: number; VuWeak?: number; MuStrongPos?: number; MuStrongNeg?: number;
  /** Strong-axis |M| envelope per station, for F.1.1. Empty: Cb = 1. */
  diagram: StationMoment[];
  diagrams?: ReadonlyMap<number, StationMoment[]>;
  momentReaders?: ReadonlyMap<number, MomentReader>;
  diagramLength?: number;
  /**
   * The forces that act TOGETHER, one per combination and station: the interaction (H.1) is
   * rated on these. Rated on the maxima above it took the largest axial, the largest strong and
   * the largest weak moment as if they acted at once, from different combinations and stations.
   */
  concurrent?: readonly ConcurrentDemand[];
  coverage?: DemandCoverage;
  /** The share of the stiffness the analysis behind these forces took: NBR 8800 4.10 solves at 0,8. Absent, all of it. */
  stiffness?: number;
  /** Where the solver put nodes along the element, as t (`cutsOf`). */
  cuts?: readonly number[];
  tuples?: Array<{ concurrent?: ConcurrentDemand; N: number; MStrong: number; MWeak: number; VStrong: number; VWeak: number; comboId: number; comboName: string; t: number }>;
  /** Where each maximum came from, for the record. */
  governing?: { axial?: { comboId: number; comboName: string }; flexure?: { comboId: number; comboName: string }; shear?: { comboId: number; comboName: string } };
}

const tuplesOf = (concurrent: readonly ConcurrentDemand[]) => concurrent.map(d => ({ N: 0 - d.forces.n, MStrong: d.forces.my, MWeak: d.forces.mz,
  VStrong: d.forces.vz, VWeak: d.forces.vy, comboId: d.comboId, comboName: d.comboName, t: d.stationT, concurrent: d }));

export function steelDemandOf(
  ef: AnalysisResults3D['elementForces'][number],
  sd?: ElementDesignDemands,
  stations?: ElementStationResult,
): SteelMemberDemand {
  let Nc: number, Nt: number, MuStrong: number, MuWeak: number, Vu: number;
  if (sd) {
    const dems = sd.demands;
    // absValue, not the signed value: `value` is signed (compression n<0, hogging Mz-<0), so a
    // max over signed values collapses a compression-only or hogging-only demand to 0.
    const abs = (c: string) => dems.find(d => d.category === c)?.absValue ?? 0;
    Nc = abs('N_compression');
    Nt = abs('N_tension');
    MuStrong = Math.max(abs('My+'), abs('My-'));
    MuWeak = Math.max(abs('Mz+'), abs('Mz-'));
    Vu = Math.max(abs('Vy'), abs('Vz'));
  } else {
    // Endpoint fallback. Solver axial force is + tension.
    Nc = Math.max(0, -ef.nStart, -ef.nEnd);
    Nt = Math.max(0, ef.nStart, ef.nEnd);
    MuStrong = Math.max(Math.abs(ef.myStart), Math.abs(ef.myEnd));
    MuWeak = Math.max(Math.abs(ef.mzStart), Math.abs(ef.mzEnd));
    Vu = Math.max(Math.abs(ef.vyStart), Math.abs(ef.vyEnd), Math.abs(ef.vzStart), Math.abs(ef.vzEnd));
  }
  const diagram: StationMoment[] = stations ? stationMomentEnvelope(stations) : [];
  // Solver axial is + tension; the checker's is + compression. `my` is the strong axis.
  if (sd && !sd.concurrent?.length && !stations) throw new Error('Concurrent steel demands are required; an envelope cannot be verified');
  const concurrent = stations ? ConcurrentDemand.fromStations(stations) : sd?.concurrent ?? ConcurrentDemand.endpoints(ef);
  const tuples = tuplesOf(concurrent);
  const from = (cats: string[]) => {
    const d = sd?.demands.filter((x) => cats.includes(x.category)).sort((a, b) => b.absValue - a.absValue)[0];
    return d ? { comboId: d.comboId, comboName: d.comboName } : undefined;
  };
  const governing = sd ? {
    axial: from(['N_compression', 'N_tension']),
    flexure: from(['My+', 'My-', 'Mz+', 'Mz-']),
    shear: from(['Vy', 'Vz']),
  } : undefined;
  const diagrams = stations || sd?.concurrent ? new Map<number, StationMoment[]>() : undefined;
  if (diagrams) for (const d of concurrent) {
    const list = diagrams.get(d.comboId) ?? [];
    list.push({ t: d.stationT, m: d.forces.my });
    diagrams.set(d.comboId, list);
  }
  const momentReaders = new Map<number, MomentReader>();
  for (const { comboId, diagramForces } of stations?.comboResults ?? []) {
    if (diagramForces) momentReaders.set(comboId, (t, right) => evaluateDiagramAt(diagramForces, 'momentY', t, right));
  }
  const byAxis = sd
    ? { VuStrong: sd.demands.find((d) => d.category === 'Vz')?.absValue ?? 0, VuWeak: sd.demands.find((d) => d.category === 'Vy')?.absValue ?? 0,
      MuStrongPos: sd.demands.find((d) => d.category === 'My+')?.absValue ?? 0, MuStrongNeg: sd.demands.find((d) => d.category === 'My-')?.absValue ?? 0 }
    : { VuStrong: Math.max(Math.abs(ef.vzStart), Math.abs(ef.vzEnd)), VuWeak: Math.max(Math.abs(ef.vyStart), Math.abs(ef.vyEnd)) };
  return { memberId: ef.elementId, Nc, Nt, MuStrong, MuWeak, Vu, ...byAxis, diagram, diagrams, momentReaders, diagramLength: stations?.length ?? ef.length, ...(ef.pieces?.length ? { cuts: cutsOf(ef) } : {}), concurrent, ...(tuples ? { tuples } : {}), ...(governing ? { governing } : {}) };
}

function stationMomentEnvelope(stations: ElementStationResult): StationMoment[] {
  const byT = new Map<number, number>();
  for (const combo of stations.comboResults) {
    for (const st of combo.stations) {
      const prev = byT.get(st.t);
      // The first value seen STANDS, zeros included — a dropped zero endpoint would silently
      // extend the neighbour's value to the segment's edge; later combos win on |my| only.
      if (prev === undefined || Math.abs(st.my) > Math.abs(prev)) byT.set(st.t, st.my);
    }
  }
  return [...byT].map(([t, m]) => ({ t, m }));
}

/**
 * The strong-axis moment diagram over the whole UNBRACED SEGMENT, in segment-normalised `t` —
 * what F.1.1's `Cb` is written about («Mmáx … en el segmento no arriostrado»).
 *
 * ── Why this exists ─────────────────────────────────────────
 *
 * `Lb` is the CHAIN length for a member split into collinear elements at pass-through nodes
 * (`engine/steel/unbraced-length.ts`), but the station diagrams are element-local. Reading Cb
 * from one element of a chain mismatches the length the checker buckles over, and the error is
 * unconservative where the gradient is steep: the end element of a beam with a midspan point
 * load reads 1,667 (its half of the triangle falls linearly to zero) where the segment read is
 * 1,316.
 *
 * ── How the segment diagram is assembled ────────────────────
 *
 * Each chain element's envelope is placed along the chain at its geometric offset. An element
 * drawn against the chain direction (nodeJ first) is read back-to-front AND negated: its local
 * y axis points the other way, so the same physical moment carries the opposite sign and only
 * the negation keeps the stitched diagram continuous. The quarter points and the maximum are
 * then read over the segment — `tStart`/`tEnd` — which is the whole chain, except when a
 * declared `Lb` is SHORTER than the chain: then the read is bounded to a window of that length
 * centred on the element that declared it. The app does not know where along the member the
 * braces are; centring on the declaring element is the read the data supports, and it keeps the
 * segment aligned with the element whose demand the checker rates.
 *
 * Returns undefined when there is no chain to stitch or no diagrams to read — the caller then
 * falls back to the element-local diagram, which is the segment itself in that case.
 */
export interface SteelSegmentDiagram {
  byCombo?: ReadonlyMap<number, StationMoment[]>;
  momentReaders?: ReadonlyMap<number, MomentReader>;
  stations: StationMoment[];
  tStart: number;
  tEnd: number;
  extent?: { length: number; center: number };
  /** The same diagram with the moments the deflection of each element adds (`steel/member-second-order.ts`). */
  deflected?: (deflect: ElementDeflection) => SteelSegmentDiagram | undefined;
}

/** δ(t) of each combination of an element, by equilibrium on its deformed axis: on the stiffness of the member under check, or on that of `other`, an element of its chain with its own. */
type ElementDeflection = (element: ElementStationResult, other?: { sections: readonly BendingStiffnessSection[]; e: number; Lx?: number; Ly?: number }) => ReadonlyMap<number, (t: number) => number>;
type BendingStiffnessSection = Parameters<typeof bendingStiffness>[0];

/** The same length worked out twice, from the coordinates and by the engine, differs in its last digits. */
const sameLength = (a: number, b: number) => a > 0 && Math.abs(a - b) <= 64 * Number.EPSILON * b;

function steelMomentWindow(Lb: number, extent: { length: number; center: number }): { tStart: number; tEnd: number } | undefined {
  return sameLength(Lb, extent.length) ? { tStart: 0, tEnd: 1 } : undefined;
}

/** What bends an element of a chain where it is not the section, the material or the supports of the member under check, `id`. */
function stiffnessApart(at: number, id: number, model: Parameters<typeof steelSegmentDiagram>[3]): Parameters<ElementDeflection>[1] {
  const a = model.elements.get(at), b = model.elements.get(id);
  if (!a || !b || at === id) return undefined;
  if (a.sectionId === b.sectionId && a.materialId === b.materialId && a.bracing?.Lx === b.bracing?.Lx && a.bracing?.Ly === b.bracing?.Ly && a.variableSection?.sectionJ === b.variableSection?.sectionJ) return undefined;
  const sections = [a.sectionId, a.variableSection?.sectionJ].flatMap((s) => { const found = s === undefined ? undefined : model.sections?.get(s); return found ? [found as BendingStiffnessSection] : []; });
  const e = (model.materials?.get(a.materialId ?? -1) as { e?: number } | undefined)?.e;
  return sections.length && e ? { sections, e, ...a.bracing } : undefined;
}

export function steelSegmentDiagram(
  elementId: number,
  lengths: { Lb: number; chain?: readonly number[] } | undefined,
  stationDiagrams: ReadonlyMap<number, ElementStationResult> | undefined,
  model: {
    elements: ReadonlyMap<number, { nodeI: number; nodeJ: number; sectionId?: number; materialId?: number; bracing?: { Lx?: number; Ly?: number }; variableSection?: { sectionJ: number } }>;
    nodes: ReadonlyMap<number, { x: number; y: number; z?: number }>;
    sections?: ReadonlyMap<number, unknown>;
    materials?: ReadonlyMap<number, unknown>;
  },
  deflect?: ElementDeflection,
): SteelSegmentDiagram | undefined {
  const chain = lengths?.chain;
  if (!chain || chain.length < 2 || !stationDiagrams || !lengths) return undefined;

  const elems: Array<{ id: number; nodeI: number; nodeJ: number; L: number }> = [];
  for (const id of chain) {
    const e = model.elements.get(id);
    if (!e) return undefined;
    const a = model.nodes.get(e.nodeI), b = model.nodes.get(e.nodeJ);
    if (!a || !b) return undefined;
    const L = Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0));
    if (L <= 0) return undefined;
    elems.push({ id, nodeI: e.nodeI, nodeJ: e.nodeJ, L });
  }
  const total = elems.reduce((s, e) => s + e.L, 0);

  /** The node two consecutive chain elements share. */
  const shared = (a: { nodeI: number; nodeJ: number }, b: { nodeI: number; nodeJ: number }) =>
    (a.nodeI === b.nodeI || a.nodeI === b.nodeJ) ? a.nodeI : a.nodeJ;

  const stations: StationMoment[] = [];
  const byCombo = new Map<number, StationMoment[]>();
  const counts = new Map<number, number>();
  const pieceReaders = new Map<number, { end: number; read: MomentReader }[]>();
  let prefix = 0;
  let selfStart = 0;
  let selfLen = 0;
  for (let i = 0; i < elems.length; i++) {
    const e = elems[i]!;
    // The node the chain ENTERS this element through: the one shared with the previous element
    // (or, for the first, the one NOT shared with the next). An element entered through nodeJ
    // is traversed against its own drawing direction.
    const prev = elems[i - 1], next = elems[i + 1];
    const entry = prev ? shared(prev, e) : next && shared(e, next) === e.nodeI ? e.nodeJ : e.nodeI;
    const reversed = entry === e.nodeJ;
    const env = stationDiagrams.get(e.id);
    if (env) {
      for (const s of stationMomentEnvelope(env)) {
        stations.push({
          t: (prefix + (reversed ? 1 - s.t : s.t) * e.L) / total,
          m: reversed ? -s.m : s.m,
        });
      }
    }
    const bent = env && deflect?.(env, stiffnessApart(e.id, elementId, model));
    for (const c of env?.comboResults ?? []) {
      const list = byCombo.get(c.comboId) ?? [];
      const added = bent?.get(c.comboId);
      list.push(...c.stations.map(s => { const m = s.my + (added?.(s.t) ?? 0); return { t: (prefix + (reversed ? 1 - s.t : s.t) * e.L) / total, m: reversed ? -m : m }; }));
      byCombo.set(c.comboId, list);
      counts.set(c.comboId, (counts.get(c.comboId) ?? 0) + 1);
      const forces = c.diagramForces;
      if (forces) {
        const offset = prefix;
        const start = offset / total, end = (offset + e.L) / total;
        const pieces = pieceReaders.get(c.comboId) ?? [];
        pieces.push({ end, read(t, right) {
          const u = t === start ? 0 : t === end ? 1 : (t * total - offset) / e.L;
          const at = reversed ? 1 - u : u;
          const m = evaluateDiagramAt(forces, 'momentY', at, reversed !== right) + (added?.(at) ?? 0);
          return reversed ? -m : m;
        } });
        pieceReaders.set(c.comboId, pieces);
      }
    }
    if (e.id === elementId) { selfStart = prefix; selfLen = e.L; }
    prefix += e.L;
  }

  const extent = { length: total, center: (selfStart + selfLen / 2) / total };
  const window = steelMomentWindow(lengths.Lb, extent) ?? { tStart: 0, tEnd: 1 };
  for (const [id, count] of counts) if (count !== elems.length) byCombo.delete(id);
  const momentReaders = new Map<number, MomentReader>();
  for (const [id, pieces] of pieceReaders) {
    if (pieces.length !== elems.length) {
      byCombo.delete(id);
      continue;
    }
    momentReaders.set(id, (t, right) => (pieces.find(p => right ? t < p.end : t <= p.end) ?? pieces.at(-1)!).read(t, right));
  }
  return { stations, ...window, byCombo, momentReaders, extent,
    ...(deflect ? {} : { deflected: (d: ElementDeflection) => steelSegmentDiagram(elementId, lengths, stationDiagrams, model, d) }) };
}

/** The largest utilisation of a steel verification, over every limit state it ran. */
export function steelGoverningRatio(v: SteelVerification): number {
  // The checks the engine evaluated; a held one has no ratio to govern with (`steelRatio`).
  return steelRatio(v);
}

/**
 * Check one steel member for a demand, with a given section and material.
 *
 * Returns null when an input the checker needs is missing (`missingSteelInputs`). The section is
 * a parameter so a profile search can ask "would this one pass?" with the same computation the
 * verification runs. When the member sees both compression and tension, both are checked and
 * the worse is returned.
 */
/**
 * The model's end connections as the checker's `TensionConnection`: Ae with its steps, or the
 * reason it is NOT EVALUATED. A missing end says «falta la union extrema», the phrase the checker
 * already uses for a member with no connection at all.
 */
export function resolveTensionEnds(section: TensionSectionInput, ends: readonly MemberEnd[], spec?: SteelSpec): TensionConnection {
  const r = memberNetArea(section, ends);
  if ('Ae' in r) {
    const own = shearLagBySpec(section, r.perEnd, spec);
    if (own) return { resolved: own };
    return { resolved: { Ae: r.Ae, steps: ['§D.3 — Area neta efectiva, de la union extrema del modelo:', ...r.steps], messages: [{ key: 'steel.tc.calc.aeTitle' }, ...r.messages] } };
  }
  if ('missing' in r) {
    const where = r.missing.map((e) => `barra ${e.elementId} extremo ${e.end.toUpperCase()}`).join(', ');
    const ends = r.missing.map((e) => `#${e.elementId} ${e.end.toUpperCase()}`).join(', ');
    return {
      refused: `falta la union extrema (${where}): agujeros y coeficiente U de D.3`,
      refusedMessage: { key: 'c301.refuse.endsMissing', params: { ends } },
    };
  }
  return {
    refused: `barra ${r.at.elementId} extremo ${r.at.end.toUpperCase()}: ${r.refused.message}`,
    refusedMessage: { key: 'c301.refuse.endRefused', params: { end: `#${r.at.elementId} ${r.at.end.toUpperCase()}`, reason: { key: `steel.tc.refuse.${r.refused.code}` } } },
  };
}

/** A tapered member's lengths, with each end connection read on the section of its own end: the one that leaves least governs. */
function taperedLengths(lengths: ReturnType<typeof steelMemberLengths>, model: Parameters<typeof runSteelVerification>[1], spec?: SteelSpec): Parameters<typeof checkSteelMember>[4] {
  const { tensionEnds: ends = [], ...rest } = lengths;
  const sectionOf = ({ elementId, end }: MemberEnd) => {
    const e = model.elements.get(elementId) as { sectionId: number; variableSection?: { sectionJ: number } };
    return model.sections.get(end === 'j' && isVariableMember(model.sections as never, e as never) ? e.variableSection!.sectionJ : e.sectionId) as TensionSectionInput;
  };
  if (!ends.length) return rest;
  if (ends.some((end) => !end.connection)) return { ...rest, tensionConnection: resolveTensionEnds(sectionOf(ends[0]!), ends, spec) };
  const each = ends.map((end) => resolveTensionEnds(sectionOf(end), [end], spec));
  return { ...rest, tensionConnection: each.find((c) => !c.resolved) ?? each.reduce((least, c) => (c.resolved!.Ae < least.resolved!.Ae ? c : least)) };
}

/**
 * A member of variable section, by the stress ratio at each station: the forces there against the
 * section there, with the member's lengths and Cb = 1. CIRSOC 301 gives no method for
 * non-prismatic members; this is the usual approximation, and it gives up the moment-gradient
 * benefit so a station's section is not credited with the whole member's diagram. The worst
 * station is returned, labelled.
 */
export function checkVariableSteelMember(
  elementId: number,
  elem: { sectionId: number; variableSection?: { sectionJ: number }; behaviour?: string; bracing?: SteelBracing },
  sections: ReadonlyMap<number, import('../store/model.svelte').Section>,
  material: SteelMaterialData,
  stations: ElementStationResult | undefined,
  lengths: Parameters<typeof checkSteelMember>[4],
  reduction = 1,
  spec?: SteelSpec,
): SteelVerification | null {
  const source = stations ?? { elementId, length: lengths.L, stationTs: [], comboResults: [] };
  const whole = ConcurrentDemand.completeStations(source).map(row => ({
    demand: maskAxialDemand({ Nc: 0, Nt: 0, concurrent: [row.demand] }, elem.behaviour).concurrent[0]!,
  }));
  const along = whole.values.map(row => row.demand);
  const stiffness = along.flatMap(d => { const sec = steelSectionAt(sections, elem as never, d.stationT); return sec && material.e ? [bendingStiffness(sec as never, material.e, reduction)] : []; });
  // The most flexible section stands for the whole member: the deflection is never read short.
  const bent = withMemberDeflection(along, source.length, { strong: Math.min(...stiffness.map(x => x.strong)), weak: Math.min(...stiffness.map(x => x.weak)) },
    { cuts: cutsOf(stations?.comboResults[0]?.diagramForces), strong: elem.bracing?.Lx, weak: elem.bracing?.Ly });
  const deflected = new Map(along.map((d, i) => [d, bent.demands[i]!]));
  const byStation = whole.map(row => ({ demand: deflected.get(row.demand)! })).partition(row => row.stationT);
  const ts = [...byStation.keys()].sort((a, b) => a - b);
  let worst: SteelVerification | null = null;
  const unread: number[] = [], read: SteelVerification[] = [];
  for (const t of ts) {
    const complete = byStation.get(t)!;
    const concurrent = complete.values.map(row => row.demand);
    const at = concurrent.map(d => d.forces);
    const demand: SteelMemberDemand = {
      Nc: Math.max(0, ...at.map((x) => -x.n)), Nt: Math.max(0, ...at.map((x) => x.n)),
      MuStrong: Math.max(...at.map((x) => Math.abs(x.my))), MuWeak: Math.max(...at.map((x) => Math.abs(x.mz))),
      Vu: Math.max(...at.map((x) => Math.max(Math.abs(x.vy), Math.abs(x.vz)))),
      VuStrong: Math.max(...at.map((x) => Math.abs(x.vz))), VuWeak: Math.max(...at.map((x) => Math.abs(x.vy))),
      diagram: [],
      concurrent,
    };
    const sec = steelSectionAt(sections, elem as never, t);
    const v = sec && checkCompleteSteelMember(complete, [elementId, demand, sec as unknown as SteelSectionData, material, lengths, undefined, spec ? { spec } : {}]);
    if (!v) { unread.push(t); continue; }
    read.push(v);
    if (!worst || worseSteel(worst, v) === v) {
      worst = { ...v, steps: [`Barra de sección variable: estación t = ${t.toFixed(2)}, sección ${(sec as { name?: string }).name ?? ''}, Cb = 1 (método de cociente por estación).`, ...v.steps] };
    }
  }
  return worst && heldOnStays(heldOnUnreadStation(heldOnMemberDeflection(withDeflectionStated(eachWhereWorst(worst, read), bent), bent.unbounded), unread), lengths.flanges);
}

/**
 * The lengths a steel member is checked with: the deduced or declared ones (`unbraced-length.ts`),
 * its K factors, the bracing it states per flange and per axis, the end connections that decide
 * tension rupture (`memberEndsFor`, `Element.tensionConnection`: the one model of the connection
 * data) and how an angle is loaded (`Element.angleCompression`). One function, so the check and
 * the profile search read the same member.
 */
export function steelMemberLengths(
  e: { kStrong?: number; kWeak?: number; bracing?: SteelBracing; angleCompression?: AngleCompressionInput; steelLoadHeight?: 'web' | 'topFlange'; steelSlenderness?: SteelSlendernessData },
  base: { L: number; Lb: number; freeEnd?: boolean; flanges?: MemberFlanges },
  tensionEnds?: readonly MemberEnd[],
) {
  const br = e.bracing;
  const { flanges: run, ...lengths } = base;
  const flanges = run ?? elementFlanges(base.L, base.Lb, br);
  return {
    ...lengths,
    ...(flangesStated(flanges) ? { flanges, Lb: flanges.top.Lb, LbNeg: flanges.bottom.Lb } : {}),
    ...(e.kStrong !== undefined ? { Kx: e.kStrong } : {}), ...(e.kWeak !== undefined ? { Ky: e.kWeak } : {}),
    ...(br?.Lx ? { Lx: br.Lx } : {}), ...(br?.Ly ? { Ly: br.Ly } : {}),
    ...(tensionEnds ? { tensionEnds } : {}),
    ...(e.angleCompression ? { angle: e.angleCompression } : {}),
    ...(e.steelLoadHeight ? { loadPosition: e.steelLoadHeight } : {}),
    ...(e.steelSlenderness ? { slenderness: e.steelSlenderness } : {}),
  };
}

export function checkSteelMember(
  elementId: number,
  demand: SteelMemberDemand,
  section: SteelSectionData & { shape?: string },
  material: SteelMaterialData,
  lengths: {
    L: number; Lb: number; Kx?: number; Ky?: number; freeEnd?: boolean;
    /**
     * The end connection for tension rupture (D.2(b), D.3). The model holds none, so absent —
     * the usual case — a member in tension is NOT EVALUATED rather than given Ae = Ag.
     */
    tensionConnection?: TensionConnection;
    /**
     * The member ends whose connection decides rupture (`memberEndsFor`), each with the model's
     * description or none. Resolved here against THIS section — so a candidate profile in the
     * optimiser gets its own An and U — into `tensionConnection`. An end without a description
     * leaves the tension check NOT EVALUATED, as before.
     */
    tensionEnds?: readonly MemberEnd[];
    /** How an angle is loaded and connected (E.5, E.6), from `Element.angleCompression`. */
    angle?: AngleCompressionInput;
    /** Lb of the bottom flange (negative moments), and the per-axis buckling lengths, m. */
    LbNeg?: number; Lx?: number; Ly?: number;
    /** Each flange's holds along the member, when it states any: a Lb and a Cb window per stretch. */
    flanges?: MemberFlanges;
    /** Where the transverse load acts (F.2.2), as the member declares it (`Element.steelLoadHeight`). */
    loadPosition?: 'web' | 'topFlange';
    /** D.1 and E.2 data the member declares (`Element.steelSlenderness`). */
    slenderness?: SteelSlendernessData;
  },
  /**
   * The moment diagram over the unbraced SEGMENT (`steelSegmentDiagram`), when the member is a
   * chain of elements. Absent, `demand.diagram` — the element-local envelope — is read, which
   * is the segment itself when `Lb` is the element's own length.
   */
  segment?: SteelSegmentDiagram,
  /**
   * `screen: true` — a search screening candidates: no calculation trace and no gate. Its pass is
   * provisional (`engineRecheck.screened`); the search must confirm what it picks without it.
   */
  opts: { screen?: boolean; spec?: SteelSpec } = {},
): (SteelVerification & { engineRecheck: SteelEngineRecheck }) | null {
  const concurrent = steelConcurrentDemands(demand, elementId);
  requireDemandInventories(concurrent, elementId);
  const coverage = demandCoverage({}, concurrent);
  const memberId = demand.memberId;
  if (memberId !== undefined && memberId !== elementId) throw new IncompleteConcurrentDemandError([{ code: 'missing-scope', elementId }]);
  const complete = CompleteDemandSet.require(memberDemandScope(memberId === undefined ? [] : [{ elementId, ...coverage }]),
    concurrent.map(d => ({ elementId: memberId ?? d.elementId, comboId: d.comboId, stationT: d.stationT, demand: d, inventory: d.inventory })),
    undefined, memberId === undefined ? undefined : [memberId]).forMembers([elementId]);
  const v = checkCompleteSteelMember(complete, [elementId, demand, section, material, lengths, segment, opts]);
  return v && heldOnStays(v, lengths.flanges);
}

function checkCompleteSteelMember(
  complete: CompleteDemandSet<{ elementId: number; comboId: number; stationT: number; demand: ConcurrentDemand }>,
  [elementId, straight, section, material, lengths, straightSegment, opts = {}]: Parameters<typeof checkSteelMember>,
): (SteelVerification & { engineRecheck: SteelEngineRecheck }) | null {
  const { L, Lb } = lengths;
  /*
   * ── The DEMAND side of the axis mapping, which crosses the same way ──
   *
   * The inertia swap below (`Iz ← section.iy`) exists because the checker's names and
   * this app's names cross — and the demands must cross with them, because each moment
   * is rated against the capacity of the axis it bends about:
   *
   *   solver `my` bends over the section depth and pairs with `iy` — the STRONG axis of
   *   an unrolled tall section (types-3d.ts; solver-service forces local z = global up,
   *   «gravity → My») — so it is the checker's `Muz`, the moment the lateral-torsional
   *   buckling check runs on. Solver `mz` pairs with `iz`, the weak axis → `Muy`.
   *
   * This used to send `Muz ← mz` and `Muy ← my` straight through while the inertias were
   * already crossed, and both directions of the error were live. A gravity-loaded IPE
   * beam carries its whole moment in `my` with `mz ≡ 0`: the strong-axis check (with
   * LTB) ran on zero and passed vacuously — a 6 m unbraced IPE 200 at 7 kN·m is past its
   * elastic-LTB capacity and reported ratio 0,00 — while the real moment was rated
   * against the WEAK-axis modulus (φMn 9,01 kN·m against 44,34 kN·m strong), reporting
   * ratio 2,22 FAIL on a beam at 45 % of its true capacity.
   *
   * `VuMax` does not cross: the checker's single shear check rates the web area against
   * the larger of the two shear components, and an envelope of both is conservative
   * regardless of which axis produced it.
   */

  /*
   * ── Inputs are required, not invented ────────────────────────────
   *
   * This block used to fill every missing property with a guess: `Fu = 1.25·Fy`, `h = 0.3`,
   * `b = 0.15`, `tw = b/10`, `tf = b/15`, `Iy = Iz`, `J = 0`. Seven substitutions, none of
   * them sourced, feeding a checker whose output is a capacity.
   *
   * A guessed thickness is not a conservative simplification — it decides the section
   * classification and the shear area — and `Iy = Iz` was the worst of them: it substituted
   * one principal inertia for the other, which on an IPE 200 is a factor of 13.7.
   *
   * So the element is SKIPPED when an input is missing, which is what this loop already does
   * for a member with no section, no material, or a concrete strength. Skipping is not silence:
   * `steelInputCompleteness()` below reports exactly which elements were left out and why, so a
   * surface can say it instead of a user wondering where their steel went.
   */
  const gaps = missingSteelInputs(section as SteelSectionData, material as SteelMaterialData);
  if (gaps.length > 0) return null;

  const analysed = complete.values.map(r => r.demand);
  if (!analysed.length) throw new Error('Concurrent steel demands are required; an envelope cannot be verified');
  const { demand, bent, deflect } = withOwnDeflection({ ...straight, concurrent: analysed }, lengths, section, material.e!);
  const concurrent = demand.concurrent!;
  const segment = concurrent !== analysed && straightSegment?.deflected ? straightSegment.deflected(deflect) : straightSegment;
  const cb = new Map<string, number | undefined>();
  // One object per set of data, so that the demands under the same data are asked of the engine together.
  const read = new Map<SteelDesignParams, Map<string, SteelDesignParams>>();
  const paramsAt = (p: SteelDesignParams, d: ConcurrentDemand): SteelDesignParams => {
    const { Cb: _old, ...rest } = p;
    void _old;
    const signed = steelParamsForDemand(rest, d.section('My'));
    if (!Number.isFinite(d.stationX)) return signed;
    const diagramLength = segment?.extent?.length ?? demand.diagramLength ?? L;
    const flange = lengths.flanges?.[d.my < 0 ? 'bottom' : 'top'];
    const local = !!flange && flange.source !== 'deduced';
    const stretches = local ? flangeSegmentsAt(flange, d.stationT) : [];
    const own = stretches.length ? { ...signed, Lb: Math.max(...stretches.map(s => s.Lb)) } : signed;
    const windows = local ? (stretches.length && stretches.every(s => s.window && s.Lb > 0) ? stretches.map(s => s.window!) : []) : (() => {
      const window = segment?.extent ? steelMomentWindow(own.Lb, segment.extent)
        : segment ? sameLength(own.Lb, diagramLength) && segment.tStart === 0 && segment.tEnd === 1
          ? { tStart: 0, tEnd: 1 } : undefined
        : steelMomentWindow(own.Lb, { length: diagramLength, center: 0.5 });
      return window ? [window] : [];
    })();
    const key = `${d.comboId}|${own.Lb}|${windows.map(w => `${w.tStart}:${w.tEnd}`).join(',')}`;
    if (!cb.has(key)) {
      const chain = segment && !local ? segment : undefined;
      const stations = chain ? chain.byCombo?.get(d.comboId) ?? [] : demand.diagrams?.get(d.comboId) ?? [];
      const read = (chain ? chain.momentReaders : demand.momentReaders)?.get(d.comboId);
      const factors = windows.map(window => {
        if (!cirsoc301InputsAvailable()) return undefined;
        const cantileverFreeEnd = lengths.freeEnd === true;
        const ordinates = read && !cantileverFreeEnd
          ? momentGradientStations(stations, read, window.tStart, window.tEnd) : stations;
        return momentGradient({ stations: ordinates, ...window, shape: section.shape, cantileverFreeEnd });
      });
      cb.set(key, factors.length && factors.every(g => g?.basis === 'computed') ? Math.min(...factors.map(g => g!.cb)) : undefined);
    }
    const same = read.get(p) ?? new Map<string, SteelDesignParams>(), side = `${key}|${d.my < 0}`;
    if (!read.has(p)) read.set(p, same);
    if (!same.has(side)) {
      const factor = cb.get(key);
      same.set(side, factor === undefined ? own : { ...own, Cb: opts.spec === 'bnbc2020-steel' ? Math.min(factor, BNBC_CB_MAX) : factor });
    }
    return same.get(side)!;
  };

  const sdp: SteelDesignParams = {
    ...(opts.spec ? { spec: engineSpec(opts.spec) } : {}),
    Fy: material.fy!,
    Fu: (material as SteelMaterialData).fu!,
    E: (material as SteelMaterialData).e!,
    A: (section as SteelSectionData).a!,
    /*
     * ── The axis mapping, which is a SWAP and not a typo ───────────
     *
     * `SteelDesignParams` documents `Iz` as «inercia eje fuerte» and `Iy` as «eje debil».
     * This app's convention is the other way round: `section.iy` is about Y horizontal — the
     * `b·h³/12` term, so the STRONG axis of a tall section — and `section.iz` is about Z
     * vertical, the weak one. See `data/section-shapes.ts`, whose `case 'rect'` labels both.
     *
     * The two names therefore cross. This used to pass them straight through, and the
     * consequence was not cosmetic: `checkSteelFlexure` takes `ry = √(Iy/A)` as the WEAK-axis
     * radius of gyration and sets `Lp = 1.76·ry·√(E/Fy)` from it. Fed the strong axis, `ry` came
     * out √13.7 ≈ 3.7× too large on an IPE 200, `Lp` with it, and a beam that needed a
     * lateral-torsional reduction was judged to be inside the plateau — unconservative.
     *
     * Compression was unaffected, because it takes `max(KLrx, KLry)` and a maximum does not
     * care which name each came under. Only the narrative in `steps` was mislabelled there.
     */
    Iz: (section as SteelSectionData).iy!,   // checker's STRONG  <- app's strong
    Iy: (section as SteelSectionData).iz!,   // checker's WEAK    <- app's weak
    h: section.h!,
    b: section.b!,
    tw: (section as SteelSectionData).tw ?? tubeWall(section as SteelSectionData)!,
    tf: (section as SteelSectionData).tf ?? tubeWall(section as SteelSectionData)!,
    /*
     * `L` and `Lb` come from the caller (`engine/steel/unbraced-length.ts`): a member split into
     * elements at nodes where nothing else attaches is ONE unbraced length, because such a node
     * has nothing to brace it with; a declared `lb` replaces the lateral-torsional one. Nothing
     * here treats a member that frames in as a brace — that is the code's provision to make, not
     * geometry's (`docs/handoffs/m2-lb-assumption.md`), so the default stays the conservative
     * whole length it always was.
     */
    L, Lb,
    // Only when F.1.1 was actually evaluated. Every other basis means «use the permitted 1,0»,
    // and passing 1,0 explicitly would make the steps claim a computation that did not happen.
    // J, Cw, Zx and Zy from the section's own data or geometry (`steel/section-constants.ts`):
    // the catalogue's rolled shapes carry no J, which dropped F.2-4's torsional term, and the
    // checker's own Z formula is an I-shape's applied to every shape.
    ...(() => {
      const k = steelSectionConstants(section as never);
      return {
        ...(k.J > 0 ? { J: k.J } : {}),
        ...(k.Cw !== undefined ? { Cw: k.Cw } : {}),
        ...(k.Zx !== undefined ? { Zx: k.Zx } : {}),
        ...(k.Zy !== undefined ? { Zy: k.Zy } : {}),
        ...(k.c !== undefined ? { c: k.c } : {}),
        ...(k.Sy !== undefined ? { Sy: k.Sy } : {}),
      };
    })(),
    // The section family selects the Table B.4.1 classification (Q of §E.7, §F.2–F.6). A shape it
    // cannot classify ('C' cold-formed, …) comes back NOT EVALUATED rather than as an I-section.
    // A section without a shape is not taken as an I: the adapter has the engine refuse it. The
    // load height of F.2.2 is the member's declaration (`lengths.loadPosition`); undeclared, it
    // is read as `cirsoc301-verdict.ts` says (top flange, and the web where that fails).
    // A solid round bar is a CHS whose wall reaches its centre; the checker reads it as a tie.
    ...(section.shape !== undefined ? { shape: isSolidCircle(section as never) ? 'rod' : section.shape } : {}),
    /*
     * Rolled or welded: the section's declaration (`Section.fabrication`), or, when it makes none,
     * both readings (`withUndeclaredData`, `cirsoc301-verdict.ts`). Never inferred from the
     * catalogue the profile came from: a family's name says how it is usually made, not how this
     * member is (main took «not from a rolled catalogue» as welded and the rest as rolled).
     */
    ...((section as SteelSectionData).fabrication !== undefined ? { builtUp: (section as SteelSectionData).fabrication === 'welded' } : {}),
    // Effective-length factors: stated on the member, or 1,0 (sway-prevented / direct analysis).
    ...(lengths.Kx !== undefined ? { Kx: lengths.Kx } : {}),
    ...(lengths.Ky !== undefined ? { Ky: lengths.Ky } : {}),
    ...(lengths.tensionConnection ? { tensionConnection: lengths.tensionConnection } : {}),
    ...(!lengths.tensionConnection && lengths.tensionEnds ? { tensionConnection: resolveTensionEnds(section as TensionSectionInput, lengths.tensionEnds, opts.spec) } : {}),
    // Per-flange and per-axis lengths where the member states them. Without the moment by sign,
    // the adapter takes the longer of the two flange lengths for both signs, on the safe side.
    ...(lengths.LbNeg !== undefined ? { LbNeg: lengths.LbNeg } : {}),
    ...(lengths.Lx !== undefined ? { Lx: lengths.Lx } : {}), ...(lengths.Ly !== undefined ? { Ly: lengths.Ly } : {}),
    ...(lengths.loadPosition ? { loadPosition: lengths.loadPosition } : {}),
    ...(lengths.slenderness?.dynamicActions !== undefined ? { dynamicActions: lengths.slenderness.dynamicActions } : {}),
    ...(lengths.slenderness?.sizedByTension ? { sizedByTension: true } : {}),
    ...(lengths.slenderness?.pretensioned ? { pretensioned: true } : {}),
  };
  // Angles: one thickness, the legs, and the member's E.5/E.6 data. An arrangement the checker
  // does not cover goes in under its own name, which the engine refuses by name.
  const ang = angleSection(section as SteelSectionData, lengths.angle);
  if (ang.kind === 'angle') {
    Object.assign(sdp, { shape: ang.shape, angle: ang.angle, tw: ang.t, tf: ang.t, h: ang.h, b: ang.b });
  } else if (ang.kind === 'refused') {
    sdp.shape = `angle-${ang.detail ?? ang.reason}`;
  }
  Object.assign(sdp, withDesignWall(sdp, opts.spec, (section as { profileFamily?: string }).profileFamily));


  // An I or a channel takes each shear on its own elements (G.2 web, G.6 flanges); any other
  // shape keeps the envelope of both on the web, as before.
  const flanged = steelShapeOf(sdp.shape) === 'I' || steelShapeOf(sdp.shape) === 'U'
    || (opts.spec === 'nbr8800-2024' && (sdp.shape === 'RHS' || sdp.shape === 'box'));
  // Muz/Muy are the CHECKER's names (strong/weak); the values come from the solver's
  // my/mz channels — the same cross the inertias take above. The checker's axial sign is
  // + compression.
  /*
   * The member with every datum stated: compression and tension apart, the worse by verdict first
   * (a run left unevaluated must not hide behind a higher ratio), then H.1 on the forces that act
   * together. Read once per value of a datum the member does not state (`withUndeclaredData`).
   */
  const checkAs = (p: SteelDesignParams): SteelVerification => {
    const inputs = concurrent.map(d => ({
      elementId, demand: d.section('My'), combinedShear: !flanged, params: paramsAt(p, d),
    }));
    const checked = verifyFlangeCases(inputs, { trace: false });
    const runs = checked.map(c => c.verification);
    const baseIndex = runs.indexOf(runs.reduce(worseSteelVerification));
    const location = (k: number) => ({ comboId: concurrent[k]!.comboId, comboName: concurrent[k]!.comboName, t: concurrent[k]!.stationT });
    const governingCombos: NonNullable<SteelVerification['governingCombos']> = {};
    const keys = ['tension', 'compression', 'flexureZ', 'flexureY', 'shear', 'shearWeak', 'slenderness'] as const;
    type CheckKey = typeof keys[number];
    const indices = new Map<CheckKey, number>();
    const labels = { tension: 'tension', compression: 'compression', flexureZ: 'flexure', flexureY: 'flexureY', shear: 'shear', shearWeak: 'shearWeak', slenderness: 'slenderness' } as const;
    for (const key of keys) {
      let found: SteelVerification[CheckKey] | undefined;
      let index = 0;
      const magnitude = (x: NonNullable<SteelVerification[CheckKey]>) => 'Pu' in x ? x.Pu : 'Mu' in x ? x.Mu : 'KLr' in x ? x.KLr : x.Vu;
      const rank = (x: { status: string }) => x.status === 'fail' ? 3 : x.status === 'held' ? 2 : x.status === 'warn' ? 1 : 0;
      for (const [k, r] of runs.entries()) {
        const x = r[key];
        if (!x) continue;
        const ratio = Number.isNaN(x.ratio) ? Infinity : x.ratio;
        const previous = found && (Number.isNaN(found.ratio) ? Infinity : found.ratio);
        if (!found || rank(x) > rank(found) || rank(x) === rank(found)
          && (ratio > previous! || ratio === previous && magnitude(x) > magnitude(found))) {
          found = x;
          index = k;
        }
      }
      if (found) {
        indices.set(key, index);
        governingCombos[labels[key]] = location(index);
      }
    }
    // An interaction H.1 could not evaluate (Infinity) governs over a pass, never over a failure.
    const interactionRank = (r: number) => (!Number.isFinite(r) ? 2 : r > 1 ? 3 : 0);
    let interactionIndex = 0;
    for (let i = 1; i < checked.length; i++) {
      const a = checked[i]!.interactionRatio, b = checked[interactionIndex]!.interactionRatio;
      if (interactionRank(a) > interactionRank(b) || (interactionRank(a) === interactionRank(b) && a > b)) interactionIndex = i;
    }
    const selected = [...new Set([baseIndex, ...indices.values(), interactionIndex])]
      .filter(i => runs[i]!.engine.available);
    const traced = opts.screen ? [] : verifyFlangeCases(selected.map(i => inputs[i]!), { trace: true });
    const detailed = new Map(selected.map((index, i) => [index, traced[i]]));
    const runAt = (index: number): SteelVerification => detailed.get(index)?.verification ?? runs[index]!;
    const pick = <K extends CheckKey>(key: K): SteelVerification[K] => {
      const index = indices.get(key);
      return index === undefined ? undefined as SteelVerification[K] : runAt(index)[key];
    };
    const base = runAt(baseIndex);
    const shear = pick('shear');
    const combined = { ...base, tension: pick('tension'), compression: pick('compression'), flexureZ: pick('flexureZ'),
      flexureY: pick('flexureY'), shear, shearWeak: pick('shearWeak'), slenderness: pick('slenderness'), governingCombos,
      Muz: demand.MuStrong, Muy: demand.MuWeak, Vu: shear.Vu };
    return withDeflectionStated(withConcurrentInteraction(combined, concurrent, d => paramsAt(p, d), interactionIndex,
      detailed.get(interactionIndex)?.interaction), bent);
  };
  const v = heldOnMemberDeflection(withUndeclaredData(sdp, checkAs), bent.unbounded);
  if (opts.spec === 'nbr8800-2024' && !opts.screen) {
    return { ...v, engineRecheck: { certified: false, certifiedOk: false, disagrees: false, unavailable: false } };
  }
  if (opts.screen) {
    return { ...v, engineRecheck: { certified: false, certifiedOk: false, disagrees: false, unavailable: !v.engine.available, screened: true } };
  }
  /*
   * The engine's certified check confirms a pass on the exact inputs and demands it was read
   * under (`cirsoc301-engine-gate.ts`), or the pass is withdrawn. With the forces of every
   * combination and station (`demand.tuples`) those are the demands: each is a state of forces
   * that act together, every individual check's maximum is one of them, and H.1 above was read
   * on them. Without them, the maxima as the checks read them. A Lb per flange: each sign of the
   * strong-axis moment with its flange.
   */
  // Every reading the verdict rests on (each value of an undeclared datum that was read).
  const inputs = v.inputs?.length ? v.inputs : [sdp];
  const cases = inputs.map(q => ({ ...q, Lb: sdp.Lb, LbNeg: sdp.LbNeg })).flatMap(q => concurrent.map(d => ({ params: paramsAt(q, d), demands: [{
    Nu: 0 - d.n, Muz: d.my, Muy: d.mz,
    Vu: flanged ? Math.abs(d.vz) : Math.max(Math.abs(d.vz), Math.abs(d.vy)),
    ...steelTorsion(q, d.tq),
  }] })));
  return engineGateSteelCases(v, cases);
}

/**
 * `demand` with the moments the member's own deflection adds under compression, by the stiffness
 * of `section` (E in MPa): in its forces, its maxima and its diagrams.
 */
export function withOwnDeflection(
  demand: SteelMemberDemand, lengths: { L: number; Lx?: number; Ly?: number }, section: Parameters<typeof bendingStiffness>[0], e: number,
): { demand: SteelMemberDemand; bent: MemberDeflection; deflect: ElementDeflection } {
  const length = demand.diagramLength ?? lengths.L, holds = { strong: lengths.Lx, weak: lengths.Ly };
  const ei = bendingStiffness(section, e, demand.stiffness, !!lengths.Ly && lengths.Ly < length * (1 - 1e-9));
  const deflect: ElementDeflection = (x, other) => {
    const cuts = cutsOf(x.comboResults[0]?.diagramForces), along = ConcurrentDemand.fromStations(x);
    if (!other) return withMemberDeflection(along, x.length, ei, { ...holds, cuts }).strong;
    const own = other.sections.map((s) => bendingStiffness(s, other.e, demand.stiffness, !!other.Ly && other.Ly < x.length * (1 - 1e-9)));
    return withMemberDeflection(along, x.length, { strong: Math.min(...own.map(k => k.strong)), weak: Math.min(...own.map(k => k.weak)) }, { strong: other.Lx, weak: other.Ly, cuts }).strong;
  };
  const straight = demand.concurrent ?? [];
  const bent = withMemberDeflection(straight, length, ei, { ...holds, cuts: demand.cuts });
  if (bent.demands === straight) return { demand, bent, deflect };
  const concurrent = bent.demands, largest = (of: (d: ConcurrentDemand) => number) => concurrent.reduce((m, d) => Math.max(m, of(d)), 0);
  const plus = (id: number, t: number) => bent.strong.get(id)?.(t) ?? 0;
  return { bent, deflect, demand: {
    ...demand, concurrent, ...(demand.tuples ? { tuples: tuplesOf(concurrent) } : {}),
    MuStrong: Math.max(demand.MuStrong, largest(d => Math.abs(d.my))), MuWeak: Math.max(demand.MuWeak, largest(d => Math.abs(d.mz))),
    ...(demand.MuStrongPos !== undefined ? { MuStrongPos: Math.max(demand.MuStrongPos, largest(d => d.my)) } : {}),
    ...(demand.MuStrongNeg !== undefined ? { MuStrongNeg: Math.max(demand.MuStrongNeg, largest(d => -d.my)) } : {}),
    ...(demand.diagrams ? { diagrams: new Map([...demand.diagrams].map(([id, list]) => [id, list.map(s => ({ t: s.t, m: s.m + plus(id, s.t) }))])) } : {}),
    ...(demand.momentReaders ? { momentReaders: new Map([...demand.momentReaders].map(([id, read]): [number, MomentReader] => [id, (t, right) => read(t, right) + plus(id, t)])) } : {}),
  } };
}

/** What δ adds in combination `comboId`, or in the one it adds most to, as a step of the working; null where it does not show. */
export function deflectionStated(bent: MemberDeflection, comboId?: number): EngineMessage | null {
  const g = bent.readings.filter(r => (comboId === undefined || r.comboId === comboId) && r.second > r.first * 1.0005).reduce<(typeof bent.readings)[number] | null>((w, r) => (!w || r.second - r.first > w.second - w.first ? r : w), null);
  return g && { key: 'c301.memberDeflection', params: { ratio: g.ratio.toFixed(3), first: g.first.toFixed(1), second: g.second.toFixed(1) } };
}

function withDeflectionStated(v: SteelVerification, bent: MemberDeflection): SteelVerification {
  const stated = v.interaction && deflectionStated(bent, v.governingCombos?.interaction?.comboId);
  if (!stated) return v;
  const working = v.interaction!.messages ?? [], key = working.some(m => m.key.startsWith('a360.')) ? stated.key.replace('c301.', 'a360.') : stated.key;
  return { ...v, interaction: { ...v.interaction!, messages: [...working, { ...stated, key }] } };
}

const COMBO_OF = { tension: 'tension', compression: 'compression', flexureZ: 'flexure', flexureY: 'flexureY', shear: 'shear', shearWeak: 'shearWeak', slenderness: 'slenderness', interaction: 'interaction' } as const;

/** `worst` with each check from the station where that check is worst: a slender end does not show its own bending for the span's. */
function eachWhereWorst(worst: SteelVerification, read: readonly SteelVerification[]): SteelVerification {
  const out: SteelVerification = { ...worst, governingCombos: { ...worst.governingCombos } };
  for (const k of Object.keys(COMBO_OF) as (keyof typeof COMBO_OF)[]) {
    for (const v of read) {
      const a = out[k], b = v[k];
      if (!b || (a && (steelSeverity(b.status) - steelSeverity(a.status) || b.ratio - a.ratio) <= 0)) continue;
      Object.assign(out, { [k]: b });
      Object.assign(out.governingCombos!, { [COMBO_OF[k]]: v.governingCombos?.[COMBO_OF[k]] });
    }
  }
  return out;
}

/** A member with a station no check can read is held, never passed on the others. A failure stays one. */
function heldOnUnreadStation(v: SteelVerification, unread: readonly number[]): SteelVerification {
  if (!unread.length || v.overallStatus === 'fail') return v;
  const hold = { check: 'interaction' as const, clause: v.interaction?.equation ?? 'H.1', key: 'c301.refuse.unreadStation', params: { t: unread[0]!.toFixed(2) }, upperBound: false };
  return { ...v, overallStatus: 'held', notEvaluated: [...(v.notEvaluated ?? []), hold] };
}

/** At its Euler load between supports no moment bounds what the deflection adds, so the member is held, never passed. A failure stays one. */
function heldOnMemberDeflection(v: SteelVerification, past: MemberDeflection['unbounded']): SteelVerification {
  if (!past || v.overallStatus === 'fail') return v;
  const hold = { check: 'interaction' as const, clause: v.interaction?.equation ?? 'H.1', key: UNBOUNDED_DEFLECTION, upperBound: false };
  return { ...v, overallStatus: 'held', notEvaluated: [...(v.notEvaluated ?? []), hold] };
}

function steelConcurrentDemands(demand: SteelMemberDemand, elementId: number): readonly ConcurrentDemand[] {
  if (demand.concurrent) return demand.concurrent;
  const length = demand.diagramLength;
  const physicalLength = length !== undefined && Number.isFinite(length) && length > 0 ? length : NaN;
  return ConcurrentDemand.fromMemberTuples((demand.tuples ?? []).map(t => ({ elementId, coverage: t.concurrent?.coverage, inventory: t.concurrent?.inventory, comboId: t.comboId, comboName: t.comboName, forces: {
    n: -t.N, my: t.MStrong, mz: t.MWeak, vy: t.VWeak, vz: t.VStrong, torsion: t.concurrent?.forces.torsion ?? 0, t: t.t, x: t.t * physicalLength,
  } })), elementId, demand.coverage);
}

/**
 * The interaction (H.1) on the forces that act together.
 *
 * Each individual check keeps its own maximum, which is right: tension, compression, each
 * flexure and the shear are each worst somewhere. The interaction is not: it sums axial and
 * moments, and they have to come from the same combination at the same station. The worst
 * concurrent tuple replaces the interaction built from the maxima, and the combination and
 * station that govern it are recorded with the others.
 */
function withConcurrentInteraction(v: SteelVerification, demands: readonly ConcurrentDemand[], paramsAt: (d: ConcurrentDemand) => SteelDesignParams, k: number, provided?: SteelInteractionResult): SteelVerification {
  const governingCombos = v.governingCombos ?? {};
  const tuples = demands.map(d => ({ N: 0 - d.forces.n, MStrong: d.forces.my, MWeak: d.forces.mz,
    comboId: d.comboId, comboName: d.comboName, t: d.stationT }));
  if (tuples.length === 0 || !v.engine.available) return { ...v, governingCombos };
  const x = tuples[k]!;
  const r = provided ?? checkSteelInteraction(paramsAt(demands[k]!), demands[k]!.section('My'));
  const interaction = { ...r, steps: [...r.steps, `  Combinación ${x.comboName}, estación t = ${x.t.toFixed(3)}`] };
  // The verdict again with this interaction in place of the one from the maxima.
  const parts = { ...v, interaction };
  const overallStatus = steelVerdict(parts);
  const notEvaluated = steelNotEvaluated(parts);
  const steps = [...v.steps];
  if (steps[steps.length - 1]?.startsWith('=== Resultado global')) steps[steps.length - 1] = steelResultLine(overallStatus);
  const { notEvaluated: _old, ...rest } = v;
  void _old;
  return {
    ...rest, interaction, overallStatus, steps, ...(notEvaluated.length ? { notEvaluated } : {}),
    governingCombos: { ...governingCombos, interaction: { comboId: x.comboId, comboName: x.comboName, t: x.t } },
  };
}

// ─── Unified VerificationReport ──────────────────────────────

/**
 * Unified verification report — app-side shape that mirrors the eventual
 * solver-side VerificationReport (§13.6 of SOLVER_APP_COVERAGE_MAP.md).
 *
 * Phase 1 (current): Assembled from JS-side verification results.
 * Phase 2 target: Returned directly from WASM verify_members.
 *
 * The shape is designed so that when the solver takes over:
 *   - `elements` maps directly to the Rust VerificationReport.elements
 *   - `summary` maps to aggregate counts
 *   - UI components consume this without knowing the source (JS or WASM)
 */
export interface VerificationReport {
  /** Code used for this verification run */
  codeId: string;
  codeName: string;
  /** Per-element normalized results (same shape regardless of source) */
  elements: MemberDesignResult[];
  /** Aggregate summary */
  summary: DesignCheckSummary;
  /** Station-based demands used for this run (absent in future WASM path) */
  stationData?: StationDemandData;
  /** Legacy CIRSOC-specific results (kept during Phase 1 for detailed memos/drawings) */
  concreteDetails?: ElementVerification[];
  /** Legacy CIRSOC 301 steel results */
  steelDetails?: SteelVerification[];
}

/**
 * Build a complete VerificationReport from the current app-side verification flow.
 *
 * This is the single function that assembles everything — demands, RC verification,
 * steel verification, normalization — into one report. Components should call this
 * instead of assembling pieces themselves.
 *
 * TEMPORARY Phase 1 bridge: Orchestrates multiple JS-side verification calls.
 * Phase 2 target: Single WASM call returns the report directly.
 */

// ─── Code-Specific Detail Adapter ────────────────────────────

/**
 * Render-ready code-specific detail for one element.
 *
 * TRANSITIONAL: This shape wraps CIRSOC-specific ElementVerification fields
 * that components need for memos, interaction diagrams, and detailing.
 * Phase 2: solver returns this as part of VerificationReport.elements[].detail.
 */
export interface CodeDetail {
  /** Calculation memo sections (each is { title: string, steps: string[] }) */
  memos: Array<{ title: string; titleKey?: string; steps: string[] }>;
  /** Interaction diagram data (columns only) */
  interactionParams?: {
    b: number; h: number; fc: number; fy: number; cover: number;
    AsProv: number; barCount: number; barDia: number;
    Nu: number; Mu: number;
  };
  /** Detailing info */
  detailing?: {
    bars: Array<{ diameter: number; ld: number; ldh: number; lapSplice: number }>;
    minClearSpacing: number;
  };
  /** Slenderness factors (columns) */
  slender?: {
    k: number; lu: number; r: number; klu_r: number; lambda_lim: number;
    isSlender: boolean; delta_ns: number;
    steps: string[];
  };
}

/**
 * Extract render-ready code-specific detail for one element from the transitional
 * concreteMap. Components call this instead of reaching into concreteMap directly.
 *
 * TRANSITIONAL adapter: Phase 2 eliminates this — VerificationReport includes detail.
 */
export function getCodeDetail(v: ElementVerification | undefined | null): CodeDetail | null {
  // PURE: takes the verification record directly instead of reaching into a store,
  // so `lib/engine` carries no store dependency and the code-adapter seam holds.
  if (!v) return null;

  /**
   * Memo titles carry a KEY as well as their English text.
   *
   * The five titles are assembled here — they are labels this adapter chooses, not text any code
   * adapter produced and not a formula — so they are safely translatable, and they were the only
   * strings on this path that were. `title` is left EXACTLY as it was: it is the `{#each}` key at
   * the render site and anything else reading a memo keeps the string it already had. `titleKey`
   * is additive, and the panel prefers it when present.
   *
   * The memo BODIES (`steps`) are a different matter and are deliberately untouched: they are
   * built inside the CIRSOC adapters, and rewriting them is rewriting authority modules. They are
   * inventoried in `docs/handoffs/pr20-readiness.md` instead.
   */
  const memos: CodeDetail['memos'] = [];
  if (v.flexure?.steps?.length) {
    memos.push({ title: 'Flexure', titleKey: 'design.memo.flexure', steps: v.flexure.steps });
  }
  if (v.shear?.steps?.length) {
    memos.push({ title: 'Shear', titleKey: 'design.memo.shear', steps: v.shear.steps });
  }
  if (v.shearSecondary?.steps?.length) {
    memos.push({ title: 'Shear, secondary axis', titleKey: 'design.memo.shearSecondary', steps: v.shearSecondary.steps });
  }
  if (v.column?.steps?.length) {
    memos.push({ title: 'Flexo-compression', titleKey: 'design.memo.column', steps: v.column.steps });
  }
  if (v.slenderSecondary?.isSlender && v.slenderSecondary.steps.length) {
    memos.push({ title: 'Slenderness, secondary axis', titleKey: 'design.memo.slenderSecondary', steps: v.slenderSecondary.steps });
  }
  if (v.torsion?.steps?.length) {
    memos.push({
      title: `Torsion${v.torsion.neglect ? ' (negligible)' : ''}`,
      titleKey: v.torsion.neglect ? 'design.memo.torsionNegligible' : 'design.memo.torsion',
      steps: v.torsion.steps,
    });
  }
  if (v.biaxial?.steps?.length) {
    memos.push({ title: 'Biaxial (load contour)', titleKey: 'design.memo.biaxial', steps: v.biaxial.steps });
  }

  const interactionParams = v.column ? {
    b: v.b, h: v.h, fc: v.fc, fy: v.fy,
    cover: v.cover + (v.shear.stirrupDia / 2000) + (v.flexure.barDia / 2000),
    AsProv: v.column.AsProv, barCount: v.column.barCount,
    barDia: v.column.barDia ?? v.flexure.barDia,
    Nu: v.Nu, Mu: v.Mu,
  } : undefined;

  const detailing = v.detailing ? {
    bars: v.detailing.bars.map(b => ({ diameter: b.diameter, ld: b.ld, ldh: b.ldh, lapSplice: b.lapSplice })),
    minClearSpacing: v.detailing.minClearSpacing,
  } : undefined;

  const slender = v.slender ? {
    k: v.slender.k, lu: v.slender.lu, r: v.slender.r,
    klu_r: v.slender.klu_r, lambda_lim: v.slender.lambda_lim,
    isSlender: v.slender.isSlender, delta_ns: v.slender.delta_ns,
    steps: v.slender.steps,
  } : undefined;

  return { memos, interactionParams, detailing, slender };
}
