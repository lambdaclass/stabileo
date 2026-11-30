import { classifyEccentricNormalOffset, constraintsInXZ, hasReducedPlanarMpc } from '../engine/constraint-2d-remap';
import { dependsOnXYConstraintAxes, hasAddedAuthoredLoadRefusal, hasMalformedAuthoredLoad, invalidPlanarPointTorsion, isFiniteInputNumber, ModelInputError, migrateModelConstraints, requireCombinationInput, requireStoredProjectInput, requireStructureInput, storedProjectPlane } from '../engine/model-input-numbers';
import { DRAW_PLANES, isDrawPlane, type DrawPlane } from '../geometry/plane-projection';
import { caseOrder, caseReductionRatio } from '../engine/case-rules';
import { dyadicInteger } from '../engine/accounting-math';
import { hasBoundedRafterGap, type GravityModel } from '../engine/loads/plan-gravity';
import type { Constraint3D } from '../engine/types-3d';
import { PLANAR_LINE_COMPONENT_CUTOFF, trussComponentBelowCutoff } from '../engine/member-loads';
import { POINT_END_TOL } from '../engine/member-point-loads';
import { planarNodalMoment, planarPointMoment, planarPointMomentWithoutProjection, planarPointProjectionTooShort } from '../engine/planar-point-load';
import { seismicRegenerationGeometry } from '../engine/loads/seismic-mass';
import type { Support } from '../store/model.svelte';
import type { MemberOffset } from '../model/element-3d-metadata';

import { resolveCombinationAction, usesLegacyFlatRoofSnow } from '../engine/loads/combination-rules';
import { hasModalSeismicDerivation } from '../engine/loads/seismic-generation';
import { isCompositeCase, symbolOfCase, symbolOfType, symbolsByAlternativeSet } from '../engine/loads/combination-cases';
/**
 * Which features a saved model has, for deciding which registered result changes concern it.
 *
 * Read from the plain snapshot (what a `.ded`, an autosave or a tab carries), never from the live
 * stores: the decision is taken at the moment a project is opened, before anything is solved.
 *
 * ── The rule: when in doubt, the feature is present ────────────────
 *
 * A false "present" shows the engineer one notice too many. A false "absent" hides a change that
 * moved their numbers. So every reading below errs towards present:
 *   - a steel code that is not bound to something else counts as CIRSOC 301, the app's own;
 *   - a concrete code that is not bound counts as CIRSOC 201, the default of every new project;
 *   - analyses the project's stamp does not record count as run (`analysesRun` null: all of them).
 *
 * Pure: no store, no runes.
 */
import { modelAliasRefusalFeature } from '../model/canonical-aliases';
import { DEFAULT_FY } from '../engine/plastic-moments';
import type { ArcSpec } from '../model/curved-member';
import { plateAnalysisIssue, type PlateAnalysisModel } from '../model/physical/plate-analysis';
import { plateSurfaceOf } from '../model/physical/plate';
import { isValidThermalAlpha, thermalAlphaOf } from '../engine/thermal-alpha';
import { materialFamilyOf } from '../engine/steel/material-family';
import { catalogueGradeFamily } from '../engine/steel/grade-family';
import { profileByName } from '../data/steel-profiles';
import { is3DWorkspace } from '../utils/workspace';
import { globalAxes } from '../features';
import { GRAVITY_SELF_WEIGHT, type AnalysisSettings, type SelfWeightLoad } from '../engine/analysis-settings';
import { planarSelfWeightComponents, resolveSelfWeightScope, selfWeightFor } from '../engine/self-weight';
import { isMaterialDensity } from '../section/weight';
import { isBareCustom3D, isBareRollerZ, isPlaneRoller, isSupportType } from '../model/support-types';

export const ANALYSIS_KINDS = [
  'linear', 'pdelta', 'modal', 'buckling', 'spectral', 'timeHistory', 'plastic', 'nonlinear', 'harmonic', 'ssi',
] as const;
export type AnalysisKind = (typeof ANALYSIS_KINDS)[number];

/**
 * The analyses a stamp written before #1658 records. The PRO advanced panel's time history,
 * nonlinear, harmonic and SSI runs were not reported then, so for such a stamp they count as run.
 */
export const LEGACY_RECORDED_ANALYSES: readonly AnalysisKind[] = ['linear', 'pdelta', 'modal', 'buckling', 'plastic', 'spectral'];

export const GLOBAL_AXES_EVIDENCE = 'axisNamedLoads';

/** Every feature id a registry entry may name. The registry test fails on any other. */
export const FEATURE_IDS = [
  'gallery:outrigger',
  'gallery:slab-on-columns:walls', 'example:rc-beam-flexure', 'native:supplied-linear-certificate',
  'native:planar-nodal-vector', 'native:analysis-wire-unknown-fields', 'native:wasm-iterable-solver-tables',
  'native:duplicate-json-connector-keys', 'native:staged-unconsumed-tables', 'native:staged-unknown-fields',
  'native:duplicate-json-analysis-table-keys', 'native:wasm-iterable-load-fields', 'native:producer-wire-metadata',
  GLOBAL_AXES_EVIDENCE, 'conflictingModelAliases', 'outOfPlaneNodalComponents', 'duplicateFixtureEndRelease',
  'plane2D', 'educationWorkspace', 'educationProfileOrGuide', 'space3D', 'members', 'massCarryingElements', 'sharedSectionMaterials', 'missingDerivedPlasticMaterial', 'invalidDeclaredPlasticStrength', 'cableMembers', 'contactElements', 'frameMembers', 'trussMembers', 'unrestrainedAxialTip', 'hinges', 'arcMembers', 'shearAreas', 'thermalAtRelease',
  'steelMembers', 'steelCirsoc301', 'steelTensionWithoutConnection', 'steelDeclaredUnbracedLength', 'steelStaggeredOrUnboltedWebEnd', 'timberOrAluminiumMembers',
  'concreteMembers', 'fiberMembers', 'hognestadFiberMembers', 'cirsoc201', 'aci318', 'footings', 'jointDesigns',
  'shells', 'shellsInBasic', 'physicalPlateRemesh', 'plateAnalysisIssue', 'wallSlabInteriorContact', 'curvedShells', 'shellEdgeLoads', 'eccentricities',
  'physicalPlateDefinitions', 'wholeSlabLoadDefinitions', 'planarQuarterTurnMemberLoads', 'planarGlobalAxisMemberLoads', 'prestressMemberLoads', 'nearEndSpatialPointLoads', 'tinyDistributedLoads',
  'constraints', 'constraintOnSupportedNode', 'inclinedSupports', 'springs', 'multipleSupportsOnNode', 'bareRollerZ', 'bareCustom3D', 'localPlaneRoller', 'unknownSupportType', 'rollerSupports', 'namedSupportRestraintMasks', 'settlements', 'settledMaskedSupports', 'caseDisplacements',
  'connectors', 'connectorsWithShear', 'invalidStoredProjectInput', 'pathAnalysis',
  'shellThermalLoads', 'heatedFirstMaterialWithCoefficient', 'invalidThermalCoefficient', 'outOfRangeMaterialCoefficient', 'nonpositiveThermalCoefficient', 'assumedThermalFamily',
  'stagedConstruction', 'generatedStructures', 'nodalMoments', 'trussMemberLoads', 'memberLoads', 'pointOrPartialMemberLoads', 'memberThermalLoads', 'areaDeadLoads', 'opposedShellPressures', 'roofShellFrameLinks', 'smallMemberSelfWeight', 'smallGeneratedLineLoads', 'opposedGeneratedLineLoads', 'generatedLoads', 'generatedWindLoads', 'generatedSeismicLoads', 'connectedSeismicBraceCrossing', 'crossedSeismicColumn', 'supportedSeismicGable', 'unverifiedGeneratedSeismicLoads',
  'generatedWidthGravity', 'generatedPanelGravity', 'generatedPanelGravityShells', 'memberFloorZones', 'magnitudeCombinations',
  'partialDistributedMemberLoads', 'distributedMemberLoads', 'spatialDistributedLoadOrientation', 'unplaceablePlanarPointLoads', 'planarStartCoupleWithoutProjection', 'legacyPlanarPointCoupleAliases', 'invalidPlanarNodalMomentAliases', 'nullPlanarMomentAliases', 'invalidPlanarMemberTorsion', 'invalidDynamicMaterialDensity', 'negativeShellSelfWeightDensity', 'invalidShellSelfWeightDensity', 'invalidSelfWeightGroup', 'invalidSelfWeightTarget', 'scopedMemberSelfWeight', 'selfWeight', 'nonstandardPlanarSelfWeight', 'standaloneGravityToggleOff', 'nodalForces', 'forceSummaryResults',
  'malformedAuthoredLoad',
  'addedAuthoredLoadRefusal', 'legacyPlanarProjectPlane', 'emptyRigidLinkMask',
  'malformedAuthoredStructure', 'separatedPlanarEccentricConnection', 'reducedPlanarMpc', 'xyConstraintProjection',
  'uncombinedLoadCases', 'namedEnvelopeSources',
  'ssiHistory', 'linearScreenResult', 'recordedHarmonic', 'strongElasticModulusContrast', 'movingLoads', 'combinations', 'cirsocCombinations', 'seismic', 'snow', 'wind', 'timeHistorySpec',
  'groupedCombinationRules', 'crossSymbolCombinationAlternatives', 'loadPlanInCompositeCase', 'loadPlanCombinationSupplements', 'flatRoofSnowCombinations',
  'occupiedGeneratedLoadCases', 'repeatedUngroupedRuleTerms', 'emptyManualLoadAlternatives', 'retiredAutoLoadsCases',
  'repeatedCombinationRuleActions', 'superposedCombinations', 'repeatedCombinationCases', 'zeroOrOpposingCombinationFactors', 'explicitNotionalCombinationCases',
  'prototypeNamedLoadCase', 'staticCaseEffects', 'projectedSpatialLoads', 'offsetMemberLoadFrame', 'inactiveSpatialMembers',
  ...ANALYSIS_KINDS.map((k) => `analysis:${k}` as const),
] as const;
export type FeatureId = (typeof FEATURE_IDS)[number];

