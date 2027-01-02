import { startingInfo } from '../model/project-setup';
import { projectStart } from './project-start';
import { authoredWallStrip, remapFootingNodes, snapshotWallStrip, type StoredFooting } from '../model/foundation/footing-nodes';
import { resolveWallStrips } from '../model/foundation/wall-strip';
import { batchedList } from './batched-list.svelte';
import { is3DWorkspace, isAnalysisMode } from '../utils/workspace';
import { ModelInputError, migrateModelConstraints, modelInputRefusal, requireCombinationInput, requireLoadInput, requireModelInput, requireStoredProjectInput, requireStructureInput, supportWithStoredId } from '../engine/model-input-numbers';
import { canonicalizeLoadAliases, canonicalizeModelAliases, NO_RELEASE } from '../model/canonical-aliases';
import { accountingProjection, scenarioSurfaceAdjustment } from '../engine/accounting-source';
import { defaultDesignData, tableCovers } from '../model/design-data';
import { migrateStoredDesignData } from '../model/stored-design-data';
import { globalAxes } from '../features';
import type { SupportType } from '../model/support-types';
import { caseNameShown, combinationNameShown } from '../axes/case-names';
import { namesDirection } from '../axes/frame';
import { planeName } from '../axes/user-names';
import { te } from '../i18n/engine-text';
import type { NonlinearSolveOptions } from '../engine/solver-pool';
import { migrateStoredDecisions } from '../design-contract/decisions';
import { migrateArcLocalAxes } from '../model/curved-member';
import {
  defaultCodeSettings, migrateCodeSettings, type ProjectCodeSettings,
} from '../codes/project-code-settings';
import { engineFailureMessage } from '../engine/engine-unavailable';
import { loadCasesInUse } from '../model/loads/load-cases-in-use';
import { refreshRatios } from '../section/drawn';
import {
  emptyDetailingStore, migrateDetailingStore, type DetailingStore,
} from '../engine/detailing/assembly';
import { migrateRegulations, REGULATIONS_SCHEMA_VERSION, type StoredRegulations } from '../codes/roles';
import { regulationsForCountry } from '../codes/country-defaults';
import { workingCountry } from './working-country';
import { defaultLoadCases, defaultCombinations, DEFAULT_CASE_NAME_KEYS, DEFAULT_STEEL_NAME_KEY } from '../model/default-loads';
import {
  cloneStoredJointDesigns, type StoredJointDesigns,
} from '../connection/joint-choices';
import type { RevisionVector } from '../codes/revisions';
export type SettleReason = 'edit' | 'restore' | 'read';
import {
  defaultFootingMatPreferences, migrateFootingMatPreferences, migrateFootings, newFooting,
  type Footing, type FootingMatPreferences,
} from '../model/footing';
import { DEFAULT_COVER } from '../engine/design/member-context';
import { DOF_SPRING, dofRestraintsOfType3D, supportConfiguration, is3DSupportType, hasYRollerMaskOnZRoller, type SpringKey } from '../model/support-3d';
import {
  emptyGeotechnical, migrateGeotechnical, newSoilProfile,
  type ProjectGeotechnical, type SoilProfile,
} from '../model/geotechnical';
// Model store - manages the structural model
import type { KinematicResult } from '../engine/kinematic-2d';
import {
  refreshCanonicalSections as refreshCanonicalSectionsImpl,
  restoreCanonicalSections,
  resolveDefaultSection,
  resolveOnCreate,
  resolveAndMirror,
} from './canonical-sections';
import type { SolverInput, FullEnvelope, AnalysisResults } from '../engine/types';
import type { SolverInput3D, AnalysisResults3D, FullEnvelope3D, Constraint3D, ConnectorElement } from '../engine/types-3d';
/** Groups that are load definitions, written into model loads by case (`store/defined-loads.ts`). */
const DEFINED_LOAD_KINDS = new Set<string>(['floorLoad', 'curveLoad']);

export type { ConnectorElement };
import { restoreFootprintLinks, savedFootprintLinks } from '../model/building/footprint-link-owners';
import type { ModelSnapshot, SnapshotKind } from './history.svelte';
import { normalizeMassSource, type MassSource } from '../engine/dynamics/mass-source';
import { pruneScopes, scopeBundle3D, type ResultScopes } from '../engine/result-scopes';
import type { CombinationRule } from '../engine/loads/combination-rules';
import { isCompositeCase } from '../engine/loads/combination-cases';
import { onSegmentAtNode, splitElementLoads, segmentFields, memberLoadGeometry } from '../model/edit/member-split';
import { LOAD_TARGET, indexLoadsByTarget, type IndexedTarget, type LoadTargetIndex } from '../model/loads/load-target-index';
import { variableCutSection, variableRefusal } from '../section/variable';
import { findCoincidentNode } from '../engine/mesh-weld';
import { NodeIndex } from '../model/edit/node-index';
import { weldTolerance } from '../model/weld-tolerance';
import { getFixture, is2DFixture, is3DFixture } from '../templates/fixture-index';
import { loadFixture, validateFixtureReferences, type JSONModel } from '../templates/load-fixture';
import { inferLoadCaseType } from '../engine/combinations-service';
import { constraintsAcrossDepth, constraintsInXZ, planeConstraintRefusal } from '../engine/constraint-2d-remap';
import { addsLoop, singleSolveModel } from '../engine/case-effects';
import { subdivideForAnalysis, type Subdivision } from '../model/edit/analysis-subdivision';
import { t } from '../i18n';
import { GRAVITY_SELF_WEIGHT, planSelfWeight, type SelfWeightLoad } from '../engine/analysis-settings';
import { type ModelData, shellsRequirePro3D, validateAndSolve2D, validateAndSolve2DAsync, buildSolverInput2D, validateAndSolve3D, validateAndSolve3DAsync, linearSolveInput3D, buildSolverInput3D as buildSolverInput3DFn, solveCombinations2D, solveCombinations3D as solveCombinations3DFn, solveCombinations3DParallel as solveCombinations3DParallelFn } from '../engine/solver-service';
import { solveCasesOnly2D, solveCasesOnly3D } from '../engine/solver-service';
import { computeInfluenceLine as computeInfluenceLineFn } from '../engine/influence-service';
import { checkStretch, checkPosition, editKeepsPlace, loadedLength } from '../model/loads/load-stretch';
import { to2D, remapNodalLoad2D, remapMoment2D, type DrawPlane } from '../geometry/plane-projection';
import { asPlaneSupport, spaceSupportInPlane } from '../geometry/plane-support';
import { tp } from '../i18n';
import { type Element3DMetadata, type MemberOffset } from '../model/element-3d-metadata';
import type { ModelProvenance } from '../model/provenance';
export type { MemberOffset, MemberOffsetVec } from '../model/element-3d-metadata';
import { uiStore } from './ui.svelte';
import { requirePlanarPointMoment } from '../engine/member-point-loads';
import { memberFrame3D } from '../engine/member-loads';
import { hasMemberOffset, offsetHelperNodes, type OffsetExpansion } from '../engine/member-offsets';
import { transverseSign } from '../engine/transverse-sign-2d';
import type { PlanarMomentFields } from '../engine/planar-point-load';
import { plainDeepCopy } from '../utils/plain-deep-copy';
// Cycle-safe: switch-2d imports this module, but resetSwitchBackup is a
// hoisted function declaration and is only ever CALLED at runtime (clear(),
// below), never during module initialisation.
import { materializeStandingPlaneModel } from './materialize-space';
import { reverseElementInModel } from './reverse-element';
import { resetSwitchBackup } from './switch-2d';

export interface Node {
  plateShapeOwner?: number;
  id: number;
  x: number;
  y: number;
  z?: number;  // 3D coordinate (default 0 for 2D models)
  /** A name of the user's ("A1", "cumbrera"), beside the number; absent when there is none. */
  name?: string;
}

export interface Material {
  id: number;
  name: string;
  e: number;  // MPa
  nu: number;
  rho: number; // kN/m³
  fy?: number; // MPa (yield stress for stress verification)
  /** MPa: ultimate tensile strength. The steel checks read it (rupture, bearing, net section). */
  fu?: number;
  /**
   * A concrete's specified compressive strength f'c, MPa. Older projects kept it in `fy`, and
   * `concreteFc` (`model/design-data.ts`) reads `fy` when this is absent.
   */
  fc?: number;
  /**
   * Coefficient of thermal expansion, 1/°C. Absent: the family's (`engine/thermal-alpha.ts`),
   * and the engine's 1,2·10⁻⁵ when the family cannot be told.
   */
  alpha?: number;
  /**
   * Which catalogued grade this material came from, when it came from one.
   *
   * Stored rather than inferred from `name`: a user can rename a material to
   * anything, and reading a designation back out of a label is the kind of
   * guess this codebase avoids elsewhere. Absent means "not from the
   * catalogue", which is a real state and not a missing value — nothing that
   * reads this should warn about its absence.
   */
  gradeId?: string;
  /** Entered by the user's own numbers: as deliberate as a catalogued grade, so a profile never swaps it. */
  userDefined?: boolean;
  /** Timber reference design values, MPa: the material is timber and is designed by CIRSOC 601. */
  timber?: import('../engine/design/materials/timber').TimberReference;
  /**
   * Maximum nominal coarse-aggregate size, mm, or null when the project has not stated it.
   *
   * This lives on the MATERIAL, not on the regulation settings. It is a property of the
   * concrete mixture — CIRSOC 200 territory — and CIRSOC 201-2025 §25.2.1 merely consumes
   * it inside the minimum clear-spacing rule. Having the regulation panel own it was a
   * category error: it made the value look like a code choice rather than a mix design.
   *
   * `null` is meaningful and persisted: it is what keeps the fallback visible as an
   * assumption on every subsequent open instead of baking 20 mm in permanently.
   */
  maxAggregateSizeMm?: number | null;
  /**
   * Additional transverse bar-spacing margin above the regulatory minimum, mm.
   *
   * A PROJECT decision, not a code one. CIRSOC's minimum clear spacing IS the construction
   * requirement and prescribes nothing further between parallel bars, so the default is
   * zero and the app never implies otherwise. An engineer raises it to get a more
   * conservative cage.
   *
   * Lives beside the aggregate size for the same reason that does: both are properties of
   * how the concrete gets placed, not of the regulation. `null` and `0` mean the same
   * thing here — no margin — but `null` records that the project never stated one.
   *
   * §26.6.2.1 cover and effective-depth tolerances are mandatory, prescribed, and entirely
   * separate from this.
   */
  spacingMarginMm?: number | null;
  /** Placed by shotcrete, which caps d_agg at 13 mm (§26.4.2.1(a)(13)). */
  shotcrete?: boolean;
}

export interface Section {
  id: number;
  name: string;
  a: number;  // m²
  iz: number; // m⁴ — moment of inertia about Z-axis (vertical)
  b?: number; // m
  h?: number; // m
  /**
   * `'Z'` is the lipped cold-formed zed, added because a Z could not otherwise be stored or
   * drawn: `createSectionShape` dispatches on this field, so a section without a literal here
   * has no outline. Field meanings follow `'C'` exactly — `t` is the lip LENGTH and `tl` the lip
   * thickness — so nothing else about a Z section is new. See `profiles/cold-formed.ts`.
   */
  shape?: 'I' | 'H' | 'U' | 'L' | 'RHS' | 'CHS' | 'rect' | 'generic' | 'T' | 'invL' | 'C' | 'Z';
  tw?: number;  // m - espesor alma (web thickness)
  tf?: number;  // m - espesor ala (flange thickness)
  t?: number;   // m - espesor pared (wall thickness, hollow sections) / lip length (C-channel)
  tl?: number;  // m - lip thickness (C-channel only)
  iy?: number;  // m⁴ — moment of inertia about Y-axis (horizontal) (3D only)
  j?: number;   // m⁴ — torsional constant Saint-Venant (3D only)
  rotation?: number;  // degrees — rotation of section profile around bar axis (0-360)
  /**
   * Shear areas, so members deform in shear too (`section/shear-areas.ts`): from the geometry,
   * always recomputed, or declared. Absent: flexural only, which is how every section solved
   * before this existed.
   */
  shearAreas?: import('../section/shear-areas').ShearAreaSpec;
  /**
   * A, Iy, Iz and J are the section, as given, and its name is only a label: the catalogue is
   * not consulted, even when the name matches a profile in it. For a model written as code or
   * brought from another program, where the numbers are the other program's and a catalogue
   * outline of the same name (with its own fillets and rounding) would quietly change the
   * stiffness. A drawn section or an explicit polygon still wins.
   */
  declared?: boolean;
  /**
   * Which catalogue family this section was picked from (IPE, W, UPN...).
   *
   * Same reasoning as `Material.gradeId`: recorded at selection time, never
   * parsed back out of the name. It is what lets the app tell whether a
   * section/steel pairing matches what mills actually roll.
   */
  profileFamily?: string;
  /**
   * A composite column's section (`model/building/catalogue-section.ts`): what it is made of. Its
   * a, iz and iy are already in its concrete's units; this says which profile and how.
   */
  composite?: { kind: import('../model/building/catalogue-section').CompositeKind; profile: string; concreteId?: number };
  /**
   * Whether the section is rolled or welded, as the user declares it. Absent: not declared.
   *
   * CIRSOC 301 reads it in the flange's residual stress (Fr = 69 or 114 MPa, F.2.7), in the
   * flange cases of Tabla B.4.1 (1/2, 11/12) and in F.3.2a/b. It is never inferred from
   * `profileFamily` or from a drawing: a family names how a profile is usually made, not how
   * this one is. Undeclared, the steel check evaluates both and holds the member when the two
   * verdicts differ (`engine/codes/argentina/cirsoc301-verdict.ts`).
   *
   * Like `profileFamily`, a share link does not carry it (`utils/url-sharing.ts`).
   */
  fabrication?: 'rolled' | 'welded';
  /**
   * How a PARAMETRIC section was built: which template, and the numbers typed into it.
   *
   * ── What it is not ────────────────────────────────────────────────
   *
   * Not `composition`. That field names parts of the CATALOGUE — `profileName` is documented as
   * "exact catalogue name" — and a section built from a template has no catalogue part to name.
   * Writing one would be the defect `composition` exists to close: the make-up of a section
   * stated in a string nobody can act on.
   *
   * Not provenance either. `ModelProvenance` records where a whole MODEL came from; this is a
   * property of one section, and a project can mix a built section with catalogue picks.
   *
   * ── What it buys, stated precisely ────────────────────────────────
   *
   * The derived numbers were already stored: `a`, `iy`, `iz`, `j`, plus `shape` and the
   * thicknesses. What was NOT stored is the INPUT, and three things follow from that:
   *
   *   1. **A built section cannot be edited.** Reopening a project, the only way to change a web
   *      thickness is to delete the section and retype every parameter, because nothing recorded
   *      what they were.
   *   2. **Its origin is unanswerable.** A catalogue pick carries `profileFamily`, an assembly
   *      carries `composition`, and a built section carried neither — so "where did this come
   *      from" had no answer for exactly one of the three ways a section can be created.
   *   3. **A parameter the apply path forgets is invisible.** The lipped channel is the live case:
   *      `computeSectionProperties` takes `tl` — lip thickness — as its own input and returns it,
   *      the apply path dropped it, and `createSectionShape`'s `case 'C'` falls back to the FLANGE
   *      thickness when it is absent. So the properties were computed from one lip and the outline
   *      drawn with another, and the two agreed only while a user left them equal. With the inputs
   *      travelling on the section, that class of loss is detectable instead of silent.
   *
   * ── Declarative, like `composition` ───────────────────────────────
   *
   * Nothing in the properties path reads it. `a`/`iy`/`iz`/`j` on this section stay
   * authoritative, and the canonical resolver is not handed a second opinion about the geometry.
   * It is a record of an input, not a source of truth about an output.
   *
   * ── Where it persists, and where it does not ──────────────────────
   *
   * Optional, so every stored model predating it stays valid — and `snapshot()` spreads the
   * section wholesale while `restore()` copies it, so `.ded`, undo/redo and tab capture carry it
   * with no change to any of them.
   *
   * A SHARE LINK does not. `compressV2` in `utils/url-sharing.ts` encodes a section as the
   * positional tuple `[id, name, a, iz, {s,b,h,w,f,t,iy,j,rot}]`, which has never carried `tl`,
   * `profileFamily` or `composition` either — so an assembly shared by URL already comes back
   * without its make-up. Widening that format is a separate, versioned decision
   * (`SHARE_VERSION`); `built-section-contract.test.ts` pins the current loss so it is a stated
   * limitation and not a surprise.
   */
  built?: {
    /** Template id from `data/section-shapes.ts`, e.g. `I-custom`, `hollow-rect`, `C-custom`. */
    shapeType: string;
    /** The parameters as entered, in the units that template declares (metres for lengths). */
    params: Record<string, number>;
  };
  /**
   * What this section is MADE OF, when it is an assembly of catalogue profiles.
   *
   * ── The defect this closes ────────────────────────────────────────
   *
   * The one industrial example in this repository carries its double angles as
   * `{ name: 'Col cord 2L75', shape: 'L', a: 0.00114 }` — the composition stated in the NAME
   * and nowhere a reader or a renderer can act on. The 3-D viewport therefore drew a
   * double-angle chord as a single fabricated I-beam, because with no `shape` it defaults to
   * one, and with `shape: 'L'` it would have drawn one angle where there are two.
   *
   * So the composition is data. It is DECLARATIVE and deliberately not geometry: nothing in
   * the properties path reads it, `a`/`iy`/`iz`/`j` on this section stay authoritative, and
   * `resolveCanonicalSection` continues to treat an assembly as properties-only. That
   * separation is load-bearing — a `shape` or a `polygon` on a compound section would make
   * the canonical resolver rebuild ONE part's outline and silently replace the assembly's
   * properties with it.
   *
   * Present on every generated section, `single` included, so a reader never has to infer
   * "one profile" from the absence of a record.
   */
  composition?: {
    /** Exact catalogue name of the part, e.g. `UPN 100`. */
    profileName: string;
    /** Arrangement id — see `engine/generators/built-up-section.ts`. */
    arrangement: string;
    /** Gap between the parts, mm. Zero for a single profile. */
    gapMm: number;
  };
  /**
   * Explicit canonical outline, in metres, section coordinates.
   *
   * When present this IS the section's geometry — it wins over `shape` and
   * over any catalogue lookup, and nothing is inferred from the name. Absent
   * means the geometry comes from `shape` plus dimensions, or the section is
   * properties-only. See `lib/section/canonical.ts`.
   */
  polygon?: Array<[number, number]>;
  /** Holes in `polygon`, same units and frame. */
  holes?: Array<Array<[number, number]>>;
  /**
   * A section drawn from parts, each placed, rotated and with its own material.
   *
   * When present it IS the geometry, like `polygon`, and the parts are the input the editor
   * reopens. See `lib/section/drawn.ts`.
   */
  drawn?: import('../section/drawn').DrawnSection;
  /**
   * Solver-ready canonical state, resolved at the edges (create, edit,
   * catalogue selection, migration, load) and read synchronously by
   * `buildSolverInput`.
   *
   * Resolving inside solver preparation would make that path async or risk
   * publishing unverified numbers, so it is cached here with a `digest` that
   * identifies the exact geometry it came from. See `lib/section/state.ts`.
   */
  canonical?: import('../section/state').SectionState;
}

/** Which relative translation a 2D sliding joint releases at an element end.
 *  - `x`: along local member axis (axis='local') or world X (axis='global').
 *  - `z`: perpendicular to the member (axis='local') or world Z (axis='global'). */
export type SlideKind = 'x' | 'z';
/** Frame the sliding direction is measured in. `local` follows the member, so
 *  inclined members slide along/perpendicular to their own axis. */
export type SlideAxisMode = 'global' | 'local';

/** Per-end release on a frame element.
 *  Rotational/torsional (the classic hinge):
 *  - `mz`: strong-axis bending release (the only rotation 2D models can release).
 *  - `my`: weak-axis bending release (3D only — has no DOF in 2D, ignored).
 *  - `t`:  torsion release (3D only — has no DOF in 2D, ignored).
 *  Translational (Basic 2D sliding joint):
 *  - `slide`: releases the chosen relative translation at this end while the
 *    perpendicular translation and rotation stay tied. The solver realizes this
 *    via a coincident helper node + equalDOF/linearMPC (see sliding-joints.ts);
 *    there is no element-level translational condensation. `undefined` = no slider.
 *  - `slideAxis`: `global` or `local` frame for `slide` (default `global`).
 *  Trusses ignore the moment flags; `slide` still applies. */
export interface Release {
  my: boolean;
  mz: boolean;
  t: boolean;
  slide?: SlideKind;
  slideAxis?: SlideAxisMode;
}

export { NO_RELEASE };

/** Basic 3D internal joint: per-element-end relative-DOF release mask.
 *  Six global DOFs in solver order [0]=dx [1]=dy [2]=dz [3]=θx [4]=θy [5]=θz;
 *  `true` = that relative DOF is RELEASED (free), `false` = tied between the
 *  member end and its joint node. This is an INTERNAL release (not a support to
 *  ground): the solver realizes it with a coincident helper node +
 *  eccentricConnection whose `releases` mask is exactly `dof` (see
 *  expand-joints-3d.ts). undefined / all-false = rigid connection. */
export interface Joint3D {
  dof: [boolean, boolean, boolean, boolean, boolean, boolean];
}

/** Convenient labels for the six relative DOFs of a 3D joint, in mask order. */
export const JOINT3D_DOF_LABELS = ['dx', 'dy', 'dz', 'θx', 'θy', 'θz'] as const;

/** True if a joint mask releases at least one DOF. */
export function jointHasRelease(j: Joint3D | undefined): boolean {
  return !!j && j.dof.some(Boolean);
}

import type { ProvidedReinforcement } from '../design-contract/reinforcement';
export type { RebarGroup, RebarLayer, StirrupDef, LongBarGroup, BeamContinuity, BeamRegions, ColumnReinforcement, ProvidedReinforcement } from '../design-contract/reinforcement';

export function isInteriorSplit(t: number): boolean {
  return t > 1e-9 && t < 1 - 1e-9;
}

export interface SteelSlendernessData { dynamicActions?: boolean; sizedByTension?: boolean; pretensioned?: boolean }

export interface Element extends Element3DMetadata {
  id: number;
  /** A name of the user's ("V101", "C3 PB"), beside the number; absent when there is none. */
  name?: string;
  type: 'frame' | 'truss';
  nodeI: number;
  nodeJ: number;
  /**
   * A section that changes along the member: `sectionId` is end I's, `sectionJ` end J's, and the
   * section between them is their blend as geometry (`section/variable.ts`). Solved as `segments`
   * prismatic pieces and reported as one member (`engine/variable-members.ts`). PRO, frames.
   */
  variableSection?: { sectionJ: number; segments?: number };
  materialId: number;
  sectionId: number;
  releaseI: Release;
  releaseJ: Release;
  // Basic 3D internal joints — per-end relative-DOF release masks (undefined = rigid).
  jointI?: Joint3D;
  jointJ?: Joint3D;
  // PRO: provided reinforcement for RC design verification
  reinforcement?: ProvidedReinforcement;
  /** Inactive, tension only or compression only (`engine/member-behaviour.ts`). Absent: linear. */
  behaviour?: import('../engine/member-behaviour').MemberBehaviour;
  /**
   * A cable's pretension, kN: its tension on the drawn chord under its own weight alone, from
   * which the engine sets its unstressed length (#527). Absent: the chord is the unstressed length.
   */
  cablePretension?: number;
  /**
   * The members this one lies over and was kept with ("Keep both" on the overlap question,
   * `model/edit/connection-questions.ts`): not asked about again, on this open or the next.
   * Read only by that question; the analysis and the diagnostics do not look at it.
   */
  keptOver?: number[];
  /** Factors on A, Iy, Iz and J for the analysis only; the section itself is not changed. */
  stiffness?: import('../engine/member-behaviour').StiffnessModifiers;
  /** Semi-rigid ends: rotational stiffness about local y and z, kN·m/rad (`engine/expand-semi-rigid-3d.ts`). */
  semiRigid?: import('../engine/expand-semi-rigid-3d').SemiRigid;
  /**
   * The curve this member belongs to, when it was drawn as one.
   *
   * The solver has straight elements and no curved beam, so an arc is
   * MATERIALISED as a chain of them — which is what every package does. The
   * tag is what keeps that chain one thing afterwards: without it a curve
   * becomes twelve unrelated bars the moment it is drawn, and re-meshing,
   * editing or deleting it means finding them by eye.
   *
   * See `lib/model/curved-member.ts`. Carries no analysis meaning: the solver
   * sees straight members and is not told about this.
   */
  arc?: {
    id: number; spec: import('../model/curved-member').ArcSpec;
    /**
     * 1: the member's local axes were set by the arc rule of #418 (`arcMemberLocalY`) — when it
     * was built, or by the one-time read-migration of an arc saved before. Absent: an arc from
     * before #418, which `migrateArcLocalAxes` migrates once. Never migrated again after that, so
     * a member set back to automatic axes stays automatic through undo, redo and reopening.
     */
    axes?: 1;
  };
  /**
   * Stated unbraced length for lateral-torsional buckling, m — where the member is braced
   * against it more often than its geometry shows. Replaces the deduced `Lb`, never `L`; see
   * `engine/steel/unbraced-length.ts`. Absent: deduced.
   */
  unbracedLength?: number;
  /**
   * Effective-length factors for flexural buckling, about the section's strong and weak axes.
   * Absent: 1,0 — right for a braced frame, and for a sway frame analysed with the direct
   * analysis method; a sway frame checked on a first-order analysis needs the user's K.
   */
  kStrong?: number;
  kWeak?: number;
  /**
   * How each end is joined, for tension rupture on Ae = An·U (CIRSOC 301 D.3, B.4.2.2): bolted or
   * welded, which elements are connected, bolts and lines (`engine/steel/tension-connection.ts`).
   * Absent, or an end absent: not described, and rupture is NOT EVALUATED — never Ae = Ag.
   * End I/J follow the member: a reversal swaps them, a split keeps each on its own segment.
   */
  tensionConnection?: import('../engine/steel/tension-connection').MemberTensionConnection;
  /**
   * Angles in compression (CIRSOC 301 §E.5, §E.6): how a single angle is loaded at its ends, and
   * the spacing and kind of a double angle's intermediate connectors (`engine/steel/angle-section.ts`).
   * Absent: the angle's compression check is NOT EVALUATED, by name.
   */
  angleCompression?: import('../engine/steel/angle-section').AngleCompressionInput;
  /**
   * Steel bracing beyond `unbracedLength`: where each flange is held, m from this element's start
   * node or `continuous` (the top flange for sagging, the bottom one for hogging), read along the
   * member's run (`flange-bracing.ts`), and the lengths for flexural buckling about each axis.
   */
  bracing?: import('../engine/steel/flange-bracing').SteelBracing;
  /**
   * Where the transverse load acts on a steel I or channel, for CIRSOC 301 F.2.2: on the web or
   * the bottom flange (F.2.4a…F.2.6a) or on the top flange (F.2.4b…F.2.6b). Absent: not declared,
   * and the check reads the top flange, the lower capacity, holding the member where only the other
   * reading would pass (`cirsoc301-verdict.ts`).
   */
  steelLoadHeight?: 'web' | 'topFlange';
  /**
   * What CIRSOC 301 D.1 and E.2 need beyond the geometry: dynamic actions other than wind (limits
   * 250 and 150), a member sized by tension (no compression limit), a pretensioned cable or round bar
   * (no tension limit). Absent: none of them, and the check says so.
   */
  steelSlenderness?: SteelSlendernessData;
  /** How a cold-formed member is held and supported, for CIRSOC 303 (`codes/argentina/cirsoc303.ts`). */
  coldFormed?: import('../engine/codes/argentina/cirsoc303').ColdFormedDeclarations;
  /** A steel-concrete member (filled or encased column, beam under a slab): AISC 360-10 Chapter I. */
  composite?: import('../engine/design/materials/composite').CompositeSpec;
  /** The slab this member is a rib of (`model/building/slab-ribs.ts`): designed with that slab's system, never as a member. */
  slabRib?: number;
}

/** Element fields only the steel checks read: edited on the design channel, so the solve survives them. */
export const STEEL_CHECK_FIELDS = ['bracing', 'steelSlenderness', 'coldFormed'] as const;
export type SteelCheckField = typeof STEEL_CHECK_FIELDS[number];

/** A camera the user named: where it stands and what it looks at, in scene coordinates. */
export interface SavedView {
  id: number;
  name: string;
  position: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
  /** How it was being looked at, beyond the camera. Absent on views saved before it existed. */
  display?: SavedViewDisplay;
}

/** The rest of a view: projection, zoom, what was hidden, what the labels showed, the colours. */
export interface SavedViewDisplay {
  camera: 'perspective' | 'orthographic';
  orthoZoom?: number;
  hidden?: { elements: number[]; shells: string[] };
  labels: { nodes: boolean; members: boolean; memberLabel: string; lengths: boolean; shells: boolean };
  colourBy?: string;
  /** Categories not drawn as they are: in halftone or hidden (`store/view-categories`). Absent: all drawn. */
  categories?: Partial<Record<import('./view-categories.svelte').ViewCategory, import('./view-categories.svelte').CategoryState>>;
  /** How members are drawn: lines, thick bars, extruded sections or the physical geometry. */
  style?: 'wireframe' | 'solid' | 'sections' | 'physical';
}

export type ReleaseEnd = 'i' | 'j';
/** Boolean rotational/torsional release axes (excludes the non-boolean slide fields). */
export type ReleaseAxis = 'my' | 'mz' | 't';

export type { SupportType } from '../model/support-types';

export interface Support {
  plateSpring?: true;
  id: number;
  nodeId: number;
  type: SupportType;
  /** Holds the node down, never up: released where its reaction would pull (`engine/member-behaviour.ts`). */
  uplift?: boolean;
  /**
   * Multilinear springs: force against displacement per global direction, [m, kN] pairs from the
   * origin, the same both ways. Solved by the engine's soil-structure iteration.
   */
  curves?: Partial<Record<'x' | 'y' | 'z', Array<[number, number]>>>;
  kx?: number; // kN/m
  ky?: number; // kN/m
  kz?: number; // kN·m/rad (2D rotation spring / 3D rotation-Z spring)
  dx?: number; // prescribed ux (m)
  dz?: number; // prescribed uz (m)
  dry?: number; // prescribed rotation about Y (rad)
  dy?: number; // legacy alias for prescribed uz (m)
  drz?: number; // legacy alias for prescribed rotation about Y (rad)
  angle?: number;    // ángulo en grados (solo para rollers) — 0 = horizontal
  isGlobal?: boolean; // true = ejes globales (default), false = ejes locales
  // 3D-specific fields
  drx?: number;  // prescribed rotation about X (rad, 3D)
  krx?: number;  // kN·m/rad — torsional spring (3D)
  kry?: number;  // kN·m/rad — rotation about Y spring (3D)
  krz?: number;  // kN·m/rad — rotation about Z spring (3D)
  // Inclined support (3D): normal vector of constraint plane
  normalX?: number;
  normalY?: number;
  normalZ?: number;
  isInclined?: boolean;
  // Per-DOF 3D configuration (overrides 'type' for 3D solver when present)
  dofRestraints?: {
    tx: boolean; ty: boolean; tz: boolean;
    rx: boolean; ry: boolean; rz: boolean;
  };
  dofFrame?: 'global' | 'local';
  dofLocalElementId?: number;  // Element ID for local axis reference
}

export interface NodalLoad {
  id: number;
  readonly nodeId: number;
  fx: number; // kN
  fz: number; // kN
  my: number; // kN·m
  fy?: number; // legacy alias
  mz?: number; // legacy alias
  caseId?: number; // load case ID (default: 1)
}

export interface DistributedLoad {
  id: number;
  readonly elementId: number;
  qI: number; // kN/m at node I (or at position a if partial)
  qJ: number; // kN/m at node J (or at position b if partial)
  caseId?: number;
  angle?: number;     // degrees, rotation from base direction (default 0)
  isGlobal?: boolean; // false=local coords (default), true=global coords
  a?: number; // start position from node I (m). Default: 0 (full length)
  b?: number; // end position from node I (m). Default: L (full length)
}

export interface PointLoadOnElement {
  id: number;
  readonly elementId: number;
  a: number; // distance from node I (m)
  p: number; // kN (perpendicular, local coords)
  px?: number; // kN (axial, local coords — positive = tension toward J)
  my?: number; // kN·m (moment at position a — positive = CCW)
  mz?: number; // legacy alias
  enteredZeroMoment?: true;
  caseId?: number;
  angle?: number;     // degrees, rotation from base direction (default 0)
  isGlobal?: boolean; // false=local coords (default), true=global coords
}

export interface ThermalLoad {
  id: number;
  readonly elementId: number;
  dtUniform: number;  // °C (uniform temperature change)
  dtGradient: number; // °C, ΔT(bottom face) − ΔT(top face), top = drawn local z (the course's ∇T·h)
  /** °C, ΔT(−y face) − ΔT(+y face): the gradient across local y, side to side (space models). */
  dtGradientY?: number;
  /**
   * An initial axial strain, elongation positive (a lack of fit, shrinkage): solved as the
   * temperature change that gives it, ε/α, which is exact (`member-thermal.ts`). Shown as a strain.
   */
  strain?: number;
  /** The code that generated it (`apply-load-plan.ts`). */
  generatedBy?: string;
  caseId?: number;
}

