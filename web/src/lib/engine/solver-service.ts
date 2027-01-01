import { caseNameOf, caseNameShown, combinationNameShown, namedCombinations } from '../axes/case-names';
import { sumCombinationFactors } from './wasm-solver';
import { axesStore } from '../axes/axes.svelte';
import { planeSigns } from '../axes/frame';
import { planeLettersShown, relabelAxes } from '../axes/user-names';
import { accountingCaseSources, accountingMemberPieces, accountingProjection, accountingSource, copyAccountingLoad, scenarioSurfaceIntentOf, type AccountingCaseSources, type ScenarioSurfaceIntent } from './accounting-source';
import { EngineCheckError, EngineUnavailableError } from './engine-unavailable';
import { assembledMagnitudes3D, LoadVector, scaleAssembledMagnitudes3D, zero, type MemberLinePieces, type Wrench } from './accounting-math';
import { accountCombination, accountLoads2D, accountSource3D, accountWeight2D, hasGeneratedSource, weightSource3D, type CheckedSource3D, loadAccounting3D, loadCaseBatches, verifyFactoredSurfaceNode, verifyScenarioSurfaceLoads } from './load-accounting';
import { accountPlateGeometry, accountingOffsetLayout, useOriginalAccountingGeometry, SolveAccountingError } from './plate-accounting';
import { mapModelNodeToSolver3D, shouldEmbedFlat2DModelIn3D } from './model-embedding';
export { shouldEmbedFlat2DModelIn3D } from './model-embedding';
import { MemberLoadIntervalError, validateMemberLoadInterval } from './member-span-loads';
import { plainDeepCopy } from '../utils/plain-deep-copy';
import { knownIssueRefusal } from './known-issues';
import { recordEnvelopeSources, transferEnvelopeSources } from './envelope-sources';
import { isContainmentRefusal, refusedWithCode } from './containment-error';
// Solver service — pure functions extracted from model.svelte.ts
// Each function takes a ModelData parameter instead of accessing reactive store state.

import { PlateAnalysisError, plateAnalysisRefusal } from './plate-analysis-refusal';
import { withCaseEffects } from './case-effects';
import { preserveSettlementDependency, recordSettlementDependency } from './combination-sources';
import { casesToSolve, finishBundle, magnitudeRefusal, spectralRefusal } from './combination-methods';
import { isMagnitudeCombination } from './result-scopes';
import { collapseVariableResults, collapseVariableEnvelope, variableExpansionFor, isVariableMember } from './variable-members';
import { nodesOnMembers } from './nodes-on-members';
import { localizeEngineText } from '../i18n/engine-text';
import { errorText } from '../utils/error-text';
import { InvalidMaterialDensity } from '../section/weight';
import { expandSemiRigid3D, SemiRigidError } from './expand-semi-rigid-3d';
import { solvableModel, applyStiffnessModifiers, hasNonlinearBehaviour, solveNonlinear3D, solveNonlinear3DAsync, withZeroRows, type NonlinearStep } from './member-behaviour';
import { oneWayPairs } from './one-way-members';
import { worthPredicting, type OneWayAnswers } from './slack-prediction';
import { amplification } from './pdelta-amplification';
import { repeatedSolve3D } from './repeated-solve-3d';
import { sectionShearAreas } from '../section/shear-areas';
import { transverseSign } from './transverse-sign-2d';
import { SupportMappingError, supportDofs3D } from './support-dofs-3d';
import { isPlaneRoller, isPlaneSupportType, planeMemberAngle, planeSupportUsesAngle, resolvePlaneSupportSettlement } from '../model/support-types';
import { solve as solveStructure, solve3D as solve3DEngine, setAdvancedGuards, assertFiniteWire, finiteObjectWire, finiteWireJson, netCombinationFactors, combineResults, combineResults3D, combineResultsBatch3D, combineResultsEnvelope3D, computeEnvelope, computeEnvelope3D, solveMultiCase2D, solveMultiCase3D, input2DToWireObject, input3DToWireObject, solvePDelta3D, solvePDelta3DAsync } from './wasm-solver';
import { solverProperties } from '../section/state';
import type { SolverInput, SolverSupport, FullEnvelope, AnalysisResults } from './types';
import { stabiliseOrphanRotations3D, unheldNodalMoment3D, exactOrphanRotations3D } from './orphan-rotations-3d';
import { unheldNodalMoment2D } from './orphan-rotations-2d';
import { computeLocalAxes3D, memberRoll } from './local-axes-3d';
import { distributedGlobalEnds, distributedSolverRow3D, globalDistributedToSolver, transverseToNodes, memberRef3D, takesNoBending as memberTakesNoBending } from './member-loads';
import { PLANAR_LINE_COMPONENT_CUTOFF, localDistributedToSolver } from './member-loads';
export { memberRef3D } from './member-loads';
import { InvalidSelfWeightScope, selfWeightFor, selfWeightMemberProjection, selfWeightScope, selfWeightSolverLoads, snapshotSelfWeightProjection, type SelfWeightMemberProjection } from './self-weight';
import { memberSelfWeightSources, selfWeightSources, type RecordSelfWeight, planarSelfWeightComponents } from './self-weight';
import { withPlanarLoads } from './planar-result-loads';
import type { SelfWeightLoad } from './analysis-settings';
import type { SolverInput3D, SolverSection3D, SolverLoad3D, AnalysisResults3D, FullEnvelope3D, Constraint3D, NonlinearReport } from './types-3d';
import { analyzeKinematics, type KinematicResult } from './kinematic-2d';
import {
  convertSurfaceLoad, convertThermalQuadLoad,
  addShellConnectivity, addShellAdjacency,
  postProcessShellStresses,
} from './solver-shells';
import { addConstraintConnectivity, addConstraintAdjacency } from './constraint-connectivity';
import { expandMemberOffsets, pruneHelperNodeResults, modelHasMemberOffsets } from './member-offsets';
import { expandSlidingJoints2D, modelHasSlidingJoints } from './sliding-joints';
import { expandJoints3D, modelHasJoints3D, EMBED_XZ_DOF_PERMUTATION } from './expand-joints-3d';
import { expandShellOffsets, modelHasShellOffsets } from './shell-offsets';
import { enrichComboShellStresses, envelopeShellStresses } from './shell-combos';
import { axialShares, combineShares, giveBackAxialShares } from './axial-shares';
import { addSettlementCase, addSettlementCase2D, hasSettlement, withoutSettlement, SETTLEMENT_CASE_ID } from './settlement-case';
import { thermalAlphaOf as resolveThermalAlpha, ENGINE_ALPHA } from './thermal-alpha';
import { isVehicleAxle, vehiclePositionCaseIds } from './vehicles';
import { localPointForce, memberPointForceRow3D, pointGlobal, pointToSolver, pointToEnds, PointLoadNeedsCut, planePointLoad3D, pointWithCoupleToEnds, planarMoment3D, planarPointOrigin, requirePlanarNodalMoment, requirePlanarPointMoment, PlanarLoadMomentError, type PlanePointLoadLike } from './member-point-loads';
import { ModelInputError, modelInputRefusal, requireCombinationInput, requireLoadInput, requireModelInput } from './model-input-numbers';
import { planarPointMomentWithoutProjection, planarPointProjectionTooShort } from './planar-point-load';
import { planarLoadDirection } from './planar-load-direction';
import { prestressToSolver } from './prestress';
import { hasCaseDisplacements, imposedOf, imposedUnsupported, supportsWithImposed, casesWithDisplacements } from './case-displacements';
import { constraintsTo2D, planeConstraintRefusal } from './constraint-2d-remap';
import { initPool, isPoolReady, solveParallel, solve2DInWorker, solve3DInWorker, pdelta3DInWorker, PoolUnavailableError, nonlinearSessionInWorker, checkSolveCancelled, caseReporter, poolWidth, type NonlinearSolveOptions } from './solver-pool';
import { captureSolveSteps, solveSteps } from './solve-steps';
import { i18n, t, tp } from '../i18n';
// Counts app-side structural-solve dispatches so browser tests can assert that a
// reinforcement-only edit triggers none. Not part of the solver.
import { noteStructuralSolve } from '../utils/solve-counter';
import { get2DDisplayNodalLoadVertical } from '../geometry/coordinate-system';
import { hasInvalid3DDisplacements } from '../geometry/coordinate-system';

import { LOAD_TARGET, loadMemberId, loadNodeId } from '../store/model.svelte';
import type {
  Node, Element, Support, Load, Material, Section,
  LoadCase, LoadCombination,
  DistributedLoad, PointLoadOnElement, ThermalLoad,
  NodalLoad3D, DistributedLoad3D, PointLoadOnElement3D, SurfaceLoad3D, ThermalLoadQuad3D, PrestressLoad3D,
} from '../store/model.svelte';

/**
 * The α a member's thermal load is sent with: its material's (`thermal-alpha.ts`), or undefined
 * when the app does not know it (the engine then keeps 12·10⁻⁶ and says so).
 */
function thermalAlphaOf(material: Material | undefined): number | undefined {
  return resolveThermalAlpha(material, () => new ModelInputError(t('materials.workbookAlphaInvalid')));
}

function thermalAlphaOfElement(model: { elements: Map<number, { materialId: number }>; materials: Map<number, Material> }, elementId: number): number | undefined {
  const e = model.elements.get(elementId);
  return thermalAlphaOf(e ? model.materials.get(e.materialId) : undefined);
}

/**
 * The section's real depths a member's temperature gradients act across (#407): `y` across local
 * y (the width, `b`), `z` across local z (the depth, `h`). A temperature varying linearly
 * through any section curves it by α·ΔT/h over its real depth h; without one the engine uses its
 * equivalent rectangle's √(12·I/A), which for an I section is about a third deeper.
 * An embedded plane model bends in its plane with `effectiveBendingInertia`; a section turned in
 * that plane by a half turn bends over h, by a quarter turn over b; at any other angle it has no
 * single depth, and is sent without one, as is a section with no depth or width
 * (one stated by its properties only): the engine then keeps its rectangle and says so, and so do
 * the model's findings (`MODEL_THERMAL_DEPTH_UNKNOWN`).
 */
function thermalDepths(model: ModelData, elementId: number, embedded: boolean | 'plane' = false): { y?: number; z?: number } {
  const e = model.elements.get(elementId);
  const s = e ? model.sections.get(e.sectionId) : undefined;
  if (!e || !s) return {};
  const real = (d: number | undefined) => (d && d > 0 ? d : undefined);
  if (!embedded) return { y: real(s.b), z: real(s.h) };
  // Turned in the plane: by a half turn it still bends over h, by a quarter turn over b (Codex
  // review of #407); at any other angle there is no single depth.
  const r = ((((s.rotation ?? 0) % 180) + 180) % 180);
  const z = Math.abs(r) < 1e-9 || Math.abs(r - 180) < 1e-9 ? real(s.h) : Math.abs(r - 90) < 1e-9 ? real(s.b) : undefined;
  return { y: real(s.b), z };
}

// ─── ModelData interface ──────────────────────────────────────────

export interface ModelData {
  [accountingSource]?: ModelData;
  [accountingMemberPieces]?: MemberLinePieces;
  [selfWeightMemberProjection]?: SelfWeightMemberProjection;
  [accountingProjection]?: { plane: 'xz' | 'yz'; source: ModelData };
  [accountingCaseSources]?: AccountingCaseSources;
  nodes: Map<number, Node>;
  elements: Map<number, Element>;
  supports: Map<number, Support>;
  loads: readonly Load[];
  loadCases?: readonly LoadCase[];
  materials: Map<number, Material>;
  sections: Map<number, Section>;
  plates?: Map<number, { id: number; nodes: [number, number, number]; materialId: number; thickness: number }>;
  quads?: Map<number, { id: number; nodes: [number, number, number, number]; materialId: number; thickness: number; curved?: boolean }>;
  constraints?: readonly Constraint3D[];
  connectors?: Map<number, import('./types-3d').ConnectorElement>;
  /** The project's analysis rules (`analysis-settings.ts`). Absent: the older ones. */
  analysis?: import('./analysis-settings').AnalysisSettings;
  /** Named groups, for a self-weight load that covers a group. */
  groups?: Map<number, { id: number; name?: string; kind?: string; members: { nodes?: number[]; elements?: number[]; plates?: number[]; quads?: number[] }; data?: Record<string, unknown> }>;
}

function snapshotMap<T>(map: ReadonlyMap<number, T>): Map<number, T> {
  return new Map([...map].map(([id, value]) => [id, plainDeepCopy(value)]));
}

function snapshotNonlinearModel(model: ModelData): ModelData {
  const snapshot = Object.fromEntries(Object.entries(model).map(([key, value]) => [key,
    key === 'loads' ? model.loads.map(copyAccountingLoad) : value instanceof Map ? snapshotMap(value) : plainDeepCopy(value),
  ])) as unknown as ModelData;
  const cases = model[accountingCaseSources];
  if (cases) snapshot[accountingCaseSources] = {
    authored: new Map([...cases.authored].map(([id, loads]) => [id, loads.map(copyAccountingLoad)])),
    generated: new Map([...cases.generated].map(([id, loads]) => [id, loads.map(copyAccountingLoad)])),
    cases: snapshotMap(cases.cases),
    targets: new Set(cases.targets),
    single: cases.single,
  };
  const source = model[accountingSource];
  if (source) snapshot[accountingSource] = snapshotNonlinearModel(source);
  const pieces = model[accountingMemberPieces];
  if (pieces) snapshot[accountingMemberPieces] = snapshotMap(pieces);
  const projection = model[selfWeightMemberProjection];
  if (projection) snapshot[selfWeightMemberProjection] = snapshotSelfWeightProjection(projection);
  return snapshot;
}

function missingCombinationCaseRefusal(
  caseIds: Iterable<number>,
  combinations: readonly LoadCombination[],
): string | null {
  try {
    requireCombinationInput(combinations);
  } catch (error) {
    if (error instanceof ModelInputError) return error.message;
    throw error;
  }
  const available = new Set(caseIds);
  for (const { factors } of combinations) {
    const missing = factors.find(({ caseId, factor }) => factor !== 0 && !available.has(caseId));
    if (missing) return `Cannot combine results: missing result for load case ${missing.caseId}`;
  }
  return null;
}

export function resolveCombinationFactors(combinations: LoadCombination[]): LoadCombination[] | string {
  try {
    requireCombinationInput(combinations);
    return combinations.map(combo => {
      const factors = netCombinationFactors(combo.factors);
      return factors === combo.factors ? combo : { ...combo, factors };
    });
  } catch (error) {
    return localizeEngineText(errorText(error, String(error)));
  }
}

function namedCombinationFactors(factors: LoadCombination['factors'], caseNames: ReadonlyMap<number, string>): Record<string, number> {
  return Object.fromEntries(netCombinationFactors(factors).flatMap(({ caseId, factor }) => {
    const name = caseNames.get(caseId);
    return name === undefined ? [] : [[name, factor] as const];
  }));
}

// ─── Internal helpers ─────────────────────────────────────────────

/** Effective bending inertia for a rotated section profile (Mohr's circle).
 *  When the section is rotated by angle α around the bar axis,
 *  the effective inertia for 2D bending is:
 *    I_eff = Iy·cos²α + Iz·sin²α
 *  This is exported so Viewport.svelte can reuse it for deformed-shape rendering.
 *  Callers that already resolved the section's properties may pass them in and
 *  save the second lookup (`props` defaults to a fresh `solverProperties`). */
export function effectiveBendingInertia(
  sec: Section,
  props: ReturnType<typeof solverProperties> = solverProperties(sec),
): number {
  // A geometry-backed section reports the inertia its canonical polygons
  // actually have; a properties-only section keeps what it declared. This is
  // the single point both the 2D wire and the projected 3D wire read, so
  // making it canonical-aware here keeps them consistent by construction.
  const Iy = props.source === 'canonical' ? props.iy : (sec.iy ?? sec.iz);  // about Y horizontal
  const Iz = props.source === 'canonical' ? props.iz : sec.iz;              // about Z vertical
  const alpha = (sec.rotation ?? 0) * Math.PI / 180;
  if (Math.abs(alpha) < 1e-10) return Iy;  // fast path: no rotation
  return Iy * Math.cos(alpha) ** 2 + Iz * Math.sin(alpha) ** 2;
}

/** The inertias a space solve bends a member with: `iy` about local y, `iz` about local z. */
export function spaceBendingInertias(
  s: Section,
  props: ReturnType<typeof solverProperties> = solverProperties(s),
): { iy: number; iz: number } {
  return {
    iy: props.source === 'canonical' ? props.iy : (s.iy ?? (s.b && s.h ? (s.b * s.h ** 3) / 12 : s.iz)),
    iz: props.source === 'canonical' ? props.iz : s.iz,
  };
}

/** Build solver supports map (2D), handling roller angle/inclined roller and spring rotation. */
function buildSolverSupports2D(model: ModelData): Map<number, any> {
  return new Map(Array.from(model.supports.entries()).map(([id, s]) => {
    const isRoller = isPlaneRoller(s.type);
    const angle = planeSupportUsesAngle(s.type) ? s.angle ?? 0 : 0;
    const { dz: supportDz, dry: supportDry } = resolvePlaneSupportSettlement(s);
    if (isRoller) {
      const baseAngleDeg = s.type === 'rollerX' ? 0 : 90;
      let effectiveAngleDeg = baseAngleDeg;
      if (s.isGlobal === false) {
        const elemAngle = planeMemberAngle(s.nodeId, model.nodes, model.elements.values());
        effectiveAngleDeg = (elemAngle * 180 / Math.PI) + baseAngleDeg;
      }
      effectiveAngleDeg += angle;
      effectiveAngleDeg = ((effectiveAngleDeg % 360) + 360) % 360;
      const isAxisAligned =
        Math.abs(effectiveAngleDeg % 360) < 0.01 ||
        Math.abs(effectiveAngleDeg % 360 - 360) < 0.01 ||
        Math.abs(effectiveAngleDeg % 360 - 90) < 0.01 ||
        Math.abs(effectiveAngleDeg % 360 - 180) < 0.01 ||
        Math.abs(effectiveAngleDeg % 360 - 270) < 0.01;
      const di = s.type === 'rollerX' ? (supportDz ?? 0) : (s.dx ?? 0);
      if (isAxisAligned) {
        const norm = Math.round(effectiveAngleDeg / 90) % 4;
        const mappedType = (norm === 0 || norm === 2) ? 'rollerX' : 'rollerZ';
        const solverDx = mappedType === 'rollerZ' ? di : undefined;
        const solverDz = mappedType === 'rollerX' ? di : undefined;
        return [id, { id: s.id, nodeId: s.nodeId, type: mappedType as any, kx: s.kx, ky: s.ky, kz: s.kz, dx: solverDx, dz: solverDz, dry: supportDry }];
      } else {
        const angleRad = effectiveAngleDeg * Math.PI / 180;
        const solverDx = di !== 0 ? di * Math.sin(angleRad) : undefined;
        const solverDz = di !== 0 ? di * Math.cos(angleRad) : undefined;
        return [id, { id: s.id, nodeId: s.nodeId, type: 'inclinedRoller' as any, angle: angleRad, kx: s.kx, ky: s.ky, kz: s.kz, dx: solverDx, dz: solverDz, dry: supportDry }];
      }
    }
    if (s.type === 'spring' && (angle !== 0 || s.isGlobal === false)) {
      const baseAngleDeg = 0;
      let effectiveAngleDeg = baseAngleDeg;
      if (s.isGlobal === false) {
        const elemAngle = planeMemberAngle(s.nodeId, model.nodes, model.elements.values());
        effectiveAngleDeg = elemAngle * 180 / Math.PI;
      }
      effectiveAngleDeg += angle;
      const angleRad = effectiveAngleDeg * Math.PI / 180;
      return [id, { id: s.id, nodeId: s.nodeId, type: 'spring' as any, kx: s.kx, ky: s.ky, kz: s.kz, dx: s.dx, dz: supportDz, dry: supportDry, angle: angleRad }];
    }
    return [id, { id: s.id, nodeId: s.nodeId, type: s.type === 'rollerY' ? 'rollerZ' : s.type, kx: s.kx, ky: s.ky, kz: s.kz, dx: s.dx, dz: supportDz, dry: supportDry }];
  }));
}

// ─── 2D: validateAndSolve2D ───────────────────────────────────────

/** Build only the solver loads array for a 2D input. Shared by
 *  validateAndSolve2D and the multi-case combo path so both produce
 *  identical per-case loads on the wire. */
class PlaneSelfWeightError extends Error {}

function buildSolverLoads2D(
  model: ModelData, input: SolverInput, loads: readonly Load[], weights: readonly SelfWeightLoad[], caseIds?: readonly number[],
): SolverInput['loads'] {
  requireLoadInput(loads);
  const projection = model[accountingProjection];
  const originals = loadCaseBatches(projection?.source.loads.filter(load => load.type.endsWith('3d')) ?? []);
  const batches = loadCaseBatches(loads, caseIds ?? [...originals.keys()]);
  const { loads: checked, cases, sources, selfWeights } = accountAssembly<SolverInput['loads'][number]>((record, recordWeight) =>
    convertSolverLoads2D(model, loads, weights, record, recordWeight));
  for (const [caseId, entered] of batches) {
    const spatial = originals.get(caseId) ?? [];
    accountLoads2D(model, input, entered, cases.get(caseId) ?? [], caseId, spatial);
    const spatialById = new Map(spatial.map(load => [load.data.id, load]));
    for (const load of entered) {
      const original = spatialById.get(load.data.id);
      if (hasGeneratedSource(original ?? load)) {
        accountLoads2D(model, input, [load], sources.get(load) ?? [], caseId, original ? [original] : [], original ?? load);
      }
      spatialById.delete(load.data.id);
    }
    for (const load of spatialById.values()) {
      if (hasGeneratedSource(load)) accountLoads2D(model, input, [], [], caseId, [load], load);
    }
  }
  for (const { source, rows } of selfWeights) accountWeight2D(model, input, source, rows);
  return checked;
}

type RecordLoadCase<T> = (caseId: number, loads: readonly T[], source: Load) => void;

function accountAssembly<T extends object>(assemble: (record: RecordLoadCase<T>, recordWeight: RecordSelfWeight<T>) => T[]) {
  const caseOf = new WeakMap<T, number>();
  const sourceOf = new WeakMap<T, Load>();
  const weightOf = new Map<T, Parameters<RecordSelfWeight<T>>[0]>();
  const weights = new Map<Parameters<RecordSelfWeight<T>>[0], T[]>();
  const loads = assemble((caseId, batch, source) => {
    for (const load of batch) {
      caseOf.set(load, caseId);
      sourceOf.set(load, source);
    }
  }, (source, batch) => {
    weights.set(source, []);
    for (const load of batch) weightOf.set(load, source);
  });
  const cases = new Map<number, T[]>();
  const sources = new Map<Load, T[]>();
  for (const [i, load] of loads.entries()) {
    const id = caseOf.get(load);
    const weight = weightOf.get(load);
    if (weight) {
      weights.get(weight)!.push(load);
      continue;
    }
    if (id === undefined) throw new SolveAccountingError(tp('svc.accountingUnsupported', { case: '—', kind: 'wire', id: i + 1 }));
    const batch = cases.get(id);
    if (batch) batch.push(load);
    else cases.set(id, [load]);
    const source = sourceOf.get(load);
    if (source) {
      const rows = sources.get(source);
      if (rows) rows.push(load);
      else sources.set(source, [load]);
    }
  }
  return { loads, cases, sources, selfWeights: [...weights].map(([source, rows]) => ({ source, rows })) };
}

function retainedPlanarProjections(globalAxis: boolean, axial: number[], transverse: number[]) {
  const keepAxial = axial.some(value => Math.abs(value) > PLANAR_LINE_COMPONENT_CUTOFF);
  const keepTransverse = transverse.some(value => Math.abs(value) > PLANAR_LINE_COMPONENT_CUTOFF);
  const paired = globalAxis && (keepAxial || keepTransverse);
  return {
    axial: keepAxial || (paired && axial.some(value => value !== 0)),
    transverse: keepTransverse || (paired && transverse.some(value => value !== 0)),
  };
}

