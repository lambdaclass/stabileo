import { bracedAtHeavierCrossing } from './braced-crossings';
import { leavesAnOpening } from './slab-openings';
import { designedAsBefore } from './concrete-sections';
import { turnedBeamFeature } from './turned-beams';
import { isSolidCircle } from '../section/solid-circle';
import { storedAsItsBox } from '../section/boxed-assembly';
import { EngineMessageError } from '../codes/message';
import { systemPermitted } from '../codes/families/international-load-codes';
import type { Sdc } from '../codes/asce7/seismic-systems';
import { findDeadEntry, LEGACY_PARTITION_DEAD_ROW } from '../codes/cirsoc101/dead-loads';
import { LOAD_AFFECTING_ROLES } from '../codes/roles';
import { loadFamilyOf } from '../codes/families';
import { designOnlyHome } from '../codes/jurisdictions';
import { codeOfLoads, concreteCodeInForce } from '../rc-sheets/code-in-force';
import { steelCodeInForce } from '../steel-sheets/code-in-force';
import { FLANGE_LEVEL_TOLERANCE } from '../engine/design/beam-flange';
import { memberRoll } from '../engine/local-axes-3d';
import { classifyElement } from '../engine/codes/argentina/cirsoc201';
import { physicalKindIndex } from '../model/physical';
import { PHYSICAL_GROUP_KIND } from '../model/physical/types';
import { SHELL_OFFSET_EXPANSION_THRESHOLD } from '../engine/shell-offsets';
import { columnReach, rigidAlongItself, rigidOverDistance, widensAColumn } from './rigid-arms';
import { fromLoadPlan, loadGenerationOwner } from '../model/loads/generation-owner';
import { cellPressureDefinitions, hasLocalCellProperties, pressureFollowsMesh } from '../model/physical/mesh-cell-fields';
import { isMagnitudeCombination } from '../engine/result-scopes';
import { needsManualOccupancyReview, needsOccupancyReview, type ArchivedReduction, type OccupancyBasis } from './occupancy-selection';
import { classifyEccentricNormalOffset, constraintsInXZ, hasReducedPlanarMpc } from '../engine/constraint-2d-remap';
import { dependsOnXYConstraintAxes, hasAddedAuthoredLoadRefusal, hasMalformedAuthoredLoad, invalidPlanarPointTorsion, isFiniteInputNumber, ModelInputError, migrateModelConstraints, requireCombinationInput, requireStoredProjectInput, requireStructureInput, storedProjectPlane } from '../engine/model-input-numbers';
import { DRAW_PLANES, isDrawPlane, planarNodalPartsOnceMisread, type DrawPlane } from '../geometry/plane-projection';
import { SPACE_SUPPORT_READ_BY_NAME, spaceSupportInPlane, type SpaceSupport } from '../geometry/plane-support';
import { caseOrder, caseReductionRatio } from '../engine/case-rules';
import { dyadicInteger } from '../engine/accounting-math';
import { gravityLayout, hasBoundedRafterGap, type GravityModel } from '../engine/loads/plan-gravity';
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
import { isColdFormedSection } from '../profiles/cold-formed-catalogue';
import { catalogueGradeFamily } from '../engine/steel/grade-family';
import { profileByName } from '../data/steel-profiles';
import { is3DWorkspace } from '../utils/workspace';
import { ignoresAdoptedReinforcement, inactivePlacementRules } from '../model/ignored-adoption';
import { findOccupancy } from '../codes/cirsoc101/live-loads';
import type { ZoneUse } from '../model/use-zones';
import { AXIS_TOLERANCE, inwardFooting } from '../model/foundation/support-axes';
import { longerSheetCompressionLap } from '../engine/design/adapters/cirsoc201-fabrication';
import { concreteFc, tableCovers } from '../model/design-data';
import { globalAxes, reinforcementSheets, unifiedPlates } from '../features';
import { GRAVITY_SELF_WEIGHT, type AnalysisSettings, type SelfWeightLoad } from '../engine/analysis-settings';
import { planarSelfWeightComponents, resolveSelfWeightScope, selfWeightFor } from '../engine/self-weight';
import { isMaterialDensity } from '../section/weight';
import { DEFAULT_PLATE_MESH } from '../model/physical/plate';
import { masonryCodeBeside } from '../masonry-sheets/types';
import { isBareCustom3D, isBareRollerZ, isPlaneRoller, isPlaneSupportType, isSupportType } from '../model/support-types';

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
  'ecEmpiricalPeriodHeight', 'ecFacadeWind', 'unverifiedUsSeismicSystem',
  'ecShellRoofSnow', 'ecRoofSnow', 'turkishBasisRain', 'turkishSnowPointLoads', 'unpairedTurkishEarthquake', 'turkishSeismicCode', 'usSnowMassBasis', 'usRoofSnow', 'usRoofWind', 'familySeismicMassCentre', 'ukSnowBasis',
  'projectColumnEndZones', 'usStrengthBasis', 'enServiceBasis', 'ec2ColumnDesign',
  'gallery:outrigger', 'gallery:slab-on-columns:walls', 'gallery:rc-column', 'lesson:compatibility', 'lesson:fixed-end-actions', 'example:rc-beam-flexure', 'example:pro-edificio-7p', 'example:pro-rc-lift-core', 'example:pro-rc-party-wall', 'galleryLiftJamb', 'physicalStairOccupancy', 'sevenStoreyCoreMissingSupport', 'native:supplied-linear-certificate',
  'native:planar-nodal-vector', 'native:analysis-wire-unknown-fields', 'native:wasm-iterable-solver-tables',
  'native:duplicate-json-connector-keys', 'native:staged-unconsumed-tables', 'native:staged-unknown-fields',
  'native:duplicate-json-analysis-table-keys', 'native:wasm-iterable-load-fields', 'native:producer-wire-metadata',
  GLOBAL_AXES_EVIDENCE, 'conflictingModelAliases', 'swaySteelOnLinearAnalysis', 'steelOnItsOwnDeflection', 'steelIs800', 'combinationsByPDelta', 'outOfPlaneNodalComponents', 'duplicateFixtureEndRelease',
  'plane2D', 'educationWorkspace', 'educationProfileOrGuide', 'space3D', 'members', 'massCarryingElements', 'sharedSectionMaterials', 'missingDerivedPlasticMaterial', 'invalidDeclaredPlasticStrength', 'cableMembers', 'contactElements', 'frameMembers', 'trussMembers', 'unrestrainedAxialTip', 'hinges', 'arcMembers', 'shearAreas', 'thermalAtRelease',
  'steelMembers', 'steelChannelMembers', 'steelIHMembers', 'steelCirsoc301', 'steelTensionWithoutConnection', 'steelDeclaredUnbracedLength', 'steelStaggeredOrUnboltedWebEnd', 'steelSolidRoundBars', 'steelPretensionDeclared', 'steelTubes', 'steelCodeFromLoads', 'steelCodeFromConcrete', 'coldFormedOneWayPDelta', 'timberOrAluminiumMembers',
  'euroReducedPermanent', 'slabsWithoutSteelLimit', 'concreteMembers', 'concreteTeeMembers', 'slabAsBeamFlangeUnderAci', 'concreteSheetsByAnotherCode', 'concreteSheetsByEurocode', 'concreteCodeAsDeclared', 'concreteBarSchedule', 'seismicFrameAssessment', 'seismicSheetDesign', 'softStoreysMarked', 'concreteMembersNotRectangles', 'slabOpenings', 'fiberMembers', 'hognestadFiberMembers', 'cirsoc201', 'aci318', 'footings', 'strappedFootings', 'jointDesigns', 'rotatedConcreteJoint', 'ukConcreteDesign', 'defaultDesignCovers', 'specifiedBarDiameters', 'slabAxisPlacement', 'groundFacingMemberCover', 'highStrengthEc2Flexure',
  'listedStandaloneSpatialCase', 'shells', 'shellsInBasic', 'offsetsInBasic', 'massReadOnMemberPieces', 'physicalPlateRemesh', 'plateAnalysisIssue', 'wallSlabInteriorContact', 'curvedShells', 'savedWallDesign', 'wallInModel', 'masonryWallDesign', 'masonryWallsByTmsOrEc6', 'ignoredAdoptedReinforcement', 'inactivePlacementRules', 'savedBeamDetailing', 'savedBarSchedule', 'shellEdgeLoads', 'eccentricities', 'unifiedCoarseShellRemesh', 'unifiedPlateSurfaceMesh',
  'ordinaryDetailLap', 'largeBvbsMark', 'physicalDesignThickness', 'unreviewedLoadRoleStamp', 'individualNearLevelFlange', 'concreteSlabDiagonal', 'deferredSlabPanels', 'physicalPlateDefinitions', 'physicalPlateSubthresholdOffsets', 'independentlyGeneratedLoads', 'loadProducerHistory', 'physicalPlateCellFields', 'physicalPlatePointMasses', 'plateMeshRigidLinks', 'curvedPlateOpenings', 'plateOpeningLoops', 'wholeSlabLoadDefinitions', 'planarQuarterTurnMemberLoads', 'planarGlobalAxisMemberLoads', 'prestressMemberLoads', 'nearEndSpatialPointLoads', 'tinyDistributedLoads',
  'composedSectionAsRectangle',
  'shortOffAxisStrap', 'secondaryFootingReactions', 'wallEdgeRestraints', 'savedFootingPropertyLines', 'physicalPlateSprings', 'orphanedBatchAssignment', 'restrictedMemberForceTable', 'constraints', 'constraintOnSupportedNode', 'inclinedSupports', 'springs', 'multipleSupportsOnNode', 'bareRollerZ', 'bareCustom3D', 'localPlaneRoller', 'unknownSupportType', 'rollerSupports', 'namedSupportRestraintMasks', 'supportsHoldingTurn', 'jointsOfNoMoment', 'jointsOfSeveralMembers', 'jointBases', 'planeModelInSpace', 'settlements', 'settledMaskedSupports', 'caseDisplacements',
  'slabSystems', 'turningStairs',
  'slabLikeShells', 'slabStoodUp', 'membersOffTheirNodes', 'sheetFootings', 'sheetFootingsUnderLateralLoads', 'concreteMembersUnderAciOrCirsoc', 'membersReversedInPro', 'concreteBeamTurned', 'bracedSteelBeamUpsideDown',
  'connectors', 'connectorsWithShear', 'invalidStoredProjectInput', 'pathAnalysis',
  'shellThermalLoads', 'heatedFirstMaterialWithCoefficient', 'invalidThermalCoefficient', 'outOfRangeMaterialCoefficient', 'nonpositiveThermalCoefficient', 'assumedThermalFamily',
  'stagedConstruction', 'generatedStructures', 'nodalMoments', 'trussMemberLoads', 'memberLoads', 'pointOrPartialMemberLoads', 'memberThermalLoads', 'areaDeadLoads', 'unresolvedDeadLoadRows', 'opposedShellPressures', 'roofShellFrameLinks', 'smallMemberSelfWeight', 'smallGeneratedLineLoads', 'opposedGeneratedLineLoads', 'generatedLoads', 'generatedWindLoads', 'windMemberAcrossLevel', 'generatedSeismicLoads', 'connectedSeismicBraceCrossing', 'crossedSeismicColumn', 'supportedSeismicGable', 'unverifiedGeneratedSeismicLoads',
  'generatedWidthGravity', 'generatedPanelGravity', 'generatedPanelGravityShells', 'directionalPlanFloor', 'memberFloorZones', 'unpublishedZoneLiveLoads', 'possibleOccupancySubstitution', 'manualOccupancyReduction', 'magnitudeCombinations',
  'partialDistributedMemberLoads', 'distributedMemberLoads', 'spatialDistributedLoadOrientation', 'unplaceablePlanarPointLoads', 'planarStartCoupleWithoutProjection', 'legacyPlanarPointCoupleAliases', 'invalidPlanarNodalMomentAliases', 'nullPlanarMomentAliases', 'invalidPlanarMemberTorsion', 'invalidDynamicMaterialDensity', 'negativeShellSelfWeightDensity', 'invalidShellSelfWeightDensity', 'invalidSelfWeightGroup', 'invalidSelfWeightTarget', 'scopedMemberSelfWeight', 'selfWeight', 'nonstandardPlanarSelfWeight', 'standaloneGravityToggleOff', 'nodalForces', 'forceSummaryResults',
  'scaledMemberInertia',
  'bentOffAxisSection', 'variableSectionMembers', 'taperedSteelMembers',
  'malformedAuthoredLoad',
  'addedAuthoredLoadRefusal', 'legacyPlanarProjectPlane', 'planarNodalLoadOffDrawingPlane', 'spaceSupportReadByRestraints', 'emptyRigidLinkMask',
  'malformedAuthoredStructure', 'separatedPlanarEccentricConnection', 'reducedPlanarMpc', 'xyConstraintProjection',
  'aiscAnglePairs',
  'uncombinedLoadCases', 'namedEnvelopeSources',
  'ssiHistory', 'linearScreenResult', 'recordedHarmonic', 'strongElasticModulusContrast', 'movingLoads', 'combinations', 'cirsocCombinations', 'seismic', 'snow', 'globalInclinedSnow', 'familySnowAdapter', 'turkishParkingOccupancy', 'usPassengerGarage', 'usSlabReduction', 'wind', 'timeHistorySpec',
  'memberEndOffsets', 'bracedFlangeAtHeavierMember', 'rigidArms',
  'groupedCombinationRules', 'crossSymbolCombinationAlternatives', 'loadPlanInCompositeCase', 'loadPlanCombinationSupplements', 'flatRoofSnowCombinations',
  'occupiedGeneratedLoadCases', 'repeatedUngroupedRuleTerms', 'emptyManualLoadAlternatives', 'retiredAutoLoadsCases',
  'repeatedCombinationRuleActions', 'superposedCombinations', 'repeatedCombinationCases', 'zeroOrOpposingCombinationFactors', 'explicitNotionalCombinationCases',
  'prototypeNamedLoadCase', 'staticCaseEffects', 'projectedSpatialLoads', 'offsetMemberLoadFrame', 'inactiveSpatialMembers',
  ...ANALYSIS_KINDS.map((k) => `analysis:${k}` as const),
] as const;
export type FeatureId = (typeof FEATURE_IDS)[number];