// ─── 3D Load Types ──────────────────────────────────────────────

export interface NodalLoad3D {
  id: number;
  readonly nodeId: number;
  fx: number; fy: number; fz: number;  // kN (global)
  mx: number; my: number; mz: number;  // kN·m (global)
  /** The code that generated it (`apply-load-plan.ts`): what "replace" removes, and nothing typed by hand. */
  generatedBy?: string;
  caseId?: number;
  /** Written by a stored definition (a floor load, `floor-definitions.ts`), regenerated from it. */
  fromDef?: number;
  /**
   * The member whose end it sits at and whose load it is, which carries its mass
   * (`mass-source.ts`): a floor's share past a side's end, at a re-entrant corner (`floor-loads.ts`).
   */
  carrier?: number;
}

export interface DistributedLoad3D {
  id: number;
  readonly elementId: number;
  /**
   * Which axes qX, qY, qZ are along (`engine/member-loads.ts`): the member's local ones (the
   * default), the global ones per metre of member, or the global ones per metre of projection.
   */
  frame?: import('../engine/member-loads').MemberFrame;
  qXI?: number; qXJ?: number; // kN/m along local x (axial) or global X
  qYI: number; qYJ: number;  // kN/m in local Y (or global Y) at node I/J
  qZI: number; qZJ: number;  // kN/m in local Z (or global Z) at node I/J
  a?: number; b?: number;     // partial load positions (m from node I)
  /** The code that generated it (`apply-load-plan.ts`): what "replace" removes, and nothing typed by hand. */
  generatedBy?: string;
  caseId?: number;
  /** Written by a stored definition (a floor load, `floor-definitions.ts`), regenerated from it. */
  fromDef?: number;
}

export interface PointLoadOnElement3D {
  id: number;
  readonly elementId: number;
  a: number;    // distance from node I (m)
  py: number;   // kN in local Y (global Y when `frame` is global)
  pz: number;   // kN in local Z (global Z when `frame` is global)
  /** kN along the member, I → J (global X when `frame` is global). */
  px?: number;
  /** kN·m about the local axes (the global ones when `frame` is global). */
  mx?: number; my?: number; mz?: number;
  /** The axes the components are along: the member's (default) or the global ones (`member-point-loads.ts`). */
  frame?: import('../engine/member-point-loads').PointFrame;
  vehicleAxle?: true;
  caseId?: number;
}

/**
 * A tendon in a member, stated by its force and its eccentricity at the ends and the middle, a
 * parabola through the three: solved as its equivalent loads on the member (`prestress.ts`), the
 * anchor forces and moments at the ends and the transverse load of the curvature along it.
 * Eccentricities in m along local −z (below the axis of a member whose z is up).
 */
export interface PrestressLoad3D {
  id: number;
  readonly elementId: number;
  /** kN, the tendon's tension after losses. */
  force: number;
  eI: number; eM: number; eJ: number;
  caseId?: number;
}

/**
 * A displacement imposed on a supported node by a load case: scaled with the case's factor in a
 * combination, unlike a support's own settlement, which happens once (`settlement-case.ts`).
 * Global m and rad, on directions the support restrains.
 */
export interface NodeDisplacement3D {
  id: number;
  readonly nodeId: number;
  dx?: number; dy?: number; dz?: number;
  drx?: number; dry?: number; drz?: number;
  caseId?: number;
}

export interface SurfaceLoad3D {
  [scenarioSurfaceAdjustment]?: SurfaceLoad3D;
  id: number;
  /** The shell it acts on: a quad, or a triangular plate when `on` says so. */
  readonly quadId: number;
  readonly on?: 'plate';
  /**
   * kN/m². Without `frame`, downward (−Z) per true area, q positive down. With it, along the
   * shell's local z (`local`), or along `dir` per true (`global`) or projected (`projected`) area.
   * The field and the extent are `engine/shell-load-integration.ts`'s.
   */
  q: number;
  frame?: import('../engine/shell-load-integration').ShellLoadFrame;
  perPlanArea?: true;
  dir?: [number, number, number];
  /** q at each corner, in node order (replaces q). */
  qNodes?: number[];
  /** q linear in a global coordinate between two values, nothing outside them. */
  vary?: import('../engine/shell-load-integration').ShellLoadSpec['vary'];
  /** Only inside a polygon projected onto the shell, openings taken out. */
  region?: import('../engine/shell-load-integration').ShellLoadSpec['region'];
  /** Written by a stored definition (a floor load), regenerated from it: not edited by hand. */
  fromDef?: number;
  /** The code that generated it (`apply-load-plan.ts`): what "replace" removes, and nothing typed by hand. */
  generatedBy?: string;
  caseId?: number;
}

export interface ThermalLoadQuad3D {
  id: number;
  /** The shell: a quad, or a triangular plate when `on` says so. */
  readonly quadId: number;
  readonly on?: 'plate';
  dtUniform: number;  // °C uniform temperature change
  dtGradient: number; // °C gradient through thickness
  /** The code that generated it (`apply-load-plan.ts`): what "replace" removes, and nothing typed by hand. */
  generatedBy?: string;
  caseId?: number;
}

export type Load = (
  | { readonly type: 'nodal'; readonly data: NodalLoad }
  | { readonly type: 'distributed'; readonly data: DistributedLoad }
  | { readonly type: 'pointOnElement'; readonly data: PointLoadOnElement }
  | { readonly type: 'thermal'; readonly data: ThermalLoad }
  | { readonly type: 'nodal3d'; readonly data: NodalLoad3D }
  | { readonly type: 'distributed3d'; readonly data: DistributedLoad3D }
  | { readonly type: 'pointOnElement3d'; readonly data: PointLoadOnElement3D }
  | { readonly type: 'surface3d'; readonly data: SurfaceLoad3D }
  | { readonly type: 'thermalQuad3d'; readonly data: ThermalLoadQuad3D }
  | { readonly type: 'prestress3d'; readonly data: PrestressLoad3D }
  | { readonly type: 'displacement3d'; readonly data: NodeDisplacement3D }
) & { readonly data: { seismicGeneration?: 'static' | 'unverified' } };

export { LOAD_TARGET };
/** The node a load stands on; undefined for one on a member or a shell. */
export const loadNodeId = (l: Load): number | undefined =>
  LOAD_TARGET[l.type] === 'node' ? (l.data as { nodeId: number }).nodeId : undefined;
/** Whether a load stands on one of these shells by itself, not on whatever it was put `on`. */
const onShell = (l: Load, shells: { has(id: number): boolean }): boolean =>
  LOAD_TARGET[l.type] === 'shell' && shells.has((l.data as { quadId: number }).quadId) && !(l.data as { on?: unknown }).on;
/** The member a load stands on; undefined for one on a node or a shell. */
export const loadMemberId = (l: Load): number | undefined =>
  LOAD_TARGET[l.type] === 'member' ? (l.data as { elementId: number }).elementId : undefined;

export type LoadCaseType = string;

export interface LoadCase {
  autoLoadsRetired?: true;
  group?: string;
  snowBasis?: 'flatRoof';
  id: number;
  type: LoadCaseType;
  name: string;
  /**
   * Cases of one type sharing this key are patterns of one action — the balanced and the
   * unbalanced snow of one roof — and a combination takes one of them, not their sum
   * (`engine/loads/combination-cases.ts`). Absent: the case always adds.
   */
  alternatives?: string;
  /**
   * An arrangement of the action over part of the structure (a checkerboard, the spans each side
   * of a grid line, a partial snow load): it varies only where its action is the principal one
   * of a combination (`combination-cases.ts`).
   */
  pattern?: boolean;
  /**
   * What the action is, code-neutral: what a combination rule of any family and a design module
   * read (`codes/families/origin.ts`). The generator states it; absent, it follows the type.
   */
  category?: import('../codes/families/origin').ActionCategory;
  /**
   * Other cases this one takes in, each times a factor, besides its own loads: a composite case
   * (`engine/case-effects.ts`). Solved as one case, so a second-order or a nonlinear solve sees
   * the whole of it.
   */
  includes?: Array<{ caseId: number; factor: number }>;
  /**
   * A composite case the combination generator wrote for one of its combinations ("create as
   * composite cases", `store/generated-combinations.ts`): "replace generated loads" takes it back
   * with its combination once nothing else takes it, and a later run knows the combination.
   */
  generated?: boolean;
  /** A case of loads only to be taken in by others: not solved, nor listed in the results, on its own. */
  reference?: boolean;
  /** False: not solved on its own unless a combination needs it, nor listed in the results. */
  solve?: boolean;
  /**
   * Notional loads (`direct-analysis.ts` `notionalLoads`): a fraction of the gravity load of
   * another case at each node, horizontal along a direction. Written when solved.
   */
  notional?: { sourceCaseId: number; ratio: number; dir: '+X' | '-X' | '+Y' | '-Y' };
  /**
   * An imposed load's reduction for a case typed by hand: its loads times `ratio`, the one the
   * bound loads code gives for the tributary area, member and storeys stated, and the occupancy
   * of Table 4.1 its Lo and exclusions come from (`engine/loads/case-reduction.ts`).
   */
  reduction?: { slab?: import('../codes/families/load-codes').SlabReductionBasis; ratio: number; tributaryAreaM2: number; elementKind: string; floorsSupported: number; occupancyKey?: string; occupancyReviewed?: true };
  /** A response spectrum as this case's result (`engine/spectral-case.ts`): no loads of its own. */
  spectral?: import('../engine/spectral-case').SpectralCaseDef;
  /** Named by Stabileo with model axis letters ("Viento +X"): shown in the user's (`axes/case-names.ts`) until renamed. */
  axisNamed?: boolean;
  /** Renamed by the user, whose words stay as typed whatever the axes. */
  nameTyped?: boolean;
}

export interface LoadCombination {
  id: number;
  name: string;
  factors: Array<{ caseId: number; factor: number }>;
  /**
   * How the factored cases add: `linear` (the default), `srss` (the square root of the sum of their
   * squares) or `abs` (the sum of their absolute values), quantity by quantity.
   */
  method?: 'linear' | 'srss' | 'abs';
  /** The code, edition, rule and purpose of a generated combination: what design reads to know it is its own. */
  origin?: import('../codes/families/origin').CombinationOrigin;
  /** Read from a workbook Stabileo wrote, with no `origin`: its name follows the axes as a generated one does. */
  axisNamed?: boolean;
  /** Renamed by the user: a generated combination's name is otherwise shown in the user's axes (`axes/case-names.ts`). */
  nameTyped?: boolean;
}

/**
 * A named, persisted set of model entities.
 *
 * ── Why this is one schema and not several ─────────────────────────
 *
 * Before groups the model carried no storeys and no user sets: `member-grouping.ts`
 * DERIVES its bands from coordinates and refuses the grouping when the geometry cannot
 * support one honestly. That is the right answer for something nobody stated, and the
 * wrong one for something a user did state.
 *
 * What is stated needs somewhere to live, and everything that wants to live there has the
 * same shape: an identity, a name, and a set of entities. A saved selection has it. A
 * floor that a floor-load command targets has it. And a PHYSICAL MEMBER — the several
 * collinear bars that are one column to the engineer who drew it — has it too, plus two
 * rules of its own.
 *
 * So `kind` is the extension point, and it is the only one. A new kind brings new RULES
 * over data that already round-trips; it does not bring a new schema, a new snapshot
 * field, a new `.ded` migration and a new share-link encoding. That is the difference
 * between adding physical members later and migrating to them later.
 *
 * ── Unknown kinds survive ──────────────────────────────────────────
 *
 * `kind` is typed as the known values OR any string, on purpose. A file written by a
 * build that knows `physicalMember` must not lose its groups when opened by one that does
 * not. Dropping what you do not understand is how a project silently comes back smaller
 * than it was saved, and this codebase has paid for that lesson more than once.
 */
export type KnownGroupKind =
  /** A selection the user named and kept. Carries no rules beyond existing. */
  | 'selection'
  /** Collinear, contiguous bars that are one member to the engineer. Rules pending. */
  | 'physicalMember'
  /** A level, for floor loads and for reporting. */
  | 'floor'
  /**
   * A region a load acts in: its outline the group's nodes, in order; members it leaves out its
   * elements; its openings other zones (`data.openings`). `model/loads/floor-definitions.ts`.
   */
  | 'loadZone'
  /** A floor load kept as its definition and expanded when solved (`data`: `FloorLoadDef`). */
  | 'floorLoad';

/** Entities by family. A group may hold more than one, as a floor must. */
export interface GroupMembers {
  nodes?: number[];
  elements?: number[];
  plates?: number[];
  quads?: number[];
}

export interface ModelGroup {
  id: number;
  name: string;
  /** Known kinds autocomplete; any other string is accepted and preserved. */
  kind: KnownGroupKind | (string & {});
  /** `user` was stated. `derived` was computed and may be recomputed. */
  origin: 'user' | 'derived';
  members: GroupMembers;
  /**
   * Kind-specific data, kept verbatim.
   *
   * A build that does not know a kind cannot validate its data either, so it carries it
   * unread rather than discarding it. Known kinds read their own keys out of here.
   */
  data?: Record<string, unknown>;
}

export interface Plate {
  id: number;
  nodes: [number, number, number];
  materialId: number;
  thickness: number;
  /** Analytical mid-surface offset (eccentric). Solver-input only. */
  offset?: import('../model/element-3d-metadata').ShellOffset;
}

export interface Quad {
  id: number;
  nodes: [number, number, number, number];
  materialId: number;
  thickness: number;
  /** Analytical mid-surface offset (eccentric). Solver-input only. */
  offset?: import('../model/element-3d-metadata').ShellOffset;
  /** Solve as a degenerated-continuum CURVED shell (captures curvature) rather
   *  than a flat MITC4. Serialized to the engine's curvedShells. */
  curved?: boolean;
}

export type LiveStructureModel = Omit<StructureModel, 'loads' | 'constraints'> & {
  loads: readonly Load[];
  constraints: readonly Constraint3D[];
};

export interface StructureModel {
  name: string;
  nodes: Map<number, Node>;
  materials: Map<number, Material>;
  sections: Map<number, Section>;
  elements: Map<number, Element>;
  supports: Map<number, Support>;
  loads: Load[];
  loadCases: LoadCase[];
  combinations: LoadCombination[];
  plates: Map<number, Plate>;
  quads: Map<number, Quad>;
  /** Named, persisted sets of entities. See `ModelGroup`. */
  groups: Map<number, ModelGroup>;
  /**
   * Which load cases are mass for the dynamic analyses, and by how much.
   *
   * Absent means the project has not stated one, and the mass is self-weight alone — see
   * `engine/dynamics/mass-source.ts`. A code's rule or a user's table is a statement, like a
   * group, so a new project starts without one.
   */
  massSource?: MassSource;
  /**
   * Which combinations feed design and reports, and named envelopes. Absent means every
   * combination is active and there are no named envelopes. See `engine/result-scopes.ts`.
   */
  resultScopes?: ResultScopes;
  /** The project's own combination rules (`engine/loads/combination-rules.ts`). Absent: none. */
  combinationRules?: CombinationRule[];
  /** Named camera views, to come back to a part of the model. Absent: none saved. */
  views?: SavedView[];
  /** The structural grid and the named levels (`model/grid.ts`). Absent: none defined. */
  grid?: import('../model/grid').StructuralGrid;
  /** Dynamic analysis settings kept with the project: the time history. Absent: none stated. */
  dynamics?: { timeHistory?: import('../engine/dynamics/time-history-spec').TimeHistorySpec; spectra?: import('../engine/spectral-case').UserSpectrum[] };
  /** Deflection limits by member, group or kind (`engine/deflection-limits.ts`). Absent: beams at L/360. */
  deflectionLimits?: import('../engine/deflection-limits').DeflectionLimits;
  /**
   * The analysis rules: self-weight as a case load, how combinations with one-way behaviour are
   * formed, and linear or P-Delta per combination (`engine/analysis-settings.ts`). Absent: the
   * older rules, self-weight in every dead-load case and each combination solved on its own.
   */
  analysis?: import('../engine/analysis-settings').AnalysisSettings;
  /** Client, job, revisions and signatories (`model/project-info.ts`). Absent: none stated. */
  projectInfo?: import('../model/project-info').ProjectInfo;
  /** Text notes placed in the view (`model/annotations.ts`). Absent: none. */
  notes?: import('../model/annotations').ViewNote[];
  /** Background drawings laid at levels (`model/underlay.ts`). Absent: none. */
  underlays?: import('../model/underlay').Underlay[];
  /** The project's design data (`model/design-data.ts`). Absent: the defaults. */
  designData?: import('../model/design-data').StoredDesignData;
  /** Locks, last proposals and saved copies of the bars (`design-contract/decisions.ts`). */
  designDecisions?: import('../design-contract/decisions').StoredDecisions;
  constraints: Constraint3D[];
  /** Joint/spring/bearing primitives between two nodes — mirrors Rust top-level
   *  `connectors: HashMap<String, ConnectorElement>`. Surfaced as joint-style
   *  entries inside the existing structural-control workflow (not a separate
   *  top-level "Connectors" object family). */
  connectors: Map<number, ConnectorElement>;
  /**
   * Isolated spread footings.
   *
   * A modelled entity rather than a run-time dialog value, because a foundation that
   * cannot be reopened, re-checked, revised and drawn is not a deliverable. See
   * `model/footing.ts` for why inferring one under every support was refused.
   */
  footings: Map<number, Footing>;
  /**
   * Project ground conditions, referenced by footings rather than copied into them.
   *
   * A bearing pressure is a property of a stratum shared by many footings; burying it in
   * each one is how two footings end up verified against different soils by accident.
   * Absent on models saved before foundations existed — `migrateGeotechnical` turns that
   * into an EMPTY set, never a seeded stratum.
   */
  geotechnical?: ProjectGeotechnical;
  /**
   * Bottom-mat design preferences shared by every footing on the project.
   *
   * Absent on models saved before PR18-A. `migrateFootingMatPreferences` turns that into
   * 16 mm / 16 mm / AUTO_CODE_COMPLIANT — the values the invisible store constant was already
   * applying to those projects — so reopening one reproduces its numbers instead of
   * redesigning it under a new default.
   */
  footingMatPreferences?: FootingMatPreferences;
  /** Where the model came from (e.g. CAD-derived draft) and review status.
   *  Absent for hand-built models. */
  provenance?: ModelProvenance;
  /** Local-axis convention this model is evaluated under. The current (and only)
   *  convention is 'zUpStrongAxis': local z = global up projected ⊥ the member
   *  axis, so gravity bends about local y (My) and the section depth resists it.
   *  Models saved before this metadata existed load WITHOUT it and are then
   *  evaluated under the corrected convention (no legacy mode) — see file.ts. */
  localAxisConvention?: 'zUpStrongAxis';
  /**
   * Jurisdiction, adopted regulation editions and concrete data.
   *
   * Lives on the model rather than in a side store so it travels through every
   * persistence path for free — .ded save/open, tab capture/restore, URL sharing and
   * autosave all go through snapshot()/restore(). A project that records which edition
   * it was designed to is not optional metadata: it is what makes a stored certificate
   * interpretable later.
   *
   * Absent on models saved before this existed; `migrateCodeSettings` turns that into
   * an explicit CIRSOC 201-2005 project rather than silently adopting the 2025 default.
   */
  codeSettings?: ProjectCodeSettings;
  /**
   * Code-neutral regulation stack: one adapter bound per role.
   *
   * Supersedes `codeSettings`, which was CIRSOC-specific. `codeSettings` is retained only
   * so an older saved project can still be read and migrated; nothing writes it.
   */
  regulations?: StoredRegulations;
  /** The revision vector every downstream result is stamped against. */
  revisions?: RevisionVector;
  /**
   * The joint designs the project carries — I-06.
   *
   * On the model for exactly the reason `codeSettings` and `regulations` are: `.ded` save/open,
   * undo/redo, tab capture and autosave all go through `snapshot()`/`restore()`, so a field that
   * lives here travels all four for free and a field that lives in a side store travels none of
   * them. `jointDesignStore` held these in a `$state` Map and in nothing else, so twenty
   * designed joints were lost on closing the tab.
   *
   * Only the CHOICES, never a computed capacity. Absent on projects saved before this existed,
   * which reads as «no joints were designed» — the true answer for them.
   */
  jointDesigns?: StoredJointDesigns;
  /**
   * Coordinated detailing assemblies.
   *
   * Persisted with the model for the same reason codeSettings is: a coordinated floor
   * that has to be regenerated on every open is not a deliverable, and the engineer's
   * review record has to survive a save/load cycle or it is not a record.
   */
  detailing?: DetailingStore;
  /**
   * Run detailing automatically after a successful design run. Default ON (undefined is
   * treated as on), so a user who verifies a floor gets its bars without a second command.
   * Persisted with the model because it is a project decision, not a browser preference.
   */
  detailingAuto?: boolean;
  /** Project-level opt-out from bent-up (cranked) bars. */
  detailingBentUpOptOut?: boolean;
}

export type { AnalysisResults };
export type { AnalysisResults3D };

// ─── Influence Line Types ───────────────────────────────────────

export type InfluenceQuantity = 'Rz' | 'Ry' | 'Rx' | 'My' | 'Mz' | 'V' | 'M' | 'N' | 'ux' | 'uz' | 'ry';

export interface InfluenceLineResult {
  structuredDiagnostics?: import('../engine/types').StructuredDiagnostic[];
  /** What quantity is being tracked */
  quantity: InfluenceQuantity;
  /** Target node for reactions, or target element+position for V/M */
  targetNodeId?: number;
  targetElementId?: number;
  targetPosition?: number; // 0..1 along target element
  /** Data points: loadPosition (global x along structure) → quantity value */
  points: Array<{ x: number; y: number; elementId: number; t: number; value: number }>;
  /** The unit load's direction; absent is downward. */
  direction?: InfluenceDirection;
}

/** Which way the influence line's unit load acts: down, or across to +X. */
export type InfluenceDirection = 'vertical' | 'horizontal';

/**
 * The model fields recorded through the views undo channel (`_pushUndoView`), which undo restores
 * without retiring the solve (`restoreViewsOnly`). A setter that records through that channel
 * adds its field here.
 */
const VIEW_CHANNEL_FIELDS = ['views', 'grid', 'notes', 'underlays', 'designData', 'projectInfo', 'deflectionLimits'] as const;

/** Whether a floor-load definition wrote the load (`model/loads/floor-definitions.ts` `isDefinedLoad`). */
const isDefinedLoadData = (l: Load | undefined): boolean => (l?.data as { fromDef?: number } | undefined)?.fromDef !== undefined;


class FrozenPlainObject {
  constructor(value: object) {
    return Object.freeze(value);
  }
}

class PublishedDetailingBranch extends FrozenPlainObject {
  #published = true;

  static has(value: unknown): boolean {
    return value !== null && typeof value === 'object' && #published in value;
  }

  static publish(value: object): void {
    new PublishedDetailingBranch(value);
  }
}

const restoredDetailing = new WeakMap<DetailingStore, DetailingStore>();

function ownDetailing<T>(value: T): T {
  if (value === null || typeof value !== 'object' || PublishedDetailingBranch.has(value)) return value;

  const copies = new Map<object, object>();
  function copyBranch(branch: object): object {
    if (PublishedDetailingBranch.has(branch)) return branch;
    const existing = copies.get(branch);
    if (existing !== undefined) return existing;

    let copy: object;
    if (Array.isArray(branch)) {
      copy = branch.map(copyValue);
    } else {
      const fields = branch as Record<string, unknown>;
      const owned: Record<string, unknown> = {};
      for (const key of Object.keys(fields)) {
        const child = copyValue(fields[key]);
        if (key === '__proto__') {
          Object.defineProperty(owned, key, { value: child, enumerable: true });
        } else {
          owned[key] = child;
        }
      }
      copy = owned;
    }
    PublishedDetailingBranch.publish(copy);
    copies.set(branch, copy);
    return copy;
  }
  function copyValue(child: unknown): unknown {
    return child !== null && typeof child === 'object' ? copyBranch(child) : child;
  }
  return copyBranch(value) as T;
}

const emptyPublishedDetailing = ownDetailing(emptyDetailingStore());

function restoreDetailing(saved: DetailingStore | undefined): DetailingStore {
  if (saved === undefined) return emptyPublishedDetailing;
  const existing = restoredDetailing.get(saved);
  if (existing !== undefined) return existing;

  const restored = ownDetailing(migrateDetailingStore(saved).store);
  restoredDetailing.set(restored, restored);
  if (PublishedDetailingBranch.has(saved)) restoredDetailing.set(saved, restored);
  return restored;
}