function convertSolverLoads2D(
  model: ModelData, loads: readonly Load[], weights: readonly SelfWeightLoad[],
  record: RecordLoadCase<SolverInput['loads'][number]>,
  recordWeight: RecordSelfWeight<SolverInput['loads'][number]>,
): SolverInput['loads'] {
  /*
   * One builder for every 2D path. The linear solve and the combinations had
   * their own, which passed a distributed or point load's value straight to
   * the solver as a transverse local load: a load given in global axes, or at
   * an angle, was applied perpendicular to the member. On an inclined member
   * that is a different load — a vertical 10 kN/m on a 3:4 rafter gave 33 kN
   * of horizontal reaction — while P-Δ, buckling and the other analyses,
   * which used this decomposition, got it right.
   *
   * The part along an inclined member goes to the solver as a member load too — `px` for a
   * point load, `axialDistributed` for a distributed one and the self-weight. As equivalent
   * loads at the end nodes it moved the structure right, but the member saw no span load and
   * carried a constant N, the average of its true end values: a 3-4-5 gable rafter under
   * 10 kN/m read 41.7 kN at both ends instead of 56.7 at the base and 26.7 at the apex.
   */
  const solverLoads: SolverInput['loads'] = [];
  /*
   * A local transverse load, and a gradient, are given in the drawn axes;
   * the solver's transverse axis is the opposite one on some members. See
   * transverse-sign-2d.ts.
   */
  const sOf = (elementId: number): 1 | -1 => {
    const el = model.elements.get(elementId);
    const ni = el && model.nodes.get(el.nodeI), nj = el && model.nodes.get(el.nodeJ);
    return ni && nj ? transverseSign(nj.x - ni.x, nj.y - ni.y) : 1;
  };

  for (const l of loads) {
    const emit = (...batch: SolverInput['loads']) => {
      record(l.data.caseId ?? 1, batch, l);
      for (const load of batch) solverLoads.push(load);
    };
    if (l.type === 'nodal') {
      emit({
        type: 'nodal' as const,
        data: { nodeId: l.data.nodeId, fx: l.data.fx, fz: l.data.fz ?? l.data.fy, my: requirePlanarNodalMoment(l.data) },
      });
    } else if (l.type === 'thermal') {
      const d = l.data as ThermalLoad;
      // The material's own α and the section's real depth (#407), and the gradient in the drawn
      // axes. An initial strain is the temperature change that gives it, ε/α: with no
      // temperature change in the load it is sent with the engine's α, exactly, not a guess.
      const known = thermalAlphaOfElement(model, d.elementId);
      const alpha = known ?? (d.dtUniform || d.dtGradient ? undefined : ENGINE_ALPHA);
      const depth = d.dtGradient ? thermalDepths(model, d.elementId, 'plane').z : undefined;
      emit({
        type: 'thermal' as const,
        data: {
          elementId: d.elementId,
          dtUniform: d.dtUniform,
          dtGradient: sOf(d.elementId) * d.dtGradient,
          ...(alpha !== undefined ? { alpha } : {}),
          ...(depth !== undefined ? { depth } : {}),
        },
      });
      if (d.strain) {
        emit({ type: 'thermal', data: { elementId: d.elementId, dtUniform: d.strain / ENGINE_ALPHA, dtGradient: 0, alpha: ENGINE_ALPHA } });
      }
    } else if (l.type === 'pointOnElement') {
      const d = l.data as PointLoadOnElement;
      const pointMy = requirePlanarPointMoment(d);
      const angle = d.angle ?? 0;
      const isGlobal = d.isGlobal ?? false;

      if (angle === 0 && !isGlobal) {
        emit({ type: 'pointOnElement' as const, data: { elementId: d.elementId, a: d.a, p: sOf(d.elementId) * d.p, px: d.px, my: pointMy } });
      } else {
        const elem = model.elements.get(d.elementId);
        if (!elem) continue;
        const ni = model.nodes.get(elem.nodeI);
        const nj = model.nodes.get(elem.nodeJ);
        if (!ni || !nj) continue;
        const edx = nj.x - ni.x, edy = nj.y - ni.y;
        const L = Math.sqrt(edx * edx + edy * edy);
        if (L < 1e-10) continue;
        const cosTheta = edx / L, sinTheta = edy / L;
        const { sin, cos } = planarLoadDirection(angle);

        let fxGlobal: number, fyGlobal: number;
        if (isGlobal) {
          fxGlobal = d.p * sin;
          fyGlobal = d.p * cos;
        } else {
          const fLocalPerp = sOf(d.elementId) * d.p * cos;
          const fLocalAxial = d.p * sin;
          fxGlobal = fLocalAxial * cosTheta + fLocalPerp * (-sinTheta);
          fyGlobal = fLocalAxial * sinTheta + fLocalPerp * cosTheta;
        }

        const pPerp = fxGlobal * (-sinTheta) + fyGlobal * cosTheta;
        const pAxial = fxGlobal * cosTheta + fyGlobal * sinTheta;

        // The axial force and the moment given alongside it are local and unaffected by the
        // angle; the load's own axial part joins that axial force, at the load's point.
        const keep = retainedPlanarProjections(isGlobal && (sin === 0 || cos === 0), [pAxial], [pPerp]);
        const px = (d.px ?? 0) + (keep.axial ? pAxial : 0);
        const p = keep.transverse ? pPerp : 0;
        if (p !== 0 || px !== 0 || (pointMy !== undefined && pointMy !== 0)) {
          emit({ type: 'pointOnElement' as const, data: { elementId: d.elementId, a: d.a, p, ...(px !== 0 ? { px } : {}), ...(pointMy ? { my: pointMy } : {}) } });
        }
      }
    } else if (l.type === 'distributed') {
      const d = l.data as DistributedLoad;
      const member = model.elements.get(d.elementId);
      const ni = member && model.nodes.get(member.nodeI), nj = member && model.nodes.get(member.nodeJ);
      if (ni && nj) {
        const dx = nj.x - ni.x, dy = nj.y - ni.y;
        const length = Math.sqrt(dx * dx + dy * dy);
        validateMemberLoadInterval(d.elementId, d.a ?? 0, d.b ?? length, length, [[ni.x, ni.y], [nj.x, nj.y]]);
      }
      const angle = d.angle ?? 0;
      const isGlobal = d.isGlobal ?? false;

      if (angle === 0 && !isGlobal) {
        const sd = sOf(d.elementId);
        emit({ type: 'distributed' as const, data: { elementId: d.elementId, qI: sd * d.qI, qJ: sd * d.qJ, a: d.a, b: d.b } });
      } else {
        const elem = model.elements.get(d.elementId);
        if (!elem) continue;
        const ni = model.nodes.get(elem.nodeI);
        const nj = model.nodes.get(elem.nodeJ);
        if (!ni || !nj) continue;
        const edx = nj.x - ni.x, edy = nj.y - ni.y;
        const L = Math.sqrt(edx * edx + edy * edy);
        if (L < 1e-10) continue;
        const cosTheta = edx / L, sinTheta = edy / L;
        const { sin, cos } = planarLoadDirection(angle);

        let qIPerpLocal: number, qIAxialLocal: number;
        let qJPerpLocal: number, qJAxialLocal: number;

        if (isGlobal) {
          const fxFactorI = d.qI * sin;
          const fyFactorI = d.qI * cos;
          const fxFactorJ = d.qJ * sin;
          const fyFactorJ = d.qJ * cos;
          qIPerpLocal = fxFactorI * (-sinTheta) + fyFactorI * cosTheta;
          qIAxialLocal = fxFactorI * cosTheta + fyFactorI * sinTheta;
          qJPerpLocal = fxFactorJ * (-sinTheta) + fyFactorJ * cosTheta;
          qJAxialLocal = fxFactorJ * cosTheta + fyFactorJ * sinTheta;
        } else {
          const sd = sOf(d.elementId);
          qIPerpLocal = sd * d.qI * cos;
          qIAxialLocal = d.qI * sin;
          qJPerpLocal = sd * d.qJ * cos;
          qJAxialLocal = d.qJ * sin;
        }

        const keep = retainedPlanarProjections(isGlobal && (sin === 0 || cos === 0),
          [qIAxialLocal, qJAxialLocal], [qIPerpLocal, qJPerpLocal]);
        if (keep.transverse) {
          emit({ type: 'distributed' as const, data: { elementId: d.elementId, qI: qIPerpLocal, qJ: qJPerpLocal, a: d.a, b: d.b } });
        }
        if (keep.axial) {
          emit({ type: 'axialDistributed' as const, data: { elementId: d.elementId, qI: qIAxialLocal, qJ: qJAxialLocal, a: d.a, b: d.b } });
        }
      }
    }
  }

  for (const weight of weights) {
    if (!Number.isFinite(weight.factor)) throw new PlaneSelfWeightError(t('svc.selfWeightNonFinite'));
    if (weight.factor !== 0 && weight.direction === 'Y') throw new PlaneSelfWeightError(t('svc.selfWeightOutsidePlane'));
  }
  for (const weight of weights) {
    if (weight.factor === 0 && weight.elements === undefined) continue;
    const { members } = selfWeightScope(model, weight);
    if (weight.factor === 0) continue;
    for (const source of memberSelfWeightSources(model, weight, members)) {
      const before = solverLoads.length;
      const elem = model.elements.get(source.id)!;
      const ni = model.nodes.get(elem.nodeI);
      const nj = model.nodes.get(elem.nodeJ);
      if (ni && nj) {
        const projected = planarSelfWeightComponents(source.direction, source.intensity, nj.x - ni.x, nj.y - ni.y);
        if (projected) {
          const { axial, transverse } = projected;
          if (transverse !== 0) solverLoads.push({ type: 'distributed', data: { elementId: elem.id, qI: transverse, qJ: transverse } });
          if (axial !== 0) solverLoads.push({ type: 'axialDistributed', data: { elementId: elem.id, qI: axial, qJ: axial } });
        }
      }
      recordWeight(source, solverLoads.slice(before));
    }
  }
  return solverLoads;
}

export function shellsRequirePro3D(model: Pick<ModelData, 'plates' | 'quads' | 'loads'>): string | null {
  if (!model.plates?.size && !model.quads?.size) return null;
  const message = t('svc.shellsRequirePro3d');
  const load = model.loads?.find(l => l && LOAD_TARGET[l.type] === 'shell' && Number.isSafeInteger(l.data?.id));
  return load ? message + ' (' + load.type + ' ' + load.data.id + ')' : message;
}

/**
 * Model-level rejections the 2D solver cannot honor: disconnected nodes,
 * zero-length elements, and 3D-only features (support types / z-coords).
 * Returns the exact legacy error string, or null when the model passes.
 * Shared by `validateAndSolve2D` and the multi-case batch path in
 * `solveCombinations2D`, which must reject the same models the per-case path
 * refuses instead of solving them silently. Also returns the connectivity set
 * (elements + connectors + constraints) that the graph-connectivity check
 * reuses downstream.
 */
function preflightModel2D(model: ModelData): { error: string | null; connectedNodes: Set<number> } {
  const shellRefusal = shellsRequirePro3D(model) ?? planeConstraintRefusal(model.constraints);
  if (shellRefusal) return { error: shellRefusal, connectedNodes: new Set() };
  // Constraints are stored in 3D semantics; the 2D solver speaks [ux, uz, ry].
  // Remap ONCE and use the result for both the connectivity preflight and the
  // wire, so the preflight only credits constraints that actually reach the
  // solver (an out-of-plane-only constraint is dropped by the remap).
  const constraints2D = constraintsTo2D(model.constraints);

  // Check for disconnected nodes. Connectivity sources: structural elements,
  // connectors (ConnectorElement), and constraints (rigidLink, equalDOF,
  // eccentricConnection, linearMPC). A node coupled only via any of those is
  // NOT orphaned. See constraint-connectivity.ts for the rule. (These
  // primitives are carried into the 2D solver input below, so crediting them
  // here is honest — they actually contribute stiffness.)
  const connectedNodes = new Set<number>();
  for (const elem of model.elements.values()) {
    connectedNodes.add(elem.nodeI);
    connectedNodes.add(elem.nodeJ);
  }
  if (model.connectors) {
    for (const conn of model.connectors.values()) {
      connectedNodes.add(conn.nodeI);
      connectedNodes.add(conn.nodeJ);
    }
  }
  addConstraintConnectivity(connectedNodes, constraints2D);
  for (const nodeId of model.nodes.keys()) {
    if (!connectedNodes.has(nodeId)) {
      return { error: t('svc.disconnectedNode').replace('{n}', String(nodeId)), connectedNodes };
    }
  }

  // Check for zero-length elements (detect 3D elements projected onto 2D)
  for (const elem of model.elements.values()) {
    const ni = model.nodes.get(elem.nodeI);
    const nj = model.nodes.get(elem.nodeJ);
    if (ni && nj) {
      const L2d = Math.sqrt((nj.x - ni.x) ** 2 + (nj.y - ni.y) ** 2);
      if (L2d < 1e-6) {
        const dz = Math.abs((nj.z ?? 0) - (ni.z ?? 0));
        if (dz > 1e-6) {
          return { error: relabelAxes(t('svc.zeroLength2dButZ')).replace('{n}', String(elem.id)).replace('{dz}', dz.toPrecision(4)), connectedNodes };
        }
        return { error: t('svc.zeroLengthElement').replace('{n}', String(elem.id)).replace('{ni}', String(elem.nodeI)).replace('{nj}', String(elem.nodeJ)), connectedNodes };
      }
    }
  }

  // Detect 3D model features that are incompatible with the 2D solver
  {
    const types3D = new Set(['fixed3d', 'pinned3d', 'spring3d', 'rollerXZ', 'rollerXY', 'rollerYZ']);
    const sup3D = [...model.supports.values()].find(s => types3D.has(s.type));
    if (sup3D) {
      return { error: t('svc.model3dSupport').replace('{n}', sup3D.type), connectedNodes };
    }
    const hasZCoords = [...model.nodes.values()].some(n => n.z !== undefined && Math.abs(n.z) > 1e-10);
    if (hasZCoords) {
      return { error: t('svc.model3dZCoords').replace(/(?<![A-Za-z])Z(?![A-Za-z])/g, planeSigns(axesStore.frame).n), connectedNodes };
    }
    const variable = variableRefusal2D(model);
    if (variable) return { error: variable, connectedNodes };
  }

  return { error: null, connectedNodes };
}

/**
 * The plane solve's refusal of a member of variable section, or null. The plane solve does not
 * cut a member into pieces as the 3D solve does (`variable-members.ts`); solving one prismatic
 * with end I's section gave a tapered cantilever two thirds of its deflection, with nothing said.
 * A truss or one-way member of two sections is solved prismatic in both, and is not refused.
 */
export function variableRefusal2D(model: Pick<ModelData, 'elements' | 'sections'>): string | null {
  const e = [...model.elements.values()].find((x) => isVariableMember(model, x as never));
  return e ? tp('svc.variableIn2D', { n: e.id }) : null;
}

interface Solve2DPreparation {
  input: SolverInput;
  slidingHelperIds: Set<number>;
  modelNodeIds: Set<number>;
  /** Wire key computed once during preparation — reused as the solve-cache key
   *  by the async path (avoids re-stringifying the wire). */
  wireKey: string;
}

/**
 * One reaction a plane support can give, as the column [Fx, Fz, M about (cx, cz)]
 * of the external-stability matrix. An inclined roller reacts along the normal to
 * its rolling surface and a rotated spring along its own axes: read by type alone,
 * a roller turned 30° counted as a vertical one, and a beam on two rollers and an
 * inclined one — isostatic, as the solver's own rank check agrees — was refused as
 * having no horizontal restraint.
 */
function reactionColumns2D(s: SolverSupport, rx: number, rz: number, hasFrames: boolean): Array<[number, number, number]> {
  const force = (fx: number, fz: number): [number, number, number] => [fx, fz, rx * fz - rz * fx];
  const a = s.angle ?? 0;
  switch (s.type) {
    case 'fixed': return hasFrames ? [force(1, 0), force(0, 1), [0, 0, 1]] : [force(1, 0), force(0, 1)];
    case 'guidedX': return hasFrames ? [force(0, 1), [0, 0, 1]] : [force(0, 1)];
    case 'guidedZ': return hasFrames ? [force(1, 0), [0, 0, 1]] : [force(1, 0)];
    case 'pinned': return [force(1, 0), force(0, 1)];
    case 'rollerX': return [force(0, 1)];
    case 'rollerZ': return [force(1, 0)];
    case 'inclinedRoller': return [force(-Math.sin(a), Math.cos(a))];
    case 'spring': {
      const cols: Array<[number, number, number]> = [];
      if (s.kx && s.kx > 0) cols.push(force(Math.cos(a), Math.sin(a)));
      if (s.ky && s.ky > 0) cols.push(force(-Math.sin(a), Math.cos(a)));
      if (hasFrames && s.kz && s.kz > 0) cols.push([0, 0, 1]);
      return cols;
    }
    default: return [];
  }
}

/**
 * The first node the elements, connectors and constraints leave out, or the nodes
 * a connected walk from the first one does not reach — the message the solve gives
 * for each, or null. `hidden`: nodes the model does not have (the interior nodes of
 * a variable member's pieces, `variable-members.ts`), walked but never named.
 */
function connectivityRefusal(nodeIds: Iterable<number>, connected: Set<number>, adj: Map<number, Set<number>>, hint: () => string = () => '', hidden?: ReadonlySet<number>): string | null {
  for (const nodeId of nodeIds) {
    if (!connected.has(nodeId)) return t('svc.disconnectedNode').replace('{n}', String(nodeId));
  }
  if (connected.size === 0) return null;
  const visited = new Set<number>();
  const startNode = connected.values().next().value!;
  const queue = [startNode];
  visited.add(startNode);
  // Index-based queue: shift() would make the walk O(n²) in node moves.
  for (let qi = 0; qi < queue.length; qi++) {
    for (const nb of adj.get(queue[qi]) ?? []) {
      if (!visited.has(nb)) { visited.add(nb); queue.push(nb); }
    }
  }
  if (visited.size < connected.size) {
    const disconnected = [...connected].filter(n => !visited.has(n) && !hidden?.has(n));
    const ids = disconnected.length > 20 ? `${disconnected.slice(0, 20).join(', ')}, … (${disconnected.length})` : disconnected.join(', ');
    // And, when members pass nodes they are not cut at, why and what joins them (`nodesOnMembersHint`).
    return t('svc.disconnectedGraph').replace('{ids}', ids) + hint();
  }
  return null;
}

/**
 * The structural checks of a plane solve, read off the solver's own input: support
 * count, external stability, one connected structure, roller layouts and the hinge
 * mechanisms the rank check would only name by DOF. The static solve runs them on
 * the input it is about to send; P-Δ, buckling, modal and plastic collapse run the
 * same function on theirs (`advancedRefusal2D`), so a model is refused by all of
 * them, with the same words, or by none.
 */
function structuralChecks2D(input: SolverInput): string | null {
  const elements = [...input.elements.values()];
  const supports = [...input.supports.values()];
  const hasFrames = elements.some(e => e.type === 'frame');

  // Count support DOFs for basic stability check
  const constrainedDOFs = supports.reduce((sum, support) => sum + reactionColumns2D(support, 0, 0, hasFrames).length, 0);
  if (constrainedDOFs < 3) {
    return t('svc.hypostaticDofs').replace('{n}', String(constrainedDOFs));
  }

  // ── External stability: reaction equilibrium matrix rank check ──
  {
    const at = supports.map(s => ({ s, nd: input.nodes.get(s.nodeId) })).filter(x => x.nd);
    let cx = 0, cz = 0;
    for (const { nd } of at) { cx += nd!.x; cz += nd!.z; }
    cx /= at.length || 1; cz /= at.length || 1;
    const cols = at.flatMap(({ s, nd }) => reactionColumns2D(s, nd!.x - cx, nd!.z - cz, hasFrames));

    if (cols.length >= 3) {
      const G = [[0,0,0],[0,0,0],[0,0,0]];
      for (const c of cols) {
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < 3; j++)
            G[i][j] += c[i] * c[j];
      }
      const det = G[0][0] * (G[1][1]*G[2][2] - G[1][2]*G[2][1])
                - G[0][1] * (G[1][0]*G[2][2] - G[1][2]*G[2][0])
                + G[0][2] * (G[1][0]*G[2][1] - G[1][1]*G[2][0]);

      const tr = G[0][0] + G[1][1] + G[2][2];
      const relDet = tr > 1e-20 ? Math.abs(det) / (tr * tr * tr) : 0;

      if (relDet < 1e-10) {
        const hasRx = cols.some(c => Math.abs(c[0]) > 1e-12);
        const hasRy = cols.some(c => Math.abs(c[1]) > 1e-12);
        const hasMoment = cols.some(c => Math.abs(c[2]) > 1e-12);

        if (!hasRx) return t('svc.hypostaticNoHoriz');
        if (!hasRy) return t('svc.hypostaticNoVert');
        if (!hasMoment) return t('svc.hypostaticNoMoment');
        return t('svc.hypostaticUnstable');
      }
    }
  }

  // ── Graph connectivity: structure must be a single connected component ──
  {
    const connected = new Set<number>();
    for (const e of elements) { connected.add(e.nodeI); connected.add(e.nodeJ); }
    for (const c of input.connectors?.values() ?? []) { connected.add(c.nodeI); connected.add(c.nodeJ); }
    addConstraintConnectivity(connected, input.constraints ?? []);
    const adj = new Map<number, Set<number>>();
    for (const nid of connected) adj.set(nid, new Set());
    for (const e of elements) { adj.get(e.nodeI)!.add(e.nodeJ); adj.get(e.nodeJ)!.add(e.nodeI); }
    for (const c of input.connectors?.values() ?? []) { adj.get(c.nodeI)?.add(c.nodeJ); adj.get(c.nodeJ)?.add(c.nodeI); }
    addConstraintAdjacency(adj, input.constraints ?? []);
    const refusal = connectivityRefusal([], connected, adj, () => nodesOnMembersHint({
      nodes: new Map([...input.nodes].map(([id, n]) => [id, { x: n.x, y: n.z }])), elements: input.elements,
    }));
    if (refusal) return refusal;
  }

  // ── Roller layouts ──
  // An inclined roller is not a horizontal one: it reacts along its own normal, and
  // rollers with non-parallel reactions can hold a structure even on one line.
  {
    const rollers = supports.filter(s => s.type === 'rollerX' || s.type === 'rollerZ' || s.type === 'inclinedRoller');
    if (supports.length >= 2) {
      if (supports.every(s => s.type === 'rollerX')) return planeLettersShown(t('svc.unstableAllRollersX'));
      if (supports.every(s => s.type === 'rollerZ')) return planeLettersShown(t('svc.unstableAllRollersY'));
      const pts = supports.map(s => input.nodes.get(s.nodeId)).filter((n): n is NonNullable<typeof n> => !!n);
      const allCollinear = pts.length < 3 ? false : (() => {
        const x0 = pts[0].x, z0 = pts[0].z;
        const dx = pts[1].x - x0, dz = pts[1].z - z0;
        const len = Math.sqrt(dx * dx + dz * dz);
        if (len < 1e-10) return false;
        return pts.slice(2).every(p => Math.abs(dx * (p.z - z0) - dz * (p.x - x0)) / len < 1e-6);
      })();
      if (allCollinear && rollers.length === supports.length) {
        const normal = (s: typeof rollers[number]): [number, number] =>
          s.type === 'rollerX' ? [0, 1] : s.type === 'rollerZ' ? [1, 0] : [-Math.sin(s.angle ?? 0), Math.cos(s.angle ?? 0)];
        const [n0x, n0z] = normal(rollers[0]);
        if (rollers.every(r => { const [nx, nz] = normal(r); return Math.abs(n0x * nz - n0z * nx) < 1e-9; })) {
          return t('svc.unstableCollinearRollers');
        }
      }
    }
  }

  // ── Hinge mechanism: collinear elements all hinged at a node ──
  {
    const nodeHingeCount = new Map<number, number>();
    const nodeElemCount = new Map<number, number>();
    const nodeDoubleHingedOrTruss = new Map<number, number>();
    for (const elem of elements) {
      nodeElemCount.set(elem.nodeI, (nodeElemCount.get(elem.nodeI) ?? 0) + 1);
      nodeElemCount.set(elem.nodeJ, (nodeElemCount.get(elem.nodeJ) ?? 0) + 1);
      if (elem.hingeStart) nodeHingeCount.set(elem.nodeI, (nodeHingeCount.get(elem.nodeI) ?? 0) + 1);
      if (elem.hingeEnd) nodeHingeCount.set(elem.nodeJ, (nodeHingeCount.get(elem.nodeJ) ?? 0) + 1);
      if ((elem.hingeStart && elem.hingeEnd) || elem.type === 'truss') {
        nodeDoubleHingedOrTruss.set(elem.nodeI, (nodeDoubleHingedOrTruss.get(elem.nodeI) ?? 0) + 1);
        nodeDoubleHingedOrTruss.set(elem.nodeJ, (nodeDoubleHingedOrTruss.get(elem.nodeJ) ?? 0) + 1);
      }
    }
    const supportedNodes = new Set(supports.map(s => s.nodeId));
    for (const [nodeId, hinges] of nodeHingeCount) {
      const elems = nodeElemCount.get(nodeId) ?? 0;
      if (hinges >= elems && elems >= 2 && !supportedNodes.has(nodeId)) {
        if ((nodeDoubleHingedOrTruss.get(nodeId) ?? 0) === 0) continue;
        const node = input.nodes.get(nodeId);
        if (!node) continue;
        const angles: number[] = [];
        for (const el of elements) {
          if (el.nodeI === nodeId || el.nodeJ === nodeId) {
            const other = input.nodes.get(el.nodeI === nodeId ? el.nodeJ : el.nodeI);
            if (other) angles.push(Math.atan2(other.z - node.z, other.x - node.x));
          }
        }
        let allCollinearHere = true;
        if (angles.length >= 2) {
          const ref = angles[0];
          for (let k = 1; k < angles.length; k++) {
            let diff = Math.abs(angles[k] - ref) % Math.PI;
            if (diff > Math.PI / 2) diff = Math.PI - diff;
            if (diff > 0.1) { allCollinearHere = false; break; }
          }
        }
        if (allCollinearHere) {
          return t('svc.mechCollinearHinge').replace('{n}', String(nodeId)).replace('{elems}', String(elems));
        }
      }
    }
  }

  // ── Double-hinged elements creating lateral mechanism ──
  {
    const nodeFrameCount2 = new Map<number, number>();
    const nodeDoubleHingedCount = new Map<number, number>();
    const nodeHingeCount2 = new Map<number, number>();
    for (const elem of elements) {
      if (elem.type !== 'frame') continue;
      nodeFrameCount2.set(elem.nodeI, (nodeFrameCount2.get(elem.nodeI) ?? 0) + 1);
      nodeFrameCount2.set(elem.nodeJ, (nodeFrameCount2.get(elem.nodeJ) ?? 0) + 1);
      if (elem.hingeStart && elem.hingeEnd) {
        nodeDoubleHingedCount.set(elem.nodeI, (nodeDoubleHingedCount.get(elem.nodeI) ?? 0) + 1);
        nodeDoubleHingedCount.set(elem.nodeJ, (nodeDoubleHingedCount.get(elem.nodeJ) ?? 0) + 1);
      }
      if (elem.hingeStart) nodeHingeCount2.set(elem.nodeI, (nodeHingeCount2.get(elem.nodeI) ?? 0) + 1);
      if (elem.hingeEnd) nodeHingeCount2.set(elem.nodeJ, (nodeHingeCount2.get(elem.nodeJ) ?? 0) + 1);
    }
    const supportMap2 = new Map(supports.map(s => [s.nodeId, s.type]));
    for (const [nodeId, frames] of nodeFrameCount2) {
      const dblCount = nodeDoubleHingedCount.get(nodeId) ?? 0;
      const hinges = nodeHingeCount2.get(nodeId) ?? 0;
      const supType = supportMap2.get(nodeId);
      const hasRotSupport = supType === 'fixed' || supType === 'spring';
      if (dblCount >= frames && frames >= 2 && !supType) {
        return t('svc.mechDoubleHinged').replace('{n}', String(nodeId)).replace('{elems}', String(frames));
      }
      if (hinges >= frames && frames >= 2 && dblCount > 0 && !hasRotSupport) {
        return t('svc.mechInsufficientStiffness').replace('{n}', String(nodeId)).replace('{elems}', String(frames)).replace('{dbl}', String(dblCount));
      }
    }
  }
  return null;
}

