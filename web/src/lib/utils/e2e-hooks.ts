/**
 * Browser-test hooks.
 *
 * TWO INDEPENDENT GATES, both required:
 *   1. BUILD-TIME  — `VITE_E2E=1`. `main.ts` only imports this module behind a
 *      statically-replaced `import.meta.env.VITE_E2E === '1'` check, so a normal
 *      `npm run build` drops the whole module from the bundle. The production
 *      artifact cannot expose these hooks even if a user appends `?e2e=1`.
 *   2. RUNTIME     — `?e2e=1` on the URL. An e2e-enabled build still exposes nothing
 *      until the flag is present.
 *
 * `window.__stabileo` is READ-ONLY: queries only, frozen, no state setters. The
 * operations a spec needs to drive (load an example, solve, switch tab, run a design
 * command) live on `window.__stabileoActions` and are exactly the operations the UI
 * buttons perform — there is no way to poke internal store state through either object.
 *
 * Why hooks rather than DOM scraping / timing:
 *  - `solverReady()` makes a stubbed WASM solver fail LOUDLY. Without it, a build
 *    where `src/lib/wasm/` was never generated falls back to the Vite stub
 *    (`solve_3d() => "{}"`), and every design assertion would pass vacuously.
 *  - `solveCount()` lets a spec assert "zero structural solves after a
 *    reinforcement-only edit" directly, instead of inferring it from timing.
 *  - the revision counters replace arbitrary waits with `expect.poll` on real state.
 *
 * Nothing here mutates app state except `loadExample` (the same call the
 * examples menu makes), `clearSelection` (the same call pressing Escape
 * makes) and the actions below, each the same operation a UI control performs. The bundle cost is trivial and the object is absent unless the
 * query flag is present, so production pages never expose it.
 */

import { setNonlinearSideBySide } from '../engine/solver-service';
import { aiTelemetry } from '../ai/telemetry';
import { openDeskAt } from '../pro/design-navigation';
import { viewportCanvas } from './viewport-canvas';
import { screenLabels } from '../three/label-declutter';
import { sceneHost } from '../viewport3d/scene-host.svelte';
import { discretizationStore } from '../store/discretization.svelte';
import { drawState } from '../store/draw-state.svelte';
import { projectWorld } from '../viewport3d/camera-probe';
import { projectNodeToScene } from '../geometry/coordinate-system';
import { to2D } from '../geometry/plane-projection';
import { shouldEmbedFlat2DModelIn3D } from '../engine/solver-service';
import { modelStore, verificationStore, uiStore, historyStore, resultsStore } from '../store';
import { stairEntries } from '../store/stairs-pt';
import { stairLinks, stairPlates } from '../store/stair-link';
import { readCamera } from '../viewport3d/camera-probe';
import { planCutCensus } from '../viewport3d/plan-cut';
import { verificationVisual } from '../three/selection-helpers';
import { detailingStore } from '../store/detailing.svelte';
import { detailingSheet } from '../store/detailing-sheet.svelte';
import { exportRecordStore } from '../store/export-record.svelte';
import { retouchedIn } from '../store/export-log';
import { renderDrawings } from '../engine/detailing/document-render';
import { rebarWorkspace } from '../store/rebar-workspace.svelte';
import { jointDesignStore } from '../store/joint-design.svelte';
import { designRunStore } from '../store/design-run.svelte';
import { isSolverReady } from '../engine/wasm-solver';
import { getStructuralSolveCount } from './solve-counter';
import { runGlobalSolve, type GlobalSolveOutcome } from '../engine/live-calc';
import { tourStore } from '../store/tour.svelte';
import {
  liveRebarSceneCensus, liveRebarSceneConflictAt, rebarSceneBuilds, type RebarSceneCensus,
} from '../three/rebar-scene';
import { sceneCacheStats } from '../engine/detailing/scene-cache';
import { openTimeline, type OpenPhase } from './open-timeline';
import { autosaveRevisions as storedAutosaveRevisions } from '../store/autosave-db';
import { autosaveFingerprint, clearAutosave, deserializeProject, loadAutosave, serializeProject, type DedalFile } from '../store/file';
import { parseCadDxf } from '../cad/parse';
import { laidExtent } from '../model/underlay';
import { layDxfTemplate } from '../pro/ai-building/dxf-template';
import { draftBuilding } from '../pro/ai-building/draft';
import { parsePlanBuildingSpec } from '../pro/ai-building/plan-spec';
import { lastAutosaveOutcome, requestAutosave } from '../store/autosave-service';
import { loadFixture } from '../templates/load-fixture';
import { currentResultProvenance, provenanceForExport, captureProvenanceToken } from '../store/result-provenance';
import { recheckStore } from '../store/recheck.svelte';
import { physicalPlates, plateLoadDefs, plateStatus } from '../store/physical-plates';
import { physicalGroups } from '../store/physical';
import { plateLoops } from '../model/physical/plate';
import { meshBeforeAnalysis } from '../store/mesh-policy.svelte';
import { frameOnGrid } from '../model/building/grid-frame';

import { response2D } from '../whatif/response';

export const E2E_QUERY_FLAG = 'e2e';

/** Build-time gate. Statically replaced by Vite, so the false branch is eliminated. */
export function e2eBuildEnabled(): boolean {
  return import.meta.env.VITE_E2E === '1';
}

/** Runtime gate: `?e2e=1` must also be present. */
export function e2eQueryEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get(E2E_QUERY_FLAG) === '1';
  } catch {
    return false;
  }
}

/** Both gates. */
export function e2eEnabled(): boolean {
  return e2eBuildEnabled() && e2eQueryEnabled();
}