/** Slab typologies analysed as a topping over rib members (`model/building/slab-ribs.ts`). */
const SLAB_SYSTEMS = new Set(['joist', 'waffle', 'hollowCore', 'composite']);

const ASYMMETRIC_SHAPES = new Set(['L', 'invL', 'T', 'U', 'C', 'Z']);
const turnedOrAsymmetric = (section: object): boolean => {
  const s = section as { rotation?: number; shape?: string; composition?: { arrangement?: string }; drawn?: unknown; polygon?: unknown };
  return (s.rotation ?? 0) % 180 !== 0 || ASYMMETRIC_SHAPES.has(s.shape ?? '') || (s.composition?.arrangement ?? 'single') !== 'single' || !!s.drawn || !!s.polygon;
};

type Entries<T> = Array<[number, T]> | undefined;
interface Mat { id: number; fc?: number; rho?: unknown; fy?: number; gradeId?: string; name?: string; e?: number }
interface TensionEndSnapshot { kind?: string; connected?: string; webLines?: number; stagger?: { sMm?: number; gMm?: number } }
const staggerGiven = (st: TensionEndSnapshot['stagger']) => !!st && [st.sMm, st.gMm].every((v) => typeof v === 'number' && Number.isFinite(v) && v > 0);
interface Elem {
  id: number; type?: string; behaviour?: string; materialId: number; sectionId?: number; nodeI: number; nodeJ: number;
  releaseI?: object; releaseJ?: object;
  hingeStart?: boolean; hingeEnd?: boolean;
  rollAngle?: number; localYx?: number; localYy?: number; localYz?: number;
  semiRigid?: unknown; reinforcement?: unknown;
  stiffness?: { iy?: number; iz?: number };
  tensionConnection?: { i?: TensionEndSnapshot; j?: TensionEndSnapshot };
  unbracedLength?: number;
  bracing?: { top?: readonly unknown[] | string; bottom?: readonly unknown[] | string };
  /** Set on the members of a curve drawn as one (`lib/model/curved-member.ts`). */
  arc?: { id: number; spec: ArcSpec };
  /** Insertion offsets at the two ends, global m (`model/element-3d-metadata.ts`). */
  offset?: { frame?: string; i?: Offset3; j?: Offset3 };
  variableSection?: { sectionJ: number };
}
interface Sup {
  plateSpring?: boolean;
  nodeId: number; type?: string; uplift?: boolean; angle?: number; isGlobal?: boolean; isInclined?: boolean; dofFrame?: string; dofRestraints?: unknown;
  normalX?: number; normalY?: number; normalZ?: number; curves?: unknown;
  kx?: unknown; ky?: unknown; kz?: unknown; krx?: unknown; kry?: unknown; krz?: unknown;
  dx?: unknown; dy?: unknown; dz?: unknown; dry?: unknown; drz?: unknown; drx?: unknown;
}

/** What `modelFeatures` reads: the snapshot shape, loosely, so a file from any version is read. */
type ShellSnapshot = { id?: number; materialId?: number; thickness?: number; nodes?: number[]; curved?: boolean; offset?: Offset3 };
type FeatureLoad = { type?: unknown; data?: Record<string, unknown> };