/**
 * The kinematic pre-check of a plane solve: the engine's rank analysis, read
 * through `kinematic-2d.ts`, which gives its diagnosis in the active language
 * and the app's axis names. Reading the raw engine result instead showed the
 * engine's Spanish sentence in its Y-up vocabulary ("desplazamiento en Y",
 * "rotación en Z") in every locale. Memoized on the wire key.
 */
function kinematicRefusal2D(input: SolverInput, wireKey: string, onKinematic?: (k: KinematicResult | null) => void): string | null {
  // The diagnosis is a sentence in the active language: cached per language.
  const key = `${i18n.locale}|${wireKey}`;
  let kin = kinematicCacheGet(key);
  if (kin === undefined) {
    try {
      const k = analyzeKinematics(input);
      // Without the engine only the counting degree is known: no verdict, as before.
      kin = k.rankAnalysis === 'unavailable' ? null : k;
    } catch {
      kin = null;
    }
    kinematicCacheSet(key, kin);
  }
  if (onKinematic) onKinematic(kin);
  return kin && !kin.isSolvable ? unsolvableMessage(kin) : null;
}

/** A plane solver input without its loads: what the structural checks read. */
function solverFrame2D(model: ModelData): SolverInput {
  return {
    nodes: new Map(Array.from(model.nodes.entries()).map(([id, n]) => [id, { id: n.id, x: n.x, z: n.y }])),
    materials: new Map(Array.from(model.materials.entries()).map(([id, m]) => [id, { id: m.id, e: m.e, nu: m.nu }])),
    // 2D solver uses the effective bending inertia (accounts for section rotation via Mohr)
    sections: new Map(Array.from(model.sections.entries()).map(([id, s]) => {
      const props = solverProperties(s);
      return [id, { id: s.id, a: props.a, iz: effectiveBendingInertia(s, props) }];
    })),
    elements: new Map(Array.from(model.elements.entries()).map(([id, e]) => [id, {
      id: e.id, type: e.behaviour === 'cable' ? 'cable' : e.type, nodeI: e.nodeI, nodeJ: e.nodeJ,
      materialId: e.materialId, sectionId: e.sectionId,
      hingeStart: e.releaseI?.mz === true, hingeEnd: e.releaseJ?.mz === true,
    }])),
    supports: buildSolverSupports2D(model),
    loads: [],
    // Carry constraints + connectors into the 2D wire (mirrors buildSolverInput3D)
    // so a node coupled only via a constraint/connector — which the preflight
    // credits as connected — actually receives stiffness and the 2D constrained
    // solver can solve it, instead of being handed a singular system.
    // constraintsTo2D translates the stored 3D DOF semantics to [ux, uz, ry].
    constraints: constraintsTo2D(model.constraints),
    connectors: model.connectors,
  };
}

/**
 * The static solve's refusal of a plane model, for an analysis that has only the
 * solver input: P-Δ, buckling, modal and plastic collapse (see `wasm-solver.ts`,
 * `setAdvancedGuards`). They used to go straight to the engine, so a stray node
 * came back as "Singular stiffness matrix", a beam with two internal hinges as a
 * converged P-Δ with rotations of 1e11 rad, and a beam on two rollers as natural
 * frequencies. The checks are the solve's own: the node checks `preflightModel2D`
 * makes on the model, repeated on the input, then `structuralChecks2D` and the
 * kinematic pre-check. Returns the solve's message, or null.
 */
export function advancedRefusal2D(input: SolverInput): string | null {
  if (input.nodes.size < 2 || input.elements.size < 1) return t('svc.needNodesAndElements');
  if (input.supports.size < 1) return t('svc.needSupport');
  const connected = new Set<number>();
  for (const e of input.elements.values()) { connected.add(e.nodeI); connected.add(e.nodeJ); }
  for (const c of input.connectors?.values() ?? []) { connected.add(c.nodeI); connected.add(c.nodeJ); }
  addConstraintConnectivity(connected, input.constraints ?? []);
  for (const nodeId of input.nodes.keys()) {
    if (!connected.has(nodeId)) return t('svc.disconnectedNode').replace('{n}', String(nodeId));
  }
  for (const e of input.elements.values()) {
    const ni = input.nodes.get(e.nodeI), nj = input.nodes.get(e.nodeJ);
    if (ni && nj && Math.hypot(nj.x - ni.x, nj.z - ni.z) < 1e-6) {
      return t('svc.zeroLengthElement').replace('{n}', String(e.id)).replace('{ni}', String(e.nodeI)).replace('{nj}', String(e.nodeJ));
    }
  }
  const structural = structuralChecks2D(input);
  if (structural) return structural;
  const momentNode = unheldNodalMoment2D(input);
  if (momentNode !== null) return tp('svc.momentOnTrussNode', { n: momentNode });
  for (const l of input.loads) {
    if (l.type === 'nodal') {
      if (!input.nodes.has(l.data.nodeId)) return t('svc.loadRefNodeMissing').replace('{n}', String(l.data.nodeId));
    } else if (!input.elements.has(l.data.elementId)) {
      const key = l.type === 'distributed' ? 'svc.loadRefDistMissing' : l.type === 'pointOnElement' ? 'svc.loadRefPointMissing' : 'svc.loadRefThermalMissing';
      return t(key).replace('{n}', String(l.data.elementId));
    }
  }
  return kinematicRefusal2D(input, `2d:${finiteWireJson(input2DToWireObject(input))}`);
}

/**
 * Validation + wire-input construction for a 2D solve (shared by the sync and
 * async solve paths). Returns the preparation, or an error string, or null.
 * Also returns the KinematicResult via the optional `onKinematic` callback.
 */
function prepareSolve2D(
  model: ModelData,
  weights: readonly SelfWeightLoad[],
  onKinematic?: (k: KinematicResult | null) => void,
  caseIds?: readonly number[],
): Solve2DPreparation | string {
  noteStructuralSolve();
  if (model.nodes.size < 2 || model.elements.size < 1) {
    return t('svc.needNodesAndElements');
  }
  if (model.supports.size < 1) {
    return t('svc.needSupport');
  }

  const numberRefusal = modelInputRefusal(model);
  if (numberRefusal) return numberRefusal;
  const { error: preflightError } = preflightModel2D(model);
  if (preflightError) return preflightError;

  const frame = solverFrame2D(model);
  const structural = structuralChecks2D(frame);
  if (structural) return structural;

  // Check that loads reference valid entities
  for (const l of model.loads) {
    if (l.type === 'nodal') {
      if (!model.nodes.has(l.data.nodeId)) {
        return t('svc.loadRefNodeMissing').replace('{n}', String(l.data.nodeId));
      }
    } else if (l.type === 'distributed') {
      if (!model.elements.has((l.data as DistributedLoad).elementId)) {
        return t('svc.loadRefDistMissing').replace('{n}', String((l.data as DistributedLoad).elementId));
      }
    } else if (l.type === 'pointOnElement') {
      if (!model.elements.has((l.data as PointLoadOnElement).elementId)) {
        return t('svc.loadRefPointMissing').replace('{n}', String((l.data as PointLoadOnElement).elementId));
      }
    } else if (l.type === 'thermal') {
      if (!model.elements.has((l.data as ThermalLoad).elementId)) {
        return t('svc.loadRefThermalMissing').replace('{n}', String((l.data as ThermalLoad).elementId));
      }
    }
  }

  // Build solver loads array (shared with the multi-case combo path)
  let input: SolverInput;
  try { input = { ...frame, loads: buildSolverLoads2D(model, frame, model.loads, weights, caseIds) }; }
  catch (error) {
    const refusal = loadRefusal(error);
    if (refusal) return refusal;
    throw error;
  }

  // A moment on a node nothing there can turn against is a modeling error said by
  // name, not a vanishing-spring reaction that leaves the loads unbalanced.
  const momentNode = unheldNodalMoment2D(input);
  if (momentNode !== null) return tp('svc.momentOnTrussNode', { n: momentNode });

  // Kinematic analysis — memoized on the wire key. A full WASM round trip per
  // solve (serialize → analyze → parse) is by far the most expensive part of
  // validation, and the async path calls prepare on every edit even when the
  // solve itself is memoized. The wire key is also reused by the caller as the
  // solve-cache key, so it is computed once.
  let wireKey: string;
  try { wireKey = `2d:${finiteWireJson(input2DToWireObject(input))}`; }
  catch (error) {
    if (refusedWithCode(error, 'non_finite_result')) return localizeEngineText(errorText(error, String(error)));
    throw error;
  }
  const kinematicRefusal = kinematicRefusal2D(input, wireKey, onKinematic);
  if (kinematicRefusal) return kinematicRefusal;

  // Basic 2D sliding joints: ephemerally expand each translational release into
  // a coincident helper node + DOF-tying constraints. Done AFTER the kinematic
  // pre-check (which sees the clean, rigid model) and BEFORE the solve, so the
  // constrained solver handles the relaxed system and its own singularity
  // diagnostics. No-op when no element has a slider. Helper-node results are
  // pruned below so they never surface in node tables/selection.
  const slidingHelperIds = modelHasSlidingJoints(model.elements.values())
    ? expandSlidingJoints2D(input, model.elements)
    : new Set<number>();

  return { input, slidingHelperIds, modelNodeIds: new Set(model.nodes.keys()), wireKey };
}

/**
 * What to tell the user when the kinematic pre-check stops the solve.
 *
 * A model the engine refused for its data carries the validator's message,
 * worded as the solve would have reported it. Returning the generic diagnosis
 * instead ("the model has invalid data") hid which data: the solve that would
 * have named it never runs once this check says no.
 */
function unsolvableMessage(kinematic: KinematicResult): string {
  return kinematic.invalidInput
    ? t('svc.solverError').replace('{n}', kinematic.invalidInput)
    : kinematic.diagnosis;
}

/** Prune ephemeral sliding-joint helper-node results (no-op without sliders). */
function finalizeSolve2DResults(results: AnalysisResults, prep: Solve2DPreparation): AnalysisResults {
  if (prep.slidingHelperIds.size > 0) {
    return pruneHelperNodeResults(results as any, prep.modelNodeIds) as any;
  }
  return results;
}

/**
 * The wire input of every plain linear static solve this module returned, keyed by its result,
 * so the certificate (`store/certificate.svelte.ts`) is computed for exactly what was solved.
 * Results of any other analysis (non-linear, combinations, …) are never in it.
 */
const certifiableInputs = new WeakMap<object, CertifiableInput>();
export interface CertifiableInput { dim: '2d' | '3d'; wire: () => Record<string, any> }

function certifiable<R extends object>(results: R, dim: '2d' | '3d', wire: () => Record<string, any>): R {
  certifiableInputs.set(results, { dim, wire });
  return results;
}

/** The input a published linear static result was solved from, or null when it cannot be certified. */
export function certifiableInputOf(results: object): CertifiableInput | null {
  return certifiableInputs.get(results) ?? null;
}

/**
 * The multi-case wire input behind every case and combination result one engine multi-case solve
 * returned (`certify_multi_case_2d/3d` takes it as it is), with the engine names of each case and
 * combination by id. Each result object is keyed to it; a result rebuilt afterwards (a settlement
 * added, a spectral part superposed, helper nodes pruned…) is a new object, and is not certified.
 */
export interface CertifiableMultiCase {
  dim: '2d' | '3d';
  wire: () => Record<string, any>;
  caseNames: Map<number, string>;
  comboNames: Map<number, string>;
}
const certifiableMulti = new WeakMap<object, { input: CertifiableMultiCase; id: number }>();

function invert<K, V>(m: Map<K, V>): Map<V, K> {
  return new Map([...m].map(([k, v]) => [v, k]));
}

function certifiableMultiCase(perCase: Map<number, object>, perCombo: Map<number, object>, input: CertifiableMultiCase): void {
  for (const [id, r] of perCase) if (input.caseNames.has(id)) certifiableMulti.set(r, { input, id });
  for (const [id, r] of perCombo) if (input.comboNames.has(id)) certifiableMulti.set(r, { input, id });
}

/**
 * What of a published combination bundle can be certified: the multi-case input, the cases and
 * combinations (by id) that are still that solve's results, and whether the envelope is (every
 * combination of it is, and every one is published). Null when none is.
 */
export function certifiableMultiCaseOf(
  perCase: Map<number, object>,
  perCombo: Map<number, object>,
): { input: CertifiableMultiCase; cases: Set<number>; combos: Set<number>; envelope: boolean } | null {
  let input: CertifiableMultiCase | null = null;
  const own = (id: number, r: object) => {
    const tag = certifiableMulti.get(r);
    if (!tag || tag.id !== id) return false;
    input ??= tag.input;
    return tag.input === input;
  };
  const cases = new Set([...perCase].filter(([id, r]) => own(id, r)).map(([id]) => id));
  const combos = new Set([...perCombo].filter(([id, r]) => own(id, r)).map(([id]) => id));
  if (!input) return null;
  const found: CertifiableMultiCase = input;
  const envelope = combos.size > 0 && combos.size === perCombo.size && combos.size === found.comboNames.size;
  return { input: found, cases, combos, envelope };
}

/**
 * The single-solve input of an "all loads" result summed from the cases of one multi-case solve
 * at `factors` (live-calc, linear models only): those cases' loads, scaled, on the same
 * structure. Null unless every case summed is still that solve's own result.
 */
export function allLoadsInputOf(
  perCase: Map<number, object>,
  factors: ReadonlyArray<{ caseId: number; factor: number }>,
): CertifiableInput | null {
  let input: CertifiableMultiCase | null = null;
  for (const f of factors) {
    const r = perCase.get(f.caseId);
    const tag = r ? certifiableMulti.get(r) : undefined;
    if (!tag || tag.id !== f.caseId || !tag.input.caseNames.has(f.caseId) || (input && tag.input !== input)) return null;
    input = tag.input;
  }
  if (!input || input.dim !== '3d') return null;
  const found: CertifiableMultiCase = input;
  return {
    dim: '3d',
    wire: () => {
      const w = found.wire();
      const byName = new Map<string, SolverLoad3D[]>(w.loadCases.map((c: { name: string; loads: SolverLoad3D[] }) => [c.name, c.loads]));
      const loads = factors.flatMap((f) => (byName.get(found.caseNames.get(f.caseId)!) ?? []).map((l) => scaleSolverLoad(l, f.factor)));
      return { ...w.solver, loads };
    },
  };
}

/*
 * Inputs the discretization estimate may read but the certificate may not: the certificate
 * bounds the solve it re-runs, and a sum of other solves is not that solve; the estimate is about
 * the mesh, which they share.
 */
const estimableOnly = new WeakMap<object, CertifiableInput>();

/** Tag a published "all loads" sum with the single solve it stands for (see `allLoadsInputOf`). */
export function markAllLoads(result: object, perCase: Map<number, object>, factors: ReadonlyArray<{ caseId: number; factor: number }>): void {
  const input = allLoadsInputOf(perCase, factors);
  if (input) estimableOnly.set(result, input);
}

/** The input the discretization estimate of a published 3D result reads, or null. */
export function estimableInputOf(results: object): CertifiableInput | null {
  return certifiableInputOf(results) ?? estimableOnly.get(results) ?? null;
}

export function validateAndSolve2D(
  model: ModelData,
  includeSelfWeight = false,
  onKinematic?: (k: KinematicResult | null) => void,
): AnalysisResults | string | null {
  return solveWithWeights2D(model, selfWeightFor(model, null, includeSelfWeight), onKinematic);
}

function solveWithWeights2D(
  model: ModelData,
  weights: readonly SelfWeightLoad[],
  onKinematic?: (k: KinematicResult | null) => void,
  caseIds?: readonly number[],
): AnalysisResults | string {
  const prep = prepareSolve2D(model, weights, onKinematic, caseIds);
  if (typeof prep === 'string') return prep;

  try {
    const t0 = performance.now();
    const results = solveStructure(prep.input);
    const dt = performance.now() - t0;
    console.log(`Estructura resuelta en ${dt.toFixed(1)} ms — ${model.nodes.size} nodos, ${model.elements.size} elementos`);
    return withPlanarLoads(certifiable(finalizeSolve2DResults(results, prep), '2d', () => input2DToWireObject(prep.input)), { weights });
  } catch (err: any) {
    console.error('Solver error:', err);
    return knownIssueRefusal(err) ?? t('svc.solverError').replace('{n}', localizeEngineText(errorText(err, String(err))));
  }
}

// ─── Solve-result memoization (LRU) ─────────────────────────────

const KINEMATIC_CACHE_MAX = 12;
const kinematicCache = new Map<string, KinematicResult | null>();

function kinematicCacheGet(key: string): KinematicResult | null | undefined {
  const value = kinematicCache.get(key);
  if (value !== undefined) {
    kinematicCache.delete(key);
    kinematicCache.set(key, value);
  }
  return value;
}

function kinematicCacheSet(key: string, value: KinematicResult | null): void {
  kinematicCache.delete(key);
  kinematicCache.set(key, value);
  if (kinematicCache.size > KINEMATIC_CACHE_MAX) {
    kinematicCache.delete(kinematicCache.keys().next().value!);
  }
}

/**
 * Small LRU over finalized solve results, keyed by the serialized wire input.
 * The wire already encodes every analysis-relevant option: includeSelfWeight
 * (baked into loads), leftHand (wire field), drawPlane (model remapped before
 * the call), constraints/connectors. The '2d:'/'3d:' prefix distinguishes
 * analysis modes. Used by the async (worker) solve paths only.
 */
const SOLVE_CACHE_MAX = 6;
const solveResultCache = new Map<string, AnalysisResults | AnalysisResults3D>();

function solveCacheGet(key: string): AnalysisResults | AnalysisResults3D | undefined {
  const value = solveResultCache.get(key);
  if (value !== undefined) {
    // LRU touch: re-insert at the end.
    solveResultCache.delete(key);
    solveResultCache.set(key, value);
  }
  return value;
}

function solveCacheSet(key: string, value: AnalysisResults | AnalysisResults3D): void {
  solveResultCache.delete(key);
  solveResultCache.set(key, value);
  if (solveResultCache.size > SOLVE_CACHE_MAX) {
    solveResultCache.delete(solveResultCache.keys().next().value!);
  }
}

/** Test hook: clear the solve-result memoization cache. */
export function clearSolveResultCache(): void {
  solveResultCache.clear();
  kinematicCache.clear();
}

/** Test hook: current number of memoized solve results. */
export function solveResultCacheSize(): number {
  return solveResultCache.size;
}

/**
 * Async 2D solve: runs the engine in a worker from the pool (UI stays
 * responsive), with a small LRU memo (undo/redo and no-op edits skip the
 * solve). Falls back to the synchronous main-thread solver when Workers are
 * unavailable. Same result shape and string-error semantics as validateAndSolve2D.
 */
export async function validateAndSolve2DAsync(
  model: ModelData,
  includeSelfWeight = false,
  onKinematic?: (k: KinematicResult | null) => void,
): Promise<AnalysisResults | string | null> {
  const weights = selfWeightFor(model, null, includeSelfWeight);
  const prep = prepareSolve2D(model, weights, onKinematic);
  if (typeof prep === 'string') return prep;

  const cacheKey = `${prep.wireKey}|${JSON.stringify(weights)}`;
  const cached = solveCacheGet(cacheKey);
  if (cached) {
    console.log(`Estructura resuelta (caché) — ${model.nodes.size} nodos, ${model.elements.size} elementos`);
    return cached as AnalysisResults;
  }

  try {
    const t0 = performance.now();
    let results: AnalysisResults;
    try {
      results = await solve2DInWorker(finiteObjectWire(input2DToWireObject(prep.input)));
    } catch (e) {
      if (!(e instanceof PoolUnavailableError)) throw e;
      results = solveStructure(prep.input);
    }
    const dt = performance.now() - t0;
    console.log(`Estructura resuelta en ${dt.toFixed(1)} ms — ${model.nodes.size} nodos, ${model.elements.size} elementos`);
    const certified = certifiable(finalizeSolve2DResults(results, prep), '2d', () => input2DToWireObject(prep.input));
    const finalResults = withPlanarLoads(certified, { weights });
    solveCacheSet(cacheKey, finalResults);
    return finalResults;
  } catch (err: any) {
    console.error('Solver error:', err);
    return knownIssueRefusal(err) ?? t('svc.solverError').replace('{n}', localizeEngineText(errorText(err, String(err))));
  }
}

// ─── 2D: buildSolverInput2D ──────────────────────────────────────

export function buildSolverInput2D(model: ModelData, includeSelfWeight = false): SolverInput | null {
  requireModelInput(model);
  if (shellsRequirePro3D(model)) return null;
  if (model.nodes.size < 2 || model.elements.size < 1 || model.supports.size < 1) return null;
  // The same builder as every 2D path, material α included (buildSolverLoads2D).
  const input = solverFrame2D(model);
  input.loads = buildSolverLoads2D(model, input, model.loads, selfWeightFor(model, null, includeSelfWeight));
  return input;
}

// ─── 2D: solveCombinations2D ─────────────────────────────────────

/**
 * The plane combinations, with a settlement solved once and added once, as in 3D
 * (`settlement-case.ts`). Each case used to be solved on supports carrying the prescribed
 * displacement, so 1.2 D + 1.6 L moved a 10 mm settlement by 28 mm.
 */
export function solveCombinations2D(
  model: ModelData,
  loadCases: LoadCase[],
  combinations: LoadCombination[],
  includeSelfWeight = false,
): { perCase: Map<number, AnalysisResults>; perCombo: Map<number, AnalysisResults>; envelope: FullEnvelope } | string | null {
  const refused = modelInputRefusal(model) ?? missingCombinationCaseRefusal(loadCases.map(({ id }) => id), combinations);
  if (refused) return refused;
  const resolved = resolveCombinationFactors(combinations);
  if (typeof resolved === 'string') return resolved;
  combinations = resolved;
  if (combinations.some(isMagnitudeCombination)) return t('svc.planeMagnitudeUnsupported');
  const settled = hasSettlement(model.supports.values());
  let solved = solveCombinations2DCore(settled ? { ...model, supports: withoutSettlement(model.supports) } : model, loadCases, combinations, includeSelfWeight);
  if (!solved || typeof solved === 'string') return solved;
  if (settled) {
    const settlement = solveWithWeights2D({ ...model, loads: [] }, [], undefined, []);
    if (typeof settlement === 'string') return t('svc.errorInCase').replace('{n}', t('svc.settlementCase')).replace('{err}', settlement);
    solved = addSettlementCase2D(solved, settlement, combinations) ?? t('svc.envelopeError');
    if (typeof solved === 'string') return solved;
  }
  const cases = new Map(loadCases.map(c => [c.id, selfWeightFor(model, c, includeSelfWeight)]));
  for (const [id, result] of solved.perCase) withPlanarLoads(result, { weights: cases.get(id) ?? [], factors: new Map([[id, 1]]) });
  for (const combo of combinations) {
    const result = solved.perCombo.get(combo.id);
    if (!result) continue;
    const factors = new Map(sumCombinationFactors(combo.factors).map(f => [f.caseId, f.factor]));
    const weights = [...factors].flatMap(([id, scale]) => (cases.get(id) ?? []).map(w => ({ ...w, factor: w.factor * scale })));
    withPlanarLoads(result, { weights, factors });
  }
  return solved;
}