export interface StabileoTestHooks {
  version: 1;
  solverReady(): boolean;
  aiTelemetry(): import('../ai/telemetry').SessionSummary;
  analysisRevision(): number;
  demandRevision(): number;
  providedRevision(): number;
  baselineRevision(): number;
  isBaselineStale(): boolean;
  solveCount(): number;
  /** The published mode shapes of the workspace on screen and the one each stepper points at. */
  eigenModes(): { frequencies: number[] | null; periods: number[] | null; loadFactors: number[] | null; modeIndex: number; bucklingIndex: number; diagram: string };
  /** The influence line on screen: what it is of and where it is read; null when none. */
  influenceLine(): { quantity: string; targetPosition?: number; targetElementId?: number; targetNodeId?: number } | null;
  /** The discretization store (`store/discretization.svelte.ts`): estimate status, whether it applies to what is on screen, study status. */
  discretizationState(): { estimate: string; reason: string | null; idle: string | null; applies: boolean; study: string; adaptive: string };
  modelVersion(): number;
  designRunId(): string | null;
  displayStatus(elementId: number): string;
  /** The member's verdict and its local status (`member-verdict.ts`). */
  memberVerdict(elementId: number): { status: string; local: string; holds: string[]; assumptions: string[] };
  /** What the verification overlay paints and writes for the member (`verificationVisual`). */
  verificationVisual(elementId: number): { color: number; label: string | null };
  displayRatio(elementId: number): number | null;
  outcome(elementId: number): string | null;
  hasCertificate(elementId: number): boolean;
  counts(): Record<string, number>;
  runCounts(): Record<string, number> | null;
  /**
   * The proposal a PROVISIONAL_BIAXIAL member carries, and the reason that qualifies it.
   *
   * Null for any member that is not a proposal — which is itself the assertion a spec makes
   * about the other 386. Every field a reader needs in order to triage the member is here:
   * WHICH axis nobody checked, how big its moment is in kN·m, what fraction of the primary
   * that is, and which combination governs it. A ratio alone cannot be triaged — 12 % between
   * 4,3 and 1,0 kN·m and 12 % between 430 and 100 kN·m are the same number and completely
   * different engineering situations — which is why the absolute values travel with it.
   */
  provisionalBasis(elementId: number): {
    method: string;
    designedAxis: string;
    uncheckedAxis: string;
    uncheckedShear: string;
    secondaryRatio: number;
    primaryMoment: number;
    secondaryMoment: number;
    secondaryCombo: string | null;
    reasonKeys: string[];
  } | null;
  selection(): number[];
  /**
   * What the REBAR WORKSPACE has selected, which is a different channel from `selection()`.
   *
   * `selection()` reads `uiStore.selectedElements` — the app's element selection, driven by the
   * 2-D viewport and the design table. This reads `rebarWorkspace.selection`, the single channel
   * the detailing list and the 3-D viewer share. Exposed so a test can assert that clicking a row
   * writes THAT channel and no parallel one: comparing this against the rows' `aria-selected` is
   * how "two independent representations of the same element" becomes checkable.
   */
  rebarSelection(): number[];
  /**
   * The selected NODE ids, sorted.
   *
   * `selection()` returns elements. A joint is a node, and the 3-D specs need to assert that the
   * joint highlighted in the scene is the one the list has — which is a statement about nodes.
   */
  selectedNodeIds(): number[];
  /** The node-marker radius the scene is drawing, metres. Null before the scene exists. */
  nodeMarkerRadius(): number | null;
  /**
   * How many meshes the selected joint contributes to the scene.
   *
   * A plate plus one cylinder per bolt. Zero means nothing was drawn — which for an undesigned
   * or incomplete joint is the correct answer, and is what the specs assert.
   */
  jointMeshCount(): number;
  /**
   * What the joint scene actually contains, or null when nothing is drawn.
   *
   * A count cannot tell a plate from a bolt, nor an ORIENTED plate from an axis-aligned one —
   * and that distinction is the whole of this block: with the plate drawn axis-aligned while its
   * bolts were placed in the member frame, four of six bolts on a real shed joint stood outside
   * the plate. `boltsInsidePlate` is that property, computed against the layout's own frame, so
   * an E2E on the real building asserts it instead of a fixture standing in for it.
   */
  jointScene(): unknown;
  /**
   * Whether node markers are DRAWN, and the render mode that decides it.
   *
   * `nodeMarkerRadius()` reports the radius, which in `sections` mode is now a pick target rather
   * than something on screen — so a radius alone can no longer answer «is a sphere covering the
   * joint?». This pair can.
   */
  nodeMarkersDrawn(): boolean;
  /** Objects under the plan view's level that its last pass hid or drew in halftone. */
  planCutCensus(): { hidden: number; ghost: number; overhead: number; supports: number };
  /** How the node markers are drawn now: 'points', 'spheres' or 'mesh' (`NodeMarkerStyle`). */
  nodeMarkerStyle(): string | null;
  /** Member diagrams the 3D scene holds right now (0 when none is drawn). */
  diagramMembers(): number;
  renderMode3D(): string;
  /**
   * Everything selected, by kind.
   *
   * `selection()` reports members alone, which is enough while a selection can
   * only BE members. It cannot answer whether a drag in Supports mode picked
   * up the supports it drew a rectangle around — the question that mattered
   * when three of the four filters silently selected nothing.
   */
  selectionByKind(): { nodes: number[]; elements: number[]; supports: number[]; loads: number[] };
  /** The physical plates: each one's mesh state and the shells it holds (`store/physical-plates.ts`). */
  plates(): Array<{ id: number; name: string; status: string; shells: number; loads: number; holes: number; curvedSides: number; minAngle: number | null }>;
  /** The physical members: kind, whether declared or read off the model, and the bars they hold. */
  physicalMembers(): Array<{ id: number; kind: string; provenance: string; elements: number[] }>;
  /** The plates selected whole, and the shells selected. */
  plateSelection(): { plates: number[]; shells: string[]; scope: string };
  /** How many local-axis triads the 3-D viewport draws now. */
  localAxesTriads(): number;
  /** Where a point of the model (scene coordinates) is on the screen, in page pixels. */
  worldScreenPos(x: number, y: number, z: number): { x: number; y: number } | null;
  /** Which kinds a drag is currently armed to pick up. */
  armedKinds(): string[];
  /** What the viewport is drawing — the walkthrough audit reads this. */
  diagramType(): string;
  /** Whether the workspace has results on screen (2D or 3D, as the mode reads them). */
  hasDrawnResults(): boolean;
  hasAnalysisResults(): boolean;
  /** The results on screen, case by case: the vertical reactions' sum and the point the load they balance acts at (from their moments about the origin); none solved, empty. */
  caseReactions(): Array<{ caseId: number; type: string; fz: number; x: number; y: number }>;
  /** The desk's stairs: name, live load, how each stands with the model, and how many plates it names. */
  deskStairs(): Array<{ name: string; live: number; link: string; plates: number }>;
  /** What the 2D viewport draws this frame: a diagram or not, whether it is the held picture, and its largest |M|. */
  screenFrame(): { drawn: boolean; held: boolean; diagram: string; maxMoment: number | null };
  /** The largest |M| of a fresh plane solve of the model as it is now, outside the stores. */
  freshMaxMoment(): number | null;
  verticalReaction3D(): number | null;
  verticalReaction2D(): number | null;
  /** The vertical reaction at each support of the solved plane model, from the leftmost to the rightmost. */
  supportReactions2D(): number[] | null;
  /** Whether the calculation counts the members' own weight, as the project is set now. */
  selfWeightOn(): boolean;
  /** Sets it, as the checkbox of the loads table does. */
  setSelfWeight(on: boolean): void;
  /**
   * What a click on the canvas would currently mean, and whether the viewport
   * has anything to answer it with.
   *
   * A walkthrough step that waits on a click failed only on CI, and neither a
   * screenshot nor the accessibility tree can show which precondition was
   * missing: the click is recorded as a station only when the mode is
   * `stress` AND there are results to read. Both are store fields no other
   * hook exposed, which left "the mode was disarmed" indistinguishable from
   * "the click missed the member".
   */
  viewportPick(): { selectMode: string; tool: string; hasResults: boolean; hasStressQuery: boolean };
  /**
   * The 3D camera, for tests about views and orbiting.
   *
   * Published by `Viewport3D` while it is mounted. Reading the axis gizmo
   * off a screenshot is how an afternoon disappears into guessing which way
   * "up" ended up; these are the numbers that decide it.
   */
  /** The 3D overlays a draft hides: node and member labels, lengths and load glyphs. */
  overlays3D(): { nodeLabels: boolean; elementLabels: boolean; lengths: boolean; loads: boolean };
  cameraState(): {
    up: [number, number, number];
    pos: [number, number, number];
    target: [number, number, number];
    /** Angle from the world up axis, in degrees. 0 is straight overhead. */
    polarDeg: number;
  } | null;
  /**
   * The guided step on screen, or null.
   *
   * Exposed for the walkthrough audit: checking that a step can reach what it
   * asks the reader to click means knowing which step it is and whether it
   * allows interaction, and neither is visible in the DOM. `armed`/`waits`/`met`
   * explain a hang — whether the advance was armed on entry, whether the step
   * waits on the reader at all, and whether its condition currently holds.
   */
  tourStep(): {
    id: string;
    target: string;
    allowInteraction: boolean;
    armed: boolean;
    waits: boolean;
    met: boolean | null;
  } | null;
  /** Which tool is armed, for the same reason. */
  currentTool(): string;
  /**
   * Where a node sits on screen, in CSS pixels.
   *
   * A test that draws has to click ON the nodes it just placed, and it cannot
   * reuse the coordinates it clicked: snapping moves a node to the nearest
   * grid intersection, which at a metre spacing is up to half a grid square
   * away from the pointer.
   */
  nodeScreenPos(id: number): { x: number; y: number } | null;
  /** The point loads on a member as stored: direction magnitude p, axial px, couple, angle and axes. */
  /** A member's end nodes. */
  elementEnds(elementId: number): { i: number; j: number } | null;
  /** The 2D static results' axial force N at the start of every member, ordered by member id; null before a solve. */
  memberAxialForces(): { id: number; n: number }[] | null;
  memberAxialForces3D(): { id: number; nStart: number; nEnd: number }[] | null;
  nodeDisplacement(id: number): { ux: number; uz: number } | null;
  pointLoadsOn(elementId: number): Array<{ p: number; px?: number; my?: number; angle?: number; isGlobal?: boolean }>;
  /** How many nodes and supports the model holds — what a delete must not touch. */
  /** Where the 3D viewport drew a load: the middle of its middle segment, in page coordinates. */
  loadScreenPos(id: number): { x: number; y: number } | null;
  /** A point on a plate load's fill, halfway from its first corner to its centre, on screen. */
  loadFaceScreenPos(id: number): { x: number; y: number } | null;
  /** The case new loads go to, and the load tables show. */
  activeLoadCaseId(): number;
  /** Whether the 3-D view draws the loads. */
  loadsShown(): boolean;
  /** The nodes the model rings while drawing: a member's first node, a plate's corners. */
  drawPicked(): number[];
  nodeCount(): number;
  /** Plates and quads in the model on screen. */
  shellCount(): number;
  supportCount(): number;
  reinforcement(elementId: number): unknown;
  rebarSummary(elementId: number): string;
  elementIds(): number[];
  /**
   * The model's geometry, for a spec that has to check WHERE something landed.
   *
   * `nodeCount` says how many there are and `nodeScreenPos` says where one is
   * on screen; neither answers "did the far edge of that flight actually
   * rise". A stair that came out flat passes every count assertion there was,
   * which is the whole reason a stair spec needs the position in model space.
   */
  nodeIds(): number[];
  /** A node's coordinates, m. */
  nodePosition(id: number): { x: number; y: number; z: number } | null;
  /** What a member states beyond its geometry: buckling factors and end releases. */
  memberStatement(id: number): { kStrong?: number; kWeak?: number; releaseI?: { my: boolean; mz: boolean }; releaseJ?: { my: boolean; mz: boolean } } | null;
  nodePos(id: number): { x: number; y: number; z: number } | null;
  /** The shells, and whether a quad carries curvature into the solve. */
  quadIds(): number[];
  quadCurved(id: number): boolean;
  /**
   * Everything the portable formats have to carry, as one count per kind.
   *
   * `nodeCount` and `elementIds` covered the two easy halves of a model. What a
   * share link or a `.ded` actually has to survive is the rest — the loads, the
   * cases, the combinations — and a format that dropped those still passed
   * every hook there was. One census, so a portability test asserts on the
   * whole model rather than on the parts that happen to be exposed.
   */
  modelCensus(): {
    nodes: number; elements: number; materials: number; sections: number;
    supports: number; loads: number; loadCases: number; combinations: number;
  };
  /**
   * The names of the sections in the model, e.g. `HEB 220`.
   *
   * Added so a spec can assert that the profile a selector hands back is the id the
   * generator stores — without it the only observable was the trigger's display text,
   * which says nothing about what landed in the model.
   */
  sectionNames(): string[];
  /** The elevation new nodes land on: the active level when working on the horizontal plane. */
  nodeCreateZ(): number;
  /**
   * One element's or support's stored data, or a project setting (`dynamics`), as JSON: what a
   * panel wrote to the model, which its own display may round or omit.
   */
  entityData(kind: 'element' | 'support' | 'section' | 'setting', key: number | string): unknown;
  /** The names of the load cases, in model order. */
  loadCaseNames(): string[];
  /** The model's load cases, every field. */
  loadCases(): Array<Record<string, unknown>>;
  /** The ids of the cases and the combinations with results, as published. */
  resultIds(): { cases: number[]; combos: number[] };
  orientationSuspectCount(): number;
  undoCount(): number;
  /** The load labels in the 3D scene, and how many of them are drawn. */
  loadLabels(): { total: number; visible: number };
  /** Non-background pixel count of the main canvas — a blank-render sanity check. */
  canvasInkRatio(): number;
  /** Project regulation settings, as persisted. Read-only. */
  codeSettings(): unknown;
  /** The model's analysis rules (`model.analysis`), as a plain copy; null when none. */
  analysisSettings(): unknown;
  /** The 3D distributed loads, as plain copies of their data. */
  distributedLoads3D(): Array<Record<string, unknown>>;
  /** Every load of the model, its type and its data. */
  allLoads(): Array<{ type: string; data: Record<string, unknown> }>;
  /**
   * The joint designs the project carries, as persisted — I-06.
   *
   * Read off `model.jointDesigns`, which is the field a `.ded` actually writes. A spec that
   * asserted the PANEL still showed bolts after an open would pass on a panel that had kept a
   * local copy; this reads the project.
   */
  jointDesigns(): unknown;
  /** Stored joints reconciliation refused for this model, with the reason — I-07. */
  jointObsolete(): Array<{ nodeId: number; reason: string }>;
  /** Node ids whose stored design applies to the model that is open now. */
  jointDesignedNodeIds(): number[];
  /** Verifier id on an element's certificate — carries the edition it was produced under. */
  certificateVerifierId(elementId: number): string | null;
  /** Coordinated detailing assemblies, as persisted. Read-only. */
  detailingAssemblies(): unknown;
  /** Bar-schedule totals for the selected assembly. */
  detailingSchedule(): unknown;
  /**
   * The current sheet as the drawing engine built it, before any renderer touched it.
   *
   * An OBSERVATION hook. The alternative is to assert on the SVG string, and a `<path d="M…">`
   * cannot answer which LAYER a polyline is on — which is the whole question for a sheet whose
   * concrete, steel and cover line are three layers with three meanings.
   */
  detailingSheet(): unknown;
  /**
   * The project's rótulo as PERSISTED, not as the panel renders it.
   *
   * An OBSERVATION hook, and the distinction is the point: the field is a project decision that
   * has to survive being reopened, and reading it back off the input that wrote it would assert
   * only that the DOM kept a value.
   */
  detailingTitleBlock(): unknown;
  /** The emission records as PERSISTED. An OBSERVATION hook. */
  exportRecords(): unknown;
  /**
   * The drawing set's DXF, rendered from the current document.
   *
   * An OBSERVATION hook, and the only route a test has to what the sheet actually carries: the
   * export hands a blob to the browser and loses sight of it — which is the first entry in
   * `EXPORT_CANNOT_ASSERT`. Returns null when there is nothing coordinated to draw.
   */
  detailingDxf(): string | null;
  /**
   * How many times the 3-D viewport has BUILT its tube geometry.
   *
   * The property the viewport benchmark asserts, rather than infers from a stopwatch: a layer
   * switch, a selection, an isolate or an opacity change must not move this number. A timing can
   * always be explained away as a busy runner; a counter that went up cannot.
   */
  rebarSceneBuilds(): number;
  /**
   * What the 3-D workspace is actually DRAWING, per family. Null when none is open.
   *
   * The counterpart of the on-screen tally, and deliberately a different observable. The tally
   * is derived in Svelte from the filter; this is read off the meshes. Every layer switch in the
   * rail once stopped reaching the meshes at all — the store changed, the filter recomputed, the
   * tally updated, the scene did not — and the whole suite stayed green because nothing could
   * see this side of the line.
   */
  rebarSceneCensus(): RebarSceneCensus | null;
  /**
   * Canvases in the page, of any kind. A layer switch must not add one.
   *
   * Every canvas, not only the WebGL ones: the 2-D viewport has one too, and a hook that
   * counted a subset would report "nothing added" about the half it was not looking at.
   */
  canvasCount(): number;
  /** Scene-projection cache hits and misses. A toggle must not produce a miss. */
  sceneCacheStats(): { hits: number; misses: number };
  /**
   * Milliseconds from the "3-D" click to the end of each phase of the last open.
   *
   * The benchmark reports this as a table. Attributing an open from the outside guessed wrong
   * twice — see `open-timeline.ts`.
   */
  openTimeline(): Partial<Record<OpenPhase, number>>;
  /**
   * Every autosave revision currently stored, newest first.
   *
   * The autosave moved to IndexedDB, which a spec cannot read the way it read a
   * `localStorage` string. These three hooks are how a journey asserts the property that
   * matters — that what is STORED after a design run contains the design — without reaching
   * into the database's private layout.
   */
  autosaveRevisions(): Promise<Array<{ revision: number; timestamp: string; status: string }>>;
  /** The model on the canvas as a project file, as JSON text. It is what File → Save writes but while an AI draft waits: see `savedProject`. */
  serializeProject(): string;
  /** The project as File → Save, the autosave and the cloud copy write it: while an AI draft waits, the model accepted before it. */
  savedProject(): string;
  /** A DXF laid as a template at the origin (`pro/ai-building/dxf-template.ts`): the unit it was read in, its extent in metres. */
  loadDxfTemplate(text: string, name: string): { unit: string; extent: { x0: number; y0: number; x1: number; y1: number } | null } | null;
  /** A building by coordinates on the template, as Stabileo AI's `create_building_on_plan` places it: what was placed and refused. */
  applyPlanBuilding(input: unknown): Record<string, unknown>;
  /** The family census of the newest readable stored project, plus how it was read. */
  autosaveStored(): Promise<{
    revision: number | null;
    fingerprint: Record<string, number>;
    backend: string;
    rejected: number;
    unfinishedRevision: number | null;
  }>;
  /** The last write attempt: what triggered it, whether it landed, and on which backend. */
  autosaveOutcome(): unknown;
  /** The provenance record of the results on screen (`store/result-provenance.ts`). */
  resultProvenance(): unknown;
  /** The record as an export writes it: engine hashes awaited, bound to the state (`provenanceForExport`). */
  exportProvenance(): Promise<unknown>;
  /** The re-check state: notice up, results stale, the registered changes listed. */
  recheck(): { noticeOpen: boolean; pending: boolean; stale: boolean; changes: string[]; solvedVersion: number | null; stampVersion: number | null };
}