type Entries<T> = Array<[number, T]> | undefined;
interface Mat { id: number; rho?: unknown; fy?: number; gradeId?: string; name?: string; e?: number }
interface TensionEndSnapshot { kind?: string; connected?: string; webLines?: number; stagger?: { sMm?: number; gMm?: number } }
const staggerGiven = (st: TensionEndSnapshot['stagger']) => !!st && [st.sMm, st.gMm].every((v) => typeof v === 'number' && Number.isFinite(v) && v > 0);
interface Elem {
  id: number; type?: string; behaviour?: string; materialId: number; sectionId?: number; nodeI: number; nodeJ: number;
  releaseI?: object; releaseJ?: object;
  hingeStart?: boolean; hingeEnd?: boolean;
  semiRigid?: unknown; reinforcement?: unknown;
  tensionConnection?: { i?: TensionEndSnapshot; j?: TensionEndSnapshot };
  unbracedLength?: number;
  bracing?: { top?: readonly unknown[]; bottom?: readonly unknown[] };
  /** Set on the members of a curve drawn as one (`lib/model/curved-member.ts`). */
  arc?: { id: number; spec: ArcSpec };
  /** Insertion offsets at the two ends, global m (`model/element-3d-metadata.ts`). */
  offset?: { i?: Offset3; j?: Offset3 };
}
interface Sup {
  nodeId: number; type?: string; uplift?: boolean; angle?: number; isGlobal?: boolean; isInclined?: boolean; dofFrame?: string; dofRestraints?: unknown;
  normalX?: number; normalY?: number; normalZ?: number; curves?: unknown;
  kx?: unknown; ky?: unknown; kz?: unknown; krx?: unknown; kry?: unknown; krz?: unknown;
  dx?: unknown; dy?: unknown; dz?: unknown; dry?: unknown; drz?: unknown; drx?: unknown;
}

/** What `modelFeatures` reads: the snapshot shape, loosely, so a file from any version is read. */
type ShellSnapshot = { id?: number; materialId?: number; nodes?: number[]; curved?: boolean; offset?: Offset3 };
type FeatureLoad = { type?: unknown; data?: Record<string, unknown> };

interface FeatureSnapshotFields {
  analysisMode?: string;
  drawPlane2D?: DrawPlane;
  gapElements?: unknown[];
  nodeToSurfacePairs?: unknown[];
  upliftSupports?: unknown[];
  nodes?: Entries<{ x: number; y: number; z?: number }>;
  materials?: Entries<Mat & { alpha?: number; userDefined?: boolean }>;
  elements?: Entries<Elem>;
  sections?: Entries<{ id: number; name?: string; a?: number; shearAreas?: unknown }>;
  fiberSections?: Record<string, { materials?: Array<{ type?: string }> }>;
  supports?: Entries<Sup>;
  loads?: FeatureLoad[];
  loadCases?: Array<{
    id: number; name?: string; type?: string; spectral?: unknown; alternatives?: string; axisNamed?: boolean;
    reference?: boolean; solve?: boolean;
    group?: string; snowBasis?: 'flatRoof'; generated?: boolean; autoLoadsRetired?: true;
    includes?: ReadonlyArray<{ caseId?: number; factor: number }>; reduction?: { ratio: number }; notional?: unknown;
  }>;
  combinations?: unknown[];
  resultScopes?: { envelopes?: readonly { comboIds?: readonly number[]; caseIds?: readonly number[] }[] };
  combinationRules?: unknown[];
  solidShells?: Entries<ShellSnapshot>;
  quad9s?: Entries<ShellSnapshot>;
  curvedShells?: Entries<ShellSnapshot>;
  plates?: Entries<ShellSnapshot>;
  quads?: Entries<ShellSnapshot>;
  constraints?: Array<Record<string, unknown>>;
  connectors?: Entries<{ kShear?: number; kShearZ?: number }>;
  footings?: Entries<unknown>;
  jointDesigns?: unknown;
  groups?: Entries<{ name?: string; kind?: string; data?: unknown; members?: { nodes?: number[]; elements?: number[]; quads?: number[]; plates?: number[] } | null }>;
  regulations?: { roles?: Record<string, { adapterId?: string | null; settings?: Record<string, unknown> } | undefined> };
  dynamics?: { timeHistory?: unknown; spectra?: unknown[] };
  massSource?: unknown;
  analysis?: { selfWeight?: unknown[]; standaloneSelfWeight?: string };
  includeSelfWeight?: boolean;
  designData?: { loadBasis?: { resultsVersion?: unknown; derivation?: Array<{ key?: string }>; seismic?: unknown }; site?: { phases?: unknown[] } };
}

export interface FeatureSnapshot extends FeatureSnapshotFields {
  analysis?: FeatureSnapshotFields['analysis'] & { combinationMethod?: string };
}

export interface FeatureContext {
  plasticInput?: {
    solver: { elements: Record<string, { type: string; sectionId: number; materialId: number }> };
    sections: Record<string, unknown>;
    materials: Record<string, unknown>;
    mpOverrides?: Record<string, unknown>;
  };
  resultScopes?: Set<string>;
  storedLoads?: FeatureSnapshot['loads'];
  storedElements?: FeatureSnapshot['elements'];
  drawPlane2D?: DrawPlane;
  /** The workspace the project opens in (the file's `analysisMode`). */
  analysisMode?: string;
  /** Analyses the project's results came from, as its stamp records them; null: not recorded. */
  analysesRun?: readonly string[] | null;
  /** Analyses whose runs the stamp records; any other counts as run. Absent: `LEGACY_RECORDED_ANALYSES`. */
  analysesRecorded?: readonly string[];
}

export function applyMemberScreenEvidence(features: Set<string>, ctx: FeatureContext): void {
  const recorded = ctx.analysesRecorded ?? LEGACY_RECORDED_ANALYSES;
  const run = ctx.analysesRun;
  const possible = run == null || ['linear', 'pdelta', 'buckling'].some(kind => run.includes(kind) || !recorded.includes(kind));
  if (features.has('members') && possible) features.add('linearScreenResult');
  else features.delete('linearScreenResult');
}

interface Offset3 { x?: number; y?: number; z?: number }

const values = <T>(e: Entries<T>): T[] => (Array.isArray(e) ? e.map((x) => x?.[1]).filter((x): x is T => !!x) : []);
const nonZero = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v !== 0;
const positive = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0;
const SPRING_KEYS = ['kx', 'ky', 'kz', 'krx', 'kry', 'krz'] as const;
const SETTLEMENT_KEYS = ['dx', 'dy', 'dz', 'dry', 'drz', 'drx'] as const;

function isInclined(s: Sup): boolean {
  if (s.isInclined) return true;
  if (s.isGlobal === false || s.dofFrame === 'local') return true;
  if (nonZero(s.angle) && (s.angle as number) % 360 !== 0) return true;
  return false;
}

/** A member insertion (`offset.i` / `offset.j`) or a shell offset that moves anything. */
function offsetMoves(o: Offset3 | undefined): boolean {
  return !!o && [o.x, o.y, o.z].some(nonZero);
}

function hasRelease(r: object | undefined): boolean {
  return !!r && Object.values(r).some((v) => v === true);
}

/** Every constraint node that is a dependent ("slave") of the constraint. */
function slaveNodes(c: Record<string, unknown>): number[] {
  const out: number[] = [];
  if (typeof c.slaveNode === 'number') out.push(c.slaveNode);
  if (Array.isArray(c.slaveNodes)) for (const n of c.slaveNodes) if (typeof n === 'number') out.push(n);
  // Equal-DOF and linear MPCs name their nodes otherwise; every node they touch may be dependent.
  if (Array.isArray(c.nodes)) for (const n of c.nodes) if (typeof n === 'number') out.push(n);
  if (Array.isArray(c.terms)) for (const t of c.terms as Array<{ nodeId?: unknown }>) if (typeof t?.nodeId === 'number') out.push(t.nodeId);
  return out;
}