interface FeatureSnapshotFields {
  detailing?: { assemblies?: Array<{ kind?: string; marks?: unknown[]; families?: Array<{ family: string }> }>; floorReadings?: { walls?: unknown[] } };
  analysisMode?: string;
  drawPlane2D?: DrawPlane;
  gapElements?: unknown[];
  nodeToSurfacePairs?: unknown[];
  upliftSupports?: unknown[];
  footprintLinks?: Array<{ index?: number }>;
  nodes?: Entries<{ x: number; y: number; z?: number }>;
  materials?: Entries<Mat & { alpha?: number; userDefined?: boolean }>;
  elements?: Entries<Elem>;
  sections?: Entries<{ id: number; name?: string; a?: number; b?: number; h?: number; shearAreas?: unknown; rotation?: number }>;
  fiberSections?: Record<string, { materials?: Array<{ type?: string }> }>;
  supports?: Entries<Sup>;
  loads?: FeatureLoad[];
  loadCases?: Array<{
    id: number; name?: string; type?: string; spectral?: unknown; alternatives?: string; axisNamed?: boolean;
    reference?: boolean; solve?: boolean; group?: string; snowBasis?: 'flatRoof'; generated?: boolean; autoLoadsRetired?: true;
    includes?: ReadonlyArray<{ caseId?: number; factor: number }>; reduction?: ArchivedReduction; notional?: unknown;
  }>;
  combinations?: unknown[];
  resultScopes?: { active?: number[]; envelopes?: readonly { comboIds?: readonly number[]; caseIds?: readonly number[] }[] };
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
  revisions?: { regulationConfig?: number };
  regulations?: { roles?: Record<string, { adapterId?: string | null; settings?: Record<string, unknown>; state?: string; appliedAtRevision?: number | null } | undefined> };
  dynamics?: { timeHistory?: unknown; spectra?: unknown[] };
  massSource?: unknown;
  analysis?: { selfWeight?: unknown[]; standaloneSelfWeight?: string; perCombination?: string };
  includeSelfWeight?: boolean;
  designData?: {
    stairs?: unknown[]; architecture?: { walls?: unknown[]; rooms?: unknown[] };
    stirrupDiaMm?: number; wallBarDiaMm?: number;
    exposure?: Record<string, unknown>;
    columnEndZones?: boolean;
    specialElements?: { masonry?: Record<string, unknown>; masonrySheet?: { code?: string } };
    propertyLines?: Record<string, unknown>;
    placement?: unknown;
    seismic?: unknown;
    designOptions?: { seismic?: boolean; flange?: boolean; flangeBeams?: unknown };
    rcSheets?: { code?: string; seismic?: boolean; flange?: boolean; flangeBeams?: unknown; adopted?: Record<string, unknown>; foundationSystem?: unknown; fixedPoints?: unknown; footingSetup?: Record<string, { position?: string; balance?: string } | undefined> };
    foreignCodes?: { concrete?: string; steel?: string };
    steelSheets?: { code?: string };
    loadBasis?: OccupancyBasis & { resultsVersion?: unknown; seismic?: unknown; levels?: Array<{ elevation?: number; weightKN?: number }> }; covers?: unknown; site?: { phases?: unknown[] };
    specialFloors?: { systems?: Record<string, { ribbed?: { spacingX?: number; spacingY?: number } } | undefined> };
  };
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
  /** The sections as the file has them: opening one gives a pair stored as its box its own properties back. */
  storedSections?: FeatureSnapshot['sections'];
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

const byId = <T>(e: Entries<T>) => new Map(Array.isArray(e) ? e : []);
const values = <T>(e: Entries<T>): T[] => (Array.isArray(e) ? e.map((x) => x?.[1]).filter((x): x is T => !!x) : []);
const turns = (path: readonly { x: number; y: number }[]): boolean => path.slice(2).some((c, i) => { const a = path[i]!, b = path[i + 1]!, u = [b.x - a.x, b.y - a.y], v = [c.x - b.x, c.y - b.y]; return Math.abs(u[0]! * v[1]! - u[1]! * v[0]!) > 1e-3 * Math.hypot(u[0]!, u[1]!) * Math.hypot(v[0]!, v[1]!); });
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

const shellEntries = (e: Entries<unknown>, kind: 'q' | 'p'): Array<[string, unknown]> =>
  (Array.isArray(e) ? e : []).filter((x) => !!x?.[1]).map((x) => [`${kind}${x[0]}`, x[1]]);

/** The mesh size each plate's shells are meshed at, by shell key: the plate's own, no coarser than a waffle slab's ribs. */
function plateMeshSizes(s: FeatureSnapshot): Map<string, number> {
  const out = new Map<string, number>();
  const systems = s.designData?.specialFloors?.systems ?? {};
  for (const [id, g] of Array.isArray(s.groups) ? s.groups : []) {
    const data = g?.data as Record<string, unknown> | undefined;
    const surface = plateSurfaceOf({ data });
    const size = surface?.mesh?.size;
    if (!(typeof size === 'number' && size > 0)) continue;
    const rib = data?.typology === 'waffle' ? systems[`S${id}`]?.ribbed : undefined;
    const ribs = [rib?.spacingX, rib?.spacingY ?? rib?.spacingX].filter((v): v is number => typeof v === 'number' && v > 0);
    const own = Math.min(size, ...ribs);
    for (const q of g?.members?.quads ?? []) out.set(`q${q}`, own);
    for (const p of g?.members?.plates ?? []) out.set(`p${p}`, own);
  }
  return out;
}

/** A member insertion (`offset.i` / `offset.j`) or a shell offset that moves anything. */
function offsetMoves(o: Offset3 | undefined): boolean {
  return !!o && [o.x, o.y, o.z].some(nonZero);
}

/** Whether an offset moves a member or a wall in plan: a global one across the vertical, or any along its own axes. */
const movesInPlan = (frame: string | undefined, o: Offset3 | undefined): boolean => !!o && (frame === 'local' ? offsetMoves(o) : nonZero(o.x) || nonZero(o.y));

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

export { fromLoadPlan } from '../model/loads/generation-owner';

function hasLoadType(load: FeatureLoad): load is FeatureLoad & { type: string } {
  return typeof load.type === 'string';
}

function hasRotatedConcreteJoint(s: FeatureSnapshot, members: Elem[]): boolean {
  if (members.length < 2) return false;
  const nodes = new Map(s.nodes), sections = new Map(s.sections);
  const declared = physicalKindIndex((s.groups ?? []).flatMap(([id, g]) =>
    g?.kind === PHYSICAL_GROUP_KIND && g.members && typeof g.data === 'object' && g.data
      ? [{ id, kind: g.kind, members: g.members, data: g.data as Record<string, unknown> }] : []));
  const columns = new Map<number, boolean>(), beams = new Map<number, boolean>();
  for (const e of members) {
    const a = nodes.get(e.nodeI), b = nodes.get(e.nodeJ);
    if (!a || !b || e.type === 'truss' || e.type === 'cable') continue;
    const zA = a.z ?? 0, zB = b.z ?? 0;
    const x = b.x - a.x, y = b.y - a.y;
    const kind = declared.get(e.id);
    const role = kind === 'column' || kind === 'beam' ? kind : classifyElement(a.x, a.y, zA, b.x, b.y, zB);
    if (role === 'column' && zA !== zB) {
      const top = zB > zA ? e.nodeJ : e.nodeI;
      const customAxes = e.localYx !== undefined && e.localYy !== undefined && e.localYz !== undefined;
      columns.set(top, !!columns.get(top) || x !== 0 || y !== 0 || memberRoll(e, sections) % 180 !== 0 || customAxes);
    }
    if (role === 'beam') {
      const skew = (x !== 0 && y !== 0) || zA !== zB;
      for (const end of [e.nodeI, e.nodeJ]) beams.set(end, !!beams.get(end) || skew);
    }
  }
  return [...columns].some(([node, rotated]) => beams.has(node) && (rotated || beams.get(node)));
}

function hasShortOffAxisStrap(s: FeatureSnapshot, nodeById: ReadonlyMap<number, { x: number; y: number }>): boolean {
  if (!Array.isArray(s.footings) || !s.footings.length) return false;
  type StrapFooting = { nodeId: number; anchor?: [number, number]; straps?: { toFootingId: number; nodeId?: number }[] };
  const footings = new Map<number, StrapFooting>();
  for (const row of s.footings ?? []) if (Array.isArray(row) && row[1] && typeof row[1] === 'object') footings.set(row[0], row[1] as StrapFooting);
  for (const footing of footings.values()) {
    if (!Array.isArray(footing?.straps) || !Array.isArray(footing.anchor)) continue;
    const origin = nodeById.get(footing.nodeId);
    if (!origin) continue;
    for (const strap of footing.straps) {
      const id = strap?.nodeId ?? footings.get(strap?.toFootingId)?.nodeId;
      const target = id === undefined ? undefined : nodeById.get(id);
      if (!target || id === undefined) continue;
      const dx = target.x - origin.x, dy = target.y - origin.y;
      for (const dir of [[footing.anchor[0], 0], [0, footing.anchor[1]]] as [number, number][]) {
        const along = -dx * dir[0] - dy * dir[1], across = Math.abs(dx * dir[1] - dy * dir[0]);
        if (along > AXIS_TOLERANCE && across <= AXIS_TOLERANCE && !inwardFooting({ id: footing.nodeId, ...origin }, dir, [{ id, ...target }])) return true;
      }
    }
  }
  return false;
}

function orphanedBatchAssignment(s: FeatureSnapshot, loads: readonly FeatureLoad[], constraints: readonly Record<string, unknown>[]): boolean {
  if (Array.isArray(s.loadCases)) {
    const cases = new Set(s.loadCases.map(c => c.id));
    if (loads.some(load => typeof load.data?.caseId === 'number' && !cases.has(load.data.caseId))) return true;
  }
  if (!Array.isArray(s.nodes) || !constraints.length) return false;
  const nodes = new Set(s.nodes.map(([id]) => id));
  return constraints.some(c => c && (
    (typeof c.masterNode === 'number' && !nodes.has(c.masterNode)) || slaveNodes(c).some(id => !nodes.has(id))
  ));
}

function restrictedMemberForceTable(s: FeatureSnapshot): boolean {
  if (!Array.isArray(s.combinations)) return false;
  const combos = s.combinations.filter((c): c is { id: number; method?: string } => typeof (c as { id?: unknown } | null)?.id === 'number');
  if (!combos.length) return false;
  const signed = combos.filter(c => !isMagnitudeCombination(c));
  if (!signed.length) return true;
  const active = s.resultScopes?.active;
  if (!Array.isArray(active)) return false;
  const selected = new Set(active);
  return signed.some(c => !selected.has(c.id));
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

export function requiresCurrentLoadReview(feature: string): feature is 'unverifiedGeneratedSeismicLoads' | 'unpublishedZoneLiveLoads' | 'possibleOccupancySubstitution' | 'manualOccupancyReduction' | 'unreviewedLoadRoleStamp' {
  return feature === UNVERIFIED_SEISMIC_FEATURE || feature === 'unpublishedZoneLiveLoads' || feature === 'possibleOccupancySubstitution' || feature === 'manualOccupancyReduction' || feature === 'unreviewedLoadRoleStamp';
}

/** What solving again does not change: its notice comes back for as long as the project is stored that way. */
export function outlivesSolving(feature: string): boolean {
  return feature === 'composedSectionAsRectangle';
}

function isStandardGravityRule(rule: unknown): boolean {
  if (rule === null || typeof rule !== 'object') return false;
  const { direction, factor, elements, groupId, exceptGroupId } = rule as Partial<SelfWeightLoad>;
  return direction === GRAVITY_SELF_WEIGHT.direction && factor === GRAVITY_SELF_WEIGHT.factor
    && elements === undefined && groupId === undefined && exceptGroupId === undefined;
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

function savedGravityModel(s: FeatureSnapshot): GravityModel {
  const geometry = plateAnalysisModel(s);
  return {
    nodes: new Map([...geometry.nodes].map(([id, node]) => [id, { id, ...node }])),
    elements: new Map(values(s.elements).map(e => [e.id, {
      id: e.id, nodeI: e.nodeI, nodeJ: e.nodeJ, type: e.type === 'truss' ? 'truss' : 'frame',
    }])),
    quads: new Map([...geometry.quads ?? []].map(([id, q]) => [id, { id, nodes: [...q.nodes] }])),
    supports: geometrySupports(s), constraints: roofAttachmentConstraints(s),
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

function hasUnpairedTurkishEarthquake(snapshot: FeatureSnapshot, earthquakeCases: ReadonlySet<number>): boolean {
  if (!earthquakeCases.size || !Array.isArray(snapshot.combinations)) return false;
  const cases = new Map((snapshot.loadCases ?? []).map(c => [c?.id, c]));
  const signatures = new Set<string>(), pairs: string[] = [];
  for (const item of snapshot.combinations) {
    const combo = item as { origin?: { code?: string; rule?: string; edited?: boolean }; factors?: FactorEvidence[] } | null;
    if (combo?.origin?.code !== 'ts500-2000-basis' || combo.origin.edited || !combo.origin.rule?.startsWith('TBDY-4.')) continue;
    if (!Array.isArray(combo.factors)) continue;
    const single = combo.factors.length === 1 ? combo.factors[0] : null;
    const wrapper = single?.factor === 1 && single.caseId !== undefined ? cases.get(single.caseId) : undefined;
    const terms = wrapper?.generated && Array.isArray(wrapper.includes) ? wrapper.includes : combo.factors;
    if (!terms.some(t => t?.caseId !== undefined && earthquakeCases.has(t.caseId) && t.factor)) continue;
    const signature = (sense: number) => JSON.stringify([combo.origin!.rule, terms.flatMap(t =>
      t?.caseId !== undefined && typeof t.factor === 'number' && t.factor !== 0
        ? [[t.caseId, t.factor * (earthquakeCases.has(t.caseId) ? sense : 1)]] : []).sort((a, b) => a[0]! - b[0]!)]);
    signatures.add(signature(1));
    pairs.push(signature(-1));
  }
  return pairs.some(key => !signatures.has(key));
}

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

function readsSpaceSupportAnew(plane: DrawPlane, supports: FeatureSnapshot['supports']): boolean {
  return (supports ?? []).some((row) => {
    const support = Array.isArray(row) ? row[1] as unknown as SpaceSupport | null : null;
    if (typeof support?.type !== 'string') return false;
    const read = spaceSupportInPlane(plane, support);
    return read !== undefined && read !== SPACE_SUPPORT_READ_BY_NAME[support.type];
  });
}

function leavesPlanarNodalPartOut(plane: DrawPlane, loads: FeatureSnapshot['loads']): boolean {
  const number = (v: unknown) => (isFiniteInputNumber(v) ? v : 0);
  return (Array.isArray(loads) ? loads : []).some(load => {
    const d = load?.type === 'nodal' ? load.data : null;
    if (d === null || typeof d !== 'object') return false;
    return planarNodalPartsOnceMisread(plane, { fx: number(d.fx), fz: number(d.fz ?? d.fy), my: number(planarNodalMoment(d)) }).length > 0;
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
      const solved = isDrawPlane(plane) ? plane : storedProjectPlane(s, constraints);
      if ((solved ? [solved] : DRAW_PLANES).some(p => leavesPlanarNodalPartOut(p, s.loads))) features.add('planarNodalLoadOffDrawingPlane');
      if ((solved ? [solved] : DRAW_PLANES).some(p => p !== 'xy' && readsSpaceSupportAnew(p, s.supports))) features.add('spaceSupportReadByRestraints');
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

function hasSubthresholdPlateOffset(snapshot: FeatureSnapshot, ids: ReadonlySet<number>): boolean {
  const belowThreshold = (shell: ShellSnapshot) => {
    const o = shell.offset;
    return o && offsetMoves(o) && Math.max(Math.abs(o.x ?? 0), Math.abs(o.y ?? 0), Math.abs(o.z ?? 0)) <= SHELL_OFFSET_EXPANSION_THRESHOLD;
  };
  const quads = new Set((snapshot.quads ?? []).filter(([, shell]) => belowThreshold(shell)).map(([id]) => id));
  const triangles = new Set((snapshot.plates ?? []).filter(([, shell]) => belowThreshold(shell)).map(([id]) => id));
  return (snapshot.groups ?? []).some(([id, group]) => ids.has(id) &&
    (group?.members?.quads?.some(cell => quads.has(cell)) || group?.members?.plates?.some(cell => triangles.has(cell))));
}

function sevenStoreyCoreMissingSupport(s: FeatureSnapshot): boolean {
  const walls = [[57, 1, 120, 123, 13], [58, 1, 118, 121, 13], [59, 119, 120, 123, 122]];
  if (!s.quads || s.quads.length < walls.length) return false;
  const cells = new Map(s.quads);
  if (!walls.every(([id, ...corners]) => {
    const nodes = cells.get(id!)?.nodes;
    return Array.isArray(nodes) && nodes.length === corners.length && corners.every(n => nodes.includes(n));
  })) return false;
  const fixed = new Set(values(s.supports).filter(s => s.type === 'fixed3d').map(s => s.nodeId));
  return [1, 118, 119, 120].some(id => !fixed.has(id));
}

function hasIndividualNearLevelFlange(s: FeatureSnapshot, concrete: (e: Elem) => boolean): boolean {
  if (!s.quads?.length) return false;
  const grouped = new Set(values(s.groups).filter(g => g.kind === PHYSICAL_GROUP_KIND
    && (g.data as { kind?: string } | undefined)?.kind === 'beam').flatMap(g => g.members?.elements ?? []));
  const points = new Map(s.nodes);
  const candidates = new Map<number, Set<number>>();
  for (const e of values(s.elements)) {
    if (!concrete(e) || grouped.has(e.id)) continue;
    const a = points.get(e.nodeI), b = points.get(e.nodeJ);
    if (!a || !b) continue;
    const rise = Math.abs((a.z ?? 0) - (b.z ?? 0));
    if (!(rise > 0 && rise <= FLANGE_LEVEL_TOLERANCE)) continue;
    const ends = candidates.get(e.nodeI) ?? new Set<number>();
    ends.add(e.nodeJ);
    candidates.set(e.nodeI, ends);
  }
  return candidates.size > 0 && values(s.quads).some(q => Array.isArray(q.nodes)
    && q.nodes.some(i => q.nodes!.some(j => candidates.get(i)?.has(j))));
}

/** A plate declared a slab or raft whose outline stands in the X–Z plane at y = 0: a vertical one is declared a wall. */
function hasStoodUpSlab(s: FeatureSnapshot, ids: ReadonlySet<number>): boolean {
  const groups = new Map(s.groups), nodes = new Map(s.nodes);
  for (const id of ids) {
    const group = groups.get(id), data = group?.data as { kind?: string } | undefined;
    if (data?.kind !== 'slab') continue;
    const outer = plateSurfaceOf({ data: data as Record<string, unknown> })?.loops[0] ?? 0;
    const outline = (group?.members?.nodes ?? []).slice(0, outer).map((n) => nodes.get(n));
    if (outline.length < 3 || outline.some((n) => !n || Math.abs(n.y) > 1e-9)) continue;
    const z = outline.map((n) => n!.z ?? 0);
    if (Math.max(...z) - Math.min(...z) > 1e-6) return true;
  }
  return false;
}

function hasPhysicalPlateCellFields(s: FeatureSnapshot, ids: ReadonlySet<number>): boolean {
  const groups = new Map(s.groups), quads = new Map(s.quads), triangles = new Map(s.plates);
  const loads = featureLoads(s.loads).filter(load => load.type === 'surface3d' || load.type === 'thermalQuad3d');
  for (const id of ids) {
    const group = groups.get(id);
    const surface = plateSurfaceOf({ data: group?.data as Record<string, unknown> });
    if (!surface) continue;
    const q = new Set(group?.members?.quads), p = new Set(group?.members?.plates);
    if (cellPressureDefinitions(groups, id, q, p).size) return true;
    if ([...q].some(key => hasLocalCellProperties(quads.get(key) ?? {}, surface, true))
      || [...p].some(key => hasLocalCellProperties(triangles.get(key) ?? {}, surface, false))) return true;
    if (loads.some(({ data }) => data && typeof data.quadId === 'number' && (data.on === 'plate' ? p : q).has(data.quadId)
      && (typeof data.fromDef !== 'number' || !pressureFollowsMesh(groups.get(data.fromDef), id)))) return true;
  }
  return false;
}

function addPlateEditFeatures(s: FeatureSnapshot, physicalPlates: ReadonlySet<number>, features: Set<FeatureId>): void {
  const points = (s.massSource as { points?: unknown } | undefined)?.points;
  const links = Array.isArray(s.constraints) ? s.constraints.filter(c => c?.type === 'rigidLink') : [];
  if ((!Array.isArray(points) || !points.length) && !links.length) return;
  const nodes = new Set<number>();
  const quadIds = new Set<number>();
  const plateIds = new Set<number>();
  for (const entry of Array.isArray(s.groups) ? s.groups : []) {
    const group = entry?.[1];
    if (!group) continue;
    const data = group.data as { kind?: string; meshAtSolve?: { panel?: number[] } } | null;
    const panel = data?.kind === 'slab' && group.kind === 'physicalMember' ? data.meshAtSolve?.panel : undefined;
    if (!physicalPlates.has(entry[0]) && !Array.isArray(panel)) continue;
    for (const id of Array.isArray(panel) ? panel : []) nodes.add(id);
    for (const id of Array.isArray(group.members?.nodes) ? group.members.nodes : []) nodes.add(id);
    for (const id of Array.isArray(group.members?.quads) ? group.members.quads : []) quadIds.add(id);
    for (const id of Array.isArray(group.members?.plates) ? group.members.plates : []) plateIds.add(id);
  }
  for (const [rows, ids] of [[s.quads, quadIds], [s.plates, plateIds]] as const) {
    if (ids.size && Array.isArray(rows)) for (const entry of rows) {
      if (entry && ids.has(entry[0]) && Array.isArray(entry[1]?.nodes)) {
        for (const n of entry[1].nodes) nodes.add(n);
      }
    }
  }
  if (Array.isArray(points) && points.some(point => nodes.has(point?.nodeId))) features.add('physicalPlatePointMasses');
  if (links.some(link => typeof link.slaveNode === 'number' && nodes.has(link.slaveNode))) features.add('plateMeshRigidLinks');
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

/** The steel code a saved project is checked by, resolved as the app does. */
const steelCodeOf = (s: FeatureSnapshot) => steelCodeInForce({ own: s.designData?.steelSheets?.code, foreign: s.designData?.foreignCodes?.steel, roles: s.regulations?.roles as never });
/** The concrete role, or the country the steel names, puts a code in force that the loads do not go with. */
const concreteCodeDeclared = (s: FeatureSnapshot): boolean => {
  const roles = s.regulations?.roles as never, c = concreteCodeInForce({ own: s.designData?.rcSheets?.code, foreign: s.designData?.foreignCodes?.concrete, roles });
  return c.from === 'home' || (c.from === 'role' && !designOnlyHome(s.regulations?.roles?.concrete?.adapterId) && c.code !== codeOfLoads(roles).code);
};
/** The concrete code its reinforcement sheets are checked by, resolved as the app does. */
const sheetConcreteOf = (s: FeatureSnapshot): string => concreteCodeInForce({ own: s.designData?.rcSheets?.code, foreign: s.designData?.foreignCodes?.concrete, roles: s.regulations?.roles as never }).code;
/** The codes whose concrete section is the Eurocode's. */
const EUROCODE_CONCRETE = new Set<string>(['en1992-1-1', 'bs-en1992-1-1', 'ce2021-concrete', 'ntc2018-concrete']);
/** Its beams are checked by the engine's kernel of ACI 318 and CIRSOC 201, in the sheets or in the design by member. */
const concreteUnderAciOrCirsoc = (s: FeatureSnapshot): boolean => {
  const role = s.regulations?.roles?.concrete?.adapterId ?? null;
  return role === null || [role, sheetConcreteOf(s)].some((code) => code.startsWith('cirsoc') || code.startsWith('aci'));
};
/** The codes that did not hold a check on first-order moments. */
const HELD_LATE = new Set<string>(['en1993-1-1', 'is800-2007', 'ce2021-steel', 'ntc2018-steel']);
/** The concrete codes whose slab rows did not check the most tension steel. */
const NO_STEEL_LIMIT_IN_SLABS = new Set<string>(['is456-2000', 'nbr6118-2023', 'ts500-2000']);
/** The load families that did not name a steel code. */
const LATE_LOAD_FAMILIES = new Set<string>(['pakistan', 'bolivia', 'vietnam']);

const MASONRY_READS_TENSION: ReadonlySet<string> = new Set(['tms402', 'ec6']);

/** Some shell of the model stands in no wall: what the sheets read as a slab. */
function shellsBesideWalls(s: FeatureSnapshot): boolean {
  const members = values(s.groups).filter((g) => (g.data as { kind?: string } | undefined)?.kind === 'wall').map((g) => g.members);
  const quads = new Set(members.flatMap((m) => m?.quads ?? [])), plates = new Set(members.flatMap((m) => m?.plates ?? []));
  return values(s.quads).some((q) => !quads.has(q.id!)) || values(s.plates).some((p) => !plates.has(p.id!));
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
  const loadDialog = s.regulations?.roles?.loads?.settings?.dialog as { deadRows?: unknown } | undefined;
  if (Array.isArray(loadDialog?.deadRows) && loadDialog.deadRows.some(row => {
    if (typeof row?.entryKey !== 'string' || row.entryKey === LEGACY_PARTITION_DEAD_ROW) return false;
    const entry = findDeadEntry(row.entryKey);
    return !entry || (entry.areaKNm2 === null && !(row.thickness > 0));
  })) f.add('unresolvedDeadLoadRows');
  const mode = ctx.analysisMode ?? s.analysisMode ?? '2d';
  if (ctx.analysesRun == null || ctx.analysesRun.some(k => k !== 'modal' && k !== 'buckling')) f.add('forceSummaryResults');
  if (mode === 'edu') {
    f.add('educationWorkspace');
    const usedSections = new Set(values(s.elements).map(e => e.sectionId));
    const profile = values(s.sections).some(section => usedSections.has(section.id) && section.name && section.name !== 'IPN 300' && profileByName(section.name));
    if (profile || values(s.supports).some(sup => sup.type === 'guidedX' || sup.type === 'guidedZ')) f.add('educationProfileOrGuide');
  }
  f.add(is3DWorkspace(mode) ? 'space3D' : 'plane2D');

  const factorLists = (Array.isArray(s.combinations) ? s.combinations : []).flatMap(combination => {
    const factors = (combination as { factors?: unknown } | null)?.factors;
    return Array.isArray(factors) ? [factors as FactorEvidence[]] : [];
  });
  const earthquakeCases = new Set((s.loadCases ?? []).filter(c => c?.type === 'E').map(c => c.id));
  if (hasUnpairedTurkishEarthquake(s, earthquakeCases)) f.add('unpairedTurkishEarthquake');
  const seismicFrameSetup = s.designData?.seismic != null || factorLists.some(factors =>
    factors.some(t => typeof t?.caseId === 'number' && earthquakeCases.has(t.caseId) && typeof t.factor === 'number' && t.factor !== 0));
  if ((s.designData?.designOptions?.seismic ?? s.designData?.rcSheets?.seismic) === true) f.add('seismicSheetDesign');
  if (values(s.groups).some((g) => {
    const d = g.data as { kind?: unknown; circulation?: { path?: unknown } } | undefined;
    return (d?.kind === 'stair' || d?.kind === 'ramp') && Array.isArray(d.circulation?.path) && turns(d.circulation.path as { x: number; y: number }[]);
  })) f.add('turningStairs');
  if ((s.designData?.seismic as { softStoreys?: { levels?: unknown[] } } | undefined)?.softStoreys?.levels?.length) f.add('softStoreysMarked');
  const materials = new Map(values(s.materials).map((m) => [m.id, m]));
  const elements = values(s.elements);
  const familyOf = (id: number) => materialFamilyOf(materials.get(id) as never, catalogueGradeFamily).family;
  if (!reinforcementSheets() && [...materials.values()].some(m => {
    const fc = concreteFc(m);
    return familyOf(m.id) === 'concrete' && typeof fc === 'number' && fc > 0 && longerSheetCompressionLap(fc);
  })) f.add('ordinaryDetailLap');

  const roles = s.regulations?.roles ?? {};
  const configRevision = s.revisions?.regulationConfig;
  if (typeof configRevision === 'number' && LOAD_AFFECTING_ROLES.some(role => {
    const binding = roles[role];
    return binding?.state === 'applied' && typeof binding.appliedAtRevision === 'number' && binding.appliedAtRevision > configRevision;
  })) f.add('unreviewedLoadRoleStamp');
  const steelCode = roles.steel?.adapterId ?? null;
  const concreteCode = roles.concrete?.adapterId ?? null;
  const loadsCode = roles.loads?.adapterId ?? null;
  if (['en1990', 'en1990-uk'].includes(roles.basis?.adapterId ?? '')) f.add('enServiceBasis');
  if (s.combinations?.some((c) => { const by = (c as { origin?: { code?: unknown; rule?: unknown } } | null)?.origin; return by?.code === 'en1990' && typeof by.rule === 'string' && by.rule.startsWith('6.10b'); })) f.add('euroReducedPermanent');
  if (roles.snow?.adapterId === 'en1991-1-3-uk') f.add('ukSnowBasis');
  if (roles.snow?.adapterId === 'asce7-22-snow' && roles.seismic?.adapterId === 'asce7-22-seismic') f.add('usSnowMassBasis');
  if (roles.seismic?.adapterId === 'tbdy2018') f.add('turkishSeismicCode');
  if (roles.basis?.adapterId === 'ts500-2000-basis' && s.loadCases?.some(c => c?.type?.toUpperCase() === 'R')) f.add('turkishBasisRain');
  if (roles.basis?.adapterId === 'asce7-22-basis') f.add('usStrengthBasis');
  if (['asce7-22-snow', 'en1991-1-3', 'en1991-1-3-uk', 'ts498-1997-snow'].includes(roles.snow?.adapterId ?? '')) f.add('familySnowAdapter');

  const roofSelection = (roles.loads?.settings?.dialog as { roofCfg?: { occupancyKey?: string } } | undefined)?.roofCfg;
  const usesOccupancy = (key: string, label: string) => roles.loads?.settings?.occupancyKey === key || roofSelection?.occupancyKey === key
    || (Array.isArray(s.designData?.loadBasis?.derivation) && s.designData.loadBasis.derivation.some(note =>
      (note?.params?.occupancy as { key?: string } | null)?.key === label));
  if (usesOccupancy('tr_garage_2_5t', 'loads.tr.occ.tr_garage_2_5t')) f.add('turkishParkingOccupancy');
  if (usesOccupancy('garagePassenger', 'loads.asce7.occ.garagePassenger')) f.add('usPassengerGarage');

  const released = new Set<number>();
  const sections = values(s.sections);
  const sectionShape = new Map(sections.map(section =>
    [section.id, typeof section === 'object' && section !== null && 'shape' in section ? section.shape : undefined] as const));
  const nodeAt = byId(s.nodes), sectionAt = byId(s.sections), facesOnConcrete = !!(s.quads?.length || s.plates?.length || s.footings?.length);
  const solidRound = new Set(sections.filter((x) => isSolidCircle(x as never)).map((x) => x.id));
  const sheared = new Set(sections.filter((x) => x.shearAreas != null).map((x) => x.id));
  const fiberSections = new Set(Object.entries(s.fiberSections ?? {})
    .filter(([, section]) => (section.materials?.length ?? 0) > 0).map(([id]) => id));
  const hognestadSections = new Set(Object.entries(s.fiberSections ?? {})
    .filter(([, section]) => section.materials?.some((material) => material.type === 'concrete_hognestad'))
    .map(([id]) => id));
  if (elements.length) f.add('members');
  if (elements.some((e) => e.type === 'cable' || e.behaviour === 'cable')) f.add('cableMembers');
  if (elements.some((e) => e.type === 'gap' || e.type === 'contact' || e.behaviour === 'tensionOnly' || e.behaviour === 'compressionOnly')
    || s.gapElements?.length || s.nodeToSurfacePairs?.length || s.upliftSupports?.length) f.add('contactElements');
  let steel = 0, concrete = 0, steelWithoutConnection = 0, steelDeclaredLb = 0, steelChainEnd = 0, steelSolidRound = 0, steelPretensioned = 0, steelTubes = 0;
  const plastic = ctx.plasticInput;
  if (plastic && Object.values(plastic.solver.elements).some(e =>
    e.type === 'frame' && Object.hasOwn(plastic.sections, e.sectionId)
    && !Object.hasOwn(plastic.mpOverrides ?? {}, e.sectionId) && !Object.hasOwn(plastic.materials, e.materialId))) {
    f.add('missingDerivedPlasticMaterial');
  }
  if (values(ctx.storedSections ?? s.sections).some(storedAsItsBox)) f.add('composedSectionAsRectangle');
  const placed = new Map(Array.isArray(s.nodes) ? s.nodes : []), turnedSections = new Map(Array.isArray(s.sections) ? s.sections : []);
  if (bracedAtHeavierCrossing(elements as never, { nodes: placed, sections: turnedSections, supports: byId(s.supports), quads: byId(s.quads), plates: byId(s.plates), connectors: byId(s.connectors), constraints: s.constraints } as never)) f.add('bracedFlangeAtHeavierMember');
  const offAxis = new Set(values(s.sections).filter(turnedOrAsymmetric).map((section) => section.id));
  const sectionMaterials = new Map<number, string>();
  const compositeReference = new Map(values(s.sections).flatMap((section) => {
    const drawn = (section as { drawn?: { refMaterialId?: number; parts?: Array<{ materialId?: number; void?: boolean }> } }).drawn;
    const reference = drawn?.refMaterialId;
    const composite = reference != null && Array.isArray(drawn!.parts) && drawn!.parts.some((part) => !part.void && part.materialId != null && part.materialId !== reference);
    return composite ? [[section.id, reference] as const] : [];
  }));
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
    if (offsetMoves(e.offset?.i) || offsetMoves(e.offset?.j)) { f.add('eccentricities'); if (e.type === 'frame') f.add('memberEndOffsets'); }
    if (rigidAlongItself(e.offset, placed.get(e.nodeI as never), placed.get(e.nodeJ as never))) f.add('rigidArms');
    if (e.type === 'frame' && (movesInPlan(e.offset?.frame, e.offset?.i) || movesInPlan(e.offset?.frame, e.offset?.j))) f.add('membersOffTheirNodes');
    const compositeOf = e.sectionId === undefined ? undefined : compositeReference.get(e.sectionId);
    if ((e.stiffness?.iy ?? 1) !== 1 || (e.stiffness?.iz ?? 1) !== 1 || (compositeOf !== undefined && compositeOf !== e.materialId)) f.add('scaledMemberInertia');
    if (e.type === 'frame' && e.sectionId !== undefined && offAxis.has(e.sectionId)) f.add('bentOffAxisSection');
    const beamTurned = turnedBeamFeature(e, placed, turnedSections, () => familyOf(e.materialId));
    if (beamTurned) f.add(beamTurned);
    if (e.rollAngle === 0 && e.localYx !== undefined && ((e.sectionId !== undefined && offAxis.has(e.sectionId)) || e.bracing?.top?.length || e.bracing?.bottom?.length || offsetMoves(e.offset?.i) || offsetMoves(e.offset?.j))) f.add('membersReversedInPro');
    if (e.type === 'frame' && !e.behaviour && e.variableSection && e.variableSection.sectionJ !== e.sectionId) f.add('variableSectionMembers');
    const fam = familyOf(e.materialId);
    if (fam === 'steel' && e.type === 'frame' && !e.behaviour && e.variableSection) f.add('taperedSteelMembers');
    if (fam === 'timber' || fam === 'aluminium') f.add('timberOrAluminiumMembers');
    if (fam === 'steel') {
      steel++;
      const shape = e.sectionId === undefined ? undefined : sectionShape.get(e.sectionId);
      if (shape === 'C' || shape === 'U') f.add('steelChannelMembers');
      if (shape === 'I' || shape === 'H') f.add('steelIHMembers');
      if (shape === 'RHS' || shape === 'CHS') steelTubes++;
      if (!e.tensionConnection?.i || !e.tensionConnection?.j) steelWithoutConnection++;
      if ((e.unbracedLength ?? 0) > 0 || e.bracing?.top?.length || e.bracing?.bottom?.length) steelDeclaredLb++;
      if ([e.tensionConnection?.i, e.tensionConnection?.j].some((c) => c?.kind === 'bolted' && (staggerGiven(c.stagger) || (c.connected === 'all' && c.webLines === 0)))) steelChainEnd++;
      if (e.sectionId !== undefined && solidRound.has(e.sectionId)) steelSolidRound++;
      if ((e as { steelSlenderness?: { pretensioned?: boolean } }).steelSlenderness?.pretensioned) steelPretensioned++;
    } else if (fam === 'concrete' || e.reinforcement) {
      if (!designedAsBefore(e, nodeAt, sectionAt, facesOnConcrete)) f.add('concreteMembersNotRectangles');
      concrete++;
      if (f.has('space3D') && e.type !== 'truss' && e.type !== 'cable' && (e.reinforcement || seismicFrameSetup)) f.add('seismicFrameAssessment');
    }
  }
  if (steel) {
    f.add('steelMembers');
    const cirsoc301 = steelCode === null || steelCode.startsWith('cirsoc301');
    if (LATE_LOAD_FAMILIES.has(loadFamilyOf(roles as never) ?? '') && steelCodeOf(s).from === 'loads') f.add('steelCodeFromLoads');
    if (steelCodeOf(s).from === 'home') f.add('steelCodeFromConcrete');
    if (cirsoc301) {
      f.add('steelCirsoc301');
      if (steelWithoutConnection) f.add('steelTensionWithoutConnection');
      if (steelDeclaredLb) f.add('steelDeclaredUnbracedLength');
      if (steelChainEnd) f.add('steelStaggeredOrUnboltedWebEnd');
      if (steelSolidRound) f.add('steelSolidRoundBars');
      if (steelPretensioned) f.add('steelPretensionDeclared');
      if (steelTubes) f.add('steelTubes');
    }
  }
  if (['beam', 'column', 'slab', 'wall'].some(kind => s.designData?.exposure?.[kind] === 'ground')) f.add('groundFacingMemberCover');
  if (s.designData?.columnEndZones === true) f.add('projectColumnEndZones');
  if (Object.keys(s.designData?.specialElements?.masonry ?? {}).length) f.add('masonryWallDesign');
  if (MASONRY_READS_TENSION.has(s.designData?.specialElements?.masonrySheet?.code ?? masonryCodeBeside(s.regulations?.roles?.seismic?.adapterId ?? ''))
    && values(s.groups).some((g) => (g.data as { kind?: string; typology?: string } | undefined)?.kind === 'wall' && (g.data as { typology?: string }).typology === 'masonry')) f.add('masonryWallsByTmsOrEc6');
  if (concrete || s.designData?.stairs?.length || values(s.footings).length ||
      [...values(s.quads), ...values(s.plates)].some(shell => shell.materialId !== undefined && familyOf(shell.materialId) === 'concrete')) f.add('concreteBarSchedule');
  if (f.has('concreteBarSchedule') && concreteCodeDeclared(s)) f.add('concreteCodeAsDeclared');
  if (concrete) {
    f.add('concreteMembers');
    if (elements.some(e => e.type === 'frame' && familyOf(e.materialId) === 'concrete' && e.sectionId !== undefined && ['T', 'invL'].includes(sectionShape.get(e.sectionId) as string))) f.add('concreteTeeMembers');
    const flangeBeams = (s.designData?.designOptions ?? s.designData?.rcSheets)?.flangeBeams;
    if ((s.designData?.designOptions?.flange ?? s.designData?.rcSheets?.flange) === true && !(Array.isArray(flangeBeams) && !flangeBeams.length) && /^(cirsoc|aci318-19)/.test(sheetConcreteOf(s))) f.add('slabAsBeamFlangeUnderAci');
    if (!/^(cirsoc|aci318-19)/.test(sheetConcreteOf(s))) f.add('concreteSheetsByAnotherCode');
    if (EUROCODE_CONCRETE.has(sheetConcreteOf(s))) f.add('concreteSheetsByEurocode');
    if (f.has('space3D') && hasRotatedConcreteJoint(s, elements.filter(e => familyOf(e.materialId) === 'concrete' || !!e.reinforcement))) f.add('rotatedConcreteJoint');
    const diagonals = new Map<number, Set<number>>();
    for (const q of values(s.quads)) {
      if (q.nodes?.length !== 4) continue;
      for (let i = 0; i < 4; i++) {
        const n = q.nodes[i]!, ends = diagonals.get(n) ?? new Set<number>();
        ends.add(q.nodes[(i + 2) % 4]!);
        diagonals.set(n, ends);
      }
    }
    if (elements.some(e => (familyOf(e.materialId) === 'concrete' || !!e.reinforcement) && diagonals.get(e.nodeI)?.has(e.nodeJ))) f.add('concreteSlabDiagonal');
    if (hasIndividualNearLevelFlange(s, e => familyOf(e.materialId) === 'concrete' || !!e.reinforcement)) f.add('individualNearLevelFlange');
    if (concreteUnderAciOrCirsoc(s)) f.add('concreteMembersUnderAciOrCirsoc');
    if (concreteCode === null || concreteCode.startsWith('cirsoc')) f.add('cirsoc201');
    if (concreteCode === 'aci-aisc') f.add('aci318');
  }
  if (values(s.footings).length) f.add('footings');
  if (values(s.footings).some(value => {
    const footing = value as { supportedNodeIds?: number[]; straps?: { nodeId?: number }[] };
    return (Array.isArray(footing.supportedNodeIds) && footing.supportedNodeIds.length > 0)
      || (Array.isArray(footing.straps) && footing.straps.some(strap => typeof strap?.nodeId === 'number'));
  })) f.add('secondaryFootingReactions');
  if (['minX', 'maxX', 'minY', 'maxY'].some(side => s.designData?.propertyLines?.[side] === true)) f.add('savedFootingPropertyLines');
  if (f.has('savedFootingPropertyLines') || values(s.footings).some(value => {
    const footing = value as { straps?: unknown; anchor?: unknown } | null;
    return (Array.isArray(footing?.straps) && footing.straps.length > 0)
      || (Array.isArray(footing?.anchor) && footing.anchor.some(x => x === -1 || x === 1));
  }) || Object.values(s.designData?.rcSheets?.footingSetup ?? {}).some(setup =>
    setup?.balance === 'strap' || setup?.position === 'corner' || setup?.position === 'edge')) f.add('strappedFootings');
  const sheetConcrete = s.designData?.rcSheets?.code;
  if (['ec2', 'ec2-uk'].includes(s.designData?.foreignCodes?.concrete ?? '') ||
      ['en1992-1-1', 'bs-en1992-1-1', 'ce2021-concrete', 'ntc2018-concrete'].includes(sheetConcrete ?? '') || f.has('enServiceBasis')) f.add('ec2ColumnDesign');
  if (f.has('ec2ColumnDesign') && [...elements, ...values(s.quads), ...values(s.plates)].some(e => {
    if (e.materialId === undefined) return false;
    const family = familyOf(e.materialId), material = materials.get(e.materialId);
    return (family === 'concrete' || family === 'unknown') && (concreteFc(material) ?? 0) > 50;
  })) f.add('highStrengthEc2Flexure');
  if (s.designData?.foreignCodes?.concrete === 'ec2-uk') f.add('ukConcreteDesign');
  if ((s.designData?.placement as { reference?: unknown } | undefined)?.reference === 'slabAxis') f.add('slabAxisPlacement');
  if (unifiedPlates() && (s.designData?.stirrupDiaMm != null || s.designData?.wallBarDiaMm != null)) f.add('specifiedBarDiameters');
  if (tableCovers() && (concrete || values(s.footings).length) && !s.designData?.covers) f.add('defaultDesignCovers');
  const jd = s.jointDesigns;
  if (jd && (Array.isArray(jd) ? jd.length : typeof jd === 'object' && Object.keys(jd as object).length)) f.add('jointDesigns');
  const ownJoints = (jd as { joints?: Array<{ nodeId?: number; choices?: { typology?: { kind?: string } | null } }> } | undefined)?.joints ?? [];
  if (ownJoints.some((j) => ['shearTab', 'basePinned'].includes(j?.choices?.typology?.kind ?? ''))) f.add('jointsOfNoMoment');
  if (ownJoints.some((j) => ['endPlate', 'knee', 'apex', 'gusset'].includes(j?.choices?.typology?.kind ?? '') && elements.filter((e) => e.nodeI === j.nodeId || e.nodeJ === j.nodeId).length > 1)) f.add('jointsOfSeveralMembers');
  if (ownJoints.some((j) => ['basePinned', 'baseFixed'].includes(j?.choices?.typology?.kind ?? ''))) f.add('jointBases');

  const quads = values(s.quads);
  if (unifiedPlates()) {
    if (values(s.groups).some(g => {
      const data = g.data as { stair?: unknown; liveOccupancy?: unknown } | undefined;
      return g.kind === 'physicalMember' && !!(data?.stair || data?.liveOccupancy);
    })) f.add('physicalStairOccupancy');
    const jambs = new Set(values(s.sections).filter(section => section.name === 'Jamba 15×15').map(section => section.id));
    if (jambs.size && elements.some(e => e.sectionId !== undefined && jambs.has(e.sectionId)
      && values(s.groups).some(g => (g.data as { kind?: string } | undefined)?.kind === 'wall'
        && g.members?.nodes?.includes(e.nodeI) && g.members.nodes.includes(e.nodeJ)))) f.add('galleryLiftJamb');
  }
  if (sevenStoreyCoreMissingSupport(s)) f.add('sevenStoreyCoreMissingSupport');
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
  const assemblies = Array.isArray(s.detailing?.assemblies) ? s.detailing.assemblies : [];
  if (inactivePlacementRules(s.designData)) f.add('inactivePlacementRules');
  if (ignoresAdoptedReinforcement(s.designData)) f.add('ignoredAdoptedReinforcement');
  const sheetRows = Object.keys(s.designData?.rcSheets?.adopted ?? {});
  if (/^(cirsoc|aci318-19)/.test(sheetConcreteOf(s))
    && (values(s.footings).length || s.designData?.rcSheets?.foundationSystem || sheetRows.some(key => key.startsWith('footing:')))) {
    f.add('sheetFootings');
    if ((Array.isArray(s.loadCases) ? s.loadCases : []).some(c => ['W', 'Wa', 'E'].includes(c?.type ?? '') || c?.spectral)) f.add('sheetFootingsUnderLateralLoads');
  }
  if (assemblies.some(a => a?.kind === 'beamLine') || sheetRows.some(key => key.startsWith('beam:') || key.startsWith('line:'))) f.add('savedBeamDetailing');
  if (assemblies.some(a => Array.isArray(a?.marks) && a.marks.some(mark => mark && typeof mark === 'object' && 'diameterMm' in mark && typeof mark.diameterMm === 'number' && mark.diameterMm > 32))) f.add('largeBvbsMark');
  if (assemblies.some(a => Array.isArray(a?.marks) && a.marks.length > 0) || sheetRows.length > 0) f.add('savedBarSchedule');
  if (values(s.groups).some(g => (g.data as { kind?: string } | undefined)?.kind === 'wall')) f.add('wallInModel');
  if (s.detailing?.floorReadings?.walls?.length || (Array.isArray(s.detailing?.assemblies) &&
    s.detailing.assemblies.some(a => Array.isArray(a?.families) && a.families.some(r => r?.family === 'wall')))) f.add('savedWallDesign');
  if (quads.length || values(s.plates).length || values(s.solidShells).length) f.add('shells');
  if (shellsBesideWalls(s) && NO_STEEL_LIMIT_IN_SLABS.has(concreteCodeInForce({ own: s.designData?.rcSheets?.code, foreign: s.designData?.foreignCodes?.concrete, roles: s.regulations?.roles as never }).code)) f.add('slabsWithoutSteelLimit');
  if (mode !== 'pro' && (quads.length || values(s.plates).length)) f.add('shellsInBasic');
  const physicalPlates = new Set<number>();
  const quadThickness = new Map(s.quads);
  const triangleThickness = new Map(s.plates);
  for (const entry of Array.isArray(s.groups) ? s.groups : []) {
    const group = entry?.[1];
    const slab = group?.data as { kind?: string; meshAtSolve?: { panel?: unknown } } | undefined;
    if (group?.kind === 'physicalMember' && slab?.kind === 'slab' && Array.isArray(slab.meshAtSolve?.panel) && slab.meshAtSolve.panel.length === 4) f.add('deferredSlabPanels');
    const surface = plateSurfaceOf({ data: entry?.[1]?.data as Record<string, unknown> });
    if (!surface) continue;
    if ((group?.data as { kind?: string } | undefined)?.kind === 'wall' && Array.isArray(surface.edgeSupports) && surface.edgeSupports.length) f.add('wallEdgeRestraints');
    const q = group?.members?.quads ?? [], p = group?.members?.plates ?? [];
    if ((!unifiedPlates() && !q.length && !p.length)
      || q.some(id => quadThickness.get(id)?.thickness !== surface.thickness)
      || p.some(id => triangleThickness.get(id)?.thickness !== surface.thickness)) f.add('physicalDesignThickness');
    if (surface.springs != null) f.add('physicalPlateSprings');
    if (surface.offset && (entry[1]?.data as { kind?: string } | undefined)?.kind === 'wall' && movesInPlan(surface.offset.frame, surface.offset)) f.add('membersOffTheirNodes');
    physicalPlates.add(entry[0]);
    if (surface.loops.length > 1) f.add('plateOpeningLoops');
    if (surface.loops.length > 1 && Array.isArray(surface.arcMids)) {
      const end = surface.loops.reduce((sum, count) => sum + count, 0);
      if (surface.arcMids.some(i => Number.isInteger(i) && i >= surface.loops[0]! && i < end)) f.add('curvedPlateOpenings');
    }
  }
  if (f.has('space3D') && (f.has('plateOpeningLoops') || leavesAnOpening([...values(s.quads), ...values(s.plates)].map((q) => q.nodes ?? []), nodeAt))) f.add('slabOpenings');
  addPlateEditFeatures(s, physicalPlates, f);
  if (values(s.groups).some((g) => SLAB_SYSTEMS.has(String((g?.data as { typology?: unknown } | undefined)?.typology)))) f.add('slabSystems');
  // The shells of a slab, a stair or a ramp, which face up whatever order they were drawn in (`model/shell-facing.ts`).
  if (values(s.groups).some((g) => ['slab', 'stair', 'ramp'].includes(String((g?.data as { kind?: unknown } | undefined)?.kind)) && ((g?.members?.quads?.length ?? 0) + (g?.members?.plates?.length ?? 0) > 0 || plateSurfaceOf({ data: g?.data as Record<string, unknown> }) !== null))) f.add('slabLikeShells');
  if (physicalPlates.size) {
    f.add('physicalPlateDefinitions');
    if (hasStoodUpSlab(s, physicalPlates)) f.add('slabStoodUp');
    if (hasSubthresholdPlateOffset(s, physicalPlates)) f.add('physicalPlateSubthresholdOffsets');
    if (hasPhysicalPlateCellFields(s, physicalPlates)) f.add('physicalPlateCellFields');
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
  // PRO meshes before the analysis a plate whose shells came coarser than its mesh size (`coarseAsModelled`); a shell no plate holds yet gets the default size.
  if (unifiedPlates() && mode === 'pro') {
    const at = new Map((Array.isArray(s.nodes) ? s.nodes : []).map((e) => [e?.[0], e?.[1]] as const));
    if (physicalPlates.size) f.add('unifiedPlateSurfaceMesh');
    const sizeOf = plateMeshSizes(s);
    const long = (key: string, ns: number[] | undefined) => (ns ?? []).some((a, k) => {
      const p = at.get(a), q = at.get(ns![(k + 1) % ns!.length]!);
      return !!p && !!q && Math.hypot((q.x ?? 0) - (p.x ?? 0), (q.y ?? 0) - (p.y ?? 0), (q.z ?? 0) - (p.z ?? 0)) > 1.5 * (sizeOf.get(key) ?? DEFAULT_PLATE_MESH.size);
    });
    const shellsWithKeys = [...shellEntries(s.quads, 'q'), ...shellEntries(s.plates, 'p')];
    if (shellsWithKeys.some(([key, sh]) => long(key, (sh as { nodes?: number[] } | undefined)?.nodes))) f.add('unifiedCoarseShellRemesh');
  }
  if ([...quads, ...values(s.plates)].some((q) => offsetMoves(q?.offset))) f.add('eccentricities');
  if (mode !== 'pro' && is3DWorkspace(mode) && f.has('eccentricities')) f.add('offsetsInBasic');

  const supports = values(s.supports);
  if (supports.some(support => support.plateSpring === true)) f.add('physicalPlateSprings');
  if (values(s.sections).some((section) => {
    const composition = (section as { composition?: { profileName?: string; arrangement?: string } }).composition;
    return composition?.arrangement === 'doubleBack' && /^AISC L/.test(composition.profileName ?? '');
  })) f.add('aiscAnglePairs');
  if (supports.some(sp => isSupportType(sp.type) && sp.type.startsWith('roller'))) f.add('rollerSupports');
  if (supports.some(sp => sp.dofRestraints && isSupportType(sp.type) && sp.type !== 'custom3d')) f.add('namedSupportRestraintMasks');
  if (supports.some(sp => sp.dofRestraints || ['pinned', 'rollerX', 'rollerY', 'guidedX', 'guidedZ'].includes(sp.type ?? ''))) f.add('supportsHoldingTurn');
  if (f.has('space3D') && elements.length && !values(s.quads).length && !values(s.plates).length && values(s.nodes).every(n => Math.abs(n.z ?? 0) <= 1e-9) && supports.every(sp => isPlaneSupportType(sp.type))) f.add('planeModelInSpace');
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
  const onMembers = new Set<unknown>(constraints.length ? elements.flatMap((e) => [e.nodeI, e.nodeJ]) : []);
  const onShells = new Set<unknown>(constraints.length ? [...values(s.quads), ...values(s.plates)].flatMap((shell) => shell.nodes ?? []) : []);
  const columns = constraints.length ? columnReach(elements, placed, turnedSections) : new Map<unknown, number>();
  const slabTies = new Set((Array.isArray(s.footprintLinks) ? s.footprintLinks : []).map((l) => l?.index));
  if (constraints.some((c, k) => rigidOverDistance(c, placed) && !slabTies.has(k) && !widensAColumn(c, placed, columns, onMembers, onShells))) f.add('rigidArms');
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
  const weights = (s.massSource as { weights?: Array<{ on?: string; region?: { kind?: string } }> } | undefined)?.weights;
  if (mode === 'pro' && (weights?.some((w) => w.on === 'members' && w.region?.kind === 'box')
    || featureLoads(s.loads).some(({ data: d }) => typeof d?.carrier === 'number' && typeof d.nodeId === 'number' && elementById.get(d.carrier)?.nodeJ === d.nodeId))) f.add('massReadOnMemberPieces');
  const nodeById = new Map(Array.isArray(s.nodes) ? s.nodes : []);
  if (hasShortOffAxisStrap(s, nodeById)) f.add('shortOffAxisStrap');
  const axialMembers = new Set(elements.filter((e) => e.type === 'truss' || e.type === 'cable').map((e) => e.id));
  const cases = Array.isArray(s.loadCases) ? s.loadCases : [];
  if (globalAxes() && cases.some(c => c.axisNamed === true)) f.add(GLOBAL_AXES_EVIDENCE);
  if (cases.some((c) => c.alternatives?.startsWith('move:'))) f.add('movingLoads');
  if (s.includeSelfWeight || s.analysis?.selfWeight?.length) f.add('selfWeight');
  if (f.has('steelMembers') && s.analysis?.perCombination !== 'pdelta' && HELD_LATE.has(steelCodeOf(s).code)) f.add('swaySteelOnLinearAnalysis');
  const coldFormed = () => values(s.sections).some((x) => isColdFormedSection(x as Parameters<typeof isColdFormedSection>[0]));
  if ((f.has('steelMembers') && (!HELD_LATE.has(steelCodeOf(s).code) || coldFormed())) || elements.some((e) => { const c = (e as { composite?: { kind?: string } }).composite; return !!c && c.kind !== 'beam'; })) f.add('steelOnItsOwnDeflection');
  if (f.has('steelMembers') && steelCodeOf(s).code === 'is800-2007') f.add('steelIs800');
  if (elements.length && s.analysis?.perCombination === 'pdelta') f.add('combinationsByPDelta');
  if (f.has('steelMembers') && s.analysis?.perCombination === 'pdelta' && (f.has('contactElements') || f.has('cableMembers') || supports.some((x) => x.curves)) && coldFormed()) f.add('coldFormedOneWayPDelta');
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
  if (loadsCode === 'asce7-22-loads' && (roles.loads?.settings?.reductionElementKind === 'other' && roles.loads.settings.applyLiveReduction === true
    || cases.some(c => c.type === 'L' && c.reduction?.elementKind === 'other' && c.reduction.ratio < 1))) f.add('usSlabReduction');
  if (cases.some(c => needsManualOccupancyReview(loadsCode, c.type, c.reduction))) f.add('manualOccupancyReduction');
  if (needsOccupancyReview(loadBasis)) f.add('possibleOccupancySubstitution');
  const loadNoteKeys = new Set(Array.isArray(loadBasis?.derivation) ? loadBasis.derivation.map(n => n?.key) : []);
  const usCategory = Array.isArray(loadBasis?.derivation)
    ? loadBasis.derivation.find(note => note?.key === 'loads.asce7.seismic.derivation.category')?.params : undefined;
  if (usCategory && usCategory.sdc !== 'A') {
    const saved = roles.seismic?.settings?.codeInput as { systemKey?: string } | undefined;
    const key = usCategory.systemKey ?? saved?.systemKey;
    const levels = Array.isArray(loadBasis?.levels) ? loadBasis.levels.map(l => l?.elevation) : [];
    const z = levels.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    if (typeof key !== 'string' || typeof usCategory.sdc !== 'string' || !/^[B-F]$/.test(usCategory.sdc) ||
        !z.length || z.length !== levels.length || !systemPermitted(key, usCategory.sdc as Sdc, Math.min(...z), Math.max(...z))) {
      f.add('unverifiedUsSeismicSystem');
    }
  }
  if (loadNoteKeys.has('loads.ec.snow.basis') || ['en1991-1-3', 'en1991-1-3-uk'].includes(roles.snow?.adapterId ?? '') && roles.snow?.settings?.enabled === true) f.add('ecRoofSnow');
  if (loadNoteKeys.has('loads.asce7.snow.derivation.pf') || roles.snow?.adapterId === 'asce7-22-snow' && roles.snow?.settings?.enabled === true) f.add('usRoofSnow');
  if (quads.length && (loadNoteKeys.has('loads.ec.snow.basis') ||
    (['en1991-1-3', 'en1991-1-3-uk'].includes(roles.snow?.adapterId ?? '') && roles.snow?.settings?.enabled === true))) {
    try {
      if (gravityLayout(savedGravityModel(s), { mode: 'width', tributaryWidth: 1 }).roofQuads.size) f.add('ecShellRoofSnow');
    } catch (error) {
      if (!(error instanceof EngineMessageError)) throw error;
      f.add('ecShellRoofSnow');
    }
  }
  if (['loads.asce7.seismic.derivation.weight', 'loads.asce7.seismic.derivation.weight22', 'loads.ec.seismic.level', 'loads.ec.seismic.levelRoof', 'loads.tr.seismic.derivation.mass'].some(key => loadNoteKeys.has(key))) f.add('familySeismicMassCentre');
  if (loadNoteKeys.has('loads.asce7.wind.derivation.qh')) f.add('usRoofWind');
  if (loadNoteKeys.has('loads.ec.wind.basic')) f.add('ecFacadeWind');
  if (loadNoteKeys.has('loads.ec.seismic.period')) {
    const levels = Array.isArray(loadBasis?.levels) ? loadBasis.levels : [];
    const elevations = levels.map(l => l?.elevation).filter((z): z is number => typeof z === 'number' && Number.isFinite(z));
    const top = Math.max(...elevations);
    if (!elevations.length || top - Math.min(...elevations) > 40 ||
        !levels.some(l => l?.elevation === top && Number(l.weightKN) > 0)) f.add('ecEmpiricalPeriodHeight');
  }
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
  const arch = s.designData?.architecture;
  if (s.designData?.stairs?.length || arch?.walls?.length || arch?.rooms?.length
    || loads.some(load => loadGenerationOwner(load.data?.generatedBy) === 'plan')) f.add('loadProducerHistory');
  if (loads.some(l => loadGenerationOwner(l.data?.generatedBy) === 'independent') ||
    values(s.groups).some(g => g?.kind === 'floorLoad' && loadGenerationOwner((g.data as { generatedBy?: unknown } | undefined)?.generatedBy) === 'independent')) f.add('independentlyGeneratedLoads');
  const storedLoads = rawStoredLoads === s.loads ? loads : featureLoads(rawStoredLoads);
  if (orphanedBatchAssignment(s, storedLoads, constraints)) f.add('orphanedBatchAssignment');
  if (mode === 'pro' && restrictedMemberForceTable(s)) f.add('restrictedMemberForceTable');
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
  const windMembers = new Set<number>();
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
      if (['W', 'Wa'].includes(type)) {
        f.add('generatedWindLoads');
        if ((t === 'distributed' || t === 'distributed3d') && typeof d.elementId === 'number') windMembers.add(d.elementId);
      }
      if (type === 'S' && t === 'nodal3d' && nonZero(d.fz) && (roles.snow?.adapterId === 'ts498-1997-snow' || loadNoteKeys.has('loads.tr.snow.derivation.pk0'))) f.add('turkishSnowPointLoads');
      if (type === 'S' && t === 'distributed3d' && d.frame === 'global' && (nonZero(d.qZI) || nonZero(d.qZJ))) {
        const member = elementById.get(d.elementId as number);
        const start = member && nodeById.get(member.nodeI!);
        const end = member && nodeById.get(member.nodeJ!);
        if (start && end && (start.z ?? 0) !== (end.z ?? 0)) f.add('globalInclinedSnow');
      }
      if (type === 'E') generatedSeismic = true;
      if (['D', 'L', 'Lr'].includes(type)) {
        if (t === 'surface3d') shellGravity = true;
        if (t === 'distributed3d' || t === 'distributed') memberGravity = true;
      }
    }
  }
  if (windMembers.size) {
    const elevations = [...new Set([...nodeById.values()].map(n => n?.z ?? 0))].sort((a, b) => a - b);
    const rank = new Map(elevations.map((z, i) => [z, i]));
    for (const id of windMembers) {
      const member = elementById.get(id);
      const i = member && nodeById.get(member.nodeI), j = member && nodeById.get(member.nodeJ);
      if (i && j && Math.abs(rank.get(i.z ?? 0)! - rank.get(j.z ?? 0)!) > 1) {
        f.add('windMemberAcrossLevel');
        break;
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
    if (hasBoundedRafterGap(savedGravityModel(s))) f.add('roofShellFrameLinks');
  }
  if (widthMode && (memberGravity || generatedSeismic)) f.add('generatedWidthGravity');
  const floorDefs = values(s.groups).filter(g => g?.kind === 'floorLoad');
  if (floorDefs.some(group => {
    const def = group.data as { distribution?: string; perPlanArea?: boolean; dir?: unknown } | undefined;
    return def?.distribution === 'slab' && def.perPlanArea && Array.isArray(def.dir);
  })) f.add('directionalPlanFloor');
  if (!unifiedPlates() && floorDefs.length) {
    const liveZones = new Set(floorDefs.flatMap(g => {
      const def = g.data as { fromZone?: number; role?: string } | undefined;
      return typeof def?.fromZone === 'number' && (def.role === undefined || def.role === 'live') ? [def.fromZone] : [];
    }));
    if (Array.isArray(s.groups) && s.groups.some(entry => {
      if (!entry || !liveZones.has(entry[0]) || entry[1]?.kind !== 'loadZone') return false;
      const use = (entry[1].data as { use?: ZoneUse } | undefined)?.use;
      return typeof use?.occupancy === 'string' && !use.none && use.provenance !== 'suggested'
        && !Number.isFinite(use.manualQ) && !findOccupancy(use.occupancy);
    })) f.add('unpublishedZoneLiveLoads');
  }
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
    if (f.has('space3D')) {
      const combinedCases = new Set(factorLists.flatMap(factors => factors.map(term => term?.caseId)));
      if (cases.some(c => !c.reference && c.solve !== false && !combinedCases.has(c.id))) f.add('listedStandaloneSpatialCase');
    }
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