/**
 * Actions a spec may drive. Ordinary actions use the same operations as UI controls;
 * explicitly documented fixture mutators also exercise hard-to-reproduce states.
 */
export interface StabileoTestActions {
  /** For measurements: how many nonlinear combinations are solved side by side. */
  setNonlinearSideBySide(n: number): void;
  /** Test-only fault injection: append a runtime warning to already solved results. */
  seedKnownIssueWarning(): void;
  seedSelfCheckWarning(count?: number, cases?: number): void;
  loadExample(name: string, source?: 'publishedGallery'): Promise<void>;
  tieNodes(masterNode: number, slaveNode: number, dofs: number[]): void;
  /** Move a node, as editing its coordinates in the node table does: an undo step, then the move. */
  moveNode(id: number, x: number, y: number, z: number): void;
  /**
   * Load a model given as an example's JSON (`templates/load-fixture.ts`), as an example loads:
   * for a spec that builds its own model, a large one to time the tables, say.
   */
  loadModelData(json: Record<string, unknown>): void;
  /** Open a tab of PRO's panel by its id, as its command does. */
  openProTab(tab: string): void;
  /**
   * Open a project from its `.ded` JSON, exactly as File → Open does (`deserializeProject`):
   * validated, migrated, results cleared. Lets a spec load a model that is not one of the
   * examples. Returns false when the file is refused, as the open dialog would refuse it.
   */
  loadProject(file: DedalFile | Record<string, unknown>): boolean;
  /**
   * Turn members about their own axis by `degrees`, as the section rotation field does.
   * The flagship building's provisional-biaxial specs turn five beams so that some bend about
   * both axes for a real reason (see `ROLLED_BEAMS` in `e2e/fixtures.ts`).
   */
  turnElements(ids: number[], degrees: number): void;
  /** Remove every support at these nodes in one undo step; returns how many were removed. */
  releaseNodes(nodeIds: number[]): number;
  /** Columns, beams and, asked for, slabs placed between the grid's axes, as code builds a frame from its axes (`model/building/grid-frame.ts`). Returns how many elements each placement made. */
  frameOnGrid(o?: { columns?: boolean; beams?: boolean; slabs?: boolean; levelTo?: string }): number[];
  /** Reset the selection between gestures — the position, not the subject. */
  clearSelection(): void;
  /** Runs the same global solve the toolbar button triggers. */
  solve(): Promise<GlobalSolveOutcome>;
  /**
   * Solve the base case on the MAIN THREAD (`modelStore.solve3D`/`solve`) and publish it as a
   * solve does; returns the published results' provenance hash. With `solve()` (the worker pool
   * in PRO) it is how a spec checks that the thread does not change a single bit.
   */
  solveOnMainThread(): string | null;
  /** Activate the RC Design tab (the table only exists while it is selected). */
  openDesignTab(): void;
  seedDetailing(assemblies: unknown): void;
  selectAssembly(id: string): void;
  reviewAssembly(record: unknown): boolean;
  /**
   * Select the conflict drawn in a marker slot, as clicking that marker would.
   *
   * A TEST MUTATOR, and the only route to `ConflictInspector` that a test has: the panel renders
   * from `selection.conflict`, which is set by clicking a marker in the WebGL scene — raycast
   * against the canvas, at a screen position no test can compute reliably.
   *
   * Returns false when the slot draws nothing, so a caller can tell "no conflict there" from
   * "selected one".
   */
  selectConflict(slot?: number): boolean;
  /**
   * Resize a section, as the sections table would.
   *
   * A TEST MUTATOR. It exists because no fixture in the tree produces a REFUSED member: all three
   * RC examples design to `VERIFIED` or `PROVISIONAL_BIAXIAL`, and there is no UI route to a
   * section's dimensions — `ProSectionsTab` and `SectionChanger` carry no `data-testid` between
   * them, and `BatchEditDialog` edits reinforcement.
   *
   * It changes a dimension and nothing else. The refusal that follows is the real engine's, on a
   * section that genuinely cannot carry its demand — not a state written into a store.
   */
  updateSection(id: number, data: unknown): void;
  updateLoad(id: number, data: Record<string, unknown>): boolean;
  setLiveCalc(enabled: boolean): void;
  /**
   * One combination adding every load case at `factor` (1,0 by default), as the combinations table would.
   *
   * A TEST MUTATOR. The steel examples carry load cases and no combination, and the one example
   * that carries combinations is concrete; the code checks read solved combinations only.
   */
  combineCases(name: string, factor?: number): number;
  setLiveCalc(enabled: boolean): void;
  setReactionView(enabled: boolean): void;
  reactionsShown(): boolean;
  holdScreen(): void;
  releaseScreen(): void;
  showWorkspace(mode: '2d' | '3d'): void;
  /** Select these members, in this order, as clicking them one after another would. */
  selectElements(ids: number[]): void;
  selectLoad(id: number): void;
  /** Select these nodes, in this order, as clicking them one after another would. */
  selectNodes(ids: number[]): void;
  /** Open the viewport's context menu on a member, as a right click on it would. */
  openContextMenu(elementId: number): void;
  /** Open the viewport's context menu on a node, as a right click on it would. */
  openNodeContextMenu(nodeId: number): void;
  /** Select shells by key, `q12` for a quad and `p3` for a plate; empty: every shell. */
  selectShells(keys: string[]): void;
  toggleBarLock(barId: string): void;
  computeDemands(): unknown;
  codeCheck(): unknown;
  autoDesign(ids: number[]): unknown;
  designAll(): unknown;
  cancel(): void;
  /** The same save the 30 s timer and every post-design hook ask for. */
  autosaveNow(): Promise<unknown>;
  /** The same clear the restore banner's Descartar button performs. */
  autosaveDiscard(): Promise<void>;
  /** "Mesh before analysis" (`store/mesh-policy.svelte.ts`), as its checkbox sets it. */
  setMeshBeforeAnalysis(on: boolean): void;
}