export const fromLoadPlan = (by: unknown): boolean => typeof by === 'string' && !!by && !/^(stair|arch):/.test(by);

function hasLoadType(load: FeatureLoad): load is FeatureLoad & { type: string } {
  return typeof load.type === 'string';
}

function featureLoads(loads: FeatureSnapshot['loads']): FeatureLoad[] {
  if (!Array.isArray(loads)) return [];
  return loads.filter(load => load != null && (hasLoadType(load) ||
    (load.data != null && typeof load.data === 'object' && !Array.isArray(load.data))));
}

export function unverifiedSeismicLoads(s: FeatureSnapshot) {
  const cases = new Set((Array.isArray(s.loadCases) ? s.loadCases : []).filter(c => c.type === 'E' && !c.spectral).map(c => c.id));
  if (cases.size === 0) return [];
  const settings = s.regulations?.roles?.seismic?.settings;
  const dialog = settings?.dialog as { seismicMethod?: { method?: string } } | undefined;
  const modalBasis = hasModalSeismicDerivation(s.designData?.loadBasis?.derivation) || dialog?.seismicMethod?.method === 'modal';
  const earlyGenerator = typeof settings?.periodSystem === 'string' && typeof settings?.regularity === 'string' &&
    typeof settings?.occupancy === 'string';
  return featureLoads(s.loads).filter(l =>
    cases.has((l.data?.caseId ?? 1) as number) && l.data?.seismicGeneration !== 'static' &&
    (l.data?.seismicGeneration === 'unverified' || fromLoadPlan(l.data?.generatedBy) || modalBasis ||
      (earlyGenerator && hasLoadType(l) && /^nodal/.test(l.type))));
}

export function loadsGeneratedWith(s: FeatureSnapshot): number {
  const basis = s.designData?.loadBasis;
  if (basis) return Number.isInteger(basis.resultsVersion) ? (basis.resultsVersion as number) : 0;
  const snow = (Array.isArray(s.loadCases) ? s.loadCases : []).some(c => c.type === 'S');
  return snow || featureLoads(s.loads).some(l => fromLoadPlan(l.data?.generatedBy)) ? 0 : Infinity;
}

export const UNVERIFIED_SEISMIC_FEATURE = 'unverifiedGeneratedSeismicLoads';

function isStandardGravityRule(rule: unknown): boolean {
  if (rule === null || typeof rule !== 'object') return false;
  const { direction, factor, elements, groupId } = rule as Partial<SelfWeightLoad>;
  return direction === GRAVITY_SELF_WEIGHT.direction && factor === GRAVITY_SELF_WEIGHT.factor
    && elements === undefined && groupId === undefined;
}

function plateAnalysisModel(s: FeatureSnapshot): PlateAnalysisModel {
  const shells = (entries: Entries<ShellSnapshot>) => new Map((entries ?? []).flatMap(([id, shell]) =>
    Array.isArray(shell?.nodes) ? [[id, { id, nodes: shell.nodes, curved: shell.curved }]] as const : []));
  const groups: NonNullable<PlateAnalysisModel['groups']> = new Map((s.groups ?? []).flatMap(([id, group]) => {
    if (!group?.data || typeof group.data !== 'object') return [];
    return [[id, { id, name: group.name, members: group.members ?? {}, data: group.data as Record<string, unknown> }]] as const;
  }));
  return {
    nodes: new Map(s.nodes),
    elements: new Map(s.elements),
    materials: s.materials && new Map(s.materials),
    plates: shells(s.plates),
    quads: shells(s.quads),
    constraints: s.constraints,
    groups,
  };
}

function geometrySupports(s: FeatureSnapshot): NonNullable<GravityModel['supports']> {
  return new Map((s.supports ?? []).flatMap(([id, support]) => support ? [[id, {
    nodeId: support.nodeId, type: isSupportType(support.type) ? support.type : undefined,
    dofRestraints: support.dofRestraints as Support['dofRestraints'], dofFrame: support.dofFrame === 'local' ? 'local' : undefined,
    isInclined: support.isInclined, uplift: support.uplift, curves: support.curves as Support['curves'],
  }]] as const : []));
}

function roofAttachmentConstraints(snapshot: FeatureSnapshot): Constraint3D[] {
  const constraints = Array.isArray(snapshot.constraints) ? snapshot.constraints : [];
  return constraints.flatMap((constraint): Constraint3D[] => {
    const { type, masterNode, slaveNode } = constraint ?? {};
    if (typeof masterNode !== 'number' || typeof slaveNode !== 'number') return [];
    if (type === 'rigidLink') {
      const { dofs } = constraint;
      if (dofs !== undefined && !Array.isArray(dofs)) return [];
      return [{ type, masterNode, slaveNode, dofs }];
    }
    if (type === 'eccentricConnection') {
      const { offsetX, offsetY, offsetZ, releases } = constraint;
      if ((offsetX !== undefined && typeof offsetX !== 'number') || (offsetY !== undefined && typeof offsetY !== 'number')
        || (offsetZ !== undefined && typeof offsetZ !== 'number') || (releases !== undefined && !Array.isArray(releases))) return [];
      return [{ type, masterNode, slaveNode, offsetX, offsetY, offsetZ, releases }];
    }
    return [];
  });
}

type FactorEvidence = { caseId?: number; factor?: number } | null;

function hasZeroOrOpposingFactors(factors: readonly FactorEvidence[]): boolean {
  const signs = new Map<number, number>();
  for (const term of factors) {
    const caseId = term?.caseId;
    const factor = term?.factor;
    if (typeof caseId !== 'number' || typeof factor !== 'number' || !Number.isFinite(factor)) continue;
    const sign = Math.sign(factor);
    if (sign === 0 || signs.get(caseId) === -sign) return true;
    signs.set(caseId, sign);
  }
  return false;
}

function takesExplicitNotionalCase(
  cases: NonNullable<FeatureSnapshot['loadCases']>,
  combinations: readonly FactorEvidence[][],
): boolean {
  const byId = new Map(cases.map(c => [c.id, c]));
  const roots = combinations.flatMap(factors => factors.flatMap(term =>
    typeof term?.caseId === 'number' && nonZero(term.factor) ? [term.caseId] : []));
  const pending = new Set(roots);
  for (const id of pending) {
    const c = byId.get(id);
    if (!c) continue;
    if (c.notional || (!isCompositeCase(c) && (c.type ?? '').toUpperCase() === 'N')) return true;
    for (const term of c.includes ?? []) {
      if (typeof term?.caseId === 'number' && nonZero(term.factor)) pending.add(term.caseId);
    }
  }
  return false;
}

function addSelfWeightFeatures(
  snapshot: FeatureSnapshot,
  materials: ReadonlyMap<number, Mat>,
  cases: NonNullable<FeatureSnapshot['loadCases']>,
  features: Set<FeatureId>,
): void {
  const rules = snapshot.analysis?.selfWeight;
  const analysis: AnalysisSettings = {
    selfWeight: Array.isArray(rules) ? rules.filter((rule): rule is SelfWeightLoad => !!rule && typeof rule === 'object') : undefined,
    standaloneSelfWeight: snapshot.analysis?.standaloneSelfWeight === 'gravity' ? 'gravity' : undefined,
  };
  const includeSelfWeight = snapshot.includeSelfWeight === true;
  const standalone = selfWeightFor({ analysis }, null, includeSelfWeight);
  const weights = analysis.standaloneSelfWeight === 'gravity'
    ? [...standalone, ...cases.flatMap(loadCase => selfWeightFor({ analysis }, loadCase, includeSelfWeight))]
    : standalone;
  if (!weights.length) return;

  const space = features.has('space3D');
  const invalidShells = (shells: Entries<ShellSnapshot>) => (space && Array.isArray(shells) ? shells : []).flatMap(entry => {
    const materialId = entry?.[1]?.materialId;
    const material = materialId === undefined ? undefined : materials.get(materialId);
    if (!material || isMaterialDensity(material.rho)) return [];
    const feature = isFiniteInputNumber(material.rho) ? 'negativeShellSelfWeightDensity' : 'invalidShellSelfWeightDensity';
    return [[entry[0], feature] as const];
  });
  const sections = new Map(values(snapshot.sections).map(section => [section.id, section]));
  const nodes = new Map(Array.isArray(snapshot.nodes) ? snapshot.nodes : []);
  const members = values(snapshot.elements).filter(el => !space || el.type === 'truss');
  const plates = invalidShells(snapshot.plates);
  const quads = invalidShells(snapshot.quads);
  const targetEntries = <E>(entries: Entries<E>) => new Map(Array.isArray(entries) ? entries.filter(entry => entry?.[1]) : []);
  const targets = {
    elements: targetEntries(snapshot.elements),
    plates: targetEntries(snapshot.plates),
    quads: targetEntries(snapshot.quads),
    groups: targetEntries(snapshot.groups),
  };
  for (const weight of weights) {
    if (!space && weight.factor === 0 && weight.elements === undefined) continue;
    const scope = resolveSelfWeightScope(targets, weight);
    if (!('members' in scope)) {
      features.add('invalidGroup' in scope ? 'invalidSelfWeightGroup' : 'invalidSelfWeightTarget');
      continue;
    }
    for (const el of members) {
      if (scope.members && !scope.members.has(el.id)) continue;
      const density = materials.get(el.materialId)?.rho;
      const area = el.sectionId === undefined ? undefined : sections.get(el.sectionId)?.a;
      if (!isMaterialDensity(density) || area === undefined) continue;
      const intensity = Math.abs(density * area * weight.factor);
      const a = nodes.get(el.nodeI), b = nodes.get(el.nodeJ);
      if (!a || !b) continue;
      if (space) {
        const end = intensity * Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)) / 2;
        if ((intensity > 0 && trussComponentBelowCutoff(intensity)) || (end > 0 && trussComponentBelowCutoff(end))) {
          features.add('smallMemberSelfWeight');
        }
      } else if (intensity > 0 && weight.direction !== 'Y'
        && !planarSelfWeightComponents(weight.direction, intensity, b.x - a.x, b.y - a.y)) {
        features.add('smallMemberSelfWeight');
      }
    }

    if (scope.members?.size && weight.factor !== 0) features.add('scopedMemberSelfWeight');
    for (const [id, feature] of plates) {
      if (scope.plates?.has(id) ?? true) features.add(feature);
    }
    for (const [id, feature] of quads) {
      if (scope.quads?.has(id) ?? true) features.add(feature);
    }
  }
}