function solveCombinations2DCore(
  model: ModelData,
  loadCases: LoadCase[],
  combinations: LoadCombination[],
  includeSelfWeight = false,
): { perCase: Map<number, AnalysisResults>; perCombo: Map<number, AnalysisResults>; envelope: FullEnvelope } | string | null {
  if (model.nodes.size < 2 || model.elements.size < 1) return t('svc.needNodesAndElements');
  if (model.supports.size < 1) return t('svc.needSupport');
  if (combinations.length === 0) return t('svc.needCombination');

  // Same model-level rejections as the per-case path (disconnected nodes,
  // zero-length elements, 3D support types, 3D z-coords) — the engine accepts
  // these silently (a fixed3d restrains nothing in 2D; z is projected), so
  // without the gate the batch path would succeed where the legacy path
  // correctly refused.
  const preflightError = preflightModel2D(model).error;
  if (preflightError) return preflightError;

  // The engine's multi-case 2D solver rebuilds each case WITHOUT constraints
  // and connectors (load_cases.rs), and sliding joints expand into exactly
  // those primitives — models using them keep the per-case path so their
  // results stay correct. Names key the multi-case wire format, so duplicate
  // case/combo names also route to the id-keyed per-case path.
  const namesUnique =
    new Set(loadCases.map(c => c.name)).size === loadCases.length &&
    new Set(combinations.map(c => c.name)).size === combinations.length;
  if (
    !namesUnique ||
    constraintsTo2D(model.constraints).length > 0 ||
    (model.connectors?.size ?? 0) > 0 ||
    modelHasSlidingJoints(model.elements.values())
  ) {
    return solveCombinations2DFallback(model, loadCases, combinations, includeSelfWeight);
  }

  // Build base solver input once (structural data without loads)
  const baseInput = solverFrame2D(model);

  // Build per-case load arrays — reuse baseInput structure, only build loads per case
  const mcLoadCases: Array<{ name: string; loads: SolverInput['loads'] }> = [];
  const caseNameToId = new Map<string, number>();

  for (const lc of loadCases) {
    const caseLoads = model.loads.filter(l => (l.data.caseId ?? 1) === lc.id);
    try {
      const loads = buildSolverLoads2D(model, baseInput, caseLoads, selfWeightFor(model, lc, includeSelfWeight), [lc.id]);
      mcLoadCases.push({ name: lc.name, loads });
    } catch (error) {
      const refusal = loadRefusal(error);
      if (refusal) return tp('svc.errorInCase', { n: caseNameShown(lc), err: refusal });
      throw error;
    }
    caseNameToId.set(lc.name, lc.id);
  }

  if (mcLoadCases.length === 0) return t('svc.noLoadsApplied');

  // Build combination definitions (name-based factors for WASM multi-case)
  const mcCombinations: Array<{ name: string; factors: Record<string, number> }> = [];
  const comboNameToId = new Map<string, number>();

  const caseNames = invert(caseNameToId);
  for (const combo of combinations) {
    const factors = namedCombinationFactors(combo.factors, caseNames);
    if (Object.keys(factors).length === 0) continue;
    mcCombinations.push({ name: combo.name, factors });
    comboNameToId.set(combo.name, combo.id);
  }

  // Single WASM call: solves all cases, combines, computes envelope
  try {
    const t0 = performance.now();
    const mcResult = solveMultiCase2D({
      solver: baseInput,
      loadCases: mcLoadCases,
      combinations: mcCombinations,
    });
    const tWasm = performance.now() - t0;

    if (!mcResult || !mcResult.caseResults || !mcResult.combinationResults || !mcResult.envelope) {
      return t('svc.envelopeError');
    }

    // Map results back to id-keyed Maps
    const perCase = new Map<number, AnalysisResults>();
    for (const cr of mcResult.caseResults) {
      const id = caseNameToId.get(cr.name);
      if (id != null) perCase.set(id, cr.results);
    }

    const perCombo = new Map<number, AnalysisResults>();
    for (const cr of mcResult.combinationResults) {
      const id = comboNameToId.get(cr.name);
      if (id != null) perCombo.set(id, cr.results);
    }
    certifiableMultiCase(perCase, perCombo, {
      dim: '2d',
      wire: () => ({ solver: input2DToWireObject(baseInput), loadCases: mcLoadCases, combinations: mcCombinations }),
      caseNames, comboNames: invert(comboNameToId),
    });

    console.log(`[solveCombinations2D] WASM multi-case: ${tWasm.toFixed(0)} ms | Cases: ${perCase.size} | Combos: ${perCombo.size}`);

    recordEnvelopeSources(mcResult.envelope, mcResult.combinationResults.map((c: { results: AnalysisResults }) => c.results));
    return { perCase, perCombo, envelope: mcResult.envelope };
  } catch (err: any) {
    if (isContainmentRefusal(err)) return err instanceof Error ? err.message : String(err);
    // Fallback: if multi-case fails (e.g. an unsolvable case), the per-case
    // path reproduces the precise validation/kinematics error message.
    // (The engine throws plain strings, so don't rely on err.message.)
    console.warn('Multi-case 2D failed, falling back to per-case solve:', err?.message ?? String(err));
    return solveCombinations2DFallback(model, loadCases, combinations, includeSelfWeight);
  }
}

export function solveCasesOnly2D(model: ModelData, loadCases: LoadCase[], includeSelfWeight: boolean) {
  const refusal = modelInputRefusal(model) ?? preflightModel2D(model).error;
  if (refusal) return refusal;
  const settled = hasSettlement(model.supports.values());
  const forces = settled ? { ...model, supports: withoutSettlement(model.supports) } : model;
  const perCase = solveIndividualCases2D(forces, loadCases, includeSelfWeight);
  if (typeof perCase === 'string') return perCase;
  if (settled) {
    const settlement = solveWithWeights2D({ ...model, loads: [] }, [], undefined, []);
    if (typeof settlement === 'string') return settlement;
    perCase.set(SETTLEMENT_CASE_ID, settlement);
  }
  return { perCase, perCombo: new Map<number, AnalysisResults>(), envelope: null };
}

/** Fallback: solve cases individually (used when the model needs per-case
 *  features — constraints/connectors/sliding joints — or when the multi-case
 *  WASM call fails). */
function solveIndividualCases2D(model: ModelData, loadCases: LoadCase[], includeSelfWeight: boolean) {
  const perCase = new Map<number, AnalysisResults>();

  for (const lc of loadCases) {
    const caseModel: ModelData = { ...model, loads: model.loads.filter(l => (l.data.caseId ?? 1) === lc.id) };
    const result = solveWithWeights2D(caseModel, selfWeightFor(model, lc, includeSelfWeight), undefined, [lc.id]);
    if (typeof result === 'string') {
      return t('svc.errorInCase').replace('{n}', caseNameShown(lc)).replace('{err}', localizeEngineText(result));
    }
    if (result) perCase.set(lc.id, result);
    else return tp('svc.errorInCase', { n: caseNameShown(lc), err: t('pro.noResults') });
  }

  return perCase;
}

function solveCombinations2DFallback(
  model: ModelData,
  loadCases: LoadCase[],
  combinations: LoadCombination[],
  includeSelfWeight: boolean,
): { perCase: Map<number, AnalysisResults>; perCombo: Map<number, AnalysisResults>; envelope: FullEnvelope } | string | null {
  const perCase = solveIndividualCases2D(model, loadCases, includeSelfWeight);
  if (typeof perCase === 'string') return perCase;
  const missing = missingCombinationCaseRefusal(perCase.keys(), combinations);
  if (missing) return missing;
  if (perCase.size === 0) return t('svc.noLoadsApplied');

  const perCombo = new Map<number, AnalysisResults>();

  for (const combo of combinations) {
    const combined = combineResults(combo.factors, perCase);
    if (combined) perCombo.set(combo.id, combined);
  }

  const allComboResults = Array.from(perCombo.values());
  const envelope = computeEnvelope(allComboResults);

  if (!envelope) return t('svc.envelopeError');
  return { perCase, perCombo, envelope };
}

// ─── 3D: buildSolverInput3D ──────────────────────────────────────

class PlanarPointLoadProjectionError extends Error {}

/** Build a SolverInput3D from model data. Returns null if model is empty. */
/** Build only the loads array for a 3D solver input (avoids rebuilding all structural Maps per case). */
/*
 * ── The axis convention never reaches the analysis ──
 *
 * "Left-hand" negates each member's local y. That is a legitimate way to draw
 * and label a member, and a wrong way to solve one: the rotation matrix it
 * builds is improper, and applied to the rotational DOFs — pseudovectors — it
 * changed the answer (a 50 kN·m nodal moment moved a node 1,33 mm instead of
 * 5,02, and a reaction changed sign). So the analysis, its loads included, is
 * always right-handed, and the convention is a drawing choice: which side of a
 * member its diagrams are drawn on, and how its local axes are shown
 * (`diagram-render-3d`, the axis gizmo). The deformed shape and the free-body
 * arrows are physical and ignore it too.
 *
 * ── Except for what the user types in local axes ──
 *
 * A 3D member load entered in local axes (qY of a distributed load, Py of a
 * point load) is entered along the y the user SEES, and under the left-hand
 * convention that is the negated one. So those y components change sign here,
 * on their way into the right-handed analysis — the one place the convention
 * reaches it, and as a statement about input, not about the stiffness. The
 * load arrows are drawn along the same displayed axis (`scene-sync`).
 */
/**
 * The engine's loads for `loads`, plus self-weight.
 *
 * `selfWeight` is the self-weight loads to add (`self-weight.ts`), or a boolean meaning a
 * single solve of every load: the project's stated self-weight loads, or the older rule when it
 * states none. A per-case caller passes the case's own list, so a case never takes another's.
 */
export function buildSolverLoads3D(
  model: ModelData, loads: readonly Load[], selfWeight: boolean | SelfWeightLoad[], userLeftHand: boolean,
  /** A reader of where forces are (a mass source): an interior moment or axial force with no cut is lumped, not refused. */
  opts: { forcesOnly?: boolean; record?: RecordLoadCase<SolverLoad3D>; recordWeight?: RecordSelfWeight<SolverLoad3D> } = {},
): SolverLoad3D[] {
  const leftHand = false;
  requireLoadInput(loads);
  const solverLoads: SolverLoad3D[] = [];
  const project2DToXZ = shouldEmbedFlat2DModelIn3D(model);
  const refOf = (id: number) => memberRef3D(model, id, project2DToXZ);
  const takesNoBending = (id: number) => model.elements.get(id)?.type === 'truss';
  // A concentrated load and a tendon go by the solve's cuts' own predicate, one-way members
  // included: the cuts skip those, so their loads must not need one (`member-loads.ts`).
  const axialMember = (id: number) => memberTakesNoBending(model.elements.get(id));

  const truss = (id: number) => takesNoBending(id) ? refOf(id) : null;
  const positionCases = vehiclePositionCaseIds(model.loadCases);
  for (const l of loads) {
    const emitAssembled = (assembled: SolverLoad3D[]) => {
      opts.record?.(l.data.caseId ?? 1, assembled, l);
      for (const load of assembled) solverLoads.push(load);
    };
    const emit = (...batch: SolverLoad3D[]) => emitAssembled(transverseToNodes(batch, truss));
    if (l.type === 'nodal') {
      const vertical = get2DDisplayNodalLoadVertical(l.data);
      const moment = requirePlanarNodalMoment(l.data);
      // Standing in X–Z the plane is a reflection of the drawn X–Y one, (x, y) → (x, 0, y): a
      // counter-clockwise couple as drawn is about −Y there, as the reactions read (embedded My is
      // the plane's with its sign turned). It went in as +Y, the mirror image of the load drawn.
      emit({
        type: 'nodal',
        data: project2DToXZ
          ? { nodeId: l.data.nodeId, fx: l.data.fx, fy: 0, fz: vertical, mx: 0, my: -moment, mz: 0 }
          : { nodeId: l.data.nodeId, fx: l.data.fx, fy: vertical, fz: 0, mx: 0, my: 0, mz: moment },
      });
    } else if (l.type === 'nodal3d') {
      const d = l.data as NodalLoad3D;
      emit({
        type: 'nodal',
        data: { nodeId: d.nodeId, fx: d.fx, fy: d.fy, fz: d.fz, mx: d.mx, my: d.my, mz: d.mz },
      });
    } else if (l.type === 'distributed') {
      const d = l.data as DistributedLoad;
      const member = refOf(d.elementId);
      if (member) validateMemberLoadInterval(d.elementId, d.a ?? 0, d.b ?? member.axes.L, member.axes.L, member.points);
      const angle = d.angle ?? 0;
      const isGlobal = d.isGlobal ?? false;

      const elem = model.elements.get(d.elementId);
      if (!elem) continue;
      const ni = model.nodes.get(elem.nodeI);
      const nj = model.nodes.get(elem.nodeJ);
      if (!ni || !nj) continue;
      const niSolver = mapModelNodeToSolver3D(ni, project2DToXZ);
      const njSolver = mapModelNodeToSolver3D(nj, project2DToXZ);
      const edx = njSolver.x - niSolver.x;
      const edPlan = project2DToXZ ? (njSolver.z - niSolver.z) : (njSolver.y - niSolver.y);
      const L2d = Math.sqrt(edx * edx + edPlan * edPlan);
      if (L2d < 1e-10) continue;
      const cosTheta = edx / L2d, sinTheta = edPlan / L2d;
      const angleRad = angle * Math.PI / 180;

      const elemLocalY = (elem.localYx !== undefined && elem.localYy !== undefined && elem.localYz !== undefined)
        ? { x: elem.localYx, y: elem.localYy, z: elem.localYz } : undefined;
      const secRot1 = model.sections.get(elem.sectionId)?.rotation ?? 0;
      const axes = computeLocalAxes3D(niSolver, njSolver, elemLocalY, (elem.rollAngle ?? 0) + secRot1, leftHand);

      const projectLoad = (q: number): LoadVector => {
        if (Math.abs(q) < 1e-15) return LoadVector.from(zero());
        let dirX: number, dirY: number, dirZ: number;
        if (isGlobal) {
          dirX = Math.sin(angleRad);
          dirY = project2DToXZ ? 0 : Math.cos(angleRad);
          dirZ = project2DToXZ ? Math.cos(angleRad) : 0;
        } else {
          // In the drawn axes, like the plane solve (transverse-sign-2d.ts).
          const perpFactor = (project2DToXZ ? transverseSign(edx, edPlan) : 1) * Math.cos(angleRad);
          const axialFactor = Math.sin(angleRad);
          dirX = perpFactor * (-sinTheta) + axialFactor * cosTheta;
          dirY = project2DToXZ ? 0 : (perpFactor * cosTheta + axialFactor * sinTheta);
          dirZ = project2DToXZ ? (perpFactor * cosTheta + axialFactor * sinTheta) : 0;
        }
        return LoadVector.from([dirX, dirY, dirZ]).projectOnto(axes).scale(q);
      };

      const projI = projectLoad(d.qI);
      const projJ = projectLoad(d.qJ);

      // Across the member and along it, one member load: the engine carries the axial part
      // (qX) along the span, so N varies as the load says. As loads at the end nodes it left the
      // member a constant N, the average of its true end values.
      if ([...projI.value, ...projJ.value].some(v => Math.abs(v) > 1e-10)) {
        emit(distributedSolverRow3D(d.elementId, projI, projJ, d.a, d.b));
      }
    } else if (l.type === 'distributed3d') {
      // Local, global or projected, with its axial part: one reading for every consumer.
      const d = l.data as DistributedLoad3D;
      const m = refOf(d.elementId);
      if (!m) continue;
      const { a = 0, b = m.axes.L } = d;
      validateMemberLoadInterval(d.elementId, a, b, m.axes.L, m.points);
      const axialOnly = takesNoBending(d.elementId);
      if ((d.frame ?? 'local') === 'local') {
        const y = userLeftHand ? -1 : 1;
        emitAssembled(localDistributedToSolver(m, [d.qXI ?? 0, y * d.qYI, d.qZI],
          [d.qXJ ?? 0, y * d.qYJ, d.qZJ], a, b, axialOnly));
      } else {
        const { gI, gJ } = distributedGlobalEnds(d, m.axes, userLeftHand);
        emitAssembled(globalDistributedToSolver(m, gI, gJ, a, b, axialOnly));
      }
    } else if (l.type === 'pointOnElement') {
      // A plane point load in the space axes (`planePointLoad3D`), then as a space one: its
      // couple, and its interior axial part, at the node the solve cut there.
      const d: PlanePointLoadLike = l.data;
      const elem = model.elements.get(d.elementId);
      const ni = elem && model.nodes.get(elem.nodeI), nj = elem && model.nodes.get(elem.nodeJ);
      const m = refOf(d.elementId);
      if (!elem || !ni || !nj || !m) continue;
      const dx = nj.x - ni.x, dPlan = nj.y - ni.y;
      const origin = d[planarPointOrigin];
      if (origin?.shortProjection || planarPointProjectionTooShort(dx, dPlan)) {
        const moment = planarPointMomentWithoutProjection(d, origin?.a ?? d.a);
        if (moment === null) {
          requirePlanarPointMoment(d);
          throw new PlanarPointLoadProjectionError(tp('svc.planarPointLoadNoProjection', {
            load: origin?.loadId ?? l.data.id, n: origin?.elementId ?? d.elementId,
          }));
        }
        if (moment !== 0) {
          emit({
            type: 'nodal',
            data: { nodeId: origin?.nodeI ?? m.nodeI, fx: 0, fy: 0, fz: 0, ...planarMoment3D(moment, project2DToXZ) },
          });
        }
        continue;
      }
      const p3 = planePointLoad3D(d, dx, dPlan, project2DToXZ);
      emit(...(axialMember(d.elementId) ? pointWithCoupleToEnds(m, p3, userLeftHand) : pointToSolver(m, p3, userLeftHand, opts.forcesOnly)));
    } else if (l.type === 'pointOnElement3d') {
      // Its force and moment, local or global; inside the span an axial part or a moment sits on
      // the node the solve cut there (`member-point-loads.ts`).
      const d = l.data as PointLoadOnElement3D;
      const m = refOf(d.elementId);
      if (!m) continue;
      if (axialMember(d.elementId)) {
        if ([d.mx, d.my, d.mz].some((v) => v)) throw new PointLoadNeedsCut(d.elementId);
        const regularTruss = takesNoBending(d.elementId) && !model.elements.get(d.elementId)?.behaviour;
        if (!opts.forcesOnly && regularTruss && d.a !== 0 && d.a !== m.axes.L && isVehicleAxle(d, positionCases)) {
          const force = pointGlobal(d, m.axes, userLeftHand).F;
          emitAssembled([memberPointForceRow3D(d.elementId, d.a, localPointForce(m.axes, force))]);
        } else {
          emit(...pointToEnds(m, d, userLeftHand));
        }
      } else {
        emit(...pointToSolver(m, d, userLeftHand, opts.forcesOnly));
      }
    } else if (l.type === 'prestress3d') {
      // A tendon, as its equivalent loads (`prestress.ts`). A member that takes no bending takes
      // its anchor forces only.
      const d = l.data as PrestressLoad3D;
      const m = refOf(d.elementId);
      if (!m) continue;
      emit(...(axialMember(d.elementId) ? prestressToSolver(m, { ...d, eI: 0, eM: 0, eJ: 0 }) : prestressToSolver(m, d)));
    } else if (l.type === 'surface3d') {
      emit(...convertSurfaceLoad(l.data as SurfaceLoad3D, model.quads, model.nodes, model.plates));
    } else if (l.type === 'thermal') {
      const d = l.data as ThermalLoad;
      // The material's own α and the member's real depths, on a space model and an embedded plane
      // one alike (#407).
      const alpha = thermalAlphaOfElement(model, d.elementId);
      const depth = thermalDepths(model, d.elementId, project2DToXZ);
      emit({
        type: 'thermal' as const,
        data: {
          elementId: d.elementId,
          dtUniform: d.dtUniform,
          /*
           * ΔTg is the course's ∇T·h = ΔT(bottom face) − ΔT(top face), top
           * being the drawn z side — the plane solve's convention. It is a
           * gradient across local z (fef_thermal_3d: "gradient in Z → bending
           * about Y"), with the engine's opposite sign (+Z face hotter).
           *
           * An embedded plane model sent it across y, which bent each member
           * out of its plane (a fixed-fixed beam reacted with Mz, not My); a
           * space model sent it across z with the plane's sign reversed, so
           * the same load sagged in 2D and hogged in 3D.
           */
          /*
           * ΔTgy, ΔT(−y face) − ΔT(+y face), side to side: the engine's gradient across local y,
           * which takes the −y face as the hotter one, the opposite of its z (measured: a
           * cantilever with its −y face hotter bends to +y). Local y is the displayed axis, which
           * the left-handed convention flips.
           */
          dtGradientY: (d.dtGradientY ?? 0) * (userLeftHand ? -1 : 1),
          dtGradientZ: -d.dtGradient,
          ...(alpha !== undefined ? { alpha } : {}),
          ...(d.dtGradientY && depth.y !== undefined ? { depthY: depth.y } : {}),
          ...(d.dtGradient && depth.z !== undefined ? { depthZ: depth.z } : {}),
        },
      });
      if (d.strain) {
        // An initial strain, ε/α with the α it is sent with: exact, and independent of the material's.
        emit({ type: 'thermal' as const, data: { elementId: d.elementId, dtUniform: d.strain / ENGINE_ALPHA, dtGradientY: 0, dtGradientZ: 0, alpha: ENGINE_ALPHA } });
      }
    } else if (l.type === 'thermalQuad3d') {
      const tq = l.data as ThermalLoadQuad3D;
      const quad = tq.on === 'plate' ? model.plates?.get(tq.quadId) : model.quads?.get(tq.quadId);
      const curved = tq.on !== 'plate' && !!model.quads?.get(tq.quadId)?.curved;
      emit(...convertThermalQuadLoad(tq, thermalAlphaOf(quad ? model.materials.get(quad.materialId) : undefined), curved));
    }
  }

  // Self-weight: a member load along the member, and the corners' shares on a shell.
  const selfWeightLoads = Array.isArray(selfWeight) ? selfWeight : selfWeightFor(model, null, selfWeight);
  for (const source of selfWeightSources(model, selfWeightLoads)) {
    const rows = selfWeightSolverLoads(model, source, refOf, takesNoBending);
    opts.recordWeight?.(source, rows);
    solverLoads.push(...rows);
  }

  // A truss takes no bending, and the engine drops a transverse load on one: its end nodes take
  // the simply supported reactions instead.
  return solverLoads;
}

/**
 * Does this 3D model contain anything that carries load?
 *
 * ── Why this is not `elements.size >= 1` ──────────────────────────
 *
 * It was, in four places, and that made a shell a decoration. A mat
 * foundation IS its plates: the correct way to model one is to keep the
 * shells, give them their thickness, and delete the bars — and doing exactly
 * that produced a model the application refused to solve, with a message
 * about members, on a structure that has none and needs none.
 *
 * The refusal was never the solver's. Shell stiffness is assembled from
 * `quads` and `plates`, and nothing in that path asks whether a frame element
 * exists; `inclined-shell.test.ts` even documents the limitation and works
 * around it by giving a ramp edge beams it does not structurally need.
 *
 * A structure is at least two nodes and at least one thing spanning between
 * them, whatever KIND of thing that is.
 */
export function hasLoadCarrying3D(model: ModelData): boolean {
  return model.elements.size > 0
    || (model.quads?.size ?? 0) > 0
    || (model.plates?.size ?? 0) > 0
    || (model.connectors?.size ?? 0) > 0;
}

/**
 * A section's torsional data for the engine: J, the shear-centre offset, and — for the buckling
 * analysis only — Cw (#439).
 *
 * `J` comes from `solverProperties`: a tabulated or declared value, the exact one of a circle or
 * tube, or Saint-Venant solved on the section's mesh. It used to fall back to `0.001·Iy` when
 * none existed. That number was invented, and once the geometric stiffness carried the Wagner
 * term (#434) it set a torsional buckling load GJ/r0² out of nothing — spurious low torsional
 * modes, P-Δ instabilities. Now a section with no J is sent with `j: 0`, which the engine refuses
 * on any member not released in torsion, and `torsionGap: 'j'` makes the web's own analyses say
 * so by section and member first (`torsionGapRefusal` in `wasm-solver.ts`, `jRefusal3D`).
 *
 * Releasing those members in torsion instead, so the static solve could run, was tried and is
 * wrong: a twist that only the unknown J resisted becomes a rotation nothing resists, the
 * vanishing spring of `orphan-rotations-3d.ts` holds it, and a real mechanism (a roof truss free
 * to roll about its chord) solved as a structure. Every 3D frame analysis depends on J.
 *
 * The shear centre (`shearCenterY/Z`, from the centroid, local y across the width and z up the
 * depth — the frame `iy`/`iz` are in, and the section's rotation is the member's roll as for
 * them) is read only by the geometric stiffness. A tee, channel or angle whose shear centre
 * nothing placed gets `torsionGap: 'shearCentre'`.
 *
 * `Cw` is NOT sent as `cw`: the engine would number a warping DOF at every node of the model and
 * tie the warping of every member meeting at a joint, in the static solve and modal analysis
 * too. It rides along as the web-only `bucklingCw`, which `buckling-warping.ts` turns into `cw`
 * for the buckling analysis alone.
 */
function torsionOf(props: ReturnType<typeof solverProperties>, planeModel = false): Pick<SolverSection3D, 'j' | 'shearCenterY' | 'shearCenterZ' | 'bucklingCw' | 'torsionGap'> {
  const sc = props.shearCentre;
  const known = props.j != null && Number.isFinite(props.j) && props.j > 0;
  /*
   * A plane model solved in 3D (project2DToXZ) has rx and rz restrained at every node (the
   * supports' embedded restraints, and the out-of-plane DOFs added at every other node). A
   * member's twist is its rotation along its own axis (c, 0, s) in the X–Z plane, c·rx + s·rz,
   * so it is zero everywhere and J never enters the result. Plane sections have no J (it is not
   * a 2D property): a nominal one stands in and nothing is flagged, so a plane model still
   * solves in 3D mode. A real 3D model keeps j = 0 and the refusal by name.
   */
  if (planeModel && !known) return { j: 1 };
  const out: Pick<SolverSection3D, 'j' | 'shearCenterY' | 'shearCenterZ' | 'bucklingCw' | 'torsionGap'> = {
    j: known ? props.j! : 0,
  };
  if (sc && sc[0] !== 0) out.shearCenterY = sc[0];
  if (sc && sc[1] !== 0) out.shearCenterZ = sc[1];
  if (props.cw != null && Number.isFinite(props.cw) && props.cw > 0) out.bucklingCw = props.cw;
  if (!(out.j > 0)) out.torsionGap = 'j';
  else if (!sc) out.torsionGap = 'shearCentre';
  return out;
}

/** A section's shear areas for the engine, when it has them. */
function shearOf(s: Section): { asY?: number; asZ?: number } {
  const sa = sectionShearAreas(s);
  return sa ? { asY: sa.asY, asZ: sa.asZ } : {};
}

/**
 * A 3D solver support without springs on the DOFs it restrains rigidly.
 *
 * The engine frees a DOF that has a positive spring even when its restraint
 * flag is set (`DofNumbering::build_3d`). A support switched from spring to
 * fixed kept its spring constants in the store, so the support drawn as fixed
 * was solved as elastic (#488: 14 mm at a "fixed" end). What is drawn and
 * checked as restrained is solved as restrained; this also repairs projects
 * saved with such leftovers. Inclined supports restrain along their normal
 * whatever the flags say, so they are left as they are.
 */