function rebarSummary(elementId: number): string {
  const r = modelStore.elements.get(elementId)?.reinforcement;
  if (!r) return 'none';
  const reg = r.regions;
  const parts: string[] = [];
  if (reg?.bottomSpan) parts.push(`b${reg.bottomSpan.count}x${reg.bottomSpan.diameter}`);
  if (reg?.topStart) parts.push(`ts${reg.topStart.count}x${reg.topStart.diameter}`);
  if (reg?.topEnd) parts.push(`te${reg.topEnd.count}x${reg.topEnd.diameter}`);
  if (reg?.stirrupsSupport) parts.push(`ss${reg.stirrupsSupport.diameter}@${reg.stirrupsSupport.spacing}`);
  if (reg?.stirrupsSpan) parts.push(`sp${reg.stirrupsSpan.diameter}@${reg.stirrupsSpan.spacing}`);
  if (r.column) parts.push(`c${4 + r.column.nBottom + r.column.nTop + r.column.nLeft + r.column.nRight}x${r.column.cornerDia}`);
  if (r.stirrups) parts.push(`t${r.stirrups.diameter}@${r.stirrups.spacing}`);
  return parts.join('|') || 'empty';
}

function canvasInkRatio(): number {
  const canvas = document.querySelector('canvas');
  if (!(canvas instanceof HTMLCanvasElement)) return 0;
  // WebGL canvases need preserveDrawingBuffer to read back reliably; fall back to a
  // dimension check so the hook degrades to "is a canvas present and sized".
  try {
    const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true })
      ?? canvas.getContext('webgl', { preserveDrawingBuffer: true });
    if (gl) {
      const w = Math.min(canvas.width, 320);
      const h = Math.min(canvas.height, 200);
      if (w === 0 || h === 0) return 0;
      const px = new Uint8Array(w * h * 4);
      (gl as WebGLRenderingContext).readPixels(0, 0, w, h, 0x1908 /* RGBA */, 0x1401 /* UNSIGNED_BYTE */, px);
      let ink = 0;
      for (let i = 0; i < px.length; i += 4) {
        if (px[i] > 12 || px[i + 1] > 12 || px[i + 2] > 12) ink++;
      }
      return ink / (w * h);
    }
  } catch { /* fall through */ }
  return canvas.width > 0 && canvas.height > 0 ? 1 : 0;
}