function structureFeatureRows<T>(rows: Entries<T>, features: Set<FeatureId>): Entries<T> {
  if (rows === undefined) return undefined;
  if (!Array.isArray(rows)) {
    features.add('malformedAuthoredStructure');
    return [];
  }
  return rows.filter(entry => {
    const valid = Array.isArray(entry) && entry.length === 2 && isFiniteInputNumber(entry[0])
      && entry[1] !== null && typeof entry[1] === 'object' && !Array.isArray(entry[1]);
    if (!valid) features.add('malformedAuthoredStructure');
    return valid;
  });
}

function addAuthoredStructureFeatures(s: FeatureSnapshot, features: Set<FeatureId>, stampPlane?: DrawPlane): void {
  try {
    const constraints = migrateModelConstraints(s.constraints);
    if (s.combinations !== undefined) requireCombinationInput(s.combinations);
    if (features.has('plane2D')) {
      if (s.elements?.length && s.drawPlane2D === undefined && storedProjectPlane(s, constraints) !== 'xy') {
        features.add('legacyPlanarProjectPlane');
      }
      const plane = stampPlane ?? s.drawPlane2D;
      for (const plausible of isDrawPlane(plane) ? [plane] : DRAW_PLANES) {
        const remapped = constraintsInXZ(plausible, constraints);
        if (plausible === 'xy' && constraints.some(dependsOnXYConstraintAxes)) features.add('xyConstraintProjection');
        if (remapped.some(c => c.type === 'eccentricConnection' && classifyEccentricNormalOffset(c) === 'separated')) {
          features.add('separatedPlanarEccentricConnection');
        }
        if (remapped.some(hasReducedPlanarMpc)) features.add('reducedPlanarMpc');
      }
    }
    requireStructureInput({
      nodes: s.nodes ?? [], elements: s.elements ?? [], supports: s.supports ?? [],
      materials: s.materials ?? [], sections: s.sections ?? [], connectors: s.connectors, analysis: s.analysis,
    }, { storedSupportKeys: true });
  } catch (error) {
    if (!(error instanceof ModelInputError)) throw error;
    features.add('malformedAuthoredStructure');
  }
}

const lineComponents = ['qXI', 'qXJ', 'qYI', 'qYJ', 'qZI', 'qZJ'];

function hasOpposedGeneratedLines(cases: NonNullable<FeatureSnapshot['loadCases']>, loads: FeatureSnapshot['loads']): boolean {
  const byId = new Map(cases.map(loadCase => [loadCase.id, loadCase]));
  const signsByCase = new Map<number, Map<string, number>>();
  for (const { type, data } of Array.isArray(loads) ? loads : []) {
    if (type !== 'distributed3d' || !data || (!data.generatedBy && data.fromDef === undefined)) continue;
    const id = typeof data.caseId === 'number' ? data.caseId : 1;
    const ratio = caseReductionRatio(byId.get(id) ?? {});
    if (!Number.isFinite(ratio) || ratio === 0) continue;
    const signs = signsByCase.get(id) ?? new Map<string, number>();
    signsByCase.set(id, signs);
    for (const component of lineComponents) {
      const q = data[component];
      if (typeof q !== 'number' || !Number.isFinite(q) || q * ratio === 0) continue;
      const key = `${data.elementId}:${data.frame ?? 'local'}:${component}`;
      const sign = Math.sign(q) === Math.sign(ratio) ? 1 : -1;
      const previous = signs.get(key);
      if (previous === -sign) return true;
      signs.set(key, sign);
    }
  }
  if (!signsByCase.size) return false;
  const { order, looped } = caseOrder(cases);
  for (const id of order) {
    if (looped.has(id)) continue;
    const includes = byId.get(id)?.includes;
    const factors = netFactors((Array.isArray(includes) ? includes : []).filter(term => term?.caseId !== undefined && byId.has(term.caseId)));
    const signs = signsByCase.get(id) ?? new Map<string, number>();
    for (const [source, factor] of factors) {
      if (factor === 0n) continue;
      for (const [key, from] of signsByCase.get(source) ?? []) {
        const sign = factor > 0n ? from : -from;
        if (signs.get(key) === -sign) return true;
        signs.set(key, sign);
      }
    }
    if (signs.size) signsByCase.set(id, signs);
  }
  return false;
}

function netFactors(terms: ReadonlyArray<{ caseId?: number; factor: number } | null | undefined>): Map<number, bigint> {
  const net = new Map<number, bigint>();
  for (const term of terms) {
    if (term?.caseId === undefined || !Number.isFinite(term.factor)) continue;
    net.set(term.caseId, (net.get(term.caseId) ?? 0n) + dyadicInteger(term.factor));
  }
  return net;
}

const FACTOR_OVERFLOW = dyadicInteger(Number.MAX_VALUE) + dyadicInteger(2 ** 970);

function finiteNonzero(net: bigint | undefined): boolean {
  return net !== undefined && net !== 0n && (net < 0n ? -net : net) < FACTOR_OVERFLOW;
}