export function withoutSpringsOnRestrained<T extends Record<string, unknown>>(sup: T): T {
  if (sup.isInclined) return sup;
  const out: Record<string, unknown> = { ...sup };
  for (const [flag, key] of [['rx', 'kx'], ['ry', 'ky'], ['rz', 'kz'], ['rrx', 'krx'], ['rry', 'kry'], ['rrz', 'krz']] as const) {
    if (out[flag] === true) delete out[key];
  }
  return out as T;
}

function recordedSolverLoads3D(model: ModelData, loads: readonly Load[], weights: boolean | SelfWeightLoad[], leftHand: boolean, forcesOnly = false) {
  return accountAssembly<SolverLoad3D>((record, recordWeight) =>
    buildSolverLoads3D(model, loads, weights, leftHand, { record, recordWeight, forcesOnly }));
}

function verifySelfWeightLoads3D(
  model: ModelData, input: SolverInput3D,
  weights: ReturnType<typeof recordedSolverLoads3D>['selfWeights'],
  checkedSource?: (source: CheckedSource3D) => void,
) {
  const embedded = shouldEmbedFlat2DModelIn3D(model);
  for (const { source, rows } of weights) {
    const receipt = weightSource3D(model, embedded, source, rows);
    accountSource3D(model, input, source.caseId, receipt);
    checkedSource?.(receipt);
  }
}

function plateMeasures(model: ModelData, input: SolverInput3D) {
  return accountPlateGeometry(model[accountingSource] ?? model, input, accountingOffsetLayout(input));
}

export function notionalSourceLoads3D(
  model: ModelData, leftHand: boolean, caseId: number, expectedPressures: readonly ScenarioSurfaceIntent[], input: SolverInput3D,
): SolverLoad3D[] {
  const { loads, sources, selfWeights } = recordedSolverLoads3D(model, model.loads, model.analysis?.selfWeight ?? [], leftHand);
  verifySelfWeightLoads3D(model, input, selfWeights);
  const scenarioSurfaces = model.loads.filter(load => load.type === 'surface3d' && scenarioSurfaceIntentOf(load));
  verifyScenarioSurfaceLoads(model, caseId, scenarioSurfaces, sources, undefined, expectedPressures);
  const accounting = loadAccounting3D(model, input, shouldEmbedFlat2DModelIn3D(model), leftHand,
    plateMeasures(model, input), true);
  accounting.verifySlabs(caseId, model.loads, sources);
  accounting.verifyGenerated(caseId, model.loads, sources);
  return loads;
}

export function massSourceWireLoads3D(model: ModelData, input: SolverInput3D, loads: Load[], leftHand: boolean, caseId: number): SolverLoad3D[] {
  const { loads: rows, sources } = recordedSolverLoads3D(model, loads, [], leftHand, true);
  loadAccounting3D(model, input, shouldEmbedFlat2DModelIn3D(model), leftHand, new Map(), true)
    .verifyGenerated(caseId, loads, sources, undefined, load => load.type === 'distributed' || load.type === 'distributed3d');
  return rows;
}

function checkedSolverLoads3D(
  model: ModelData, input: SolverInput3D, loads: readonly Load[], weights: boolean | SelfWeightLoad[], leftHand: boolean,
  plateCases: boolean | readonly number[],
  accounting = loadAccounting3D(model, input, shouldEmbedFlat2DModelIn3D(model), leftHand,
    plateMeasures(model, input), plateCases !== false),
  checkedCase?: (caseId: number, loads: readonly SolverLoad3D[], totals: Wrench) => void,
  checkedSource?: (source: CheckedSource3D) => void,
): SolverLoad3D[] {
  const { loads: checked, cases: assembledByCase, sources, selfWeights } = recordedSolverLoads3D(model, loads, weights, leftHand);
  const selected = plateCases === true ? [...accounting.cases] : plateCases || [];
  for (const [caseId, entered] of loadCaseBatches(loads, selected)) {
    const assembled = assembledByCase.get(caseId) ?? [];
    const totals = accounting.verify(caseId, entered, assembled, sources, checkedSource);
    checkedCase?.(caseId, assembled, totals);
  }
  verifySelfWeightLoads3D(model, input, selfWeights, checkedSource);
  return checked;
}

function assertPlateAnalysisReady(model: ModelData): void {
  const error = plateAnalysisRefusal(model);
  if (error) throw new PlateAnalysisError(error);
}

export function buildSolverInput3D(...args: Parameters<typeof buildValidatedSolverInput3D>): SolverInput3D | null {
  assertPlateAnalysisReady(args[0]);
  return buildValidatedSolverInput3D(...args);
}

export function prepareSolverInput3D(model: ModelData, leftHand: boolean) {
  assertPlateAnalysisReady(model);
  requireModelInput(model);
  const solvable = solvableModel(model);
  return {
    model: solvable,
    build: (loads: readonly Load[]) => buildValidatedSolverInput3D({ ...solvable, loads }, [], leftHand, { plateCases: false }),
  };
}

function buildValidatedSolverInput3D(
  model: ModelData,
  /** A boolean for a solve of every load; a case's own self-weight loads for a case. */
  includeSelfWeight: boolean | SelfWeightLoad[] = false,
  userLeftHand = false,
  opts: { expandMemberOffsets?: boolean; plateCases?: boolean | readonly number[] } = {},
): SolverInput3D | null {
  return buildStructuralInput3D(model, opts.expandMemberOffsets, (active, input) =>
    checkedSolverLoads3D(active, input, active.loads, includeSelfWeight, userLeftHand, opts.plateCases ?? true));
}

export function reviewedStructure3D(model: ModelData, leftHand: boolean): Omit<SolverInput3D, 'loads'> | null {
  assertPlateAnalysisReady(model);
  return buildStructuralInput3D(model, true, (active, input) => {
    const accounting = loadAccounting3D(active, input, shouldEmbedFlat2DModelIn3D(active), leftHand,
      plateMeasures(active, input), true);
    for (const [id, loads] of loadCaseBatches(active.loads, [...accounting.cases])) {
      checkedSolverLoads3D(active, input, loads, [], leftHand, [id], accounting);
      accounting.releaseIndependentCase(id);
    }
    checkedSolverLoads3D(active, input, [], false, leftHand, [], accounting);
    return [];
  });
}

function buildStructuralInput3D(
  model: ModelData, expandOffsets: boolean | undefined,
  assemble: (model: ModelData, input: SolverInput3D) => SolverLoad3D[],
): SolverInput3D | null {
  requireModelInput(model);
  model = solvableModel(model);
  if (model.nodes.size < 2 || !hasLoadCarrying3D(model) || model.supports.size < 1) return null;

  // The displacements its loads impose, on the supports that restrain them (`case-displacements.ts`).
  if (hasCaseDisplacements(model.loads)) model = { ...model, supports: supportsWithImposed(model.supports, imposedOf(model.loads)) };
  const project2DToXZ = shouldEmbedFlat2DModelIn3D(model);

  const input: SolverInput3D = {
    nodes: new Map(Array.from(model.nodes.entries()).map(([id, n]) => [id, mapModelNodeToSolver3D(n, project2DToXZ)])),
    materials: new Map(Array.from(model.materials.entries()).map(([id, m]) => [id, { id: m.id, e: m.e, nu: m.nu }])),
    sections: new Map(Array.from(model.sections.entries()).map(([id, s]) => {
      const props = solverProperties(s);
      if (project2DToXZ) {
        const inPlaneIy = effectiveBendingInertia(s, props);
        // Out-of-plane bending happens about the section's WEAK axis, which is
        // `iz`. This read `s.iy ?? s.iz` — the strong axis — which overstated
        // out-of-plane stiffness and so understated lateral displacement and
        // the lateral buckling that follows from it. The `??` fallback belongs
        // on the in-plane term above, where a section with only one declared
        // inertia should reuse it; here it silently picked the wrong axis.
        //
        // It survived because it is invisible on any symmetric section: an
        // angle, a circular tube or a square tube has iy == iz. It only shows
        // on an asymmetric properties-only section, which is also the only
        // case that still reaches this line — a geometry-backed section takes
        // the canonical branch below, which was always correct.
        const outOfPlaneIz = s.iz;
        return [id, {
          id: s.id, name: s.name, a: props.a,
          iy: inPlaneIy,
          iz: props.source === 'canonical' ? props.iz : outOfPlaneIz,
          ...torsionOf(props, project2DToXZ),
          ...(model.analysis?.shearDeformation === 'none' ? {} : shearOf(s)),
        }];
      }
      const { iy: aboutY, iz: aboutZ } = spaceBendingInertias(s, props);
      return [id, {
        id: s.id, name: s.name, a: props.a,
        iy: aboutY,   // solver iy = Iy (about Y horizontal) → controls Z-displacement bending (w, θy)
        iz: aboutZ,   // solver iz = Iz (about Z vertical) → controls Y-displacement bending (v, θz)
        ...torsionOf(props, project2DToXZ),
        ...(model.analysis?.shearDeformation === 'none' ? {} : shearOf(s)),
      }];
    })),
    elements: new Map(Array.from(model.elements.entries()).map(([id, e]) => {
      // Embedded flat-2D model (project2DToXZ): the model's only release field is the
      // 2D in-plane bending release, stored as `mz` for historical reasons. In the
      // X-Z embed the in-plane bending is My (about local y; the load decomposition
      // and the θy/My display labels agree). So the 2D `mz` release maps to releaseMy,
      // NOT releaseMz. Genuine 3D models (project2DToXZ=false) keep my→My, mz→Mz.
      const elem: any = {
        id: e.id, type: e.behaviour === 'cable' ? 'cable' : e.type, nodeI: e.nodeI, nodeJ: e.nodeJ,
        materialId: e.materialId, sectionId: e.sectionId,
        releaseMyStart: project2DToXZ ? (e.releaseI?.mz === true) : (e.releaseI?.my === true),
        releaseMyEnd: project2DToXZ ? (e.releaseJ?.mz === true) : (e.releaseJ?.my === true),
        releaseMzStart: project2DToXZ ? false : (e.releaseI?.mz === true),
        releaseMzEnd: project2DToXZ ? false : (e.releaseJ?.mz === true),
        releaseTStart: e.releaseI?.t === true,
        releaseTEnd: e.releaseJ?.t === true,
      };
      if (e.localYx !== undefined) {
        elem.localYx = e.localYx; elem.localYy = e.localYy; elem.localYz = e.localYz;
      } else if (e.type === 'frame') {
        // Hard-fix (canonical Z-up): force the corrected local axes at the solver
        // boundary so the WASM solver uses local z = global up (gravity → My)
        // instead of its historical global-Y auto-orient. Pass the BASE ey only —
        // the solver applies rollAngle/leftHand itself (see below / leftHand flag).
        // Applied for the embedded (project2DToXZ) path too: the member loads are
        // already decomposed in this canonical frame (computeLocalAxes3D on the
        // projected coords), so the solver frame must match — otherwise qY/qZ and
        // the My release would bend about the wrong axis.
        const ni = model.nodes.get(e.nodeI), nj = model.nodes.get(e.nodeJ);
        if (ni && nj) {
          try {
            const axes = computeLocalAxes3D(
              mapModelNodeToSolver3D(ni, project2DToXZ),
              mapModelNodeToSolver3D(nj, project2DToXZ),
            );
            elem.localYx = axes.ey[0]; elem.localYy = axes.ey[1]; elem.localYz = axes.ey[2];
          } catch { /* zero-length / degenerate — let the solver validate */ }
        }
      }
      // Compose element rollAngle with section rotation — computeLocalAxes3D rotates local Y/Z
      const effectiveRoll = memberRoll(e, model.sections);
      if (effectiveRoll !== 0) { elem.rollAngle = effectiveRoll; }
      return [id, elem];
    })),
    supports: (() => {
      const supMap = new Map(Array.from(model.supports.entries()).map(([_id, s]) => {
        const dofs = supportDofs3D(s, project2DToXZ);
        const { dz: supportDz, dry: supportDry } = resolvePlaneSupportSettlement(s);
        const embedded2D = project2DToXZ && !s.dofRestraints && isPlaneSupportType(s.type);
        // A plane support's prescribed rotation is the plane's θ, counter-clockwise as drawn; standing
        // in X–Z that is a rotation about −Y (θy = −θ, docs/solver/assembly-constraints.md §2.3), as
        // for a nodal couple in `buildSolverLoads3D`. It went in unchanged: the support turned the
        // other way from the one the plane solve turns it.
        const embeddedDry = supportDry === undefined ? undefined : -supportDry;
        /*
         * A plane support's springs are kx, ky (vertical) and kz (rotation);
         * a space support's are kx, ky, kz (translations) and krx, kry, krz.
         * The space case sent no kz at all and read kz as the rotational
         * spring about z: every space support lost its vertical spring, and
         * a raft on soil springs floated (7·10¹⁰ m, mat-foundation).
         */
        const plane = !s.dofRestraints && isPlaneSupportType(s.type);
        return [s.nodeId, withoutSpringsOnRestrained({
          nodeId: s.nodeId,
          ...dofs,
          kx: s.kx,
          ky: embedded2D ? undefined : s.ky,
          kz: embedded2D ? s.ky : (plane ? undefined : s.kz),
          krx: embedded2D ? undefined : s.krx,
          kry: embedded2D ? (s.kry ?? s.kz) : s.kry,
          krz: embedded2D ? s.krz : (plane ? (s.krz ?? s.kz) : s.krz),
          dx: s.dx,
          dy: embedded2D ? undefined : s.dy,
          dz: embedded2D ? supportDz : s.dz,
          drx: embedded2D ? undefined : s.drx,
          dry: embedded2D ? embeddedDry : s.dry,
          drz: embedded2D ? undefined : s.drz,
          normalX: s.normalX, normalY: s.normalY, normalZ: s.normalZ,
          isInclined: s.isInclined,
        })] as [number, any];
      }));
      // For embedded 2D models, restrain out-of-plane DOFs (uy, rx, rz) at ALL nodes.
      // Without this, hinges and trusses create out-of-plane mechanisms because the
      // 3D solver has 6 DOF/node but the 2D model only provides in-plane stiffness.
      if (project2DToXZ) {
        for (const [nodeId] of model.nodes) {
          if (!supMap.has(nodeId)) {
            supMap.set(nodeId, {
              nodeId,
              rx: false, ry: true, rz: false,   // restrain only Y translation (out-of-plane)
              rrx: true, rry: false, rrz: true,  // restrain X and Z rotations (out-of-plane)
            });
          }
        }
      }
      return supMap;
    })(),
    loads: [],
    plates: model.plates ? new Map(Array.from(model.plates.entries()).map(([id, p]) => [id, { id: p.id, nodes: p.nodes, materialId: p.materialId, thickness: p.thickness }])) : new Map(),
    // Flat MITC4 quads vs. degenerated-continuum curved shells (split by the
    // `curved` flag; both keyed by their own id, stresses return in quadStresses).
    quads: model.quads ? new Map(Array.from(model.quads.entries()).filter(([, q]) => !q.curved).map(([id, q]) => [id, { id: q.id, nodes: q.nodes, materialId: q.materialId, thickness: q.thickness }])) : new Map(),
    curvedShells: model.quads ? new Map(Array.from(model.quads.entries()).filter(([, q]) => q.curved).map(([id, q]) => [id, { id: q.id, nodes: q.nodes, materialId: q.materialId, thickness: q.thickness }])) : new Map(),
    // The engine's diaphragm ties each slave's rotation about the normal too (#342); the
    // equalDOF this added for it would now tie the same DOF twice.
    constraints: [...(model.constraints ?? [])],
    connectors: model.connectors,
    leftHand: false, // see buildSolverLoads3D: the analysis is always right-handed
  };

  // Analytical member offsets (genuine 3D only): ephemerally expand offset
  // members into helper nodes + eccentric constraints. No-op (byte-identical
  // input) when no element carries an offset.
  // Offsets expand only where the downstream solver demonstrably supports the
  // generated eccentricConnection constraints (linear solve_3d + the combo
  // paths). Advanced analyses (modal/spectral wire payloads don't even carry
  // constraints; DSM viewer has no constraint handling) opt out and analyze
  // the centerline — broken-but-plausible results would be worse.
  // Stiffness modifiers, through solve-only sections, before offsets split any member.
  applyStiffnessModifiers(input, model);

  if (expandOffsets === false || project2DToXZ) useOriginalAccountingGeometry(input);
  if (expandOffsets !== false) {
    // Member/shell offsets are a genuine-3D concept (an offset of a flat-2D
    // embed is ill-defined), so they expand only on the non-embedded path.
    if (!project2DToXZ) {
      expandMemberOffsets(input, model.elements);
      // After member offsets so helper ids continue past any member helpers.
      expandShellOffsets(input, model.plates, model.quads);
    }
    // Basic 3D internal joints — coincident helper node + eccentricConnection
    // per released end. Releases are meaningful on BOTH paths; on the flat-2D
    // embed the joint mask is remapped into the embedded solver frame (model XY
    // → solver XZ permutes the global DOF axes), so the correct axis is released.
    // (advanced analyses opt out via expandMemberOffsets:false and are blocked in
    // the UI when joints are present, so they never silently ignore a release.)
    const jointHelpers = expandJoints3D(input, model.elements, project2DToXZ ? EMBED_XZ_DOF_PERMUTATION : undefined);
    for (const h of expandSemiRigid3D(input, model.elements).helpers) jointHelpers.add(h);
    // On the embed path the out-of-plane restraint pass that built `supports`
    // ran before expansion and only covered the original model nodes; the new
    // coincident helper nodes need the same out-of-plane lock (uy, rx, rz) or
    // they form a spurious out-of-plane mechanism → singular system.
    if (project2DToXZ && jointHelpers.size > 0) {
      for (const hid of jointHelpers) {
        if (!input.supports.has(hid)) {
          input.supports.set(hid, {
            nodeId: hid,
            rx: false, ry: true, rz: false,   // restrain only Y translation (out-of-plane)
            rrx: true, rry: false, rrz: true,  // restrain X and Z rotations (out-of-plane)
          });
        }
      }
    }
  }

  /*
   * Rotations nothing resists — a node met only by truss bars, or where every
   * member end releases its moments — get the vanishing spring the plane
   * solver already gives them. See `orphan-rotations-3d.ts`.
   */
  input.loads = assemble(model, input);
  stabiliseOrphanRotations3D(input);

  return input;
}

/**
 * `buildSolverInput3D` for the solves: what it refuses — a semi-rigid end it cannot model — comes
 * back as the solve's error message, as every other refusal does, rather than as an exception
 * thrown past the solve's own error handling.
 */
function buildSolveInput3D(...args: Parameters<typeof buildValidatedSolverInput3D>): SolverInput3D | string | null {
  try {
    return buildValidatedSolverInput3D(...args);
  } catch (err) {
    if (err instanceof SupportMappingError) return localizeEngineText(err.message);
    const said = loadRefusal(err);
    if (said) return said;
    if (!(err instanceof SemiRigidError)) throw err;
    return t(err.code === 'invalid' ? 'svc.semiRigidInvalid' : 'svc.semiRigidNotAligned').replace('{n}', String(err.elementId));
  }
}

/** A load the solve cannot place, said by name: a moment on a member that takes no bending. */
export function loadRefusal(err: unknown): string | null {
  if (err instanceof EngineCheckError) return localizeEngineText(err.engineMessage);
  if (err instanceof EngineUnavailableError) return t('engine.unavailable');
  if (err instanceof MemberLoadIntervalError || err instanceof SolveAccountingError || err instanceof ModelInputError || err instanceof InvalidMaterialDensity) return err.message;
  if (err instanceof PlaneSelfWeightError || err instanceof PlanarPointLoadProjectionError || err instanceof PlanarLoadMomentError || err instanceof InvalidSelfWeightScope) return err.message;
  return err instanceof PointLoadNeedsCut ? tp('svc.pointMomentOnTruss', { n: err.elementId }) : null;
}

/**
 * A load on a member or a node the model does not have (an older file, a paste), said by number.
 * The solve skipped it, and solved without it as if it had never been there.
 */
export function orphanLoadRefusal(model: Pick<ModelData, 'nodes' | 'elements' | 'loads'>): string | null {
  for (const l of model.loads) {
    const member = loadMemberId(l), node = loadNodeId(l);
    if (member !== undefined && !model.elements.has(member)) return tp('svc.loadOnMissingMember', { load: l.data.id, n: member });
    if (node !== undefined && !model.nodes.has(node)) return tp('svc.loadOnMissingNode', { load: l.data.id, n: node });
  }
  return null;
}

/** Displacements imposed where nothing restrains them, said by node and direction. */
export function imposedRefusal(model: ModelData): string | null {
  try {
    const bad = imposedUnsupported(model.supports, model.loads, shouldEmbedFlat2DModelIn3D(model));
    if (bad.length === 0) return null;
    return tp('svc.imposedUnsupported', { list: bad.slice(0, 6).map((b) => `${b.nodeId} (${b.field})`).join(', ') });
  } catch (err) {
    if (err instanceof SupportMappingError) return localizeEngineText(err.message);
    throw err;
  }
}

// ─── 3D: validateAndSolve3D ──────────────────────────────────────

/** The space model's structure, checked as the engine will see it; the combination path asks it too, or a floating part reached the engine there. */
function structureRefusal3D(model: ModelData, apartOnSupports = false): string | null {
  // Checked on what the engine will see: inactive members and the nodes nothing holds are out.
  // A variable member is its pieces there; a refusal names the member and the model's nodes.
  const pieces = variableExpansionFor(model);
  const parentOf = new Map<number, { id: number; nodeI: number; nodeJ: number }>();
  for (const m of pieces?.members.values() ?? []) {
    const e = model.elements.get(m.parentId);
    if (e) for (const p of m.pieces) parentOf.set(p.id, e);
  }
  const named = <E extends { id: number; nodeI: number; nodeJ: number }>(e: E) => parentOf.get(e.id) ?? e;
  model = solvableModel(model);
  if (model.nodes.size < 2 || !hasLoadCarrying3D(model)) {
    return t('svc.needNodesAndElements');
  }
  const imposed = imposedRefusal(model);
  if (imposed) return imposed;
  if (model.supports.size < 1) {
    return t('svc.needSupport');
  }

  // Check for disconnected nodes (elements + PRO shell elements + connectors
  // + constraints). A node coupled by any of these is NOT orphaned. See
  // constraint-connectivity.ts for the constraint-edge rule.
  const connectedNodes = new Set<number>();
  for (const elem of model.elements.values()) {
    connectedNodes.add(elem.nodeI);
    connectedNodes.add(elem.nodeJ);
  }
  addShellConnectivity(connectedNodes, model.plates, model.quads);
  if (model.connectors) {
    for (const conn of model.connectors.values()) {
      connectedNodes.add(conn.nodeI);
      connectedNodes.add(conn.nodeJ);
    }
  }
  addConstraintConnectivity(connectedNodes, model.constraints);
  for (const nodeId of model.nodes.keys()) {
    if (!connectedNodes.has(nodeId)) {
      return t('svc.disconnectedNode').replace('{n}', String(nodeId));
    }
  }

  // Check for zero-length elements and missing references
  for (const elem of model.elements.values()) {
    const ni = model.nodes.get(elem.nodeI);
    const nj = model.nodes.get(elem.nodeJ);
    if (!ni) return tp('svc.elemNodeMissing', { id: elem.id, node: elem.nodeI });
    if (!nj) return tp('svc.elemNodeMissing', { id: elem.id, node: elem.nodeJ });
    if (!model.materials.has(elem.materialId)) return tp('svc.elemMaterialMissing', { id: named(elem).id, mat: elem.materialId });
    if (!model.sections.has(elem.sectionId)) return tp('svc.elemSectionMissing', { id: elem.id, sec: elem.sectionId });
    const dx = nj.x - ni.x, dy = nj.y - ni.y, dz = (nj.z ?? 0) - (ni.z ?? 0);
    const L = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (L < 1e-6) {
      const own = named(elem);
      return t('svc.zeroLengthElement').replace('{n}', String(own.id)).replace('{ni}', String(own.nodeI)).replace('{nj}', String(own.nodeJ));
    }
  }

  // Shells must reference existing nodes/materials too. Node deletion is
  // selection-driven and intentionally does NOT cascade to shells (see
  // deleteEntities), so deleting a corner node can leave a dangling shell whose
  // phantom node id would otherwise be fed straight into the WASM shell
  // assembly (no DOF mapping) — and pollute the connectivity graph below. Catch
  // it here, mirroring the element check above.
  for (const plate of (model.plates?.values() ?? [])) {
    for (const nid of plate.nodes) {
      if (!model.nodes.has(nid)) return tp('svc.plateNodeMissing', { id: plate.id, node: nid });
    }
    if (!model.materials.has(plate.materialId)) return tp('svc.plateMaterialMissing', { id: plate.id, mat: plate.materialId });
  }
  for (const quad of (model.quads?.values() ?? [])) {
    for (const nid of quad.nodes) {
      if (!model.nodes.has(nid)) return tp('svc.quadNodeMissing', { id: quad.id, node: nid });
    }
    if (!model.materials.has(quad.materialId)) return tp('svc.quadMaterialMissing', { id: quad.id, mat: quad.materialId });
  }

  // Check graph connectivity (plate/quad adjacency + connector edges +
  // constraint edges)
  const adj = new Map<number, Set<number>>();
  for (const nid of connectedNodes) adj.set(nid, new Set());
  for (const elem of model.elements.values()) {
    adj.get(elem.nodeI)!.add(elem.nodeJ);
    adj.get(elem.nodeJ)!.add(elem.nodeI);
  }
  addShellAdjacency(adj, model.plates, model.quads);
  if (model.connectors) {
    for (const conn of model.connectors.values()) {
      adj.get(conn.nodeI)?.add(conn.nodeJ);
      adj.get(conn.nodeJ)?.add(conn.nodeI);
    }
  }
  addConstraintAdjacency(adj, model.constraints);
  // The combination path takes parts apart on their own supports, as it always has: its walk starts at the ground every support joins.
  const GROUND = -1;
  if (apartOnSupports) {
    const ground = new Set<number>();
    for (const sup of model.supports.values()) if (adj.has(sup.nodeId)) { ground.add(sup.nodeId); adj.get(sup.nodeId)!.add(GROUND); }
    adj.set(GROUND, ground);
  }
  const disconnected = connectivityRefusal([], apartOnSupports ? new Set([GROUND, ...connectedNodes]) : connectedNodes, adj, () => nodesOnMembersHint(model), pieces?.innerNodes);
  if (disconnected) return disconnected;
  return null;
}