function createModelStore() {
  /**
   * Where the project's own history comes from when a snapshot is taken.
   *
   * Late-bound in `store/index.ts`, exactly like `_setOnMutation` and `_setOnResultsPublish`,
   * because importing `project-provenance` here would close a cycle: it reaches
   * `design-run` → `verification` → `regulations`, and `regulations` reads `modelStore.model`
   * at module scope. The cycle is real — it fails at import time with
   * `Cannot read properties of undefined (reading 'model')` — and late binding is how this
   * store already solves it for its other cross-store hooks.
   */
  let _captureProvenance:
    (() => Pick<ModelSnapshot, 'exports' | 'manualEdits' | 'solvedWith' | 'pendingRecheckNotice'>) | null = null;

  const normalize2DSupportType = (type: SupportType): SupportType =>
    type === 'rollerY' ? 'rollerZ' : type;
  function writePlanarMoment(data: PlanarMomentFields, moment: number | undefined): void {
    delete data.mz;
    if ('enteredZeroMoment' in data) delete data.enteredZeroMoment;
    if (moment === undefined) delete data.my;
    else data.my = moment;
  }

  let detailing = $state.raw<DetailingStore | undefined>(emptyPublishedDetailing);
  const loadList = batchedList<Load>();
  const constraintList = batchedList<Constraint3D>();
  let authoredFootings = $state.raw(new Map<number, Footing>());
  /** A new project's codes are written into it, so it keeps them whoever opens it and wherever. */
  const countryRegulations = (): StoredRegulations => ({
    version: REGULATIONS_SCHEMA_VERSION,
    roles: regulationsForCountry(workingCountry()),
  });

  let model = $state<LiveStructureModel>({
    name: t('tabBar.newStructure'),
    regulations: countryRegulations(),
    projectInfo: startingInfo(projectStart()),
    nodes: new Map(),
    materials: new Map(),
    sections: new Map(),
    elements: new Map(),
    supports: new Map(),
    get loads() { return loadList.value; },
    set loads(value) { loadList.value = value; },
    loadCases: defaultLoadCases((type) => t(DEFAULT_CASE_NAME_KEYS[type])),
    combinations: defaultCombinations(),
    plates: new Map(),
    quads: new Map(),
    // A new project has no groups. Absent and empty mean the same here, unlike
    // `geotechnical`, because a group is something a user states and never a default.
    groups: new Map(),
    get constraints() { return constraintList.value; },
    set constraints(value) { constraintList.value = value; },
    connectors: new Map(),
    get footings(): Map<number, Footing> { return resolvedFootings; },
    // A new project has no strata, not one invented stratum. See migrateGeotechnical.
    geotechnical: emptyGeotechnical(),
    // Unlike the strata, the mat convention DOES get a starting value, and it is a preference
    // rather than a result: Ø16 both ways, spacing derived from the code. It is visible and
    // editable in the Foundations panel, which is the whole difference from the module
    // constant it replaces.
    footingMatPreferences: defaultFootingMatPreferences(),
    localAxisConvention: 'zUpStrongAxis',
    codeSettings: defaultCodeSettings(),
    get detailing() { return detailing; },
    set detailing(value) { detailing = ownDetailing(value); },
  });

  const resolvedFootings: Map<number, Footing> = $derived.by(() => resolveWallStrips(model, authoredFootings));

  let lastKinematicResult = $state<KinematicResult | null>(null);
  let modelVersion = $state(0);
  /**
   * Bumped whenever the whole model is replaced (restore: a file, a tab, an undo; or clear). A panel
   * that holds a draft of project data compares it to know the project under it changed, and must
   * not write its draft there.
   */
  let loadEpoch = $state(0);
  let projectEpoch = $state(0);
  const newProject = () => { projectEpoch++; _onNewProject?.(); };

  function canRemapDistributedLoadInXY(source: ModelData, load: DistributedLoad3D): boolean {
    if (load.qXI || load.qXJ || load.qZI || load.qZJ) return false;

    const member = source.elements.get(load.elementId);
    if (!member || hasMemberOffset(member)) return false;
    const spatial = memberFrame3D(source, member);
    if (!spatial || spatial.ni[2] !== 0 || spatial.nj[2] !== 0) return false;
    const dx = spatial.nj[0] - spatial.ni[0];
    const dy = spatial.nj[1] - spatial.ni[1];

    if (load.frame === 'global' || load.frame === 'projected') return dy === 0;
    return spatial.ax.ey[2] === 0 && spatial.ax.ez[2] * transverseSign(dx, dy) > 0;
  }

  function remapPlaneLoads(plane: DrawPlane, source: ModelData): Load[] {
    requireLoadInput(source.loads);
    return source.loads.map(l => {
      if (l.type === 'distributed3d') {
        const d = l.data;
        if (plane === 'xy' && !canRemapDistributedLoadInXY(source, d)) return l;
        const [qI, qJ] = plane === 'xy' ? [d.qYI, d.qYJ] : [d.qZI, d.qZJ];
        const interval = plane === 'xy' ? { a: d.a, b: d.b } : {};
        return { type: 'distributed', data: { id: d.id, elementId: d.elementId, qI, qJ, caseId: d.caseId, ...interval } };
      }
      if (plane === 'xy') return l;
      // A planar nodal load is told in the drawing plane, as the canvas draws it and as every other planar load is read: read as global X, Y and about Z, its vertical force and its moment have no place off XY and are lost.
      if (l.type === 'nodal3d') {
        const d = l.data;
        const f = remapNodalLoad2D(plane, d.fx, d.fy, d.fz);
        const m = remapMoment2D(plane, d.mx, d.my, d.mz);
        return { type: 'nodal' as const, data: { id: d.id, nodeId: d.nodeId, fx: f.fx, fz: f.fy, my: m, caseId: d.caseId } };
      }
      return l;
    });
  }

  /**
   * Create a remapped model view where node coordinates and loads are projected
   * into the 2D convention (x=horizontal, y=vertical) for the given plane.
   * The returned object is a shallow copy safe for passing to solver functions.
   */
  function remapModelForPlane(plane: DrawPlane, includeSelfWeight = false): ModelData | string {
    settlePending('read');
    if (uiStore.analysisPlane2D === undefined) throw new ModelInputError(t('svc.savedPlaneRequired'));
    const shellRefusal = shellsRequirePro3D(model);
    if (shellRefusal) return shellRefusal;
    requireModelInput(model);
    // Only Basic's self-weight rule rides along: which case carries it.
    const sw = basicSelfWeight(includeSelfWeight);
    const analysis = sw ? { selfWeight: sw } : undefined;
    const { nodes, elements, supports, loads, loadCases, materials, sections, connectors } = model;
    const source = { nodes, elements, supports, loads, loadCases, materials, sections, connectors, analysis };
    const constraints = constraintsInXZ(plane, model.constraints);
    const constraintRefusal = planeConstraintRefusal(constraints, plane);
    if (constraintRefusal) throw new ModelInputError(constraintRefusal);
    if (plane !== 'xy' && constraintsAcrossDepth(plane, model.constraints, (id) => model.nodes.get(id)).length > 0) return t('svc.constraintsCoupled');
    const remappedLoads = remapPlaneLoads(plane, source);
    if (plane === 'xy') {
      return { ...source, loads: remappedLoads, constraints };
    }

    // Remap nodes into the selected 2D plane
    const remappedNodes = new Map<number, Node>();
    for (const [id, node] of model.nodes) {
      const p = to2D(plane, node.x, node.y, node.z ?? 0);
      remappedNodes.set(id, { ...node, x: p.x, y: p.y, z: undefined });
    }

    // Validate: check for zero-length elements after projection
    for (const elem of model.elements.values()) {
      const ni = remappedNodes.get(elem.nodeI);
      const nj = remappedNodes.get(elem.nodeJ);
      if (ni && nj) {
        const dx = nj.x - ni.x, dy = nj.y - ni.y;
        const L = Math.sqrt(dx * dx + dy * dy);
        if (L < 1e-8) {
          const planeLabel = planeName(plane);
          return t('svc.planeCollapse')
            .replace('{elem}', String(elem.id))
            .replace('{plane}', planeLabel);
        }
      }
    }

    const remappedSupports = new Map<number, any>();
    for (const [id, sup] of model.supports) {
      const kind = spaceSupportInPlane(plane, sup);
      if (kind === null) throw new ModelInputError(tp('svc.customSupportOffPlane', { node: sup.nodeId, plane: planeName(plane) }));
      if (kind === 'none') continue;
      remappedSupports.set(id, kind ? asPlaneSupport(sup, kind) : { ...sup, type: sup.type === 'spring3d' ? 'spring' : sup.type });
    }

    // Connectors are pure node-id + stiffness pairs — no geometry to remap.
    return { ...source, nodes: remappedNodes, supports: remappedSupports, loads: remappedLoads,
      constraints, [accountingProjection]: { plane, source } };
  }

  function mappedSolveModel(plane: DrawPlane, includeSelfWeight: boolean): ModelData | string {
    try {
      return remapModelForPlane(plane, includeSelfWeight);
    } catch (error) {
      if (error instanceof ModelInputError) return error.message;
      throw error;
    }
  }

  function solveSingle2D<T>(
    plane: DrawPlane,
    includeSelfWeight: boolean,
    solve: (input: ModelData, selfWeight: boolean, onKinematic: (result: KinematicResult | null) => void) => T,
  ): T | string {
    lastKinematicResult = null;
    const mapped = mappedSolveModel(plane, includeSelfWeight);
    if (typeof mapped === 'string') return mapped;
    return solve(mapped, includeSelfWeight, result => { lastKinematicResult = result; });
  }

  let nextId = $state({
    node: 1,
    material: 1,
    section: 1,
    element: 1,
    support: 1,
    load: 1,
    loadCase: 5,
    combination: 5,
    plate: 1,
    quad: 1,
    group: 1,
    connector: 1,
    footing: 1,
    soilProfile: 1,
    spectrum: 1,
  });

  /**
   * The first spectrum number no spectrum and no spectral case uses. A spectrum's number is never
   * given again: a case on a deleted one (an older file, a spectrum set without `addUserSpectrum`)
   * would otherwise solve on whatever spectrum took it.
   */
  function firstUnusedSpectrumId(): number {
    let max = 0;
    for (const s of model.dynamics?.spectra ?? []) max = Math.max(max, s.id);
    for (const c of model.loadCases) if (c.spectral?.source.kind === 'user') max = Math.max(max, c.spectral.source.spectrumId);
    return max + 1;
  }



  // Default material and section
  const defaultMaterial: Material = {
    id: 1,
    // Fixtures are recognised by this exact name; models get `steelInLanguage()`.
    name: 'Acero A36',
    userDefined: false,
    e: 200000,
    nu: 0.3,
    rho: 78.5,
    fy: 250,
    // ASTM A36's minimum, as the grade catalogue has it (`data/structural-grades.ts`). Without it
    // every steel check of a new model, the bundled examples included, read "not evaluated: the
    // material lacks Fu", which is what a first user met on opening the steel design.
    fu: 400,
  };

  const steelInLanguage = (): Material => ({ ...defaultMaterial, name: t(DEFAULT_STEEL_NAME_KEY) });

  const defaultSection: Section = {
    id: 1,
    name: 'IPN 300',
    a: 0.00690,           // 69.0 cm² → m²
    iy: 0.00009800,       // 9800 cm⁴ → m⁴ — about Y (horizontal)
    iz: 0.00000451,       // 451 cm⁴ → m⁴ — about Z (vertical)
    j: 0.0000004666,      // ≈46.7 cm⁴ → m⁴
    b: 0.125,             // 125 mm → m
    h: 0.300,             // 300 mm → m
    shape: 'I',
    tw: 0.0108,           // 10.8 mm → m
    tf: 0.0162,           // 16.2 mm → m
  };

  // Initialize with defaults
  model.materials.set(1, steelInLanguage());
  model.sections.set(1, defaultSection);
  nextId.material = 2;
  nextId.section = 2;

  // History integration — set externally to avoid circular import
  let _pushUndo: ((withSetup?: boolean) => void) | null = null;
  const _unsettled = new Set<(why: SettleReason) => void>();
  let _pendingWork = $state(0);
  let _settling = false;
  const settlePending = (why: SettleReason = 'edit') => {
    if (_settling) return;
    _settling = true;
    try { for (const settle of [..._unsettled]) settle(why); } finally { _settling = false; }
  };
  /** History push that does NOT bump modelVersion or fire the mutation hook.
   *  Used only by reinforcementTransaction (reinforcement does not affect forces). */
  let _pushUndoSilent: (() => void) | null = null;
  /** Foundation-channel history push. See `_setHistoryPush` and `restoreFoundationOnly`. */
  let _pushUndoFoundation: (() => void) | null = null;
  /** History push for a named view: undoable, but not a model edit — the solve survives it. */
  let _pushUndoView: (() => void) | null = null;
  /**
   * History push for a design-only edit: what a physical element is, its name, the grouping of
   * the members into elements. Undoable; the solve survives it and the design does not.
   */
  let _pushUndoDesign: (() => void) | null = null;
  /** Called when a design-only edit lands or is undone. See `_setOnDesignChange`. */
  let _onDesignChange: (() => void) | null = null;
  /** Called after a reinforcement transaction commits, with the written ids. */
  let _onReinforcementCommit: ((written: Set<number>) => void) | null = null;
  /**
   * Called when a footing or geotechnical input changes.
   *
   * Analysis-neutral, document-INVALIDATING. See `_setOnFoundationChange`.
   */
  let _onFoundationChange: (() => void) | null = null;
  let _undoBatching = false;
  // Results invalidation callback — set externally by store/index.ts to clear stale results
  let _onMutation: ((discardScreen?: boolean) => void) | null = null;
  /** Run before an analysis reads the model's loads (`defined-loads.ts`: a pending rewrite). */
  let _beforeAnalysisInput: (() => void) | null = null;
  /** Called when the whole model is replaced (restore, clear): state about the old one goes. */
  let _onReplaced: (() => void) | null = null;
  /** A different project now (cleared, an example): view and project settings start over. */
  let _onNewProject: (() => void) | null = null;
  // Bulk mutation mode: during loadExample (and other wholesale mutations) we
  // want a single reactive commit instead of one per entity. Add/update methods
  // skip their per-call Map / array reassignment while this flag is true;
  // bulkMutate() reassigns everything once at the end.
  let _bulkMutating = false;
  let _replayingFixture = false;

  /**
   * Replace or remove one entity id in every group that holds it.
   *
   * Reassigns the Map only when something actually changed, so deleting an element in a
   * model with no groups costs nothing and triggers no re-render.
   */
  /**
   * Cut member `elementId` at parametric positions `ts`, as one undo step.
   *
   * Loads and properties are distributed by `model/edit/member-split`. Here: the nodes (new, or
   * an existing one within `reuseNodeTol` per axis), the segments, and every reference to the
   * member that must now name a segment — a group lists them all; a support framed by the
   * member, and a footing under it, take the segment at their node. A member of variable section
   * gives each segment the sections at its own ends (`variableCutSection`), made or found; one
   * whose cuts no section can name is not cut (null), and `variableCutRefused` says why.
   */
  /** A section of the model equal to `data` in what it is (geometry, rotation, shear areas), or a new one. */
  function sectionLike(data: Omit<Section, 'id'>, sections: Map<number, Section>, ids: typeof nextId): number {
    const what = (s: Omit<Section, 'id'>) => JSON.stringify([s.built ?? null, s.drawn ?? null, s.rotation ?? 0, s.shearAreas ?? null]);
    const key = what(data);
    for (const s of sections.values()) if ((s.built || s.drawn) && what(s) === key) return s.id;
    const id = ids.section++;
    sections.set(id, resolveOnCreate({ id, ...data }));
    return id;
  }

  function splitMember(
    elementId: number, ts: readonly number[], opts: { keepOriginalId: boolean; reuseNodeTol?: number },
  ): { nodeIds: number[]; segmentIds: number[]; droppedReinforcement: boolean } | null {
    const elem = model.elements.get(elementId);
    if (!elem) return null;
    const ni = model.nodes.get(elem.nodeI);
    const nj = model.nodes.get(elem.nodeJ);
    if (!ni || !nj) return null;
    const raw = [...new Set(ts)].filter(isInteriorSplit).sort((a, b) => a - b);
    /*
     * Each cut, with the node it reuses. An existing node is reused within `reuseNodeTol` per
     * axis, but never further than half the way to the neighbouring cut or end: the weld boxes
     * stay disjoint, so dense cuts on a short member keep nodes of their own and no node serves
     * two cuts. A cut that lands on the member's own end in that sense (a column ending 0.05 mm
     * past the beam, a cut 1.5 % along a short member) is no cut: it made a member from that
     * node to itself.
     */
    const pointAt = (t: number) => ({ x: ni.x + t * (nj.x - ni.x), y: ni.y + t * (nj.y - ni.y), z: (ni.z ?? 0) + t * ((nj.z ?? 0) - (ni.z ?? 0)) });
    const axisLength = Math.max(Math.abs(nj.x - ni.x), Math.abs(nj.y - ni.y), Math.abs((nj.z ?? 0) - (ni.z ?? 0)));
    const inner = opts.reuseNodeTol === undefined ? raw : raw.filter((t, k) => {
      const tol = opts.reuseNodeTol!;
      const prev = raw[k - 1] ?? 0, next = raw[k + 1] ?? 1;
      const atI = axisLength * t < Math.min(tol, axisLength * (next - t) / 2);
      const atJ = axisLength * (1 - t) < Math.min(tol, axisLength * (t - prev) / 2);
      return !atI && !atJ;
    });
    const around = [0, ...inner, 1];
    const cutAt: Array<{ t: number; id: number | null }> = [];
    inner.forEach((t, k) => {
      let id: number | null = null;
      if (opts.reuseNodeTol !== undefined) {
        const p = pointAt(t);
        const tol = Math.min(opts.reuseNodeTol, axisLength * Math.min(t - around[k]!, around[k + 2]! - t) / 2);
        for (const n of model.nodes.values()) {
          if (n.id === elem.nodeI || n.id === elem.nodeJ) continue;
          if (Math.abs(n.x - p.x) < tol && Math.abs(n.y - p.y) < tol && Math.abs((n.z ?? 0) - p.z) < tol) { id = n.id; break; }
        }
      }
      if (id !== null && cutAt.some((c) => c.id === id)) return;
      cutAt.push({ t, id });
    });
    const cuts = cutAt.map((k) => k.t);
    if (cuts.length === 0) return null;
    // Before anything changes: the section at each cut of a member of variable section. One the
    // solve takes prismatic, with end I's section (`variableRefusal`: a truss, a pair that does
    // not blend), is cut as it is solved: segments of that section, no section at J.
    const variable = elem.variableSection && variableRefusal(model.sections, elem) === null ? elem.variableSection : undefined;
    const cutSections = variable
      ? cuts.map((t) => variableCutSection(model.sections.get(elem.sectionId), model.sections.get(variable.sectionJ), t))
      : [];
    if (cutSections.some((c) => c === null)) return null;

    const nodes = new Map(model.nodes);
    const elements = new Map(model.elements);
    const sections = new Map(model.sections);
    const ids = { ...nextId };
    const hasZ = ni.z !== undefined || nj.z !== undefined;
    const fractions = [0, ...cuts, 1];
    const nodeIds = cutAt.map((k) => {
      if (k.id !== null) return k.id;
      const id = ids.node++, p = pointAt(k.t);
      nodes.set(id, { id, x: p.x, y: p.y, ...(hasZ ? { z: p.z } : {}) });
      return id;
    });
    const chain = [elem.nodeI, ...nodeIds, elem.nodeJ];
    const count = chain.length - 1;
    const segmentIds = Array.from({ length: count }, (_, k) =>
      k === 0 && opts.keepOriginalId ? elementId : ids.element++);
    const original = JSON.parse(JSON.stringify(elem)) as Element;
    if (!opts.keepOriginalId) elements.delete(elementId);
    const ends = variable ? [elem.sectionId, ...cutSections.map((c) => sectionLike(c!, sections, ids)), variable.sectionJ] : [];
    for (let k = 0; k < count; k++) {
      elements.set(segmentIds[k]!, {
        id: segmentIds[k]!, nodeI: chain[k]!, nodeJ: chain[k + 1]!, ...segmentFields(original, k, count, fractions[k], fractions[k + 1], Math.hypot(nj.x - ni.x, nj.y - ni.y, (nj.z ?? 0) - (ni.z ?? 0))),
        ...(variable ? { sectionId: ends[k]!, variableSection: { ...variable, sectionJ: ends[k + 1]! } } : {}),
      });
    }
    const { bounds, lengths, points } = memberLoadGeometry({ ...model, sections }).partition(original, nodes, elements, segmentIds);
    const loaded = loadIndex().on('member', [elementId]);
    const { kept, added } = loaded ? splitElementLoads(model.loads, elementId, bounds, segmentIds, () => ids.load++, lengths, points) : { kept: model.loads, added: [] };
    const carries = [original.nodeI, original.nodeJ].some((n) => loadIndex().of.node.get(n)?.some((l) => l.type === 'nodal3d' && l.data.carrier === elementId));

    if (!_undoBatching) _pushUndo?.();
    const outerBatching = _undoBatching;
    _undoBatching = true;
    try {
      Object.assign(nextId, ids);
      model.nodes = nodes;
      model.elements = elements;
      model.sections = sections;
      if (loaded || carries) model.loads = [...(carries ? kept.map((l) => onSegmentAtNode(l, original, segmentIds)) : kept), ...added];

      // A group that held the member now holds every segment of it.
      let touched = false;
      for (const [gid, g] of model.groups) {
        const list = g.members.elements;
        if (!list?.includes(elementId)) continue;
        const next = list.flatMap((x) => (x === elementId ? segmentIds : [x]));
        model.groups.set(gid, { ...g, members: { ...g.members, elements: [...new Set(next)] } });
        touched = true;
      }
      if (touched) model.groups = new Map(model.groups);
      // So do the self-weight rule, the deflection rules on chosen members and the saved views.
      replaceInSelfWeight(elementId, segmentIds);

      const segmentAt = (nodeId: number) => (nodeId === elem.nodeJ ? segmentIds[count - 1]! : segmentIds[0]!);
      for (const sup of model.supports.values()) {
        if (sup.dofLocalElementId === elementId) sup.dofLocalElementId = segmentAt(sup.nodeId);
      }
      model.supports = new Map(model.supports);
      let footingsTouched = false;
      const fm = new Map(authoredFootings);
      for (const [fid, f] of fm) {
        if (f.columnElementId !== elementId) continue;
        fm.set(fid, { ...f, columnElementId: segmentAt(f.nodeId), revision: f.revision + 1 });
        footingsTouched = true;
      }
      if (footingsTouched) authoredFootings = fm;

      model.nodes = new Map(model.nodes);
      model.elements = new Map(model.elements);
      return { nodeIds, segmentIds, droppedReinforcement: !!original.reinforcement };
    } finally {
      _undoBatching = outerBatching;
    }
  }

  /**
   * The self-weight rule's own member lists follow their members as a group does: a split member
   * is replaced by its segments, a deleted one leaves the list. Without this a split member's
   * pieces lost their weight, and a deleted id came to mean whatever member took the number next.
   */
  function replaceInSelfWeight(elementId: number, replacements: number[] = []): void {
    const sw = model.analysis?.selfWeight;
    if (sw?.some((x) => x.elements?.includes(elementId))) {
      model.analysis = {
        ...model.analysis,
        selfWeight: sw.map((x) => (x.elements?.includes(elementId)
          ? { ...x, elements: [...new Set(x.elements.flatMap((e) => (e === elementId ? replacements : [e])))] }
          : x)),
      };
    }
    // Deflection rules on chosen members, and what a saved view hides, follow the same way.
    const rules = model.deflectionLimits?.rules;
    if (rules?.some((r) => r.scope.kind === 'members' && r.scope.ids.includes(elementId))) {
      model.deflectionLimits = {
        ...model.deflectionLimits!,
        rules: rules.map((r) => (r.scope.kind === 'members' && r.scope.ids.includes(elementId)
          ? { ...r, scope: { ...r.scope, ids: [...new Set(r.scope.ids.flatMap((e) => (e === elementId ? replacements : [e])))] } }
          : r)),
      };
    }
    if (model.views?.some((v) => v.display?.hidden?.elements.includes(elementId))) {
      model.views = model.views.map((v) => (v.display?.hidden?.elements.includes(elementId)
        ? { ...v, display: { ...v.display, hidden: { ...v.display.hidden, elements: v.display.hidden.elements.flatMap((e) => (e === elementId ? replacements : [e])) } } }
        : v));
    }
  }

  type SupportSprings = { kx?: number; ky?: number; kz?: number; krx?: number; kry?: number; krz?: number };
  type SupportOpts = { angle?: number; isGlobal?: boolean; dx?: number; dy?: number; dz?: number; drx?: number; dry?: number; drz?: number; dofRestraints?: { tx: boolean; ty: boolean; tz: boolean; rx: boolean; ry: boolean; rz: boolean }; dofFrame?: 'global' | 'local'; dofLocalElementId?: number };

  function needsSpaceForSupport(type: SupportType | undefined, dofs?: Support['dofRestraints']): boolean {
    return !!dofs || (type !== undefined && (
      type.endsWith('3d') || is3DSupportType(type) || (uiStore.is3DWorkspace && type.startsWith('roller'))
    ));
  }

  /** The support `addSupport` and `addSupports` write: only the fields given, and no zero offsets. */
  function supportOf(
    id: number, nodeId: number, type: SupportType, springs?: SupportSprings, opts?: SupportOpts,
  ): Support {
    const sup: Support = { id, nodeId, type: uiStore.is3DWorkspace ? type : normalize2DSupportType(type) };
    if (springs) {
      if (springs.kx !== undefined) sup.kx = springs.kx;
      if (springs.ky !== undefined) sup.ky = springs.ky;
      if (springs.kz !== undefined) sup.kz = springs.kz;
      if (springs.krx !== undefined) sup.krx = springs.krx;
      if (springs.kry !== undefined) sup.kry = springs.kry;
      if (springs.krz !== undefined) sup.krz = springs.krz;
    }
    if (opts?.angle !== undefined && opts.angle !== 0) sup.angle = opts.angle;
    if (opts?.isGlobal !== undefined) sup.isGlobal = opts.isGlobal;
    // Prescribed displacements
    if (opts?.dx !== undefined && opts.dx !== 0) sup.dx = opts.dx;
    const supportDz = opts?.dz ?? opts?.dy;
    if (supportDz !== undefined && supportDz !== 0) sup.dz = supportDz;
    if (opts?.drx !== undefined && opts.drx !== 0) sup.drx = opts.drx;
    const supportDry = opts?.dry ?? opts?.drz;
    if (supportDry !== undefined && supportDry !== 0) sup.dry = supportDry;
    return { ...sup, ...supportConfiguration(opts ?? {}, uiStore.is3DWorkspace ? sup.type : undefined) };
  }

  function analysisModel3D(isPro: boolean, includeSelfWeight: boolean): ModelData | string {
    settlePending('read');
    const refusal = (!isPro && shellsRequirePro3D(model)) || modelInputRefusal(model);
    if (refusal) return refusal;
    return {
      nodes: model.nodes, elements: model.elements, supports: model.supports,
      loads: model.loads, loadCases: model.loadCases, materials: model.materials, sections: model.sections,
      analysis: analysisFor(isPro, includeSelfWeight), groups: model.groups,
      plates: model.plates, quads: model.quads,
      constraints: isPro ? model.constraints : undefined,
      connectors: isPro ? model.connectors : undefined,
    };
  }

  function analysisData3D(includeSelfWeight: boolean, opts: { basic?: boolean; uncut?: boolean; caseDisplacements?: boolean }): ModelData {
    // Loads that follow the model (floor-load definitions) brought up to date first, unless this is
    // read inside a reactive computation, which must not write the model.
    requireModelInput(model);
    if (!$effect.tracking()) _beforeAnalysisInput?.();
    const loads = model.loads.filter((l) => (opts.caseDisplacements || l.type !== 'displacement3d') && !(opts.uncut && l.type === 'pointOnElement3d'));
    return { nodes: model.nodes, elements: model.elements, supports: model.supports,
      loads, loadCases: model.loadCases, materials: model.materials, sections: model.sections, analysis: analysisFor(!opts.basic, includeSelfWeight), groups: model.groups,
      plates: model.plates, quads: model.quads,
      constraints: model.constraints, connectors: model.connectors } as ModelData;
  }

  /**
   * The analysis rules a solve reads. Basic has its own self-weight toggle and no rule of its own:
   * a model that visited PRO carries a stated rule (`selfWeight: []` when it had none), and it
   * silenced Basic's toggle. Basic reads the rest of the settings and its toggle for self-weight.
   */
  function analysisFor(isPro: boolean, includeSelfWeight: boolean): StructureModel['analysis'] {
    if (isPro) return model.analysis;
    const { selfWeight: _stated, ...rest } = model.analysis ?? {};
    const basic = basicSelfWeight(includeSelfWeight);
    if (basic) return { ...rest, selfWeight: basic };
    return Object.keys(rest).length ? rest : undefined;
  }

  /**
   * Basic's self-weight as the rule a solve reads: on or off as the solve was asked, in the case chosen under
   * Loads › Combinations, or the first dead-load case when none is chosen (or the chosen one
   * was deleted), else the first case. With no case at all there is nothing to state, and the
   * older rule applies.
   */
  function basicSelfWeight(includeSelfWeight: boolean): SelfWeightLoad[] | undefined {
    const cases = model.loadCases;
    const chosen = uiStore.selfWeightCaseId;
    const target = (chosen !== null && cases.some((c) => c.id === chosen))
      ? chosen
      : (cases.find((c) => c.type === 'D') ?? cases[0])?.id;
    if (target === undefined) return undefined;
    return includeSelfWeight ? [{ caseId: target, ...GRAVITY_SELF_WEIGHT }] : [];
  }

  function insertLoadEntries(loads: readonly Load[]): number[] {
    if (!loads.length) return [];
    const firstId = nextId.load;
    const entries = loads.map((load, index) => {
      const canonical = canonicalizeLoadAliases({ type: load.type, data: { ...load.data, id: firstId + index } } as Load);
      return { type: canonical.type, data: JSON.parse(JSON.stringify(canonical.data)) } as Load;
    });
    if (!_undoBatching) _pushUndo?.();
    loadList.append(entries);
    nextId.load += entries.length;
    return entries.map(entry => entry.data.id);
  }

  let loadIndexMemo: { loads: readonly Load[]; length: number; index: LoadTargetIndex } | undefined;
  function rekeyLoadIndex(same: { from: readonly Load[]; to: readonly Load[] } | undefined): void {
    if (same && loadIndexMemo?.loads === same.from) loadIndexMemo.loads = same.to;
  }
  function loadIndex(): LoadTargetIndex {
    const loads = model.loads;
    if (loadIndexMemo?.loads !== loads || loadIndexMemo.length !== loads.length) loadIndexMemo = { loads, length: loads.length, index: indexLoadsByTarget(loads) };
    return loadIndexMemo.index;
  }

  function retainLoads(target: IndexedTarget, ids: ReadonlySet<number>, keep: (load: Load) => boolean): void {
    if (loadIndex().on(target, ids)) model.loads = model.loads.filter(keep);
  }

  /** Quads and plates are read together by element id (results, floor design): a new one never takes an id the other kind has. */
  function nextShellId(): number {
    const id = Math.max(nextId.quad, nextId.plate);
    nextId.quad = nextId.plate = id + 1;
    return id;
  }

  function dropFromGroups(family: keyof GroupMembers, ids: ReadonlySet<number>): void {
    let touched = false;
    for (const [gid, g] of model.groups) {
      const list = g.members[family];
      if (!list || !list.some((x) => ids.has(x))) continue;
      model.groups.set(gid, { ...g, members: { ...g.members, [family]: list.filter((x) => !ids.has(x)) } });
      touched = true;
    }
    if (touched) model.groups = new Map(model.groups);
  }

  function removeElementsNow(ids: ReadonlySet<number>): void {
    for (const id of ids) model.elements.delete(id);
    model.elements = new Map(model.elements);
    /*
     * A group loses the member, and does not keep a dangling id.
     *
     * Element numbers are reused. A group still holding a deleted id would silently
     * acquire whatever element takes that number next — the group would look intact and
     * mean something else. Dropping the reference is the only reading that stays true.
     *
     * The group SURVIVES becoming empty rather than being deleted with its last member:
     * it is something a user stated, and an empty group they can see is a fact, while a
     * group that vanished is a question.
     */
    dropFromGroups('elements', ids);
    for (const id of ids) replaceInSelfWeight(id);
    // Every load on the member, a tendon too (`LOAD_TARGET`).
    retainLoads('member', ids, (l) => { const m = loadMemberId(l); return m === undefined || !ids.has(m); });
    // A footing SURVIVES the loss of its column: its node, its dimensions and its soil
    // are all still there, and its bearing and thickness are still checkable. What it
    // loses is the punching perimeter and the dowel geometry, so the reference is cleared
    // and the footing reports those as unsupported rather than holding a dangling id that
    // would later resolve to whatever element reuses the number.
    let columnCleared = false;
    const fm = new Map(authoredFootings);
    for (const [fid, f] of fm) {
      if (f.columnElementId === undefined || !ids.has(f.columnElementId)) continue;
      const { columnElementId: _dropped, ...rest } = f;
      fm.set(fid, { ...rest, revision: f.revision + 1 });
      columnCleared = true;
    }
    if (columnCleared) authoredFootings = fm;
  }

  function removeNodesNow(ids: ReadonlySet<number>): void {
    for (const id of ids) model.nodes.delete(id);
    if (!_bulkMutating) model.nodes = new Map(model.nodes);
    // Same reasoning as removeElement: node numbers are reused, so a group holding a
    // deleted one would quietly come to mean a different node.
    dropFromGroups('nodes', ids);
    /*
     * Through `removeElementsNow`, not a bare delete. The bare delete left the member's loads,
     * its group membership and a footing's `columnElementId` pointing at an id the next
     * member to be drawn would take.
     */
    const attached = new Set<number>();
    for (const e of model.elements.values()) if (ids.has(e.nodeI) || ids.has(e.nodeJ)) attached.add(e.id);
    if (attached.size) removeElementsNow(attached);
    if (!_bulkMutating) model.elements = new Map(model.elements);
    for (const [supId, sup] of model.supports) if (ids.has(sup.nodeId)) model.supports.delete(supId);
    if (!_bulkMutating) model.supports = new Map(model.supports);
    retainLoads('node', ids, (l) => { const n = loadNodeId(l); return n === undefined || !ids.has(n); });
    // Cascade to connectors/constraints: a dangling node reference is worse
    // than a missing entity — the engine silently skips it (zero stiffness)
    // while the connectivity preflight keeps crediting it as an edge.
    let connectorsChanged = false;
    for (const [connId, conn] of model.connectors) {
      if (ids.has(conn.nodeI) || ids.has(conn.nodeJ)) {
        model.connectors.delete(connId);
        connectorsChanged = true;
      }
    }
    if (connectorsChanged) model.connectors = new Map(model.connectors);
    // A footing exists to carry ONE node's reaction. Delete the node and the footing has
    // no load, no punching perimeter and no position — it is not a footing any more, and
    // keeping it would leave a dimensioned foundation in the schedule and on the plan
    // under a column that is gone.
    let footingsChanged = false;
    for (const [fid, f] of authoredFootings) {
      if (ids.has(f.nodeId)) { authoredFootings.delete(fid); footingsChanged = true; continue; }
      // A combined or strip footing loses the node it also carried, and carries the rest; its revision counts each node it lost.
      const lost = new Set(f.supportedNodeIds?.filter((n) => ids.has(n))).size;
      if (lost) {
        authoredFootings.set(fid, { ...f, supportedNodeIds: f.supportedNodeIds!.filter((n) => !ids.has(n)), revision: f.revision + lost });
        footingsChanged = true;
      }
    }
    if (footingsChanged) authoredFootings = new Map(authoredFootings);
    // A point mass goes with its node, as a nodal load does: left, it named a number the next
    // node drawn would take.
    const pts = model.massSource?.points;
    if (pts?.some((p) => ids.has(p.nodeId))) model.massSource = { ...model.massSource!, points: pts.filter((p) => !ids.has(p.nodeId)) };
    const pruneConstraints = (arr: readonly Constraint3D[]) => arr
      .map((c): Constraint3D | null => {
        if (c.type === 'diaphragm') {
          if (ids.has(c.masterNode)) return null;
          const slaves = c.slaveNodes.filter(n => !ids.has(n));
          if (slaves.length === 0) return null;
          return slaves.length === c.slaveNodes.length ? c : { ...c, slaveNodes: slaves };
        }
        if (c.type === 'linearMPC') {
          // Removing one term changes the equation's meaning — drop it whole.
          return c.terms.some(t => ids.has(t.nodeId)) ? null : c;
        }
        // rigidLink / equalDOF / eccentricConnection: master + single slave
        return (ids.has(c.masterNode) || ids.has(c.slaveNode)) ? null : c;
      })
      .filter((c): c is Constraint3D => c !== null);
    model.constraints = pruneConstraints(model.constraints);
  }

  function removeShellsNow(quads: ReadonlySet<number>, plates: ReadonlySet<number>): void {
    if (quads.size) {
      for (const id of quads) model.quads.delete(id);
      dropFromGroups('quads', quads);
      if (!_bulkMutating) model.quads = new Map(model.quads);
      // Cascade to surface/thermal loads on these quads — otherwise the load
      // dangles (still in the loads table, .ded and URL share) and is silently
      // dropped at solve time (convertSurfaceLoad: `if (!quad) return out`).
      retainLoads('quad', quads, l => !onShell(l, quads));
    }
    if (plates.size) {
      for (const id of plates) model.plates.delete(id);
      dropFromGroups('plates', plates);
      if (!_bulkMutating) model.plates = new Map(model.plates);
      // The loads on them go with them, as a quad's do.
      retainLoads('plate', plates, (l) => !((l.type === 'surface3d' || l.type === 'thermalQuad3d') && plates.has(l.data.quadId) && l.data.on === 'plate'));
    }
  }

  return {
    _setHistoryPush(fn: (kind: SnapshotKind, withSetup?: boolean) => void) {
      _pushUndo = (withSetup) => { settlePending(); modelVersion++; _onMutation?.(); fn('structural', withSetup); };
      // Same history snapshot, WITHOUT the modelVersion bump and WITHOUT firing the
      // results-invalidation hook. Required for reinforcement transactions: a rebar
      // edit must be undoable, but it must not destroy the structural analysis.
      // Tagged 'reinforcement' so historyStore's undo()/redo() can restore it through
      // the silent, targeted-invalidation path (restoreReinforcementOnly) instead of
      // a full model restore that would wipe results.
      _pushUndoSilent = () => fn('reinforcement');
      // Foundations get their OWN channel for the same reason reinforcement does, but they
      // are a different slice of the model: a footing edit must be undoable without
      // destroying the solve, and restoring it must bring back the FOOTINGS and the ground,
      // which `restoreReinforcementOnly` does not touch. Tagging these 'reinforcement' —
      // which is what they did — pushed a snapshot that undo then restored through the
      // reinforcement path, so Ctrl+Z appeared to do nothing to a footing at all.
      _pushUndoFoundation = () => fn('foundation');
      // Named views get the same treatment: a camera is part of the project, so it is
      // undoable, but it changes nothing the analysis reads, so undoing one must not
      // retire the solve. Tagging these 'structural' — which is what they did — routed
      // undo/redo through the full restore(), which bumps modelVersion and clears results.
      _pushUndoView = () => fn('views');
      // Physical elements and group names: nothing the analysis reads, everything the design
      // reads. A kind changed from beam to column must re-check the member, not re-solve it.
      _pushUndoDesign = () => { fn('design'); _onDesignChange?.(); };
    },

    /** Register what a design-only edit invalidates (the design, the documents; not the solve). */
    _setOnDesignChange(fn: () => void) { _onDesignChange = fn; },

    /** Register a callback to be called on every model mutation (used to clear stale results) */
    _setOnMutation(fn: (discardScreen?: boolean) => void) { _onMutation = fn; },
    _setBeforeAnalysisInput(fn: () => void) { _beforeAnalysisInput = fn; },
    _setOnReplaced(fn: () => void) { _onReplaced = fn; },
    _setOnNewProject(fn: () => void) { _onNewProject = fn; },
    /**
     * Another project now occupies the store: opening a file and switching tabs say so after
     * `restore()`, which is also the undo path and must not. Session state that belongs to the
     * project (the last floor and footing runs) is dropped through it.
     */
    announceNewProject(): void { newProject(); },

    /** Register a callback fired after a reinforcement transaction commits, with the
     *  set of element ids written. Wired in store/index.ts so this store never
     *  imports verificationStore. */
    _setOnReinforcementCommit(fn: (written: Set<number>) => void) { _onReinforcementCommit = fn; },

    /**
     * Register a callback fired when a FOUNDATION input changes.
     *
     * ── The edge this closes ────────────────────────────────────────
     *
     * Footing and geotechnical edits are analysis-NEUTRAL and deliberately do not go through
     * `_pushUndo`: a footing carries a reaction, it does not change the stiffness that
     * produced one, and routing them through the mutation hook cleared the solve on every
     * edit — which left every footing reporting "no reaction" at design time.
     *
     * But they are NOT document-neutral. Widening a base, or changing the allowable bearing
     * pressure, invalidates the footing design and every drawing, schedule and report built
     * from it. That edge was declared in PR18 and never connected, so a project could edit a
     * footing and keep issuing the document that justified the old one.
     *
     * Injected rather than imported, like the two hooks above, so this store never imports
     * `detailingStore` — which imports this one.
     */
    _setOnFoundationChange(fn: () => void) { _onFoundationChange = fn; },

    /**
     * Run one undoable reinforcement transaction.
     *
     * Guarantees (each pinned by a store test):
     *   - exactly ONE history snapshot for the whole batch → one Ctrl+Z
     *   - exactly ONE `model.elements` reassignment → one reactive commit
     *   - NO `modelVersion` bump, NO `_onMutation` → analysis results survive
     *   - NO structural solve is triggered
     *
     * Elements are REPLACED (via `$state.snapshot` + deep clone) rather than mutated
     * in place. That also removes an aliasing hazard: `restore()` shallow-spreads
     * elements, so an in-place edit could previously corrupt an undo snapshot that
     * shared the same `reinforcement` object.
     */
    /**
     * A design-only attribute of an element (its composite definition): undoable, and the solve
     * survives it, as with reinforcement — it changes how the member is checked, not its stiffness.
     */
    setElementDesign(elemId: number, patch: { composite?: Element['composite'] }): void {
      const elem = model.elements.get(elemId);
      if (!elem) return;
      if (!_undoBatching) _pushUndoDesign?.();
      const plain = { ...($state.snapshot(elem) as Element), ...JSON.parse(JSON.stringify(patch)) } as Element;
      if ('composite' in patch && patch.composite === undefined) delete plain.composite;
      model.elements.set(elemId, plain);
      model.elements = new Map(model.elements);
    },

    /** The timber reference values of a material: design data, the analysis reads E, not these. */
    setMaterialDesign(materialId: number, patch: { timber?: Material['timber'] }): void {
      const mat = model.materials.get(materialId);
      if (!mat) return;
      if (!_undoBatching) _pushUndoDesign?.();
      const plain = { ...($state.snapshot(mat) as Material), ...JSON.parse(JSON.stringify(patch)) } as Material;
      if ('timber' in patch && patch.timber === undefined) delete plain.timber;
      model.materials.set(materialId, plain);
      model.materials = new Map(model.materials);
    },

    reinforcementTransaction(
      fn: (api: {
        setReinforcement(elemId: number, r: ProvidedReinforcement | undefined): void;
        /** The decisions beside the bars, in the same undo step. */
        setDecisions(d: import('../design-contract/decisions').StoredDecisions): void;
      }) => void,
    ): Set<number> {
      const written = new Set<number>();
      const pending = new Map<number, ProvidedReinforcement | undefined>();
      let decisions: import('../design-contract/decisions').StoredDecisions | undefined;
      fn({
        setReinforcement(elemId: number, r: ProvidedReinforcement | undefined) {
          if (!model.elements.has(elemId)) return;
          pending.set(elemId, r);
        },
        setDecisions(d) { decisions = d; },
      });
      if (pending.size === 0 && !decisions) return written;

      // One snapshot for the whole batch, taken BEFORE any write.
      _pushUndoSilent?.();
      if (decisions) model.designDecisions = JSON.parse(JSON.stringify(decisions));
      if (pending.size === 0) { _onReinforcementCommit?.(written); return written; }

      for (const [elemId, r] of pending) {
        const elem = model.elements.get(elemId);
        if (!elem) continue;
        const plain = $state.snapshot(elem) as Element;
        plain.reinforcement = r
          ? (JSON.parse(JSON.stringify($state.snapshot(r))) as ProvidedReinforcement)
          : undefined;
        model.elements.set(elemId, plain);
        written.add(elemId);
      }
      // Single reactive commit (Svelte 5 Map reactivity: reassign the Map).
      model.elements = new Map(model.elements);
      _onReinforcementCommit?.(written);
      return written;
    },

    /**
     * Undo/redo counterpart to `reinforcementTransaction`: restore ONLY the
     * per-element `reinforcement` field from a snapshot known to differ from the
     * live model in nothing but reinforcement (historyStore uses this exclusively
     * for a history entry tagged 'reinforcement' — see `_setHistoryPush`).
     *
     * Leaves nodes, loads, supports and everything analysis-relevant untouched:
     * NO `modelVersion` bump, NO `_onMutation` call. A reinforcement edit does not
     * affect the structural analysis, so undoing/redoing one must not destroy it.
     *
     * Returns the set of element ids whose reinforcement actually changed, so the
     * caller can drop just those elements' cached provided-rebar verification via
     * the existing `_onReinforcementCommit` hook — the same targeted invalidation
     * `reinforcementTransaction` uses for a forward edit.
     */
    restoreReinforcementOnly(s: ModelSnapshot): Set<number> {
      const written = new Set<number>();
      // The decisions travel with the bars: a lock or a recovered copy undoes with them.
      if (JSON.stringify(model.designDecisions ?? null) !== JSON.stringify(s.designDecisions ?? null)) {
        model.designDecisions = s.designDecisions ? JSON.parse(JSON.stringify(s.designDecisions)) : undefined;
      }
      const incoming = new Map(s.elements.map(([id, v]) => [id, v.reinforcement]));
      for (const [id, elem] of model.elements) {
        const nextReinf = incoming.get(id);
        const curKey = JSON.stringify(elem.reinforcement ?? null);
        const nextKey = JSON.stringify(nextReinf ?? null);
        if (curKey === nextKey) continue;
        model.elements.set(id, {
          ...elem,
          reinforcement: nextReinf ? (JSON.parse(JSON.stringify(nextReinf)) as ProvidedReinforcement) : undefined,
        });
        written.add(id);
      }
      if (written.size > 0) {
        model.elements = new Map(model.elements);
        _onReinforcementCommit?.(written);
      }
      return written;
    },

    /**
     * Restore ONLY the foundation slice — footings and the ground they bear on.
     *
     * The mirror of `restoreReinforcementOnly`, for the same reason and with the same
     * guarantees. A footing carries a reaction; it does not contribute stiffness. So undoing
     * a footing edit must not bump `modelVersion` or fire `_onMutation`, because that would
     * clear a valid solve and leave every footing reporting "no reaction" at design time —
     * the exact failure the forward-edit path was written to avoid.
     *
     * Restoring the whole snapshot would do precisely that, and restoring through the
     * reinforcement path (which is what a 'reinforcement'-tagged foundation entry did) does
     * not touch `footings` at all, so Ctrl+Z silently did nothing. This restores the two
     * collections that a foundation transaction can write, and nothing else.
     *
     * It DOES fire `_onFoundationChange`: undoing back to a narrower base invalidates the
     * documents built from the wider one exactly as widening it did. A restored footing is a
     * changed footing.
     */
    restoreFoundationOnly(s: ModelSnapshot): void {
      requireStoredProjectInput({ footings: s.footings });
      const nextFootings = new Map((s.footings ?? []).map(([id, f]) => [id, { ...authoredWallStrip(f) }]));
      const beforeFootings = JSON.stringify([...authoredFootings.entries()]);
      const afterFootings = JSON.stringify([...nextFootings.entries()]);
      const beforeGround = JSON.stringify(model.geotechnical ?? null);
      const afterGround = JSON.stringify(s.geotechnical ?? null);
      // The mat preferences travel on this channel too, because they are edited through it:
      // `setFootingMatPreferences` pushes a foundation entry, so leaving them out here would
      // make that edit the one foundation change Ctrl+Z does nothing to — the same defect
      // that tagging footing edits as 'reinforcement' produced for the footings themselves.
      const nextPrefs = migrateFootingMatPreferences(s.footingMatPreferences).preferences;
      const beforePrefs = JSON.stringify(model.footingMatPreferences ?? null);
      const afterPrefs = JSON.stringify(nextPrefs);
      if (beforeFootings === afterFootings && beforeGround === afterGround
        && beforePrefs === afterPrefs) return;

      authoredFootings = nextFootings;
      model.geotechnical = s.geotechnical
        ? (JSON.parse(JSON.stringify(s.geotechnical)) as typeof model.geotechnical)
        : undefined;
      model.footingMatPreferences = nextPrefs;
      _onFoundationChange?.();
    },

    /**
     * Restore ONLY what the design channel records: the groups, the project design data, the
     * deflection limits and the stored design decisions.
     *
     * The mirror of `restoreFoundationOnly`. A physical element's kind or its grouping is read by
     * the design and not by the analysis, so undoing it must not retire the solve; it fires
     * `_onDesignChange`, because the design read the state being undone.
     */
    restoreDesignOnly(s: ModelSnapshot): void {
      requireStoredProjectInput({ groups: s.groups });
      const nextGroups = new Map((s.groups ?? []).map(([id, g]) => [id, JSON.parse(JSON.stringify(g)) as ModelGroup]));
      const sameGroups = JSON.stringify([...model.groups.entries()]) === JSON.stringify([...nextGroups.entries()]);
      const nextDesign = s.designData !== undefined ? JSON.parse(JSON.stringify(s.designData)) : undefined;
      const sameDesign = JSON.stringify(model.designData ?? null) === JSON.stringify(nextDesign ?? null);
      const sameRest = JSON.stringify(model.deflectionLimits ?? null) === JSON.stringify(s.deflectionLimits ?? null)
        && JSON.stringify(model.designDecisions ?? null) === JSON.stringify(s.designDecisions ?? null);
      const stored = new Map(s.elements.map(([id, v]) => [id, v as Partial<Element>]));
      const checkFields = [...STEEL_CHECK_FIELDS, 'composite'] as const;
      const checkOnlyMoved = [...model.elements].filter(([id, e]) => checkFields.some((f) => JSON.stringify(e[f] ?? null) !== JSON.stringify(stored.get(id)?.[f] ?? null)));
      const timberOf = new Map(s.materials.map(([id, v]) => [id, (v as Partial<Material>).timber]));
      const timberMoved = [...model.materials].filter(([id, m]) => timberOf.has(id) && JSON.stringify(m.timber ?? null) !== JSON.stringify(timberOf.get(id) ?? null));
      if (sameGroups && sameDesign && sameRest && checkOnlyMoved.length === 0 && timberMoved.length === 0) return;
      if (timberMoved.length) {
        for (const [id, m] of timberMoved) {
          const { timber: _now, ...rest } = m, was = timberOf.get(id);
          model.materials.set(id, { ...rest, ...(was ? { timber: JSON.parse(JSON.stringify(was)) } : {}) } as Material);
        }
        model.materials = new Map(model.materials);
      }
      if (checkOnlyMoved.length) {
        for (const [id, e] of checkOnlyMoved) {
          const next: Record<string, unknown> = { ...e };
          for (const f of checkFields) {
            const v = stored.get(id)?.[f];
            if (v === undefined) delete next[f]; else next[f] = JSON.parse(JSON.stringify(v));
          }
          model.elements.set(id, next as unknown as Element);
        }
        model.elements = new Map(model.elements);
      }
      if (!sameGroups) {
        model.groups = nextGroups;
        for (const id of nextGroups.keys()) if (id >= nextId.group) nextId.group = id + 1;
      }
      if (!sameDesign) model.designData = nextDesign;
      // Recognition carries these two along when it moves a reference to a new element id.
      const nextLimits = s.deflectionLimits !== undefined ? JSON.parse(JSON.stringify(s.deflectionLimits)) : undefined;
      if (JSON.stringify(model.deflectionLimits ?? null) !== JSON.stringify(nextLimits ?? null)) model.deflectionLimits = nextLimits;
      const nextDecisions = s.designDecisions !== undefined ? JSON.parse(JSON.stringify(s.designDecisions)) : undefined;
      if (JSON.stringify(model.designDecisions ?? null) !== JSON.stringify(nextDecisions ?? null)) model.designDecisions = nextDecisions;
      _onDesignChange?.();
    },

    /**
     * Replace the stored design decisions outside a reinforcement edit (a physical element's
     * id moved and its decisions follow it). Design channel, as the move that causes it.
     */
    setDesignDecisions(d: import('../design-contract/decisions').StoredDecisions | null): void {
      if (!_undoBatching) _pushUndoDesign?.();
      model.designDecisions = d ? JSON.parse(JSON.stringify(d)) : undefined;
    },

    /**
     * Steel member data the checks read and the analysis does not (`STEEL_CHECK_FIELDS`): on the
     * design channel, as one undo step, and the solve survives it.
     */
    setSteelCheckData<K extends SteelCheckField>(field: K, writes: ReadonlyMap<number, Element[K]>): void {
      if (writes.size === 0) return;
      if (!_undoBatching) _pushUndoDesign?.();
      for (const [id, v] of writes) {
        const e = model.elements.get(id);
        if (!e) continue;
        const next = { ...($state.snapshot(e) as Element) };
        if (v === undefined) delete next[field]; else next[field] = JSON.parse(JSON.stringify(v));
        model.elements.set(id, next);
      }
      model.elements = new Map(model.elements);
    },

    setSteelBracing(writes: ReadonlyMap<number, Element['bracing']>): void {
      this.setSteelCheckData('bracing', writes);
    },

    /**
     * Several design-only edits as one undo step on the design channel (see `restoreDesignOnly`).
     * Inside another batch it is part of that one.
     */
    batchDesign(fn: () => void): void {
      if (_undoBatching) { fn(); return; }
      _pushUndoDesign?.();
      _undoBatching = true;
      try { fn(); } finally { _undoBatching = false; }
    },

    /**
     * Restore ONLY what the views channel records (`VIEW_CHANNEL_FIELDS`): the named views and
     * the rest of the project data the analysis does not read.
     *
     * The mirror of `restoreFoundationOnly`, for the same reason: a view is a camera, it
     * changes nothing the analysis reads, so undoing a view save/rename/remove must not
     * bump `modelVersion` or fire `_onMutation` — that would retire a valid solve, the
     * exact failure that routing view entries through the full `restore()` produced.
     *
     * Every setter that records through `_pushUndoView` has its field restored here. It used to
     * restore `model.views` alone, so undoing a grid edit, recorded on the same channel, left
     * the grid in place.
     *
     * These edits fire no invalidation hook at all: nothing the solve computes reads them, so
     * there is nothing stale to drop.
     */
    restoreViewsOnly(s: ModelSnapshot): void {
      loadEpoch++;
      const m = model as unknown as Record<string, unknown>;
      const snap = s as unknown as Record<string, unknown>;
      // A code picked in the sheets is also written in the regulations, which no other step of this channel records: it goes back only with that pick.
      const sheetsCode = (of: 'rcSheets' | 'steelSheets') => model.designData?.[of]?.code;
      const codes = { rcSheets: sheetsCode('rcSheets'), steelSheets: sheetsCode('steelSheets') };
      for (const k of VIEW_CHANNEL_FIELDS) {
        const next = snap[k] !== undefined ? JSON.parse(JSON.stringify(snap[k])) : undefined;
        if (JSON.stringify(m[k] ?? null) === JSON.stringify(next ?? null)) continue;
        m[k] = next;
      }
      const roles = model.regulations?.roles, were = s.regulations?.roles;
      const chosen = [...(sheetsCode('rcSheets') !== codes.rcSheets ? ['concrete' as const] : []), ...(sheetsCode('steelSheets') !== codes.steelSheets ? ['steel' as const] : [])].filter((r) => were?.[r]);
      if (roles && were && chosen.length) {
        model.regulations = { ...model.regulations!, roles: { ...roles, ...Object.fromEntries(chosen.map((r) => [r, JSON.parse(JSON.stringify(were[r]))])) } };
      }
      // The spectra and time history were recorded here before they were known to be analysis
      // inputs; a session saved then still holds such entries. Undoing one is a model edit.
      if (JSON.stringify(s.dynamics ?? null) !== JSON.stringify(model.dynamics ?? null)) {
        model.dynamics = s.dynamics ? JSON.parse(JSON.stringify(s.dynamics)) : undefined;
        this.bumpModelVersion();
      }
      // Names of nodes and members travel on this channel too: the analysis reads neither.
      const named = <T extends { name?: string }>(map: Map<number, T>, entries: ReadonlyArray<[number, { name?: string }]> | undefined): Map<number, T> | null => {
        let out: Map<number, T> | null = null;
        for (const [id, v] of entries ?? []) {
          const cur = map.get(id);
          if (!cur || (cur.name ?? '') === (v.name ?? '')) continue;
          out ??= new Map(map);
          const { name: _old, ...rest } = cur;
          out.set(id, (v.name ? { ...rest, name: v.name } : rest) as T);
        }
        return out;
      };
      const nodes = named(model.nodes, s.nodes as never);
      if (nodes) model.nodes = nodes;
      const elements = named(model.elements, s.elements as never);
      if (elements) model.elements = elements;
    },

    /**
     * Name a node or a member, or take its name away (an empty one). One undo step on the views
     * channel: a name changes nothing the analysis reads, so the results on hand stay.
     */
    renameNode(id: number, name: string): void {
      const n = model.nodes.get(id);
      const next = name.trim();
      if (!n || (n.name ?? '') === next) return;
      _pushUndoView?.();
      const { name: _old, ...rest } = n;
      model.nodes.set(id, next ? { ...rest, name: next } : rest);
      model.nodes = new Map(model.nodes);
    },
    renameElement(id: number, name: string): void {
      const e = model.elements.get(id);
      const next = name.trim();
      if (!e || (e.name ?? '') === next) return;
      _pushUndoView?.();
      const { name: _old, ...rest } = e;
      model.elements.set(id, (next ? { ...rest, name: next } : rest) as Element);
      model.elements = new Map(model.elements);
    },

    /** Increment modelVersion to signal model changed (used by historyStore for direct mutations) */
    bumpModelVersion(discardScreen = false) { modelVersion++; _onMutation?.(discardScreen); },

    /**
     * Run multiple mutations as a single undo step.
     *
     * Re-entrant: inside an open batch it runs `fn` as part of it. It used to push a second
     * snapshot and then, in its `finally`, close the OUTER batch early, so every mutation after
     * the inner call became its own undo step — a composite command could not nest a helper
     * that batched.
     */
    /** A member's id references (self-weight lists, deflection rules, hidden in views) moved to `to`. */
    followMember(elementId: number, to: number[]): void { replaceInSelfWeight(elementId, to); },

    /**
     * Mutations that are not the user's edit and take no undo step: what a loaded model is given
     * so it reads under the current rules (the self-weight migration). Undoing past them would
     * bring back a model the app then fixes again, pushing a new step and clearing redo.
     */
    withoutUndo<T>(fn: () => T): T {
      if (_undoBatching) return fn();
      settlePending();
      _undoBatching = true;
      try { return fn(); } finally { _undoBatching = false; }
    },

    /**
     * Run edits as part of the last undo step instead of a new one: the
     * follow-up the user was asked about right after an edit (join the node a
     * drag left on another, connect the member just drawn where it crosses),
     * so one undo takes back the edit and its follow-up together.
     */
    amendLastStep(fn: () => void): void {
      if (_undoBatching) { fn(); return; }
      _undoBatching = true;
      try { fn(); } finally { _undoBatching = false; }
      this.bumpModelVersion();
    },

    batch(fn: () => void, opts: { withSetup?: boolean } = {}): void {
      if (_undoBatching) { fn(); return; }
      _pushUndo?.(opts.withSetup);
      _undoBatching = true;
      try { fn(); } finally { _undoBatching = false; }
    },

    /**
     * Several footing or soil edits as one undo step on the foundation channel: undoing them
     * keeps the solve, as each one alone does. Inside another batch it is part of that one.
     */
    batchFoundation(fn: () => void): void {
      if (_undoBatching) { fn(); return; }
      _pushUndoFoundation?.();
      _undoBatching = true;
      try { fn(); } finally { _undoBatching = false; }
    },

    /** Several edits of the views channel as one undo step (`VIEW_CHANNEL_FIELDS`): undoing them keeps the solve. */
    batchViews(fn: () => void): void {
      if (_undoBatching) { fn(); return; }
      _pushUndoView?.();
      _undoBatching = true;
      try { fn(); } finally { _undoBatching = false; }
    },

    /** Run a batch of structural mutations as a single reactive commit + undo step.
     *  Skips per-call Map/array reassignment; reassigns everything once at the end
     *  so the viewport syncs and `$effect`s re-run only once for the whole batch. */
    bulkMutate(fn: () => void): void {
      if (_bulkMutating) { fn(); return; }
      if (!_undoBatching) _pushUndo?.();
      const ownUndoBatch = !_undoBatching;
      if (ownUndoBatch) _undoBatching = true;
      _bulkMutating = true;
      rekeyLoadIndex(loadList.begin());
      constraintList.begin();
      try {
        fn();
      } finally {
        _bulkMutating = false;
        if (ownUndoBatch) _undoBatching = false;
        // Single reactive commit — one bump, one scene sync pass
        model.nodes = new Map(model.nodes);
        model.elements = new Map(model.elements);
        model.supports = new Map(model.supports);
        model.materials = new Map(model.materials);
        model.sections = new Map(model.sections);
        model.plates = new Map(model.plates);
        model.quads = new Map(model.quads);
        rekeyLoadIndex(loadList.publish());
        constraintList.publish();
        modelVersion++;
        _onMutation?.();
      }
    },

    /** Commits only the shell maps: nothing but `setShellOffset`, `updateQuad` and `updatePlate` may run inside it. */
    bulkShells(fn: () => void): void {
      if (_bulkMutating) { fn(); return; }
      if (!_undoBatching) _pushUndo?.();
      const ownUndoBatch = !_undoBatching;
      if (ownUndoBatch) _undoBatching = true;
      _bulkMutating = true;
      try {
        fn();
      } finally {
        _bulkMutating = false;
        if (ownUndoBatch) _undoBatching = false;
        model.plates = new Map(model.plates);
        model.quads = new Map(model.quads);
        modelVersion++;
        _onMutation?.();
      }
    },

    get modelVersion() { return modelVersion; },
    get loadEpoch() { return loadEpoch; },
    get projectEpoch() { return projectEpoch; },

    get model() { return model; },
    get nodes() { return model.nodes; },
    get elements() { return model.elements; },
    get supports() { return model.supports; },
    get loads(): readonly Load[] { return model.loads; },
    loadsByTarget(): LoadTargetIndex { return loadIndex(); },
    get materials() { return model.materials; },
    get sections() { return model.sections; },
    get loadCases() { return model.loadCases; },
    get combinations() { return model.combinations; },
    get resultScopes() { return model.resultScopes; },
    get combinationRules() { return model.combinationRules ?? []; },
    get views(): readonly SavedView[] { return model.views ?? []; },
    get grid(): import('../model/grid').StructuralGrid | undefined { return model.grid; },
    get dynamics() { return model.dynamics; },
    get deflectionLimits() { return model.deflectionLimits; },
    get analysis() { return model.analysis; },
    get projectInfo() { return model.projectInfo; },
    get notes() { return model.notes ?? []; },
    get underlays() { return model.underlays ?? []; },
    get designData() { return model.designData; },
    get designDecisions() { return model.designDecisions; },
    get plates() { return model.plates; },
    get quads() { return model.quads; },
    get constraints() { return model.constraints; },
    get connectors() { return model.connectors; },
    get footings() { return model.footings; },
    get geotechnical() { return model.geotechnical; },
    get kinematicResult() { return lastKinematicResult; },

    snapshot(): ModelSnapshot {
      settlePending();
      // $state.snapshot() is the official Svelte 5 API to deeply unwrap reactive proxies
      // into plain JavaScript objects. This avoids all proxy-related serialization issues.
      const snap = $state.snapshot({ ...model, footings: authoredFootings, detailing: undefined }) as unknown as ReturnType<typeof $state.snapshot<typeof model>>;
      const snapId = { ...nextId };
      const currentFootings = model.footings;
      const result: ModelSnapshot = {
        name: snap.name,
        ...(!uiStore.is3DWorkspace ? { drawPlane2D: uiStore.analysisPlane2D } : {}),
        nodes: Array.from(snap.nodes.entries()) as ModelSnapshot['nodes'],
        materials: Array.from(snap.materials.entries()) as ModelSnapshot['materials'],
        // `canonical` is a DERIVED cache keyed by the section's own dimensions,
        // not model data. Keeping it out of snapshots keeps the undo stack and
        // the saved file small, makes save/open inherently idempotent, and
        // means a restored model always re-derives and re-verifies rather than
        // trusting whatever a file happened to contain. See section/migration.
        sections: Array.from(snap.sections.entries()).map(
          ([k, v]) => {
            const { canonical: _drop, ...rest } = v as Section;
            return [k, rest];
          },
        ) as ModelSnapshot['sections'],
        elements: Array.from(snap.elements.entries()).map(([k, v]) => [k, {
          ...v,
          releaseI: { ...(v.releaseI ?? NO_RELEASE) },
          releaseJ: { ...(v.releaseJ ?? NO_RELEASE) },
        }]) as ModelSnapshot['elements'],
        supports: Array.from(snap.supports, ([id, support]) => [id, { ...support }]) as ModelSnapshot['supports'],
        loads: snap.loads.map(({ type, data }) => ({ type, data: { ...data } })),
        loadCases: snap.loadCases as ModelSnapshot['loadCases'],
        combinations: snap.combinations as ModelSnapshot['combinations'],
        plates: Array.from(snap.plates.entries()) as ModelSnapshot['plates'],
        quads: Array.from(snap.quads.entries()) as ModelSnapshot['quads'],
        /*
         * Emitted only when there are groups, so `restore(snapshot())` stays a no-op on a
         * model that has none and older files keep opening unchanged. The entries go out
         * whole — including the `data` of a kind this build may not know — because the
         * round trip is the contract: what came in comes out.
         */
        ...(snap.groups && snap.groups.size > 0
          ? { groups: Array.from(snap.groups.entries()) as ModelSnapshot['groups'] }
          : {}),
        // Same rule as groups: emitted only when stated, so older files and projects that
        // never stated one round-trip unchanged.
        ...(snap.massSource
          ? { massSource: JSON.parse(JSON.stringify(snap.massSource)) as ModelSnapshot['massSource'] }
          : {}),
        ...(snap.resultScopes
          ? { resultScopes: JSON.parse(JSON.stringify(snap.resultScopes)) as ModelSnapshot['resultScopes'] }
          : {}),
        ...(snap.combinationRules && snap.combinationRules.length > 0
          ? { combinationRules: JSON.parse(JSON.stringify(snap.combinationRules)) as ModelSnapshot['combinationRules'] }
          : {}),
        ...(snap.views && snap.views.length > 0
          ? { views: JSON.parse(JSON.stringify(snap.views)) as ModelSnapshot['views'] }
          : {}),
        ...(snap.grid && (snap.grid.axes.length > 0 || snap.grid.levels.length > 0)
          ? { grid: JSON.parse(JSON.stringify(snap.grid)) as ModelSnapshot['grid'] }
          : {}),
        ...(snap.dynamics?.timeHistory || snap.dynamics?.spectra?.length
          ? { dynamics: JSON.parse(JSON.stringify(snap.dynamics)) as ModelSnapshot['dynamics'] }
          : {}),
        ...(snap.projectInfo
          ? { projectInfo: JSON.parse(JSON.stringify(snap.projectInfo)) as ModelSnapshot['projectInfo'] }
          : {}),
        ...(snap.notes?.length
          ? { notes: JSON.parse(JSON.stringify(snap.notes)) as ModelSnapshot['notes'] }
          : {}),
        ...(snap.underlays?.length
          ? { underlays: JSON.parse(JSON.stringify(snap.underlays)) as ModelSnapshot['underlays'] }
          : {}),
        ...(snap.designData
          ? { designData: JSON.parse(JSON.stringify(snap.designData)) as ModelSnapshot['designData'] }
          : {}),
        ...(snap.designDecisions
          ? { designDecisions: JSON.parse(JSON.stringify(snap.designDecisions)) as ModelSnapshot['designDecisions'] }
          : {}),
        ...(snap.deflectionLimits?.rules.length
          ? { deflectionLimits: JSON.parse(JSON.stringify(snap.deflectionLimits)) as ModelSnapshot['deflectionLimits'] }
          : {}),
        ...(snap.analysis
          ? { analysis: JSON.parse(JSON.stringify(snap.analysis)) as ModelSnapshot['analysis'] }
          : {}),
        constraints: [...snap.constraints] as ModelSnapshot['constraints'],
        ...savedFootprintLinks(this.constraints),
        connectors: Array.from(snap.connectors.entries()) as ModelSnapshot['connectors'],
        nextId: { ...snapId } as ModelSnapshot['nextId'],
        // Stamp the corrected local-axis convention on every snapshot/save so
        // models written from now on are self-describing.
        localAxisConvention: snap.localAxisConvention ?? 'zUpStrongAxis',
        ...(tableCovers() ? { coverDefaults: 'table' as const } : {}),
        codeSettings: snap.codeSettings
          ? (JSON.parse(JSON.stringify(snap.codeSettings)) as ProjectCodeSettings)
          : defaultCodeSettings(),
        detailing: detailing ?? emptyPublishedDetailing,
        // Both of these were declared on StructureModel AND on ModelSnapshot and
        // emitted by neither, so the regulation stack and the revision vector were
        // dropped by every path that goes through snapshot(): .ded save, undo/redo,
        // tab capture and autosave. A project silently reverted to the default
        // regulations on open, and a stored certificate's stamp became
        // uninterpretable because the vector it was compared against was gone.
        regulations: snap.regulations
          ? (JSON.parse(JSON.stringify(snap.regulations)) as StoredRegulations)
          : undefined,
        // What was emitted and what was retouched by hand. Read from their own stores rather
        // than from `model`, because neither is model data: an emission belongs to the project's
        // history and a hand edit to the session's. They ride here so that save, autosave and
        // tab capture carry them at once — and `restore()` ignores them on the way back, so
        // undo cannot un-happen an export. See `project-provenance.ts`.
        ..._captureProvenance?.(),
        revisions: snap.revisions ? { ...snap.revisions } : undefined,
        /*
         * Cloned deeply, because `choices.bolts` and `choices.battens` are nested objects: a
         * shallow copy would leave the saved project sharing them with the live model, so
         * editing a batten gap would rewrite the undo entry meant to go back before it.
         *
         * Absent stays absent, like `regulations` above — `restore(snapshot())` has to be a
         * no-op, and materialising an empty container here would make a cancelled CAD draft
         * differ from its own starting point.
         */
        jointDesigns: snap.jointDesigns
          ? cloneStoredJointDesigns(snap.jointDesigns as StoredJointDesigns)
          : undefined,
        // Cloned one level deeper than the other Map families because `pedestal` is a
        // nested object: a shallow `{ ...v }` would share it between the snapshot and the
        // live model, so editing a pedestal would silently rewrite the undo entry.
        footings: Array.from(snap.footings.entries()).map(
          ([k, v]): [number, StoredFooting] => [
            k,
            {
              ...snapshotWallStrip(v, currentFootings.get(k)!), ...(v.pedestal ? { pedestal: { ...v.pedestal } } : {}),
              ...(v.anchor ? { anchor: [...v.anchor] as [number, number] } : {}),
              ...(v.piles ? { piles: { ...v.piles } } : {}),
            },
          ],
        ),
        // Emitted even when absent, like `codeSettings` and `detailing` above: a container
        // the UI binds to and mutates is far easier to reason about when it always exists,
        // and emitting the empty form keeps `restore(snapshot())` a no-op.
        geotechnical: snap.geotechnical
          ? (JSON.parse(JSON.stringify(snap.geotechnical)) as ProjectGeotechnical)
          : emptyGeotechnical(),
        // Emitted always, for the same reason as `geotechnical` above: `restore(snapshot())`
        // has to be a no-op, and a preference that vanished on save would take the project
        // back to the default mat on every open.
        footingMatPreferences: { ...(snap.footingMatPreferences ?? defaultFootingMatPreferences()) },
      };
      if (snap.provenance) {
        result.provenance = {
          ...snap.provenance,
          assumptions: [...snap.provenance.assumptions],
          layerMappings: snap.provenance.layerMappings.map((m) => ({ ...m })),
        };
      }
      return result;
    },

    _setCaptureProvenance(fn: () => Pick<ModelSnapshot, 'exports' | 'manualEdits' | 'solvedWith' | 'pendingRecheckNotice'>): void {
      _captureProvenance = fn;
    },

    /** Work told before any edit, undo, restore or analysis read lands, so it can finish or know it was undone; the returned function drops it. */
    untilSettled(settle: (why: SettleReason) => void): () => void {
      _unsettled.add(settle);
      _pendingWork = _unsettled.size;
      return () => { _unsettled.delete(settle); _pendingWork = _unsettled.size; };
    },

    /** Whether work such as a sliced remesh is still landing; reading the model now would finish it at once. */
    get hasPendingWork(): boolean { return _pendingWork > 0; },

    settlePending,

    restore(rawSnapshot: ModelSnapshot, beforeInstall?: () => void): void {
      settlePending('restore');
      // ── Why the incoming snapshot is unwrapped before anything reads it ──────────
      //
      // Every family below is copied ONE level deep (`{ ...v }`), which is enough to stop the
      // restored model from aliasing the snapshot's top-level records but NOT enough to stop
      // it from aliasing their nested arrays and objects — `quad.nodes`, `diaphragm.slaveNodes`,
      // `element.reinforcement`, a load's `data`.
      //
      // That aliasing is normally invisible. It stops being invisible the moment a caller holds
      // the snapshot in reactive state, which two of them do: the autosave banner keeps the
      // parsed project in `$state`, and the tab manager keeps every tab's captured state there.
      // Svelte then hands back a deep PROXY of that snapshot, the shallow copies adopt those
      // proxies into the live model, and the proxies travel all the way to
      // `worker.postMessage`, where structured clone refuses an exotic object outright:
      // `DataCloneError: [object Array] could not be cloned`. Restoring a project and pressing
      // Calcular died there, and the sequential fallback then died on the same data for an
      // unrelated reason, so the user saw two errors and no results.
      //
      // Copying once, here, is what makes "the model holds plain data it owns" true for every
      // family at once, rather than for whichever families someone remembered to clone deeply.
      // `plainDeepCopy` rather than `$state.snapshot`: compiled for the server the rune is the
      // identity function, so the guarantee would hold in the browser and evaporate under the
      // test suite — which is where it has to be provable.
      // `exports` and `manualEdits` are deliberately NOT read here. This is the undo/redo path
      // as well as the file-open path, and an export is a historical fact: the undo entry was
      // pushed before the file was written, so restoring its emission list would silently delete
      // a record of something that really happened. They are adopted once per project by
      // `hydrateProjectProvenance`, which file-open and tab-activation call.
      const { detailing: savedDetailing, ...modelFields } = rawSnapshot;
      const copy = plainDeepCopy(modelFields);
      const mode = isAnalysisMode(copy.analysisMode) ? copy.analysisMode : uiStore.analysisMode;
      const plane = requireStoredProjectInput({ ...copy, analysisMode: mode });
      const constraints = restoreFootprintLinks(migrateModelConstraints(copy.constraints), copy.footprintLinks);
      if (copy.combinations !== undefined) requireCombinationInput(copy.combinations);
      const s = canonicalizeModelAliases(copy);
      requireStructureInput(s, { allowStoredNullDensity: true, storedSupportKeys: true });
      beforeInstall?.();
      if (!is3DWorkspace(mode)) uiStore.analysisPlane2D = plane;
      loadEpoch++;
      _onReplaced?.();
      const migratedDetailing = restoreDetailing(savedDetailing);
      modelVersion++;
      _onMutation?.();
      if (s.name) model.name = s.name;
      model.nodes = new Map(s.nodes.map(([k, v]) => [k, { ...v }]));
      model.materials = new Map(s.materials.map(([k, v]) => [k, { ...v }]));
      // Canonical section state is re-derived from each section's own
      // dimensions rather than trusted as stored: a saved digest is a claim to
      // be checked, and solver preparation reads these values synchronously,
      // so a stale one would become wrong numbers with no later chance to
      // notice. `restoreSections` also deep-copies, so a restored model never
      // shares polygon arrays with the snapshot it came from.
      model.sections = restoreCanonicalSections(
        new Map(s.sections.map(([k, v]) => [k, { ...v } as Section])),
      );
      model.elements = new Map(s.elements.map(([k, v]) => [k, {
        ...v,
        releaseI: { ...(v.releaseI ?? NO_RELEASE) },
        releaseJ: { ...(v.releaseJ ?? NO_RELEASE) },
      }]));
      // Deduplicate supports: keep only the last support per node (legacy cleanup)
      const supEntries = s.supports as [number, Support][];
      const seenNodes = new Set<number>();
      const dedupedEntries: [number, Support][] = [];
      for (let i = supEntries.length - 1; i >= 0; i--) {
        const [k, v] = supEntries[i];
        if (!seenNodes.has(v.nodeId)) {
          seenNodes.add(v.nodeId);
          dedupedEntries.push([k, supportWithStoredId(k, v)]);
        }
      }
      dedupedEntries.reverse();
      model.supports = new Map(dedupedEntries);
      model.loads = s.loads as unknown as Load[];
      // Arcs drawn before #418 (SP-15) left their members on the default local axes, which turn
      // the near-vertical members of an arch by 90°: they take the arc's own orientation. Not a
      // member any load or support refers to: its local data would change direction with it.
      const referenced = new Set<number>();
      for (const l of model.loads) {
        const d = l.data as { elementId?: unknown; elementIds?: unknown } | undefined;
        if (typeof d?.elementId === 'number') referenced.add(d.elementId);
        if (Array.isArray(d?.elementIds)) for (const id of d.elementIds) if (typeof id === 'number') referenced.add(id);
      }
      for (const sp of model.supports.values()) {
        const id = (sp as { dofLocalElementId?: unknown }).dofLocalElementId;
        if (typeof id === 'number') referenced.add(id);
      }
      migrateArcLocalAxes(model.elements, model.nodes, (id) => referenced.has(id));
      model.loadCases = s.loadCases
        ? s.loadCases.map(c => ({ type: (c as any).type ?? inferLoadCaseType(c.name), ...c }))
        : [{ id: 1, type: 'D' as LoadCaseType, name: 'Dead Load' }, { id: 2, type: 'L' as LoadCaseType, name: 'Live Load' }, { id: 3, type: 'W' as LoadCaseType, name: 'Wind' }, { id: 4, type: 'E' as LoadCaseType, name: 'Earthquake' }];
      model.combinations = s.combinations
        ? s.combinations.map(c => ({ ...c, factors: c.factors.map(f => ({ ...f })) }))
        : [];
      // `shellFamily` was a field nothing read, removed in PRO 18; older files still carry it.
      const shell = <T,>(v: T): T => { const { shellFamily: _gone, ...rest } = v as T & { shellFamily?: unknown }; return rest as T; };
      model.plates = s.plates ? new Map(s.plates.map(([k, v]) => [k, shell({ ...v })] as [number, Plate])) : new Map();
      model.quads = s.quads ? new Map(s.quads.map(([k, v]) => [k, shell({ ...v })] as [number, Quad])) : new Map();
    /*
     * Groups come back whole, `data` included.
     *
     * The deep clone is the point: `members` holds arrays, and a shallow copy would leave
     * the restored model sharing them with the snapshot, so adding an element to a group
     * would reach back and edit the undo entry meant to go back before it. The same trap
     * `choices.bolts` documents a few lines up.
     */
    model.groups = s.groups
      ? new Map(s.groups.map(([k, v]) => [k, JSON.parse(JSON.stringify(v)) as ModelGroup]))
      : new Map();
    model.massSource = normalizeMassSource(s.massSource);
    model.resultScopes = s.resultScopes ? JSON.parse(JSON.stringify(s.resultScopes)) : undefined;
    model.combinationRules = s.combinationRules ? JSON.parse(JSON.stringify(s.combinationRules)) : undefined;
    model.views = s.views ? JSON.parse(JSON.stringify(s.views)) : undefined;
    model.grid = s.grid ? JSON.parse(JSON.stringify(s.grid)) : undefined;
    model.dynamics = s.dynamics ? JSON.parse(JSON.stringify(s.dynamics)) : undefined;
    model.deflectionLimits = s.deflectionLimits ? JSON.parse(JSON.stringify(s.deflectionLimits)) : undefined;
    model.analysis = s.analysis ? JSON.parse(JSON.stringify(s.analysis)) : undefined;
    model.projectInfo = s.projectInfo ? JSON.parse(JSON.stringify(s.projectInfo)) : undefined;
    model.notes = s.notes ? JSON.parse(JSON.stringify(s.notes)) : undefined;
    model.underlays = s.underlays ? JSON.parse(JSON.stringify(s.underlays)) : undefined;
    model.designData = migrateStoredDesignData(s.designData);
    model.designDecisions = s.designDecisions ? migrateStoredDecisions(s.designDecisions) : undefined;
      model.constraints = constraints;
      model.connectors = new Map(s.connectors?.map(([key, connector]) => [key, { ...connector }]));
      nextId.node = s.nextId.node;
      nextId.material = s.nextId.material;
      nextId.section = s.nextId.section;
      nextId.element = s.nextId.element;
      nextId.support = s.nextId.support;
      nextId.load = s.nextId.load;
      nextId.loadCase = s.nextId.loadCase ?? 3;
      nextId.combination = s.nextId.combination ?? 1;
      nextId.plate = s.nextId.plate ?? 1;
      nextId.quad = s.nextId.quad ?? 1;
      nextId.connector = (s.nextId as any).connector ?? 1;
      // Older files have no group counter; stale counters must not overwrite a saved group.
      let firstUnusedGroupId = 1;
      for (const id of model.groups.keys()) firstUnusedGroupId = Math.max(firstUnusedGroupId, id + 1);
      const savedGroupId = s.nextId.group;
      nextId.group = typeof savedGroupId === 'number' && Number.isSafeInteger(savedGroupId)
        ? Math.max(firstUnusedGroupId, savedGroupId)
        : firstUnusedGroupId;
      // `?? []` guards: a hand-edited/older/partial `.ded` may carry a
      // `provenance` object without `assumptions`/`layerMappings`. restore()
      // runs after the model is already mutated and is not wrapped in a
      // rollback, so an unguarded `[...undefined]` / `.map` would throw mid-load
      // and leave a half-loaded model instead of degrading gracefully.
      model.provenance = s.provenance
        ? {
            ...s.provenance,
            assumptions: [...(s.provenance.assumptions ?? [])],
            layerMappings: (s.provenance.layerMappings ?? []).map((m) => ({ ...m })),
          }
        : undefined;
      // No legacy mode: a model loaded without convention metadata is evaluated
      // under the corrected convention (the only one). The "old model" note is
      // surfaced at the .ded boundary (file.ts), not here.
      model.localAxisConvention = s.localAxisConvention ?? 'zUpStrongAxis';
      // Migration is deliberate, not a fallback: a project with no settings is stamped
      // CIRSOC 201-2005, the edition its stored results were actually checked against.
      model.codeSettings = migrateCodeSettings(s.codeSettings).settings;
      model.detailing = migratedDetailing;
      // `migrateRegulations` was written, unit-tested and never called from anywhere in
      // production. Calling it here is what makes a stored regulation stack survive a
      // save/open, an undo and a tab switch, and what upgrades a v1 (CIRSOC-specific)
      // payload instead of misreading it.
      //
      // An ABSENT stack is left absent rather than materialised into the default. That is
      // not a detail: `snapshot()`/`restore()` has to be idempotent, because Cancel on a
      // CAD draft is implemented as "restore the snapshot taken before Apply" and is
      // asserted to undo EXACTLY. Materialising defaults here made a cancelled draft differ
      // from its own starting point by a whole regulation stack. Absent already means
      // "derive the defaults" everywhere that reads it, so nothing is lost by respecting it.
      //
      // Its `rescuedAggregateMm` is deliberately dropped: the v1 aggregate size is already
      // recovered by `migrateCodeSettings` above, which reads the same
      // `concrete.maxAggregateSizeMm` field into its own home on `codeSettings`. Taking it
      // twice would not place it anywhere new. Its `notices` are dropped for the same
      // reason `migrateCodeSettings`'s are — migration notes are surfaced at the .ded
      // boundary in file.ts, not from inside a restore that undo/redo also drives.
      model.regulations = s.regulations === undefined
        ? undefined
        : migrateRegulations(s.regulations).stored;
      // The revision vector is restored as stored. It is NOT reset to `emptyRevisions()`:
      // the whole point of a stamp is that it is compared against the vector the project
      // actually carries, so zeroing it on open would make every stored certificate look
      // freshly current.
      model.revisions = s.revisions ? { ...s.revisions } : undefined;
      /*
       * The joint designs, restored as stored — and this line is the whole of I-07.
       *
       * Loading another model REPLACES the field instead of merging into it, so a second model
       * in the same session cannot inherit the first one's joints: a snapshot without the field
       * lands as `undefined`, which the store reads as no joints at all. That is why nothing has
       * to remember to call `reset()`; replacing the project IS the reset.
       *
       * The stored joints are not filtered here. They are matched against the live nodes and
       * elements on every read — see `reconcileJointDesigns` — because a node deleted after the
       * project opened has to make its joint obsolete too, and a load-time pass would have
       * already run.
       */
      model.jointDesigns = s.jointDesigns
        ? cloneStoredJointDesigns(s.jointDesigns)
        : undefined;
      // Footings and the ground they bear on. `migrateFootings` drops a footing whose
      // stored node reference is not a number rather than repairing it — a footing
      // attached to nothing has no reaction, and inventing a node moves someone's
      // foundation. An absent geotechnical set becomes EMPTY, never a seeded stratum.
      authoredFootings = migrateFootings(s.footings, { cover: DEFAULT_COVER }).footings;
      model.geotechnical = migrateGeotechnical(s.geotechnical).geotechnical;
      // An absent field is a project saved before mat preferences existed, and it loads at the
      // 16/16/AUTO values the invisible constant was already applying to it. `undefined` is
      // therefore NOT preserved here: there is no "no preference" state for a mat whose
      // diameter every footing check in the project already depends on.
      model.footingMatPreferences =
        migrateFootingMatPreferences(s.footingMatPreferences).preferences;
      nextId.footing = s.nextId.footing
        ?? (Math.max(0, ...authoredFootings.keys()) + 1);
      nextId.soilProfile = s.nextId.soilProfile
        ?? (Math.max(0, ...(model.geotechnical?.profiles ?? []).map((p) => p.id)) + 1);
      // Older files have no spectrum counter, and a saved one is never behind what is in use.
      const savedSpectrumId = s.nextId.spectrum;
      nextId.spectrum = Math.max(firstUnusedSpectrumId(), Number.isSafeInteger(savedSpectrumId) ? savedSpectrumId! : 1);
    },

    /** Explicit user action: clear the CAD-draft "unreviewed" tag. */
    markProvenanceReviewed(): void {
      if (!model.provenance) return;
      if (!_undoBatching) _pushUndo?.();
      model.provenance = { ...model.provenance, status: 'reviewed' as ModelProvenance['status'] };
    },

    /**
     * Before an edit that makes a standing plane model a space one: rewrite it
     * in space coordinates as it is shown (materialize-space.ts). A no-op
     * outside the space workspace, or when the model is not a standing plane one.
     */
    ensureSpaceCoordinates(): boolean {
      if (_replayingFixture || !uiStore.is3DWorkspace) return false;
      if (uiStore.viewportPresentation3D !== 'upright2dIn3d') return false;
      const changed = materializeStandingPlaneModel(model as unknown as ModelData, () => nextId.load++);
      if (changed) {
        modelVersion++;
        _onMutation?.();
      }
      uiStore.useNative3DPresentation();
      return changed;
    },

    addNode(x: number, y: number, z?: number, plateShapeOwner?: number): number {
      if (!_undoBatching) _pushUndo?.();
      this.ensureSpaceCoordinates();
      const id = nextId.node++;
      const node: Node = { id, x, y };
      if (plateShapeOwner !== undefined) node.plateShapeOwner = plateShapeOwner;
      if (z !== undefined && z !== 0) node.z = z;
      model.nodes.set(id, node);
      if (!_bulkMutating) model.nodes = new Map(model.nodes);
      if (!_undoBatching) {
        if (uiStore.is3DWorkspace) {
          uiStore.useNative3DPresentation();
        }
      }
      return id;
    },

    /**
     * A node at this position: the one already there within `tol` per axis, else a
     * new one. The one canonical weld.
     *
     * `addNode` stays deliberately blind — project load, undo/redo and model code
     * must reproduce ids exactly. But an interactive path that wants "a node here"
     * (paste, coordinate import, a table row) and creates a second node in an
     * occupied place leaves two nodes that look joined and analyse as a cut, with
     * no visible symptom. Those paths come through here.
     *
     * A weld is not a mutation: no undo step, no modelVersion bump — nothing changed.
     * A plane model standing in the space workspace is rewritten in space coordinates
     * first (`ensureSpaceCoordinates`), as `addNode` would: the point arrives in the
     * coordinates the reader sees, and compared with nodes still stored in the plane's,
     * the column top shown at (0, 0, 3) was missed and a twin made on it.
     */
    addNodeWelded(x: number, y: number, z?: number, tol = weldTolerance()): number {
      this.spaceBeforeWeld();
      const existing = findCoincidentNode(model.nodes.values(), x, y, z ?? 0, tol);
      if (existing !== null) return existing;
      return this.addNode(x, y, z);
    },

    /**
     * `addNodeWelded` for many points at once: one spatial index for the lookups, not a scan
     * of every node per point, and one undo step — none when every point welds. Points of the
     * batch that coincide with each other share one new node. `ids` follows `points`;
     * `created` are the nodes it added.
     */
    addNodesWelded(points: ReadonlyArray<readonly [number, number, number?]>, tol = weldTolerance()): { ids: number[]; created: number[] } {
      this.spaceBeforeWeld();
      const index = new NodeIndex(tol);
      for (const n of model.nodes.values()) index.add(n.id, [n.x, n.y, n.z ?? 0]);
      // Points still to create stand in the index under negative ids until they have real ones.
      const pending: Array<[number, number, number]> = [];
      const where = (id: number): [number, number, number] | undefined => {
        if (id < 0) return pending[-id - 1];
        const n = model.nodes.get(id);
        return n ? [n.x, n.y, n.z ?? 0] : undefined;
      };
      const hits = points.map(([x, y, z]) => {
        const p: [number, number, number] = [x, y, z ?? 0];
        const hit = index.find(p, where);
        if (hit !== null) return hit;
        pending.push(p);
        index.add(-pending.length, p);
        return -pending.length;
      });
      if (pending.length === 0) return { ids: hits, created: [] };
      const created: number[] = [];
      this.batch(() => { for (const [x, y, z] of pending) created.push(this.addNode(x, y, z || undefined)); });
      return { ids: hits.map((id) => (id < 0 ? created[-id - 1]! : id)), created };
    },

    /** A standing plane model becomes a space one before a space point is looked up in it. */
    spaceBeforeWeld(): void {
      if (uiStore.viewportPresentation3D !== 'upright2dIn3d' || !uiStore.is3DWorkspace) return;
      // The rewrite changes every node's coordinates: it is undoable, as when `addNode` makes it.
      if (!_undoBatching) _pushUndo?.();
      this.ensureSpaceCoordinates();
    },

    /**
     * Change a member's properties, and say that the model changed.
     *
     * `ElementEditor` used to assign straight onto the element object —
     * `elem.materialId = …`, `elem.releaseI = …` — which changes the data and
     * tells nothing. `modelVersion` did not move, so everything keyed on it
     * went on believing the model was the one that had been analysed; the
     * mutation hook never fired; the elements Map was never reassigned, so
     * the canvas had no reason to redraw; and the results on screen still
     * described the member's old section.
     *
     * Every other edit goes through a method like this one for exactly those
     * reasons. Swapping a material is not a smaller change than moving a
     * node just because it is easier to type.
     */
    updateElement(id: number, patch: Partial<Element>): void {
      const elem = model.elements.get(id);
      if (!elem) return;
      if (!_bulkMutating) { modelVersion++; _onMutation?.(); }
      model.elements.set(id, { ...elem, ...patch, id: elem.id });
      if (!_bulkMutating) model.elements = new Map(model.elements);
    },

    /** Reverse a member (I ↔ J) without changing the structure; see reverse-element.ts. */
    /** `undo: false` when the caller already recorded the step (the member card). */
    reverseElement(id: number, opts: { undo?: boolean } = {}): void {
      if (!model.elements.has(id)) return;
      if (!_undoBatching && opts.undo !== false) _pushUndo?.();
      modelVersion++;
      _onMutation?.();
      reverseElementInModel(model, id, uiStore.is3DWorkspace);
      model.elements = new Map(model.elements);
    },

    updateNodeZ(id: number, z: number): void {
      if (model.nodes.has(id)) {
        if (!_undoBatching) _pushUndo?.();
        // A depth given to one node of a standing plane model makes it a space
        // one; without the rewrite every other y is read as a depth and the
        // frame lies down. In the plane model's coordinates z is the depth, so
        // after the rewrite it is y.
        const rewrote = uiStore.is3DWorkspace && this.ensureSpaceCoordinates();
        const node = model.nodes.get(id)!;
        model.nodes.set(id, rewrote ? { ...node, y: z } : { ...node, z });
        model.nodes = new Map(model.nodes);
      }
    },

    addElement(nodeI: number, nodeJ: number, type: 'frame' | 'truss' = 'frame'): number {
      if (!_undoBatching) _pushUndo?.();
      const id = nextId.element++;
      model.elements.set(id, {
        id,
        type,
        nodeI,
        nodeJ,
        materialId: 1,
        sectionId: 1,
        releaseI: { ...NO_RELEASE },
        releaseJ: { ...NO_RELEASE },
      });
      if (!_bulkMutating) model.elements = new Map(model.elements);
      return id;
    },

    /**
     * Add a support with every field it carries, replacing any on the same node.
     *
     * For the edit layer, which copies supports whole — `addSupport` takes a subset of the
     * fields, and an inclined support's normal, among others, is not in it.
     */
    addSupportEntry(fields: Omit<Support, 'id'>): number {
      if (!_undoBatching) _pushUndo?.();
      for (const [existingId, existingSup] of model.supports) {
        if (existingSup.nodeId === fields.nodeId) { model.supports.delete(existingId); break; }
      }
      const id = nextId.support++;
      const support = { ...JSON.parse(JSON.stringify(fields)), id } as Support;
      model.supports.set(id, support);
      if (!_bulkMutating) model.supports = new Map(model.supports);
      return id;
    },

    /**
     * Rename node ids in constraints, connectors and footings — the references the edit layer
     * cannot reach through the other mutators. `to` maps old id → new id.
     *
     * Renaming can make the two ends of a constraint one node: a weld or a merge of two nodes
     * that were tied to each other. The two nodes are one now, so the tie says nothing, and kept
     * it is a node tied to itself, which the solver rejects as a circular chain. Such a
     * constraint is dropped, as `removeNode` dropped it before references were renamed: a
     * master–slave pair that became one node; a diaphragm's slave that became its master (and
     * the diaphragm, when no other slave is left), its slaves counted once; a linear MPC whose
     * terms on the same node and DOF now cancel (u₇ − u₃ = 0 welded is u₃ − u₃ = 0).
     */
    remapNodeReferences(to: Map<number, number>): void {
      if (to.size === 0) return;
      if (!_undoBatching) _pushUndo?.();
      const r = (n: number) => to.get(n) ?? n;
      model.constraints = model.constraints.flatMap((c): Constraint3D[] => {
        const x = JSON.parse(JSON.stringify(c)) as Record<string, unknown>;
        if (typeof x.masterNode === 'number') x.masterNode = r(x.masterNode);
        if (typeof x.slaveNode === 'number') x.slaveNode = r(x.slaveNode);
        if (typeof x.slaveNode === 'number' && x.slaveNode === x.masterNode) return [];
        if (Array.isArray(x.slaveNodes)) {
          x.slaveNodes = [...new Set((x.slaveNodes as number[]).map(r))].filter((n) => n !== x.masterNode);
          if ((x.slaveNodes as number[]).length === 0) return [];
        }
        if (Array.isArray(x.terms) && (x.terms as Array<{ nodeId: number }>).some((t) => to.has(t.nodeId))) {
          type Term = { nodeId: number; dof: number; coefficient: number };
          const terms = new Map<string, Term>();
          for (const t of x.terms as Term[]) {
            const key = `${r(t.nodeId)}:${t.dof}`;
            const prev = terms.get(key);
            terms.set(key, prev ? { ...prev, coefficient: prev.coefficient + t.coefficient } : { ...t, nodeId: r(t.nodeId) });
          }
          const scale = Math.max(...(x.terms as Term[]).map((t) => Math.abs(t.coefficient)));
          x.terms = [...terms.values()].filter((t) => Math.abs(t.coefficient) > 1e-12 * scale);
          if ((x.terms as Term[]).length === 0) return [];
        }
        return [x as unknown as Constraint3D];
      });
      if (model.connectors.size > 0) {
        model.connectors = new Map([...model.connectors].map(([id, c]) => [id, { ...c, nodeI: r(c.nodeI), nodeJ: r(c.nodeJ) }]));
      }
      let remapped = authoredFootings;
      for (const [id, f] of authoredFootings) {
        const next = remapFootingNodes(f, to);
        if (next === f) continue;
        if (remapped === authoredFootings) remapped = new Map(authoredFootings);
        remapped.set(id, { ...next, revision: f.revision + 1 });
      }
      authoredFootings = remapped;
      // A point mass follows its node; two merged onto one node both stay (their masses add).
      const points = model.massSource?.points;
      if (points?.some((p) => to.has(p.nodeId))) {
        model.massSource = { ...model.massSource!, points: points.map((p) => (to.has(p.nodeId) ? { ...p, nodeId: r(p.nodeId) } : p)) };
      }
    },

    /** Node ids named by constraints, connectors, footings and point masses. */
    referencedNodeIds(constraints?: readonly Constraint3D[]): Set<number> {
      const out = new Set<number>();
      for (const c of constraints ?? this.constraints) {
        const x = c as unknown as { masterNode?: number; slaveNode?: number; slaveNodes?: number[]; terms?: Array<{ nodeId: number }> };
        for (const n of [x.masterNode, x.slaveNode, ...(x.slaveNodes ?? []), ...(x.terms ?? []).map((t) => t.nodeId)]) if (typeof n === 'number') out.add(n);
      }
      for (const c of model.connectors.values()) { out.add(c.nodeI); out.add(c.nodeJ); }
      for (const f of authoredFootings.values()) { out.add(f.nodeId); for (const n of f.supportedNodeIds ?? []) out.add(n); for (const strap of f.straps ?? []) if (strap.nodeId !== undefined) out.add(strap.nodeId); }
      for (const p of model.massSource?.points ?? []) out.add(p.nodeId);
      return out;
    },

    /** Replace the corner order of a quad — how a reflection keeps its normal. For the edit layer. */
    updateQuadNodes(id: number, nodes: [number, number, number, number]): void {
      const q = model.quads.get(id);
      if (!q) return;
      if (!_undoBatching) _pushUndo?.();
      model.quads.set(id, { ...q, nodes: [...nodes] as Quad['nodes'] });
      model.quads = new Map(model.quads);
    },

    /** Replace the corner order of a plate. See `updateQuadNodes`. */
    updatePlateNodes(id: number, nodes: [number, number, number]): void {
      const p = model.plates.get(id);
      if (!p) return;
      if (!_undoBatching) _pushUndo?.();
      model.plates.set(id, { ...p, nodes: [...nodes] as Plate['nodes'] });
      model.plates = new Map(model.plates);
    },

    /** Replace the load list whole, ids kept. For an edit that rewrites loads in place. */
    replaceLoads(loads: Load[]): void {
      const canonical = loads.map(l => canonicalizeLoadAliases({ type: l.type, data: { ...l.data } } as Load));
      if (!_undoBatching) _pushUndo?.();
      model.loads = canonical;
    },

    /** Add a load of any type, whole, under a new id. For the edit layer; see `addSupportEntry`. */
    addLoadEntry(load: Load): number {
      return insertLoadEntries([load])[0]!;
    },

    /**
     * Many loads at once, each under a new id, in one write of the list. One at a time, every
     * write copied the whole list: a building's thousands of slab loads took a minute.
     */
    addLoadEntries: insertLoadEntries,

    /** Add a quad or a plate with every field it carries. For the edit layer. */
    addShellEntry(kind: 'quad' | 'plate', fields: Omit<Quad, 'id'> | Omit<Plate, 'id'>): number {
      if (!_undoBatching) _pushUndo?.();
      if (kind === 'quad') {
        const id = nextShellId();
        model.quads.set(id, { ...JSON.parse(JSON.stringify(fields)), id } as Quad);
        if (!_bulkMutating) model.quads = new Map(model.quads);
        return id;
      }
      const id = nextShellId();
      model.plates.set(id, { ...JSON.parse(JSON.stringify(fields)), id } as Plate);
      if (!_bulkMutating) model.plates = new Map(model.plates);
      return id;
    },

    addSupport(
      nodeId: number, type: SupportType, springs?: SupportSprings, opts?: SupportOpts,
    ): number {
      if (!_undoBatching) _pushUndo?.();
      // A space support on a standing plane model makes it a space one.
      if (needsSpaceForSupport(type, opts?.dofRestraints)) this.ensureSpaceCoordinates();
      // Remove existing support on this node (only one support per node allowed)
      for (const [existingId, existingSup] of model.supports) {
        if (existingSup.nodeId === nodeId) {
          model.supports.delete(existingId);
          break;
        }
      }
      const id = nextId.support++;
      model.supports.set(id, supportOf(id, nodeId, type, springs, opts));
      if (!_bulkMutating) model.supports = new Map(model.supports);
      return id;
    },

    /**
     * The same support on many nodes, as `addSupport` on each, in one undo step: a node that holds
     * one takes the new one in its place. One pass over the supports and one copy of the map, where
     * `addSupport` per node scans and copies them all each time (8000 nodes took seconds).
     */
    addSupports(nodeIds: readonly number[], type: SupportType, springs?: SupportSprings, opts?: SupportOpts): number[] {
      if (nodeIds.length === 0) return [];
      if (!_undoBatching) _pushUndo?.();
      if (needsSpaceForSupport(type, opts?.dofRestraints)) this.ensureSpaceCoordinates();
      const into = _bulkMutating ? model.supports : new Map(model.supports);
      const held = new Map<number, number>();
      for (const [id, s] of into) held.set(s.nodeId, id);
      const ids = nodeIds.map((nodeId) => {
        const old = held.get(nodeId);
        if (old !== undefined) into.delete(old);
        const id = nextId.support++;
        into.set(id, supportOf(id, nodeId, type, springs, opts));
        held.set(nodeId, id);
        return id;
      });
      if (!_bulkMutating) model.supports = into;
      return ids;
    },

    addNodalLoad(nodeId: number, fx: number, fz: number, my: number = 0, caseId?: number): number {
      if (!_undoBatching) _pushUndo?.();
      const id = nextId.load++;
      const data: NodalLoad = { id, nodeId, fx, fz, my };
      if (caseId !== undefined) data.caseId = caseId;
      const entry = { type: 'nodal' as const, data };
      loadList.append([entry]);
      return id;
    },

    addDistributedLoad(elementId: number, qI: number, qJ?: number, angle?: number, isGlobal?: boolean, caseId?: number, a?: number, b?: number): number {
      if (!_undoBatching) _pushUndo?.();
      const id = nextId.load++;
      const data: DistributedLoad = { id, elementId, qI, qJ: qJ ?? qI };
      if (angle !== undefined && angle !== 0) data.angle = angle;
      if (isGlobal) data.isGlobal = true;
      if (caseId !== undefined) data.caseId = caseId;
      if (a !== undefined && a > 0) data.a = a;
      if (b !== undefined) data.b = b;
      const entry = { type: 'distributed' as const, data };
      loadList.append([entry]);
      return id;
    },

    addPointLoadOnElement(elementId: number, a: number, p: number, opts?: { px?: number; my?: number; mz?: number; angle?: number; isGlobal?: boolean; caseId?: number }): number {
      const pointMy = requirePlanarPointMoment({ ...opts, elementId, id: nextId.load });
      if (!_undoBatching) _pushUndo?.();
      const id = nextId.load++;
      const data: PointLoadOnElement = { id, elementId, a, p };
      if (opts?.px !== undefined && opts.px !== 0) data.px = opts.px;
      if (pointMy !== undefined && pointMy !== 0) data.my = pointMy;
      if (opts?.angle !== undefined && opts.angle !== 0) data.angle = opts.angle;
      if (opts?.isGlobal) data.isGlobal = true;
      if (opts?.caseId !== undefined) data.caseId = opts.caseId;
      const entry = { type: 'pointOnElement' as const, data };
      loadList.append([entry]);
      return id;
    },

    addThermalLoad(elementId: number, dtUniform: number, dtGradient: number = 0, caseId?: number, extra?: Pick<ThermalLoad, 'dtGradientY'>): number {
      if (!_undoBatching) _pushUndo?.();
      const id = nextId.load++;
      const data: ThermalLoad = { id, elementId, dtUniform, dtGradient, ...extra };
      if (caseId !== undefined) data.caseId = caseId;
      const entry = { type: 'thermal' as const, data };
      loadList.append([entry]);
      return id;
    },

    // ─── 3D Load CRUD ─────────────────────────────────────────────

    addNodalLoad3D(nodeId: number, fx: number, fy: number, fz: number, mx: number, my: number, mz: number, caseId?: number): number {
      // Undo first, so that undoing the load stands the plane model back up.
      if (!_undoBatching) _pushUndo?.();
      this.ensureSpaceCoordinates();
      const id = nextId.load++;
      const data: NodalLoad3D = { id, nodeId, fx, fy, fz, mx, my, mz };
      if (caseId !== undefined) data.caseId = caseId;
      const entry = { type: 'nodal3d' as const, data };
      loadList.append([entry]);
      return id;
    },

    addDistributedLoad3D(
      elementId: number, qYI: number, qYJ: number, qZI: number, qZJ: number, a?: number, b?: number, caseId?: number,
      opts: { frame?: import('../engine/member-loads').MemberFrame; qXI?: number; qXJ?: number; generatedBy?: string } = {},
    ): number {
      if (!_undoBatching) _pushUndo?.();
      this.ensureSpaceCoordinates();
      const id = nextId.load++;
      const data: DistributedLoad3D = { id, elementId, qYI, qYJ, qZI, qZJ, ...(opts.generatedBy ? { generatedBy: opts.generatedBy } : {}) };
      if (opts.frame && opts.frame !== 'local') data.frame = opts.frame;
      if (opts.qXI || opts.qXJ) { data.qXI = opts.qXI ?? 0; data.qXJ = opts.qXJ ?? opts.qXI ?? 0; }
      if (a !== undefined && a > 0) data.a = a;
      if (b !== undefined) data.b = b;
      if (caseId !== undefined) data.caseId = caseId;
      const entry = { type: 'distributed3d' as const, data };
      loadList.append([entry]);
      return id;
    },

    addPointLoadOnElement3D(elementId: number, a: number, py: number, pz: number, caseId?: number,
      extra?: Partial<Pick<PointLoadOnElement3D, 'px' | 'mx' | 'my' | 'mz' | 'frame'>>): number {
      // Undo first, so that undoing the load stands the plane model back up.
      if (!_undoBatching) _pushUndo?.();
      this.ensureSpaceCoordinates();
      const id = nextId.load++;
      const data: PointLoadOnElement3D = { id, elementId, a, py, pz, ...extra };
      if (caseId !== undefined) data.caseId = caseId;
      const entry = { type: 'pointOnElement3d' as const, data };
      loadList.append([entry]);
      return id;
    },

    addSurfaceLoad3D(quadId: number, q: number, caseId?: number, extra?: Partial<Omit<SurfaceLoad3D, 'id' | 'quadId' | 'q' | 'caseId'>>): number {
      if (!_undoBatching) _pushUndo?.();
      const id = nextId.load++;
      const data: SurfaceLoad3D = { id, quadId, q, ...(extra ?? {}) };
      if (caseId !== undefined) data.caseId = caseId;
      const entry = { type: 'surface3d' as const, data };
      loadList.append([entry]);
      return id;
    },

    addThermalLoadQuad3D(quadId: number, dtUniform: number, dtGradient: number = 0, caseId?: number): number {
      if (!_undoBatching) _pushUndo?.();
      const id = nextId.load++;
      const data: ThermalLoadQuad3D = { id, quadId, dtUniform, dtGradient };
      if (caseId !== undefined) data.caseId = caseId;
      const entry = { type: 'thermalQuad3d' as const, data };
      loadList.append([entry]);
      return id;
    },

    removeNode(id: number): void {
      this.removeNodes([id]);
    },

    /** Nodes removed with everything that stands on them, in one pass over the model. */
    removeNodes(ids: Iterable<number>): void {
      if (!_undoBatching) _pushUndo?.();
      removeNodesNow(new Set(ids));
    },

    // ── Named groups ────────────────────────────────────────────────

    /**
     * Create a group. Returns its id.
     *
     * `kind` is not validated against the known list on purpose: this is the seam a later
     * kind arrives through, and a store that rejects what it does not recognise is a store
     * that has to be edited before the rule that uses it can be written.
     */
    addGroup(name: string, kind: ModelGroup['kind'], members: GroupMembers,
             opts?: { origin?: ModelGroup['origin']; data?: Record<string, unknown> }): number {
      if (!_undoBatching) _pushUndo?.();
      const id = nextId.group++;
      model.groups.set(id, {
        id, name, kind,
        origin: opts?.origin ?? 'user',
        members: JSON.parse(JSON.stringify(members)) as GroupMembers,
        ...(opts?.data ? { data: JSON.parse(JSON.stringify(opts.data)) as Record<string, unknown> } : {}),
      });
      model.groups = new Map(model.groups);
      return id;
    },

    renameGroup(id: number, name: string): void {
      const g = model.groups.get(id);
      if (!g) return;
      // A name is read by nothing the analysis computes.
      if (!_undoBatching) _pushUndoDesign?.();
      model.groups.set(id, { ...g, name });
      model.groups = new Map(model.groups);
    },

    setGroupMembers(id: number, members: GroupMembers): void {
      const g = model.groups.get(id);
      if (!g) return;
      if (!_undoBatching) _pushUndo?.();
      model.groups.set(id, { ...g, members: JSON.parse(JSON.stringify(members)) as GroupMembers });
      model.groups = new Map(model.groups);
    },

    /** Replace a group's kind-specific data (`null` removes it). */
    setGroupData(id: number, data: Record<string, unknown> | null): void {
      const g = model.groups.get(id);
      if (!g) return;
      // A physical element's data (kind, typology, levels) is read by the design, not by the
      // analysis: the solve survives it. Other kinds keep the structural channel, because a
      // generator's data drives what it rebuilds.
      if (!_undoBatching) {
        if (g.kind === 'physicalMember') _pushUndoDesign?.(); else _pushUndo?.();
      }
      const { data: _old, ...rest } = g;
      model.groups.set(id, data ? { ...rest, data: JSON.parse(JSON.stringify(data)) as Record<string, unknown> } : rest);
      model.groups = new Map(model.groups);
    },

    /**
     * Delete a group. A self-weight load or a deflection rule scoped to it keeps covering the
     * members it held, now named one by one; deleting the group used to leave them pointing at
     * nothing, so those members lost their weight and their limit without a word. A self-weight
     * load that also covers the group's shells cannot be written as a member list, and the group
     * stays: the answer says why.
     */
    removeGroup(id: number): 'removed' | 'selfWeightShells' | 'missing' {
      const g = model.groups.get(id);
      if (!g) return 'missing';
      const sw = model.analysis?.selfWeight;
      const holdsShells = (g.members.plates?.length ?? 0) + (g.members.quads?.length ?? 0) > 0;
      if (holdsShells && sw?.some((x) => x.groupId === id)) return 'selfWeightShells';
      if (!_undoBatching) _pushUndo?.();
      const members = [...(g.members.elements ?? [])];
      if (sw?.some((x) => x.groupId === id || x.exceptGroupId === id)) {
        model.analysis = {
          ...model.analysis,
          selfWeight: sw.map((x) => {
            if (x.exceptGroupId === id) { const { exceptGroupId: _x, ...all } = x; return all; }
            if (x.groupId !== id) return x;
            const { groupId: _g, ...rest } = x;
            return { ...rest, elements: [...members] };
          }),
        };
      }
      const rules = model.deflectionLimits?.rules;
      if (rules?.some((r) => r.scope.kind === 'group' && r.scope.groupId === id)) {
        model.deflectionLimits = {
          ...model.deflectionLimits!,
          rules: rules.map((r) => (r.scope.kind === 'group' && r.scope.groupId === id
            ? { ...r, scope: { kind: 'members' as const, ids: [...members] } }
            : r)),
        };
      }
      // The loads a floor-load definition wrote go with it (`defined-loads.ts`). The rewrite after
      // keeps a marked load whose definition is missing as a plain load, so they stayed in every
      // solve with nothing to say where they came from.
      const keepLoad = (l: Load) => (l.data as { fromDef?: number }).fromDef !== id;
      if (!model.loads.every(keepLoad)) model.loads = model.loads.filter(keepLoad);
      model.groups.delete(id);
      model.groups = new Map(model.groups);
      return 'removed';
    },

    /** Groups an entity belongs to. */
    groupsOf(family: keyof GroupMembers, entityId: number): ModelGroup[] {
      const out: ModelGroup[] = [];
      for (const g of model.groups.values()) {
        if (g.members[family]?.includes(entityId)) out.push(g);
      }
      return out;
    },

    removeElement(id: number): void {
      if (!_undoBatching) _pushUndo?.();
      removeElementsNow(new Set([id]));
    },

    /**
     * Delete a selection given as EXPLICIT per-kind id lists. Frame elements,
     * plates and quads have independent id spaces (each counts from 1), so a
     * deletion driven by a single conflated id set can reinterpret a node-
     * cascade-deleted frame id as a same-numbered shell and wrongly delete it.
     * Taking explicit kinds makes that impossible: a shell is removed only if
     * it was selected AS a shell. Nodes are removed first (cascading to their
     * frame elements/supports/nodal loads); a shell is NEVER removed by a node
     * deletion.
     */
    deleteEntities(sel: { nodes?: number[]; elements?: number[]; plates?: number[]; quads?: number[] }): void {
      const run = () => {
        for (const nid of sel.nodes ?? []) this.removeNode(nid);
        for (const eid of sel.elements ?? []) if (model.elements.has(eid)) this.removeElement(eid);
        for (const pid of sel.plates ?? []) if (model.plates.has(pid)) this.removePlate(pid);
        for (const qid of sel.quads ?? []) if (model.quads.has(qid)) this.removeQuad(qid);
      };
      if (_undoBatching) { run(); return; }
      this.batch(run); // batch() pushes a single undo step
    },

    addPlate(nodes: [number, number, number], materialId: number, thickness: number, metadata?: Pick<Plate, 'offset'>): number {
      if (!_undoBatching) _pushUndo?.();
      const id = nextShellId();
      model.plates.set(id, { id, nodes, materialId, thickness, ...(metadata?.offset ? { offset: { ...metadata.offset } } : {}) });
      if (!_bulkMutating) model.plates = new Map(model.plates);
      return id;
    },

    removePlate(id: number): void {
      this.removeShells({ plates: [id] });
    },

    /** Quads and triangular plates removed with the loads on them, in one pass over the model. */
    removeShells(sel: { quads?: Iterable<number>; plates?: Iterable<number> }): void {
      if (!_undoBatching) _pushUndo?.();
      removeShellsNow(new Set(sel.quads), new Set(sel.plates));
    },

    updatePlate(id: number, data: Partial<{ materialId: number; thickness: number }>): void {
      if (!_undoBatching) _pushUndo?.();
      const plate = model.plates.get(id);
      if (!plate) return;
      // A new object, not the old one changed: the undo snapshot holds the old one.
      model.plates.set(id, {
        ...plate,
        ...(data.materialId !== undefined ? { materialId: data.materialId } : {}),
        ...(data.thickness !== undefined ? { thickness: data.thickness } : {}),
      });
      if (!_bulkMutating) model.plates = new Map(model.plates);
    },

    addQuad(nodes: [number, number, number, number], materialId: number, thickness: number, metadata?: Pick<Quad, 'offset' | 'curved'>): number {
      if (!_undoBatching) _pushUndo?.();
      const id = nextShellId();
      model.quads.set(id, {
        id, nodes, materialId, thickness,
        ...(metadata?.offset ? { offset: { ...metadata.offset } } : {}),
        ...(metadata?.curved ? { curved: true } : {}),
      });
      if (!_bulkMutating) model.quads = new Map(model.quads);
      return id;
    },

    removeQuad(id: number): void {
      this.removeShells({ quads: [id] });
    },

    updateQuad(id: number, data: Partial<{ materialId: number; thickness: number }>): void {
      if (!_undoBatching) _pushUndo?.();
      const quad = model.quads.get(id);
      if (!quad) return;
      // A new object, not the old one changed: the undo snapshot holds the old one.
      model.quads.set(id, {
        ...quad,
        ...(data.materialId !== undefined ? { materialId: data.materialId } : {}),
        ...(data.thickness !== undefined ? { thickness: data.thickness } : {}),
      });
      if (!_bulkMutating) model.quads = new Map(model.quads);
    },

    /**
     * Turn a quad's curvature on or off after it exists.
     *
     * The flag was settable only while CREATING one, which made "is this a
     * cáscara" a decision the reader had to get right before they had the
     * geometry in front of them — and a slab that later has a corner lifted
     * out of plane had no way to say so. A curved quad goes to the solver as a
     * degenerated continuum instead of a flat MITC4; a triangle cannot be
     * curved at all, because three points are coplanar by definition, which is
     * why this takes a quad id and not a shell key.
     */
    setQuadCurved(id: number, curved: boolean): void {
      if (!_undoBatching) _pushUndo?.();
      const quad = model.quads.get(id);
      if (!quad) return;
      const { curved: _was, ...rest } = quad;
      model.quads.set(id, curved ? { ...rest, curved: true } : rest);
      model.quads = new Map(model.quads);
    },

    /** Set/clear a shell's analytical mid-surface offset. `kind` selects the
     *  plate or quad map; pass `undefined` to clear. */
    setShellOffset(kind: 'plate' | 'quad', id: number, offset: import('../model/element-3d-metadata').ShellOffset | undefined): void {
      if (!_undoBatching) _pushUndo?.();
      const map = kind === 'plate' ? model.plates : model.quads;
      const shell = map.get(id);
      if (!shell) return;
      // Replace the record: snapshots retain shell records, so mutating one would
      // also rewrite the offset that undo is supposed to restore.
      const next = { ...shell };
      if (offset) next.offset = { ...offset }; else delete next.offset;
      // In a bulk edit the maps are committed once at its end (`bulkMutate`): a copy per shell
      // made meshing a floor of thousands of shells quadratic.
      if (kind === 'plate') {
        model.plates.set(id, next as Plate);
        if (!_bulkMutating) model.plates = new Map(model.plates);
      } else {
        model.quads.set(id, next as Quad);
        if (!_bulkMutating) model.quads = new Map(model.quads);
      }
    },

    addConstraint(c: Constraint3D): void {
      if (!_undoBatching) _pushUndo?.();
      constraintList.append([{ ...c }]);
    },

    replaceConstraint(index: number, constraint: Constraint3D): void {
      if (!this.constraints[index]) return;
      if (!_undoBatching) _pushUndo?.();
      constraintList.replaceAt(index, { ...constraint });
    },

    removeConstraint(index: number): void {
      if (!_undoBatching) _pushUndo?.();
      constraintList.removeAt(index);
    },

    clearConstraints(): void {
      if (!_undoBatching) _pushUndo?.();
      model.constraints = [];
    },

    // ─── Connector CRUD (joint/spring/bearing primitives) ───
    // Map reassignment on every mutation per Svelte 5 reactivity guidance
    // (see web/CLAUDE.md "Reactivity with Maps").
    addConnector(data: Omit<ConnectorElement, 'id'>): number {
      if (!_undoBatching) _pushUndo?.();
      const id = nextId.connector++;
      const m = new Map(model.connectors);
      m.set(id, { id, ...data });
      model.connectors = m;
      return id;
    },

    updateConnector(id: number, data: Partial<Omit<ConnectorElement, 'id'>>): void {
      if (!_undoBatching) _pushUndo?.();
      const cur = model.connectors.get(id);
      if (!cur) return;
      const m = new Map(model.connectors);
      m.set(id, { ...cur, ...data, id });
      model.connectors = m;
    },

    removeConnector(id: number): void {
      if (!_undoBatching) _pushUndo?.();
      const m = new Map(model.connectors);
      m.delete(id);
      model.connectors = m;
    },

    clearConnectors(): void {
      if (!_undoBatching) _pushUndo?.();
      model.connectors = new Map();
    },

    // ─── Footing CRUD ───────────────────────────────────────
    //
    // Every mutation below uses `_pushUndoFoundation`, NOT `_pushUndo`. That is the same
    // primitive a reinforcement edit uses, and for the same reason: it records an undo
    // entry WITHOUT bumping `modelVersion` or firing `_onMutation`, so the stored analysis
    // results survive.
    //
    // This is a correctness requirement, not an optimisation. A footing is not part of the
    // analytical model — it CARRIES a support reaction, it does not change the stiffness
    // that produced one. Routing these through `_pushUndo` cleared the solve on every edit,
    // so by the time the design command ran there was no reaction left to design for, and
    // every footing reported "no reaction" no matter how carefully it had been dimensioned.
    // Found by the Playwright journey, which is the only place the ordering shows up.
    //
    // What footing and geotechnical edits DO invalidate — foundation design, detailing,
    // coordination, certificates and documents — is handled downstream by the per-footing
    // `revision` and by the detailing store's own invalidation, not by discarding the solve.
    // Map reassignment on every mutation per web/CLAUDE.md "Reactivity with Maps".
    //
    // Every mutation bumps the footing's own `revision`. That is what lets invalidation be
    // TARGETED: editing Z7's thickness must retire Z7's design and leave Z1..Z6 alone, and
    // a single project-wide counter cannot express that.

    /**
     * Create a footing on a node.
     *
     * Its plan dimensions start at ZERO and its soil is whatever the project has set as
     * default — possibly none. Both are deliberate: a new footing is INVALID until
     * dimensioned and founded, and says so through `validateFooting`, rather than arriving
     * at a plausible 1,50 m × 1,50 m that would pass a bearing check nobody performed.
     */
    addFooting(nodeId: number, name?: string): number {
      if (!_undoBatching) _pushUndoFoundation?.();
      const id = nextId.footing++;
      const f = newFooting(id, nodeId, name ?? `Z${id}`, {
        // The project's footing cover, from its design data.
        cover: model.designData?.covers?.footing ?? defaultDesignData().covers.footing,
        // The underside sits at the supported node unless the engineer moves it. The node
        // is where the column lands, so this is the only non-arbitrary starting point.
        foundingElevation: model.nodes.get(nodeId)?.z ?? 0,
        soilProfileId: model.geotechnical?.defaultProfileId ?? null,
      });
      const m = new Map(authoredFootings);
      m.set(id, f);
      authoredFootings = m;
      _onFoundationChange?.();
      return id;
    },

    updateFooting(id: number, data: Partial<Omit<Footing, 'id' | 'revision'>>): void {
      if (!_undoBatching) _pushUndoFoundation?.();
      const cur = authoredFootings.get(id);
      if (!cur) return;
      const m = new Map(authoredFootings);
      m.set(id, { ...cur, ...data, id, revision: cur.revision + 1 });
      authoredFootings = m;
      _onFoundationChange?.();
    },

    removeFooting(id: number): void {
      if (!_undoBatching) _pushUndoFoundation?.();
      const m = new Map(authoredFootings);
      m.delete(id);
      authoredFootings = m;
      _onFoundationChange?.();
    },

    clearFootings(): void {
      if (!_undoBatching) _pushUndoFoundation?.();
      authoredFootings = new Map();
      _onFoundationChange?.();
    },

    /** Footings founded on a given node — how the design pass finds its reaction. */
    footingsOnNode(nodeId: number): Footing[] {
      return [...model.footings.values()].filter((f) => f.nodeId === nodeId);
    },

    /**
     * The project's bottom-mat preferences, never undefined.
     *
     * Resolved here rather than at each of the several call sites, so nothing has to decide
     * again what an absent field means. A project that has never stated one reads as
     * 16/16/AUTO, which is what its footings were already designed to.
     */
    footingMatPreferences(): FootingMatPreferences {
      return model.footingMatPreferences ?? defaultFootingMatPreferences();
    },

    /**
     * Edit the bottom-mat preferences.
     *
     * Goes through the FOUNDATION channel, exactly like a footing edit and for the same two
     * reasons. It must be undoable, and it must NOT clear the structural analysis: the mat
     * diameter changes the effective depth a footing is designed at, it does not change the
     * stiffness that produced the reaction, and discarding the solve here would leave every
     * footing reporting "no reaction" the next time the design ran.
     *
     * It DOES fire `_onFoundationChange`, because a different mat is a different design: the
     * flexural depth, the required steel, the bar count and the spacing all move, so the
     * footing detailing and every document built from it are superseded.
     */
    setFootingMatPreferences(next: Partial<FootingMatPreferences>): void {
      const current = model.footingMatPreferences ?? defaultFootingMatPreferences();
      const merged: FootingMatPreferences = { ...current, ...next };
      // No history entry and no supersession for a write that changes nothing — a document
      // retired by a no-op edit teaches the user to ignore supersession.
      if (JSON.stringify(merged) === JSON.stringify(current)) return;
      if (!_undoBatching) _pushUndoFoundation?.();
      model.footingMatPreferences = merged;
      _onFoundationChange?.();
    },

    // ─── Geotechnical CRUD ──────────────────────────────────
    //
    // The ground is a PROJECT entity, not a footing field, so it is edited here and
    // referenced by id. The Design tab may summarise it and link to this editor; it must
    // not hold a second copy.

    /**
     * Add a stratum, with its resistance UNSTATED.
     *
     * Naming a stratum is not the same as knowing its capacity, and seeding a number would
     * put an invented value behind a name the engineer chose — which reads as theirs.
     */
    addSoilProfile(name?: string): number {
      if (!_undoBatching) _pushUndoFoundation?.();
      const id = nextId.soilProfile++;
      const geo = model.geotechnical ?? emptyGeotechnical();
      const profile = newSoilProfile(id, name ?? `Suelo ${id}`);
      model.geotechnical = {
        ...geo,
        profiles: [...geo.profiles, profile],
        // The first stratum entered becomes the default, so the next footing created has
        // somewhere to bear without a second decision.
        defaultProfileId: geo.defaultProfileId ?? id,
      };
      _onFoundationChange?.();
      return id;
    },

    updateSoilProfile(id: number, data: Partial<Omit<SoilProfile, 'id'>>): void {
      if (!_undoBatching) _pushUndoFoundation?.();
      const geo = model.geotechnical;
      if (!geo) return;
      model.geotechnical = {
        ...geo,
        profiles: geo.profiles.map((p) => (p.id === id ? { ...p, ...data, id } : p)),
      };
      _onFoundationChange?.();
    },

    /**
     * Delete a stratum.
     *
     * Footings founded on it are NOT deleted and are NOT silently re-pointed at another
     * stratum: their `soilProfileId` becomes null, which makes them fail the bearing gate
     * visibly. Re-pointing them would move a foundation onto ground the engineer never
     * chose for it.
     */
    removeSoilProfile(id: number): void {
      if (!_undoBatching) _pushUndoFoundation?.();
      const geo = model.geotechnical;
      if (!geo) return;
      const profiles = geo.profiles.filter((p) => p.id !== id);
      model.geotechnical = {
        ...geo,
        profiles,
        defaultProfileId: geo.defaultProfileId === id
          ? (profiles[0]?.id ?? null)
          : geo.defaultProfileId,
      };
      let orphaned = false;
      const m = new Map(authoredFootings);
      for (const [fid, f] of m) {
        if (f.soilProfileId !== id) continue;
        m.set(fid, { ...f, soilProfileId: null, revision: f.revision + 1 });
        orphaned = true;
      }
      if (orphaned) authoredFootings = m;
      _onFoundationChange?.();
    },

    setDefaultSoilProfile(id: number | null): void {
      if (!_undoBatching) _pushUndoFoundation?.();
      const geo = model.geotechnical ?? emptyGeotechnical();
      model.geotechnical = { ...geo, defaultProfileId: id };
      // Which stratum a NEW footing will reference changes nothing about a footing that
      // already exists, so no document is retired here. The hook is deliberately not fired:
      // retiring a document on a change that cannot alter any result would train the user to
      // ignore supersession.
    },

    /**
     * Remove a load. Not one a floor-load definition wrote (`fromDef`): the next rewrite would
     * bring it back, so it goes with its definition (`store/defined-loads.ts`, which rewrites them
     * through `replaceLoads`). False, and nothing changed, for one.
     */
    removeLoad(loadId: number): boolean {
      if (isDefinedLoadData(model.loads.find(l => l.data.id === loadId))) return false;
      if (!_undoBatching) _pushUndo?.();
      model.loads = model.loads.filter(l => l.data.id !== loadId);
      return true;
    },

    /** Remove several loads in one pass, under the same rule as `removeLoad`. How many went. */
    removeLoads(loadIds: Iterable<number>): number {
      const ids = new Set(loadIds);
      const gone = model.loads.filter(l => ids.has(l.data.id) && !isDefinedLoadData(l)).length;
      if (!gone) return 0;
      if (!_undoBatching) _pushUndo?.();
      model.loads = model.loads.filter(l => !ids.has(l.data.id) || isDefinedLoadData(l));
      return gone;
    },

    removeSupport(id: number): void {
      if (!_undoBatching) _pushUndo?.();
      model.supports.delete(id);
      model.supports = new Map(model.supports);
    },

    updateSupport(id: number, data: Partial<{ nodeId: number; type: SupportType; kx: number; ky: number; kz: number; dx: number; dy: number; drz: number; angle: number; isGlobal: boolean; dz: number; drx: number; dry: number; krx: number; kry: number; krz: number; dofRestraints: { tx: boolean; ty: boolean; tz: boolean; rx: boolean; ry: boolean; rz: boolean }; dofFrame: 'global' | 'local'; dofLocalElementId: number; uplift: boolean; curves: Support['curves']; isInclined: boolean; normalX: number; normalY: number; normalZ: number }>): void {
      if (!_undoBatching) _pushUndo?.();
      const current = model.supports.get(id);
      if (!current) return;
      const typeInWorkspace = uiStore.is3DWorkspace ? (type: SupportType) => type : normalize2DSupportType;
      const requestedType = typeInWorkspace(data.type ?? current.type);
      const reselectsRelabelledRoller = uiStore.is3DWorkspace
        && data.type === 'rollerZ' && !data.dofRestraints && hasYRollerMaskOnZRoller(current);
      const changedType = requestedType !== typeInWorkspace(current.type) || reselectsRelabelledRoller ? requestedType : undefined;
      if (needsSpaceForSupport(changedType, data.dofRestraints)) this.ensureSpaceCoordinates();
      const sup = model.supports.get(id);
      if (!sup) return;
      // If changing nodeId, remove any existing support on the target node
      if (data.nodeId !== undefined && data.nodeId !== sup.nodeId) {
        for (const [existingId, existingSup] of model.supports) {
          if (existingSup.nodeId === data.nodeId && existingId !== id) {
            model.supports.delete(existingId);
            break;
          }
        }
      }
      // A 3D support keeps springs only on the DOFs it leaves free: switching
      // a spring support to fixed (or ticking a DOF) used to keep the spring,
      // and the engine then solved the "fixed" DOF as elastic (#488).
      const nextType = changedType ?? sup.type;
      const configuration = supportConfiguration(data, changedType === undefined ? sup
        : uiStore.is3DWorkspace ? changedType : undefined);
      const nextDofs = configuration.dofRestraints;
      const restrained = nextDofs ?? (is3DSupportType(nextType) ? dofRestraintsOfType3D(nextType) : undefined);
      const spring = (key: SpringKey, value: number | undefined) => {
        const dof = DOF_SPRING.find(([, k]) => k === key)![0];
        return restrained?.[dof] ? undefined : value;
      };
      // Replace entire object to guarantee Svelte 5 reactivity
      model.supports.set(id, {
        id: sup.id,
        nodeId: data.nodeId ?? sup.nodeId,
        type: nextType,
        kx: spring('kx', data.kx ?? sup.kx),
        ky: spring('ky', data.ky ?? sup.ky),
        kz: spring('kz', data.kz ?? sup.kz),
        dx: data.dx ?? sup.dx,
        dz: data.dz ?? data.dy ?? sup.dz ?? sup.dy,
        dry: data.dry ?? data.drz ?? sup.dry ?? sup.drz,
        angle: 'angle' in data ? data.angle : sup.angle,
        isGlobal: 'isGlobal' in data ? data.isGlobal : sup.isGlobal,
        // 3D fields
        drx: data.drx ?? sup.drx,
        krx: spring('krx', data.krx ?? sup.krx),
        kry: spring('kry', data.kry ?? sup.kry),
        krz: spring('krz', data.krz ?? sup.krz),
        // Per-DOF 3D configuration
        ...configuration,
        // Inclined support fields: kept unless stated
        normalX: 'normalX' in data ? data.normalX : sup.normalX,
        normalY: 'normalY' in data ? data.normalY : sup.normalY,
        normalZ: 'normalZ' in data ? data.normalZ : sup.normalZ,
        isInclined: 'isInclined' in data ? data.isInclined : sup.isInclined,
        ...(('uplift' in data ? data.uplift : sup.uplift) ? { uplift: true } : {}),
        ...((('curves' in data ? data.curves : sup.curves) && Object.keys(('curves' in data ? data.curves : sup.curves)!).length) ? { curves: JSON.parse(JSON.stringify('curves' in data ? data.curves : sup.curves)) } : {}),
      });
      if (!_bulkMutating) model.supports = new Map(model.supports);
    },

    /**
     * Edit a load's fields in place. False, and nothing changed (no undo step), when the load is not
     * there or the edit would put a 3D member load's stretch or point off its member
     * (`model/loads/load-stretch.ts`): a = 4 typed past b = 3 was stored, drawn down over 3–4 m and
     * solved as an upward load.
     */
    updateLoad(loadId: number, data: Record<string, unknown>): boolean {
      const load = model.loads.find(l => l.data.id === loadId);
      if (!load) return false;
      // A floor-load definition's load is edited through the definition (`removeLoad`).
      if (isDefinedLoadData(load)) return false;
      const editsPlanarMoment = (load.type === 'nodal' || load.type === 'pointOnElement') && 'my' in data;
      const moment = data.my;
      const finiteMoment = typeof moment === 'number' && Number.isFinite(moment);
      if (editsPlanarMoment && !finiteMoment) return false;
      if ((load.type === 'distributed3d' || load.type === 'pointOnElement3d')
        && !editKeepsPlace(load, data, loadedLength(model as never, load.data.elementId))) return false;
      if (!_undoBatching) _pushUndo?.();
      // A value edited by hand makes the load the user's: it loses the generator's mark, so
      // "replace generated loads" no longer deletes the edit. A move to another case keeps it.
      const ld = load.data as unknown as Record<string, unknown>;
      if (ld.generatedBy && Object.keys(data).some((k) => k !== 'caseId' && data[k] !== undefined && ld[k] !== data[k])) delete ld.generatedBy;
      // Handle caseId for all load types
      if (data.caseId !== undefined) {
        (load.data as any).caseId = data.caseId as number | undefined;
      }
      if (editsPlanarMoment && finiteMoment) writePlanarMoment(load.data, moment);
      if (load.type === 'nodal') {
        const d = load.data as NodalLoad;
        if (data.fx !== undefined) d.fx = data.fx as number;
        if (data.fz !== undefined) d.fz = data.fz as number;
      } else if (load.type === 'distributed') {
        const d = load.data as DistributedLoad;
        if (data.qI !== undefined) d.qI = data.qI as number;
        if (data.qJ !== undefined) d.qJ = data.qJ as number;
        if (data.angle !== undefined) d.angle = data.angle as number;
        if (data.isGlobal !== undefined) d.isGlobal = data.isGlobal as boolean;
        if (data.a !== undefined) {
          const aVal = Math.max(0, data.a as number);
          d.a = aVal > 0 ? aVal : undefined;
        }
        if (data.b !== undefined) {
          const bVal = data.b as number;
          const L = this.getElementLength(d.elementId);
          d.b = (bVal < L - 1e-10) ? Math.max(d.a ?? 0, bVal) : undefined;
        }
      } else if (load.type === 'pointOnElement') {
        const d = load.data as PointLoadOnElement;
        if (data.a !== undefined) d.a = data.a as number;
        if (data.p !== undefined) d.p = data.p as number;
        if (data.px !== undefined) d.px = (data.px as number) || undefined;
        if (data.angle !== undefined) d.angle = data.angle as number;
        if (data.isGlobal !== undefined) d.isGlobal = data.isGlobal as boolean;
      } else if (load.type === 'thermal') {
        const d = load.data as ThermalLoad;
        if (data.dtUniform !== undefined) d.dtUniform = data.dtUniform as number;
        if (data.dtGradient !== undefined) d.dtGradient = data.dtGradient as number;
        if (data.dtGradientY !== undefined) d.dtGradientY = (data.dtGradientY as number) || undefined;
        if (data.strain !== undefined) d.strain = (data.strain as number) || undefined;
      } else if (load.type === 'nodal3d') {
        const d = load.data as NodalLoad3D;
        if (data.fx !== undefined) d.fx = data.fx as number;
        if (data.fy !== undefined) d.fy = data.fy as number;
        if (data.fz !== undefined) d.fz = data.fz as number;
        if (data.mx !== undefined) d.mx = data.mx as number;
        if (data.my !== undefined) d.my = data.my as number;
        if (data.mz !== undefined) d.mz = data.mz as number;
      } else if (load.type === 'distributed3d') {
        const d = load.data as DistributedLoad3D;
        // The axes: 'local' (or an empty value) is the default and is stored as absent.
        if ('frame' in data) {
          const f = data.frame as string | undefined;
          if (f === 'global' || f === 'projected') d.frame = f; else delete d.frame;
        }
        if (data.qXI !== undefined) d.qXI = data.qXI as number;
        if (data.qXJ !== undefined) d.qXJ = data.qXJ as number;
        if (data.qYI !== undefined) d.qYI = data.qYI as number;
        if (data.qYJ !== undefined) d.qYJ = data.qYJ as number;
        if (data.qZI !== undefined) d.qZI = data.qZI as number;
        if (data.qZJ !== undefined) d.qZJ = data.qZJ as number;
        if (data.a !== undefined || data.b !== undefined) {
          // Checked above (`editKeepsPlace`); an end at the member's own end is stored as absent.
          const st = checkStretch((data.a as number | undefined) ?? d.a, (data.b as number | undefined) ?? d.b, loadedLength(model as never, d.elementId));
          if (st.ok) {
            if (st.a === undefined) delete d.a; else d.a = st.a;
            if (st.b === undefined) delete d.b; else d.b = st.b;
          }
        }
      } else if (load.type === 'pointOnElement3d') {
        const d = load.data as PointLoadOnElement3D;
        if (data.a !== undefined) d.a = checkPosition(data.a as number, loadedLength(model as never, d.elementId)) ?? d.a;
        if (data.py !== undefined) d.py = data.py as number;
        if (data.pz !== undefined) d.pz = data.pz as number;
        for (const k of ['px', 'mx', 'my', 'mz'] as const) if (data[k] !== undefined) d[k] = (data[k] as number) || undefined;
        if ('frame' in data) { if (data.frame === 'global') d.frame = 'global'; else delete d.frame; }
      } else if (load.type === 'prestress3d') {
        const d = load.data as PrestressLoad3D;
        for (const k of ['force', 'eI', 'eM', 'eJ'] as const) if (data[k] !== undefined) d[k] = data[k] as number;
      } else if (load.type === 'displacement3d') {
        const d = load.data as NodeDisplacement3D;
        for (const k of ['dx', 'dy', 'dz', 'drx', 'dry', 'drz'] as const) if (data[k] !== undefined) d[k] = (data[k] as number) || undefined;
      } else if (load.type === 'surface3d') {
        const d = load.data as SurfaceLoad3D;
        if (data.q !== undefined) d.q = data.q as number;
        for (const k of ['frame', 'dir', 'perPlanArea', 'qNodes', 'vary', 'region'] as const) {
          if (k in data) { if (data[k] === undefined || data[k] === null) delete d[k]; else (d as unknown as Record<string, unknown>)[k] = data[k]; }
        }
      } else if (load.type === 'thermalQuad3d') {
        const d = load.data as ThermalLoadQuad3D;
        if (data.dtUniform !== undefined) d.dtUniform = data.dtUniform as number;
        if (data.dtGradient !== undefined) d.dtGradient = data.dtGradient as number;
      }
      // Reassign array to trigger Svelte 5 reactivity after in-place mutation
      model.loads = [...model.loads];
      return true;
    },

    /** An empty canvas is filled, not replaced: it keeps the data already stated for the project, unless a new one starts. */
    clear(opts: { newProject?: boolean } = {}): void {
      const sameProject = !opts.newProject && model.nodes.size === 0 && model.elements.size === 0;
      loadEpoch++;
      _onReplaced?.();
      newProject();
      if (!_undoBatching) _pushUndo?.(!!opts.newProject);
      if (uiStore.analysisPlane2D === undefined) uiStore.drawPlane2D = 'xy';
      model.name = t('tabBar.newStructure');
      model.nodes = new Map();
      model.elements = new Map();
      model.supports = new Map();
      model.loads = [];
      model.plates = new Map();
      model.quads = new Map();
      // A new model inherits no groups. Without this, `clear()` left the previous
      // project's groups holding ids that now mean different entities.
      model.groups = new Map();
      model.massSource = undefined;
      model.resultScopes = undefined;
      model.combinationRules = undefined;
      model.views = undefined;
      model.grid = undefined;
      model.dynamics = undefined;
      model.deflectionLimits = undefined;
      model.analysis = undefined;
      if (!sameProject) model.projectInfo = startingInfo(projectStart());
      model.notes = undefined;
      model.underlays = undefined;
      model.designData = undefined;
      model.designDecisions = undefined;
      model.constraints = [];
      model.connectors = new Map();
      authoredFootings = new Map();
      // A new project has no strata. Carrying the previous project's soil over would be
      // founding this building on someone else's borehole.
      model.geotechnical = emptyGeotechnical();
      // Same reasoning one line up, applied to the mat: a new project starts from the stated
      // default and not from the diameter the previous project's engineer chose.
      model.footingMatPreferences = defaultFootingMatPreferences();
      // A new model is a new project: it adopts the edition in force, not whatever the
      // previously open project happened to be designed to.
      model.codeSettings = defaultCodeSettings();
      model.regulations = countryRegulations();
      model.detailing = emptyDetailingStore();
      // A new project has no designed joints. Same reasoning as the soil two blocks up: keeping
      // them would attach the previous project's bolts to this one's node ids.
      model.jointDesigns = undefined;
      // Reset materials/sections to defaults
      model.materials = new Map([[1, steelInLanguage()]]);
      // Resolve the default profile's canonical state too. `clear()` runs on
      // every new model and before every example load, so leaving it
      // unresolved is what made a freshly loaded example report its section as
      // amorphous even after the engine was up.
      model.sections = new Map([[1, resolveDefaultSection(defaultSection)]]);
      model.loadCases = defaultLoadCases((type) => t(DEFAULT_CASE_NAME_KEYS[type]));
      // A new model has one case in use: Basic shows no load cases until they are switched on.
      uiStore.loadCasesEnabled = false;
      model.combinations = defaultCombinations();
      nextId.node = 1;
      nextId.material = 2;
      nextId.section = 2;
      nextId.element = 1;
      nextId.support = 1;
      nextId.load = 1;
      nextId.loadCase = 5;
      nextId.combination = 5;
      nextId.plate = 1;
      nextId.quad = 1;
      nextId.connector = 1;
      nextId.group = 1;
      nextId.footing = 1;
      nextId.soilProfile = 1;
      nextId.spectrum = 1;
      model.provenance = undefined;
      lastKinematicResult = null;
      uiStore.useNative3DPresentation();
      // Whatever a 3D→2D switch was holding for restore belongs to the model
      // that just ceased to exist; keeping it would let a later "restore 3D"
      // overwrite the NEXT model. (File open is covered in file.ts; undo/redo
      // deliberately is not — see switch-2d.ts.)
      resetSwitchBackup();
    },

    /** The steel a new model starts with, named in the reader's language. */
    defaultSteel(): Material {
      return steelInLanguage();
    },

    /** Replace model geometry data in-place (for simplified 2D model swap). No undo. */
    replaceModelData(nodes: Map<number, any>, elements: Map<number, any>, supports: Map<number, any>, loads: any[], sections?: Map<number, Section>, constraints?: Constraint3D[]): void {
      model.nodes = nodes;
      model.elements = elements;
      model.supports = supports;
      model.loads = loads;
      if (constraints) model.constraints = constraints;
      if (sections) {
        model.sections = sections;
        for (const id of sections.keys()) if (id >= nextId.section) nextId.section = id + 1;
      }
    },

    updateNode(id: number, x: number, y: number, z?: number): void {
      // A move in the space workspace is in space coordinates. When this is the
      // edit that rewrites a standing plane model, the caller read the node
      // before the rewrite — (x, y, z) in the plane model's own coordinates — so
      // they are mapped the way the nodes were: (x, y, z) → (x, z, y). Callers
      // that move several nodes, or that work in space coordinates from the
      // start (the 3D drag), call ensureSpaceCoordinates() before reading.
      if (uiStore.is3DWorkspace && this.ensureSpaceCoordinates()) {
        [y, z] = [z ?? 0, y];
      }
      const node = model.nodes.get(id);
      if (node) {
        modelVersion++;
        _onMutation?.();
        model.nodes.set(id, { ...node, id: node.id, x, y, z: z !== undefined ? z : node.z });
        model.nodes = new Map(model.nodes);
        // Clamp distributed load a/b when element length changes
        for (const elem of model.elements.values()) {
          if (elem.nodeI === id || elem.nodeJ === id) {
            const ni = model.nodes.get(elem.nodeI);
            const nj = model.nodes.get(elem.nodeJ);
            if (!ni || !nj) continue;
            const dz = (nj.z ?? 0) - (ni.z ?? 0);
            const newL = Math.sqrt((nj.x - ni.x) ** 2 + (nj.y - ni.y) ** 2 + dz * dz);
            for (const load of model.loads) {
              if (load.type === 'distributed' && (load.data as DistributedLoad).elementId === elem.id) {
                const d = load.data as DistributedLoad;
                if (d.a !== undefined && d.a > newL) d.a = newL;
                if (d.b !== undefined && d.b > newL) d.b = newL;
                // If a >= b after clamping, load has zero length (won't act)
              }
              if (load.type === 'pointOnElement' && (load.data as PointLoadOnElement).elementId === elem.id) {
                const d = load.data as PointLoadOnElement;
                if (d.a > newL) d.a = newL;
              }
            }
          }
        }
      }
    },

    /** Whether it was cut: not a member of variable section whose cuts no section can name (`variableCutRefused`). */
    subdivideElement(elementId: number, n: number): boolean {
      if (n < 2 || n > 20) return false;
      // The original id stays on the first segment. A cut landing on an existing
      // node — the midpoint a secondary frames into — reuses it: a fresh node in
      // the same place would look connected and analyse as a cut.
      return splitMember(elementId, Array.from({ length: n - 1 }, (_, k) => (k + 1) / n), { keepOriginalId: true, reuseNodeTol: weldTolerance() }) !== null;
    },

    /** Toggle a single per-axis release on a single element-end. The canonical release API. */
    toggleRelease(elementId: number, end: ReleaseEnd, axis: ReleaseAxis): void {
      if (!_undoBatching) _pushUndo?.();
      const elem = model.elements.get(elementId);
      if (!elem) return;
      const plain = $state.snapshot(elem) as Element;
      const target: Release = { ...(end === 'i' ? plain.releaseI : plain.releaseJ) };
      target[axis] = !target[axis];
      if (end === 'i') plain.releaseI = target;
      else plain.releaseJ = target;
      model.elements.set(elementId, plain);
      if (!_bulkMutating) model.elements = new Map(model.elements);
    },

    /** Legacy fixture-loader wrapper. Toggles the bending-around-Mz release (the "hinge" in 2D). */
    toggleHinge(elementId: number, end: 'start' | 'end'): void {
      this.toggleRelease(elementId, end === 'start' ? 'i' : 'j', 'mz');
    },

    /**
     * The hinge a space model's "Art. I / Art. J" puts in: a pin in bending, both
     * moments released, torsion still carried.
     *
     * `toggleHinge` releases `mz` alone — the in-plane moment of a plane frame. In
     * a space model a beam's local z is vertical, so the moment gravity bends it
     * with is My, and that toggle left it fully fixed (a portal's beam end went
     * from −10,72 to −10,63). An end with either moment released counts as
     * hinged, so a click clears both.
     */
    toggleHinge3D(elementId: number, end: 'start' | 'end'): void {
      if (!_undoBatching) _pushUndo?.();
      const elem = model.elements.get(elementId);
      if (!elem) return;
      const plain = $state.snapshot(elem) as Element;
      const target: Release = { ...(end === 'start' ? plain.releaseI : plain.releaseJ) };
      const on = !(target.my === true || target.mz === true);
      target.my = on;
      target.mz = on;
      if (end === 'start') plain.releaseI = target;
      else plain.releaseJ = target;
      model.elements.set(elementId, plain);
      if (!_bulkMutating) model.elements = new Map(model.elements);
    },

    /** Set (or clear, when `slide === undefined`) the 2D sliding-joint release on
     *  one element-end. `axis` is ignored when clearing. Explicit model data — the
     *  solver expands it ephemerally (sliding-joints.ts); save/load/undo persist it. */
    setSlide(elementId: number, end: ReleaseEnd, slide: SlideKind | undefined, axis: SlideAxisMode = 'global'): void {
      if (!_undoBatching) _pushUndo?.();
      const elem = model.elements.get(elementId);
      if (!elem) return;
      const plain = $state.snapshot(elem) as Element;
      const target: Release = { ...(end === 'i' ? plain.releaseI : plain.releaseJ) };
      if (slide === undefined) {
        delete target.slide;
        delete target.slideAxis;
      } else {
        target.slide = slide;
        target.slideAxis = axis;
      }
      if (end === 'i') plain.releaseI = target;
      else plain.releaseJ = target;
      model.elements.set(elementId, plain);
      if (!_bulkMutating) model.elements = new Map(model.elements);
    },

    /** Set (or clear, when `dof === null`) the Basic 3D internal-joint release mask
     *  on one element-end. `dof` is the 6-bool global mask [dx,dy,dz,θx,θy,θz]; an
     *  all-false mask clears the joint. Explicit model data — expanded at solve
     *  time (expand-joints-3d.ts); save/load/undo preserve it. */
    setElementJoint(elementId: number, end: ReleaseEnd, dof: boolean[] | null): void {
      if (!_undoBatching) _pushUndo?.();
      const elem = model.elements.get(elementId);
      if (!elem) return;
      const plain = $state.snapshot(elem) as Element;
      const released = dof != null && dof.some(Boolean);
      if (!released) {
        if (end === 'i') delete plain.jointI; else delete plain.jointJ;
      } else {
        const mask = [0, 1, 2, 3, 4, 5].map(i => dof![i] === true) as Joint3D['dof'];
        if (end === 'i') plain.jointI = { dof: mask }; else plain.jointJ = { dof: mask };
      }
      model.elements.set(elementId, plain);
      if (!_bulkMutating) model.elements = new Map(model.elements);
    },

    /** True if any member end needs helper nodes, including semi-rigid connections. */
    hasJoint3D(): boolean {
      for (const e of model.elements.values()) {
        if (jointHasRelease(e.jointI) || jointHasRelease(e.jointJ) || e.semiRigid?.i || e.semiRigid?.j) return true;
      }
      return false;
    },

    /** Get all elements connected to a node, annotated with which end touches the node */
    getElementsAtNode(nodeId: number): Array<{ element: Element; end: 'start' | 'end' }> {
      const result: Array<{ element: Element; end: 'start' | 'end' }> = [];
      for (const elem of model.elements.values()) {
        if (elem.nodeI === nodeId) result.push({ element: elem, end: 'start' });
        if (elem.nodeJ === nodeId) result.push({ element: elem, end: 'end' });
      }
      return result;
    },

    /** Get release state of all element-ends connected to a node. `hasHinge` reflects the Mz release (2D-style hinge). */
    getReleasesAtNode(nodeId: number): Array<{ elementId: number; end: ReleaseEnd; release: Release; hasHinge: boolean }> {
      const result: Array<{ elementId: number; end: ReleaseEnd; release: Release; hasHinge: boolean }> = [];
      for (const elem of model.elements.values()) {
        if (elem.nodeI === nodeId) {
          const r = elem.releaseI ?? NO_RELEASE;
          result.push({ elementId: elem.id, end: 'i', release: r, hasHinge: r.mz === true });
        }
        if (elem.nodeJ === nodeId) {
          const r = elem.releaseJ ?? NO_RELEASE;
          result.push({ elementId: elem.id, end: 'j', release: r, hasHinge: r.mz === true });
        }
      }
      return result;
    },

    /** Legacy alias. Returns hinge (Mz-release) state of all element-ends connected to a node. */
    getHingesAtNode(nodeId: number): Array<{ elementId: number; end: 'start' | 'end'; hasHinge: boolean }> {
      return this.getReleasesAtNode(nodeId).map(r => ({
        elementId: r.elementId,
        end: r.end === 'i' ? 'start' : 'end' as 'start' | 'end',
        hasHinge: r.hasHinge,
      }));
    },

    /** True if any element carries a 2D sliding joint (translational release).
     *  UI-facing guard: advanced analyses that don't expand slider constraints
     *  use this to block runs that would otherwise be silently too stiff. */
    hasSlidingJoints(): boolean {
      for (const e of model.elements.values()) {
        if (e.releaseI?.slide != null || e.releaseJ?.slide != null) return true;
      }
      return false;
    },

    /** Split an element at parametric position t ∈ (0,1), creating a new node and two sub-elements.
     *  Redistributes loads (distributed, point, thermal) to the sub-elements.
     *  Preserves releaseI on elemA and releaseJ on elemB from the original element. */
    splitElementAtPoint(elementId: number, t: number): { nodeId: number; elemA: number; elemB: number } | null {
      if (t <= 0.01 || t >= 0.99) return null;
      // Both halves get new ids, and a node already at the cut (within 1 cm per axis) is reused.
      const r = splitMember(elementId, [t], { keepOriginalId: false, reuseNodeTol: 0.01 });
      return r ? { nodeId: r.nodeIds[0]!, elemA: r.segmentIds[0]!, elemB: r.segmentIds[1]! } : null;
    },

    /**
     * Cut a member at parametric positions `ts` (0 < t < 1). The general form behind subdivide,
     * split-at-point and every geometry command that cuts a member. See `model/edit/member-split`.
     */
    splitMember(elementId: number, ts: readonly number[], opts: { keepOriginalId?: boolean; reuseNodeTol?: number } = {}) {
      return splitMember(elementId, ts, { keepOriginalId: opts.keepOriginalId ?? false, reuseNodeTol: opts.reuseNodeTol });
    },

    /** Mirror selected nodes about an axis through their centroid */

    /**
     * The analysis settings a solve is given: PRO's own, or Basic's self-weight rule (the case it
     * goes in). What reads a solve's loads afterwards (the despiece) reads its self-weight here.
     */
    solveAnalysis(isPro: boolean, includeSelfWeight: boolean): StructureModel['analysis'] {
      return analysisFor(isPro, includeSelfWeight);
    },

    solve(includeSelfWeight = false, drawPlane: DrawPlane = uiStore.drawPlane2D): AnalysisResults | string | null {
      return solveSingle2D(drawPlane, includeSelfWeight, validateAndSolve2D);
    },

    /** Async 2D solve via the worker pool (UI stays responsive). Same result
     *  shape and string-error semantics as solve(). */
    async solveAsync(includeSelfWeight = false, drawPlane: DrawPlane = uiStore.drawPlane2D): Promise<AnalysisResults | string | null> {
      return solveSingle2D(drawPlane, includeSelfWeight, validateAndSolve2DAsync);
    },

    /** Build a SolverInput from the current model state (no validation). Returns null if model is empty. */
    buildSolverInput(includeSelfWeight = false, drawPlane: DrawPlane = uiStore.drawPlane2D): SolverInput | null {
      const mapped = remapModelForPlane(drawPlane, includeSelfWeight);
      if (typeof mapped === 'string') return null;
      return buildSolverInput2D(mapped, includeSelfWeight);
    },

    // ─── Load Case Colors ───
    getLoadCaseColor(caseId: number, cases = model.loadCases): string {
      const TYPE_COLORS: Record<string, string> = {
        'D': '#ff4444', 'L': '#4ea8de', 'W': '#4ecdc4', 'E': '#e9c46a',
        'S': '#b0bec5', 'T': '#ff8a65', 'Lr': '#7986cb', 'R': '#4db6ac', 'H': '#9575cd',
      };
      const ROTATING_COLORS = ['#a855f7', '#f97316', '#22d3ee', '#84cc16', '#f43f5e'];
      const lc = cases.find(c => c.id === caseId);
      if (!lc) return '#ff4444';
      if (lc.type && TYPE_COLORS[lc.type]) return TYPE_COLORS[lc.type];
      // Fallback: check name for backward compat with old models
      if (TYPE_COLORS[lc.name]) return TYPE_COLORS[lc.name];
      // For custom cases, assign rotating colors based on position
      const idx = cases.filter(c => !(c.type && TYPE_COLORS[c.type]) && !TYPE_COLORS[c.name]).indexOf(lc);
      return ROTATING_COLORS[idx % ROTATING_COLORS.length];
    },

    getLoadCaseName(caseId: number, cases = model.loadCases): string {
      const lc = cases.find(c => c.id === caseId);
      if (!lc) return '?';
      return lc.type || caseNameShown(lc) || '?';
    },

    // ─── Load Case / Combination CRUD ───
    addLoadCase(name: string, type: LoadCaseType = '', opts: { alternatives?: string; pattern?: boolean; category?: LoadCase['category']; generated?: boolean; snowBasis?: 'flatRoof'; group?: string } = {}): number {
      if (!_undoBatching) _pushUndo?.();
      const id = nextId.loadCase++;
      model.loadCases.push({ id, type, name, ...(opts.group !== undefined ? { group: opts.group } : {}), ...(opts.alternatives ? { alternatives: opts.alternatives } : {}), ...(opts.pattern ? { pattern: true } : {}), ...(opts.category ? { category: opts.category } : {}), ...(opts.generated ? { generated: true } : {}), ...(opts.snowBasis ? { snowBasis: opts.snowBasis } : {}) });
      return id;
    },

    removeLoadCase(id: number): void {
      if (!_undoBatching) _pushUndo?.();
      model.loadCases = model.loadCases.filter(c => c.id !== id);
      // Remove loads that belong to this case
      model.loads = model.loads.filter(l => (l.data.caseId ?? 1) !== id);
      // And the definitions that write loads into it (an area load on a floor, a plate or a zone):
      // left, they would be written again into a case that no longer exists.
      const defs = [...model.groups.values()].filter((g) => DEFINED_LOAD_KINDS.has(g.kind) && (g.data as { caseId?: number } | undefined)?.caseId === id);
      if (defs.length) { const gm = new Map(model.groups); for (const g of defs) gm.delete(g.id); model.groups = gm; }
      // Remove from combinations
      for (const combo of model.combinations) {
        combo.factors = combo.factors.filter(f => f.caseId !== id);
      }
      // And from the mass source, where a stale case id would come to mean whatever case
      // takes that number next.
      if (model.massSource?.kind === 'custom') {
        // Only the removed case's row goes: the weights and point masses stay.
        model.massSource = { ...model.massSource, factors: model.massSource.factors.filter(f => f.caseId !== id) };
      }
      // And the self-weight rule: a row for a case that no longer exists would still load the
      // single solve (which takes every stated row) and not the combinations.
      if (model.analysis?.selfWeight?.some((s) => s.caseId === id)) {
        model.analysis = { ...model.analysis, selfWeight: model.analysis.selfWeight.filter((s) => s.caseId !== id) };
      }
      if (model.analysis?.referenceCases?.includes(id)) {
        const { referenceCases, ...rest } = model.analysis;
        const left = referenceCases.filter((c) => c !== id);
        model.analysis = left.length ? { ...rest, referenceCases: left } : rest;
      }
      // And the cases that take it in, or read their notional loads off it.
      for (const lc of model.loadCases) {
        if (lc.includes?.some((x) => x.caseId === id)) lc.includes = lc.includes.filter((x) => x.caseId !== id);
        if (lc.notional?.sourceCaseId === id) delete lc.notional;
      }
      // Likewise a named envelope that takes the case on its own.
      if (model.resultScopes) {
        model.resultScopes = pruneScopes(model.resultScopes, new Set(model.combinations.map((c) => c.id)), new Set(model.loadCases.map((c) => c.id)));
      }
    },

    /**
     * Save, rename or delete a named view.
     *
     * A view changes nothing the analysis reads, so it is not a structural edit: it is undoable
     * (it is part of the project) but it does not retire the results the way `_pushUndo` does for
     * a model edit — saving a camera must not throw away a solve.
     */
    saveView(name: string, position: SavedView['position'], target: SavedView['target'], display?: SavedViewDisplay): number {
      const id = (model.views ?? []).reduce((m, v) => Math.max(m, v.id), 0) + 1;
      _pushUndoView?.();
      model.views = [...(model.views ?? []), { id, name, position: { ...position }, target: { ...target }, ...(display ? { display: JSON.parse(JSON.stringify(display)) } : {}) }];
      return id;
    },
    /** A view takes the camera and the display it is looked at with now. */
    updateView(id: number, position: SavedView['position'], target: SavedView['target'], display: SavedViewDisplay): void {
      _pushUndoView?.();
      model.views = (model.views ?? []).map((v) => (v.id === id ? { ...v, position: { ...position }, target: { ...target }, display: JSON.parse(JSON.stringify(display)) } : v));
    },
    renameView(id: number, name: string): void {
      _pushUndoView?.();
      model.views = (model.views ?? []).map((v) => (v.id === id ? { ...v, name } : v));
    },
    removeView(id: number): void {
      _pushUndoView?.();
      const next = (model.views ?? []).filter((v) => v.id !== id);
      model.views = next.length > 0 ? next : undefined;
    },

    /**
     * State the grid and levels; `null` or an empty one withdraws them. Undoable, and not a model
     * edit: the solve survives it, as it survives a named view.
     */
    setGrid(grid: import('../model/grid').StructuralGrid | null): void {
      if (!_undoBatching) _pushUndoView?.();
      model.grid = grid && (grid.axes.length > 0 || grid.levels.length > 0) ? JSON.parse(JSON.stringify(grid)) : undefined;
    },

    /**
     * State the project's design data, or withdraw it (null: the defaults). Undoable on the views
     * channel: the solve survives it; the design it changes is retired by `store/design-data.ts`.
     */
    setDesignData(d: import('../model/design-data').StoredDesignData | null): void {
      if (!_undoBatching) _pushUndoView?.();
      model.designData = migrateStoredDesignData(d ? JSON.parse(JSON.stringify(d)) : undefined);
    },

    /** State the background drawings. Undoable; they touch no result. */
    setUnderlays(list: import('../model/underlay').Underlay[]): void {
      if (!_undoBatching) _pushUndoView?.();
      model.underlays = list.length ? JSON.parse(JSON.stringify(list)) : undefined;
    },
    /** State the notes in the view. Undoable; they touch no result. */
    setNotes(notes: import('../model/annotations').ViewNote[]): void {
      if (!_undoBatching) _pushUndoView?.();
      model.notes = notes.length ? JSON.parse(JSON.stringify(notes)) : undefined;
    },

    /** State the project's data. Undoable; it touches no result. */
    setProjectInfo(info: import('../model/project-info').ProjectInfo | null): void {
      if (!_undoBatching) _pushUndoView?.();
      model.projectInfo = info ? JSON.parse(JSON.stringify(info)) : undefined;
    },

    /**
     * Take analysis rules derived from what the project already said (a migration), without an
     * undo step: nothing the user did changes. The results on hand are retired, as for any change
     * to what a solve computes.
     */
    adoptAnalysis(patch: Partial<import('../engine/analysis-settings').AnalysisSettings>): void {
      model.analysis = { ...(model.analysis ?? {}), ...JSON.parse(JSON.stringify(patch)) };
      this.bumpModelVersion();
    },

    /**
     * Change the analysis rules. They change what a solve computes, so this is a model edit:
     * undoable, and the results on hand are retired. `undefined` in the patch removes a rule.
     */
    setAnalysis(patch: Partial<import('../engine/analysis-settings').AnalysisSettings>): void {
      if (!_undoBatching) _pushUndo?.();
      const next = { ...(model.analysis ?? {}), ...JSON.parse(JSON.stringify(patch)) } as import('../engine/analysis-settings').AnalysisSettings;
      for (const k of Object.keys(patch) as Array<keyof typeof next>) if (patch[k] === undefined) delete next[k];
      model.analysis = Object.keys(next).length > 0 ? next : undefined;
      this.bumpModelVersion();
    },

    /** State the deflection limits. Undoable; they are read after the solve, which survives it. */
    setDeflectionLimits(d: import('../engine/deflection-limits').DeflectionLimits | null): void {
      if (!_undoBatching) _pushUndoView?.();
      model.deflectionLimits = d && d.rules.length > 0 ? JSON.parse(JSON.stringify(d)) : undefined;
    },

    /**
     * State the project's spectra and time history. They change what a solve computes (a user
     * spectrum feeds the spectral load cases, the time history its run), so this is a model edit:
     * undoable, and the results on hand are retired. A write that changes nothing takes no step.
     */
    setDynamics(d: { timeHistory?: import('../engine/dynamics/time-history-spec').TimeHistorySpec; spectra?: import('../engine/spectral-case').UserSpectrum[] } | null): void {
      const next = d && (d.timeHistory || d.spectra?.length) ? JSON.parse(JSON.stringify(d)) : undefined;
      if (JSON.stringify(next ?? null) === JSON.stringify(model.dynamics ?? null)) return;
      if (!_undoBatching) _pushUndo?.();
      model.dynamics = next;
      this.bumpModelVersion();
    },

    /** State the project's combination rules; an empty list withdraws them. */
    setCombinationRules(rules: CombinationRule[]): void {
      if (!_undoBatching) _pushUndo?.();
      model.combinationRules = rules.length > 0 ? JSON.parse(JSON.stringify(rules)) : undefined;
    },

    /** State the active combination list and named envelopes, or withdraw them (`null`). */
    setResultScopes(scopes: ResultScopes | null): void {
      if (!_undoBatching) _pushUndo?.();
      model.resultScopes = scopes ? JSON.parse(JSON.stringify(scopes)) : undefined;
    },

    /**
     * State the mass source, or withdraw it (`null`) so the mass is self-weight alone again.
     *
     * Bumps the model version: the mass is part of what a modal result describes, so a result
     * computed before the change must read as stale.
     */
    setMassSource(ms: MassSource | null): void {
      if (!_undoBatching) _pushUndo?.();
      // The weights and point masses stay through a change of the case factors unless the
      // change names them.
      const kept = model.massSource?.weights;
      if (kept?.length && (!ms || !('weights' in ms))) ms = ms ? { ...ms, weights: kept } : { kind: 'custom', factors: [], weights: kept };
      const keptPoints = model.massSource?.points;
      if (keptPoints?.length && (!ms || !('points' in ms))) ms = ms ? { ...ms, points: keptPoints } : { kind: 'custom', factors: [], points: keptPoints };
      model.massSource = normalizeMassSource(ms ? JSON.parse(JSON.stringify(ms)) : undefined);
      this.bumpModelVersion();
    },

    /**
     * The case of this type and name, created when missing — what a load generator applies
     * into. Its alternatives group is set either way: a case reused from an earlier generation
     * (or an older project) carried none, and its snow patterns kept adding up.
     *
     * `own`: the case holds the generated load and nothing else (the full live load of its
     * patterns, the two senses of ΔT). It is then found by name only among its group's cases and
     * never adopted from the user's: the generated names are ordinary words ("Sobrecarga",
     * "Temperatura"), and a user's case of that name, pulled into the group, had its loads dropped
     * from every combination that took another alternative. When the name is taken, the new case
     * gets a numbered one.
     *
     * `reduced`: the loads come reduced already (the generator's live load), and a case reduced by
     * hand (`LoadCase.reduction`) is never the one they go into, whatever its name.
     */
    ensureLoadCase(name: string, type: LoadCaseType, opts: PlannedCaseMatch & Pick<LoadCase, 'pattern' | 'category'> = {}): number {
      const found = findPlannedCase(model.loadCases, name, type, opts);
      if (!found) {
        return this.addLoadCase(plannedCaseName(model.loadCases, name, type, opts), type, opts);
      }
      if (opts.category && found.category !== opts.category) {
        if (!_undoBatching) _pushUndo?.();
        found.category = opts.category;
        model.loadCases = [...model.loadCases];
      }
      if (found.snowBasis !== opts.snowBasis) {
        if (!_undoBatching) _pushUndo?.();
        if (opts.snowBasis) found.snowBasis = opts.snowBasis; else delete found.snowBasis;
        model.loadCases = [...model.loadCases];
      }
      const pattern = opts.pattern ? true : undefined;
      if ((opts.alternatives && found.alternatives !== opts.alternatives) || found.pattern !== pattern) {
        if (!_undoBatching) _pushUndo?.();
        if (opts.alternatives) found.alternatives = opts.alternatives;
        if (pattern) found.pattern = true; else delete found.pattern;
        model.loadCases = [...model.loadCases];
      }
      return found.id;
    },

    updateLoadCase(id: number, name: string): void {
      if (!_undoBatching) _pushUndo?.();
      const lc = model.loadCases.find(c => c.id === id);
      if (lc && caseNameShown(lc) !== name) { lc.name = name; delete lc.axisNamed; if (namesDirection(name)) lc.nameTyped = true; else delete lc.nameTyped; }
    },

    updateLoadCaseType(id: number, type: LoadCaseType): void {
      const lc = model.loadCases.find(c => c.id === id);
      if (!lc || lc.type === type) return;
      if (!_undoBatching) _pushUndo?.();
      lc.type = type;
      model.loadCases = [...model.loadCases];
    },

    addCombination(name: string, factors: Array<{ caseId: number; factor: number }>, origin?: LoadCombination['origin']): number {
      if (!_undoBatching) _pushUndo?.();
      const id = nextId.combination++;
      model.combinations.push({ id, name, factors: [...factors], ...(origin ? { origin: { ...origin } } : {}) });
      return id;
    },

    removeCombination(id: number): void {
      if (!_undoBatching) _pushUndo?.();
      model.combinations = model.combinations.filter(c => c.id !== id);
      // An active list or a named envelope naming it would come to mean the combination that
      // takes this number next.
      if (model.resultScopes) {
        model.resultScopes = pruneScopes(model.resultScopes, new Set(model.combinations.map((c) => c.id)));
      }
    },

    updateCombination(id: number, data: Partial<{ name: string; factors: Array<{ caseId: number; factor: number }>; method: LoadCombination['method'] }>): void {
      if (!_undoBatching) _pushUndo?.();
      const combo = model.combinations.find(c => c.id === id);
      if (!combo) return;
      if (data.name !== undefined && data.name !== combinationNameShown(combo)) { combo.name = data.name; delete combo.axisNamed; if (combo.origin) combo.nameTyped = true; }
      if (data.factors !== undefined) {
        // Factors edited by hand make the combination the user's: "replace generated loads" takes
        // back only what a code wrote, and deleted the edit with it. It keeps its purpose, so a
        // service combination edited by hand still stays out of the design's "all". A rename is
        // not an edit of what it is.
        const sig = (fs: ReadonlyArray<{ caseId: number; factor: number }>) => fs.filter((f) => f.factor !== 0).map((f) => `${f.caseId}:${f.factor}`).sort().join('|');
        if (combo.origin && !combo.origin.edited && sig(combo.factors) !== sig(data.factors)) combo.origin = { ...combo.origin, edited: true };
        combo.factors = [...data.factors];
      }
      if ('method' in data) {
        const method = !data.method || data.method === 'linear' ? undefined : data.method;
        // How the cases add is what the combination is, as its factors are: a code's combination
        // set to SRSS or ABS is the user's now, which "replace generated loads" keeps.
        if (combo.origin && !combo.origin.edited && method !== combo.method) combo.origin = { ...combo.origin, edited: true };
        if (method) combo.method = method; else delete combo.method;
      }
      if (data.factors !== undefined || 'method' in data) model.combinations = [...model.combinations];
    },

    /**
     * A case's composition and how it is solved (`engine/case-effects.ts`): the cases it takes in,
     * whether it is a reference or solved on its own, its notional loads, its reduction, its
     * alternatives group and pattern. A field given as undefined is removed.
     *
     * A case that would read itself, through the cases it takes in or its notional source, is
     * refused and nothing changes (false): solved, a loop takes in nothing (`caseOrder`), so the
     * cases in it came out empty and nothing said so. A case in a loop already, from a file, is
     * still edited: only a loop it did not have is refused (`addsLoop`), so its factors change
     * and any link of the loop can go.
     */
    updateLoadCaseFields(id: number, patch: Partial<Pick<LoadCase, 'includes' | 'reference' | 'solve' | 'notional' | 'reduction' | 'alternatives' | 'pattern' | 'spectral' | 'autoLoadsRetired'>>): boolean {
      const lc = model.loadCases.find((c) => c.id === id);
      if (!lc) return false;
      if (('includes' in patch || 'notional' in patch) && addsLoop(model.loadCases, id, { ...('includes' in patch ? { includes: patch.includes } : {}), ...('notional' in patch ? { notional: patch.notional } : {}) })) return false;
      if (!_undoBatching) _pushUndo?.();
      for (const [k, v] of Object.entries(patch) as Array<[keyof typeof patch, unknown]>) {
        const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0) || (k === 'solve' && v === true) || ((k === 'reference' || k === 'pattern') && v === false);
        if (empty) delete (lc as unknown as Record<string, unknown>)[k];
        else (lc as unknown as Record<string, unknown>)[k] = JSON.parse(JSON.stringify(v));
      }
      model.loadCases = [...model.loadCases];
      return true;
    },

    /**
     * A spectrum of the project's own (`ProUserSpectra.svelte`), under a number never given before:
     * as the highest in use plus one, a spectrum deleted and a new one added had the same number,
     * and a case still on the old one solved on the new one's table without a word.
     */
    addUserSpectrum(make: (id: number) => import('../engine/spectral-case').UserSpectrum): number {
      const id = Math.max(nextId.spectrum, firstUnusedSpectrumId());
      nextId.spectrum = id + 1;
      this.setDynamics({ ...model.dynamics, spectra: [...(model.dynamics?.spectra ?? []), { ...make(id), id }] });
      return id;
    },

    /** The spectral cases on a spectrum. */
    casesOnSpectrum(id: number): LoadCase[] {
      return model.loadCases.filter((c) => c.spectral?.source.kind === 'user' && c.spectral.source.spectrumId === id);
    },

    /** Remove a spectrum; false, and nothing removed, while a spectral case is on it (`casesOnSpectrum`). */
    removeUserSpectrum(id: number): boolean {
      if (this.casesOnSpectrum(id).length > 0) return false;
      this.setDynamics({ ...model.dynamics, spectra: (model.dynamics?.spectra ?? []).filter((s) => s.id !== id) });
      return true;
    },

    updateLoadCaseId(loadId: number, caseId: number): void {
      // A definition's load is in the definition's case (`removeLoad`).
      if (isDefinedLoadData(model.loads.find(l => l.data.id === loadId))) return;
      if (!_undoBatching) _pushUndo?.();
      const load = model.loads.find(l => l.data.id === loadId);
      if (!load) return;
      (load.data as any).caseId = caseId;
      model.loads = [...model.loads];
    },

    solveLoadSets2D(includeSelfWeight: boolean, drawPlane: DrawPlane) {
      if (model.combinations.length) return this.solveCombinations(includeSelfWeight, drawPlane);
      const mapped = mappedSolveModel(drawPlane, includeSelfWeight);
      return typeof mapped === 'string' ? mapped : solveCasesOnly2D(mapped, model.loadCases, includeSelfWeight);
    },

    /** Solve all load cases and combine. Returns per-case + per-combo + envelope results. */
    solveCombinations(includeSelfWeight = false, drawPlane: DrawPlane = uiStore.drawPlane2D): { perCase: Map<number, AnalysisResults>; perCombo: Map<number, AnalysisResults>; envelope: FullEnvelope } | string | null {
      const mapped = mappedSolveModel(drawPlane, includeSelfWeight);
      if (typeof mapped === 'string') return mapped;
      return solveCombinations2D(mapped, model.loadCases, model.combinations, includeSelfWeight);
    },

    // ─── 3D Analysis ──────────────────────────────────────────────

    /**
     * Build a SolverInput3D from the current model state. Returns null if model is empty.
     *
     * The input of the advanced analyses, the kinematic report and the instability's mechanism; the
     * solves build their own. A case's imposed displacements (`engine/case-displacements.ts`) are
     * left out unless `caseDisplacements`: on the supports they are every case's at once, which is
     * what an analysis of the model's loads solves (P-Delta of every load, as the linear "All
     * loads" solve takes them), and a settlement no case asked for in an eigen-analysis, a dynamic
     * one or one that ignores the loads. `uncut`: no member cut for a load inside its span either
     * (`engine/variable-members.ts`), for what names the model's nodes and members.
     */
    buildSolverInput3D(includeSelfWeight = false, leftHand = false, opts: { expandMemberOffsets?: OffsetExpansion; basic?: boolean; uncut?: boolean; caseDisplacements?: boolean } = {}): SolverInput3D | null {
      return buildSolverInput3DFn(analysisData3D(includeSelfWeight, opts), includeSelfWeight, leftHand, opts);
    },

    /** The same input with every member cut into `pieces` equal segments, and the cut that made it. */
    buildMeshedSolverInput3D(pieces: number, includeSelfWeight = false, leftHand = false, opts: { expandMemberOffsets?: OffsetExpansion; basic?: boolean; caseDisplacements?: boolean } = {}): { input: SolverInput3D; sub: Subdivision } | null {
      const sub = subdivideForAnalysis(analysisData3D(includeSelfWeight, opts), pieces);
      const input = buildSolverInput3DFn(sub.model, includeSelfWeight, leftHand, opts);
      return input ? { input, sub: { ...sub, helpers: new Set([...(sub.helpers ?? []), ...offsetHelperNodes(input, sub.model.nodes)]) } } : null;
    },

    solve3D(includeSelfWeight = false, leftHand = false, isPro = false): AnalysisResults3D | string | null {
      // Sliding joints are a Basic 2D feature; the 3D solve path does not expand
      // them, so it would silently treat slider ends as rigid. Block instead.
      if (this.hasSlidingJoints()) return t('advanced.sliding3dUnsupported');
      const analysisModel = analysisModel3D(isPro, includeSelfWeight);
      if (typeof analysisModel === 'string') return analysisModel;
      // Every load once, as the cases say they are solved (`case-effects.ts` `singleSolveModel`).
      return validateAndSolve3D(
        singleSolveModel(analysisModel, model.loadCases),
        includeSelfWeight, leftHand,
      );
    },

    /** Async 3D solve via the worker pool (UI stays responsive). Same result
     *  shape and string-error semantics as solve3D(). */
    /** The engine input of a direct single solve of the model, without solving (`linearSolveInput3D`). */
    singleSolveInput3D(includeSelfWeight = false, leftHand = false, isPro = false) {
      if (this.hasSlidingJoints()) return null;
      const analysisModel = analysisModel3D(isPro, includeSelfWeight);
      if (typeof analysisModel === 'string') return null;
      return linearSolveInput3D(
        singleSolveModel(analysisModel, model.loadCases),
        includeSelfWeight, leftHand,
      );
    },

    async solve3DAsync(includeSelfWeight = false, leftHand = false, isPro = false, options: NonlinearSolveOptions = {}): Promise<AnalysisResults3D | string | null> {
      if (this.hasSlidingJoints()) return t('advanced.sliding3dUnsupported');
      const analysisModel = analysisModel3D(isPro, includeSelfWeight);
      if (typeof analysisModel === 'string') return analysisModel;
      try {
        return await validateAndSolve3DAsync(
          singleSolveModel(analysisModel, model.loadCases),
          includeSelfWeight, leftHand, options,
        );
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return t('results.editedDuringSolve');
        throw err;
      }
    },

    solveCasesOnly3D(includeSelfWeight: boolean, leftHand: boolean, isPro: boolean, spectral: Map<number, AnalysisResults3D> | undefined, options: NonlinearSolveOptions) {
      if (this.hasSlidingJoints()) return t('advanced.sliding3dUnsupported');
      const analysisModel = analysisModel3D(isPro, includeSelfWeight);
      return typeof analysisModel === 'string' ? analysisModel : solveCasesOnly3D(analysisModel, model.loadCases, includeSelfWeight, leftHand, spectral, options);
    },

    solveCombinations3D(includeSelfWeight = false, leftHand = false, isPro = false, spectral?: Map<number, AnalysisResults3D>): { perCase: Map<number, AnalysisResults3D>; perCombo: Map<number, AnalysisResults3D>; envelope: FullEnvelope3D; unstable?: number[] } | string | null {
      if (this.hasSlidingJoints()) return t('advanced.sliding3dUnsupported');
      const analysisModel = analysisModel3D(isPro, includeSelfWeight);
      if (typeof analysisModel === 'string') return analysisModel;
      // Shell recombination is the engine's kernel: its absence or refusal is the solve's
      // error message, as every other solve failure is, never an exception past the button.
      let r;
      try {
        r = solveCombinations3DFn(
          analysisModel,
          model.loadCases, model.combinations, includeSelfWeight, leftHand, spectral,
        );
      } catch (err) {
        const m = engineFailureMessage(err);
        if (!m) throw err;
        return te(m);
      }
      // The active list is a PRO definition; Basic keeps enveloping every combination.
      return isPro ? scopeBundle3D(r, model.resultScopes, model.combinations) : r;
    },

    /** Async parallel version of solveCombinations3D — uses Web Workers for parallel solving. */
    async solveCombinations3DParallel(includeSelfWeight = false, leftHand = false, isPro = false, spectral?: Map<number, AnalysisResults3D>, options: NonlinearSolveOptions = {}): Promise<{ perCase: Map<number, AnalysisResults3D>; perCombo: Map<number, AnalysisResults3D>; envelope: FullEnvelope3D; unstable?: number[] } | string | null> {
      if (this.hasSlidingJoints()) return t('advanced.sliding3dUnsupported');
      const analysisModel = analysisModel3D(isPro, includeSelfWeight);
      if (typeof analysisModel === 'string') return analysisModel;
      // Shell recombination is the engine's kernel: its absence or refusal is the solve's
      // error message, as every other solve failure is, never an exception past the button.
      let r;
      try {
        r = await solveCombinations3DParallelFn(
          analysisModel,
          model.loadCases, model.combinations, includeSelfWeight, leftHand, spectral, options,
        );
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return t('results.editedDuringSolve');
        const m = engineFailureMessage(err);
        if (!m) throw err;
        return te(m);
      }
      // The active list is a PRO definition; Basic keeps enveloping every combination.
      return isPro ? scopeBundle3D(r, model.resultScopes, model.combinations) : r;
    },

    /** Compute influence line: move unit load P=1 (downward, or across) over the elements */
    computeInfluenceLine(
      quantity: InfluenceQuantity,
      targetNodeId?: number,
      targetElementId?: number,
      targetPosition: number = 0.5,
      nPointsPerElement: number = 20,
      direction: InfluenceDirection = 'vertical',
    ): InfluenceLineResult | string {
      return computeInfluenceLineFn(
        { nodes: model.nodes, elements: model.elements, supports: model.supports,
          loads: model.loads, materials: model.materials, sections: model.sections, analysis: model.analysis, groups: model.groups },
        quantity, targetNodeId, targetElementId, targetPosition, nPointsPerElement, direction,
      );
    },

    // ─── Example Structures ───

    /**
     * The `FixtureLoader` surface, built once.
     *
     * Extracted from `loadExample` so a generated model can be replayed through exactly the
     * same path — see `store/generator-apply.ts`. Two copies of this binding list would
     * drift the first time a loader gained a method, and the generated model would silently
     * lose whatever the second copy forgot.
     */
    fixtureApi() {
      return {
        replay: (load: () => void) => {
          const wasReplaying = _replayingFixture;
          _replayingFixture = true;
          try {
            this.bulkMutate(load);
          } finally {
            _replayingFixture = wasReplaying;
          }
        },
        addNode: this.addNode.bind(this),
        addElement: this.addElement.bind(this),
        addSupport: (nodeId: number, type: SupportType, springs?: SupportSprings, opts?: SupportOpts) =>
          this.addSupportEntry({ nodeId, type, ...springs, ...opts }),
        updateSupport: this.updateSupport.bind(this),
        addMaterial: this.addMaterial.bind(this),
        addSection: this.addSection.bind(this),
        updateElementMaterial: this.updateElementMaterial.bind(this),
        updateElementSection: this.updateElementSection.bind(this),
        addDistributedLoad: this.addDistributedLoad.bind(this),
        addNodalLoad: this.addNodalLoad.bind(this),
        addPointLoadOnElement: this.addPointLoadOnElement.bind(this),
        addThermalLoad: this.addThermalLoad.bind(this),
        toggleHinge: this.toggleHinge.bind(this),
        toggleHinge3D: this.toggleHinge3D.bind(this),
        toggleRelease: this.toggleRelease.bind(this),
        addDistributedLoad3D: this.addDistributedLoad3D.bind(this),
        addNodalLoad3D: this.addNodalLoad3D.bind(this),
        addSurfaceLoad3D: this.addSurfaceLoad3D.bind(this),
        addPointLoadOnElement3D: this.addPointLoadOnElement3D.bind(this),
        addPlate: this.addPlate.bind(this),
        addQuad: this.addQuad.bind(this),
        addConstraint: this.addConstraint.bind(this),
        model,
        nextId,
      };
    },

    async loadExample(name: string, fixture?: () => Promise<unknown>, options: {
      keepCombinations?: boolean;
      defaults?: { material: Material; section: Section };
      fetched?: unknown;
    } = {}): Promise<boolean> {
      const loader = fixture ?? getFixture(name);
      if (!loader) return false;
      const epoch = loadEpoch;

      // Fetched before the model is cleared, so no effect ever sees it empty mid-load. Cleared
      // first, the PRO panel's self-weight effect ran during this await, found an empty model
      // without a rule and stated `selfWeight: []` for it, and the check below then took that
      // [] for the example's own rule: the example solved without its self-weight.
      // A copy: the loader keeps its objects, and the cached fixture must open as written the next time, in any language.
      // A built JSON import is a module namespace, which cannot be cloned: its default export or its own fields are.
      const raw = (options.fetched ?? await loader()) as Record<string, unknown>;
      const plain = Object.prototype.toString.call(raw) === '[object Module]' ? (raw.default ?? { ...raw }) : raw;
      const json = structuredClone(plain) as JSONModel;
      if (loadEpoch !== epoch) return false;
      validateFixtureReferences(json);
      const seed = options.defaults ? { ...options.defaults.material, id: defaultMaterial.id } : defaultMaterial;
      const first = json.materials.find(m => m.id === seed.id && m.name === seed.name && m.e === seed.e);
      const bundledSteel = first && !fixture && !options.defaults && Object.entries(first).every(([key, value]) => defaultMaterial[key as keyof Material] === value);
      const steelFields = bundledSteel ? { userDefined: defaultMaterial.userDefined, fy: defaultMaterial.fy, fu: defaultMaterial.fu } : {};
      const authored = first && typeof first.nu === 'number' && typeof first.rho === 'number'
        ? { ...steelFields, ...first, name: options.defaults ? seed.name : steelInLanguage().name, e: seed.e, nu: first.nu, rho: first.rho } : undefined;
      const { fetched: _fetched, ...given } = options;
      const opts = { ...given, firstMaterialInstalled: !!authored };
      this.batch(() => {
        this.clear();
        if (opts.defaults) {
          model.materials.set(seed.id, structuredClone(seed));
          model.sections.set(1, resolveDefaultSection(structuredClone(opts.defaults.section)));
        }
        if (authored) {
          model.materials.set(authored.id, authored);
        }
        loadFixture(json, this.fixtureApi() as any, opts);

        // Settle canonical state once the whole model is in place. Sections the
        // fixture added are already resolved (addSection resolves per add, and
        // the refresh skips those), so this repairs only sections that loaded
        // before the engine was ready — without it those would keep reporting
        // no known geometry for the rest of the session.
        this.refreshCanonicalSections();

        if (is2DFixture(name) && uiStore.is3DWorkspace) {
          uiStore.useUpright2DIn3DPresentation();
        } else {
          uiStore.useNative3DPresentation();
        }

        // Switch to plain 3D mode only when the current app mode is the basic app.
        // PRO and EDU use 3D fixtures too, but loading them should not downgrade the app.
        if (is3DFixture(name)) {
          if (uiStore.analysisMode !== 'pro' && uiStore.analysisMode !== 'edu') {
            uiStore.analysisMode = '3d';
          }
        }

        // A shipped example that states no self-weight rule is given the one it was built for, and
        // quietly: nothing of the user's changed. A project the user saved is migrated by the PRO
        // panel instead, with a notice (`self-weight-migration.ts`). Shells are structure too.
        if (uiStore.analysisMode === 'pro' && model.analysis?.selfWeight === undefined
          && (model.elements.size > 0 || model.quads.size > 0 || model.plates.size > 0)) {
          const plan = planSelfWeight(model.loadCases, uiStore.includeSelfWeight);
          let selfWeight = plan.selfWeight;
          if (uiStore.includeSelfWeight && plan.caseId === null) {
            selfWeight = [{ caseId: this.addLoadCase(t('selfWeight.caseName'), 'D'), ...GRAVITY_SELF_WEIGHT }];
          }
          model.analysis = { ...(model.analysis ?? {}), selfWeight };
        }

        // Basic opens an example with load cases and combinations on when it uses more than one case.
        uiStore.loadCasesEnabled = loadCasesInUse(model.loads);
      });
      return true;
    },

    // ─── Material CRUD ───
    // NOTE: All material/section methods reassign the entire Map to guarantee
    // Svelte 5 reactivity. SvelteMap proxy .set()/.delete() don't reliably
    // trigger template re-renders; property assignment on $state always does.
    addMaterial(data: Omit<Material, 'id'>): number {
      if (!_undoBatching) _pushUndo?.();
      const id = nextId.material++;
      if (_bulkMutating) {
        model.materials.set(id, { id, ...data });
      } else {
        const m = new Map(model.materials);
        m.set(id, { id, ...data });
        model.materials = m;
      }
      return id;
    },

    updateMaterial(id: number, change: Partial<Omit<Material, 'id'>> | { replacement: Omit<Material, 'id'> }): void {
      if (!_undoBatching) _pushUndo?.();
      const mat = model.materials.get(id);
      if (!mat) return;
      const m = new Map(model.materials);
      const data = 'replacement' in change ? change.replacement : change;
      const updated = 'replacement' in change ? { ...change.replacement, id } : { ...mat, ...data, id };
      if (!('replacement' in change) && mat.userDefined !== true && Object.entries(change)
        .some(([key, value]) => key !== 'name' && key !== 'alpha' && value !== mat[key as keyof Material])) updated.userDefined = true;
      m.set(id, updated);
      model.materials = m;
      // A composite drawn section stores the parts' ratios to its reference: re-read them, or it
      // keeps the stiffness of the material as it was when the section was drawn.
      if (data.e !== undefined || data.nu !== undefined) {
        const secs = new Map(model.sections);
        let touched = false;
        for (const [sid, sec] of model.sections) {
          if (!sec.drawn) continue;
          const next = refreshRatios(sec.drawn, m);
          // Re-resolved in the same step, as `updateSection` does: the ratios alone left the
          // canonical A, I and J (what the solver reads) at the old stiffness until a reload.
          if (next) { secs.set(sid, resolveAndMirror({ ...sec, drawn: next })); touched = true; }
        }
        if (touched) model.sections = secs;
      }
      this.bumpModelVersion(updated.alpha !== mat.alpha);
    },

    removeMaterial(id: number): boolean {
      for (const elem of model.elements.values()) {
        if (elem.materialId === id) return false;
      }
      // Plates, quads and the physical plates they mesh need it too: removed, the solve finds no
      // stiffness for them.
      for (const p of model.plates.values()) if (p.materialId === id) return false;
      for (const q of model.quads.values()) if (q.materialId === id) return false;
      for (const g of model.groups.values()) if ((g.data as { surface?: { materialId?: number } } | undefined)?.surface?.materialId === id) return false;
      // A drawn section made of it, or expressed in it, needs it too: removed, every solve with
      // self-weight failed on a density nobody could find.
      for (const sec of model.sections.values()) {
        if (sec.drawn && (sec.drawn.refMaterialId === id || sec.drawn.parts.some((p) => p.materialId === id))) return false;
      }
      if (!_undoBatching) _pushUndo?.();
      const m = new Map(model.materials);
      m.delete(id);
      model.materials = m;
      return true;
    },

    // ─── Section CRUD ───
    addSection(data: Omit<Section, 'id'>): number {
      if (!_undoBatching) _pushUndo?.();
      const id = nextId.section++;
      // Resolve canonical state at creation, the same way `updateSection`
      // does on edit. Without this a freshly added section carries no
      // canonical state at all, and every consumer that asks whether it has
      // known geometry — the detailed stress panel above all — correctly
      // concludes it does not, which reads to the user as "amorphous section"
      // for a perfectly ordinary catalogue profile.
      const created: Section = resolveOnCreate({ id, ...data });
      if (_bulkMutating) {
        model.sections.set(id, created);
      } else {
        const m = new Map(model.sections);
        m.set(id, created);
        model.sections = m;
      }
      return id;
    },

    /**
     * Re-resolve canonical state for every section.
     *
     * The engine initialises asynchronously, so at app start — and for a
     * model loaded before the WASM module is ready — `resolveSectionState`
     * can only report properties-only. Nothing would ever revisit that
     * decision, leaving otherwise fine catalogue profiles permanently without
     * geometry. This is the hook that runs once the engine is up.
     *
     * Idempotent: re-resolving an already-resolved section reproduces the
     * same digest, so calling it more than once is harmless. It deliberately
     * does NOT bump `modelVersion` or fire the mutation hook — deriving
     * geometry is not a model edit and must not invalidate existing results.
     */
    refreshCanonicalSections(): void {
      const updated = refreshCanonicalSectionsImpl(model.sections);
      if (updated) model.sections = updated;
    },

    updateSection(id: number, data: Partial<Omit<Section, 'id'>>): void {
      if (!_undoBatching) _pushUndo?.();
      const sec = model.sections.get(id);
      if (!sec) return;

      // Derived properties of a geometry-backed section are OUTPUTS of its
      // polygons. Letting them be set independently is how geometry and
      // properties came to contradict each other in the first place, so the
      // guard lives here rather than in one table component: no call site can
      // bypass it. Geometry and rotation stay editable, and changing either
      // regenerates the derived values atomically below.
      //
      // Only a patch of nothing BUT derived values is refused. One that also changes the section
      // (a template, catalogue pick or drawing chosen in its place) brings the values of what it
      // changes to, and they are what the resolver must start from: stripped, the old section's
      // stayed — a tube edited into a round bar kept the tube's area, so it no longer read as a
      // disc and stayed a tube, and a channel edited into an inverted L kept the channel's J,
      // taken as published. They are re-derived below either way.
      let patch = data;
      if (sec.canonical?.kind === 'geometry-backed') {
        const { a: _a, iy: _iy, iz: _iz, j: _j, ...rest } = data;
        if (Object.keys(rest).length === 0) patch = rest;
        // A J the engine computed and the store mirrored is not a declaration: one that brings no
        // J of its own leaves it to be computed again rather than handed back as published.
        else if (!('j' in data) && (sec.canonical.jProvenance === 'saintVenant' || sec.canonical.jProvenance === 'exactAnalytical')) {
          patch = { ...data, j: undefined };
        }
      }
      const updated: Section = { ...sec, ...patch, id };
      // Auto-calculate A, Iy, Iz, J from b×h ONLY for manual edits (no shape
      // specified) on sections WITHOUT canonical geometry: on a geometry-backed
      // section the derived values are outputs of the polygons, and writing
      // rectangle-formula numbers over them is how a catalogue IPE ends up
      // displaying a rectangle's area in the table. Nor on an edit that brings its own
      // area and inertias, nor on a section of several profiles: a pair has an overall
      // b×h and no shape, and is no rectangle.
      const bringsItsOwn = [data.a, data.iy, data.iz].every((v) => v !== undefined && Number.isFinite(v) && v > 0);
      const assembly = updated.composition !== undefined && updated.composition.arrangement !== 'single';
      if (data.shape === undefined && !bringsItsOwn && !assembly && sec.canonical?.kind !== 'geometry-backed') {
        const b = data.b ?? sec.b;
        const h = data.h ?? sec.h;
        if (b !== undefined && h !== undefined && b > 0 && h > 0 && (data.b !== undefined || data.h !== undefined)) {
          updated.a = b * h;
          updated.iy = (b * h * h * h) / 12;  // about Y-axis (horizontal) — h³ term
          // Also update iz and j for rectangular sections
          const shape = updated.shape ?? 'rect';
          if (shape === 'rect' || shape === 'generic' || !shape) {
            updated.iz = (h * b * b * b) / 12;  // about Z-axis (vertical) — b³ term
            const long = Math.max(b, h), short = Math.min(b, h);
            const r = short / long;
            updated.j = (1 / 3) * long * short ** 3 * (1 - 0.63 * r + 0.052 * r ** 5);
          }
        }
      }
      // Geometry changed, so the derived state must be regenerated in the same
      // step. Doing it here keeps geometry and properties atomically
      // consistent: there is no window in which a section carries new
      // dimensions and stale canonical values.
      //
      // The exception is a patch that cannot change the resolution: for a
      // geometry-backed section a/iy/iz/j were stripped above, so an empty
      // patch means the edit touched only derived scalars — and re-resolving
      // would run a Saint-Venant mesh-and-solve the table's inline edit could
      // never need.
      //
      // The resolved values are mirrored back into the declared scalars (`resolveAndMirror`).
      const withCanonical =
        Object.keys(patch).length === 0 && sec.canonical ? updated : resolveAndMirror(updated);

      const m = new Map(model.sections);
      m.set(id, withCanonical);
      model.sections = m;
      this.bumpModelVersion();
    },

    removeSection(id: number): boolean {
      for (const elem of model.elements.values()) {
        // A member of variable section uses its end J's section too.
        if (elem.sectionId === id || elem.variableSection?.sectionJ === id) return false;
      }
      if (!_undoBatching) _pushUndo?.();
      const m = new Map(model.sections);
      m.delete(id);
      model.sections = m;
      return true;
    },

    // ─── Element property updates ───
    updateElementMaterial(elemId: number, materialId: number): void {
      if (!_undoBatching) _pushUndo?.();
      const elem = model.elements.get(elemId);
      if (!elem) return;
      const plain = $state.snapshot(elem) as Element;
      plain.materialId = materialId;
      model.elements.set(elemId, plain);
      if (!_bulkMutating) {
        model.elements = new Map(model.elements);
        this.bumpModelVersion();
      }
    },

    updateElementSection(elemId: number, sectionId: number): void {
      if (!_undoBatching) _pushUndo?.();
      const elem = model.elements.get(elemId);
      if (!elem) return;
      const plain = $state.snapshot(elem) as Element;
      plain.sectionId = sectionId;
      model.elements.set(elemId, plain);
      if (!_bulkMutating) {
        model.elements = new Map(model.elements);
        this.bumpModelVersion();
      }
    },

    updateElementLocalY(elemId: number, lx: number | undefined, ly: number | undefined, lz: number | undefined): void {
      if (!_undoBatching) _pushUndo?.();
      const elem = model.elements.get(elemId);
      if (!elem) return;
      const plain = $state.snapshot(elem) as Element;
      plain.localYx = lx;
      plain.localYy = ly;
      plain.localYz = lz;
      model.elements.set(elemId, plain);
      model.elements = new Map(model.elements);
    },

    rotateElementLocalAxes(elemId: number, angleDelta: number): void {
      if (!_undoBatching) _pushUndo?.();
      const elem = model.elements.get(elemId);
      if (!elem) return;
      const plain = $state.snapshot(elem) as Element;
      plain.rollAngle = ((plain.rollAngle ?? 0) + angleDelta) % 360;
      model.elements.set(elemId, plain);
      model.elements = new Map(model.elements);
    },

    /** Set (or clear, when offset is null) the analytical member offset on one element. */
    setElementOffset(elemId: number, offset: MemberOffset | null): void {
      if (!_undoBatching) _pushUndo?.();
      const elem = model.elements.get(elemId);
      if (!elem) return;
      const plain = $state.snapshot(elem) as Element;
      if (offset && (offset.i || offset.j)) plain.offset = offset; else delete plain.offset;
      model.elements.set(elemId, plain);
      model.elements = new Map(model.elements);
    },

    /** Batch-apply (or clear) the same offset to many elements in one undo step. */
    setElementsOffset(elemIds: Iterable<number>, offset: MemberOffset | null): void {
      if (!_undoBatching) _pushUndo?.();
      for (const id of elemIds) {
        const elem = model.elements.get(id);
        if (!elem) continue;
        const plain = $state.snapshot(elem) as Element;
        if (offset && (offset.i || offset.j)) plain.offset = { frame: offset.frame, ...(offset.i ? { i: { ...offset.i } } : {}), ...(offset.j ? { j: { ...offset.j } } : {}) }; else delete plain.offset;
        model.elements.set(id, plain);
      }
      model.elements = new Map(model.elements);
    },

    // Get node by ID
    getNode(id: number): Node | undefined {
      return model.nodes.get(id);
    },

    // Get element length
    getElementLength(elemId: number, geometry: Pick<StructureModel, 'nodes' | 'elements'> = model): number {
      const elem = geometry.elements.get(elemId);
      if (!elem) return 0;
      const ni = geometry.nodes.get(elem.nodeI);
      const nj = geometry.nodes.get(elem.nodeJ);
      if (!ni || !nj) return 0;
      const dz = (nj.z ?? 0) - (ni.z ?? 0);
      return Math.sqrt((nj.x - ni.x) ** 2 + (nj.y - ni.y) ** 2 + dz ** 2);
    },

    /** Get angle (radians) of element connected to node. If multiple, returns average.
     *  Angle is measured from positive X axis. 0 = horizontal right, PI/2 = up. */
    getElementAngleAtNode(nodeId: number, geometry: Pick<StructureModel, 'nodes' | 'elements'> = model): number {
      let sumAngle = 0;
      let count = 0;
      for (const elem of geometry.elements.values()) {
        if (elem.nodeI === nodeId || elem.nodeJ === nodeId) {
          const ni = geometry.nodes.get(elem.nodeI);
          const nj = geometry.nodes.get(elem.nodeJ);
          if (!ni || !nj) continue;
          // Angle from the node's perspective (pointing away from the node)
          let angle: number;
          if (elem.nodeI === nodeId) {
            angle = Math.atan2(nj.y - ni.y, nj.x - ni.x);
          } else {
            angle = Math.atan2(ni.y - nj.y, ni.x - nj.x);
          }
          sumAngle += angle;
          count++;
        }
      }
      return count > 0 ? sumAngle / count : 0;
    },
  };
}