export function installE2EHooks(): void {
  if (!e2eEnabled()) return;
  const hooks: StabileoTestHooks = {
    version: 1,
    solverReady: () => isSolverReady(),
    aiTelemetry: () => aiTelemetry.summary(),
    eigenModes: () => {
      const space = uiStore.is3DWorkspace;
      const modal = space ? resultsStore.modalResult3D : resultsStore.modalResult;
      const buckling = space ? resultsStore.bucklingResult3D : resultsStore.bucklingResult;
      return {
        frequencies: modal ? modal.modes.map((m) => m.frequency) : null,
        periods: modal ? modal.modes.map((m) => m.period) : null,
        loadFactors: buckling ? buckling.modes.map((m) => m.loadFactor) : null,
        modeIndex: resultsStore.activeModeIndex,
        bucklingIndex: resultsStore.activeBucklingMode,
        diagram: resultsStore.diagramType,
      };
    },
    analysisRevision: () => verificationStore.analysisRevision,
    demandRevision: () => verificationStore.demandRevision,
    providedRevision: () => verificationStore.providedRevision,
    baselineRevision: () => verificationStore.baselineRevision,
    isBaselineStale: () => verificationStore.isBaselineStale,
    solveCount: () => getStructuralSolveCount(),
    influenceLine: () => {
      const il = resultsStore.influenceLine;
      return il ? { quantity: il.quantity, targetPosition: il.targetPosition, targetElementId: il.targetElementId, targetNodeId: il.targetNodeId } : null;
    },
    discretizationState: () => {
      const e = discretizationStore.estimate, st = discretizationStore.study, ad = discretizationStore.adaptive;
      return {
        estimate: e.status,
        adaptive: ad.status,
        reason: e.status === 'failed' ? e.reason : st.status === 'failed' ? st.reason : ad.status === 'failed' ? ad.reason : null,
        idle: discretizationStore.idleReason,
        applies: discretizationStore.applies(),
        study: st.status,
      };
    },
    modelVersion: () => modelStore.modelVersion,
    designRunId: () => {
      const s = verificationStore.runSummary;
      return s ? `${s.codeId}:${s.total}:${s.verified}:${s.wallMs.toFixed(0)}` : null;
    },
    displayStatus: (id) => verificationStore.getDisplayStatus(id),
    memberVerdict: (id) => {
      const v = verificationStore.memberVerdict(id);
      return { status: v.status, local: v.local, holds: v.holds.map((h) => h.kind), assumptions: v.assumptions.map((a) => a.key) };
    },
    verificationVisual: (id) => {
      const v = verificationStore.memberVerdict(id);
      const x = verificationVisual({ status: v.status, local: v.local, ratio: verificationStore.getDisplayRatio(id) });
      return { color: x.color, label: x.label?.text ?? null };
    },
    displayRatio: (id) => verificationStore.getDisplayRatio(id),
    outcome: (id) => verificationStore.outcomeFor(id)?.outcome ?? null,
    hasCertificate: (id) => !!verificationStore.outcomeFor(id)?.certificate,
    counts: () => ({ ...verificationStore.providedSummary }),
    runCounts: () => {
      const s = verificationStore.runSummary;
      if (!s) return null;
      return {
        total: s.total, verified: s.verified, sectionInadequate: s.sectionInadequate,
        demandUnavailable: s.demandUnavailable, searchExhausted: s.searchExhausted,
        unsupported: s.unsupported,
        /**
         * The proposals, counted apart from everything else.
         *
         * It was missing here while the summary carried it, so a browser spec had no way to
         * see the outcome that replaced UNSUPPORTED for these members and went on asserting
         * the count that used to hold. A hook that omits a bucket makes the bucket invisible
         * rather than absent.
         */
        provisionalBiaxial: s.provisionalBiaxial,
        provisionalRetained: s.provisionalRetained,
        notReached: s.notReached, aborted: s.aborted ? 1 : 0,
      };
    },
    provisionalBasis: (id: number) => {
      const o = verificationStore.outcomeFor(id);
      const b = o?.provisionalBasis;
      if (!b) return null;
      return {
        method: b.method,
        designedAxis: b.designedAxis,
        uncheckedAxis: b.uncheckedAxis,
        uncheckedShear: b.uncheckedShear,
        secondaryRatio: b.secondaryRatio,
        primaryMoment: b.primaryMoment,
        secondaryMoment: b.secondaryMoment,
        secondaryCombo: b.secondaryCombo,
        reasonKeys: (o?.reasons ?? []).map((r) => r.key),
      };
    },
    selection: () => [...uiStore.selectedElements].sort((a, b) => a - b),
    rebarSelection: () =>
      [...(rebarWorkspace.selection?.elementIds ?? [])].sort((a, b) => a - b),
    selectedNodeIds: () => [...uiStore.selectedNodes].sort((a, b) => a - b),
    /*
     * Published by `Viewport3D` when it resizes the markers. Null rather than a default, so a
     * spec can tell "the scene has not drawn yet" from "the radius is small".
     */
    nodeMarkerRadius: () =>
      (window as unknown as { __nodeRadius?: number }).__nodeRadius ?? null,
    jointMeshCount: () =>
      (window as unknown as { __jointMeshCount?: number }).__jointMeshCount ?? 0,
    jointScene: () => (window as unknown as { __jointScene?: unknown }).__jointScene ?? null,
    diagramMembers: () => (window as unknown as { __diagramMembers?: number }).__diagramMembers ?? 0,
    nodeMarkersDrawn: () =>
      (window as unknown as { __nodeMarkersDrawn?: boolean }).__nodeMarkersDrawn ?? true,
    nodeMarkerStyle: () => (window as unknown as { __nodeMarkerStyle?: string }).__nodeMarkerStyle ?? null,
    renderMode3D: () => String(uiStore.renderMode3D),
    armedKinds: () => [...uiStore.selectKinds].sort(),
    diagramType: () => String(resultsStore.diagramType),
    /** Whether the workspace has results on screen (2D or 3D, as the mode reads them). */
    hasDrawnResults: () => viewportCanvas()?.dataset.paintedResults === 'true',
    hasAnalysisResults: () => (uiStore.is3DWorkspace ? resultsStore.results3D : resultsStore.results) !== null,
    caseReactions: () => [...resultsStore.perCase3D].map(([caseId, r]) => {
      let fz = 0, mx = 0, my = 0;
      for (const x of r.reactions) {
        const n = modelStore.nodes.get(x.nodeId);
        if (!n) continue;
        const z = n.z ?? 0;
        fz += x.fz; mx += n.y * x.fz - z * x.fy + x.mx; my += z * x.fx - n.x * x.fz + x.my;
      }
      return { caseId, type: modelStore.model.loadCases.find((c) => c.id === caseId)?.type ?? '', fz, x: fz ? -my / fz : NaN, y: fz ? mx / fz : NaN };
    }),
    deskStairs: () => { const links = stairLinks(); return stairEntries().map((e) => ({ name: e.name, live: e.live, link: links.get(e.id) ?? 'free', plates: stairPlates(e).length })); },
    screenFrame: () => {
      const canvas = document.querySelector<HTMLCanvasElement>('.viewport2d-wrapper canvas[data-painted-diagram]');
      const diagram = canvas?.dataset.paintedDiagram ?? 'none';
      return { drawn: diagram !== 'none', held: canvas?.dataset.paintedHeld === 'true', diagram,
        maxMoment: diagram === 'moment' ? Number(canvas?.dataset.paintedPeak) : null };
    },
    freshMaxMoment: () => {
      const r = modelStore.solve(uiStore.includeSelfWeight, uiStore.drawPlane2D);
      return r && typeof r !== 'string' ? response2D(r, { members: [...modelStore.elements.keys()], nodes: [...modelStore.nodes.keys()], supports: [...modelStore.supports.values()].map(s => s.nodeId) }).moment : null;
    },
    verticalReaction3D: () => resultsStore.results3D?.reactions.reduce((sum, reaction) => sum + reaction.fz, 0) ?? null,
    verticalReaction2D: () => resultsStore.results?.reactions.reduce((sum, reaction) => sum + reaction.rz, 0) ?? null,
    supportReactions2D: () => {
      const across = (nodeId: number) => { const n = modelStore.nodes.get(nodeId)!; return to2D(uiStore.drawPlane2D, n.x, n.y, n.z ?? 0).x; };
      return resultsStore.results ? [...resultsStore.results.reactions].sort((a, b) => across(a.nodeId) - across(b.nodeId)).map((r) => r.rz) : null;
    },
    selfWeightOn: () => uiStore.includeSelfWeight,
    setSelfWeight: (on) => { uiStore.includeSelfWeight = on; },
    cameraState: () => readCamera(),
    overlays3D: () => ({ nodeLabels: uiStore.showNodeLabels3D, elementLabels: uiStore.showElementLabels3D, lengths: uiStore.showLengths3D, loads: uiStore.showLoads3D }),
    planCutCensus: () => planCutCensus(),

    viewportPick: () => ({
      selectMode: String(uiStore.selectMode),
      tool: String(uiStore.currentTool),
      hasResults: resultsStore.results !== null,
      hasStressQuery: resultsStore.stressQuery !== null,
    }),
    tourStep: () => {
      const st = tourStore.currentStep;
      return st ? {
        id: st.id, target: st.target, allowInteraction: !!st.allowInteraction,
        armed: tourStore.armedForTest,
        waits: !!st.waitFor, met: st.waitFor ? !!st.waitFor() : null,
      } : null;
    },
    currentTool: () => String(uiStore.currentTool),
    memberAxialForces: () =>
      resultsStore.results ? resultsStore.results.elementForces.map((f) => ({ id: f.elementId, n: f.nStart })).sort((a, b) => a.id - b.id) : null,
    memberAxialForces3D: () =>
      resultsStore.results3D ? resultsStore.results3D.elementForces.map((f) => ({ id: f.elementId, nStart: f.nStart, nEnd: f.nEnd })).sort((a, b) => a.id - b.id) : null,
    nodeDisplacement: (id: number) => {
      const d = resultsStore.results?.displacements.find((x) => x.nodeId === id);
      return d ? { ux: d.ux, uz: d.uz } : null;
    },
    elementEnds: (elementId: number) => {
      const e = modelStore.elements.get(elementId);
      return e ? { i: e.nodeI, j: e.nodeJ } : null;
    },
    pointLoadsOn: (elementId: number) => modelStore.loads
      .filter((l) => l.type === 'pointOnElement' && (l.data as { elementId: number }).elementId === elementId)
      .map((l) => {
        const d = l.data as { p: number; px?: number; my?: number; angle?: number; isGlobal?: boolean };
        return { p: d.p, px: d.px, my: d.my, angle: d.angle, isGlobal: d.isGlobal };
      }),
    nodeScreenPos: (id: number) => {
      const n = modelStore.nodes.get(id);
      if (!n) return null;
      /*
       * The 3-D camera answers first, when there is one.
       *
       * `worldToScreen` is the 2D canvas transform. In 2D it is exactly
       * right; in 3D it returns a confident number that has nothing to do
       * with where the node is on screen, so a test that clicks "the node"
       * clicks empty space and concludes the tool is broken. That is a
       * fabricated failure, and a fabricated PASS is available the same way.
       */
      /*
       * Through the SAME transform the scene draws with.
       *
       * A model the application decides to embed flat in 3D is drawn at
       * (x, 0, y), not at its raw coordinates — so projecting the raw ones
       * reports a point the node is not at, and a test clicking "the node"
       * clicks empty space. That is how a working member tool looked broken:
       * the ray missed by the distance between two coordinate systems.
       */
      const scene = projectNodeToScene(n as never, shouldEmbedFlat2DModelIn3D({
        nodes: modelStore.nodes,
        elements: modelStore.elements,
        supports: modelStore.supports,
        loads: modelStore.model.loads,
        materials: modelStore.materials,
        sections: modelStore.sections,
        plates: modelStore.plates,
        quads: modelStore.quads,
      } as never));
      const projected = projectWorld(scene.x, scene.y, scene.z);
      if (projected) return projected;
      const canvas = viewportCanvas();
      if (!canvas) return null;
      const p = uiStore.worldToScreen(n.x, (n as { z?: number }).z ?? n.y);
      const r = canvas.getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    },
    loadScreenPos: (id: number) => {
      const f = (window as unknown as { __loadFootprints?: Map<number, number[]> }).__loadFootprints?.get(id);
      if (!f || f.length < 6) return null;
      const k = 6 * Math.floor(f.length / 12);
      return projectWorld((f[k]! + f[k + 3]!) / 2, (f[k + 1]! + f[k + 4]!) / 2, (f[k + 2]! + f[k + 5]!) / 2);
    },
    activeLoadCaseId: () => uiStore.activeLoadCaseId,
    loadsShown: () => uiStore.showLoads3D,
    loadFaceScreenPos: (id: number) => {
      const f = (window as unknown as { __loadAreas?: Map<number, number[][]> }).__loadAreas?.get(id)?.[0];
      if (!f || f.length < 9) return null;
      const n = f.length / 3;
      const c = [0, 1, 2].map((k) => f.filter((_, i) => i % 3 === k).reduce((s, v) => s + v, 0) / n);
      return projectWorld((f[0]! + c[0]!) / 2, (f[1]! + c[1]!) / 2, (f[2]! + c[2]!) / 2);
    },
    drawPicked: () => (drawState.memberStart !== null && uiStore.currentTool === 'element'
      ? [drawState.memberStart] : [...uiStore.shellNodePick.picked]),
    nodeCount: () => modelStore.nodes.size,
    shellCount: () => modelStore.plates.size + modelStore.quads.size,
    supportCount: () => modelStore.supports.size,
    plates: () => physicalPlates().map((p) => ({
      id: p.id, name: p.name, status: plateStatus(p.id),
      shells: (p.group.members.quads?.length ?? 0) + (p.group.members.plates?.length ?? 0),
      loads: plateLoadDefs(p.id).length,
      holes: plateLoops(p.group).holes.length, curvedSides: (p.surface.arcMids ?? []).length,
      minAngle: p.surface.meshed && !p.surface.meshed.original ? p.surface.meshed.quality.minAngle : null,
    })),
    physicalMembers: () => physicalGroups().map((g) => ({ id: g.id, kind: g.physical.kind, provenance: g.physical.provenance, elements: [...(g.members.elements ?? [])] })),
    worldScreenPos: (x: number, y: number, z: number) => projectWorld(x, y, z),
    localAxesTriads: () => (window as unknown as { __localAxesTriads?: number }).__localAxesTriads ?? 0,
    plateSelection: () => ({ plates: [...uiStore.selectedPlates].sort((a, b) => a - b), shells: [...uiStore.selectedShells].sort(), scope: uiStore.shellPickScope }),
    selectionByKind: () => {
      const sorted = (s: Iterable<number>) => [...s].sort((a, b) => a - b);
      return {
        nodes: sorted(uiStore.selectedNodes),
        elements: sorted(uiStore.selectedElements),
        supports: sorted(uiStore.selectedSupports),
        loads: sorted(uiStore.selectedLoads),
      };
    },
    reinforcement: (id) => modelStore.elements.get(id)?.reinforcement ?? null,
    rebarSummary,
    elementIds: () => [...modelStore.elements.keys()].sort((a, b) => a - b),
    nodeIds: () => [...modelStore.nodes.keys()].sort((a, b) => a - b),
    memberStatement: (id: number) => {
      const e = modelStore.elements.get(id);
      if (!e) return null;
      return { ...(e.kStrong !== undefined ? { kStrong: e.kStrong } : {}), ...(e.kWeak !== undefined ? { kWeak: e.kWeak } : {}),
        ...(e.releaseI ? { releaseI: { my: e.releaseI.my, mz: e.releaseI.mz } } : {}), ...(e.releaseJ ? { releaseJ: { my: e.releaseJ.my, mz: e.releaseJ.mz } } : {}) };
    },
    nodePosition: (id: number) => { const n = modelStore.nodes.get(id); return n ? { x: n.x, y: n.y, z: n.z ?? 0 } : null; },
    nodePos: (id: number) => {
      const n = modelStore.nodes.get(id);
      return n ? { x: n.x, y: n.y ?? 0, z: (n as { z?: number }).z ?? 0 } : null;
    },
    quadIds: () => [...modelStore.model.quads.keys()].sort((a, b) => a - b),
    quadCurved: (id: number) => !!modelStore.model.quads.get(id)?.curved,
    nodeCreateZ: () => uiStore.nodeCreateZ,
    entityData: (kind: 'element' | 'support' | 'section' | 'setting', key: number | string) => {
      const v = kind === 'element' ? modelStore.elements.get(Number(key))
        : kind === 'support' ? modelStore.supports.get(Number(key))
        : kind === 'section' ? modelStore.sections.get(Number(key))
        : (modelStore.snapshot() as unknown as Record<string, unknown>)[String(key)];
      return v === undefined ? null : JSON.parse(JSON.stringify(v));
    },
    modelCensus: () => {
      const s = modelStore.snapshot();
      return {
        nodes: s.nodes?.length ?? 0,
        elements: s.elements?.length ?? 0,
        materials: s.materials?.length ?? 0,
        sections: s.sections?.length ?? 0,
        supports: s.supports?.length ?? 0,
        loads: s.loads?.length ?? 0,
        loadCases: s.loadCases?.length ?? 0,
        combinations: s.combinations?.length ?? 0,
      };
    },
    sectionNames: () => [...modelStore.sections.values()].map((s) => s.name),
    loadCaseNames: () => modelStore.model.loadCases.map((c) => c.name),
    loadCases: () => JSON.parse(JSON.stringify(modelStore.model.loadCases)),
    resultIds: () => ({ cases: [...resultsStore.perCase3D.keys()], combos: [...resultsStore.perCombo3D.keys()] }),
    orientationSuspectCount: () => verificationStore.orientationSuspectCount,
    undoCount: () => historyStore.undoCount,
    loadLabels: () => screenLabels(sceneHost.current?.scene.getObjectByName('loads')),
    canvasInkRatio,
    codeSettings: () => JSON.parse(JSON.stringify(modelStore.model.codeSettings ?? null)),
    analysisSettings: () => JSON.parse(JSON.stringify(modelStore.analysis ?? null)),
    allLoads: () => JSON.parse(JSON.stringify(modelStore.loads)),
    distributedLoads3D: () => modelStore.loads
      .filter((l) => l.type === 'distributed3d')
      .map((l) => JSON.parse(JSON.stringify(l.data)) as Record<string, unknown>),
    jointDesigns: () => JSON.parse(JSON.stringify(modelStore.model.jointDesigns ?? null)),
    jointObsolete: () => jointDesignStore.obsolete.map((o) => ({ ...o })),
    jointDesignedNodeIds: () => [...jointDesignStore.designedNodeIds],
    certificateVerifierId: (id: number) =>
      verificationStore.outcomeFor(id)?.certificate?.verifierId ?? null,
    detailingAssemblies: () =>
      JSON.parse(JSON.stringify(modelStore.model.detailing?.assemblies ?? [])),
    detailingSchedule: () => JSON.parse(JSON.stringify(detailingStore.schedule ?? null)),
    detailingSheet: () => JSON.parse(JSON.stringify(detailingSheet.sheet ?? null)),
    detailingTitleBlock: () =>
      JSON.parse(JSON.stringify(modelStore.model.detailing?.titleBlock ?? null)),
    exportRecords: () => JSON.parse(JSON.stringify(exportRecordStore.exports)),
    detailingDxf: () => {
      const doc = detailingStore.buildDocument({ author: 'e2e', at: new Date().toISOString() });
      if (!doc) return null;
      return renderDrawings(doc, {
        locale: 'es', projectName: 'e2e', retouched: retouchedIn(doc),
      }).dxf;
    },
    rebarSceneBuilds,
    rebarSceneCensus: liveRebarSceneCensus,
    canvasCount: () => document.querySelectorAll('canvas').length,
    sceneCacheStats,
    openTimeline,
    serializeProject: () => serializeProject('canvas'),
    savedProject: () => serializeProject(),
    loadDxfTemplate: (text: string, name: string) => {
      const laid = layDxfTemplate(parseCadDxf(text, name), name);
      return laid ? { unit: laid.unit, extent: laidExtent([laid.underlay]) } : null;
    },
    applyPlanBuilding: (input: unknown) => ({ ...draftBuilding(parsePlanBuildingSpec(input)) }),
    autosaveRevisions: async () => (await storedAutosaveRevisions())
      .map(({ revision, timestamp, status }) => ({ revision, timestamp, status })),
    autosaveStored: async () => {
      const read = await loadAutosave();
      return {
        revision: read.revision,
        fingerprint: autosaveFingerprint(read.value),
        backend: read.backend,
        rejected: read.rejected.length,
        unfinishedRevision: read.unfinishedRevision,
      };
    },
    autosaveOutcome: () => JSON.parse(JSON.stringify(lastAutosaveOutcome())),
    resultProvenance: () => JSON.parse(JSON.stringify(currentResultProvenance())),
    exportProvenance: async () => JSON.parse(JSON.stringify(await provenanceForExport(captureProvenanceToken()))),
    recheck: () => ({
      noticeOpen: recheckStore.noticeOpen,
      pending: recheckStore.pending,
      stale: recheckStore.stale,
      changes: recheckStore.assessment?.changes.map((c) => c.id) ?? [],
      solvedVersion: recheckStore.assessment?.solvedVersion ?? null,
      stampVersion: recheckStore.stamp?.resultsVersion ?? null,
    }),
  };
  const actions: StabileoTestActions = {
    seedKnownIssueWarning: () => {
      const result = resultsStore.results;
      if (!result) throw new Error('Solve the model before adding a diagnostic.');
      resultsStore.setResults({ ...result, structuredDiagnostics: [...(result.structuredDiagnostics ?? []),
        { code: 'known_issue', severity: 'warning', phase: 'NL-3', value: 426, message: 'NL-3' }] }, true);
    },
    seedSelfCheckWarning: (count = 1, cases = 0) => {
      const warnings = Array.from({ length: count }, (_, i) => ({
        code: 'residual_high' as const, severity: 'warning' as const, phase: `self_check:static_balance:${i}`,
        message: 'WARN: self-check fixture: balance needs review before using these results',
        value: 2e-6, threshold: 1e-6,
      }));
      for (const result of [resultsStore.results, resultsStore.modalResult, resultsStore.modalResult3D]) {
        if (result) result.structuredDiagnostics = [...(result.structuredDiagnostics ?? []), ...warnings];
      }
      const r3 = resultsStore.results3D;
      if (resultsStore.results) resultsStore.setResults(resultsStore.results, true);
      if (r3) resultsStore.setResults3D({ ...r3, structuredDiagnostics: [...(r3.structuredDiagnostics ?? []), ...warnings] }, true);
      for (let i = 0; i < cases; i++) {
        if (resultsStore.results) resultsStore.perCase.set(i + 1, i === 0 ? resultsStore.results : { ...resultsStore.results });
      }
      const seeded = resultsStore.results3D;
      if (seeded && cases > 0) {
        resultsStore.setCombinationResults3D(new Map(Array.from({ length: cases }, (_, i) => [i + 1, i === 0 ? seeded : { ...seeded }])), new Map(), null as never);
      }
    },
    /** Seed a coordinated assembly — the same shape the pipeline writes. */
    seedDetailing: (assemblies: unknown) => {
      modelStore.model.detailing = {
        version: 1, assemblies: assemblies as never,
      };
    },
    selectAssembly: (id: string) => { detailingStore.select(id); },
    reviewAssembly: (record: unknown) =>
      detailingStore.review(record as never),
    selectConflict: (slot = 0) => {
      const conflict = liveRebarSceneConflictAt(slot);
      if (!conflict) return false;
      rebarWorkspace.selectConflict(conflict);
      return true;
    },
    updateLoad: (id, data) => modelStore.updateLoad(id, data),
    updateSection: (id: number, data: unknown) => {
      modelStore.updateSection(id, data as never);
    },
    combineCases: (name: string, factor = 1) =>
      modelStore.addCombination(name, modelStore.model.loadCases.map((c) => ({ caseId: c.id, factor }))),
    showWorkspace: mode => { uiStore.analysisMode = mode; },
    setLiveCalc: enabled => { uiStore.liveCalc = enabled; },
    setReactionView: enabled => { resultsStore.diagramType = 'none'; resultsStore.showReactions = enabled; },
    reactionsShown: () => resultsStore.showReactions,
    holdScreen: () => resultsStore.clear({ keepScreen: true }),
    releaseScreen: () => resultsStore.releaseScreen(),
    selectLoad: id => uiStore.selectLoad(id),
    selectElements: (ids: number[]) => {
      uiStore.selectMode = 'elements';
      ids.forEach((id, i) => uiStore.selectElement(id, i > 0));
    },
    selectNodes: (ids: number[]) => {
      uiStore.selectMode = 'nodes';
      ids.forEach((id, i) => uiStore.selectNode(id, i > 0));
    },
    openContextMenu: (elementId: number) => {
      uiStore.contextMenu = { x: 200, y: 200, elementId };
    },
    openNodeContextMenu: (nodeId: number) => {
      uiStore.contextMenu = { x: 200, y: 200, nodeId };
    },
    selectShells: (keys: string[]) => {
      const all = keys.length ? keys : [...[...modelStore.quads.keys()].map((id) => `q${id}`), ...[...modelStore.plates.keys()].map((id) => `p${id}`)];
      all.forEach((k, i) => uiStore.selectShell(k, i > 0));
    },
    toggleBarLock: (barId: string) => { detailingStore.toggleLock(barId); },
    loadExample: async (name: string, source?: 'publishedGallery') => {
      if (source === 'publishedGallery') {
        const { publishedBuildingExamples } = await import('../data/pro-examples');
        const example = publishedBuildingExamples.find(item => item.id === name);
        if (!example) throw new Error(`Unknown published building ${name}`);
        await example.load();
      } else await modelStore.loadExample(name);
    },
    /** Tie two nodes' degrees of freedom (`equalDOF`), as the constraints panel does. */
    tieNodes: (masterNode: number, slaveNode: number, dofs: number[]) => modelStore.addConstraint({ type: 'equalDOF', masterNode, slaveNode, dofs }),
    moveNode: (id: number, x: number, y: number, z: number) => { historyStore.pushState(); modelStore.updateNode(id, x, y, z); },
    loadModelData: (json: Record<string, unknown>) => {
      modelStore.clear();
      modelStore.bulkMutate(() => loadFixture(json as never, modelStore.fixtureApi() as never));
      modelStore.refreshCanonicalSections();
      uiStore.useNative3DPresentation();
    },
    openProTab: (tab: string) => { uiStore.proActiveTab = tab; },
    loadProject: (file: DedalFile | Record<string, unknown>) => deserializeProject(JSON.stringify(file)),
    frameOnGrid: (o) => frameOnGrid(o).map((r) => r.created),
    turnElements: (ids: number[], degrees: number) => {
      modelStore.batch(() => {
        for (const id of ids) {
          const e = modelStore.elements.get(id);
          if (e) modelStore.updateElement(id, { rollAngle: ((e.rollAngle ?? 0) + degrees) % 360 });
        }
      });
    },
    releaseNodes: (nodeIds: number[]) => {
      const held = [...modelStore.supports.values()].filter((s) => nodeIds.includes(s.nodeId));
      modelStore.batch(() => { for (const s of held) modelStore.removeSupport(s.id); });
      return held.length;
    },
    /** Reset the selection between gestures — the position, not the subject. */
    clearSelection: () => { uiStore.clearSelection(); },
    solve: () => runGlobalSolve(),
    setNonlinearSideBySide: (n: number) => setNonlinearSideBySide(n),
    solveOnMainThread: () => {
      const isPro = uiStore.analysisMode === 'pro';
      if (uiStore.is3DWorkspace) {
        const r = modelStore.solve3D(uiStore.includeSelfWeight, uiStore.axisConvention3D === 'leftHand', isPro);
        if (!r || typeof r === 'string') return null;
        resultsStore.setResults3D(r);
      } else {
        const r = modelStore.solve(uiStore.includeSelfWeight, uiStore.drawPlane2D);
        if (!r || typeof r === 'string') return null;
        resultsStore.setResults(r);
      }
      return currentResultProvenance().resultsHash;
    },
    // Design, on the member list: the screen the RC specs were written against.
    openDesignTab: () => { openDeskAt('list'); },
    computeDemands: () => designRunStore.computeDemands(),
    codeCheck: () => designRunStore.runCodeCheck(),
    autoDesign: (ids: number[]) => designRunStore.autoDesign(ids),
    designAll: () => designRunStore.designAll(),
    cancel: () => designRunStore.cancel(),
    autosaveNow: () => requestAutosave('manual'),
    autosaveDiscard: () => clearAutosave(),
    setMeshBeforeAnalysis: (on: boolean) => { meshBeforeAnalysis.value = on; },
  };
  // Frozen so a spec (or anything else) cannot substitute a hook implementation.
  (window as unknown as { __stabileo?: StabileoTestHooks }).__stabileo = Object.freeze(hooks);
  (window as unknown as { __stabileoActions?: StabileoTestActions }).__stabileoActions = Object.freeze(actions);
}