/**
 * Validation + wire-input construction for a 3D solve (shared by the sync and
 * async solve paths). Returns the solver input, or an error string, or null.
 */
function prepareSolve3D(model: ModelData, includeSelfWeight: boolean | SelfWeightLoad[] = false, leftHand = false, countSolve = true, plateCases?: readonly number[]): SolverInput3D | string | null {
  // Counts app-side structural-solve dispatches (the sync and worker paths both
  // route through here exactly once) so browser tests can assert that a
  // reinforcement-only edit triggers none. Not part of the solver.
  if (countSolve) noteStructuralSolve();
  const refusal = plateAnalysisRefusal(model) ?? modelInputRefusal(model) ?? orphanLoadRefusal(model) ?? structureRefusal3D(model);
  if (refusal) return refusal;
  model = solvableModel(model);

  const input = buildSolveInput3D(model, includeSelfWeight, leftHand, { plateCases });
  if (!input) return t('svc.emptyModel');
  if (typeof input === 'string') return input;
  return unheldMomentRefusal3D(input) ?? jRefusal3D(input) ?? input;
}

/**
 * A frame member carrying torsion whose section has no torsion constant (`torsionOf`), refused
 * with the section and members named. The engine refuses `j: 0` too, in its own words; this says
 * what to do about it. A member released in torsion at an end needs no J and is not counted.
 */
export function jRefusal3D(input: SolverInput3D): string | null {
  const bySection = new Map<number, number[]>();
  for (const e of input.elements.values()) {
    if (e.type !== 'frame' || e.releaseTStart || e.releaseTEnd) continue;
    const s = input.sections.get(e.sectionId);
    if (s?.torsionGap !== 'j') continue;
    bySection.set(s.id, [...(bySection.get(s.id) ?? []), e.id]);
  }
  const first = bySection.entries().next();
  if (first.done) return null;
  const [sid, members] = first.value;
  const name = input.sections.get(sid)?.name;
  members.sort((a, b) => a - b);
  return tp('svc.noTorsionConstant', {
    section: name ? `${sid} (${name})` : String(sid),
    members: members.slice(0, 8).join(', ') + (members.length > 8 ? ', …' : ''),
  });
}

/**
 * A nodal moment on a node nothing there can turn against — one only truss bars
 * meet, or any node of a pure truss model — refused with the node named. The solve
 * used to put it into a vanishing spring (rotations of 1e5 rad) or drop it, and show
 * reactions that did not balance the loads. See `unheldNodalMoment3D`.
 */
function unheldMomentRefusal3D(input: SolverInput3D): string | null {
  const node = unheldNodalMoment3D(input);
  return node === null ? null : tp('svc.momentOnTrussNode', { n: node });
}

/**
 * The static solve's refusal of a space model, for an analysis that has only the
 * solver input (see `advancedRefusal2D`). The model checks of `prepareSolve3D`,
 * repeated on the input — a stray node was "Singular stiffness matrix" to P-Δ and
 * buckling and "Eigenvalue decomposition failed" to modal — then the linear solve
 * and its mechanism gate (`excitedMechanism3D`): a sway mechanism the loads excite
 * was a converged P-Δ with B₂ ≈ 0, or a buckling factor of 1e-12.
 */
export function advancedRefusal3D(input: SolverInput3D): string | null {
  const shells = [input.plates, input.quads, input.curvedShells];
  const hasShells = shells.some((m) => (m?.size ?? 0) > 0);
  if (input.nodes.size < 2 || (input.elements.size === 0 && !hasShells && !(input.connectors?.size))) return t('svc.needNodesAndElements');
  if (input.supports.size < 1) return t('svc.needSupport');
  for (const e of input.elements.values()) {
    const ni = input.nodes.get(e.nodeI), nj = input.nodes.get(e.nodeJ);
    if (!ni) return tp('svc.elemNodeMissing', { id: e.id, node: e.nodeI });
    if (!nj) return tp('svc.elemNodeMissing', { id: e.id, node: e.nodeJ });
    if (!input.materials.has(e.materialId)) return tp('svc.elemMaterialMissing', { id: e.id, mat: e.materialId });
    if (!input.sections.has(e.sectionId)) return tp('svc.elemSectionMissing', { id: e.id, sec: e.sectionId });
    if (Math.hypot(nj.x - ni.x, nj.y - ni.y, nj.z - ni.z) < 1e-6) {
      return t('svc.zeroLengthElement').replace('{n}', String(e.id)).replace('{ni}', String(e.nodeI)).replace('{nj}', String(e.nodeJ));
    }
  }
  const connected = new Set<number>();
  const adj = new Map<number, Set<number>>();
  const link = (a: number, b: number) => {
    connected.add(a); connected.add(b);
    if (!adj.has(a)) adj.set(a, new Set());
    if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a)!.add(b); adj.get(b)!.add(a);
  };
  for (const e of input.elements.values()) link(e.nodeI, e.nodeJ);
  for (const m of shells) for (const sh of m?.values() ?? []) {
    for (let k = 0; k < sh.nodes.length; k++) link(sh.nodes[k], sh.nodes[(k + 1) % sh.nodes.length]);
  }
  for (const c of input.connectors?.values() ?? []) link(c.nodeI, c.nodeJ);
  addConstraintConnectivity(connected, input.constraints);
  for (const n of connected) if (!adj.has(n)) adj.set(n, new Set());
  addConstraintAdjacency(adj, input.constraints);
  const disconnected = connectivityRefusal(input.nodes.keys(), connected, adj, () => nodesOnMembersHint(input));
  if (disconnected) return disconnected;
  const moment = unheldMomentRefusal3D(input) ?? jRefusal3D(input);
  if (moment) return moment;
  const solved = guardSolve3D(input);
  return 'error' in solved
    ? t('svc.solver3dError').replace('{n}', solved.error)
    : excitedMechanism3D(solved.results);
}

/**
 * The sentence that follows a disconnected-structure message when members pass nodes they are
 * not cut at: the usual reason a first model falls apart, and the command that connects them.
 * Empty when there are none.
 */
export function nodesOnMembersHint(model: { nodes: ReadonlyMap<number, { x: number; y: number; z?: number }>; elements: ReadonlyMap<number, { id: number; nodeI: number; nodeJ: number }> }): string {
  const hits = nodesOnMembers(model.nodes, model.elements.values());
  if (hits.length === 0) return '';
  return ' ' + t('svc.nodesOnMembers').replace('{n}', String(new Set(hits.map((h) => h.nodeId)).size));
}

/**
 * The static solve the space gate reads, kept for the input it was made for. A caller asks the
 * gate again with the same input — PRO's modes-until-90 % runs a modal step after step, and a
 * P-Δ asks before its own solve — and each time the whole static system was solved again to
 * answer a question whose inputs had not changed.
 */
let lastGateSolve: { key: string; outcome: { results: AnalysisResults3D } | { error: string } } | null = null;
function guardSolve3D(input: SolverInput3D): { results: AnalysisResults3D } | { error: string } {
  const key = finiteWireJson(input3DToWireObject(input));
  if (lastGateSolve?.key === key) return lastGateSolve.outcome;
  let outcome: { results: AnalysisResults3D } | { error: string };
  try { outcome = { results: solve3DEngine(input) }; } catch (err: any) { outcome = { error: err?.message ?? String(err) }; }
  lastGateSolve = { key, outcome };
  return outcome;
}

/*
 * P-Δ, buckling, modal and plastic collapse are called with a solver input, at
 * `wasm-solver.ts`, which cannot import this module (it is what this module is
 * built on, and the solver worker loads it). The checks and the words are lent
 * to it here, once, when the app — or any test that uses the model store —
 * loads the solve.
 */
setAdvancedGuards({
  refuse2D: advancedRefusal2D,
  refuse3D: advancedRefusal3D,
  eigenInput3D: exactOrphanRotations3D,
  text: (key, params) => tp(key, params),
});

/**
 * Post-solve 3D result enrichment: shell stresses + helper-node pruning. Also the spectral
 * cases' imposed mode shapes (`store/spectral-cases.ts`), solved on the dynamic input.
 */
export function finalizeSolve3DResults(results: AnalysisResults3D, model: ModelData): AnalysisResults3D {
  // Variable members first, while their interior nodes are still in the result.
  results = collapseVariableResults(results, variableExpansionFor(model));
  results = withDeclaredInactive(results, model);
  // PRO-only: post-process shell stresses
  if (model.quads?.size || model.plates?.size) {
    postProcessShellStresses(results, model.nodes, model.quads ?? new Map(), model.plates ?? new Map(), model.materials);
  }
  // Strip ephemeral helper-node results (member/shell offsets or 3D joints).
  if (modelHasMemberOffsets(model.elements.values()) || modelHasShellOffsets(model.plates, model.quads) || modelHasJoints3D(model.elements.values())) {
    return pruneHelperNodeResults(results, new Set(model.nodes.keys()));
  }
  return results;
}

/**
 * A space model that is a mechanism the loads excite.
 *
 * The plane path refuses these before solving (kinematic preflight); the
 * space path has no such gate — a planar frame embedded in space carries an
 * out-of-plane sway nothing excites, and a kinematic test would reject it —
 * so the engine solves the singular system and returns displacements of
 * 1e11 m, flagged only as warnings. The results were shown as if valid: with
 * every support of a portal turned into a roller, the diagrams stayed on
 * screen and live calc reported nothing. When the engine says both that the
 * displacements are excessive and that the equilibrium residual is high, the
 * solution is not one, and this says so instead.
 */
function excitedMechanism3D(results: AnalysisResults3D): string | null {
  const codes = new Set(((results as { structuredDiagnostics?: Array<{ code?: string }> }).structuredDiagnostics ?? []).map((d) => d.code));
  return codes.has('excessive_displacement') && codes.has('residual_high') ? t('svc.mechanism3d') : null;
}

/**
 * The engine input a direct linear solve of `model` would take, without solving (and without
 * counting a solve): what the provenance's engine hashes and the CLI reproduce are of when the
 * base result on screen was put together from the case solves (live-calc's combination path).
 * Null when the model is refused or solves nonlinearly.
 */
export function linearSolveInput3D(model: ModelData, includeSelfWeight = false, leftHand = false): CertifiableInput | null {
  if (hasNonlinearBehaviour(model)) return null;
  const input = prepareSolve3D(model, includeSelfWeight, leftHand, false);
  if (input === null || typeof input === 'string') return null;
  return { dim: '3d', wire: () => input3DToWireObject(input) };
}

export function validateAndSolve3D(model: ModelData, includeSelfWeight = false, leftHand = false): AnalysisResults3D | string | null {
  const input = prepareSolve3D(model, includeSelfWeight, leftHand);
  if (input === null || typeof input === 'string') return input;

  try {
    const t0 = performance.now();
    let results: AnalysisResults3D;
    const nonlinear = hasNonlinearBehaviour(model);
    if (nonlinear) {
      const r = solveNonlinear3D(solvableModel(model), input);
      results = { ...r.results, nonlinear: r.report };
    } else {
      results = solve3DEngine(input);
    }
    const dt = performance.now() - t0;
    console.log(`Estructura 3D resuelta en ${dt.toFixed(1)} ms — ${model.nodes.size} nodos, ${model.elements.size} elementos`);
    const mechanism = excitedMechanism3D(results);
    if (mechanism) return mechanism;
    const finalResults = finalizeSolve3DResults(results, model);
    return nonlinear ? finalResults : certifiable(finalResults, '3d', () => input3DToWireObject(input));
  } catch (err: any) {
    console.error('Solver 3D error:', err);
    return knownIssueRefusal(err) ?? t('svc.solver3dError').replace('{n}', localizeEngineText(errorText(err, String(err))));
  }
}

/**
 * Async 3D solve: runs the engine in a worker from the pool (UI stays
 * responsive), with a small LRU memo. Falls back to the synchronous
 * main-thread solver when Workers are unavailable. Same result shape and
 * string-error semantics as validateAndSolve3D.
 */
export async function validateAndSolve3DAsync(model: ModelData, includeSelfWeight: boolean | SelfWeightLoad[] = false, leftHand = false, options: NonlinearSolveOptions = {}, plateCases?: readonly number[]): Promise<AnalysisResults3D | string | null> {
  checkSolveCancelled(options);
  if (hasNonlinearBehaviour(model)) model = snapshotNonlinearModel(model);
  const input = prepareSolve3D(model, includeSelfWeight, leftHand, true, plateCases);
  if (input === null || typeof input === 'string') return input;

  if (hasNonlinearBehaviour(model)) {
    let session;
    try { session = await nonlinearSessionInWorker(options); }
    catch (err) {
      if (!(err instanceof PoolUnavailableError)) throw err;
    }
    try {
      const active = solvableModel(model);
      const r = session ? await solveNonlinear3DAsync(active, input, session.solve) : solveNonlinear3D(active, input);
      const results = { ...r.results, nonlinear: r.report };
      return excitedMechanism3D(results) ?? finalizeSolve3DResults(results, model);
    } catch (err: any) {
      if (err?.name === 'AbortError') throw err;
      return knownIssueRefusal(err) ?? t('svc.solver3dError').replace('{n}', localizeEngineText(errorText(err, String(err))));
    } finally {
      await session?.free();
      checkSolveCancelled(options);
    }
  }

  try {
    const wire = input3DToWireObject(input);
    const cacheKey = `3d:${finiteWireJson(wire)}`;
    const cached = solveCacheGet(cacheKey);
    if (cached) {
      console.log(`Estructura 3D resuelta (caché) — ${model.nodes.size} nodos, ${model.elements.size} elementos`);
      return cached as AnalysisResults3D;
    }

    const t0 = performance.now();
    let results: AnalysisResults3D;
    try {
      // The worker finishes the result as the main thread does (`solve-finish.ts`).
      results = await solve3DInWorker(finiteObjectWire(wire));
    } catch (e) {
      if (!(e instanceof PoolUnavailableError)) throw e;
      results = solve3DEngine(input);
    }
    const dt = performance.now() - t0;
    console.log(`Estructura 3D resuelta en ${dt.toFixed(1)} ms — ${model.nodes.size} nodos, ${model.elements.size} elementos`);
    const mechanism = excitedMechanism3D(results);
    if (mechanism) return mechanism;
    const finalResults = certifiable(finalizeSolve3DResults(results, model), '3d', () => wire);
    solveCacheSet(cacheKey, finalResults);
    return finalResults;
  } catch (err: any) {
    console.error('Solver 3D error:', err);
    return knownIssueRefusal(err) ?? t('svc.solver3dError').replace('{n}', localizeEngineText(errorText(err, String(err))));
  }
}

/** Prune offset-helper node results from a combination bundle (no-op without offsets). */
function pruneComboBundle3D(
  bundle: { perCase: Map<number, AnalysisResults3D>; perCombo: Map<number, AnalysisResults3D>; envelope: FullEnvelope3D },
  model: ModelData,
): typeof bundle {
  if (!modelHasMemberOffsets(model.elements.values()) && !modelHasShellOffsets(model.plates, model.quads) && !modelHasJoints3D(model.elements.values())) return bundle;
  const ids = new Set(model.nodes.keys());
  const published = new Map<object, object>();
  for (const results of [bundle.perCase, bundle.perCombo]) {
    for (const [key, raw] of results) {
      const result = preserveSettlementDependency(raw, pruneHelperNodeResults(raw, ids));
      published.set(raw, result);
      results.set(key, result);
    }
  }
  if (bundle.envelope?.maxAbsResults3D) {
    bundle.envelope.maxAbsResults3D = pruneHelperNodeResults(bundle.envelope.maxAbsResults3D, ids);
    transferEnvelopeSources(bundle.envelope, bundle.envelope, published);
  }
  return bundle;
}

// ─── 3D: solveCombinations3D ─────────────────────────────────────

/** `unstable`: with P-Delta per combination, the ones with no second-order equilibrium, left out. */
type Bundle3D = { perCase: Map<number, AnalysisResults3D>; perCombo: Map<number, AnalysisResults3D>; envelope: FullEnvelope3D; unstable?: number[] };

/**
 * The settlement, solved once and added once (`settlement-case.ts`). `solved` is the bundle for
 * the structure without prescribed displacements.
 */
function withSettlementCase(solved: Bundle3D, model: ModelData, combinations: LoadCombination[], leftHand: boolean): Bundle3D | string {
  const input = buildSolveInput3D({ ...model, loads: [] }, [], leftHand, { plateCases: false });
  if (!input) return t('svc.emptyModel');
  if (typeof input === 'string') return input;
  let settlement: AnalysisResults3D | string;
  try {
    settlement = solve3DEngine(input);
  } catch (err: any) {
    return t('svc.errorInCase3d').replace('{n}', t('svc.settlementCase')).replace('{err}', localizeEngineText(err.message));
  }
  if (typeof settlement === 'string') return t('svc.errorInCase3d').replace('{n}', t('svc.settlementCase')).replace('{err}', localizeEngineText(settlement));
  // The same helper-node pruning the cases went through, so the ids line up when combined.
  const pruned = pruneComboBundle3D({ perCase: new Map([[0, settlement]]), perCombo: new Map(), envelope: undefined as never }, model).perCase.get(0)!;
  const hasShells = (model.quads?.size ?? 0) > 0 || (model.plates?.size ?? 0) > 0;
  const out = addSettlementCase(solved, pruned, combinations, hasShells
    ? { nodes: model.nodes, quads: model.quads ?? new Map(), plates: model.plates ?? new Map(), materials: model.materials }
    : undefined);
  return out ?? t('svc.envelopeError3d');
}

/** Members declared inactive are out of every solve; they are reported with exact zeros. */
function withDeclaredInactive(results: AnalysisResults3D, model: ModelData): AnalysisResults3D {
  const off: Array<{ id: number; length: number }> = [];
  for (const e of model.elements.values()) {
    if ((e as { behaviour?: string }).behaviour !== 'inactive') continue;
    const a = model.nodes.get(e.nodeI), b = model.nodes.get(e.nodeJ);
    off.push({ id: e.id, length: a && b ? Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)) : 0 });
  }
  return off.length ? withZeroRows(results, off) : results;
}

function withDeclaredInactiveBundle<B extends { perCase: Map<number, AnalysisResults3D>; perCombo: Map<number, AnalysisResults3D>; envelope?: FullEnvelope3D }>(b: B | string | null, model: ModelData): B | string | null {
  if (!b || typeof b === 'string') return b;
  // Variable members back to one member each, the envelope with them (`variable-members.ts`).
  const exp = variableExpansionFor(model);
  const published = new Map<object, object>();
  const map = (results: Map<number, AnalysisResults3D>) => new Map([...results].map(([id, raw]) => {
    const result = preserveSettlementDependency(raw, withDeclaredInactive(collapseVariableResults(raw, exp), model));
    published.set(raw, result);
    return [id, result] as const;
  }));
  const perCase = map(b.perCase), perCombo = map(b.perCombo);
  const envelope = b.envelope && transferEnvelopeSources(b.envelope, collapseVariableEnvelope(b.envelope, exp), published);
  return { ...b, perCase, perCombo, ...(envelope ? { envelope } : {}) };
}

/**
 * SRSS and ABS combinations on a nonlinear model, refused by name: its cases do not superpose
 * (`combination-methods.ts` `magnitudeRefusal`). They were the magnitude of the nonlinear cases.
 */
function magnitudeRefusal3D(model: ModelData, combinations: LoadCombination[], loadCases: LoadCase[]): string | null {
  // Without an SRSS or ABS combination, or one taking a spectral case, there is nothing to
  // refuse, and no model to look through.
  const spectral = loadCases.some((c) => c.spectral);
  if (!combinations.some(isMagnitudeCombination) && !spectral) return null;
  const nonlinear = hasNonlinearBehaviour(solvableModel(model));
  const named = magnitudeRefusal(nonlinear, namedCombinations(combinations));
  if (named) return t('svc.magnitudeNonlinear').replace('{names}', named.join(', '));
  // A linear spectral part added to a nonlinear state (`combination-methods.ts` `spectralRefusal`).
  const withSpectral = spectral ? spectralRefusal(nonlinear, loadCases, namedCombinations(combinations)) : null;
  return withSpectral ? t('svc.spectralNonlinear').replace('{names}', withSpectral.join(', ')) : null;
}

/**
 * What `finishBundle` needs of the model: whether P-Delta solved the combinations, and the plates'
 * thicknesses for the stresses of a combination taking a spectral case.
 */
const magnitudeOptions = (model: ModelData) => ({ firstOrder: model.analysis?.perCombination === 'pdelta', plates: model.plates });

function combinationPreflight3D(model: ModelData, loadCases: readonly LoadCase[], combinations: LoadCombination[]) {
  return plateAnalysisRefusal(model) ?? modelInputRefusal(model) ?? missingCombinationCaseRefusal(loadCases.map(({ id }) => id), combinations)
    ?? orphanLoadRefusal(model) ?? imposedRefusal(model) ?? structureRefusal3D(model, true);
}

function resolveCombinationModel3D(
  model: ModelData, loadCases: LoadCase[], combinations: LoadCombination[],
  includeSelfWeight: boolean, leftHand: boolean,
) {
  const resolved = resolveCombinationFactors(combinations);
  if (typeof resolved === 'string') return resolved;
  const solving = casesToSolve(loadCases, resolved);
  const caseIds = new Set(solving.map(c => c.id));
  model = withCaseEffects(model, loadCases, { includeSelfWeight, leftHand }, caseIds);
  return magnitudeRefusal3D(model, resolved, loadCases) ?? { model, solving, resolved };
}

export async function solveCasesOnly3D(model: ModelData, loadCases: LoadCase[], includeSelfWeight: boolean, leftHand: boolean,
  spectral: ReadonlyMap<number, AnalysisResults3D> | undefined, options: NonlinearSolveOptions) {
  const refusal = combinationPreflight3D({ ...model, loads: [] }, loadCases, []);
  if (refusal) return refusal;
  const prepared = resolveCombinationModel3D(model, loadCases, [], includeSelfWeight, leftHand);
  if (typeof prepared === 'string') return prepared;
  const settled = hasSettlement(prepared.model.supports.values());
  const supports = settled ? withoutSettlement(prepared.model.supports) : prepared.model.supports;
  const perCase = new Map<number, AnalysisResults3D>();
  const refusals = new Map<number, string>();
  function collect(id: number, name: string, result: AnalysisResults3D | string | null | undefined, missing: string) {
    if (result && typeof result !== 'string' && !hasInvalid3DDisplacements(result.displacements)) {
      perCase.set(id, result);
      return;
    }
    const err = typeof result === 'string' ? result : result ? t('results.numericError3d') : missing;
    refusals.set(id, tp('svc.errorInCase3d', { n: name, err }));
  }
  const loads = loadCaseBatches(prepared.model.loads);
  for (const lc of prepared.solving) {
    checkSolveCancelled(options);
    const result = lc.spectral ? spectral?.get(lc.id) : await validateAndSolve3DAsync(
      { ...prepared.model, supports, loads: loads.get(lc.id) ?? [] }, selfWeightFor(prepared.model, lc, includeSelfWeight), leftHand, options, [lc.id],
    );
    collect(lc.id, caseNameShown(lc), result, t(lc.spectral ? 'pro.noResults' : 'svc.emptyModel'));
  }
  if (settled) {
    const settlement = await validateAndSolve3DAsync({ ...prepared.model, loads: [] }, [], leftHand, options, []);
    collect(SETTLEMENT_CASE_ID, t('svc.settlementCase'), settlement, t('svc.emptyModel'));
  }
  return { perCase, refusals };
}

export function solveCombinations3D(
  model: ModelData,
  loadCases: LoadCase[],
  combinations: LoadCombination[],
  includeSelfWeight = false,
  leftHand = false,
  /** The spectral cases' results (`store/spectral-cases.ts`), by case id. */
  spectral?: Map<number, AnalysisResults3D>,
): Bundle3D | string | null {
  const refused = combinationPreflight3D(model, loadCases, combinations);
  if (refused) return refused;
  try {
    const prepared = resolveCombinationModel3D(model, loadCases, combinations, includeSelfWeight, leftHand);
    if (typeof prepared === 'string') return prepared;
    const { solving, resolved } = prepared;
    model = prepared.model;
    const plan = combinationsPlan3D(solvableModel(model), solving, resolved, includeSelfWeight, leftHand);
    const solved = 'done' in plan ? plan.done
      : 'pdelta' in plan ? runPDeltaCombinationSteps(plan.pdelta)
      : plan.finish(solveCombinations3DCore(plan.forces, solving, resolved, includeSelfWeight, leftHand));
    return finishBundle(withDeclaredInactiveBundle(solved, model), loadCases, resolved, magnitudeOptions(model), spectral);
  } catch (err) {
    if (err instanceof SupportMappingError) return localizeEngineText(err.message);
    const said = loadRefusal(err);
    if (said) return said;
    if (isContainmentRefusal(err)) return err instanceof Error ? err.message : String(err);
    throw err;
  }
}

/**
 * Everything a combination solve does around its linear core, for both entries: this one and the
 * workers' (`solveCombinations3DParallel`), which PRO's Solve takes. They differ in the core only,
 * so a rule one honours the other cannot skip; the workers' entry once skipped P-Delta per
 * combination, and then the cases' imposed displacements.
 */