/**
 * The existing case `ensureLoadCase` writes a planned case into, or none (it will be created): the
 * one named by id, else, for a case of a group of the plan's own, one of its type and group under
 * its name or a numbered one, else one of its type and name. Apart so the load plan's preview
 * finds the same cases apply will write into (`apply-load-plan.ts`). Loads reduced already
 * (`reduced`) are never found a case reduced by hand, by name: they would be reduced twice.
 */
export type PlannedCaseMatch = Pick<LoadCase, 'alternatives' | 'snowBasis' | 'group'> & {
  existingId?: number | null;
  own?: boolean;
  reduced?: boolean;
};

export function plannedCaseName(
  cases: ReadonlyArray<Pick<LoadCase, 'name' | 'type'>>, name: string, type: string, opts: PlannedCaseMatch,
): string {
  let fresh = name;
  for (let k = 2; (opts.own || opts.group !== undefined) && cases.some(c => c.type === type && c.name === fresh); k++) {
    fresh = `${name} (${k})`;
  }
  return fresh;
}

export function findPlannedCase<C extends Pick<LoadCase, 'id' | 'type' | 'name' | 'alternatives' | 'snowBasis' | 'group' | 'includes' | 'generated'> & { reduction?: unknown }>(
  cases: readonly C[], name: string | undefined, type: string, opts: PlannedCaseMatch = {},
): C | undefined {
  const open = (c: C) => c.type === type && c.snowBasis === opts.snowBasis
    && !c.generated && !(opts.reduced && c.reduction !== undefined) && !isCompositeCase(c);
  const explicit = opts.existingId != null
    ? cases.find(c => c.id === opts.existingId && open(c) && (opts.group === undefined || c.group === opts.group))
    : undefined;
  if (explicit || name === undefined) return explicit;
  const numbered = (n: string) => n === name || (n.startsWith(`${name} (`) && /^\(\d+\)$/.test(n.slice(name.length + 1)));
  return cases.find(c => open(c) && c.group === opts.group && (opts.own || opts.group !== undefined
    ? c.alternatives === opts.alternatives && numbered(c.name)
    : c.name === name));
}

function withAxisNamedCases(store: ReturnType<typeof createModelStore>) {
  const add = store.addLoadCase.bind(store), ensure = store.ensureLoadCase.bind(store);
  const mark = (id: number, axisNamed: boolean | undefined) => {
    const c = store.model.loadCases.find(c => c.id === id);
    if (globalAxes() && axisNamed && c && namesDirection(c.name)) c.axisNamed = true;
    return id;
  };
  return Object.assign(store, {
    markLoadCaseAxisNamed(id: number): void { mark(id, true); },
    addLoadCase(name: string, type: LoadCaseType = '', opts: Parameters<typeof store.addLoadCase>[2] & { axisNamed?: boolean } = {}): number {
      return mark(add(name, type, opts), opts.axisNamed);
    },
    ensureLoadCase(name: string, type: LoadCaseType, opts: Parameters<typeof store.ensureLoadCase>[2] & { axisNamed?: boolean } = {}): number {
      const found = findPlannedCase(store.model.loadCases, name, type, opts);
      const id = ensure(name, type, opts);
      return found ? id : mark(id, opts.axisNamed);
    },
  });
}

export const modelStore = withAxisNamedCases(createModelStore());