/** The features of one saved model. */
export function modelFeatures(s: FeatureSnapshot, ctx: FeatureContext = {}): Set<FeatureId> {
  const f = new Set<FeatureId>();
  try {
    requireStoredProjectInput(s);
  } catch (error) {
    if (!(error instanceof ModelInputError)) throw error;
    f.add('invalidStoredProjectInput');
  }
  s = {
    ...s,
    nodes: structureFeatureRows(s.nodes, f),
    elements: structureFeatureRows(s.elements, f),
    supports: structureFeatureRows(s.supports, f),
    materials: structureFeatureRows(s.materials, f),
    sections: structureFeatureRows(s.sections, f),
    connectors: structureFeatureRows(s.connectors, f),
  };
  const mode = ctx.analysisMode ?? s.analysisMode ?? '2d';
  if (ctx.analysesRun == null || ctx.analysesRun.some(k => k !== 'modal' && k !== 'buckling')) f.add('forceSummaryResults');
  if (mode === 'edu') {
    f.add('educationWorkspace');
    const usedSections = new Set(values(s.elements).map(e => e.sectionId));
    const profile = values(s.sections).some(section => usedSections.has(section.id) && section.name && section.name !== 'IPN 300' && profileByName(section.name));
    if (profile || values(s.supports).some(sup => sup.type === 'guidedX' || sup.type === 'guidedZ')) f.add('educationProfileOrGuide');
  }
  f.add(is3DWorkspace(mode) ? 'space3D' : 'plane2D');

  const materials = new Map(values(s.materials).map((m) => [m.id, m]));
  const elements = values(s.elements);
  const familyOf = (id: number) => materialFamilyOf(materials.get(id) as never, catalogueGradeFamily).family;

  const roles = s.regulations?.roles ?? {};
  const steelCode = roles.steel?.adapterId ?? null;
  const concreteCode = roles.concrete?.adapterId ?? null;
  const loadsCode = roles.loads?.adapterId ?? null;

  const released = new Set<number>();
  const sheared = new Set(values(s.sections).filter((x) => x.shearAreas != null).map((x) => x.id));
  const fiberSections = new Set(Object.entries(s.fiberSections ?? {})
    .filter(([, section]) => (section.materials?.length ?? 0) > 0).map(([id]) => id));
  const hognestadSections = new Set(Object.entries(s.fiberSections ?? {})
    .filter(([, section]) => section.materials?.some((material) => material.type === 'concrete_hognestad'))
    .map(([id]) => id));
  if (elements.length) f.add('members');
  if (elements.some((e) => e.type === 'cable' || e.behaviour === 'cable')) f.add('cableMembers');
  if (elements.some((e) => e.type === 'gap' || e.type === 'contact' || e.behaviour === 'tensionOnly' || e.behaviour === 'compressionOnly')
    || s.gapElements?.length || s.nodeToSurfacePairs?.length || s.upliftSupports?.length) f.add('contactElements');
  let steel = 0, concrete = 0, steelWithoutConnection = 0, steelDeclaredLb = 0, steelChainEnd = 0;
  const plastic = ctx.plasticInput;
  if (plastic && Object.values(plastic.solver.elements).some(e =>
    e.type === 'frame' && Object.hasOwn(plastic.sections, e.sectionId)
    && !Object.hasOwn(plastic.mpOverrides ?? {}, e.sectionId) && !Object.hasOwn(plastic.materials, e.materialId))) {
    f.add('missingDerivedPlasticMaterial');
  }
  const sectionMaterials = new Map<number, string>();
  for (const e of elements) {
    if (e.sectionId !== undefined) {
      const material = materials.get(e.materialId);
      if ((e.type === 'frame' || e.type === 'truss') && material && material.fy !== undefined &&
          (!Number.isFinite(material.fy) || material.fy <= 0)) f.add('invalidDeclaredPlasticStrength');
      const strength = material ? `fy:${material.fy ?? DEFAULT_FY}` : `unknown:${e.materialId}`;
      if (sectionMaterials.has(e.sectionId) && sectionMaterials.get(e.sectionId) !== strength) f.add('sharedSectionMaterials');
      sectionMaterials.set(e.sectionId, strength);
    }
    if (e.type === 'truss' || e.type === 'cable') f.add('trussMembers');
    else if (e.type === 'frame') f.add('frameMembers');
    if (hasRelease(e.releaseI) || hasRelease(e.releaseJ) || e.semiRigid) { f.add('hinges'); if (e.type !== 'truss') released.add(e.id); }
    if (e.type !== 'truss' && e.sectionId !== undefined && sheared.has(e.sectionId)) f.add('shearAreas');
    if (e.type !== 'truss' && e.type !== 'cable' && e.sectionId !== undefined && fiberSections.has(String(e.sectionId))) f.add('fiberMembers');
    if (e.type !== 'truss' && e.type !== 'cable' && e.sectionId !== undefined && hognestadSections.has(String(e.sectionId))) f.add('hognestadFiberMembers');
    if (e.arc) f.add('arcMembers');
    if (offsetMoves(e.offset?.i) || offsetMoves(e.offset?.j)) f.add('eccentricities');
    const fam = familyOf(e.materialId);
    if (fam === 'timber' || fam === 'aluminium') f.add('timberOrAluminiumMembers');
    if (fam === 'steel') {
      steel++;
      if (!e.tensionConnection?.i || !e.tensionConnection?.j) steelWithoutConnection++;
      if ((e.unbracedLength ?? 0) > 0 || e.bracing?.top?.length || e.bracing?.bottom?.length) steelDeclaredLb++;
      if ([e.tensionConnection?.i, e.tensionConnection?.j].some((c) => c?.kind === 'bolted' && (staggerGiven(c.stagger) || (c.connected === 'all' && c.webLines === 0)))) steelChainEnd++;
    } else if (fam === 'concrete' || e.reinforcement) {
      concrete++;
    }
  }
  if (steel) {
    f.add('steelMembers');
    const cirsoc301 = steelCode === null || steelCode.startsWith('cirsoc301');
    if (cirsoc301) {
      f.add('steelCirsoc301');
      if (steelWithoutConnection) f.add('steelTensionWithoutConnection');
      if (steelDeclaredLb) f.add('steelDeclaredUnbracedLength');
      if (steelChainEnd) f.add('steelStaggeredOrUnboltedWebEnd');
    }
  }
  if (concrete) {
    f.add('concreteMembers');
    if (concreteCode === null || concreteCode.startsWith('cirsoc')) f.add('cirsoc201');
    if (concreteCode === 'aci-aisc') f.add('aci318');
  }
  if (values(s.footings).length) f.add('footings');
  const jd = s.jointDesigns;
  if (jd && (Array.isArray(jd) ? jd.length : typeof jd === 'object' && Object.keys(jd as object).length)) f.add('jointDesigns');

  const quads = values(s.quads);
  const shellMaterials = (entries: Entries<ShellSnapshot>) => new Map(
    (Array.isArray(entries) ? entries : []).flatMap(entry => entry?.[1] ? [[entry[0], entry[1].materialId] as const] : []),
  );
  const quadMaterials = shellMaterials(s.quads);
  const plateMaterials = shellMaterials(s.plates);
  const massCarriers = [...elements, ...quads, ...values(s.plates), ...values(s.quad9s), ...values(s.solidShells), ...values(s.curvedShells)];
  if (massCarriers.length) f.add('massCarryingElements');
  let minElasticModulus = Infinity;
  let maxElasticModulus = 0;
  for (const carrier of massCarriers) {
    const modulus = carrier.materialId === undefined ? undefined : materials.get(carrier.materialId)?.e;
    if (typeof modulus !== 'number' || !Number.isFinite(modulus) || modulus <= 0) continue;
    minElasticModulus = Math.min(minElasticModulus, modulus);
    maxElasticModulus = Math.max(maxElasticModulus, modulus);
  }
  if (maxElasticModulus / minElasticModulus >= 1e3) f.add('strongElasticModulusContrast');
  if (massCarriers.some(carrier => {
    if (typeof carrier?.materialId !== 'number') return false;
    const rho = materials.get(carrier.materialId)?.rho;
    return !isFiniteInputNumber(rho) || rho < 0;
  })) f.add('invalidDynamicMaterialDensity');
  if (quads.length || values(s.plates).length || values(s.solidShells).length) f.add('shells');
  if (mode !== 'pro' && (quads.length || values(s.plates).length)) f.add('shellsInBasic');
  const physicalPlates = new Set((Array.isArray(s.groups) ? s.groups : []).flatMap(entry =>
    plateSurfaceOf({ data: entry?.[1]?.data as Record<string, unknown> }) ? [entry[0]] : []));
  if (physicalPlates.size) {
    f.add('physicalPlateDefinitions');
    for (const group of values(s.groups)) {
      if (group?.kind !== 'floorLoad') continue;
      const data = group.data as { distribution?: string; target?: { by?: string; groupId?: number } } | undefined;
      if (data?.distribution === 'slab' && data.target?.by === 'group'
        && typeof data.target.groupId === 'number' && physicalPlates.has(data.target.groupId)) {
        f.add('wholeSlabLoadDefinitions');
      }
    }
  }
  if (f.has('space3D') && (f.has('shells') || s.groups?.length)) {
    const plates = plateAnalysisModel(s);
    const editedQuads = new Set((s.quads ?? []).filter(([, shell]) => shell?.curved || shell?.offset !== undefined).map(([id]) => id));
    const editedTriangles = new Set((s.plates ?? []).filter(([, shell]) => shell?.offset !== undefined).map(([id]) => id));
    for (const group of plates.groups?.values() ?? []) {
      const surface = plateSurfaceOf(group);
      if (surface && (surface.arcMids?.length || group.members.quads?.some(id => editedQuads.has(id))
        || group.members.plates?.some(id => editedTriangles.has(id)))) {
        f.add('physicalPlateRemesh');
        break;
      }
    }
    const issue = plateAnalysisIssue(plates);
    if (issue && issue.kind !== 'unmeshed') f.add('plateAnalysisIssue');
    if (issue?.kind === 'wallSlab' && 'contact' in issue.joint) f.add('wallSlabInteriorContact');
  }
  if (quads.some((q) => q?.curved)) f.add('curvedShells');
  if ([...quads, ...values(s.plates)].some((q) => offsetMoves(q?.offset))) f.add('eccentricities');

  const supports = values(s.supports);
  if (supports.some(sp => isSupportType(sp.type) && sp.type.startsWith('roller'))) f.add('rollerSupports');
  if (supports.some(sp => sp.dofRestraints && isSupportType(sp.type) && sp.type !== 'custom3d')) f.add('namedSupportRestraintMasks');
  if (supports.some(isBareCustom3D)) f.add('bareCustom3D');
  if (supports.some(sp => sp.isGlobal === false && !sp.dofRestraints && isPlaneRoller(sp.type))) f.add('localPlaneRoller');
  if (supports.some(isBareRollerZ)) f.add('bareRollerZ');
  if (supports.some(sp => !isSupportType(sp.type))) f.add('unknownSupportType');
  if (supports.some((s) => s.uplift)) f.add('contactElements');
  const supportedNodes = new Map<number, number>();
  for (const sp of supports) {
    supportedNodes.set(sp.nodeId, (supportedNodes.get(sp.nodeId) ?? 0) + 1);
    if (isInclined(sp)) f.add('inclinedSupports');
    if (sp.type === 'spring' || sp.type === 'spring3d' || sp.curves || SPRING_KEYS.some((k) => positive(sp[k]))) f.add('springs');
    if (SETTLEMENT_KEYS.some((k) => nonZero(sp[k]))) {
      f.add('settlements');
      if (sp.dofRestraints) f.add('settledMaskedSupports');
    }
  }
  if ([...supportedNodes.values()].some((n) => n > 1)) f.add('multipleSupportsOnNode');

  const emptyRigidLink = (c: Record<string, unknown>) =>
    c?.type === 'rigidLink' && Array.isArray(c.dofs) && c.dofs.length === 0;
  const constraints = Array.isArray(s.constraints) ? s.constraints : [];
  if (constraints.some(emptyRigidLink)) f.add('emptyRigidLinkMask');
  if (constraints.length) f.add('constraints');
  if (constraints.some((c) => c && slaveNodes(c).some((n) => supportedNodes.has(n)))) f.add('constraintOnSupportedNode');

  const connectors = values(s.connectors);
  if (connectors.length) f.add('connectors');
  if (f.has('trussMembers') && !f.has('contactElements') && !constraints.length && !connectors.length
    && !f.has('shells') && !f.has('arcMembers') && !s.quad9s?.length && !s.curvedShells?.length) {
    const incident = new Map<number, number>();
    for (const { nodeI, nodeJ } of elements) {
      for (const node of [nodeI, nodeJ]) incident.set(node, (incident.get(node) ?? 0) + 1);
    }
    if (elements.some(e => (e.type === 'truss' || e.type === 'cable')
      && [e.nodeI, e.nodeJ].some(node => incident.get(node) === 1 && !supportedNodes.has(node)))) {
      f.add('unrestrainedAxialTip');
    }
  }
  if (connectors.some((c) => positive(c.kShear) || positive(c.kShearZ))) f.add('connectorsWithShear');

  if (f.has('space3D') && elements.some(e => e.behaviour === 'inactive')) f.add('inactiveSpatialMembers');
  const elementById = new Map(elements.map(e => [e.id, e]));
  const nodeById = new Map(Array.isArray(s.nodes) ? s.nodes : []);
  const axialMembers = new Set(elements.filter((e) => e.type === 'truss' || e.type === 'cable').map((e) => e.id));
  const cases = Array.isArray(s.loadCases) ? s.loadCases : [];
  if (globalAxes() && cases.some(c => c.axisNamed === true)) f.add(GLOBAL_AXES_EVIDENCE);
  if (cases.some((c) => c.alternatives?.startsWith('move:'))) f.add('movingLoads');
  if (s.includeSelfWeight || s.analysis?.selfWeight?.length) f.add('selfWeight');
  addSelfWeightFeatures(s, materials, cases, f);
  if (s.analysis?.standaloneSelfWeight === 'gravity' && s.includeSelfWeight !== true &&
      (elements.length || quads.length || values(s.plates).length)) {
    f.add('standaloneGravityToggleOff');
  }
  const weightRules = s.analysis?.selfWeight;
  if (f.has('plane2D') && elements.length && Array.isArray(weightRules) &&
      (weightRules.length > 1 || weightRules.some(rule => !isStandardGravityRule(rule)))) {
    f.add('nonstandardPlanarSelfWeight');
  }
  if (f.has('space3D') && cases.some(c => c.includes?.some(term => nonZero(term.factor)) || (c.reduction && c.reduction.ratio !== 1))) {
    f.add('staticCaseEffects');
  }
  const caseType = new Map(cases.map((c) => [c.id, c.type]));
  const loadBasis = s.designData?.loadBasis;
  const loadNoteKeys = new Set(Array.isArray(loadBasis?.derivation) ? loadBasis.derivation.map(n => n?.key) : []);
  const gravityMode = (roles.loads?.settings?.dialog as { gravityMode?: unknown } | undefined)?.gravityMode;
  let memberGravity = false;
  let shellGravity = false;
  const typedCompositeCaseIds = new Set(cases.filter(c => symbolOfType(c.type) && isCompositeCase(c)).map(c => c.id));
  let loadPlanInCompositeCase = false;
  let generatedSeismic = !!loadBasis?.seismic || loadNoteKeys.has('loadPlan.derivation.seismic');
  if (values(ctx.storedElements ?? s.elements).some(member => {
    if (member.type !== 'frame') return false;
    const { hingeStart, hingeEnd, releaseI, releaseJ } = member;
    return (hingeStart === true && (releaseI as { mz?: boolean })?.mz === true)
      || (hingeEnd === true && (releaseJ as { mz?: boolean })?.mz === true);
  })) {
    f.add('duplicateFixtureEndRelease');
  }
  const rawStoredLoads = ctx.storedLoads === undefined ? s.loads : ctx.storedLoads;
  const basicProjection = f.has('plane2D');
  if (hasMalformedAuthoredLoad(s.loads, basicProjection) ||
      (rawStoredLoads !== s.loads && hasMalformedAuthoredLoad(rawStoredLoads, basicProjection))) {
    f.add('malformedAuthoredLoad');
  }
  if (hasAddedAuthoredLoadRefusal(s.loads, basicProjection) ||
      (rawStoredLoads !== s.loads && hasAddedAuthoredLoadRefusal(rawStoredLoads, basicProjection))) {
    f.add('addedAuthoredLoadRefusal');
  }
  const loads = featureLoads(s.loads);
  const storedLoads = rawStoredLoads === s.loads ? loads : featureLoads(rawStoredLoads);
  const refusal = modelAliasRefusalFeature({
    nodes: values(s.nodes),
    elements,
    supports,
    loads: storedLoads.filter(hasLoadType),
    plates: s.plates,
    quads: s.quads,
  }, ctx.analysisMode ?? s.analysisMode);
  if (refusal) f.add(refusal);
  if (storedLoads.some(l => l.type === 'pointOnElement' && l.data &&
      (nonZero(l.data.mz) || planarPointMoment(l.data) === null))) {
    f.add('legacyPlanarPointCoupleAliases');
  }
  const planarLoadInputs = storedLoads === loads ? loads : [...storedLoads, ...loads];
  addAuthoredStructureFeatures(s, f, ctx.drawPlane2D);
  for (const { type, data } of planarLoadInputs) {
    if (type !== 'pointOnElement' && type !== 'nodal') continue;
    if (data?.my === null || data?.mz === null) f.add('nullPlanarMomentAliases');
    if (type === 'pointOnElement' && invalidPlanarPointTorsion(data?.mx)) f.add('invalidPlanarMemberTorsion');
  }
  const pressureSigns = new Map<string, number>();
  const notePressureSign = (source: string, q: number) => {
    const sign = Math.sign(q);
    if (!sign) return;
    if (pressureSigns.get(source) === -sign) f.add('opposedShellPressures');
    pressureSigns.set(source, sign);
  };
  const thermalCases = new Map<string, Set<number>>();
  const noteThermal = (feature: 'assumedThermalFamily' | 'nonpositiveThermalCoefficient', id: number) => {
    f.add(feature);
    if (!ctx.resultScopes) return;
    const ids = thermalCases.get(feature) ?? new Set<number>();
    ids.add(id);
    thermalCases.set(feature, ids);
  };
  for (const l of loads) {
    const t = hasLoadType(l) ? l.type : '';
    const d = l.data ?? {};
    if ((t === 'pointOnElement3d' || (t === 'pointOnElement' && f.has('space3D')))
      && typeof d.a === 'number' && d.a > 0) {
      const member = elementById.get(d.elementId as number);
      const i = member && nodeById.get(member.nodeI), j = member && nodeById.get(member.nodeJ);
      const length = i && j ? Math.hypot(j.x - i.x, j.y - i.y, (j.z ?? 0) - (i.z ?? 0)) : undefined;
      if (d.a <= POINT_END_TOL || length === undefined || (d.a < length && d.a >= length - POINT_END_TOL)
        || offsetMoves(member?.offset?.i) || offsetMoves(member?.offset?.j)) {
        f.add('nearEndSpatialPointLoads');
      }
    }
    if (t === 'prestress3d') f.add('prestressMemberLoads');
    if (f.has('plane2D') && (t === 'distributed' || t === 'pointOnElement')
      && d.isGlobal === true && (d.angle === undefined || (typeof d.angle === 'number' && d.angle % 90 === 0))) {
      f.add('planarGlobalAxisMemberLoads');
    }
    if (f.has('plane2D') && (t === 'distributed' || t === 'pointOnElement')
      && typeof d.angle === 'number' && d.angle !== 0 && d.angle % 90 === 0) {
      f.add('planarQuarterTurnMemberLoads');
    }
    if (f.has('plane2D') && elements.length > 0 && ['nodal3d', 'distributed3d', 'pointOnElement3d', 'surface3d'].includes(t)) {
      f.add('projectedSpatialLoads');
    }
    if (f.has('space3D') && (t === 'distributed3d' || t === 'pointOnElement3d') && (d.frame === undefined || d.frame === 'local')) {
      const offset = elementById.get(d.elementId as number)?.offset;
      if (offsetMoves(offset?.i) || offsetMoves(offset?.j)) f.add('offsetMemberLoadFrame');
    }
    if (/^nodal/.test(t) && ['fx', 'fy', 'fz'].some((key) => typeof d[key] === 'number' && d[key] !== 0)) f.add('nodalForces');
    if (/^nodal/.test(t) && ['mx', 'my', 'mz'].some((key) => typeof d[key] === 'number' && d[key] !== 0)) f.add('nodalMoments');
    if (/^(distributed|axialDistributed|pointOnElement|thermal)/.test(t)) {
      f.add('memberLoads');
      if (axialMembers.has(d.elementId as number)) f.add('trussMemberLoads');
    }
    if (t.startsWith('distributed')) {
      f.add('distributedMemberLoads');
      if ((d.generatedBy || d.fromDef !== undefined) &&
        [d.qI, d.qJ, d.qXI, d.qXJ, d.qYI, d.qYJ, d.qZI, d.qZJ]
          .some(q => typeof q === 'number' && q !== 0 && Math.abs(q) <= PLANAR_LINE_COMPONENT_CUTOFF)) {
        f.add('smallGeneratedLineLoads');
      }
      if ([d.qI, d.qJ, d.qXI, d.qXJ, d.qYI, d.qYJ, d.qZI, d.qZJ]
        .some(q => typeof q === 'number' && q !== 0 && Math.abs(q) < 1e-12)) f.add('tinyDistributedLoads');
    }
    const fixedLoadFrame = d.frame === 'global' || d.frame === 'projected';
    if (t === 'distributed3d' && (nonZero(d.qXI) || nonZero(d.qXJ)
        || (fixedLoadFrame && [d.qYI, d.qYJ, d.qZI, d.qZJ].some(nonZero)))) {
      f.add('spatialDistributedLoadOrientation');
    }
    if (t === 'nodal' && planarNodalMoment(d) === null) f.add('invalidPlanarNodalMomentAliases');
    if (t === 'pointOnElement') {
      if (planarPointMoment(d) === null) f.add('legacyPlanarPointCoupleAliases');
      const e = elementById.get(d.elementId as number);
      const i = e && nodeById.get(e.nodeI), j = e && nodeById.get(e.nodeJ);
      if (i && j && (i.z ?? 0) !== (j.z ?? 0) && planarPointProjectionTooShort(j.x - i.x, j.y - i.y)) {
        const moment = planarPointMomentWithoutProjection(d, d.a);
        if (moment === null) f.add('unplaceablePlanarPointLoads');
        else if (moment !== 0) f.add('planarStartCoupleWithoutProjection');
      }
    }
    const partialDistributed = t.startsWith('distributed') && (positive(d.a) || d.b !== undefined);
    if (partialDistributed) f.add('partialDistributedMemberLoads');
    if (t.startsWith('pointOnElement') || partialDistributed) f.add('pointOrPartialMemberLoads');
    if ((t === 'thermal' || t === 'thermalQuad3d') && (d.dtUniform || d.dtGradient || d.dtGradientY)) {
      const materialId = t === 'thermal' ? elementById.get(d.elementId as number)?.materialId
        : (d.on === 'plate' ? plateMaterials : quadMaterials).get(d.quadId as number);
      const material = materialId === undefined ? undefined : materials.get(materialId);
      const alpha = material?.alpha;
      if (material && alpha === undefined && thermalAlphaOf(material) === undefined && thermalAlphaOf({ ...material, userDefined: false }) !== undefined) {
        noteThermal('assumedThermalFamily', (d.caseId ?? 1) as number);
      }
      if (alpha !== undefined) {
        if (materialId === 1 && isValidThermalAlpha(alpha)) f.add('heatedFirstMaterialWithCoefficient');
        if (!isValidThermalAlpha(alpha)) f.add('invalidThermalCoefficient');
        else if (alpha <= 0) noteThermal('nonpositiveThermalCoefficient', (d.caseId ?? 1) as number);
      }
    }
    if (t === 'thermal') f.add('memberThermalLoads');
    if (t === 'thermalQuad3d') f.add('shellThermalLoads');
    if (t === 'displacement3d' && SETTLEMENT_KEYS.some((k) => !!d[k])) f.add('caseDisplacements');
    if (t === 'thermal' && released.has(d.elementId as number)) f.add('thermalAtRelease');
    if (/edge/i.test(t)) f.add('shellEdgeLoads');
    const dead = caseType.get(d.caseId as number) === 'D' || d.caseId === undefined;
    if ((t === 'surface3d' || d.fromDef !== undefined) && dead) f.add('areaDeadLoads');
    if (t === 'surface3d' && typeof d.q === 'number') {
      notePressureSign(`cell:${d.caseId ?? 1}:${d.on ?? 'quad'}:${d.quadId}`, d.q);
    }
    if (fromLoadPlan(d.generatedBy)) {
      f.add('generatedLoads');
      if (typedCompositeCaseIds.has(d.caseId as number)) loadPlanInCompositeCase = true;
      const type = caseType.get(d.caseId as number) ?? '';
      if (['W', 'Wa'].includes(type)) f.add('generatedWindLoads');
      if (type === 'E') generatedSeismic = true;
      if (['D', 'L', 'Lr'].includes(type)) {
        if (t === 'surface3d') shellGravity = true;
        if (t === 'distributed3d' || t === 'distributed') memberGravity = true;
      }
    }
  }
  if (ctx.resultScopes && thermalCases.size) {
    const composite = (c: typeof cases[number]) => c.includes?.length || c.notional || c.reduction;
    const compositeIds = new Set(cases.filter(composite).map(c => c.id));
    for (const [feature, ids] of thermalCases) {
      for (const id of ids) {
        const source = cases.find(c => c.id === id);
        if (source && (source.spectral || composite(source))) continue;
        ctx.resultScopes.add(feature + ':case[' + id + ']');
        if (!compositeIds.size && !source?.reference && source?.solve !== false) {
          ctx.resultScopes.add(feature + ':base');
        }
        for (const value of Array.isArray(s.combinations) ? s.combinations : []) {
          const combo = value as { id?: number; factors?: { caseId: number; factor: number }[] };
          if (!Array.isArray(combo?.factors) || combo.factors.some(row => row?.factor !== 0 && compositeIds.has(row?.caseId))) continue;
          const terms = combo.factors.filter(row => row?.caseId === id);
          if (terms.every(row => Number.isFinite(row.factor)) && finiteNonzero(netFactors(terms).get(id))) ctx.resultScopes.add(feature + ':combo[' + combo.id + ']');
        }
      }
    }
  }
  if (hasOpposedGeneratedLines(cases, loads)) f.add('opposedGeneratedLineLoads');
  if (s.designData?.site?.phases?.length) {
    f.add('stagedConstruction');
    f.add('pathAnalysis');
  }
  if (loadBasis) f.add('generatedLoads');
  if (generatedSeismic) {
    f.add('generatedSeismicLoads');
    if (f.has('space3D') && elements.length) {
      const geometry = plateAnalysisModel(s);
      const seismic = seismicRegenerationGeometry({
        nodes: new Map([...geometry.nodes].map(([id, node]) => [id, { id, ...node }])),
        elements: new Map(elements.map(element => [element.id, {
          id: element.id, nodeI: element.nodeI, nodeJ: element.nodeJ, type: element.type,
          offset: offsetMoves(element.offset?.i) || offsetMoves(element.offset?.j)
            ? element.offset as MemberOffset
            : undefined,
        }])),
        supports: geometrySupports(s),
        quads: geometry.quads,
        plates: geometry.plates,
        constraints: (s.constraints ?? []).flatMap(constraint => constraint?.type === 'diaphragm'
          && typeof constraint.masterNode === 'number' && Array.isArray(constraint.slaveNodes)
          ? [{ type: 'diaphragm', masterNode: constraint.masterNode, slaveNodes: constraint.slaveNodes,
            plane: typeof constraint.plane === 'string' ? constraint.plane : undefined }]
          : []),
      });
      if (seismic.connectedBraceCrossing) f.add('connectedSeismicBraceCrossing');
      if (seismic.crossedColumn) f.add('crossedSeismicColumn');
      if (seismic.supportedGable) f.add('supportedSeismicGable');
    }
  }
  if (unverifiedSeismicLoads(s).length > 0) f.add(UNVERIFIED_SEISMIC_FEATURE);
  const hasShellGravity = shellGravity || ['shellLevel', 'slopedShells', 'partlyUnderShells'].some(kind => loadNoteKeys.has(`loadPlan.gravity.${kind}`));
  if (hasShellGravity || (gravityMode === 'panels' && memberGravity && quads.length > 0)) f.add('generatedPanelGravityShells');
  const inferredPanelMode = hasShellGravity || loadNoteKeys.has('loadPlan.gravity.panels') || loadNoteKeys.has('loadPlan.gravity.width');
  if (gravityMode !== 'width' && (hasShellGravity || (memberGravity && (gravityMode === 'panels' || inferredPanelMode)))) f.add('generatedPanelGravity');
  const widthMode = gravityMode === 'width' || (gravityMode !== 'panels' && !inferredPanelMode);
  if (!widthMode && f.has('generatedPanelGravityShells') && quads.length && elements.length) {
    const geometry = plateAnalysisModel(s);
    if (hasBoundedRafterGap({
      nodes: new Map([...geometry.nodes].map(([id, node]) => [id, { id, ...node }])),
      elements: new Map(elements.map(element => [element.id, {
        id: element.id, nodeI: element.nodeI, nodeJ: element.nodeJ, type: element.type === 'truss' ? 'truss' : 'frame',
      }])),
      quads: new Map([...geometry.quads ?? []].map(([id, shell]) => [id, { id, nodes: [...shell.nodes] }])),
      supports: geometrySupports(s), constraints: roofAttachmentConstraints(s),
    })) f.add('roofShellFrameLinks');
  }
  if (widthMode && (memberGravity || generatedSeismic)) f.add('generatedWidthGravity');
  const floorDefs = values(s.groups).filter(g => g?.kind === 'floorLoad');
  if (floorDefs.length) f.add('areaDeadLoads');
  for (const g of floorDefs) {
    const data = g.data as { target?: { by?: string; groupId?: number }; distribution?: string; q?: number; caseId?: number } | undefined;
    if (!data) continue;
    if (data.target?.by === 'zone' && data.distribution !== 'slab') f.add('memberFloorZones');
    if (data.distribution === 'slab' && data.target?.by === 'group' && typeof data.q === 'number') {
      notePressureSign(`group:${data.caseId}:${data.target.groupId}`, data.q);
    }
  }
  if (values(s.groups).some((g) => g?.kind === 'generated')) f.add('generatedStructures');

  const types = new Set(cases.map((c) => c.type));
  if (types.has('E') || cases.some((c) => c.spectral) || s.massSource) f.add('seismic');
  if (types.has('S')) f.add('snow');
  if (types.has('W') || types.has('Wa')) f.add('wind');
  if (Array.isArray(s.resultScopes?.envelopes) && s.resultScopes.envelopes.some(env =>
    (env?.comboIds?.length ?? 0) + (env?.caseIds?.length ?? 0) > 0)) f.add('namedEnvelopeSources');
  if (cases.length && (s.combinations === undefined || (Array.isArray(s.combinations) && !s.combinations.length))) f.add('uncombinedLoadCases');
  const combos = (Array.isArray(s.combinations) && s.combinations.length > 0) || (Array.isArray(s.combinationRules) && s.combinationRules.length > 0);
  if (loadPlanInCompositeCase) f.add('loadPlanInCompositeCase');
  if (cases.some(c => c.autoLoadsRetired === true)) f.add('retiredAutoLoadsCases');
  if (combos || cases.some(isCompositeCase)) {
    if ([...symbolsByAlternativeSet(cases).values()].some(symbols => symbols.size > 1)) f.add('crossSymbolCombinationAlternatives');
    if (cases.some(c => c.snowBasis === 'flatRoof' && symbolOfCase(c) === 'S')) f.add('flatRoofSnowCombinations');
    if (f.has('generatedLoads') && (cases.filter(c => symbolOfCase(c) === 'Lr').length > 1 ||
        cases.some(c => c.alternatives && ['L', 'T'].includes(symbolOfCase(c) ?? '')))) {
      f.add('loadPlanCombinationSupplements');
    }
  }
  if (combos) {
    f.add('combinations');
    const occupiedCaseIds = new Set((Array.isArray(storedLoads) ? storedLoads : []).map(l => l.data?.caseId ?? 1));
    if (cases.some(c => c.generated && symbolOfCase(c) && occupiedCaseIds.has(c.id))) f.add('occupiedGeneratedLoadCases');
    if (f.has('generatedLoads')) {
      const weightedCaseIds = new Set((Array.isArray(weightRules) ? weightRules : [])
        .map(row => (row as Partial<SelfWeightLoad> | null)?.caseId));
      const ordinary = cases.flatMap(c => {
        const symbol = symbolOfCase(c);
        return symbol ? [{ c, symbol }] : [];
      });
      if (ordinary.some(({ c, symbol }) =>
        !c.generated && c.autoLoadsRetired !== true && !occupiedCaseIds.has(c.id) && !weightedCaseIds.has(c.id) &&
        c.spectral === undefined && c.notional === undefined &&
        (c.group !== undefined || ordinary.some(other => other.c.id !== c.id &&
          (other.symbol === symbol || (c.alternatives && c.alternatives === other.c.alternatives)))))) {
        f.add('emptyManualLoadAlternatives');
      }
    }
    const repeatedTerms = Array.isArray(s.combinationRules) && s.combinationRules.some(rule => {
      const terms = (rule as { terms?: unknown } | null)?.terms;
      if (!Array.isArray(terms)) return false;
      const seen = new Set<string>();
      for (const term of terms) {
        if (typeof term?.symbol !== 'string' || term.group !== undefined) continue;
        const key = `${term.symbol}:${term.snowBasis ?? ''}`;
        if (seen.has(key)) return true;
        seen.add(key);
      }
      return false;
    });
    if (repeatedTerms) f.add('repeatedUngroupedRuleTerms');
    const repeatedActions = Array.isArray(s.combinationRules) && s.combinationRules.some(rule => {
      const { terms, notes } = (rule as { terms?: unknown; notes?: unknown } | null) ?? {};
      if (!Array.isArray(terms)) return false;
      const legacyFlatRoof = usesLegacyFlatRoofSnow(notes);
      const seen = new Set<string>();
      for (const term of terms) {
        if (typeof term?.symbol !== 'string' || !nonZero(term.factor)) continue;
        if (term.group !== undefined && typeof term.group !== 'string') continue;
        if (term.snowBasis !== undefined && term.snowBasis !== 'flatRoof') continue;
        const { key } = resolveCombinationAction(term, legacyFlatRoof);
        if (seen.has(key)) return true;
        seen.add(key);
      }
      return false;
    });
    if (repeatedActions) f.add('repeatedCombinationRuleActions');
    const groupedRule = Array.isArray(s.combinationRules) && s.combinationRules.some(rule => {
      const terms = (rule as { terms?: unknown } | null)?.terms;
      return Array.isArray(terms) && terms.some(term => term?.group !== undefined);
    });
    if (groupedRule || cases.some(c => c.group !== undefined)) f.add('groupedCombinationRules');
    if (cases.some(c => c.name === '__proto__')) f.add('prototypeNamedLoadCase');
    if (Array.isArray(s.combinations) && s.combinations.some(c => {
      const method = (c as { method?: string } | null)?.method;
      return method === 'abs' || method === 'srss';
    })) f.add('magnitudeCombinations');
    if (s.analysis?.combinationMethod === 'superpose') f.add('superposedCombinations');
    const factorLists = (Array.isArray(s.combinations) ? s.combinations : []).flatMap(combination => {
      const factors = (combination as { factors?: unknown } | null)?.factors;
      return Array.isArray(factors) ? [factors as FactorEvidence[]] : [];
    });
    if (factorLists.some(factors => {
      const ids = factors.map(term => term?.caseId).filter(id => typeof id === 'number');
      return new Set(ids).size < ids.length;
    })) f.add('repeatedCombinationCases');
    if (factorLists.some(hasZeroOrOpposingFactors)) f.add('zeroOrOpposingCombinationFactors');
    if (takesExplicitNotionalCase(cases, factorLists)) f.add('explicitNotionalCombinationCases');
    if (loadsCode === null || loadsCode.startsWith('cirsoc')) f.add('cirsocCombinations');
  }

  if (s.dynamics?.timeHistory) f.add('timeHistorySpec');

  // Analyses: what the stamp recorded, plus what the model itself implies; nothing recorded: all.
  const run = ctx.analysesRun;
  applyMemberScreenEvidence(f, ctx);
  if (run?.includes('harmonic')) f.add('recordedHarmonic');
  if (run == null) {
    for (const k of ANALYSIS_KINDS) f.add(`analysis:${k}`);
  } else {
    for (const k of run) if ((ANALYSIS_KINDS as readonly string[]).includes(k)) f.add(`analysis:${k}` as FeatureId);
    f.add('analysis:linear');
    const recorded = ctx.analysesRecorded ?? LEGACY_RECORDED_ANALYSES;
    for (const k of ANALYSIS_KINDS) if (!recorded.includes(k)) f.add(`analysis:${k}`);
    if (s.dynamics?.timeHistory) f.add('analysis:timeHistory');
    if ((s.dynamics?.spectra?.length ?? 0) > 0 || cases.some((c) => c.spectral)) { f.add('analysis:spectral'); f.add('analysis:modal'); }
  }
  const inferredSSI = is3DWorkspace(mode) && supports.some((sp) => !!sp.curves);
  if (inferredSSI) f.add('analysis:ssi');
  if (ctx.analysesRun?.includes('ssi') || inferredSSI) f.add('ssiHistory');
  if (!f.has('invalidThermalCoefficient') && [...materials.values()].some(m => typeof m.alpha === 'number' && Number.isFinite(m.alpha) && !isValidThermalAlpha(m.alpha))) {
    f.add('outOfRangeMaterialCoefficient');
  }
  return f;
}