function combinationsPlan3D(
  model: ModelData,
  loadCases: LoadCase[],
  combinations: LoadCombination[],
  includeSelfWeight: boolean,
  leftHand: boolean,
): { done: Bundle3D | string | null } | { pdelta: ReturnType<typeof pdeltaCombinationSteps> }
  | { forces: ModelData; finish: (solved: Bundle3D | string | null) => Bundle3D | string | null } {
  if (hasNonlinearBehaviour(model)) return { done: solveCombinations3DNonlinear(model, loadCases, combinations, includeSelfWeight, leftHand) };
  if (model.analysis?.perCombination === 'pdelta') {
    return { pdelta: pdeltaCombinationSteps(model, loadCases, combinations, includeSelfWeight, leftHand) };
  }
  const imposed = casesWithDisplacements(model.loads);
  const loaded = imposed.size ? { ...model, loads: model.loads.filter((l) => l.type !== 'displacement3d') } : model;
  const settled = hasSettlement(model.supports.values());
  return {
    forces: settled ? { ...loaded, supports: withoutSettlement(model.supports) } : loaded,
    finish: (solved) => {
      if (settled && solved && typeof solved !== 'string') solved = withSettlementCase(solved, loaded, combinations, leftHand);
      if (!solved || typeof solved === 'string' || imposed.size === 0) return solved;
      return withCaseDisplacements(solved, model, combinations, leftHand);
    },
  };
}

/**
 * Each case's imposed displacements, solved once on the structure with no forces and added to the
 * case; the combinations are summed again from the cases, the settlement once with them.
 */
function withCaseDisplacements(solved: Bundle3D, model: ModelData, combinations: LoadCombination[], leftHand: boolean): Bundle3D | string {
  const TMP = SETTLEMENT_CASE_ID - 1;
  const hasShells = (model.quads?.size ?? 0) > 0 || (model.plates?.size ?? 0) > 0;
  const shells = (r: AnalysisResults3D) => {
    if (hasShells) postProcessShellStresses(r, model.nodes, model.quads ?? new Map(), model.plates ?? new Map(), model.materials);
    return r;
  };
  const free = { ...model, supports: withoutSettlement(model.supports) };
  const perCase = new Map(solved.perCase);
  for (const c of casesWithDisplacements(model.loads)) {
    const own = model.loads.filter((l) => l.type === 'displacement3d' && (l.data.caseId ?? 1) === c);
    const input = buildSolveInput3D({ ...free, loads: own }, [], leftHand, { plateCases: false });
    if (!input) return t('svc.emptyModel');
    if (typeof input === 'string') return input;
    let r: AnalysisResults3D | string;
    try { r = solve3DEngine(input); } catch (err: any) { return t('svc.solver3dError').replace('{n}', localizeEngineText(err.message)); }
    if (typeof r === 'string') return r;
    const pruned = pruneComboBundle3D({ perCase: new Map([[0, r]]), perCombo: new Map(), envelope: undefined as never }, model).perCase.get(0)!;
    const base = perCase.get(c);
    const sum = base ? combineResults3D([{ caseId: c, factor: 1 }, { caseId: TMP, factor: 1 }], new Map([[c, base], [TMP, pruned]]), model.plates ?? new Map()) : pruned;
    if (sum) perCase.set(c, shells(sum));
  }
  const settled = perCase.has(SETTLEMENT_CASE_ID);
  const withIt = combinations.map((cb) => ({ ...cb, factors: settled ? [...cb.factors, { caseId: SETTLEMENT_CASE_ID, factor: 1 }] : cb.factors }));
  const perCombo = new Map<number, AnalysisResults3D>();
  for (const cb of withIt) {
    const r = combineResults3D(cb.factors, perCase, model.plates ?? new Map());
    if (r) perCombo.set(cb.id, shells(r));
  }
  const envelope = computeEnvelope3D([...perCombo.values()]);
  if (!envelope) return t('svc.envelopeError3d');
  if (hasShells) enrichComboShellStresses(perCase, perCombo, envelope.maxAbsResults3D, withIt as never, model.plates ?? new Map());
  return { ...solved, perCase, perCombo, envelope };
}

function linearCombinationLoads3D(
  model: ModelData, loadCases: LoadCase[], combinations: LoadCombination[], includeSelfWeight: boolean, leftHand: boolean,
) {
  if (model.nodes.size < 2 || !hasLoadCarrying3D(model)) return t('svc.needNodesAndElements');
  if (model.supports.size < 1) return t('svc.needSupport');
  if (combinations.length === 0) return t('svc.needCombination');

  const baseInput = buildSolveInput3D({ ...model, loads: [] }, [], leftHand, { plateCases: false });
  if (!baseInput) return t('svc.emptyModel');
  if (typeof baseInput === 'string') return baseInput;
  const unheld = unheldMomentRefusal3D({ ...baseInput, loads: buildSolverLoads3D(model, model.loads, false, leftHand) });
  if (unheld) return unheld;

  const caseLoads = assembleCaseLoads3D(model, loadCases, includeSelfWeight, leftHand, baseInput, false);
  return caseLoads.size ? { baseInput, caseLoads } : t('svc.noLoadsApplied');
}

function solveCombinations3DCore(
  model: ModelData,
  loadCases: LoadCase[],
  combinations: LoadCombination[],
  includeSelfWeight = false,
  leftHand = false,
  prepared = linearCombinationLoads3D(model, loadCases, combinations, includeSelfWeight, leftHand),
): { perCase: Map<number, AnalysisResults3D>; perCombo: Map<number, AnalysisResults3D>; envelope: FullEnvelope3D } | string | null {
  noteStructuralSolve();
  if (typeof prepared === 'string') return prepared;
  const { baseInput, caseLoads } = prepared;
  const hasShells = (model.quads?.size ?? 0) > 0 || (model.plates?.size ?? 0) > 0;

  // Build per-case load arrays — reuse baseInput structure, only build loads per case
  const mcLoadCases: Array<{ name: string; loads: SolverLoad3D[] }> = [];
  const caseNameToId = new Map<string, number>();

  /*
   * The engine keys cases and combinations by name and refuses a repeated one; a project may
   * repeat names (a validation model has eight cases called CRANE), and the solve then fell back
   * to one case at a time without a word. Each goes to the engine under its id.
   */
  const caseKey = (id: number) => `case#${id}`;
  for (const [caseId, loads] of caseLoads) {
    mcLoadCases.push({ name: caseKey(caseId), loads });
    caseNameToId.set(caseKey(caseId), caseId);
  }

  // Build combination definitions (name-based factors for WASM multi-case)
  const mcCombinations: Array<{ name: string; factors: Record<string, number> }> = [];
  const comboNameToId = new Map<string, number>();

  const caseNames = invert(caseNameToId);
  for (const combo of combinations) {
    const factors = namedCombinationFactors(combo.factors, caseNames);
    mcCombinations.push({ name: `combo#${combo.id}`, factors });
    comboNameToId.set(`combo#${combo.id}`, combo.id);
  }

  // Single WASM call: solves all cases, combines, computes envelope
  try {
    const t0 = performance.now();
    const mcResult = solveMultiCase3D({
      solver: baseInput,
      loadCases: mcLoadCases,
      combinations: mcCombinations,
    });
    const tWasm = performance.now() - t0;

    if (!mcResult || !mcResult.caseResults || !mcResult.combinationResults || !mcResult.envelope) {
      return t('svc.envelopeError3d');
    }

    // Map results back to id-keyed Maps
    const perCase = new Map<number, AnalysisResults3D>();
    for (const cr of mcResult.caseResults) {
      const id = caseNameToId.get(cr.name);
      const mech = excitedMechanism3D(cr.results);
      if (mech) return t('svc.errorInCase3d').replace('{n}', cr.name).replace('{err}', mech);
      if (id != null) perCase.set(id, cr.results);
    }

    const perCombo = new Map<number, AnalysisResults3D>();
    for (const cr of mcResult.combinationResults) {
      const id = comboNameToId.get(cr.name);
      if (id != null) perCombo.set(id, cr.results);
    }
    // The axial shares given back below add the same load-only term to the exact and the computed
    // forces, so the certificate's bounds on their difference stand.
    certifiableMultiCase(perCase, perCombo, {
      dim: '3d',
      wire: () => ({ solver: input3DToWireObject(baseInput), loadCases: mcLoadCases, combinations: mcCombinations }),
      caseNames, comboNames: invert(comboNameToId),
    });

    // The axial part of member loads, given back to the members (`axial-shares.ts`): to each
    // case from its own loads, to each combination with its factors, and the envelope, which
    // the engine took over the uncorrected combinations, taken again.
    const caseShares = new Map(mcLoadCases.map((c) => [caseNameToId.get(c.name)!, axialShares(c.loads)] as const));
    if ([...caseShares.values()].some((m) => m.size > 0)) {
      for (const [id, r] of perCase) giveBackAxialShares(r, caseShares.get(id) ?? new Map());
      for (const combo of combinations) {
        const r = perCombo.get(combo.id);
        if (r) giveBackAxialShares(r, combineShares(combo.factors, caseShares));
      }
      const again = computeEnvelope3D([...perCombo.values()]);
      if (again) mcResult.envelope = again;
    }

    // Shell stresses by the shell combination kernel, the same as every other path, and the
    // envelope's, which the engine's envelope leaves out.
    const t1 = performance.now();
    if (hasShells) {
      enrichComboShellStresses(perCase, perCombo, mcResult.envelope?.maxAbsResults3D, combinations, model.plates ?? new Map());
    }
    const tShell = performance.now() - t1;

    console.log(`[solveCombinations3D] WASM: ${tWasm.toFixed(0)} ms | Shell enrichment: ${tShell.toFixed(0)} ms | Cases: ${perCase.size} | Combos: ${perCombo.size}`);

    const bundle = pruneComboBundle3D({ perCase, perCombo, envelope: mcResult.envelope }, model);
    if (bundle.perCombo.size === mcResult.combinationResults.length) recordEnvelopeSources(bundle.envelope, [...bundle.perCombo.values()]);
    return bundle;
  } catch (err: any) {
    if (isContainmentRefusal(err)) return err instanceof Error ? err.message : String(err);
    // Fallback: if multi-case fails, try the old per-case approach
    console.warn('Multi-case 3D failed, falling back to per-case solve:', err.message);
    return solveCombinations3DFallback(model, loadCases, combinations, includeSelfWeight, leftHand);
  }
}

/** Fallback: solve cases individually (used if multi-case WASM is unavailable) */
function solveCombinations3DFallback(
  model: ModelData,
  loadCases: LoadCase[],
  combinations: LoadCombination[],
  includeSelfWeight: boolean,
  leftHand: boolean,
): { perCase: Map<number, AnalysisResults3D>; perCombo: Map<number, AnalysisResults3D>; envelope: FullEnvelope3D } | string | null {
  const hasShells = (model.quads?.size ?? 0) > 0 || (model.plates?.size ?? 0) > 0;
  const perCase = new Map<number, AnalysisResults3D>();

  for (const lc of loadCases) {
    const caseModel: ModelData = { ...model, loads: model.loads.filter(l => (l.data.caseId ?? 1) === lc.id) };
    const input = buildValidatedSolverInput3D(caseModel, selfWeightFor(model, lc, includeSelfWeight), leftHand, { plateCases: [lc.id] });
    if (!input) continue;
    try {
      const result = solve3DEngine(input);
      if (typeof result === 'string') {
        return t('svc.errorInCase3d').replace('{n}', caseNameShown(lc)).replace('{err}', localizeEngineText(result));
      }
      if (result) {
        const mech = excitedMechanism3D(result);
        if (mech) return t('svc.errorInCase3d').replace('{n}', caseNameShown(lc)).replace('{err}', mech);
        if (hasShells) postProcessShellStresses(result, model.nodes, model.quads ?? new Map(), model.plates ?? new Map(), model.materials);
        perCase.set(lc.id, result);
      }
    } catch (err: any) {
      return t('svc.errorInCase3d').replace('{n}', caseNameShown(lc)).replace('{err}', localizeEngineText(err.message));
    }
  }

  const missing = missingCombinationCaseRefusal(perCase.keys(), combinations);
  if (missing) return missing;
  if (perCase.size === 0) return t('svc.noLoadsApplied');

  const perCombo = new Map<number, AnalysisResults3D>();
  for (const combo of combinations) {
    const combined = combineResults3D(combo.factors, perCase, model.plates ?? new Map());
    if (combined) {
      if (hasShells) postProcessShellStresses(combined, model.nodes, model.quads ?? new Map(), model.plates ?? new Map(), model.materials);
      perCombo.set(combo.id, combined);
    }
  }

  const allComboResults = Array.from(perCombo.values());
  const envelope = computeEnvelope3D(allComboResults);
  if (!envelope) return t('svc.envelopeError3d');
  if (hasShells) enrichComboShellStresses(perCase, perCombo, envelope.maxAbsResults3D, combinations, model.plates ?? new Map());
  return pruneComboBundle3D({ perCase, perCombo, envelope }, model);
}

/**
 * Combinations for a model that is not linear (one-way members, lifting supports).
 *
 * Every case is solved on its own with the active-set loop. A combination is then either
 * solved on its own factored loads (`solveEach`, the default: the combination's own active
 * set), or summed from the cases with their factors (`superpose`, each case with the active set
 * it found). A superposed combination can show a one-way member with the forbidden sign, or a
 * lifting support pulling, and those are listed on it. A settlement happens once: the cases are
 * solved without it, and it goes into each combination once, solved with the combination under
 * `solveEach` and as its own case under `superpose`.
 */
function solveCombinations3DNonlinear(...args: Parameters<typeof nonlinearCombinationSteps>): Bundle3D | string | null {
  const steps = nonlinearCombinationSteps(...args);
  return finishNonlinearCombinations(steps, args[0], steps.next(), loadSetsOf(args));
}

const loadSetsOf = (args: Parameters<typeof nonlinearCombinationSteps>) =>
  args[1].length + ((args[0].analysis?.combinationMethod ?? 'solveEach') === 'solveEach' ? args[2].length : 0);

/** How the structure answers its one-way members, where the load sets repay asking; null, and every pass is solved, when they do not or it cannot be told. */
function* oneWayAnswers(model: ModelData, input: SolverInput3D, loadSets: number): Generator<NonlinearStep[], OneWayAnswers | null, AnalysisResults3D[]> {
  const pairs = oneWayPairs(model, input);
  return pairs && worthPredicting(pairs.ids.length, loadSets) ? pairs.read(yield pairs.steps) : null;
}

function askedOneWay(model: ModelData, input: SolverInput3D, loadSets: number, solve: (input: SolverInput3D) => AnalysisResults3D): OneWayAnswers | null {
  try {
    const ask = oneWayAnswers(model, input, loadSets), first = ask.next();
    return first.done ? first.value : ask.next(first.value.map((p) => solve(p.input as SolverInput3D))).value as OneWayAnswers | null;
  } catch { return null; }
}

/** The same with the solves shared out among `lanes`; a cancel is thrown. */
async function askedOneWayAsync(model: ModelData, input: SolverInput3D, loadSets: number, lanes: ReadonlyArray<(step: NonlinearStep) => Promise<AnalysisResults3D>>): Promise<OneWayAnswers | null> {
  try {
    const ask = oneWayAnswers(model, input, loadSets), first = ask.next();
    if (first.done) return first.value;
    const steps = first.value, solved: AnalysisResults3D[] = new Array(steps.length);
    let next = 0, stop = false;
    const ended = await Promise.allSettled(lanes.map(async (solve) => {
      for (let k = next++; k < steps.length && !stop; k = next++) {
        try { solved[k] = await solve(steps[k]!); } catch (e) { stop = true; throw e; }
      }
    }));
    const failed = ended.flatMap((e) => (e.status === 'rejected' ? [e.reason] : []));
    const cancel = failed.find((e) => e?.name === 'AbortError');
    if (cancel) throw cancel;
    return failed.length ? null : ask.next(solved).value as OneWayAnswers | null;
  } catch (e) {
    if ((e as { name?: string })?.name === 'AbortError') throw e;
    return null;
  }
}

function finishNonlinearCombinations(steps: ReturnType<typeof nonlinearCombinationSteps>, model: ModelData, first: ReturnType<typeof steps.next>, loadSets: number): Bundle3D | string | null {
  const repeated = repeatedSolve3D();
  try {
    let next = first;
    const answers = next.done ? null : askedOneWay(model, next.value, loadSets, repeated.solve);
    while (!next.done) next = steps.next(solveNonlinear3D(model, next.value, repeated.solve, answers));
    return next.value;
  } catch (err: any) {
    return knownIssueRefusal(err) ?? t('svc.solver3dError').replace('{n}', localizeEngineText(errorText(err, String(err))));
  } finally { repeated.free(); }
}

/** At most this many combinations are solved side by side, each in a worker of its own. */
let NONLINEAR_SIDE_BY_SIDE = 4;

/** For measurements only (the e2e hooks): how many combinations run side by side. */
export function setNonlinearSideBySide(n: number): void { NONLINEAR_SIDE_BY_SIDE = Math.max(1, Math.floor(n)); }

/**
 * The nonlinear combinations in workers. Each load case and each combination solved whole is an
 * active-set loop of its own that no other one feeds: with enough of them they are solved side by
 * side (`sideBySide`), else one by one on one session.
 */
async function solveCombinations3DNonlinearAsync(args: Parameters<typeof nonlinearCombinationSteps>, options: NonlinearSolveOptions): Promise<Bundle3D | string | null> {
  const report = solveSteps();
  const tellCase = caseReporter();
  const width = Math.min(NONLINEAR_SIDE_BY_SIDE, poolWidth());
  if (width > 1) {
    const side = await sideBySide(args, options, width, report, tellCase);
    if (side !== undefined) return side;
  }
  // Validate and prepare before allocating a worker, just as the synchronous entry does. Each case
  // and each combination solved whole is its own nonlinear solve: told one by one, as they end.
  const steps = nonlinearCombinationSteps(args[0], args[1], args[2], args[3], args[4], { cases: tellCase, combos: (done, total) => { void report('combineEach', done, total); } });
  let next = steps.next();
  if (next.done) return next.value;
  let session;
  try { session = await nonlinearSessionInWorker(options); }
  catch (err) {
    if (!(err instanceof PoolUnavailableError)) throw err;
    return finishNonlinearCombinations(steps, args[0], next, loadSetsOf(args));
  }
  try {
    const answers = next.done ? null : await askedOneWayAsync(args[0], next.value, loadSetsOf(args), [session.solve]);
    while (!next.done) next = steps.next(await solveNonlinear3DAsync(args[0], next.value, session.solve, answers));
    return next.value;
  } catch (err: any) {
    if (err?.name === 'AbortError') throw err;
    return nonlinearRefusal(err);
  } finally { await session.free(); }
}

const nonlinearRefusal = (err: unknown) => knownIssueRefusal(err) ?? t('svc.solver3dError').replace('{n}', localizeEngineText(errorText(err, String(err))));

/** Solves a lane needs to repay the matrix its own session factorizes. */
const SOLVES_PER_LANE = 8;

/**
 * The same solves on several worker sessions at once, when there are enough of them to repay a
 * session each: `undefined` leaves the run to one session. The inputs do not depend on earlier
 * results, so a first walk (given placeholders) collects them and tags each with its phase; a second
 * walk assembles the results in the order the inputs were handed out. On a refusal or a cancel the
 * other lanes take no further solve, and every session is freed.
 */
async function sideBySide(args: Parameters<typeof nonlinearCombinationSteps>, options: NonlinearSolveOptions, width: number, report: ReturnType<typeof solveSteps>, tellCase: (done: number, total: number) => void): Promise<Bundle3D | string | null | undefined> {
  const phases: Array<'cases' | 'combos'> = [];
  let tagged = 0;
  const tag = (phase: 'cases' | 'combos') => (done: number) => { if (done > 0) phases[tagged++] = phase; };
  const walk = nonlinearCombinationSteps(args[0], args[1], args[2], args[3], args[4], { cases: tag('cases'), combos: tag('combos'), uncounted: true });
  const inputs: SolverInput3D[] = [];
  const placeholder = { results: { displacements: [], reactions: [], elementForces: [] }, report: {} } as unknown as Awaited<ReturnType<typeof solveNonlinear3DAsync>>;
  let w = walk.next();
  while (!w.done) { inputs.push(w.value); w = walk.next(placeholder); }
  const lanes = Math.min(width, Math.floor(inputs.length / SOLVES_PER_LANE));
  if (lanes < 2 || typeof w.value === 'string') return undefined;
  const opened = await Promise.allSettled(Array.from({ length: lanes }, (_, k) => nonlinearSessionInWorker(options, k)));
  const sessions = opened.flatMap((o) => (o.status === 'fulfilled' ? [o.value] : []));
  const failed = opened.find((o): o is PromiseRejectedResult => o.status === 'rejected');
  if (failed) {
    await Promise.all(sessions.map((x) => x.free()));
    if (failed.reason instanceof PoolUnavailableError) return undefined;
    throw failed.reason;
  }
  noteStructuralSolve();
  try {
    const cases = phases.filter((p) => p === 'cases').length, combos = phases.length - cases;
    const results: Array<Awaited<ReturnType<typeof solveNonlinear3DAsync>>> = new Array(inputs.length);
    let nextJob = 0, casesDone = 0, combosDone = 0, stop = false;
    const failures: Array<{ k: number; err: unknown }> = [];
    tellCase(0, cases);
    const answers = await askedOneWayAsync(args[0], inputs[0]!, inputs.length, sessions.map((x) => x.solve));
    const lane = async (session: (typeof sessions)[number]) => {
      while (!stop) {
        const k = nextJob++;
        if (k >= inputs.length) return;
        try { results[k] = await solveNonlinear3DAsync(args[0], inputs[k]!, session.solve, answers); }
        catch (err) { stop = true; failures.push({ k, err }); return; }
        inputs[k] = undefined as never;
        // Once combinations are told, a case another lane finishes late is counted without a word: the card stays on them.
        if (phases[k] === 'cases') { ++casesDone; if (!combosDone) tellCase(casesDone, cases); }
        else void report('combineEach', ++combosDone, combos);
      }
    };
    // A cancel is told as a cancel; otherwise the refusal of the earliest input, as one by one. The other
    // lanes finish the solve they hold and stop.
    await Promise.all(sessions.map(lane));
    const cancel = failures.find((f) => (f.err as { name?: string })?.name === 'AbortError');
    if (cancel) throw cancel.err;
    if (failures.length) throw failures.reduce((a, b) => (b.k < a.k ? b : a)).err;
    const assemble = nonlinearCombinationSteps(args[0], args[1], args[2], args[3], args[4], { cases: () => {}, combos: () => {}, uncounted: true, solved: true });
    let a = assemble.next(), k = 0;
    while (!a.done) a = assemble.next(results[k++]!);
    return a.value;
  } catch (err: any) {
    if (err?.name === 'AbortError') throw err;
    return nonlinearRefusal(err);
  } finally { await Promise.all(sessions.map((s) => s.free())); }
}

function* nonlinearCombinationSteps(
  model: ModelData,
  loadCases: LoadCase[],
  combinations: LoadCombination[],
  includeSelfWeight: boolean,
  leftHand: boolean,
  tell?: { cases: (done: number, total: number) => void; combos: (done: number, total: number) => void; uncounted?: boolean; /** The inputs were handed out and solved already: only their results are put together. */ solved?: boolean },
): Generator<SolverInput3D, Bundle3D | string | null, Awaited<ReturnType<typeof solveNonlinear3DAsync>>> {
  if (!tell?.uncounted) noteStructuralSolve();
  if (combinations.length === 0) return t('svc.needCombination');
  const method = model.analysis?.combinationMethod ?? 'solveEach';
  const settled = hasSettlement(model.supports.values());
  const free = settled ? { ...model, supports: withoutSettlement(model.supports) } : model;
  const base = buildSolveInput3D({ ...free, loads: [] }, [], leftHand, { plateCases: false });
  if (typeof base === 'string') return base;
  const baseSettled = settled ? buildSolveInput3D({ ...model, loads: [] }, [], leftHand, { plateCases: false }) : base;
  if (typeof baseSettled === 'string') return baseSettled;
  if (!base || !baseSettled) return t('svc.emptyModel');
  const unheld = unheldMomentRefusal3D({ ...base, loads: buildSolverLoads3D(model, model.loads, [], leftHand) });
  if (unheld) return unheld;
  const hasShells = (model.quads?.size ?? 0) > 0 || (model.plates?.size ?? 0) > 0;
  const caseLoads = caseSolverLoads3D(model, loadCases, includeSelfWeight, leftHand, base);
  // A case's imposed displacements go on the supports of the structure it is solved on, times its
  // factor in a combination solved whole (`case-displacements.ts`).
  const imposedCases = casesWithDisplacements(model.loads);
  const withImposed = (on: SolverInput3D, from: ModelData, factorOf: (caseId: number) => number): SolverInput3D | string => {
    if (imposedCases.size === 0) return on;
    const b = buildSolveInput3D({ ...from, loads: imposedOf(model.loads, factorOf) }, [], leftHand, { plateCases: false });
    return b ?? t('svc.emptyModel');
  };
  const run = function* (on: SolverInput3D, loads: SolverLoad3D[]): Generator<SolverInput3D, AnalysisResults3D, Awaited<ReturnType<typeof solveNonlinear3DAsync>>> {
    const r = yield { ...on, loads };
    const results: AnalysisResults3D = { ...r.results, nonlinear: r.report };
    if (hasShells) postProcessShellStresses(results, model.nodes, model.quads ?? new Map(), model.plates ?? new Map(), model.materials);
    return results;
  };
  try {
    const perCase = new Map<number, AnalysisResults3D>();
    const emptyCases = new Set<number>();
    // What is solved, counted before anything is: the cases with loads or imposed displacements, the
    // settlement, then (solved whole) the combinations with something on them.
    const casesToSolve = [...caseLoads].filter(([id, loads]) => loads.length > 0 || imposedCases.has(id));
    const caseTotal = casesToSolve.length + (settled ? 1 : 0);
    let casesDone = 0;
    tell?.cases(0, caseTotal);
    for (const [id, loads] of caseLoads) {
      if (loads.length === 0 && !imposedCases.has(id)) {
        emptyCases.add(id);
        continue;
      }
      const on = withImposed(base, free, (c) => (c === id ? 1 : 0));
      if (typeof on === 'string') return on;
      perCase.set(id, yield* run(on, loads));
      tell?.cases(++casesDone, caseTotal);
    }
    if (settled) { perCase.set(SETTLEMENT_CASE_ID, yield* run(baseSettled, [])); tell?.cases(++casesDone, caseTotal); }
    if (method === 'superpose' && emptyCases.size > 0) {
      combinations = combinations.map(combo => {
        assertFiniteWire(combo.factors);
        return { ...combo, factors: combo.factors.filter(({ caseId }) => !emptyCases.has(caseId)) };
      });
    }
    const perCombo = new Map<number, AnalysisResults3D>();
    const factorIn = (combo: LoadCombination) => (c: number) => combo.factors.find((f) => f.caseId === c)?.factor ?? 0;
    const solvedWhole = (combo: LoadCombination) => settled || [...imposedCases].some((c) => factorIn(combo)(c) !== 0)
      || netCombinationFactors(combo.factors).some(({ caseId }) => (caseLoads.get(caseId)?.length ?? 0) > 0);
    const comboTotal = method === 'solveEach' ? combinations.filter(solvedWhole).length : combinations.length;
    let combosDone = 0;
    tell?.combos(0, comboTotal);
    for (const combo of combinations) {
      if (method === 'solveEach') {
        if (!solvedWhole(combo)) continue;
        const loads = tell?.solved ? [] : comboSolverLoads3D(combo, caseLoads);
        const on = tell?.solved ? baseSettled : withImposed(baseSettled, model, factorIn(combo));
        if (typeof on === 'string') return on;
        perCombo.set(combo.id, recordSettlementDependency(yield* run(on, loads), false));
        tell?.combos(++combosDone, comboTotal);
        continue;
      }
      const factors = settled ? [...combo.factors, { caseId: SETTLEMENT_CASE_ID, factor: 1 }] : combo.factors;
      const summed = combineResults3D(factors, perCase, model.plates ?? new Map());
      if (!summed) continue;
      if (hasShells) postProcessShellStresses(summed, model.nodes, model.quads ?? new Map(), model.plates ?? new Map(), model.materials);
      perCombo.set(combo.id, preserveSettlementDependency(summed, { ...summed, nonlinear: superposedReport(model, factors, perCase, summed) }));
      tell?.combos(++combosDone, comboTotal);
    }
    if (perCombo.size === 0) return t('svc.noLoadsApplied');
    const envelope = computeEnvelope3D([...perCombo.values()]);
    if (!envelope) return t('svc.envelopeError3d');
    if (hasShells && method === 'superpose') enrichComboShellStresses(perCase, perCombo, envelope.maxAbsResults3D, combinations as never, model.plates ?? new Map());
    return pruneComboBundle3D({ perCase, perCombo, envelope }, model);
  } catch (err: any) {
    return knownIssueRefusal(err) ?? t('svc.solver3dError').replace('{n}', localizeEngineText(errorText(err, String(err))));
  }
}

const COMBINATION_PDELTA_ITERATIONS = 30;
const COMBINATION_PDELTA_TOLERANCE = 1e-6;

function runPDeltaCombinationSteps(steps: ReturnType<typeof pdeltaCombinationSteps>): Bundle3D | string | null {
  let next = steps.next();
  while (!next.done) {
    let response;
    try {
      response = solvePDelta3D(next.value, COMBINATION_PDELTA_ITERATIONS, COMBINATION_PDELTA_TOLERANCE);
    } catch (error) {
      next = steps.throw(error);
      continue;
    }
    next = steps.next(response);
  }
  return next.value;
}

async function runPDeltaCombinationStepsAsync(
  steps: ReturnType<typeof pdeltaCombinationSteps>, options: NonlinearSolveOptions,
): Promise<Bundle3D | string | null> {
  let next = steps.next();
  while (!next.done) {
    checkSolveCancelled(options);
    let response;
    try {
      response = await solvePDelta3DAsync(next.value, COMBINATION_PDELTA_ITERATIONS, COMBINATION_PDELTA_TOLERANCE, pdelta3DInWorker);
    } catch (error) {
      next = steps.throw(error);
      continue;
    }
    checkSolveCancelled(options);
    next = steps.next(response);
  }
  return next.value;
}

/**
 * Combinations solved with P-Delta, each on its own factored loads (`analysis.perCombination`).
 *
 * The cases stay linear, since a case on its own is a service picture and not a combination to
 * design for. A settlement goes into each combination once, with its loads. The engine's member
 * forces carry the geometric part, (K + Kg)·u, and whether a second-order equilibrium exists
 * is read from the displacements rather than from the engine's flag (`direct-analysis.ts`).
 */
function* pdeltaCombinationSteps(
  model: ModelData,
  loadCases: LoadCase[],
  combinations: LoadCombination[],
  includeSelfWeight: boolean,
  leftHand: boolean,
): Generator<SolverInput3D, Bundle3D | string | null, ReturnType<typeof solvePDelta3D>> {
  const settled = hasSettlement(model.supports.values());
  const free = settled ? { ...model, supports: withoutSettlement(model.supports) } : model;
  const base = buildSolveInput3D({ ...model, loads: [] }, [], leftHand, { plateCases: false });
  if (typeof base === 'string') return base;
  if (!base) return t('svc.emptyModel');
  const imposedCases = casesWithDisplacements(model.loads);
  const forces = imposedCases.size ? { ...free, loads: free.loads.filter((l) => l.type !== 'displacement3d') } : free;
  let linear = solveCombinations3DCore(forces, loadCases, combinations, includeSelfWeight, leftHand);
  if (!linear || typeof linear === 'string') return linear;
  // The cases' imposed displacements, as the linear solve adds them; and on each combination's
  // structure, times their factors (`case-displacements.ts`).
  if (imposedCases.size) {
    const withThem = withCaseDisplacements(linear, model, combinations, leftHand);
    if (typeof withThem === 'string') return withThem;
    linear = withThem;
  }
  // The settlement as a case of its own, for the SRSS and ABS combinations, which are combined from
  // the linear cases and take it once as a linear combination does (`combination-methods.ts`).
  if (settled && combinations.some(isMagnitudeCombination)) {
    const withIt = withSettlementCase(linear, model, combinations, leftHand);
    if (typeof withIt === 'string') return withIt;
    linear = withIt;
  }
  const hasShells = (model.quads?.size ?? 0) > 0 || (model.plates?.size ?? 0) > 0;
  const caseLoads = caseSolverLoads3D(model, loadCases, includeSelfWeight, leftHand, base);
  const perCombo = new Map<number, AnalysisResults3D>();
  // No second-order equilibrium at its load: like the direct analysis, it publishes no forces. The
  // engine gives up on such a combination with the first-order results, which would otherwise
  // read as second-order ones.
  const unstable: number[] = [];
  try {
    for (const combo of combinations) {
      const loads = comboSolverLoads3D(combo, caseLoads);
      const factorOf = (c: number) => combo.factors.find((f) => f.caseId === c)?.factor ?? 0;
      const imposedHere = [...imposedCases].some((c) => factorOf(c) !== 0);
      if (loads.length === 0 && !settled && !imposedHere) continue;
      const on = imposedHere ? buildSolveInput3D({ ...model, loads: imposedOf(model.loads, factorOf) }, [], leftHand, { plateCases: false }) : base;
      if (!on) return t('svc.emptyModel');
      if (typeof on === 'string') return on;
      const r = yield { ...on, loads };
      const amp = amplification(r);
      if (!amp.stable) { unstable.push(combo.id); continue; }
      const results: AnalysisResults3D = { ...r.results, secondOrder: { converged: !!r.converged, iterations: r.iterations ?? 0, stable: amp.stable, b2: amp.b2 } };
      if (hasShells) postProcessShellStresses(results, model.nodes, model.quads ?? new Map(), model.plates ?? new Map(), model.materials);
      perCombo.set(combo.id, recordSettlementDependency(results, false));
    }
  } catch (err: any) {
    return knownIssueRefusal(err) ?? t('svc.solver3dError').replace('{n}', localizeEngineText(errorText(err, String(err))));
  }
  if (perCombo.size === 0) return unstable.length > 0 ? t('svc.pdeltaNoneStable') : t('svc.noLoadsApplied');
  let perCase = linear.perCase;
  const reference = (model.analysis?.referenceCases ?? []).filter((id) => caseLoads.get(id)?.length);
  if (reference.length) {
    const stateLoads = reference.flatMap((id) => caseLoads.get(id)!);
    try {
      const state = yield { ...base, loads: stateLoads };
      // A self-equilibrated state barely drifts, so the drift ratio `amplification` reads is noise here: only the engine's own verdict counts.
    if (state.isStable === false) return t('svc.referenceUnstable');
      perCase = new Map(perCase);
      for (const c of loadCases) {
        const own = caseLoads.get(c.id);
        if (reference.includes(c.id) || !own?.length || !perCase.has(c.id)) continue;
        const r = yield { ...base, loads: [...stateLoads, ...own] };
        const amp = amplification(r);
        if (!amp.stable) { perCase.delete(c.id); continue; }
        const increment = combineResults3D([{ caseId: 1, factor: 1 }, { caseId: 0, factor: -1 }], new Map([[1, r.results], [0, state.results]]), model.plates ?? new Map());
        if (!increment) return t('svc.referenceUnstable');
        perCase.set(c.id, { ...increment, secondOrder: { converged: !!r.converged, iterations: r.iterations ?? 0, stable: amp.stable, b2: amp.b2 } });
      }
    } catch (err: any) {
      return knownIssueRefusal(err) ?? t('svc.solver3dError').replace('{n}', localizeEngineText(errorText(err, String(err))));
    }
  }
  const envelope = computeEnvelope3D([...perCombo.values()]);
  if (!envelope) return t('svc.envelopeError3d');
  // The engine's envelope drops shells; each combination here carries its own second-order ones.
  if (hasShells && envelope.maxAbsResults3D) Object.assign(envelope.maxAbsResults3D, envelopeShellStresses([...perCombo].map(([id, results]) => ({ source: { kind: 'combination' as const, id }, results }))));
  return { ...pruneComboBundle3D({ perCase, perCombo, envelope }, model), unstable };
}

/**
 * What a superposed combination reports: whether its cases converged, and every one-way member
 * or lifting support that the sum leaves with the sign its behaviour forbids.
 */
function superposedReport(
  model: ModelData, factors: Array<{ caseId: number; factor: number }>,
  perCase: Map<number, AnalysisResults3D>, summed: AnalysisResults3D,
): NonlinearReport {
  const reports = factors.map((f) => perCase.get(f.caseId)?.nonlinear).filter((r): r is NonlinearReport => !!r);
  const n = new Map(summed.elementForces.map((f) => [f.elementId, (f.nStart + f.nEnd) / 2]));
  const nMax = Math.max(1e-9, ...[...n.values()].map((v) => Math.abs(v)));
  const members: number[] = [];
  for (const e of model.elements.values()) {
    const b = (e as { behaviour?: string }).behaviour;
    const v = n.get(e.id);
    if (v === undefined) continue;
    // A cable is tension only too: compression in the sum is as much a contradiction for it.
    if (((b === 'tensionOnly' || b === 'cable') && v < -1e-9 * nMax) || (b === 'compressionOnly' && v > 1e-9 * nMax)) members.push(e.id);
  }
  const rz = new Map(summed.reactions.map((r) => [r.nodeId, r.fz]));
  const scale = Math.max(1e-9, ...summed.reactions.map((r) => Math.abs(r.fz)));
  const supports = [...model.supports.values()]
    .filter((s) => (s as { uplift?: boolean }).uplift && (rz.get(s.nodeId) ?? 0) < -1e-6 * scale)
    .map((s) => s.nodeId);
  return {
    converged: reports.every((r) => r.converged),
    iterations: Math.max(0, ...reports.map((r) => r.iterations)),
    lifted: [...new Set(reports.flatMap((r) => r.lifted))],
    slack: [...new Set(reports.flatMap((r) => r.slack))],
    signViolations: { members, supports },
    ...(reports.some((r) => r.cablesConverged === false) ? { cablesConverged: false as const } : {}),
  };
}

const combinationAccounting = new WeakMap<ReadonlyMap<number, SolverLoad3D[]>, {
  model: ModelData;
  input: SolverInput3D;
  entered: Map<number, Wrench>;
  authored: WeakSet<SolverLoad3D>;
  sources: Map<number, CheckedSource3D[]>;
}>();

/** Each case's solver loads, self-weight in the dead-load cases when asked for. */
export function caseSolverLoads3D(
  model: ModelData, loadCases: LoadCase[], includeSelfWeight: boolean, leftHand: boolean, input?: SolverInput3D,
): Map<number, SolverLoad3D[]> {
  return assembleCaseLoads3D(model, loadCases, includeSelfWeight, leftHand, input, true);
}

function assembleCaseLoads3D(
  model: ModelData, loadCases: LoadCase[], includeSelfWeight: boolean, leftHand: boolean, input: SolverInput3D | undefined,
  retainFactoredSources: boolean,
): Map<number, SolverLoad3D[]> {
  // On the members the solver input has: a variable member's loads are its pieces' (idempotent).
  requireModelInput(model);
  model = solvableModel(model);
  const caseLoads = new Map<number, SolverLoad3D[]>();
  input ??= buildSolverInput3D({ ...model, loads: [] }, [], leftHand, { plateCases: false }) ?? undefined;
  if (!input) return caseLoads;
  const accounting = loadAccounting3D(model, input, shouldEmbedFlat2DModelIn3D(model), leftHand,
    plateMeasures(model, input), true);
  const enteredByCase = loadCaseBatches(model.loads);
  const entered = new Map<number, Wrench>();
  const authored = new WeakSet<SolverLoad3D>();
  const sources = new Map<number, CheckedSource3D[]>();
  for (const lc of loadCases) {
    const loads = enteredByCase.get(lc.id) ?? [];
    const verified: CheckedSource3D[] = [];
    sources.set(lc.id, verified);
    const rows = checkedSolverLoads3D(model, input, loads, selfWeightFor(model, lc, includeSelfWeight), leftHand, [lc.id], accounting,
      retainFactoredSources ? (id, assembled, totals) => {
        entered.set(id, totals);
        for (const load of assembled) authored.add(load);
      } : undefined, retainFactoredSources ? source => verified.push(source) : undefined);
    caseLoads.set(lc.id, rows);
    if (!retainFactoredSources) {
      for (const row of rows) assembledMagnitudes3D.delete(row);
      accounting.releaseIndependentCase(lc.id);
    }
  }
  if (retainFactoredSources) combinationAccounting.set(caseLoads, { model, input, entered, authored, sources });
  return caseLoads;
}

/** A combination's own factored loads, for an analysis that cannot superpose. */
export function comboSolverLoads3D(combo: LoadCombination, caseLoads: Map<number, SolverLoad3D[]>): SolverLoad3D[] {
  const factors = netCombinationFactors(combo.factors);
  const audit = combinationAccounting.get(caseLoads), name = audit ? combinationNameShown(combo) : '';
  const assembled: SolverLoad3D[] = [];
  const terms: Array<{ factor: number; totals: Wrench }> = [];
  const loads = factors.flatMap(({ caseId, factor }) => {
    const totals = audit?.entered.get(caseId);
    if (totals) terms.push({ factor, totals });
    const byOriginal = new Map<SolverLoad3D, SolverLoad3D[]>();
    const scaledRows = (caseLoads.get(caseId) ?? []).map(load => {
      const scaled = scaleSolverLoad(load, factor);
      const rows = byOriginal.get(load);
      if (rows) rows.push(scaled);
      else byOriginal.set(load, [scaled]);
      if (audit?.authored.has(load)) {
        verifyFactoredSurfaceNode(audit.model, combo.id, name, load, scaled, factor);
        assembled.push(scaled);
      }
      return scaled;
    });
    if (audit) for (const source of audit.sources.get(caseId) ?? []) {
      const rows = source.rows.flatMap(row => byOriginal.get(row) ?? []);
      accountSource3D(audit.model, audit.input, combo.id, source, factor, rows);
    }
    return scaledRows;
  });
  if (audit) accountCombination(audit.model, audit.input, combo.id, name, assembled, terms);
  return loads;
}

/**
 * A solver load times a factor: every magnitude scales, positions, ids and material data do not.
 * A quad's thermal load carries its material's α, and an edge load its edge index; a quad's
 * self-weight scales through its gravity, so its density stays too, or the factor went in twice.
 */
// Ids, positions and properties of the member, not magnitudes: a thermal load's α and section
// depths (#407) stay as they are, or a factor would cancel out of the gradient's bending.
const LOAD_KEYS_KEPT = new Set(['nodeId', 'elementId', 'quadId', 'plateId', 'id', 'a', 'b', 'caseId', 'alpha', 'edge', 'density', 'depth', 'depthY', 'depthZ']);

export function scaleSolverLoad(l: SolverLoad3D, f: number): SolverLoad3D {
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(l.data)) data[k] = typeof v === 'number' && !LOAD_KEYS_KEPT.has(k) ? v * f : v;
  // The axial share a nodal load carries for its member (`axial-shares.ts`) is a magnitude too.
  const ax = (l.data as { axialOf?: { elementId: number; end: 'i' | 'j'; p: number } }).axialOf;
  if (ax) data.axialOf = { ...ax, p: ax.p * f };
  const scaled = { ...l, data } as unknown as SolverLoad3D;
  scaleAssembledMagnitudes3D(l, scaled, f);
  return scaled;
}

// ─── 3D: Parallel solveCombinations3D (Web Workers) ──────────────

/**
 * Solve 3D load combinations in PARALLEL using Web Workers.
 * Each load case is solved on a separate thread, then results are combined on the main thread.
 * Falls back to sequential solving if workers fail to initialize.
 */
export async function solveCombinations3DParallel(
  model: ModelData,
  loadCases: LoadCase[],
  combinations: LoadCombination[],
  includeSelfWeight = false,
  leftHand = false,
  spectral?: Map<number, AnalysisResults3D>,
  options: NonlinearSolveOptions = {},
): Promise<Bundle3D | string | null> {
  // Share refusals and finishing with the synchronous entry; native solves yield to workers.
  checkSolveCancelled(options);
  if (hasNonlinearBehaviour(model) || model.analysis?.perCombination === 'pdelta') {
    model = snapshotNonlinearModel(model);
    loadCases = plainDeepCopy(loadCases);
    combinations = plainDeepCopy(combinations);
    spectral = spectral && snapshotMap(spectral);
  }
  const refused = combinationPreflight3D(model, loadCases, combinations);
  if (refused) return refused;
  try {
    const prepared = resolveCombinationModel3D(model, loadCases, combinations, includeSelfWeight, leftHand);
    if (typeof prepared === 'string') return prepared;
    const { solving, resolved } = prepared;
    model = prepared.model;
    const active = solvableModel(model);
    let solved;
    if (hasNonlinearBehaviour(active)) {
      solved = await solveCombinations3DNonlinearAsync([active, solving, resolved, includeSelfWeight, leftHand], options);
    } else {
      const plan = combinationsPlan3D(active, solving, resolved, includeSelfWeight, leftHand);
      solved = 'done' in plan ? plan.done
        : 'pdelta' in plan ? await runPDeltaCombinationStepsAsync(plan.pdelta, options)
        : plan.finish(await solveCombinations3DParallelCore(plan.forces, solving, resolved, includeSelfWeight, leftHand));
    }
    checkSolveCancelled(options);
    return finishBundle(withDeclaredInactiveBundle(solved, model), loadCases, resolved, magnitudeOptions(model), spectral);
  } catch (err) {
    if (err instanceof SupportMappingError) return localizeEngineText(err.message);
    const said = loadRefusal(err);
    if (said) return said;
    if (isContainmentRefusal(err)) return err instanceof Error ? err.message : String(err);
    throw err;
  }
}

async function solveCombinations3DParallelCore(
  model: ModelData,
  loadCases: LoadCase[],
  combinations: LoadCombination[],
  includeSelfWeight = false,
  leftHand = false,
): Promise<Bundle3D | string | null> {
  const prepared = linearCombinationLoads3D(model, loadCases, combinations, includeSelfWeight, leftHand);
  if (typeof prepared === 'string') return prepared;
  const { baseInput, caseLoads } = prepared;
  const solveStep = captureSolveSteps?.();
  const hasShells = (model.quads?.size ?? 0) > 0 || (model.plates?.size ?? 0) > 0;

  // Plain-object wire form of the base structure (shared across all cases).
  // Built straight from the Maps — the old JSON.parse(serializeInput3D(...))
  // round trip only served to obtain this object.
  const baseWire = input3DToWireObject(baseInput);

  // Build per-case inputs (plain wire objects — structured-cloned to workers,
  // no JSON.stringify per case)
  const caseInputs: Array<{ caseId: number; caseName: string; input: Record<string, any> }> = [];

  for (const [caseId, loads] of caseLoads) {
    // Create full solver input with this case's loads
    const fullInput = { ...baseWire, loads };
    caseInputs.push({ caseId, caseName: caseNameShown(loadCases.find(c => c.id === caseId)!), input: fullInput });
  }

  // Try parallel solving via Web Workers
  try {
    // Initialize pool lazily (only on first use, workers persist for reuse)
    if (!isPoolReady()) {
      const numWorkers = Math.min(caseInputs.length, navigator.hardwareConcurrency ?? 4);
      await initPool(numWorkers);
    }

    const t0 = performance.now();
    const workerBase = finiteObjectWire(baseWire);
    const caseResults = await solveParallel(caseInputs.map(c => ({
      id: c.caseId,
      input: { ...workerBase, loads: finiteObjectWire(c.input.loads, 'loads') },
    })));
    const tSolve = performance.now() - t0;

    // Collect results (already plain objects — no JSON.parse) and build per-case map
    const perCase = new Map<number, AnalysisResults3D>();
    if (hasShells && solveStep) await solveStep('shells', 0, caseInputs.length);
    for (const [k, ci] of caseInputs.entries()) {
      const result: AnalysisResults3D | undefined = caseResults.get(ci.caseId);
      if (!result) return t('svc.errorInCase3d').replace('{n}', ci.caseName).replace('{err}', t('pro.noResults'));
      const mech = excitedMechanism3D(result);
      if (mech) return t('svc.errorInCase3d').replace('{n}', caseNameOf(ci.caseId) ?? String(ci.caseId)).replace('{err}', mech);
      if (hasShells) postProcessShellStresses(result, model.nodes, model.quads ?? new Map(), model.plates ?? new Map(), model.materials);
      perCase.set(ci.caseId, result);
      if (hasShells && solveStep) await solveStep('shells', k + 1, caseInputs.length);
    }

    const missing = missingCombinationCaseRefusal(perCase.keys(), combinations);
    if (missing) return missing;
    if (perCase.size === 0) return t('svc.noLoadsApplied');

    const t1 = performance.now();
    const perCombo = new Map<number, AnalysisResults3D>();
    if (solveStep) await solveStep('combine', 0, combinations.length);
    const factors = combinations.map(combo => combo.factors.map(f => ({ caseId: f.caseId, factor: f.factor })));
    const fused = !hasShells && new Set(combinations.map(combo => combo.id)).size === combinations.length
      ? combineResultsEnvelope3D(factors, perCase, model.plates ?? new Map())
      : null;
    const combinedResults = fused?.combinations ?? combineResultsBatch3D(factors, perCase, model.plates ?? new Map());
    for (const [index, combo] of combinations.entries()) {
      const combined = combinedResults[index];
      if (combined) {
        if (hasShells) {
          postProcessShellStresses(combined, model.nodes, model.quads ?? new Map(), model.plates ?? new Map(), model.materials);
        }
        perCombo.set(combo.id, combined);
      }
      if (solveStep) await solveStep('combine', index + 1, combinations.length);
    }

    if (solveStep) await solveStep('envelope');
    const envelope = fused ? fused.envelope : computeEnvelope3D([...perCombo.values()]);
    if (!envelope) return t('svc.envelopeError3d');
    if (hasShells) enrichComboShellStresses(perCase, perCombo, envelope.maxAbsResults3D, combinations, model.plates ?? new Map());
    /*
     * Certified as the multi-case export would solve it: the same cases from the same wire input
     * (the solve is deterministic), combined by the engine's own `combine_results_3d`, as the
     * multi-case solve combines them.
     */
    const caseNames = new Map([...perCase.keys()].map((id) => [id, `case#${id}`]));
    certifiableMultiCase(perCase, perCombo, {
      dim: '3d',
      wire: () => ({
        solver: baseWire,
        loadCases: caseInputs.filter((c) => perCase.has(c.caseId)).map((c) => ({ name: `case#${c.caseId}`, loads: c.input.loads })),
        combinations: combinations.filter((c) => perCombo.has(c.id)).map((c) => ({
          name: `combo#${c.id}`,
          factors: namedCombinationFactors(c.factors, caseNames),
        })),
      }),
      caseNames,
      comboNames: new Map(combinations.filter((c) => perCombo.has(c.id)).map((c) => [c.id, `combo#${c.id}`])),
    });

    const tPost = performance.now() - t1;
    console.log(`[solveCombinations3D parallel] Solve: ${tSolve.toFixed(0)} ms | Combine+envelope: ${tPost.toFixed(0)} ms | Cases: ${perCase.size} | Combos: ${perCombo.size} | Workers: ${Math.min(caseInputs.length, navigator.hardwareConcurrency ?? 4)}`);

    if (solveStep) await solveStep('checks');
    return pruneComboBundle3D({ perCase, perCombo, envelope }, model);
  } catch (err: any) {
    // Fallback to synchronous solving if workers fail
    console.warn('Parallel solve failed, falling back to sequential:', err.message);
    return solveCombinations3DCore(model, loadCases, combinations, includeSelfWeight, leftHand, prepared);
  }
}
