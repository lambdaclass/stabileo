<script lang="ts">
  import { dimSaid, displayUnits, fmtCoord, lengthSaid, unitQ } from '../lib/store/display-units.svelte';
  import { deformedAnimationShare } from '../lib/utils/deformed-animation';
  import { canvasTheme } from '../lib/canvas/theme';
  import { themedContext } from '../lib/theme/ink';
  import { editorActivity } from '../lib/utils/editor-activity';
  const editorActive = editorActivity();
  import { is3DWorkspace } from '../lib/utils/workspace';
  import QuickInfoCard from './viewport/QuickInfoCard.svelte';
  import PlateSelectionCard from './pro/plates/PlateSelectionCard.svelte';
  import { syncViewOverlays } from '../lib/viewport3d/view-overlays';
  import { deformedView } from '../lib/store/deformed-view.svelte';
  import { focusNodeIds } from '../lib/model/select-like';
  import { viewState, viewVisibility, visibleElements as shownElements, visibleNodes as shownNodes, visiblePlates, visibleQuads } from '../lib/store/view-state.svelte';
  import { insidePolygon, extendLasso } from '../lib/viewport/lasso';
  import { timeHistoryView } from '../lib/store/time-history-view.svelte';
  import { diagramSides } from '../lib/store/diagram-sides.svelte';
  import { contourOptions } from '../lib/store/contour-options.svelte';
  import { nextMember } from '../lib/store/next-member.svelte';
  import { onMount, onDestroy, untrack } from 'svelte';
  import { meshRunning } from '../lib/store/mesh-progress.svelte';
  import { jointReview } from '../lib/store/joint-review.svelte';
  import { syncJointMarks } from '../lib/viewport3d/joint-marks';
  import { i18n, t, tp } from '../lib/i18n';
  import * as THREE from 'three';
  import '../styles/viewer-chrome.css';
  import { drawAxisGizmoOn } from '../lib/viewport3d/axis-gizmo';
  import { axesStore } from '../lib/axes/axes.svelte';
  import { forgetGizmoPress, pressOnGizmo, releaseOnGizmo } from '../lib/axes/gizmo-press';
  import { overGizmo } from '../lib/axes/gizmo-press';
  import { onView } from '../lib/viewport3d/press-target';
  import AxesAffordance from './AxesAffordance.svelte';
  import { userComponent, XYZ, along, modelAxisOf, modelLoad3D, planeDistributedLoad, planeGlobalAngle, twoD } from '../lib/axes/display';
  import { nodeMoveArgs3D, nodeShown3D } from '../lib/axes/node-coords';
  import { relabelComponents, supportTypeShown } from '../lib/axes/user-names';
  import { createViewerScene, createViewerPerspectiveCamera, createViewerOrthographicCamera, createViewerRenderer, createViewerControls, applyDefaultNavigation, addViewerLights } from '../lib/viewport3d/scene-setup';
  import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
  import { modelStore, uiStore, resultsStore, historyStore, dsmStepsStore, verificationStore } from '../lib/store';
  import { bridgeOverlay } from '../lib/viewport3d/bridge-overlay';
  import { bridgeData } from '../lib/bridge/apply';
  import { setGeometryDrag } from '../lib/store/physical-frame';
  import { discretizationStore } from '../lib/store/discretization.svelte';
  import { syncStructuralGrid } from '../lib/three/structural-grid-3d';
  import { laidExtent } from '../lib/model/underlay';
  import { sceneHost } from '../lib/viewport3d/scene-host.svelte';
  import { hideAllBut, showAgain } from '../lib/viewport3d/scene-solo';
  import SplitView3D from './viewport/SplitView3D.svelte';
  import { currentShellContourField, shellStressInputs } from '../lib/store/shell-contour';
  import { shellComponentValue, shellComponentMeta, shellComponentLabelKey } from '../lib/engine/shell-stress';
  import { toneObject } from '../lib/viewport3d/category-tone';
  import { toneBelowPlanCut, clearPlanCut, planCutFor, planClipZ, planCutVersion, planPickRank, underPlanFloor } from '../lib/viewport3d/plan-cut';
  import { storeyAt } from '../lib/model/storeys';
  import { viewCategories, type ViewCategory } from '../lib/store/view-categories.svelte';
  import { syncUnderlays } from '../lib/three/underlay-3d';
  import { tracked } from '../lib/model/building/drafting-input';
  import { planSymbols, stairAt, wallAt } from '../lib/viewport3d/plan-symbols';
  import { cadCursor, drawGlyphOf } from '../lib/viewport3d/draw-glyphs';
  import { circulationShellKeys } from '../lib/model/building/circulation-on-plan';
  import { isInternalZone } from '../lib/model/use-zones';
  import { asBuiltShown, buildingDetailSpecs, carriedUnderRay } from '../lib/viewport3d/building-detail';
  import { byElement, colourSignature, modelColours } from '../lib/viewport3d/model-colours.svelte';
  import { theme } from '../lib/store/theme.svelte';
  import { buildBuildingDetail, dimBuildingDetail } from '../lib/three/slab-detail';
  import { buildingView } from '../lib/store/building-view.svelte';
  import { underlayView } from '../lib/store/underlay-view.svelte';
  import type { RowStatus } from '../lib/rc-sheets/types';
  import { footingUnderRay, syncFootings } from '../lib/three/footings-3d';
  import { foundationResults, openFootingSheet } from '../lib/store/foundation-results.svelte';
  import { osnapUnderlays, underlayLevelFor } from '../lib/model/osnap';
  import { PlacementGhost } from '../lib/three/placement-ghost';
  import { livePreview } from '../lib/ai/live-preview.svelte';
  import { disposePreviewSolids, previewSolidsGroup } from '../lib/three/ai-preview-solids';
  import { IDENTITY } from '../lib/model/edit/affine';
  import { placementStore } from '../lib/store/placement.svelte';
  import { editPreview } from '../lib/store/edit-preview.svelte';
  import { snapToAxes, axesExtent } from '../lib/model/grid';
  import { addSupportFromTool3D } from '../lib/store/support-tool-3d';
  import { resolveNodePlacement3D, memberParamOnRay, type NodePlacement3D } from '../lib/viewport/node-placement';
  import { toolStretch, loadedLength, loadedSegment } from '../lib/model/loads/load-stretch';
  import { boxSelect as boxSelectTargets, type BoxSelectMode } from '../lib/viewport/box-select';
  import { membersNearPointer, membersNearPointerWithDistance, nodesNearPointer } from '../lib/viewport3d/screen-pick';
  import { createPickCycle, mergeTargets, type PickTarget } from '../lib/viewport/pick-cycle';
  import { setCanvasUnitSystem } from '../lib/canvas/canvas-units';
  import { fixedQuantity, loadQuantity } from '../lib/utils/unit-format';
  import { fromDisplay, unitLabel } from '../lib/utils/units';
  import { quickEdit } from '../lib/store/pro-quick-edit.svelte';
  import { pickLoadsWithDistance } from '../lib/viewport/load-pick';
  import { activeStretchHandles, handleUnder, stationOnRay, moveStretchEnd, handleMeshes, type StretchHandles } from '../lib/viewport3d/load-handles';
  import { drawState } from '../lib/store/draw-state.svelte';
  import { createDrawFeedback } from '../lib/viewport3d/draw-feedback';
  import PlanViewChip from './viewport/PlanViewChip.svelte';
  import PointerModeButton from './PointerModeButton.svelte';
  import ViewMenu3D from './ViewMenu3D.svelte';
  import SelectionDeleteButton from './ribbon/SelectionDeleteButton.svelte';
  import SelectionClipboardButtons from './ribbon/SelectionClipboardButtons.svelte';
  import ConnectionPrompt from './ConnectionPrompt.svelte';
  import PlanDrawBar from './viewport/PlanDrawBar.svelte';
  import PlanGrips from './viewport/PlanGrips.svelte';
  import { planDraw } from '../lib/store/plan-draw.svelte';
  import { buildingUi } from '../lib/store/building-ui.svelte';
  import { beamSnapPoints, columnSnapPoints } from '../lib/model/building/draw-on-plan';
  import { askAboutNewMember } from '../lib/model/edit/connection-questions';
  import { addThermalLoadIfAny } from '../lib/store/load-ops';
  import Icon from './ribbon/Icon.svelte';
  import { COLORS, setGroupColor, findUserData, disposeObject, createTextSprite, setLabelScale3D } from '../lib/three/selection-helpers';
  import { declutterLabels } from '../lib/three/label-declutter';
  import HiddenItemsChip from './viewport/HiddenItemsChip.svelte';
  import { paintShell, paintShellEdge, restoreShellColor } from '../lib/three/create-shell-mesh';
  import { NodesInstanced, resolveNodeStyle } from '../lib/three/nodes-instanced';
  import { nodeRadiusFor, diagonalOf, structureNodes } from '../lib/three/node-scale';
  import { jointSceneLayout, hasSceneContent } from '../lib/three/joint-layout';
  import { buildJointMeshes } from '../lib/three/joint-meshes';
  import { stood } from '../lib/connection/typology';
  import { buildTypologyMeshes } from '../lib/three/joint-typology-meshes';
  import { jointDesignStore } from '../lib/store/joint-design.svelte';
  import { detectJoints } from '../lib/engine/connection-design';
  import { ElementsBatched } from '../lib/three/elements-batched';
  import { ShellBatch } from '../lib/three/shell-batch';
  import { ElementsPicking } from '../lib/three/elements-picking';
  import { fatLineResolution } from '../lib/three/create-element-mesh';
  import { resolveHitUserData, shellSelectionKey, shownInScene } from '../lib/viewport3d/picking';
  import { physicalOfShell, plateOfShell, platesInMarquee } from '../lib/store/physical-plates';
  import { selectPhysical, selectedPhysical } from '../lib/model/building/edit-physical';
  import { selectPiece } from '../lib/store/curved-members';
  import { zoneDraw } from '../lib/store/zone-draw.svelte';
  import { useZoneMap } from '../lib/store/use-zone-map.svelte';
  import { syncUseZoneMap } from '../lib/three/use-zone-map-3d';
  import { currentLoadDrawView, isLoadDrawn } from '../lib/viewport3d/load-drawn';
  import { evaluateDiagramAt, formatDiagramValue3D, type Diagram3DKind } from '../lib/engine/diagrams-3d';
  import { certificateStore } from '../lib/store/certificate.svelte';
  import { boundBeside } from '../lib/utils/certificate-format';
  import { diagramBound3D } from '../lib/engine/certificate-read';
  import { toDisplay } from '../lib/utils/units';
  import type { StationBound3D } from '../lib/engine/wasm-solver';
  import { getGroundIntersection as _getGroundIntersection, findNodeHit as _findNodeHit, findElementHit as _findElementHit, segmentIntersectsRect2D, worldPerPixel } from '../lib/viewport3d/picking';
  import { getModelBounds as _getModelBounds, zoomToFit as _zoomToFit, frameKeepingView, coveredTopPx, setView as _setView, placeOverhead, type PresetView, handleResize as _handleResize, syncOrthoFrustum as _syncOrthoFrustum, nearPlaneFor, farPlaneFor } from '../lib/viewport3d/camera';
  import { sceneCover } from '../lib/viewport3d/scene-cover.svelte';
  import { createFrameCoalescer } from '../lib/viewport3d/frame-coalesce';
  import { planeNormal, projectNodeToScene, setCameraUp, shouldProjectModelToXZ, GLOBAL_X, GLOBAL_Y, GLOBAL_Z } from '../lib/geometry/coordinate-system';
  import { setCameraProbe, setWorldProjector } from '../lib/viewport3d/camera-probe';
  import { updateGrid as _updateGrid, gridLayout, gridKey, createFatAxes as _createFatAxes, addAxisLabels as _addAxisLabels } from '../lib/viewport3d/grid';
  import { syncNodes as _syncNodes, syncElements as _syncElements, syncSupports as _syncSupports, syncLoads as _syncLoads, syncShells as _syncShells, syncSelection as _syncSelection, syncLocalAxes as _syncLocalAxes, syncMemberOffsets as _syncMemberOffsets, syncShellOffsets as _syncShellOffsets, applyElementVisibility, ghostDetailedSlabs, type SceneSyncContext } from '../lib/viewport3d/scene-sync';
  import { DIAGRAM_EXTREMA_UNAVAILABLE } from '../lib/engine/member-diagram';
  import { syncDeformed as _syncDeformed, dropDeformed as _dropDeformed, syncDiagrams3D as _syncDiagrams3D, syncColorMap3D as _syncColorMap3D, renderedShellContour, renderedResultLayer, syncVerificationLabels as _syncVerificationLabels, syncReactions as _syncReactions, syncConstraintForces as _syncConstraintForces, syncLabels3D as _syncLabels3D, deformedOnScreen, DIAGRAM_3D_TYPES, type ResultsSyncContext } from '../lib/viewport3d/results-sync';
  import { applyLowDetail, isHeavyModel } from '../lib/viewport3d/lod';
  import { meshHidden, shellContourActive } from '../lib/viewport3d/shell-members';
  import { buildTimelapse, FORMAT_SIZE } from '../lib/store/build-timelapse.svelte';
  import { createTimelapseView } from '../lib/viewport3d/build-timelapse-view';
  import { createTimelapseCompositor, titleBand } from '../lib/viewport3d/timelapse-compositor';
  import { setLineResolution } from '../lib/three/create-element-mesh';
  import BuildTimelapsePanel from './BuildTimelapsePanel.svelte';
  import { drawFreeBody, freeBodyFocus } from '../lib/canvas/free-body';
  import { freeBodyActions3D } from '../lib/viewport3d/free-body-3d';
  import { displayedLoads3D, despieceNote3D, despieceDrawsActions, despieceNoteText } from '../lib/store/displayed-loads-3d';

  let container: HTMLDivElement;
  let renderer: THREE.WebGLRenderer;
  let scene: THREE.Scene;
  let camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  let perspCamera: THREE.PerspectiveCamera;
  let orthoCamera: THREE.OrthographicCamera;
  let controls: OrbitControls;
  /** Drops the render loop's pending frame; assigned once the loop exists. */
  let cancelRenderLoop: () => void = () => {};
  let initialized = false;

  // ─── Invalidation-based rendering ───────────────────────────
  // Declared here so $effect blocks can call invalidate() from outside onMount.
  // The actual implementation is assigned inside onMount once the renderer exists.
  let invalidate: () => void = () => {};
  let invalidateCamera: () => void = () => {};

  /** The bridge's roadway and lanes over its deck, while bridge mode is open. */
  let bridgeGroup: THREE.Group | null = null;
  let sceneReady = $state(false);
  $effect(() => {
    const spec = sceneReady && uiStore.appMode === 'pro' && uiStore.proActiveTab === 'bridge' ? bridgeData()?.spec ?? null : null;
    untrack(() => {
      if (!scene) return;
      if (bridgeGroup) { scene.remove(bridgeGroup); disposeObject(bridgeGroup); bridgeGroup = null; }
      if (spec) { bridgeGroup = bridgeOverlay(spec); scene.add(bridgeGroup); }
      invalidate();
    });
  });
  // Restore idle render quality (pixel ratio + full detail) and re-render.
  // Used when a box-select starts: OrbitControls 'start' fires on pointer-down
  // and drops pixelRatio/low-detail assuming an orbit, but a box-select then
  // disables controls and never moves the camera — so nothing re-renders and the
  // resized (cleared) WebGL buffer would otherwise show dark until mouseup.
  let exitOrbitLOD: () => void = () => {};

  // ─── Scene graph maps (reconciled with store) ────────────────
  let nodesInstanced = new NodesInstanced();
  /**
   * The joint's meshes live here, and this one IS `$state` while its siblings are not.
   *
   * The others are only ever read from inside `onMount` and the render loop. This one is read by
   * a `$effect` that has to re-run once the group exists — and a plain `let` assigned during
   * mount does not notify anything, so the effect ran once before mount with `undefined`, took
   * its early return, and never ran again. Measured: the panel reported `designed` with a plate
   * while the scene held zero meshes and the counter had never been written at all.
   */
  let jointsParent = $state<THREE.Group | undefined>(undefined);
  let elementsBatched = new ElementsBatched();
  let elementsPicking = new ElementsPicking();
  let elementGroups = new Map<number, THREE.Group>();
  let supportGizmos = new Map<number, THREE.Group>();
  let deformedGroup: THREE.Group | null = null;
  // Despiece (free-body) one-shot pull-apart animation: timestamp the run start.
  let despieceStart = 0;
  const DESPIECE_ANIM_MS = 700;
  let gridGroup: THREE.Object3D | null = null;
  let structuralGridGroup: THREE.Group | null = null;
  let measureGroup: THREE.Group | null = null;
  let axesHelper: THREE.Group | null = null;
  let axisLabelSprites: THREE.Sprite[] = [];

  // Dedicated parent groups for raycasting scoping
  let nodesParent: THREE.Group;
  let elementsParent: THREE.Group;
  let supportsParent: THREE.Group;
  let loadsParent: THREE.Group;
  let labelsCleared = false;
  let resultsParent: THREE.Group;
  let shellsParent: THREE.Group;
  let shellBatch: ShellBatch | null = null;
  let memberBatches: ShellBatch[] = [];
  let localAxesParent: THREE.Group;

  // ─── Clipping plane ─────────────────────────────────────────
  const clippingPlane = new THREE.Plane(planeNormal('XY').clone().negate(), 0);
  /** The plan view's cut: everything above `planCutZ` is cut away. */
  const planPlane = new THREE.Plane(planeNormal('XY').clone().negate(), 0);

  // ─── Raycaster ───────────────────────────────────────────────
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  /*
   * How big the selected joint is, and where. Written by the joint effect, read by
   * `zoomToJoint` — a plate is ~190 x 130 x 12 mm inside a shed 20 m across, which is well under
   * a pixel at model zoom, so it cannot be inspected without a way to frame it.
   */
  let jointBoundingRadiusM = 0;
  let jointCentreM: { x: number; y: number; z: number } | null = null;
  let hoveredData: { type: string; id: number } | null = null;
  let hoveredNodeId3D = $state<number | null>(null);
  let mouseDownPos = { x: 0, y: 0 };
  // OrbitControls drag flag: skips per-event hover raycast while the user is
  // actively rotating/panning/zooming (recursive raycasts on large fixtures
  // were the dominant cost of mousemove during orbit).
  let isOrbiting = false;
  // rAF-coalesced hover raycast: a single most-recent MouseEvent is saved and
  // processed on the next animation frame, so fast mousemove streams collapse
  // to one raycast per frame instead of one per event.
  let pendingHoverEvent: MouseEvent | null = null;
  let hoverRafId: number | null = null;

  // ─── Box select state ──────────────────────────────────────
  // Mode to return to when the quick sections toggle is switched off — keeps
  // a 'solid' preference from Settings instead of always landing on wireframe.
  /** Whether the view-options menu is open. Closed on every mount. */
  let camMenuOpen = $state(false);
  // The build timelapse (camera menu): draws the model going up piece by piece.
  const timelapseView = createTimelapseView();
  let timelapseProjectKey = '';
  let timelapseProject = false;
  // The picture the timelapse shows and records: the render plus its texts (see the compositor).
  let timelapseFrame = $state<ReturnType<typeof createTimelapseCompositor> | null>(null);
  /** The render's aspect while the timelapse draws at its own size; null otherwise. */
  let timelapseAspect: number | null = null;
  let toolBeforeTimelapse: typeof uiStore.currentTool | null = null;
  /** How the bars can be drawn, one at a time, from the lightest to the building as built. */
  let boxSelect3D = $state<{ startX: number; startY: number; endX: number; endY: number; additive: boolean } | null>(null);
  /** The lasso's outline while one is being drawn (`viewState.lasso`). */
  let lassoPath = $state<Array<{ x: number; y: number }>>([]);

  // ─── A member load's stretch, dragged by its handles ───────
  let stretchDrag: { h: StretchHandles; end: 'a' | 'b'; moved: boolean } | null = null;
  let stretchHandleGroup: THREE.Group | null = null;
  $effect(() => {
    // The handles of the one distributed load selected, rebuilt as it changes.
    void modelStore.loads; void uiStore.selectedLoads; void uiStore.analysisMode;
    if (!loadsParent) return;
    untrack(() => {
      if (stretchHandleGroup) { loadsParent.remove(stretchHandleGroup); disposeObject(stretchHandleGroup); stretchHandleGroup = null; }
      const h = activeStretchHandles();
      if (h) { stretchHandleGroup = handleMeshes(h); loadsParent.add(stretchHandleGroup); }
      invalidate?.();
    });
  });

  // ─── Node dragging state ───────────────────────────────────
  let draggedNodeId3D = $state<number | null>(null);
  let dragMoved3D = false;
  let dragStartWorld3D: THREE.Vector3 | null = null;

  // ─── Hover tooltip state ─────────────────────────────────────
  let hoverTooltip = $state<{ text: string; x: number; y: number } | null>(null);

  function shouldProject2DModel(): boolean {
    return shouldProjectModelToXZ({
      analysisMode: uiStore.analysisMode,
      viewportPresentation3D: uiStore.viewportPresentation3D,
      nodes: modelStore.nodes.values(),
      supports: modelStore.supports.values(),
      loads: modelStore.loads,
      plateCount: modelStore.plates.size,
      quadCount: modelStore.quads.size,
    });
  }

  function syncResultsProjection(): void {
    if (!resultsParent) return;
    // Results are built in projected scene coordinates (getProjectedNodes handles
    // the 2D→XZ swap), so no parent-level rotation is needed.
    resultsParent.position.set(0, 0, 0);
    resultsParent.rotation.set(0, 0, 0);
  }

  // ─── Tool interaction state ─────────────────────────────────
  // The first node of the member being drawn is `drawState.memberStart`, shared with the bar.
  const drawFeedback = createDrawFeedback();

  // ─── Coordinate input dialog state ──────────────────────────
  let showCoordDialog = $state(false);
  let coordX = $state('0');
  let coordY = $state('0');
  let coordZ = $state('0');
  const clipSign = $derived(along(XYZ.indexOf(uiStore.clippingAxis) as 0 | 1 | 2).sign);

  function openCoordDialog() {
    coordX = '0'; coordY = '0'; coordZ = '0';
    showCoordDialog = true;
  }

  function submitCoordDialog() {
    // Typed in the chosen unit system; the model is in metres.
    const sys = uiStore.unitSystem;
    const x = fromDisplay(parseFloat(coordX), 'length', sys);
    const y = fromDisplay(parseFloat(coordY), 'length', sys);
    const z = fromDisplay(parseFloat(coordZ), 'length', sys);
    if (isNaN(x) || isNaN(y) || isNaN(z)) return;
    // Welded: typing the coordinates of an existing node selects it rather than
    // stacking a twin on it.
    // No pushState here: the mutation below pushes its own undo step, and a second one made the first Ctrl+Z a no-op.
    const id = modelStore.addNodeWelded(...nodeMoveArgs3D([x, y, z]));
    uiStore.selectNode(id, false);
    uiStore.toast(t('viewport3d.nodeCreatedAt').replace('{id}', String(id)).replace('{x}', String(coordX)).replace('{y}', String(coordY)).replace('{z}', String(coordZ)), 'success');
    showCoordDialog = false;
  }

  function cancelCoordDialog() {
    showCoordDialog = false;
  }

  // Cursor style based on active tool
  let cursorStyle = $derived.by(() => {
    if (uiStore.measureMode) return 'crosshair';
    // Drawing on the plan, the cross of a CAD program with the figure of what is drawn.
    if (planDraw.active) return cadCursor(drawGlyphOf(planDraw.picking ? null : planDraw.kind, planDraw.column));
    if (uiStore.selectMode === 'stress') return 'crosshair';
    // Picking a plate's corners is drawing, as a member is: the cross, not the hand the select
    // and pan tools show over a node.
    if (uiStore.shellNodePick.active) return 'crosshair';
    const tool = uiStore.currentTool;
    if (tool === 'select') {
      if (draggedNodeId3D !== null) return 'grabbing';
      if (hoveredNodeId3D !== null) return 'grab';
      return 'default';
    }
    if (tool === 'node') return 'crosshair';
    if (tool === 'element') return 'crosshair';
    if (tool === 'support') return 'pointer';
    if (tool === 'load') return 'pointer';
    if (tool === 'pan') return 'grab';
    return 'default';
  });

  /*
   * Markers sized from the model, not from a constant — and DRAWN or not according to the mode.
   *
   * The fixed 0.07 m this replaces was tuned for a mid-sized frame and was wrong at both ends:
   * a third of a member on a 2 m detail model, a speck on a 30 m shed. The picking bench
   * earlier in this branch measured the on-screen span at 8 px to 144 px for the same marker.
   *
   * ── The mode rule, stated once and here ─────────────────────────────
   *
   * **`sections` draws no node markers at all. Every other mode draws them.**
   *
   * That mode exists to show the extruded profiles, and now also the plate and bolts of a
   * designed joint. A sphere at every panel point sits on top of exactly that: 300 of them on the
   * shed, with the joint being inspected 190 mm wide underneath one. Halving the radius — what
   * this did before — made them smaller and left them in front of the geometry; the joint was
   * still behind a sphere.
   *
   * Hiding rather than shrinking used to cost picking, and `setDrawn` is what removes that cost:
   * the mesh leaves the render list and stays in the scene graph, so the marker is invisible and
   * still the raycast target. See `NodesInstanced.setDrawn`.
   *
   * And because the marker is then a PICK TARGET and nothing else, it takes the ordinary radius
   * rather than the halved one: a smaller target in the mode where it cannot be seen is the worst
   * of both.
   */
  /**
   * A node marker may never fall below a few pixels, because it IS the click
   * target.
   *
   * `nodeRadiusFor` sizes a node as a fraction of the model diagonal with a
   * 2 cm floor. On a 4 × 3 m portal that floor is what applies, and at an
   * ordinary working distance 2 cm subtends about two-thirds of ONE PIXEL —
   * the marker is invisible and clicking it is a lottery. That click is the
   * core gesture of the whole modelling flow: type the coordinates in the
   * panel, then click the nodes to lay members and supports on them.
   *
   * So the world radius is RAISED, where it has to be, to whatever spans
   * `MIN_NODE_PX` at the current camera distance. Only ever raised: a large
   * model already has markers worth seeing and must not grow beachballs.
   *
   * Called from two places because it depends on two things — the model, and
   * where the camera is — and a single `$effect` cannot see the second.
   */
  /*
   * Three, not five.
   *
   * Five pixels of RADIUS is a ten-pixel ball, which on a slender frame reads
   * as a row of beads rather than as joints — "the nodes look like giant
   * spheres" was exactly right. Three is still a comfortable click target and
   * stops the marker competing with the structure it marks.
   */
  const MIN_NODE_PX = 3;
  let lastNodeDist = -1;
  /** The layout the grid currently draws, so a frame that changes nothing rebuilds nothing. */
  let lastGridKey = '';

  function applyNodeRadius() {
    /*
     * Sections mode draws the members as their real cross-sections — the
     * closest thing to a picture of the built structure — and a sphere at
     * every joint is the one thing a built structure does not have. The
     * markers go entirely, rather than shrinking: something small enough not
     * to intrude is also too small to click, and this view is for looking.
     */
    /*
     * `setDrawn`, not `mesh.visible`: M3 added it for a reason worth keeping — it
     * clears the MATERIAL, which stops the raycast without taking the object out of
     * the scene graph. Both branches of this rebase hid the markers in sections mode
     * and each did it its own way; this is the one that says why.
     */
    const drawn = uiStore.renderMode3D !== 'sections';
    nodesInstanced.setDrawn(drawn);
    publishMarkerState(drawn, drawn ? undefined : null);
    if (!drawn) return;

    const extent = { diagonalM: diagonalOf(structureNodes(modelStore.nodes, modelStore.elements.values(), [...modelStore.plates.values(), ...modelStore.quads.values()])) };
    const base = nodeRadiusFor(extent);

    let floor = 0;
    if (camera && controls && container) {
      const dist = camera.position.distanceTo(controls.target);
      const h = container.clientHeight || 1;
      const fov = (camera as THREE.PerspectiveCamera).isPerspectiveCamera
        ? ((camera as THREE.PerspectiveCamera).fov * Math.PI) / 180
        : (50 * Math.PI) / 180;
      /* World size of one pixel at the orbit target. */
      floor = MIN_NODE_PX * ((2 * dist * Math.tan(fov / 2)) / h);
    }
    const radius = Math.max(base, floor);
    nodesInstanced.setRadius(radius);
    publishMarkerState(true, radius);
  }

  /**
   * What the markers are doing, for the specs that ask.
   *
   * `__nodeRadius` had stopped being written: the pixel floor replaced the code that
   * published it, and `nodeMarkerRadius()` then answered null forever while
   * `m2-3d-joints` still read it. A hook nobody writes is worse than one that does not
   * exist — it reads as "the scene has not drawn yet", which is a sentence about
   * something else entirely.
   */
  function publishMarkerState(drawn: boolean, radius: number | null | undefined) {
    const w = window as unknown as { __nodeMarkersDrawn?: boolean; __nodeRadius?: number | null };
    w.__nodeMarkersDrawn = drawn;
    if (radius !== undefined) w.__nodeRadius = radius;
  }

  $effect(() => {
    void modelStore.modelVersion;
    void uiStore.renderMode3D;
    lastNodeDist = -1; // the model changed: recompute regardless of the camera
    applyNodeRadius();
  });

  /*
   * The node markers are a fixed size on screen (`NodeMarkerStyle`), as the reader chose under
   * Settings › Model: dots, small balls, or dots that turn into balls while something that clicks
   * on nodes is under way. A sphere sized in metres, which PRO drew until now, grew with every
   * node nearer the camera than the orbit's target and covered the members. In PRO, aiming at
   * nodes is also picking a plate's corners or a mesh outline, placing a generated structure or a
   * paste with its ghost, and the joints tab, where a click on a node picks the joint.
   */
  $effect(() => {
    const aiming = uiStore.appMode === 'pro'
      && (uiStore.shellNodePick.active || placementStore.active || uiStore.proActiveTab === 'connections');
    const style = resolveNodeStyle(uiStore.nodeStyle3D, uiStore.currentTool, aiming);
    nodesInstanced.setStyle(style);
    (window as unknown as { __nodeMarkerStyle?: string }).__nodeMarkerStyle = style;
    invalidate();
  });

  /**
   * The selected joint's plate and bolts, drawn from the SAME design the panel lists.
   *
   * Not a view model. `jointSceneLayout` reads `JointDesign`, so a plate drawn 12 mm thick while
   * the bearing check ran on 10 is impossible by construction rather than by care.
   *
   * Nothing is drawn while the design is `notDesigned` or its plate is `GEOMETRY_UNAVAILABLE`.
   * A rendered plate looks finished, and one standing in for a joint that has none would be the
   * most convincing fiction in the app.
   */
  $effect(() => {
    if (!jointsParent) return;
    void modelStore.modelVersion;
    void resultsStore.results3D;
    const selected = [...uiStore.selectedNodes];

    // Rebuilt wholesale: a joint is a handful of meshes, and diffing them would be more code
    // than it saves.
    for (const child of [...jointsParent.children]) {
      jointsParent.remove(child);
      const m = child as THREE.Mesh;
      m.geometry?.dispose?.();
      (m.material as THREE.Material)?.dispose?.();
    }
    (window as unknown as { __jointMeshCount?: number }).__jointMeshCount = 0;
    (window as unknown as { __jointScene?: unknown }).__jointScene = null;
    jointBoundingRadiusM = 0;
    jointCentreM = null;
    const project2D = shouldProject2DModel(), shown = (c: { x: number; y: number; z: number }) => (project2D ? stood(c) : c);
    jointsParent.rotation.x = project2D ? Math.PI / 2 : 0;
    /*
     * Restore the node marker first, unconditionally.
     *
     * Every path out of this effect below is a path with no joint drawn, and a suppressed marker
     * left behind on one of them is a node that vanished for good.
     */
    nodesInstanced.suppress(null);
    if (selected.length !== 1) { uiStore.jointSceneEmptyReasons = []; return; }

    const nodeId = selected[0];
    const joints = detectJoints(
      modelStore.nodes as never, modelStore.elements as never, modelStore.supports as never,
    );
    const joint = joints.find((j) => j.nodeId === nodeId);
    if (!joint) return;

    const design = jointDesignStore.designFor(nodeId, joint.elementIds);
    // The member axis, from the first element meeting the joint — the direction the plate lies
    // along. Taken from the model rather than derived here, so the scene and the layout agree.
    const el = modelStore.elements.get(joint.elementIds[0]);
    const a = el ? modelStore.nodes.get(el.nodeI) : undefined;
    const b = el ? modelStore.nodes.get(el.nodeJ) : undefined;
    const axis = a && b
      ? { x: b.x - a.x, y: b.y - a.y, z: ((b as { z?: number }).z ?? 0) - ((a as { z?: number }).z ?? 0) }
      : { x: 1, y: 0, z: 0 };

    // A joint with a typology draws its parts (plates, bolts, fillets, stiffeners, anchors).
    if (design.typology?.parts.length) {
      const built = buildTypologyMeshes(design.typology.parts, nodeId);
      for (const mesh of built.meshes) jointsParent.add(mesh);
      nodesInstanced.suppress(nodeId);
      jointBoundingRadiusM = built.boundingRadiusM;
      jointCentreM = built.centreM && shown(built.centreM);
      uiStore.jointSceneEmptyReasons = [];
      (window as unknown as { __jointMeshCount?: number }).__jointMeshCount = built.meshes.length;
      (window as unknown as { __jointScene?: unknown }).__jointScene = { typology: design.typology.kind, parts: design.typology.parts.map((p) => p.kind) };
      invalidate();
      return;
    }
    const layout = jointSceneLayout(design, axis);
    /*
     * Why nothing is drawn, published rather than swallowed.
     *
     * The layout has always said why it produced nothing — `emptyReasonKeys` — and this effect
     * used to drop it on the floor and return, so a joint with no drawable geometry was
     * indistinguishable from a joint nobody had selected. The panel renders these keys; see
     * `jointSceneEmptyReasons` in `ui.svelte.ts`.
     */
    uiStore.jointSceneEmptyReasons = [...layout.emptyReasonKeys];
    if (!hasSceneContent(layout)) return;

    const built = buildJointMeshes(layout, nodeId);
    for (const mesh of built.meshes) jointsParent.add(mesh);
    /*
     * The joint's own node marker is collapsed while its geometry is on screen.
     *
     * That marker sits at the joint origin — the centre of the plate — and on the shed it is a
     * sphere wider than the 190 mm plate, so «frame the joint» produced a close-up of a red ball
     * with a plate behind it. Only ever done when there ARE meshes, because those meshes are the
     * replacement pick target; with nothing drawn the marker is all there is.
     */
    if (built.meshes.length > 0) nodesInstanced.suppress(nodeId);
    jointBoundingRadiusM = built.boundingRadiusM;
    jointCentreM = layout.plate ? shown(layout.plate.centreM) : null;

    /*
     * What the scene actually contains, published for the specs.
     *
     * A count of meshes was all this used to expose, and a count cannot tell a plate from a
     * bolt, nor an oriented plate from an axis-aligned one. The containment flag is computed
     * from the layout's own frame — the property whose absence let four of six bolts stand
     * outside the plate on the shed — so an E2E on the real building can assert it rather than
     * trusting a unit fixture to stand in for it.
     */
    const dot = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) =>
      a.x * b.x + a.y * b.y + a.z * b.z;
    let boltsInsidePlate = true;
    if (layout.plate && layout.frame) {
      const c = layout.plate.centreM;
      for (const bolt of layout.bolts) {
        const d = { x: bolt.centreM.x - c.x, y: bolt.centreM.y - c.y, z: bolt.centreM.z - c.z };
        if (Math.abs(dot(d, layout.frame.u)) > layout.plate.lengthM / 2 + 1e-9
          || Math.abs(dot(d, layout.frame.v)) > layout.plate.widthM / 2 + 1e-9) {
          boltsInsidePlate = false;
        }
      }
    }
    (window as unknown as { __jointScene?: unknown }).__jointScene = {
      nodeId,
      plates: built.meshes.filter((m) => m.userData.type === 'jointPlate').length,
      shanks: built.meshes.filter((m) => m.userData.part === 'shank').length,
      heads: built.meshes.filter((m) => m.userData.part === 'head').length,
      holes: layout.plate?.holes.length ?? 0,
      holeDiameterMm: (layout.plate?.holes[0]?.diameterM ?? 0) * 1000,
      boltDiameterMm: (layout.bolts[0]?.diameterM ?? 0) * 1000,
      boltsInsidePlate,
      boundingRadiusM: built.boundingRadiusM,
      state: design.state,
    };
    // Published for the specs: how many meshes the joint contributed. Zero is a legitimate and
    // asserted answer, so it is a count rather than a boolean.
    (window as unknown as { __jointMeshCount?: number }).__jointMeshCount = jointsParent.children.length;
  });

  onMount(() => {
    // Scene
    scene = createViewerScene();
    sceneReady = true;

    // Parent groups
    nodesParent = new THREE.Group();
    nodesParent.name = 'nodes';
    nodesParent.add(nodesInstanced.mesh, nodesInstanced.points);

    elementsParent = new THREE.Group();
    elementsParent.name = 'elements';
    elementsParent.add(elementsPicking.mesh);
    supportsParent = new THREE.Group();
    supportsParent.name = 'supports';
    loadsParent = new THREE.Group();
    loadsParent.name = 'loads';
    jointsParent = new THREE.Group();
    jointsParent.name = 'joints';
    resultsParent = new THREE.Group();
    resultsParent.name = 'results';
    shellsParent = new THREE.Group();
    shellsParent.name = 'shells';
    if (__PUBLIC_FEATURES__.proPlatesUnified) {
      shellBatch = new ShellBatch(shellsParent);
      memberBatches = [new ShellBatch(elementsParent), new ShellBatch(supportsParent)];
    }
    localAxesParent = new THREE.Group();
    localAxesParent.name = 'localAxes';
    // The batched wireframe LineSegments2 lives directly under `scene`, not
    // inside `elementsParent`, so it stays rendered even when LOD hides the
    // parent during orbit. One mesh, one draw call, one toggle — no parallel
    // orbit proxy needed.
    scene.add(elementsBatched.mesh, elementsParent, nodesParent, supportsParent, loadsParent, resultsParent, shellsParent, localAxesParent, jointsParent, drawFeedback.group);
    syncResultsProjection();

    /*
     * ── The far plane has to reach the grid ───────────────────────────
     *
     * It was a literal 1000, chosen when the grid was 50 m across. PRO's grid
     * now opens at a kilometre and goes to ten, and a 1000 m grid reaches
     * 500 m in each direction: zooming out pushes its far corners through the
     * far plane and they are CLIPPED — the grid vanishing in chunks, which is
     * exactly how it was reported. At 10 km the whole floor sits beyond the
     * plane and nothing draws at all.
     *
     * `syncCameraRange` sizes it from whatever has to be visible. The depth
     * buffer is not logarithmic (the renderer never asked for one), so the
     * perspective range is kept no wider than the view needs: near and far
     * both follow the distance to what is looked at (`nearPlaneFor`,
     * `farPlaneFor`).
     */
    perspCamera = createViewerPerspectiveCamera();

    // Orthographic camera (frustum updated on resize)
    orthoCamera = createViewerOrthographicCamera();

    camera = uiStore.cameraMode3D === 'orthographic' ? orthoCamera : perspCamera;

    // Renderer
    renderer = createViewerRenderer(container);

    // Orbit controls. The wheel zooms toward what is under the pointer, as in the 2D view and
    // in CAD, rather than toward the orbit centre.
    controls = createViewerControls(camera, renderer.domElement);
    // Close in on a small part, the near plane follows (see nearPlaneFor).
    controls.addEventListener('change', syncNearPlane);
    applyNavigation();

    // ── Keyboard camera navigation ──
    // WASD = pan, Arrows = orbit, Q/E = up/down, Shift = speed boost
    const keysPressed = new Set<string>();
    let navShiftHeld = false;
    const releaseNavKeys = () => {
      keysPressed.clear();
      navShiftHeld = false;
      controls.enablePan = true;
    };

    const onNavKeyDown = (e: KeyboardEvent) => {
    if (!editorActive()) return;
      // Skip when typing in inputs
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Shift') navShiftHeld = true;
      // A letter with Ctrl, Cmd or Alt is a shortcut (Ctrl+S, Cmd+A): its release can go to the
      // dialog it opens, and a Mac sends none while Cmd is down, so the view would never stop.
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if ('wasdqe'.includes(k) || e.key.startsWith('Arrow')) {
        const wasEmpty = keysPressed.size === 0;
        keysPressed.add(k.startsWith('arrow') ? e.key : k);
        e.preventDefault();
        // Start continuous rendering while navigation keys are held
        if (wasEmpty) invalidate();
      }
      // Disable OrbitControls' shift-pan while select tool is active
      if (e.key === 'Shift' && uiStore.currentTool === 'select') {
        controls.enablePan = false;
      }
    };
    const onNavKeyUp = (e: KeyboardEvent) => {
      // A Mac reports no release of a letter let go while Cmd was down.
      if (e.key === 'Meta') { releaseNavKeys(); return; }
      if (e.key === 'Shift') navShiftHeld = false;
      const k = e.key.toLowerCase();
      keysPressed.delete(k.startsWith('arrow') ? e.key : k);
      if (e.key === 'Shift') controls.enablePan = true;
    };
    const onNavHidden = () => { if (document.hidden) releaseNavKeys(); };
    window.addEventListener('keydown', onNavKeyDown);
    window.addEventListener('keyup', onNavKeyUp);
    window.addEventListener('blur', releaseNavKeys);
    document.addEventListener('visibilitychange', onNavHidden);

    // Sync camera state to uiStore on orbit change (throttled)
    let cameraSyncTimer: ReturnType<typeof setTimeout> | null = null;
    controls.addEventListener('change', () => {
      invalidateCamera();
      if (cameraSyncTimer) return; // throttle
      cameraSyncTimer = setTimeout(() => {
        cameraSyncTimer = null;
        const pos = camera.position;
        const tgt = controls.target;
        uiStore.cameraPosition3D = { x: pos.x, y: pos.y, z: pos.z };
        uiStore.cameraTarget3D = { x: tgt.x, y: tgt.y, z: tgt.z };
        if (orthoCamera) uiStore.cameraOrthoZoom3D = orthoCamera.zoom;
      }, 100);
    });

    addViewerLights(scene);

    // Grid (reactive — updated by syncGrid effect)
    updateGrid();
    syncStructGrid();

    // Axes: fat Line2 lines — R=X, G=Y, B=Z
    axesHelper = createFatAxes();
    scene.add(axesHelper);
    addAxisLabels();

    // Handle resize
    const ro = new ResizeObserver(() => { if (buildTimelapse.active) applyTimelapseSize(); else handleResize(); invalidate(); });
    ro.observe(container);
    handleResize();
    sceneHost.attach({ scene, redraw: () => { toneDirty = true; invalidate(); }, eye: () => ({ camera, canvas: renderer.domElement }) });

    // Initialize sync contexts (must be after parent groups are created)
    initSyncContexts();
    initialized = true;
    sceneCtx.initialized = true;
    resultsCtx.initialized = true;

    // Initial sync
    syncNodes();
    syncElements();
    syncSupports();
    syncLoads();
    syncShells();

    // Set initial camera to match model type (flat 2D → front view, 3D → isometric)
    if (modelStore.nodes.size > 0) zoomToFit();

    // ── Invalidation-based render loop ──
    // Instead of running requestAnimationFrame every frame, we only render when
    // the scene is dirty (needsRender=true) or continuous rendering is required
    // (animations, keyboard navigation, or the user override flag).
    let needsRender = true;
    let sceneDirty = true;
    let batchesDirty = true;
    let dampingFrames = 0; // extra frames for OrbitControls damping to settle

    /** Check if any animation is currently active that requires continuous rendering */
    function isAnimating(): boolean {
      const dt = resultsStore.screen.diagram;
      const animDeformed = resultsStore.animateDeformed && dt === 'deformed' && !!resultsStore.screen.results3D;
      const animMode = dt === 'modeShape' && !!resultsStore.modalResult3D;
      const animBuckling = dt === 'bucklingMode' && !!resultsStore.bucklingResult3D;
      // Despiece is a one-shot pull-apart; keep rendering only while it plays.
      const animDespiece = dt === 'despiece' && !!resultsStore.results3D
        && (performance.now() - despieceStart) < DESPIECE_ANIM_MS + 80;
      const animBuild = buildTimelapse.active && buildTimelapse.playing;
      return animDeformed || animMode || animBuckling || animDespiece || animBuild;
    }

    /** Whether we need to keep the render loop running continuously */
    function needsContinuous(): boolean {
      return uiStore.continuousRendering || keysPressed.size > 0 || isAnimating() || dampingFrames > 0;
    }

    /*
     * At most ONE frame is ever pending, whoever asks for it.
     *
     * `renderOnce` clears `needsRender` on entry, and inside the same frame
     * `controls.update()` fires `change` whenever the camera moved, which
     * invalidates again. With two independent schedulers (here and the
     * "keep looping" request at the end of `renderOnce`) every frame that both
     * moved the camera and needed to continue queued TWO next frames, so a held
     * arrow key doubled the number of render chains on every tick: 2^n renders
     * of the scene per display frame after n frames, each one turning the camera
     * another step. Measured in viewport-perf.spec: 8192 renders in one half-second
     * keyboard-orbit window on the 24-member tower (65536 at 4x CPU throttling),
     * the main thread blocked up to 59 s in a GL call while the GPU process
     * drained the backlog, and input stalled behind it. The coalescer drops a
     * second request while one is pending, so the loop is one chain by
     * construction.
     */
    const frame = createFrameCoalescer<void>(__PUBLIC_FEATURES__.buildingModes ? () => { if (!sceneCover.on) renderOnce(); } : () => renderOnce());

    /** Mark the scene as needing a re-render and make sure a frame is pending. */
    function _invalidate() {
      needsRender = true;
      sceneDirty = true;
      frame.schedule();
    }

    /** A frame for the camera alone: nothing in the scene moved, so no object's matrix is worked out again. */
    function _invalidateCamera() {
      needsRender = true;
      frame.schedule();
    }
    // Expose invalidate to the outer scope for use in $effect blocks
    invalidate = _invalidate;
    invalidateCamera = _invalidateCamera;

    const _panVec = new THREE.Vector3();
    const _orbitSpherical = new THREE.Spherical();

    function handleKeyboardCamera() {
      if (keysPressed.size === 0) return;
      const dist = camera.position.distanceTo(controls.target);
      const boost = navShiftHeld ? 3 : 1;
      const panSpeed = dist * 0.012 * boost;   // scale with zoom level
      const orbitSpeed = 0.02 * boost;          // radians per frame

      // WASD — pan over the floor, relative to the camera. W/S move along the view's depth laid
      // flat; looking down from above that depth is vertical, so they use the screen's up instead
      // (laid flat it had shrunk to a sliver, and W/S barely moved the plan view).
      const fw = (keysPressed.has('w') ? 1 : 0) - (keysPressed.has('s') ? 1 : 0);
      const rt = (keysPressed.has('d') ? 1 : 0) - (keysPressed.has('a') ? 1 : 0);
      if (fw || rt) {
        // The camera's own axes in the world: right, screen-up, and back (it looks down its −back).
        const side = new THREE.Vector3(), screenUp = new THREE.Vector3(), back = new THREE.Vector3();
        camera.updateMatrixWorld();
        camera.matrixWorld.extractBasis(side, screenUp, back);
        const look = back.negate();
        const ahead = Math.abs(look.z) > 0.9 ? screenUp : look;
        ahead.z = 0;
        side.z = 0;
        if (ahead.lengthSq() > 1e-12) ahead.normalize();
        if (side.lengthSq() > 1e-12) side.normalize();
        const forward = _panVec.copy(ahead.multiplyScalar(fw * panSpeed)).add(side.multiplyScalar(rt * panSpeed));
        controls.target.add(forward);
        camera.position.add(forward);
      }

      if (!uiStore.planView3D) {
        // Q/E — vertical movement
        if (keysPressed.has('q')) {
          controls.target.z -= panSpeed;
          camera.position.z -= panSpeed;
        }
        if (keysPressed.has('e')) {
          controls.target.z += panSpeed;
          camera.position.z += panSpeed;
        }

        // Arrow keys — orbit around target
        _orbitSpherical.setFromVector3(
          camera.position.clone().sub(controls.target)
        );
        if (keysPressed.has('ArrowLeft')) _orbitSpherical.theta -= orbitSpeed;
        if (keysPressed.has('ArrowRight')) _orbitSpherical.theta += orbitSpeed;
        if (keysPressed.has('ArrowUp')) _orbitSpherical.phi = Math.max(0.1, _orbitSpherical.phi - orbitSpeed);
        if (keysPressed.has('ArrowDown')) _orbitSpherical.phi = Math.min(Math.PI - 0.1, _orbitSpherical.phi + orbitSpeed);
        if (keysPressed.has('ArrowLeft') || keysPressed.has('ArrowRight') || keysPressed.has('ArrowUp') || keysPressed.has('ArrowDown')) {
          camera.position.copy(controls.target).add(
            _panVec.setFromSpherical(_orbitSpherical)
          );
        }
      }
    }

    function renderOnce() {
      if (!needsRender && !needsContinuous()) return;
      needsRender = false;
      let dirty = sceneDirty || buildTimelapse.active || uiStore.continuousRendering;
      sceneDirty = false;

      // Keyboard camera movement
      handleKeyboardCamera();

      let timelapseInfo: ReturnType<typeof timelapseView.frame> = null;
      if (buildTimelapse.active) {
        const key = `${modelStore.modelVersion}|${uiStore.analysisMode}|${uiStore.viewportPresentation3D}`;
        if (key !== timelapseProjectKey) { timelapseProjectKey = key; timelapseProject = shouldProject2DModel(); }
        timelapseInfo = timelapseView.frame({
          scene, elementGroups, shellGroups: sceneCtx.shellGroups, supportGizmos, shellsParent,
          keep: new Set<THREE.Object3D>([elementsParent, shellsParent, supportsParent]),
          background: new Set<THREE.Object3D>([gridGroup, structuralGridGroup].filter((o): o is THREE.Object3D => !!o)),
          project2D: timelapseProject,
        }, camera, controls.target, performance.now());
      }

      controls.update();
      /* Markers follow the camera: see `applyNodeRadius`. Throttled on a
         material change so orbiting does not rebuild the instance buffer
         every frame. */
      if (camera && controls) {
        const d = camera.position.distanceTo(controls.target);
        if (lastNodeDist < 0 || Math.abs(d - lastNodeDist) > lastNodeDist * 0.08) {
          lastNodeDist = d;
          applyNodeRadius();
          dirty = true;
        }
        /*
         * The grid rebuilds when its LAYOUT would change, not when the camera has
         * moved some fraction of its distance.
         *
         * The distance heuristic was wrong in both directions: it rebuilt on orbits
         * that change nothing about a grid lying in a fixed plane, and it missed
         * zooms that cross a spacing threshold by less than its 8 % — which is how
         * the grid ended up looking like it only refreshed when a node was added,
         * because adding one is what forced the next rebuild. `gridLayout` is a
         * dozen arithmetic operations; asking it every frame costs nothing and is
         * exact.
         */
        if (uiStore.showGrid3D) {
          const key = gridKey(gridLayout(uiStore.gridSize3D, uiStore.gridExtent3D, gridView()));
          if (key !== lastGridKey) {
            lastGridKey = key;
            updateGrid();
            dirty = true;
          }
        }
      }
      // Keep ortho frustum synced when using orthographic camera
      if (camera === orthoCamera) syncOrthoFrustum();
      // Update clipping plane
      updateClippingPlane();

      // Tick down damping frames (OrbitControls damping settles over ~15-20 frames).
      // Stay in low-detail + pixelRatio=1 through the settle and restore crisp full
      // detail only on the final frame — otherwise releasing the orbit paid ~20
      // full-detail, full-DPR renders in a row.
      if (dampingFrames > 0) {
        dampingFrames--;
        if (dampingFrames === 0 && !isOrbiting) {
          if (!buildTimelapse.active) renderer.setPixelRatio(idlePixelRatio);
          setLowDetail(false);
          dirty = true;
        }
      }

      const _dt = resultsStore.screen.diagram;
      const _animDeformed = resultsStore.animateDeformed && _dt === 'deformed' && resultsStore.screen.results3D;
      const _animMode = _dt === 'modeShape' && resultsStore.modalResult3D;
      const _animBuckling = _dt === 'bucklingMode' && resultsStore.bucklingResult3D;
      const drawnBefore = resultsCtx.deformedGroup;
      if (_animDeformed || _animMode || _animBuckling) {
        if (_animMode || _animBuckling) {
          // Mode shapes always animate — syncDeformed handles the sin() internally
          syncDeformed();
        } else {
          const baseScale = resultsStore.deformedScale;
          const animScale = baseScale * deformedAnimationShare(performance.now(), resultsStore.animSpeed);
          resultsCtx.lastDeformedAnimScale = animScale;
          syncDeformed(animScale);
        }
      } else if (deformedGroup && resultsCtx.lastDeformedAnimScale !== null) {
        // Animation was running but conditions no longer met (model cleared, example changed, etc.)
        // Clean up immediately to avoid ghost deformed shape lingering until reactive effect fires
        _dropDeformed(resultsCtx);
        deformedGroup = null;
        resultsCtx.lastDeformedAnimScale = null;
      }

      if (resultsCtx.deformedGroup !== drawnBefore) dirty = true;
      else if (!dirty && (_animDeformed || _animMode || _animBuckling)) resultsCtx.deformedGroup?.updateMatrixWorld();

      // Despiece pull-apart (one-shot easeOutCubic 0→1, then static).
      if (_dt === 'despiece' && resultsStore.results3D) {
        const tNorm = Math.max(0, Math.min(1, (performance.now() - despieceStart) / DESPIECE_ANIM_MS));
        const sep = 1 - Math.pow(1 - tNorm, 3);
        if (resultsCtx.lastDespieceSep === null || Math.abs(sep - resultsCtx.lastDespieceSep) > 0.01 || sep >= 1) {
          resultsCtx.lastDespieceSep = sep;
          fbSep = sep;
        }
      } else if (resultsCtx.lastDespieceSep !== null) {
        resultsCtx.lastDespieceSep = null;
      }

      const _perfT0 = perfHud.on ? performance.now() : 0;
      nodesInstanced.setPixelRatio(renderer.getPixelRatio());
      if (toneDirty) { toneDirty = false; dirty = true; applyCategoryTones(); }
      const soloHidden = __PUBLIC_FEATURES__.proRcSheets && sceneHost.solo ? hideAllBut(scene) : null;
      if (dirty || soloHidden) batchesDirty = true;
      if (__PUBLIC_FEATURES__.proPlatesUnified && batchesDirty && !isOrbiting && dampingFrames === 0) {
        for (const b of [shellBatch, ...memberBatches]) b?.sync(buildTimelapse.active || !!soloHidden);
        batchesDirty = !!soloHidden;
      }
      if (dirty && loadsParent.visible && (uiStore.isMobile || labelsCleared)) {
        declutterLabels(loadsParent, camera, container.clientWidth, container.clientHeight, uiStore.isMobile);
        labelsCleared = uiStore.isMobile;
      }
      scene.matrixWorldAutoUpdate = dirty;
      try {
        renderer.render(scene, camera);
        if (import.meta.env.VITE_E2E === '1') {
          const lists = renderer.renderLists.get(scene, 0);
          let painted = false;
          if (shellContourActive()) painted = renderedShellContour(lists);
          else if (DIAGRAM_3D_TYPES.has(_dt)) painted = renderedResultLayer(lists, resultsCtx.diagramGroup);
          else if (_dt === 'none' && resultsStore.screen.showReactions) painted = renderedResultLayer(lists, resultsCtx.reactionGroup);
          else if (resultsCtx.colorMapApplied) {
            painted = renderedResultLayer(lists, resultsCtx.elementsBatched.mesh) ||
              [...resultsCtx.elementGroups.values()].some(group => renderedResultLayer(lists, group));
          } else painted = renderedResultLayer(lists, resultsCtx.deformedGroup);
          renderer.domElement.dataset.paintedResults = String(painted);
        }
        if (!soloHidden) splitView?.render();
        drawFreeBody3D();
        if (timelapseInfo && timelapseFrame) composeTimelapse(timelapseInfo);
        else renderInset();
      } finally {
        if (soloHidden) showAgain(soloHidden);
      }
      drawAxisGizmo();
      if (perfHud.on) {
        // GPU side: draw calls + triangles (renderer.info auto-resets per render,
        // so these are THIS frame's counts). Geometry/texture counts reveal
        // teardown/rebuild churn during edits (CPU sync), distinguishing the two.
        const _now = performance.now();
        perfAcc.renderMsSum += _now - _perfT0;
        perfAcc.frames++;
        if (perfAcc.lastFrameT) perfAcc.frameMsSum += _now - perfAcc.lastFrameT;
        perfAcc.lastFrameT = _now;
        if (_now - perfAcc.lastFlush > 250) {
          const f = perfAcc.frames || 1;
          perfHud = {
            on: true,
            // Monotonic window id. A spec measuring a gesture waits for this to advance
            // TWICE after the gesture starts: the first window straddles the gesture
            // boundary, the second lies entirely inside it.
            flush: perfHud.flush + 1,
            fps: perfAcc.frameMsSum > 0 ? Math.round(1000 / (perfAcc.frameMsSum / f)) : 0,
            renderMs: +(perfAcc.renderMsSum / f).toFixed(2),
            syncMs: +perfAcc.syncMs.toFixed(2), // CPU scene-sync since last flush
            calls: renderer.info.render.calls,
            tris: renderer.info.render.triangles,
            geos: renderer.info.memory.geometries,
            texs: renderer.info.memory.textures,
          };
          perfAcc.syncMs = 0; perfAcc.frames = 0; perfAcc.frameMsSum = 0;
          perfAcc.renderMsSum = 0; perfAcc.lastFlush = _now;
        }
      }

      // Keep looping if continuous rendering is needed (a no-op when an
      // invalidate during this frame already queued the next one).
      if (needsContinuous() || needsRender) {
        frame.schedule();
      } else if (perfHud.on) {
        // The loop is about to STOP. This viewport renders on demand, so the next
        // frame may be seconds away — and without this, that idle gap would be
        // charged to `frameMsSum` as if it were one frame interval, which is how a
        // 60fps orbit after a 1.2s pause used to report ~11fps. Zeroing `lastFrameT`
        // makes the `if (perfAcc.lastFrameT)` guard above skip that first interval.
        //
        // ONLY `lastFrameT`. Clearing the rest of the window (frames/sums/lastFlush)
        // looks tidier and is a trap: a mouse-driven gesture stops and restarts the
        // loop between input events, so a per-stop reset means the window never
        // reaches 250ms and the HUD stops flushing entirely mid-gesture. The window
        // must survive stutter; only the gap interval must not enter the timing.
        perfAcc.lastFrameT = 0;
      }
    }
    // Kick off the first frame
    frame.schedule();
    cancelRenderLoop = () => frame.cancel();

    // When OrbitControls interaction ends, allow damping frames to settle
    // During camera manipulation, drop to pixelRatio=1 so the GPU pushes ~4× fewer
    // pixels on retina displays. Restore on 'end' so the idle frame is crisp.
    // Slight aliasing during drag is acceptable — users perceive smoothness more
    // than pixel fidelity while rotating.
    const idlePixelRatio = window.devicePixelRatio;
    // Level-of-detail during orbit: only with the opt-in smooth orbit. Shells, members and
    // supports are drawn in batches (`three/shell-batch.ts`), so a model keeps its full detail
    // while the camera moves.
    function setLowDetail(on: boolean): void {
      const dt = resultsStore.screen.diagram;
      // Despiece manages element visibility itself (the original members are hidden
      // and the separated free-body overlay is drawn instead). The heavy-model LOD
      // fallback would force the batched wireframe visible during camera motion,
      // flashing the un-separated model over the free-body view — so skip LOD
      // entirely while Despiece is active. applyElementVisibility stays the authority.
      if (dt === 'despiece') return;
      const resultsColoringActive = !!resultsStore.screen.results3D
        && (dt === 'axialColor' || dt === 'colorMap' || dt === 'verification');
      // Opt-in "smooth orbit" forces the heavy-model low-detail path for any
      // model during camera motion (collapse to the single batched wireframe).
      const heavyModel = uiStore.smoothOrbit3D || (!__PUBLIC_FEATURES__.proPlatesUnified && isHeavyModel(
        {
          elements: modelStore.elements.size,
          shells: modelStore.plates.size + modelStore.quads.size,
          supports: modelStore.supports.size,
        },
        uiStore.renderMode3D,
      ));
      applyLowDetail(on, {
        nodesParent, supportsParent, loadsParent, resultsParent, shellsParent,
        localAxesParent,
        elementsParent,
        elementsBatchedMesh: elementsBatched.mesh,
        renderMode: uiStore.renderMode3D,
      }, { resultsColoringActive, heavyModel });
      resultsCtx.deformedSolids?.hideRest();
    }
    exitOrbitLOD = () => {
      isOrbiting = false;
      if (!buildTimelapse.active) renderer.setPixelRatio(idlePixelRatio);
      setLowDetail(false);
      invalidate();
    };
    /*
     * Where the camera is, for anyone who needs to ask. See
     * `lib/viewport3d/camera-probe.ts` for why this is a registry and not a
     * global: the viewport always ships, and the reserved `__stabileo…`
     * names may not appear in a production bundle.
     */
    setCameraProbe(() => {
      if (!camera || !controls) return null;
      const off = camera.position.clone().sub(controls.target);
      const polar = off.length() > 1e-9
        ? (Math.acos(Math.min(1, Math.max(-1, off.clone().normalize().dot(GLOBAL_Z)))) * 180) / Math.PI
        : 0;
      return {
        up: [camera.up.x, camera.up.y, camera.up.z] as [number, number, number],
        pos: [camera.position.x, camera.position.y, camera.position.z] as [number, number, number],
        target: [controls.target.x, controls.target.y, controls.target.z] as [number, number, number],
        polarDeg: polar,
      };
    });

    /* And where a world point lands on screen, through THIS camera. See the
       note in camera-probe.ts: the 2D transform answers this question in 3D
       with a confident wrong number. */
    setWorldProjector((x, y, z) => {
      if (!camera || !renderer) return null;
      const v = new THREE.Vector3(x, y, z).project(camera);
      const rect = renderer.domElement.getBoundingClientRect();
      return {
        x: rect.left + ((v.x + 1) / 2) * rect.width,
        y: rect.top + ((1 - v.y) / 2) * rect.height,
      };
    });

    controls.addEventListener('start', () => {
      isOrbiting = true;
      dampingFrames = 0;
      if (!buildTimelapse.active) renderer.setPixelRatio(1);
      setLowDetail(true);
    });
    controls.addEventListener('end', () => {
      isOrbiting = false;
      dampingFrames = 20;
      // Keep low-detail + pixelRatio=1 through the damping settle; renderOnce
      // restores full detail/DPR on the final settle frame (one crisp frame
      // instead of 20).
      invalidate();
    });

    // Listen for global zoom-to-fit event (dispatched by F key from Toolbar)
    const handleZoomToFitEvent = (e: Event) => { zoomToFit({ tight: (e as CustomEvent<{ tight?: boolean } | null>).detail?.tight === true }); }; // zoomToFit() calls invalidate() internally
    window.addEventListener('stabileo-zoom-to-fit', handleZoomToFitEvent);
    /*
     * The preset views, asked for from outside.
     *
     * PRO's phone bar draws the whole camera stack as one split button, and it
     * cannot call `setView` — that needs the live camera, which lives here. So
     * it dispatches and this answers, the same arrangement `zoom-to-fit`
     * already used. See `lib/pro/camera-actions.ts`.
     */
    window.addEventListener('stabileo-camera-view', handleCameraViewEvent);

    // Frame the selected joint — dispatched by the connections panel's inspect button. Same
    // window-event route the zoom-to-fit key already uses, so the panel needs no viewport ref.
    const handleZoomToJointEvent = () => { zoomToJoint(); };
    window.addEventListener('stabileo-zoom-to-joint', handleZoomToJointEvent);

    // Listen for camera restore event (dispatched on tab switch)
    const handleRestoreCamera = () => {
      const pos = uiStore.cameraPosition3D;
      const tgt = uiStore.cameraTarget3D;
      setCameraUp(camera);
      camera.position.set(pos.x, pos.y, pos.z);
      controls.target.set(tgt.x, tgt.y, tgt.z);
      if (camera === orthoCamera && uiStore.cameraOrthoZoom3D > 0) { orthoCamera.zoom = uiStore.cameraOrthoZoom3D; orthoCamera.updateProjectionMatrix(); }
      controls.update();
      invalidate();
    };
    window.addEventListener('stabileo-restore-camera-3d', handleRestoreCamera);

    // A saved view, asked for by the view panel: stand where it stood, look where it looked.
    const handleCameraSet = (e: Event) => {
      const v = (e as CustomEvent<{ position: { x: number; y: number; z: number }; target: { x: number; y: number; z: number }; orthoZoom?: number }>).detail;
      if (!v) return;
      setCameraUp(camera);
      camera.position.set(v.position.x, v.position.y, v.position.z);
      controls.target.set(v.target.x, v.target.y, v.target.z);
      if (v.orthoZoom && orthoCamera) { orthoCamera.zoom = v.orthoZoom; orthoCamera.updateProjectionMatrix(); }
      controls.update();
      invalidate();
    };
    window.addEventListener('stabileo-camera-set', handleCameraSet);

    // Frame what is selected — the magnifier. Same fit as the whole model, over its nodes only.
    const handleZoomToSelection = () => {
      // Every kind frames by its nodes: members by their ends, plates by their corners, supports and loads by where they sit.
      const ids = focusNodeIds(modelStore.model as never, {
        nodes: uiStore.selectedNodes, elements: uiStore.selectedElements, shells: uiStore.selectedShells,
        supports: uiStore.selectedSupports, loads: uiStore.selectedLoads,
      });
      if (ids.size === 0) return;
      const subset = new Map([...modelStore.nodes].filter(([id]) => ids.has(id)));
      if (subset.size === 1) {
        // One node has no extent to fit: about a third of the model around it (at least a metre),
        // so that walking through supports, nodal loads or nodes one by one keeps what each holds
        // in view.
        const [n] = subset.values();
        const xs = [...modelStore.nodes.values()];
        const span = (f: (p: { x: number; y: number; z?: number }) => number) => Math.max(...xs.map(f)) - Math.min(...xs.map(f));
        const pad = Math.max(0.5, 0.3 * Math.hypot(span((p) => p.x), span((p) => p.y), span((p) => p.z ?? 0)));
        subset.set(-1, { ...n!, id: -1, x: n!.x + pad });
        subset.set(-2, { ...n!, id: -2, x: n!.x - pad });
      }
      _zoomToFit(camera, controls, subset as never, orthoCamera, container);
      invalidate();
    };
    window.addEventListener('stabileo-zoom-to-selection', handleZoomToSelection);

    // Keyboard shortcuts for 3D viewport
    const handleKeyDown = (e: KeyboardEvent) => {
    if (!editorActive()) return;
      // Shift+P — toggle the dev perf HUD live (also persisted for next load). Only in development
      // and test builds, and never while typing: a capital P in a field used to switch it on, and
      // it stayed on through reloads.
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName));
      if (PERF_HUD_ALLOWED && !typing && e.key === 'P' && e.shiftKey) {
        perfHud = { ...perfHud, on: !perfHud.on };
        try { localStorage.setItem('stabileo_perf', perfHud.on ? '1' : '0'); } catch { /* ignore */ }
        invalidate();
        return;
      }
      if (e.key === 'Escape') {
        if (showCoordDialog) { cancelCoordDialog(); return; }
        if (uiStore.measureMode) { clearMeasureVisuals(); }
      }
      // "N" opens coordinate dialog when node tool is active (and no input is focused)
      if (e.key === 'n' && !e.altKey && uiStore.currentTool === 'node' && !showCoordDialog) {
        const active = document.activeElement;
        if (!active || (active.tagName !== 'INPUT' && active.tagName !== 'TEXTAREA' && active.tagName !== 'SELECT')) {
          e.preventDefault();
          openCoordDialog();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      sceneHost.attach(null);
      ghost?.dispose(); ghost = null; ghostFragment = null;
      previewGhost?.dispose(); previewGhost = null; previewFragment = null;
      initialized = false;
      cancelRenderLoop();
      ro.disconnect();
      /*
       * The context is released, not just the renderer's own objects.
       *
       * `dispose()` frees what Three.js allocated and leaves the **WebGL context itself alive**.
       * A browser allows only a small number of live contexts — around sixteen in Chromium — and
       * drops the oldest without warning once that is exceeded, which shows up as a viewport
       * that silently stops drawing with nothing in the console to explain it.
       *
       * `RebarViewport3D` has always done this and carries the same reasoning. This viewport did
       * not, and the omission is easy to miss precisely because it costs nothing until the
       * count is reached: with one context per page nothing goes wrong, and the failure appears
       * only after a workspace has been opened and closed enough times.
       *
       * Doing it here is also the cheaper of the two orders: releasing the context frees the
       * back buffer that `preserveDrawingBuffer: true` keeps alive for the PNG export, which is
       * the most expensive thing this renderer holds.
       */
      renderer.forceContextLoss();
      renderer.dispose();
      controls.dispose();
      window.removeEventListener('stabileo-zoom-to-fit', handleZoomToFitEvent);
      window.removeEventListener('stabileo-camera-view', handleCameraViewEvent);
      window.removeEventListener('stabileo-zoom-to-joint', handleZoomToJointEvent);
      window.removeEventListener('stabileo-restore-camera-3d', handleRestoreCamera);
      window.removeEventListener('stabileo-camera-set', handleCameraSet);
      window.removeEventListener('stabileo-zoom-to-selection', handleZoomToSelection);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keydown', onNavKeyDown);
      window.removeEventListener('keyup', onNavKeyUp);
      window.removeEventListener('blur', releaseNavKeys);
      document.removeEventListener('visibilitychange', onNavHidden);
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  });

  // ═══════════════════════════════════════════════════════════════
  //  SYNC CONTEXT — shared mutable state for scene-sync + results-sync
  // ═══════════════════════════════════════════════════════════════

  // Context objects (initialized in onMount, used by sync functions)
  let sceneCtx: SceneSyncContext;
  let resultsCtx: ResultsSyncContext;

  function initSyncContexts() {
    sceneCtx = {
      initialized: false,
      nodesParent, elementsParent, supportsParent, loadsParent, resultsParent, shellsParent, scene,
      nodesInstanced, elementsBatched, elementsPicking, elementGroups, supportGizmos,
      shellGroups: new Map(),
      loadGroup: null,
      localAxesGroup: null,
      offsetVizGroup: null,
      shellOffsetVizGroup: null,
      localAxesParent,
      colorMapApplied: false,
    };
    resultsCtx = {
      initialized: false,
      resultsParent, scene,
      elementGroups,
      elementsBatched,
      shellGroups: sceneCtx.shellGroups,
      offsetGuides: () => [sceneCtx.offsetVizGroup, sceneCtx.shellOffsetVizGroup],
      riding: () => ({
        drawn: [sceneCtx.loadGroup, resultsCtx.nodeLabelsGroup, resultsCtx.elementLabelsGroup, resultsCtx.lengthLabelsGroup, resultsCtx.shellLabelsGroup],
        placed: [...supportGizmos.values(), ...(footingsGroup?.children ?? [])],
      }),
      deformedGroup: null, diagramGroup: null, overlayDiagramGroup: null,
      reactionGroup: null, constraintForcesGroup: null, nodeLabelsGroup: null, elementLabelsGroup: null, lengthLabelsGroup: null, shellLabelsGroup: null, verificationLabelsGroup: null,
      lastDeformedAnimScale: null, lastDespieceSep: null,
      colorMapApplied: false,
    };
  }

  // ── Perf HUD (dev measurement only) ──────────────────────────────
  // Decides whether the 3D slowdown is CPU-bound (scene sync per edit) or
  // GPU-bound (draw calls / fill rate). Enable with ?perf in the URL or
  // localStorage.stabileo_perf='1', or toggle live with Shift+P. Zero cost when
  // off (perfTimed early-returns; the render block is guarded). Not for prod.
  /** The HUD is a development tool: development and test builds only, never the released app. */
  const PERF_HUD_ALLOWED = import.meta.env.DEV || import.meta.env.VITE_E2E === '1';
  let perfHud = $state<{ on: boolean; flush: number; fps: number; renderMs: number; syncMs: number; calls: number; tris: number; geos: number; texs: number }>({
    on: PERF_HUD_ALLOWED && (() => { try { return new URLSearchParams(location.search).has('perf') || localStorage.getItem('stabileo_perf') === '1'; } catch { return false; } })(),
    flush: 0, fps: 0, renderMs: 0, syncMs: 0, calls: 0, tris: 0, geos: 0, texs: 0,
  });
  // Non-reactive accumulators so the HUD's own reactivity doesn't perturb the measurement.
  const perfAcc = { syncMs: 0, frames: 0, frameMsSum: 0, renderMsSum: 0, lastFlush: 0, lastFrameT: 0 };
  function perfTimed<T>(fn: () => T): T {
    if (!perfHud.on) return fn();
    const t0 = performance.now();
    const r = fn();
    perfAcc.syncMs += performance.now() - t0;
    return r;
  }

  // Thin wrappers that delegate to extracted modules + keep local refs in sync.
  // Wrapped in perfTimed so the HUD can attribute per-edit CPU cost to scene sync.
  function syncNodes() { perfTimed(() => _syncNodes(sceneCtx)); toneDirty = true; }
  function syncElements() { perfTimed(() => _syncElements(sceneCtx)); toneDirty = true; }
  function syncSupports() { perfTimed(() => _syncSupports(sceneCtx)); restDeformed(); toneDirty = true; }
  function syncLoads() { perfTimed(() => _syncLoads(sceneCtx)); restDeformed(); toneDirty = true; }
  function syncShells() { perfTimed(() => _syncShells(sceneCtx)); restDeformed(); toneDirty = true; }
  /** What a sync has just drawn at rest gives way again to a deformed shape on screen. */
  function restDeformed() { resultsCtx?.deformedSolids?.hideRest(); }
  /** Set by every rebuild of a category's objects: the next frame draws them in their state again. */
  let toneDirty = true;
  function applyCategoryTones() {
    const s = (c: ViewCategory) => viewCategories.state(c);
    const planned = [elementsParent, nodesParent, shellsParent, supportsParent, loadsParent?.getObjectByName('loadsContainer')];
    clearPlanCut(planned);
    toneObject(elementsParent, s('members'));
    toneObject(nodesParent, s('nodes'));
    toneObject(shellsParent, s('shells'));
    toneObject(supportsParent, s('supports'));
    toneObject(loadsParent, s('loads'));
    for (const g of [resultsCtx?.nodeLabelsGroup, resultsCtx?.elementLabelsGroup, resultsCtx?.shellLabelsGroup]) toneObject(g, s('labels'));
    toneObject(underlaysGroup, s('underlays'));
    for (const [obj, c] of sceneHost.toned) toneObject(obj, s(c));
    const storey = storeyAt(modelStore.grid?.levels ?? [], uiStore.nodeCreateZ);
    const cut = uiStore.planView3D && uiStore.planCutZ !== null
      ? planCutFor(uiStore.nodeCreateZ, { lowest: storey.lowest, ceiling: storey.ceiling !== null, below: uiStore.planBelow, topZ: planClipZ(uiStore.planCutZ) }) : null;
    toneBelowPlanCut(planned, cut, [shellsParent], cut && uiStore.analysisMode === 'pro' ? circulationShellKeys() : undefined);
    nodesInstanced.setClipBelow(cut?.below === 'hidden' ? cut.nodeFloorZ : null);
    elementsBatched.setPlanFloor(cut ? cut.keepFromZ ?? cut.floorZ : null, cut?.below ?? 'hidden');
    restDeformed();
  }
  // Decorative overlays (member/shell local-axis triads, offset viz) fully rebuild
  // on every call. The nodes $effect re-runs them on every modelVersion bump, i.e.
  // every node-drag tick. Suppress them while a node is being dragged (the cheap,
  // signature-diffed node/element/shell syncs still run so the geometry follows the
  // cursor) and run them once on drag-end (finalizeDecorAfterDrag) so they snap to
  // the final position. 'always'-mode triads + offset arms are the dominant
  // remaining per-tick cost; this removes it from the drag.
  function syncLocalAxes() { if (draggedNodeId3D !== null) return; perfTimed(() => _syncLocalAxes(sceneCtx)); }
  function syncMemberOffsets() { if (draggedNodeId3D !== null) return; perfTimed(() => _syncMemberOffsets(sceneCtx)); restDeformed(); }
  function syncShellOffsets() { if (draggedNodeId3D !== null) return; perfTimed(() => _syncShellOffsets(sceneCtx)); restDeformed(); }
  /** Run the drag-suppressed decorative syncs once after a node drag finishes. */
  function finalizeDecorAfterDrag() {
    // The concrete followed the drag at a lower rate: drawn once more where the node was left.
    setGeometryDrag(false);
    syncElements();
    syncShells();
    syncLocalAxes();
    syncMemberOffsets();
    syncShellOffsets();
    invalidate();
  }
  function syncSelection() {
    _syncSelection(sceneCtx);
    restDeformed();
    // Drawn as members, a shell shows its offset while selected (`shell-members.ts`).
    if (meshHidden()) syncShellOffsets();
    // Re-apply color map if active (syncSelection overwrites element colors)
    const dt = resultsStore.screen.diagram;
    if (resultsStore.screen.results3D && (dt === 'axialColor' || dt === 'colorMap' || dt === 'verification')) {
      syncColorMap3D();
    }
  }
  /*
   * ── The despiece ───────────────────────────────────────────────
   * Drawn on a 2D canvas over the scene, projected through the camera on every render, with the
   * same drawing as the 2D view and the figures. The 3D glyphs it replaces (cones and arcs at
   * world size) piled into blobs at every joint.
   */
  let fbCanvas: HTMLCanvasElement | null = $state(null);
  // The layer mounts with the despiece: draw on it as soon as it is there.
  $effect(() => { if (fbCanvas) invalidate(); });
  let fbSep = 0;
  let fbDrawn = false;
  const fbV = new THREE.Vector3();
  const fbView = new THREE.Vector3();
  function drawFreeBody3D(): void {
    if (!fbCanvas || !container) return;
    const g = themedContext(fbCanvas);
    if (!g) return;
    const on = resultsStore.diagramType === 'despiece' && !!resultsStore.results3D && !buildTimelapse.active && (!__PUBLIC_FEATURES__.proRcSheets || !sceneHost.solo);
    if (!on) {
      if (fbDrawn) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, fbCanvas.width, fbCanvas.height); fbDrawn = false; }
      return;
    }
    const w = container.clientWidth, h = container.clientHeight, dpr = window.devicePixelRatio || 1;
    if (fbCanvas.width !== Math.round(w * dpr) || fbCanvas.height !== Math.round(h * dpr)) {
      fbCanvas.width = Math.round(w * dpr); fbCanvas.height = Math.round(h * dpr);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, fbCanvas.width, fbCanvas.height);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const r3d = resultsStore.results3D!;
    // An envelope or a magnitude is no state of equilibrium: its pieces, and a note saying so.
    const fbNote = despieceNote3D(r3d);
    const fbActs = despieceDrawsActions(fbNote);
    const data = freeBodyActions3D({
      elements: modelStore.elements, nodes: modelStore.nodes, forces: fbActs ? r3d.elementForces : [], reactions: fbActs ? r3d.reactions ?? [] : [],
      sections: modelStore.sections, project2D: shouldProject2DModel(), leftHand: uiStore.axisConvention3D === 'leftHand',
      basis: uiStore.despieceBasis, resultant: uiStore.despieceCombineVectors, showReactions: resultsStore.showReactions,
      loads: displayedLoads3D(r3d),
      loadText: (v, q) => loadQuantity(v, q, 1, uiStore.unitSystem),
      negligible: 0.02,
      loadMode: uiStore.despieceLoadMode === 'resultant' ? 'resultant' : 'all',
    });
    camera.getWorldDirection(fbView);
    drawFreeBody({
      ctx: g,
      toScreen: (p) => { fbV.set(p.x, p.y, p.z ?? 0).project(camera); return { x: (fbV.x + 1) / 2 * w, y: (1 - fbV.y) / 2 * h }; },
      towardViewer: (d) => -(d.x * fbView.x + d.y * fbView.y + (d.z ?? 0) * fbView.z),
      members: data.members, nodes: data.nodes, ends: data.ends, supports: data.supports,
      loads: uiStore.despieceLoadMode !== 'off' ? data.loads : [],
      mode: uiStore.despieceVectorMode,
      sep: fbSep,
      planar: false,
      focus: freeBodyFocus(data.members, uiStore.selectedElements, uiStore.selectedNodes),
      hint: t('despiece.selectToSee'),
      note: despieceNoteText(fbNote),
      fmt: (v, q) => fixedQuantity(v, q, 1, uiStore.unitSystem),
      labelPx: 10.5 * Math.max(0.6, uiStore.despieceLabelSize),
      arrowPx: 32 * Math.max(0.5, uiStore.despieceVectorSize),
    });
    fbDrawn = true;
  }


  function syncDeformed(scaleOverride?: number) {
    const was = resultsCtx.deformedSolids;
    _syncDeformed(resultsCtx, scaleOverride);
    if (resultsCtx.deformedSolids !== was) toneDirty = true;
    deformedGroup = resultsCtx.deformedGroup;
  }
  function syncDiagrams3D() {
    try {
      _syncDiagrams3D(resultsCtx);
    } catch (error) {
      if (!(error instanceof Error) || error.message !== DIAGRAM_EXTREMA_UNAVAILABLE) throw error;
      uiStore.toast(t(DIAGRAM_EXTREMA_UNAVAILABLE), 'error');
    }
  }
  function syncColorMap3D() {
    _syncColorMap3D(resultsCtx);
    sceneCtx.colorMapApplied = resultsCtx.colorMapApplied;
  }
  function syncVerificationLabels() {
    _syncVerificationLabels(resultsCtx);
  }
  function syncReactions() {
    _syncReactions(resultsCtx);
  }
  function syncConstraintForces() {
    _syncConstraintForces(resultsCtx);
  }
  function syncLabels3D() {
    _syncLabels3D(resultsCtx);
    restDeformed();
    toneDirty = true;
  }

  // ─── Clear stress query when leaving stress mode ────────────
  $effect(() => {
    if (uiStore.selectMode !== 'stress') {
      resultsStore.stressQuery = null;
    }
  });
  $effect(() => {
    if (!resultsStore.results3D && uiStore.selectMode === 'stress' && !uiStore.liveCalc) {
      uiStore.selectMode = 'elements';
    }
  });

  // ─── Reactive effects ────────────────────────────────────────
  const sceneHeld = () => __PUBLIC_FEATURES__.proPlatesUnified && meshRunning();
  // Hiding or isolating in the view (store/view-state): the scene and every overlay on it
  // are rebuilt from the visible part of the model. Nothing in the model changes.
  $effect(() => {
    if (sceneHeld()) return;
    viewVisibility.version;
    void viewCategories.hiddenKey;
    untrack(() => {
      syncNodes(); syncElements(); syncSupports(); syncLoads(); syncShells();
      syncLocalAxes(); syncDiagrams3D(); syncDeformed(); syncLabels3D(); syncReactions(); syncColorMap3D(); syncVerificationLabels();
    });
    invalidate();
  });

  $effect(() => {
    void viewCategories.version;
    toneDirty = true;
    invalidate();
  });

  $effect(() => { if (__PUBLIC_FEATURES__.proRcSheets && sceneHost.solo) untrack(() => { handleMouseLeave(); uiStore.clearSelection(); }); });
  // The colours by element: a change of scheme or colour, of how members are coloured, or of what an element is.
  const colourGroups = $derived(byElement() ? colourSignature(modelStore.model.groups) : '');
  $effect(() => {
    if (sceneHeld()) return;
    void modelColours.version; void uiStore.elementColorMode; void uiStore.analysisMode; void colourGroups; void theme.current;
    untrack(() => { syncElements(); syncShells(); syncSelection(); resultsCtx?.deformedSolids?.recolor(); });
    invalidate();
  });

  // Meshed plates as pieces or with their mesh: only the drawing changes.
  $effect(() => {
    if (sceneHeld()) return;
    void uiStore.platesShowMesh;
    if (__PUBLIC_FEATURES__.proPlatesUnified) {
      void resultsStore.results3D;
      untrack(() => { syncShells(); syncNodes(); syncLoads(); syncLabels3D(); });
    } else {
      syncShells();
    }
    invalidate();
  });

  $effect(() => {
    if (sceneHeld()) return;
    modelStore.nodes;
    syncNodes();
    syncElements(); // elements depend on nodes for position
    syncSupports();
    syncLoads();
    syncShells(); // shells depend on node positions
    invalidate();
  });

  $effect(() => {
    if (sceneHeld()) return;
    modelStore.elements;
    syncElements();
    syncLoads(); // loads reference elements
    invalidate();
  });

  $effect(() => {
    if (sceneHeld()) return;
    modelStore.plates;
    modelStore.quads;
    uiStore.renderMode3D; // flat ↔ extruded slab rebuild
    uiStore.planView3D;
    syncShells();
    invalidate();
  });

  // The slabs and walls as members or as their mesh (`shell-members.ts`): results arriving or
  // cleared, the view's switch, the model crossing the size, all redraw them and the mesh's nodes.
  $effect(() => {
    if (sceneHeld()) return;
    meshHidden();
    untrack(() => { syncShells(); syncNodes(); syncShellOffsets(); });
    invalidate();
  });

  $effect(() => {
    if (sceneHeld()) return;
    uiStore.renderMode3D;
    syncElements();
    syncLoads();
    invalidate();
  });

  $effect(() => {
    modelStore.modelVersion;
    uiStore.analysisMode;
    syncResultsProjection();
    invalidate();
  });

  $effect(() => {
    if (sceneHeld()) return;
    modelStore.supports;
    uiStore.showSupports;
    void viewVisibility.version;
    syncSupports();
    invalidate();
  });

  /*
   * The labels drawn in the scene (loads, reactions, displacements, lengths) are written in
   * the unit system chosen under Settings: they read it from canvas-units, set here, and are
   * rebuilt when it changes (the effects that build them track it).
   */
  $effect(() => { setCanvasUnitSystem(uiStore.unitSystem); });

  // The member tool's target ring belongs to that tool only.
  $effect(() => {
    if (uiStore.currentTool !== 'element') { drawFeedback.setTarget(null); invalidate(); }
  });

  // The reader's label size: one shader uniform every label sprite reads.
  $effect(() => {
    setLabelScale3D(uiStore.labelScale);
    invalidate();
  });

  $effect(() => {
    if (sceneHeld()) return;
    modelStore.loads;
    uiStore.unitSystem;
    uiStore.showLoads3D;
    uiStore.hideLoadsWithDiagram;
    uiStore.momentStyle3D;
    resultsStore.screen.diagram;
    syncLoads();
    invalidate();
  });

  $effect(() => {
    resultsStore.screen.results3D;
    resultsStore.screen.diagram;
    resultsStore.deformedScale;
    uiStore.unitSystem;
    resultsStore.modalResult3D;
    resultsStore.activeModeIndex;
    // Quick/exact, and the displacement labels "show displacements" adds.
    deformedView.exact;
    resultsStore.showDeformedValues;
    uiStore.renderMode3D;
    // A time-history instant is drawn through the deformed view; scrubbing re-syncs it.
    timeHistoryView.step;
    timeHistoryView.shown;
    timeHistoryView.result;
    resultsStore.bucklingResult3D;
    resultsStore.activeBucklingMode;
    const animating = resultsStore.animateDeformed;
    const dt = resultsStore.screen.diagram;
    if (resultsCtx) resultsCtx.lastDeformedAnimScale = null;
    // Mode shapes and buckling modes always animate from the render loop
    if (dt === 'modeShape' || dt === 'bucklingMode') { invalidate(); return; }
    // Always sync deformed to clean up old geometry when diagram type changes.
    // When animation is active AND we're still showing deformed, the render
    // loop will keep updating — but syncDeformed is idempotent (removes + recreates).
    syncDeformed();
    invalidate();
  });

  // When animation state changes, kick the render loop
  $effect(() => {
    resultsStore.animateDeformed;
    resultsStore.animSpeed;
    invalidate();
  });

  // Despiece (free-body) activation: restart the one-shot pull-apart; the render
  // loop builds/animates it and cleans up when the diagram type changes away.
  $effect(() => {
    const dt = resultsStore.diagramType;
    resultsStore.results3D;
    if (dt === 'despiece') {
      despieceStart = performance.now();
      if (resultsCtx) resultsCtx.lastDespieceSep = null;
    } else if (uiStore.despieceInspect) {
      uiStore.despieceInspect = null; // clear stale inspection when leaving despiece
    }
    invalidate();
  });

  // Hide the real member meshes while despiece is active (the overlay draws its
  // own separated members + ghost remnants). Picking helpers stay raycastable.
  // This is the SINGLE authority for element-mesh visibility: it also depends on
  // model identity + render mode so it re-runs (after the sync effects above,
  // which are defined earlier and therefore flush first) on every model load /
  // example switch / edit / render-mode change. That guarantees a stale
  // `visible = false` left by despiece can never persist on a signature-matched
  // reused group — the root cause of the intermittent partial 3D render.
  $effect(() => {
    const hide = resultsStore.diagramType === 'despiece';
    modelStore.modelVersion; modelStore.nodes; modelStore.elements; // re-assert after re-sync
    // …and after a selection, whose highlight restyles (and shows) the member meshes.
    uiStore.selectedElements; uiStore.selectedNodes;
    applyElementVisibility(elementGroups, elementsBatched?.mesh, elementsParent, hide, uiStore.renderMode3D === 'wireframe');
    resultsCtx?.deformedSolids?.hideRest();
    invalidate();
  });

  /*
   * The build timelapse opens on the sections, from an isometric view, with nothing selected
   * and the pan tool armed (a click on the picture must not edit the model). It draws at its
   * format's size into its own picture; closing it puts the render mode, the tool, the size and
   * every mesh back. The camera is left where the turn ended, as after any other view change.
   */
  let renderModeBeforeTimelapse: typeof uiStore.renderMode3D | null = null;

  /** The size the timelapse renders at: the viewport's, or the video format's. */
  function timelapseSize(): { w: number; h: number } {
    const f = buildTimelapse.format;
    if (f !== 'screen') return FORMAT_SIZE[f];
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    return { w: Math.round(container.clientWidth * dpr), h: Math.round(container.clientHeight * dpr) };
  }

  function applyTimelapseSize(): void {
    if (!renderer || !container || !timelapseFrame) return;
    const { w, h } = timelapseSize();
    if (!w || !h) return;
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    timelapseAspect = w / h;
    perspCamera.aspect = timelapseAspect;
    perspCamera.updateProjectionMatrix();
    syncOrthoFrustum();
    setLineResolution(w, h);
    timelapseFrame.resize(w, h);
    // Shown whole inside the viewport, at its own proportions (letterboxed).
    const k = Math.min(container.clientWidth / w, container.clientHeight / h);
    timelapseFrame.canvas.style.width = `${Math.floor(w * k)}px`;
    timelapseFrame.canvas.style.height = `${Math.floor(h * k)}px`;
  }

  /**
   * Iso view, framed for the timelapse's picture: the structure's bounding sphere fits the
   * narrower of the two angles, so a tall 9:16 frame takes the model whole and a wide one is not
   * left with the margin the fit keeps for labels and loads, which the timelapse does not draw.
   * It sits below the title's band, so the names of the top levels do not run under the title.
   */
  function frameTimelapse(): void {
    setView('iso');
    const project = shouldProject2DModel();
    const box = new THREE.Box3();
    const add = (id: number) => {
      const n = modelStore.nodes.get(id);
      if (n) { const p = projectNodeToScene(n, project); box.expandByPoint(new THREE.Vector3(p.x, p.y, p.z)); }
    };
    for (const e of modelStore.elements.values()) { add(e.nodeI); add(e.nodeJ); }
    for (const s of [...modelStore.plates.values(), ...modelStore.quads.values()]) for (const id of s.nodes) add(id);
    if (box.isEmpty()) { controls.update(); return; }
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const dir = camera.position.clone().sub(controls.target).normalize();
    const vfov = (perspCamera.fov * Math.PI) / 180;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * (timelapseAspect ?? perspCamera.aspect));
    // A sphere is generous upright (models are lower than they are long), so a wide frame can
    // come in closer; a tall frame is limited across, where a long model is as wide as its sphere.
    const { w, h } = timelapseSize();
    const band = buildTimelapse.texts && h > 0 ? Math.min(0.3, titleBand(w, h) / h) : 0;
    const dist = (Math.max(sphere.radius, 0.5) / Math.sin(Math.min(vfov, hfov) / 2)) * (hfov < vfov ? 1.02 : 0.88) / (1 - band);
    const up = camera.up.clone().addScaledVector(dir, -camera.up.dot(dir));
    const halfH = camera === orthoCamera ? Math.max(1, dist * 0.5) : dist * Math.tan(vfov / 2);
    const lift = up.lengthSq() > 1e-12 ? up.normalize().multiplyScalar(band * halfH) : up.set(0, 0, 0);
    controls.target.copy(sphere.center).add(lift);
    camera.position.copy(sphere.center).addScaledVector(dir, dist).add(lift);
    if (camera === orthoCamera) syncOrthoFrustum();
    controls.update();
  }

  function composeTimelapse(info: NonNullable<ReturnType<typeof timelapseView.frame>>): void {
    timelapseFrame!.draw(renderer.domElement, {
      title: buildTimelapse.title.trim() || modelStore.model.name || t('timelapse.title'),
      subtitle: buildTimelapse.subtitle,
      phase: info.phase,
      counter: tp('timelapse.counter', { n: info.started, total: info.pieces }),
      progress: info.progress,
      closing: info.closing,
      style: buildTimelapse.style,
      texts: buildTimelapse.texts,
    });
  }

  /** Puts the picture's canvas in the stage. */
  function mountTimelapseFrame(node: HTMLElement) {
    timelapseFrame ??= createTimelapseCompositor();
    node.appendChild(timelapseFrame.canvas);
    applyTimelapseSize();
    return { destroy() { timelapseFrame?.canvas.remove(); } };
  }

  $effect(() => {
    const on = buildTimelapse.active;
    untrack(() => {
      if (on && renderModeBeforeTimelapse === null) {
        renderModeBeforeTimelapse = uiStore.renderMode3D;
        toolBeforeTimelapse = uiStore.currentTool;
        uiStore.renderMode3D = 'sections';
        uiStore.currentTool = 'pan';
        uiStore.clearSelection();
        timelapseFrame ??= createTimelapseCompositor();
        applyTimelapseSize();
        frameTimelapse();
      } else if (!on && renderModeBeforeTimelapse !== null) {
        timelapseView.restore(scene);
        uiStore.renderMode3D = renderModeBeforeTimelapse;
        if (toolBeforeTimelapse) uiStore.currentTool = toolBeforeTimelapse;
        renderModeBeforeTimelapse = null;
        toolBeforeTimelapse = null;
        timelapseAspect = null;
        renderer.setPixelRatio(window.devicePixelRatio);
        handleResize();
        applyElementVisibility(elementGroups, elementsBatched?.mesh, elementsParent, resultsStore.diagramType === 'despiece', uiStore.renderMode3D === 'wireframe');
      }
    });
    invalidate();
  });
  // A new format changes the picture's shape, and the texts the band left clear: frame the model again.
  $effect(() => {
    buildTimelapse.format; buildTimelapse.texts;
    untrack(() => {
      if (!buildTimelapse.active || renderModeBeforeTimelapse === null) return;
      applyTimelapseSize();
      frameTimelapse();
    });
    invalidate();
  });
  if (__PUBLIC_FEATURES__.buildingModes) $effect(() => { if (!sceneCover.on) untrack(() => invalidate?.()); });

  // A scrub or an option change while paused redraws the frame. Not while it plays: the loop
  // is already drawing every frame, and an invalidate then starts a second frame chain.
  $effect(() => {
    buildTimelapse.shownTime; buildTimelapse.order; buildTimelapse.duration; buildTimelapse.cleanBackground;
    buildTimelapse.style; buildTimelapse.texts; buildTimelapse.title; buildTimelapse.subtitle; buildTimelapse.highlight; buildTimelapse.entry;
    if (!buildTimelapse.playing) invalidate();
  });
  onDestroy(() => { if (buildTimelapse.active) buildTimelapse.close(); });

  // Despiece option changes (vector mode / basis / sizes / reactions) must redraw
  // immediately — the render loop's despiece pass rebuilds when the signature
  // changes (no mouse movement needed).
  $effect(() => {
    uiStore.despieceVectorMode; uiStore.despieceBasis;
    uiStore.despieceVectorSize; uiStore.despieceLabelSize;
    uiStore.despieceCombineVectors; uiStore.despieceLoadMode; modelStore.loads;
    resultsStore.showReactions; uiStore.despieceInspect;
    invalidate();
  });

  $effect(() => {
    resultsStore.screen.results3D;
    resultsStore.screen.diagram;
    resultsStore.diagramScale;
    resultsStore.showDiagramValues;
    diagramSides.towardLocal; diagramSides.inverted; // rebuild diagrams immediately on toggle (no re-solve)
    resultsStore.overlayResults3D;
    resultsStore.screen.envelopeActive;
    resultsStore.screen.envelope3D;
    uiStore.unitSystem; // value labels are in the chosen units
    displayUnits.decimals; // and with the decimals the reader set
    syncDiagrams3D();
    invalidate();
  });

  $effect(() => {
    resultsStore.screen.results3D;
    resultsStore.screen.diagram;
    resultsStore.colorMapKind;
    resultsStore.shellContourComponent;
    contourOptions.signature;
    // Isoline values are printed at the labels' size.
    if (contourOptions.style !== 'fill') uiStore.labelScale;
    discretizationStore.showMap;
    discretizationStore.estimate;
    // Deformed contours follow the deformed view's scale.
    if (contourOptions.onDeformed) resultsStore.deformedScale;
    // Shell meshes rebuild on render-mode / geometry change → re-apply contour.
    uiStore.renderMode3D;
    modelStore.plates;
    modelStore.quads;
    // Geometry refs (Maps are replaced on structural edits), NOT modelVersion —
    // that bumps on load/material edits too and was recoloring + rebuilding the
    // heatmap on every keystroke while a color map was active.
    modelStore.nodes;
    modelStore.elements;
    // Also react to verification store changes for 'verification' color map.
    // `.design` and `.providedRevision` were missing: a baseline-only or
    // reinforcement-only change left the overlay painted with the previous state.
    verificationStore.concrete;
    verificationStore.steel;
    verificationStore.design;
    verificationStore.providedRevision;
    verificationStore.demandRevision;
    verificationStore.analysisRevision;
    syncColorMap3D();
    syncVerificationLabels();
    invalidate();
  });

  $effect(() => {
    resultsStore.screen.results3D;
    uiStore.unitSystem;
    resultsStore.screen.showReactions;
    syncReactions();
    invalidate();
  });

  $effect(() => {
    resultsStore.constraintForces3D;
    uiStore.unitSystem;
    resultsStore.showConstraintForces;
    syncConstraintForces();
    invalidate();
  });

  $effect(() => {
    uiStore.selectedNodes;
    uiStore.selectedElements;
    uiStore.selectedSupports;
    uiStore.selectedShells;
    // Colouring by section, material or group repaints the members' base colours.
    uiStore.elementColorMode;
    if (uiStore.elementColorMode === 'byGroup') modelStore.model.groups;
    syncSelection();
    resultsCtx?.deformedSolids?.recolor();
    invalidate();
  });

  // Local-axis triads: driven by localAxesMode3D (always / selected / never).
  // The selection is NOT listed explicitly: syncLocalAxes reads it only in
  // 'selected' mode (nested reads are tracked), so 'always' mode does not
  // dispose + rebuild every triad on each selection click.
  $effect(() => {
    if (sceneHeld()) return;
    uiStore.localAxesMode3D;
    uiStore.shellAxesMode3D;
    uiStore.analysisMode;
    uiStore.planView3D;
    modelStore.nodes;
    modelStore.elements;
    modelStore.plates;
    modelStore.quads;
    modelStore.modelVersion;
    syncLocalAxes();
    invalidate();
  });

  // Member-offset preview: ghost centerline + offset line + rigid arms.
  $effect(() => {
    if (sceneHeld()) return;
    modelStore.elements;
    modelStore.nodes;
    modelStore.modelVersion;
    uiStore.analysisMode;
    uiStore.renderMode3D;
    uiStore.planView3D;
    syncMemberOffsets();
    invalidate();
  });

  // Shell-offset preview: rigid arms + ghost outline of the offset surface.
  $effect(() => {
    if (sceneHeld()) return;
    modelStore.plates;
    modelStore.quads;
    modelStore.nodes;
    modelStore.modelVersion;
    uiStore.analysisMode;
    uiStore.renderMode3D;
    uiStore.planView3D;
    syncShellOffsets();
    invalidate();
  });

  $effect(() => {
    if (sceneHeld()) return;
    modelStore.nodes;
    modelStore.elements;
    uiStore.showNodeLabels3D;
    uiStore.showElementLabels3D;
    uiStore.showLengths3D;
    uiStore.unitSystem;
    // What a member label says, and the names it may read.
    viewState.memberLabel;
    modelStore.sections;
    modelStore.materials;
    // Labels on the chosen entities follow the selection.
    if (viewState.labelsOnSelection) { uiStore.selectedNodes; uiStore.selectedElements; }
    viewState.labelsOnSelection;
    syncLabels3D();
    invalidate();
  });

  // Constraints, member ends and notes, beside the members.
  let viewOverlaysGroup: THREE.Group | null = null;
  $effect(() => {
    if (sceneHeld()) return;
    void modelStore.nodes; void modelStore.elements; void modelStore.model.constraints; void modelStore.notes;
    void viewState.showConstraints; void viewState.showMemberEnds; void viewState.labelsOnSelection; void viewVisibility.version;
    if (viewState.showMemberEnds && viewState.labelsOnSelection) void uiStore.selectedElements;
    if (!scene) return;
    viewOverlaysGroup = syncViewOverlays(scene, viewOverlaysGroup, shouldProject2DModel());
    invalidate();
  });

  // The footings, at their founding levels (PRO).
  let footingsGroup: THREE.Group | null = null;
  // Text, so a new run that says the same of every footing draws nothing again.
  const footingStatus = $derived(uiStore.analysisMode === 'pro' && modelStore.model.footings.size ? JSON.stringify([...foundationResults.status]) : '[]');
  $effect(() => {
    const list = uiStore.analysisMode === 'pro' ? modelStore.model.footings.values() : [];
    const nodes = modelStore.nodes;
    const color = byElement() ? modelColours.hex('footing') : undefined;
    const status = new Map(JSON.parse(footingStatus) as Array<[number, RowStatus]>);
    if (!scene) return;
    footingsGroup = syncFootings(scene, footingsGroup, list, nodes, color, status);
    restDeformed();
    invalidate();
  });

  // The background drawings, each at its level (PRO).
  let underlaysGroup: THREE.Group | null = null;
  $effect(() => {
    const list = uiStore.analysisMode === 'pro' ? modelStore.underlays : [];
    const z = uiStore.workingPlane === 'XY' ? underlayLevelFor(list, uiStore.nodeCreateZ) ?? uiStore.nodeCreateZ : null;
    if (!scene) return;
    underlaysGroup = syncUnderlays(scene, underlaysGroup, list, z, underlayView.all || (modelStore.grid?.levels.length ?? 0) < 2);
    toneDirty = true;
    invalidate();
  });

  // The plan of formwork over the storey in the plan view (PRO): slabs, cuts, names, stairs, loads.
  let slabSymbolsGroup: THREE.Group | null = null;
  $effect(() => {
    void modelStore.modelVersion; void modelStore.model.groups; void i18n.locale;
    void uiStore.selectedElements; void uiStore.selectedShells; void uiStore.selectedPlates;
    const on = uiStore.analysisMode === 'pro' && uiStore.planView3D;
    const ceiling = on ? storeyAt(modelStore.grid?.levels ?? [], uiStore.nodeCreateZ).ceiling : null;
    if (!scene) return;
    if (slabSymbolsGroup) { scene.remove(slabSymbolsGroup); disposeObject(slabSymbolsGroup); slabSymbolsGroup = null; }
    if (!on) { invalidate(); return; }
    const picked = new Set(untrack(() => selectedPhysical()).filter((g) => g.physical.kind === 'stair' || g.physical.kind === 'ramp').map((g) => g.id));
    slabSymbolsGroup = planSymbols(uiStore.nodeCreateZ, ceiling?.z ?? uiStore.nodeCreateZ, picked);
    if (slabSymbolsGroup) scene.add(slabSymbolsGroup);
    invalidate();
  });

  // The building drawn as built in the solid and sections views (PRO): ribbed and hollow-core slabs, steps.
  let detailGroup: THREE.Group | null = null;
  $effect(() => {
    void modelStore.modelVersion; void modelStore.model.groups; void buildingView.stairs; void modelColours.version; void uiStore.elementColorMode; void uiStore.selectedPlates;
    const asBuilt = asBuiltShown();
    // What is a load and not a shell (a stair as loads, an infill, a partition) is drawn in every PRO view but the plan, which draws it its own way.
    const on = asBuilt || (uiStore.analysisMode === 'pro' && !uiStore.planView3D);
    if (!scene) return;
    if (detailGroup) { scene.remove(detailGroup); disposeObject(detailGroup); detailGroup = null; }
    if (on) { const d = buildingDetailSpecs(asBuilt); detailGroup = buildBuildingDetail(d.slabs, d.stairs, d.walls); if (detailGroup) { dimBuildingDetail(detailGroup, untrack(deformedOnScreen)); scene.add(detailGroup); } }
    if (sceneCtx) ghostDetailedSlabs(sceneCtx);
    restDeformed();
    invalidate();
  });

  // The joints a review found, marked where they are, and the pass sweeping the model (PRO).
  let jointMarksGroup: THREE.Group | null = null;
  $effect(() => {
    const on = jointReview.marks && uiStore.analysisMode === 'pro';
    const state = { findings: on ? jointReview.findings : [], dismissed: jointReview.dismissed, hovered: jointReview.hovered, fixed: on ? jointReview.fixed : [], sweep: on ? jointReview.sweep : null };
    if (!scene) return;
    jointMarksGroup = syncJointMarks(scene, jointMarksGroup, state, untrack(shouldProject2DModel));
    invalidate();
  });

  // The use zones over their floors, coloured by use, state or intensity (PRO).
  let useZonesGroup: THREE.Group | null = null;
  $effect(() => {
    const mode = uiStore.analysisMode === 'pro' ? useZoneMap.mode : 'off';
    const zones = [...modelStore.model.groups.values()].filter((g) => g.kind === 'loadZone' && !isInternalZone(g));
    const nodes = modelStore.nodes;
    if (!scene) return;
    useZonesGroup = syncUseZoneMap(scene, useZonesGroup, zones, nodes, mode);
    invalidate();
  });

  // The structural grid, drawn on the active level (PRO).
  function syncStructGrid() {
    const grid = uiStore.analysisMode === 'pro' ? modelStore.grid : undefined;
    const z = uiStore.workingPlane === 'XY' ? uiStore.nodeCreateZ : null;
    if (!scene) return;
    structuralGridGroup = syncStructuralGrid(scene, structuralGridGroup, grid, z, laidExtent(uiStore.analysisMode === 'pro' ? modelStore.underlays : []));
  }
  $effect(() => {
    void modelStore.grid; void uiStore.analysisMode; void uiStore.workingPlane; void uiStore.nodeCreateZ; void modelStore.underlays;
    syncStructGrid();
    invalidate();
  });

  // Reactive grid: update when working plane, grid size, nodeCreateZ change
  $effect(() => {
    uiStore.workingPlane;
    uiStore.nodeCreateZ;
    uiStore.gridSize3D;
    uiStore.gridExtent3D;
    uiStore.showGrid3D;
    updateGrid();
    invalidate();
  });

  // Reactive axes visibility: gizmo replaces world-origin axes in Basic 3D and PRO
  $effect(() => {
    const show = uiStore.showAxes3D;
    const mode = uiStore.analysisMode;
    // Hide world-origin axes in Basic 3D and PRO (gizmo replaces them)
    const hideWorldAxes = is3DWorkspace(mode);
    if (axesHelper) axesHelper.visible = show && !hideWorldAxes;
    for (const s of axisLabelSprites) s.visible = show && !hideWorldAxes;
    // Gizmo visibility follows the setting
    if (gizmoCanvas) gizmoCanvas.style.display = show ? 'block' : 'none';
    invalidate();
  });
  $effect(() => {
    void axesStore.frame;
    if (axesHelper) {
      const visible = axesHelper.visible;
      scene.remove(axesHelper);
      disposeObject(axesHelper);
      for (const s of axisLabelSprites) { scene.remove(s); s.material.map?.dispose(); s.material.dispose(); }
      axesHelper = createFatAxes();
      axesHelper.visible = visible;
      scene.add(axesHelper);
      addAxisLabels();
      for (const s of axisLabelSprites) s.visible = visible;
    }
    invalidate();
  });

  // Reactive clipping plane: invalidate when clipping settings change
  $effect(() => {
    uiStore.clippingEnabled;
    uiStore.clippingAxis;
    uiStore.clippingPosition;
    uiStore.planView3D;
    uiStore.planCutZ;
    invalidate();
  });

  // Cancel pending element when tool changes
  $effect(() => {
    uiStore.currentTool;
    untrack(() => cancelPendingElement());
  });

  /*
   * Rings around what has been picked: the first node of a member, the corners of a plate (or
   * the nodes any other pick is collecting). Follows the nodes if they move.
   */
  $effect(() => {
    const pick = uiStore.shellNodePick;
    const ids = uiStore.currentTool === 'element' && drawState.memberStart !== null ? [drawState.memberStart]
      : pick.active || (pick.target === 'quad' && pick.picked.length > 0) ? pick.picked : [];
    const pts: THREE.Vector3[] = [];
    for (const id of ids) {
      const n = modelStore.nodes.get(id);
      if (n) pts.push(new THREE.Vector3(n.x, n.y, n.z ?? 0));
    }
    drawFeedback.setPicked(pts);
    if (pts.length === 0) drawFeedback.setPreview([], null);
    invalidate();
  });

  // ─── Stress query marker in 3D viewport ─────────────────────
  let stressMarkerGroup: THREE.Group | null = null;

  $effect(() => {
    const sq = resultsStore.stressQuery;

    // Remove old marker
    if (stressMarkerGroup) {
      resultsParent.remove(stressMarkerGroup);
      disposeObject(stressMarkerGroup);
      stressMarkerGroup = null;
    }

    if (!sq || !resultsStore.queryable3D || !initialized) return;

    stressMarkerGroup = new THREE.Group();
    const pos = new THREE.Vector3(sq.worldX, sq.worldY, sq.worldZ ?? 0);

    // Sphere marker at query position
    const sphereGeo = new THREE.SphereGeometry(0.08, 16, 12);
    const sphereMat = new THREE.MeshBasicMaterial({
      color: 0xff4488,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
    });
    const sphere = new THREE.Mesh(sphereGeo, sphereMat);
    sphere.position.copy(pos);
    sphere.renderOrder = 2;
    stressMarkerGroup.add(sphere);

    // Cross lines (3 orthogonal lines through the point)
    const crossLen = 0.15;
    const crossMat = new THREE.LineBasicMaterial({ color: 0xff4488, depthTest: false });
    for (const dir of [GLOBAL_X, GLOBAL_Y, GLOBAL_Z]) {
      const pts = [
        pos.clone().sub(dir.clone().multiplyScalar(crossLen)),
        pos.clone().add(dir.clone().multiplyScalar(crossLen)),
      ];
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(lineGeo, crossMat);
      line.renderOrder = 2;
      stressMarkerGroup.add(line);
    }

    // Label
    const label = createTextSprite('σ', '#ff4488', 32);
    label.position.copy(pos).add(new THREE.Vector3(0.12, 0.12, 0));
    label.renderOrder = 2;
    stressMarkerGroup.add(label);

    resultsParent.add(stressMarkerGroup);
    invalidate();
  });

  // Clean up measurement visuals when measureMode is toggled off
  $effect(() => {
    if (!uiStore.measureMode) {
      clearMeasureVisuals();
      invalidate();
    }
  });

  // ═══════════════════════════════════════════════════════════════
  //  INTERACTION
  // ═══════════════════════════════════════════════════════════════

  function updateMouseNDC(e: MouseEvent) {
    if (!container) return;
    const rect = container.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  // ─── Context menu (right-click) ──────────────────────────
  /**
   * A right DRAG pans the view and must not open the menu; a right CLICK opens it. Where the
   * browser fires the menu event on the press (Chrome on macOS) nothing has moved yet, so the
   * menu waits for the release and opens only if the pointer stayed put; where it fires on the
   * release, the distance is already known.
   */
  let rightDownAt: { x: number; y: number } | null = null;
  let rightHeld = false;
  let pendingMenu: MouseEvent | null = null;
  const RIGHT_CLICK_PX = 5;
  function onRightDown(e: PointerEvent) { if (e.button === 2) { rightDownAt = { x: e.clientX, y: e.clientY }; rightHeld = true; pendingMenu = null; } }
  function onRightUp(e: PointerEvent) {
    if (e.button !== 2) return;
    rightHeld = false;
    const moved = rightDownAt ? Math.hypot(e.clientX - rightDownAt.x, e.clientY - rightDownAt.y) : 0;
    const pending = pendingMenu;
    pendingMenu = null;
    if (pending && moved <= RIGHT_CLICK_PX) openContextMenu3D(pending);
  }
  function handleContextMenu3D(e: MouseEvent) {
    e.preventDefault();
    if (!onView(e, container, renderer?.domElement)) { rightDownAt = null; return; }
    if (rightHeld) { pendingMenu = e; return; }
    if (rightDownAt && Math.hypot(e.clientX - rightDownAt.x, e.clientY - rightDownAt.y) > RIGHT_CLICK_PX) { rightDownAt = null; return; }
    rightDownAt = null;
    openContextMenu3D(e);
  }
  function openContextMenu3D(e: MouseEvent) {
    if (uiStore.viewerMode) return;
    if (planDraw.active) { planDraw.pause(); return; }
    updateMouseNDC(e);
    if (!camera) return;
    raycaster.setFromCamera(mouse, camera);
    raycaster.camera = camera;

    // Raycast nodes first, then elements
    const nodeHits = raycaster.intersectObjects(nodesParent.children, true);
    for (const hit of nodeHits) {
      const ud = resolveHitUserData(hit);
      if (ud?.type === 'node') {
        uiStore.contextMenu = { x: e.clientX, y: e.clientY, nodeId: ud.id };
        return;
      }
    }

    const elemHits = raycaster.intersectObjects(elementsParent.children, true);
    for (const hit of elemHits) {
      const ud = resolveHitUserData(hit);
      if (ud?.type === 'element') {
        uiStore.contextMenu = { x: e.clientX, y: e.clientY, elementId: ud.id };
        return;
      }
    }

    // Clicked empty space → context menu without specific entity
    uiStore.contextMenu = { x: e.clientX, y: e.clientY };
  }

  function handleMouseDown(e: MouseEvent) {
    if (!onView(e, container, renderer?.domElement)) { forgetGizmoPress(axesHit3D); mouseDownPos = { x: Infinity, y: Infinity }; return; }
    if (uiStore.showAxes3D && pressOnGizmo(e, axesHit3D)) return;
    // Placing: the model is view-only; a click (not a drag, which orbits) places.
    if (placementStore.active) { if (e.button === 0) mouseDownPos = { x: e.clientX, y: e.clientY }; return; }
    if (e.button === 0) {
      mouseDownPos = { x: e.clientX, y: e.clientY };

      const tool = uiStore.currentTool;

      // In select/pan tool: check for node drag or box select initiation
      if (tool === 'select' || tool === 'pan') {
        /*
         * A press on a node is only a drag CANDIDATE, and only while nodes are what a click
         * selects. It used to push an undo state and select the node here, and the release
         * without movement undid that state: the click never reached the selection (in PRO a
         * node could not be picked at all), the previous selection came back, and the redo
         * history was lost. The drag now starts on the first real movement (below, in the move
         * handler); a release before that is a plain click.
         */
        // A handle of the selected load's stretch takes the press first.
        const stretch = tool === 'select' && !uiStore.viewerMode ? activeStretchHandles() : null;
        const end = stretch && camera ? handleUnder(stretch, camera, container.getBoundingClientRect(), e.clientX, e.clientY) : null;
        if (stretch && end) {
          stretchDrag = { h: stretch, end, moved: false };
          controls.enabled = false;
          return;
        }
        const nodeId = tool === 'select' && !uiStore.viewerMode && uiStore.selectsKind('nodes') ? findNodeHit(e) : null;

        if (nodeId !== null) {
          controls.enabled = false;
          draggedNodeId3D = nodeId;
          dragMoved3D = false;
          dragStartWorld3D = getGroundIntersection(e);
        } else if (tool === 'select') {
          // Always start box select candidate — distinguish click vs drag in mouseUp
          const rect = container.getBoundingClientRect();
          const mx = e.clientX - rect.left;
          const my = e.clientY - rect.top;
          boxSelect3D = { startX: mx, startY: my, endX: mx, endY: my, additive: e.shiftKey };
          lassoPath = viewState.lasso ? [{ x: mx, y: my }] : [];
          controls.enabled = false;
          // This is a box-select, not an orbit — undo the low-detail/low-res
          // state that OrbitControls 'start' just engaged, and re-render so the
          // model stays fully visible (not a dark cleared buffer) during the drag.
          exitOrbitLOD();
        }
      }
    }
  }

  // ─── Ground plane intersection for node creation ──────────
  function getGroundIntersection(e: MouseEvent): THREE.Vector3 | null {
    updateMouseNDC(e);
    if (!camera) return null;
    return _getGroundIntersection(raycaster, mouse, camera, uiStore.workingPlane, uiStore.nodeCreateZ);
  }

  /**
   * A point on the working plane, snapped: onto an intersection or an axis of the structural
   * grid when one is within a few pixels (PRO, horizontal plane), else to the drawing grid.
   */
  /** The point drawn last, for the perpendicular snap: the member's first node, else the one node selected. */
  function osnapFrom(): { x: number; y: number } | null {
    const id = drawState.memberStart ?? (uiStore.selectedNodes.size === 1 ? [...uiStore.selectedNodes][0]! : null);
    const n = id !== null ? modelStore.nodes.get(id) : undefined;
    return n ? { x: n.x, y: n.y } : null;
  }

  function snapToStructure(pos: THREE.Vector3): { x: number; y: number; z: number; label?: string; mode?: string } {
    // A point of the background drawing on this level, of the kinds turned on, within a few pixels.
    if (uiStore.analysisMode === 'pro' && uiStore.snapToAxes && uiStore.workingPlane === 'XY' && modelStore.underlays.length > 0 && camera && container) {
      const tol = worldPerPixel(camera, pos, container.clientHeight) * 10;
      const on = underlayLevelFor(modelStore.underlays, uiStore.nodeCreateZ);
      const hit = on === null ? null : osnapUnderlays(modelStore.underlays, pos.x, pos.y, tol, on, uiStore.osnapModes, osnapFrom());
      if (hit) return { x: hit.x, y: hit.y, z: uiStore.nodeCreateZ, label: t(`osnap.${hit.mode}`), mode: hit.mode };
    }
    const grid = uiStore.analysisMode === 'pro' && uiStore.snapToAxes && uiStore.workingPlane === 'XY' ? modelStore.grid : undefined;
    if (grid && camera && container) {
      const tol = worldPerPixel(camera, pos, container.clientHeight) * 10;
      const hit = snapToAxes(grid, pos.x, pos.y, tol);
      if (hit) {
        const s = uiStore.snapWorld3D(hit.x, hit.y, pos.z);
        // On an axis, the other coordinate still follows the drawing grid.
        return hit.kind === 'intersection' ? { x: hit.x, y: hit.y, z: s.z, label: hit.label }
          : { x: Math.abs(hit.x - pos.x) < 1e-9 ? s.x : hit.x, y: Math.abs(hit.y - pos.y) < 1e-9 ? s.y : hit.y, z: s.z, label: hit.label };
      }
    }
    return uiStore.snapWorld3D(pos.x, pos.y, pos.z);
  }

  /** What a box, a lasso or a pick near the pointer can take: shown, and in the plan view inside the storey. */
  const planShown = new Map<string, { src: Map<number, unknown>; key: string; out: Map<number, unknown> }>();
  function inPlan<T>(type: 'node' | 'element', src: Map<number, T>): Map<number, T> {
    if (!uiStore.planView3D) return src;
    const key = `${planCutVersion()}:${modelStore.modelVersion}`;
    const c = planShown.get(type);
    if (c && c.src === src && c.key === key) return c.out as Map<number, T>;
    const out = new Map([...src].filter(([id]) => !underPlanFloor({ type, id })));
    planShown.set(type, { src: src as Map<number, unknown>, key, out });
    return out;
  }
  const visibleNodes = () => inPlan('node', shownNodes());
  const visibleElements = () => inPlan('element', shownElements());
  let columnSnapCache: { key: string; points: ReturnType<typeof columnSnapPoints>; beams: ReturnType<typeof beamSnapPoints>; nodes: Array<{ x: number; y: number }> } | null = null;
  /** Where the pointer rested on a snap point, and since when: half a second there picks it up for tracking. */
  let resting: { x: number; y: number; since: number } | null = null;
  function restOn(p: { x: number; y: number }) {
    const now = performance.now();
    if (!resting || Math.hypot(resting.x - p.x, resting.y - p.y) > 1e-6) { resting = { x: p.x, y: p.y, since: now }; return; }
    if (now - resting.since > 450) planDraw.acquire({ x: p.x, y: p.y });
  }
  let trackLines: Array<{ from: { x: number; y: number }; axis: 'x' | 'y' }> = [];
  function planDrawPoint(e: MouseEvent): { x: number; y: number; mode?: string; label?: string } | null {
    trackLines = [];
    const ground = getGroundIntersection(e);
    if (!ground || !camera || !container) return null;
    if (planDraw.capturing) return { x: ground.x, y: ground.y };
    const free = { x: Math.round(ground.x * 100) / 100, y: Math.round(ground.y * 100) / 100 };
    const sn = planDraw.snap;
    if (!sn.on) return free;
    const tol = worldPerPixel(camera, ground, container.clientHeight) * 10;
    const z = planDraw.z;
    let best: { x: number; y: number; d: number; mode: string; label: string } | null = null;
    const offer = (x: number, y: number, mode: string, label: string) => {
      const d = Math.hypot(x - ground.x, y - ground.y);
      if (d <= tol && (!best || d < best.d)) best = { x, y, d, mode, label };
    };
    const key = `${modelStore.modelVersion}:${z}`;
    if (columnSnapCache?.key !== key) columnSnapCache = { key, points: columnSnapPoints(z), beams: beamSnapPoints(z), nodes: [...modelStore.nodes.values()].filter((n) => Math.abs((n.z ?? 0) - z) < 1e-6).map((n) => ({ x: n.x, y: n.y })) };
    const kindMode = (k: 'corner' | 'face' | 'center') => (k === 'corner' ? 'endpoint' : k === 'face' ? 'midpoint' : 'center');
    if (sn.column) for (const p of columnSnapCache.points) offer(p.x, p.y, kindMode(p.kind), `planDraw.snap.${kindMode(p.kind)}`);
    if (sn.beam) for (const p of columnSnapCache.beams) offer(p.x, p.y, kindMode(p.kind), `planDraw.snap.beam.${kindMode(p.kind)}`);
    if (sn.node) for (const n of columnSnapCache.nodes) offer(n.x, n.y, 'node', 'planDraw.snap.node');
    let near: { x: number; y: number } | null = null;
    if (sn.template && modelStore.underlays.length) {
      const on = underlayLevelFor(modelStore.underlays, uiStore.nodeCreateZ);
      const last = planDraw.points[planDraw.points.length - 1] ?? null;
      const hit = on === null ? null : osnapUnderlays(modelStore.underlays, ground.x, ground.y, tol, on, uiStore.osnapModes, last);
      if (hit && hit.mode === 'nearest') near = hit;
      else if (hit) offer(hit.x, hit.y, hit.mode, `osnap.${hit.mode}`);
    }
    const b = best as { x: number; y: number; d: number; mode: string; label: string } | null;
    if (b) { restOn(b); return { x: b.x, y: b.y, mode: b.mode, label: t(b.label) }; }
    resting = null;
    if (near) return { x: near.x, y: near.y, mode: 'nearest', label: t('osnap.nearest') };
    if (planDraw.aids.track && planDraw.acquired.length) {
      const tr = tracked(ground, planDraw.acquired, tol);
      if (tr.lines.length) { trackLines = tr.lines; return { x: tr.p.x, y: tr.p.y, mode: 'tracking', label: t('aids.track') }; }
    }
    if (sn.axes && modelStore.grid) {
      const hit = snapToAxes(modelStore.grid, ground.x, ground.y, tol);
      if (hit?.kind === 'intersection') return { x: hit.x, y: hit.y, mode: 'intersection', label: hit.label };
      if (hit) return { x: hit.x, y: hit.y, mode: 'axis', label: hit.label };
    }
    if (sn.grid) { const s = uiStore.snapWorld3D(ground.x, ground.y, z); return { x: s.x, y: s.y, mode: 'grid' }; }
    return free;
  }
  let planHint = $state<{ snap: { sx: number; sy: number; mode: string; label?: string } | null; outlines: string[]; frames: string[]; guides: Array<{ x1: number; y1: number; x2: number; y2: number }>; acquired: Array<{ x: number; y: number }>; mx: number; my: number; text: string; sides: Array<{ x1: number; y1: number; x2: number; y2: number; mx: number; my: number; kind: 'held' | 'free'; label?: string }>; empty: Array<{ points: string; x: number; y: number }> } | null>(null);
  let planHintFrame = 0;
  let planHintEvent: MouseEvent | null = null;
  let planLast: { cx: number; cy: number; p: { x: number; y: number; mode?: string; label?: string } | null } | null = null;
  function schedulePlanHint(e: MouseEvent) {
    planHintEvent = e;
    if (planHintFrame) return;
    planHintFrame = requestAnimationFrame(() => {
      planHintFrame = 0;
      const ev = planHintEvent; planHintEvent = null;
      if (!ev || !container || !planDraw.active) { planHint = null; return; }
      const p = planDrawPoint(ev);
      planDraw.hover = p ? { x: p.x, y: p.y } : null;
      planLast = { cx: ev.clientX, cy: ev.clientY, p };
      refreshPlanHint(ev.clientX, ev.clientY, p);
    });
  }
  function refreshPlanHint(cx: number, cy: number, p: { x: number; y: number; mode?: string; label?: string } | null) {
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const z = planDraw.z;
    const outlines = planDraw.outlines.map((o) => o.map((q) => { const s = projectToScreen(q.x, q.y, z); return `${s.x},${s.y}`; }).join(' '));
    const h = planDraw.hover;
    const snap = h && p?.mode ? (() => { const s = projectToScreen(h.x, h.y, z); return { sx: s.x, sy: s.y, mode: p.mode!, ...(p.label ? { label: p.label } : {}) }; })() : null;
    const len = planDraw.rubber;
    const into = planDraw.frames;
    const frames = (into?.outlines ?? []).map((o) => o.map((q) => { const s = projectToScreen(q.x, q.y, z); return `${s.x},${s.y}`; }).join(' '));
    const text = planDraw.typed ? `${planDraw.typed} ${unitLabel('length', uiStore.unitSystem)} ⏎` : into?.text ?? planDraw.size ?? (len !== null ? fixedQuantity(len, 'length', 2, uiStore.unitSystem) : '');
    // Each side of the slab the next click gives: what carries it, solid and named; free, dashed; a side partly carried, both.
    const sides = planDraw.slabEdges.flatMap((ed) => {
      const at = (t: number) => projectToScreen(ed.a.x + (ed.b.x - ed.a.x) * t, ed.a.y + (ed.b.y - ed.a.y) * t, z);
      const seg = (lo: number, hi: number, kind: 'held' | 'free', label?: string) => { const a = at(lo), b = at(hi), m = at((lo + hi) / 2); return { x1: a.x, y1: a.y, x2: b.x, y2: b.y, mx: m.x, my: m.y, kind, ...(label ? { label } : {}) }; };
      if (ed.support !== 'free') return [seg(0, 1, 'held', t(`planDraw.support.${ed.support}`))];
      const held = ed.held ?? [];
      const out = held.map(([lo, hi]) => seg(lo, hi, 'held'));
      let from = 0;
      for (const [lo, hi] of held) { if (lo > from + 1e-6) out.push(seg(from, lo, 'free')); from = Math.max(from, hi); }
      if (from < 1 - 1e-6) out.push(seg(from, 1, 'free', t('planDraw.support.free')));
      return out;
    });
    // Tracking lines across the view through the points picked up, and the polar ray from the last point.
    const far = 1e3;
    const guides = trackLines.map((l) => {
      const a = l.axis === 'x' ? projectToScreen(l.from.x, l.from.y - far, z) : projectToScreen(l.from.x - far, l.from.y, z);
      const b = l.axis === 'x' ? projectToScreen(l.from.x, l.from.y + far, z) : projectToScreen(l.from.x + far, l.from.y, z);
      return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
    });
    const lastPt = planDraw.points[planDraw.points.length - 1];
    if (planDraw.aids.polar && lastPt && h && planDraw.typing) {
      const deg = Math.atan2(h.y - lastPt.y, h.x - lastPt.x) * 180 / Math.PI;
      if (Math.abs(deg / planDraw.aids.polarStep - Math.round(deg / planDraw.aids.polarStep)) < 1e-6) {
        const a = projectToScreen(lastPt.x, lastPt.y, z), d = Math.hypot(h.x - lastPt.x, h.y - lastPt.y) || 1;
        const b = projectToScreen(lastPt.x + (h.x - lastPt.x) / d * far, lastPt.y + (h.y - lastPt.y) / d * far, z);
        guides.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
      }
    }
    const acquired = planDraw.acquired.map((q) => { const s = projectToScreen(q.x, q.y, z); return { x: s.x, y: s.y }; });
    const empty = planDraw.emptyPanels.map((p) => { const c = projectToScreen(p.center.x, p.center.y, z); return { points: p.outline.map((q) => { const s = projectToScreen(q.x, q.y, z); return `${s.x},${s.y}`; }).join(' '), x: c.x, y: c.y }; });
    planHint = { snap, outlines, frames, guides, acquired, mx: cx - rect.left, my: cy - rect.top, text, sides, empty };
  }
  $effect(() => {
    void planDraw.points; void planDraw.typed; void planDraw.column.b; void planDraw.column.h; void planDraw.column.angle; void planDraw.column.fixedPoint;
    void planDraw.beam.width; void planDraw.beam.align; void planDraw.kind; void planDraw.column.mode; void planDraw.beam.mode;
    void planDraw.column.as; void planDraw.column.typology; void planDraw.column.wallThickness; void planDraw.column.wallAlign;
    if (!planDraw.active) { planHint = null; return; }
    untrack(() => { if (planLast) refreshPlanHint(planLast.cx, planLast.cy, planLast.p); });
  });

  // ─── Placement ─────────────────────────────────────────────
  let ghost: PlacementGhost | null = null;
  let ghostFragment: unknown = null;

  /*
   * The placement target, once per animation frame: every mousemove ran a recursive raycast and
   * bumped the revision, where the ordinary hover is throttled the same way.
   */
  let pendingPlacementHover: MouseEvent | null = null;
  let placementHoverFrame = 0;
  function schedulePlacementHover(e: MouseEvent) {
    pendingPlacementHover = e;
    if (placementHoverFrame) return;
    placementHoverFrame = requestAnimationFrame(() => {
      placementHoverFrame = 0;
      const ev = pendingPlacementHover;
      pendingPlacementHover = null;
      if (ev && placementStore.active && placementStore.follow) placementHover(ev);
    });
  }

  /** The pointer's target while placing: a node under it, else the snapped working-plane point. */
  function placementHover(e: MouseEvent) {
    const nodeId = findNodeHit(e);
    if (nodeId !== null) {
      const n = modelStore.nodes.get(nodeId);
      if (n) { placementStore.setTarget([n.x, n.y, n.z ?? 0], `${t('placement.node')} ${nodeId}`, true); return; }
    }
    const pos = getGroundIntersection(e);
    if (!pos) return;
    const p = snapToStructure(pos);
    placementStore.setTarget([p.x, p.y, p.z], p.label ?? '');
  }

  $effect(() => {
    void placementStore.revision;
    if (!scene) return;
    if (!placementStore.active || !placementStore.fragment) {
      ghost?.hide();
      // The next placement sets its fragment again, even if it is this one (a second paste).
      ghostFragment = null;
      invalidate();
      return;
    }
    if (!ghost) ghost = new PlacementGhost(scene);
    if (ghostFragment !== placementStore.fragment) { ghost.setFragment(placementStore.fragment); ghostFragment = placementStore.fragment; }
    const target = placementStore.target;
    const size = camera && container ? worldPerPixel(camera, new THREE.Vector3(...target), container.clientHeight) * 10 : 0.3;
    ghost.update(placementStore.transform(), target, placementStore.mergePreview().welds, size, placementStore.onNode);
    invalidate();
  });

  // The edit preview: copies a panel would make, and points it would mark.
  let previewGhost: PlacementGhost | null = null;
  let previewFragment: unknown = null;
  $effect(() => {
    void editPreview.revision;
    if (!scene) return;
    const frag = editPreview.fragment;
    if (!frag && editPreview.points.length === 0) { previewGhost?.hide(); invalidate(); return; }
    if (!previewGhost) previewGhost = new PlacementGhost(scene, 0x7fd17f);
    if (frag && previewFragment !== frag) { previewGhost.setFragment(frag); previewFragment = frag; }
    previewGhost.showCopies(frag ? editPreview.transforms : [], editPreview.points);
    invalidate();
  });

  let aiGhost: PlacementGhost | null = null;
  let aiSolids: THREE.Group | null = null;
  let aiGhostExtent = '';
  let aiGhostFramedAt = 0;
  $effect(() => {
    void livePreview.revision;
    if (!scene) return;
    const frag = livePreview.fragment;
    disposePreviewSolids(aiSolids);
    aiSolids = null;
    if (!frag) { aiGhost?.hide(); aiGhostExtent = ''; invalidate(); return; }
    if (!aiGhost) aiGhost = new PlacementGhost(scene, 0x4ecdc4);
    if (livePreview.solids.length) {
      aiGhost.hide();
      aiSolids = previewSolidsGroup(livePreview.solids, 0x4ecdc4);
      scene.add(aiSolids);
    } else {
      aiGhost.setFragment(frag);
      aiGhost.showCopies([{ A: IDENTITY, t: [0, 0, 0] }], []);
    }
    const nodes = new Map(frag.nodes.map((n) => [n.id, n]));
    const { center, size } = _getModelBounds(nodes);
    const extent = [center.x, center.y, center.z, size.x, size.y, size.z].map((v) => Math.round(v / 2)).join(',');
    if (extent !== aiGhostExtent && performance.now() - aiGhostFramedAt > 1200 && camera && controls) {
      aiGhostExtent = extent;
      aiGhostFramedAt = performance.now();
      untrack(() => _zoomToFit(camera, controls, nodes as never, orthoCamera, container, { tight: true }));
    }
    invalidate();
  });

  // ─── Find first node hit by raycast ───────────────────────
  function findNodeHit(e: MouseEvent): number | null {
    updateMouseNDC(e);
    if (!camera) return null;
    return _findNodeHit(raycaster, mouse, camera, nodesParent);
  }

  // ─── Find first element hit by raycast ────────────────────
  function findElementHit(e: MouseEvent): number | null {
    updateMouseNDC(e);
    if (!camera) return null;
    return _findElementHit(raycaster, mouse, camera, elementsParent);
  }

  // ─── Tool handlers ─────────────────────────────────────────

  function handleNodeTool(e: MouseEvent) {
    // Joints / Articulaciones mode: click a member to set/clear its internal
    // 3D joint (relative-DOF release mask) at the nearest end.
    if (uiStore.nodeMode === 'hinge') { handleJoint3DPlacement(e); return; }

    // The node tool only makes nodes: a click on one already there does nothing, and selects
    // nothing (selecting is the selection tool's, and the panel's).
    const place = nodePlacement3D(e);
    if (!place || place.kind === 'onNode') return;
    if (place.kind === 'onMember') {
      if (modelStore.splitElementAtPoint(place.elementId, place.t)) {
        uiStore.toast(t('viewport.barSubdivided'), 'info');
        resultsStore.clear();
      }
      return;
    }
    // No pushState here: the mutation below pushes its own undo step, and a second one made the first Ctrl+Z a no-op.
    const id = modelStore.addNode(place.p.x, place.p.y, place.p.z);
    uiStore.toast(t('viewport3d.nodeCreated').replace('{id}', String(id)), 'success');
  }

  /**
   * What a node-tool click at this pointer does (`resolveNodePlacement3D`): read on the screen,
   * with the pointer on the working plane and its ray for what the screen cannot tell.
   */
  function nodePlacement3D(e: MouseEvent): NodePlacement3D | null {
    if (!camera || !container) return null;
    const cam = camera;
    const rect = container.getBoundingClientRect();
    const cursor = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const screen = new Map<number, { x: number; y: number }>();
    const nodes: Array<{ id: number; x: number; y: number }> = [];
    for (const n of visibleNodes().values()) {
      const s = projectToScreen(n.x, n.y, n.z ?? 0);
      screen.set(n.id, s); nodes.push({ id: n.id, ...s });
    }
    return resolveNodePlacement3D({
      cursor, nodes, members: [...visibleElements().values()], nodeAt: (id) => screen.get(id),
      split: uiStore.autoSplitOnNodePlace, model: modelStore.nodes,
      plane: uiStore.workingPlane, planeLevel: uiStore.nodeCreateZ,
      ground: getGroundIntersection(e),
      snap: (p) => snapToStructure(new THREE.Vector3(p.x, p.y, p.z)),
      rayParam: (A, B) => {
        updateMouseNDC(e);
        raycaster.setFromCamera(mouse, cam);
        return memberParamOnRay(raycaster.ray.origin, raycaster.ray.direction, A, B);
      },
      project: (p) => projectToScreen(p.x, p.y, p.z),
    });
  }

  /**
   * The load tool set to a stretch: on the member under the pointer, the part the load would cover
   * and its node I, where "from" and "to" are measured; in amber when it does not fit.
   */
  type StretchHint = { ok: boolean; p?: { x: number; y: number }; q?: { x: number; y: number }; I: { x: number; y: number }; J: { x: number; y: number }; text?: string; mx: number; my: number };
  let stretchHint = $state<StretchHint | null>(null);
  let stretchHintFrame = 0;
  let stretchHintEvent: MouseEvent | null = null;
  function scheduleStretchHint(e: MouseEvent) {
    stretchHintEvent = e;
    if (stretchHintFrame) return;
    stretchHintFrame = requestAnimationFrame(() => {
      stretchHintFrame = 0;
      const ev = stretchHintEvent; stretchHintEvent = null;
      stretchHint = ev && !isOrbiting ? stretchHintAt(ev) : null;
    });
  }
  function stretchHintAt(e: MouseEvent): StretchHint | null {
    if (!camera || !container) return null;
    const id = loadToolMember(e);
    const el = id !== null ? modelStore.elements.get(id) : undefined;
    const seg = id !== null ? loadedSegment(modelStore.model as never, id) : null;
    if (!el || !seg) return null;
    const st = toolStretch(true, uiStore.distLoadFrom, uiStore.distLoadTo, seg.L);
    const pt = (s: number) => projectToScreen(...(seg.I.map((v, k) => v + (seg.J[k]! - v) * s / seg.L) as [number, number, number]));
    const rect = container.getBoundingClientRect();
    const base = { I: pt(0), J: pt(seg.L), mx: e.clientX - rect.left, my: e.clientY - rect.top };
    if (st.ok) return { ok: true, p: pt(st.a ?? 0), q: pt(st.b ?? seg.L), ...base };
    return { ok: false, text: t('float.distStretchRefused').replace('{id}', String(id)).replace('{L}', fixedQuantity(seg.L, 'length', 2, uiStore.unitSystem)), ...base };
  }

  /** The node tool's marker under the pointer (mouse only: a touch has no hover). */
  let nodeHint = $state<NodePlacement3D | null>(null);
  /** Drawing members in PRO: the snap point under the pointer, where a click with no node there puts one. */
  let snapHint = $state<{ sx: number; sy: number; mode: string; label?: string; p: { x: number; y: number; z: number } } | null>(null);
  let snapHintFrame = 0;
  let snapHintEvent: MouseEvent | null = null;
  function scheduleSnapHint(e: MouseEvent) {
    snapHintEvent = e;
    if (snapHintFrame) return;
    snapHintFrame = requestAnimationFrame(() => {
      snapHintFrame = 0;
      const ev = snapHintEvent; snapHintEvent = null;
      snapHint = ev && !isOrbiting ? memberSnapPoint(ev) : null;
    });
  }
  /** The snap point a member click would take, when no node is under the pointer (PRO, horizontal plane). */
  function memberSnapPoint(e: MouseEvent): { sx: number; sy: number; mode: string; label?: string; p: { x: number; y: number; z: number } } | null {
    if (uiStore.appMode !== 'pro' || uiStore.workingPlane !== 'XY' || memberSnapNode(e) !== null) return null;
    const ground = getGroundIntersection(e);
    if (!ground) return null;
    const p = snapToStructure(ground);
    if (!p.mode && !p.label) return null;
    const s = projectToScreen(p.x, p.y, p.z);
    return { sx: s.x, sy: s.y, mode: p.mode ?? 'grid', label: p.label, p: { x: p.x, y: p.y, z: p.z } };
  }
  let nodeHintFrame = 0;
  let nodeHintEvent: MouseEvent | null = null;
  function scheduleNodeHint(e: MouseEvent) {
    nodeHintEvent = e;
    if (nodeHintFrame) return;
    nodeHintFrame = requestAnimationFrame(() => {
      nodeHintFrame = 0;
      const ev = nodeHintEvent; nodeHintEvent = null;
      nodeHint = ev && uiStore.currentTool === 'node' && uiStore.nodeMode !== 'hinge' && !isOrbiting ? nodePlacement3D(ev) : null;
    });
  }

  /** Apply the current 3D joint DOF mask to the nearest end of the clicked member. */
  function handleJoint3DPlacement(e: MouseEvent) {
    updateMouseNDC(e);
    if (!camera) return;
    const mask = uiStore.jointDof3d;
    if (!mask.some(Boolean)) { uiStore.toast(relabelComponents(t('float.jointPickDof')), 'info'); return; }
    raycaster.setFromCamera(mouse, camera);
    raycaster.camera = camera;
    const elemHits = raycaster.intersectObjects(elementsParent.children, true);
    for (const hit of elemHits) {
      const ud = resolveHitUserData(hit);
      if (ud?.type !== 'element') continue;
      const elem = modelStore.elements.get(ud.id);
      if (!elem) return;
      const ni = modelStore.getNode(elem.nodeI), nj = modelStore.getNode(elem.nodeJ);
      if (!ni || !nj) return;
      const niz = ni.z ?? 0, njz = nj.z ?? 0;
      const edx = nj.x - ni.x, edy = nj.y - ni.y, edz = njz - niz;
      const lenSq = edx * edx + edy * edy + edz * edz;
      if (lenSq < 1e-12) return;
      const p = hit.point;
      const tpar = ((p.x - ni.x) * edx + (p.y - ni.y) * edy + (p.z - niz) * edz) / lenSq;
      const end: 'i' | 'j' = tpar < 0.5 ? 'i' : 'j';
      const cur = end === 'i' ? elem.jointI : elem.jointJ;
      const same = !!cur && cur.dof.every((v, i) => v === mask[i]);
      modelStore.setElementJoint(ud.id, end, same ? null : [...mask]);
      resultsStore.clear();
      uiStore.selectElement(ud.id, false);
      uiStore.toast(same ? t('viewport.jointRemoved') : t('viewport.jointAdded'), 'info');
      return;
    }
  }

  /*
   * The node a member end goes to: the one under the pointer, or the nearest
   * within MEMBER_SNAP_PX on the screen. Landing on a node's sphere, a few
   * pixels across once a model is framed, was the only way to join two.
   */
  const MEMBER_SNAP_PX = 18;
  function memberSnapNode(e: MouseEvent): number | null {
    return findNodeHit(e) ?? screenPickAll(e, 'node', MEMBER_SNAP_PX)[0] ?? null;
  }
  function nodeScenePoint(id: number): THREE.Vector3 | null {
    const n = modelStore.nodes.get(id);
    if (!n) return null;
    const p = projectNodeToScene(n, shouldProject2DModel());
    return new THREE.Vector3(p.x, p.y, p.z);
  }

  function handleElementTool(e: MouseEvent) {
    let nodeId = memberSnapNode(e);
    if (nodeId === null) {
      // On a snap point (a background drawing's, a grid axis's) with no node there, PRO puts the
      // node and goes on drawing: a plan is traced point by point. Elsewhere, an empty click still
      // cancels the member pending.
      const sp = memberSnapPoint(e);
      if (!sp) { cancelPendingElement(); return; }
      nodeId = modelStore.addNode(sp.p.x, sp.p.y, sp.p.z);
    }

    const start = drawState.memberStart;
    if (start === null) {
      // First click → node I, ringed in the model. PRO names it in its drawing bar; Basic has
      // no bar, so it is said here.
      drawState.memberStart = nodeId;
      uiStore.selectNode(nodeId, false);
      if (uiStore.appMode !== 'pro') uiStore.toast(t('viewport3d.nodeIClickJ').replace('{id}', String(nodeId)), 'info');
      return;
    }
    if (nodeId === start) {
      // The last node again ends a Basic polyline; otherwise a member waits for a second node.
      if (uiStore.memberChains) cancelPendingElement();
      return;
    }

    // No pushState here: the mutation below pushes its own undo step, and a second one made the first Ctrl+Z a no-op.
    // The next-member choice (section, material, ends) applies to what is drawn here. PRO sets it.
    const elemId = nextMember.add(start, nodeId, uiStore.elementCreateType);
    uiStore.selectElement(elemId, false);
    uiStore.toast(t('viewport3d.elementCreated').replace('{id}', String(elemId)), 'success');
    // Across other members or over nodes without touching them: ask, as in 2D.
    if (uiStore.appMode !== 'pro') askAboutNewMember(elemId);
    // Chained (PRO's drawing bar, Basic's polyline mode), the far end starts the next member;
    // otherwise the next click starts afresh.
    const chain = uiStore.appMode === 'pro' ? drawState.memberChain : uiStore.memberChains;
    drawState.memberStart = chain ? nodeId : null;
    drawFeedback.setPreview([], null);
    invalidate();
  }

  function cancelPendingElement() {
    if (drawState.memberStart === null) return;
    drawState.memberStart = null;
    drawFeedback.setPreview([], null);
    invalidate();
  }

  function handleSupportTool(e: MouseEvent) {
    const nodeId = findNodeHit(e);
    if (nodeId === null) return;

    const is3D = uiStore.is3DWorkspace;

    // No pushState here: the mutation below pushes its own undo step, and a second one made the first Ctrl+Z a no-op.

    if (is3D) {
      // Basic's support tool; PRO adds supports from its panel's Add card. Basic stays in create
      // mode: selecting it would turn the options row into its editor.
      const supId = addSupportFromTool3D(nodeId);
      uiStore.toast(t('viewport3d.supportCreated').replace('{id}', String(supId)).replace('{nid}', String(nodeId)), 'success');
    } else {
      // 2D support creation (unchanged)
      const type = toSupportType(uiStore.supportType, uiStore.supportDirection);
      let springs: { kx?: number; ky?: number; kz?: number } | undefined;
      if (type === 'spring') {
        springs = { kx: uiStore.springKx, ky: uiStore.springKy, kz: uiStore.springKz };
      }
      const opts: { angle?: number; isGlobal?: boolean; dx?: number; dy?: number; drz?: number } = {};
      opts.angle = uiStore.supportIsGlobal ? planeGlobalAngle(uiStore.supportAngle) + 0 : uiStore.supportAngle;
      opts.isGlobal = uiStore.supportIsGlobal;
      // A roller's dx is along the direction it restrains, not a global axis; the rest are global.
      const roller = type === 'rollerX' || type === 'rollerZ' || type === 'rollerY';
      if (uiStore.supportDx !== 0) opts.dx = roller ? uiStore.supportDx : twoD.fromX(uiStore.supportDx);
      if (uiStore.supportDy !== 0) opts.dy = twoD.fromZ(uiStore.supportDy);
      if (uiStore.supportDrz !== 0) opts.drz = twoD.fromRot(uiStore.supportDrz);
      const supId = modelStore.addSupport(nodeId, type as any, springs, opts);
      if (uiStore.appMode === 'pro') uiStore.selectSupport(supId, false);
      uiStore.toast(t('viewport3d.supportCreated').replace('{id}', String(supId)).replace('{nid}', String(nodeId)), 'success');
    }
  }

  /*
   * The load tool catches a node or a member within a few pixels, as the pointer does, instead
   * of only on a ray through a member's thin picking cylinder: on a framed building most clicks
   * aimed at a member passed beside it and nothing happened.
   */
  function loadToolNode(e: MouseEvent): number | null {
    return findNodeHit(e) ?? screenPick(e, 'node');
  }
  function loadToolMember(e: MouseEvent): number | null {
    return findElementHit(e) ?? screenPick(e, 'member');
  }

  /**
   * Basic 3D: a point load where the click lands on a member, along the global direction the
   * load bar names (a force or a moment), as the 2D tool makes one.
   */
  function addPointLoadOnMember3D(e: MouseEvent, elemId: number): boolean {
    const dir = uiStore.nodalLoadDir3D;
    const val = uiStore.loadValue;
    const el = modelStore.elements.get(elemId);
    const a0 = el ? nodeScenePoint(el.nodeI) : null, b0 = el ? nodeScenePoint(el.nodeJ) : null;
    if (!el || !a0 || !b0) return false;
    // Screen distance is not proportional to member distance in perspective.
    // Use the same world-space projection as the load's dragging handles.
    updateMouseNDC(e);
    raycaster.setFromCamera(mouse, camera);
    const a = stationOnRay({ I: a0, J: b0, L: a0.distanceTo(b0) }, raycaster.ray);
    modelStore.batch(() => {
      const id = modelStore.addPointLoadOnElement3D(elemId, a, 0, 0, uiStore.activeLoadCaseId);
      const m = modelLoad3D(dir, val);
      modelStore.updateLoad(id, { frame: 'global', px: m.fx, py: m.fy, pz: m.fz, mx: m.mx, my: m.my, mz: m.mz });
    });
    uiStore.toast(t('viewport3d.pointLoadOnMemberApplied').replace('{id}', String(elemId)), 'success');
    return true;
  }

  function handleLoadTool(e: MouseEvent) {
    const is3D = uiStore.is3DWorkspace;

    if (uiStore.loadType === 'nodal') {
      const nodeId = loadToolNode(e);
      if (nodeId === null) {
        // Basic 3D: a point load on a member, as the 2D tool makes one.
        if (uiStore.appMode !== 'pro' && is3D) {
          const elemId = loadToolMember(e);
          if (elemId !== null) {
            if (uiStore.loadValue === 0) { uiStore.toast(t('drawBar.loadIsZero'), 'info'); return; }
            addPointLoadOnMember3D(e, elemId);
          }
        }
        return;
      }

      // No pushState here: the mutation below pushes its own undo step, and a second one made the first Ctrl+Z a no-op.
      if (is3D) {
        // Build 3D nodal load from direction + value
        const dir = uiStore.nodalLoadDir3D;
        const val = uiStore.loadValue;
        if (val === 0) { uiStore.toast(t('drawBar.loadIsZero'), 'info'); return; }
        const { fx, fy, fz, mx, my, mz } = modelLoad3D(dir, val);
        modelStore.addNodalLoad3D(nodeId, fx, fy, fz, mx, my, mz, uiStore.activeLoadCaseId);
      } else {
        // 2D nodal load
        const dir = uiStore.nodalLoadDir;
        const val = uiStore.loadValue;
        const fx = dir === 'fx' ? twoD.fromX(val) : 0;
        const fz = dir === 'fz' ? twoD.fromZ(val) : 0;
        const my = dir === 'my' ? twoD.fromRot(val) : 0;
        modelStore.addNodalLoad(nodeId, fx, fz, my, uiStore.activeLoadCaseId);
      }
      uiStore.toast(t('viewport3d.pointLoadApplied').replace('{id}', String(nodeId)), 'success');
    } else if (uiStore.loadType === 'distributed') {
      const elemId = loadToolMember(e);
      if (elemId === null) return;

      // No pushState here: the mutation below pushes its own undo step, and a second one made the first Ctrl+Z a no-op.
      if (is3D) {
        if ([uiStore.loadValueY3D, uiStore.loadValueYJ3D, uiStore.loadValueZ, uiStore.loadValueZJ].every((x) => x === 0)) {
          uiStore.toast(t('drawBar.loadIsZero'), 'info'); return;
        }
        // Global by default: "qZ" on the bar reads as the vertical, gravity on a beam, a column
        // or a rafter alike. Local follows the member's own axes.
        const global = uiStore.distLoadFrame3D !== 'local';
        const frame = global ? { frame: uiStore.distLoadFrame3D } : {};
        const L = loadedLength(modelStore.model as never, elemId);
        const st = toolStretch(uiStore.distLoadPartial, uiStore.distLoadFrom, uiStore.distLoadTo, L);
        if (!st.ok) { uiStore.toast(t('float.distStretchRefused').replace('{id}', String(elemId)).replace('{L}', fixedQuantity(L, 'length', 2, uiStore.unitSystem)), 'error'); return; }
        const component = (k: 1 | 2, value: number) => global ? userComponent(k, value, 'vector') : value;
        modelStore.addDistributedLoad3D(elemId, component(1, uiStore.loadValueY3D), component(1, uiStore.loadValueYJ3D), component(2, uiStore.loadValueZ), component(2, uiStore.loadValueZJ), st.a, st.b, uiStore.activeLoadCaseId, frame);
      } else {
        const L = modelStore.getElementLength(elemId);
        const st = toolStretch(uiStore.distLoadPartial, uiStore.distLoadFrom, uiStore.distLoadTo, L);
        if (!st.ok) { uiStore.toast(t('float.distStretchRefused').replace('{id}', String(elemId)).replace('{L}', fixedQuantity(L, 'length', 2, uiStore.unitSystem)), 'error'); return; }
        const d = planeDistributedLoad(uiStore.loadValue, uiStore.loadValueJ, uiStore.loadAngle, uiStore.loadIsGlobal);
        modelStore.addDistributedLoad(elemId, d.qI, d.qJ, d.angle, d.isGlobal, uiStore.activeLoadCaseId, st.a, st.b);
      }
      uiStore.toast(t('viewport3d.distLoadApplied').replace('{id}', String(elemId)), 'success');
    } else if (uiStore.loadType === 'thermal') {
      // The button was offered in 3D with no branch here: a click did nothing.
      const elemId = loadToolMember(e);
      if (elemId === null) return;
      // No pushState: addThermalLoad pushes its own undo step, and a second one made the first Ctrl+Z a no-op.
      // ΔTg = ∇T = 0 is a load of nothing, refused as the other tools refuse one.
      if (addThermalLoadIfAny(elemId, uiStore.thermalDT, uiStore.thermalDTg, uiStore.activeLoadCaseId) === null) {
        uiStore.toast(t('drawBar.loadIsZero'), 'info'); return;
      }
      uiStore.toast(t('viewport3d.thermalLoadApplied').replace('{id}', String(elemId)), 'success');
    }
  }

  function toSupportType(tool: string, direction: 'x' | 'y'): string {
    if (tool === 'roller') return direction === 'x' ? 'rollerX' : 'rollerZ';
    return tool;
  }


  /** Find nearest existing node within threshold (3D distance) */
  function findNearestNode3D(worldPos: THREE.Vector3, threshold = 0.3): number | null {
    let bestId: number | null = null;
    let bestDist = threshold;
    for (const [id, node] of modelStore.nodes) {
      const dx = node.x - worldPos.x;
      const dy = node.y - worldPos.y;
      const dz = (node.z ?? 0) - worldPos.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < bestDist) {
        bestDist = d;
        bestId = id;
      }
    }
    return bestId;
  }

  // ─── Measurement tool ──────────────────────────────────────

  function clearMeasureVisuals() {
    if (measureGroup) {
      scene?.remove(measureGroup);
      disposeObject(measureGroup);
      measureGroup = null;
    }
    uiStore.measurePoints = [];
  }

  function handleMeasureTool(e: MouseEvent) {
    const currentPoints = uiStore.measurePoints;

    // Third click → reset
    if (currentPoints.length >= 2) {
      clearMeasureVisuals();
      return;
    }

    // Raycast: try to snap to nearest node first
    updateMouseNDC(e);
    if (!camera) return;
    raycaster.setFromCamera(mouse, camera);
    raycaster.camera = camera;

    let worldPoint: THREE.Vector3 | null = null;

    // Check proximity to any node in world space (within 0.5 units)
    const planeHit = getGroundIntersection(e);
    if (planeHit) {
      const nearNodeId = findNearestNode3D(planeHit, 0.5);
      if (nearNodeId !== null) {
        const n = modelStore.nodes.get(nearNodeId);
        if (n) {
          worldPoint = new THREE.Vector3(n.x, n.y, n.z ?? 0);
        }
      }
    }

    // If no node snap, use working plane intersection
    if (!worldPoint) {
      worldPoint = planeHit;
    }

    if (!worldPoint) return;

    const pt = { x: worldPoint.x, y: worldPoint.y, z: worldPoint.z };

    // Ensure measureGroup exists
    if (!measureGroup) {
      measureGroup = new THREE.Group();
      measureGroup.name = 'measurement';
      scene.add(measureGroup);
    }

    // Create red sphere at point
    const sphereGeo = new THREE.SphereGeometry(0.15, 16, 16);
    const sphereMat = new THREE.MeshStandardMaterial({ color: 0xff0000, depthTest: false });
    const sphere = new THREE.Mesh(sphereGeo, sphereMat);
    sphere.position.set(pt.x, pt.y, pt.z);
    sphere.renderOrder = 999;
    measureGroup.add(sphere);

    if (currentPoints.length === 0) {
      // First point (A)
      uiStore.measurePoints = [pt];
    } else {
      // Second point (B)
      const A = currentPoints[0];
      const B = pt;
      uiStore.measurePoints = [A, B];

      // Draw dashed line between A and B
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(A.x, A.y, A.z),
        new THREE.Vector3(B.x, B.y, B.z),
      ]);
      const lineMat = new THREE.LineDashedMaterial({
        color: 0xff4444,
        dashSize: 0.2,
        gapSize: 0.1,
        depthTest: false,
      });
      const line = new THREE.Line(lineGeo, lineMat);
      line.computeLineDistances();
      line.renderOrder = 999;
      measureGroup.add(line);

      // Compute distance
      const dx = B.x - A.x;
      const dy = B.y - A.y;
      const dz = B.z - A.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

      // Show distance label at midpoint
      const mx = (A.x + B.x) / 2;
      const my = (A.y + B.y) / 2;
      const mz = (A.z + B.z) / 2;

      // Compute model-size-relative scale for the label
      const box = new THREE.Box3();
      const project2D = shouldProject2DModel();
      for (const node of structureNodes(modelStore.nodes, modelStore.elements.values())) {
        const pos = projectNodeToScene(node, project2D);
        box.expandByPoint(new THREE.Vector3(pos.x, pos.y, pos.z));
      }
      const size = box.getSize(new THREE.Vector3());
      const modelSize = Math.max(size.x, size.y, size.z, 1);
      const spriteScale = modelSize * 0.04;

      const label = createTextSprite(fixedQuantity(dist, 'length', 3, uiStore.unitSystem), '#ff4444', 32);
      label.position.set(mx, my, mz + spriteScale * 0.5);
      label.scale.set(spriteScale, spriteScale, 1);
      label.renderOrder = 1000;
      measureGroup.add(label);

      // Toast with distance
      uiStore.toast(t('viewport3d.distance').replace('{dist}', fixedQuantity(dist, 'length', 3, uiStore.unitSystem)), 'info');
    }
    invalidate();
  }

  // ─── Helper: project a 3D world point to screen coords ────
  // With its depth (`z`, smaller nearer): picking a load by its fill takes the nearer slab.
  function projectToScreen(wx: number, wy: number, wz: number): { x: number; y: number; z: number } {
    const v = new THREE.Vector3(wx, wy, wz);
    v.project(camera);
    const rect = container.getBoundingClientRect();
    return {
      x: (v.x * 0.5 + 0.5) * rect.width,
      y: (-v.y * 0.5 + 0.5) * rect.height,
      z: v.z,
    };
  }

  // segmentsIntersect2D & segmentIntersectsRect2D imported from ../lib/viewport3d/picking

  // ─── Main mouse up handler ─────────────────────────────────
  function handleMouseUp(e: MouseEvent) {
    if (e.button !== 0) return;
    const onGizmo = releaseOnGizmo(e, axesHit3D);
    if (onGizmo === 'click') { axesStore.pickerOpen = true; return; }
    if (onGizmo === 'drag') return;

    if (placementStore.active) {
      const moved = Math.hypot(e.clientX - mouseDownPos.x, e.clientY - mouseDownPos.y);
      // At the click itself, not a frame late.
      if (moved < 5 && placementStore.follow) { pendingPlacementHover = null; placementHover(e); placementStore.commit(e.shiftKey, { copy: e.ctrlKey || e.metaKey }); }
      return;
    }

    // ── A stretch end let go ──
    if (stretchDrag) {
      stretchDrag = null;
      controls.enabled = true;
      return;
    }

    // ── Finalize node dragging ──
    if (draggedNodeId3D !== null) {
      const moved = dragMoved3D;
      draggedNodeId3D = null;
      dragMoved3D = false;
      dragStartWorld3D = null;
      controls.enabled = true;
      if (moved) {
        finalizeDecorAfterDrag(); // triads/offset viz were suppressed during the drag
        return;
      }
      // Never moved: a click on the node, handled as every other click is.
    }

    // ── The magnifier's window: frame what the rectangle holds, select nothing ──
    if (boxSelect3D && viewState.zoomWindowArmed) {
      const x1 = Math.min(boxSelect3D.startX, boxSelect3D.endX), x2 = Math.max(boxSelect3D.startX, boxSelect3D.endX);
      const y1 = Math.min(boxSelect3D.startY, boxSelect3D.endY), y2 = Math.max(boxSelect3D.startY, boxSelect3D.endY);
      boxSelect3D = null;
      controls.enabled = true;
      if (x2 - x1 > 3 || y2 - y1 > 3) {
        viewState.zoomWindowArmed = false;
        const project2D = shouldProject2DModel();
        const inside = new Map([...visibleNodes()].filter(([, n]) => {
          const p = projectNodeToScene(n, project2D);
          const s = projectToScreen(p.x, p.y, p.z);
          return s.x >= x1 && s.x <= x2 && s.y >= y1 && s.y <= y2;
        }));
        if (inside.size === 1) {
          const [n] = inside.values();
          inside.set(-1, { ...n!, id: -1, x: n!.x + 0.5 });
          inside.set(-2, { ...n!, id: -2, x: n!.x - 0.5 });
        }
        if (inside.size > 0) { _zoomToFit(camera, controls, inside as never, orthoCamera, container); invalidate(); }
      }
      return;
    }

    // ── The lasso: what the outline encloses (nodes; members and shells wholly inside) ──
    if (boxSelect3D && viewState.lasso && lassoPath.length >= 3) {
      const poly = lassoPath;
      const additive = boxSelect3D.additive;
      boxSelect3D = null;
      lassoPath = [];
      controls.enabled = true;
      const project2D = shouldProject2DModel();
      const scr = (id: number) => { const n = modelStore.nodes.get(id); if (!n) return null; const p = projectNodeToScene(n, project2D); return projectToScreen(p.x, p.y, p.z); };
      const inside = (id: number) => { const s = scr(id); return !!s && insidePolygon(s, poly); };
      const nodes = additive ? new Set(uiStore.selectedNodes) : new Set<number>();
      const elems = additive ? new Set(uiStore.selectedElements) : new Set<number>();
      const shells = additive ? new Set(uiStore.selectedShells) : new Set<string>();
      if (uiStore.selectsKind('nodes')) for (const id of visibleNodes().keys()) if (inside(id)) nodes.add(id);
      if (uiStore.selectsKind('elements')) for (const [id, el] of visibleElements()) if (inside(el.nodeI) && inside(el.nodeJ)) elems.add(id);
      if (uiStore.selectMode === 'shells') {
        for (const [id, q] of modelStore.quads) if (q.nodes.every(inside)) shells.add(`q${id}`);
        for (const [id, p] of modelStore.plates) if (p.nodes.every(inside)) shells.add(`p${id}`);
      }
      uiStore.setSelection(nodes, elems, true, shells);
      return;
    }
    lassoPath = [];

    // ── Finalize box selection (AutoCAD-style Window vs Crossing) ──
    if (boxSelect3D) {
      const x1 = Math.min(boxSelect3D.startX, boxSelect3D.endX);
      const y1 = Math.min(boxSelect3D.startY, boxSelect3D.endY);
      const x2 = Math.max(boxSelect3D.startX, boxSelect3D.endX);
      const y2 = Math.max(boxSelect3D.startY, boxSelect3D.endY);
      const isWindow = boxSelect3D.endX >= boxSelect3D.startX;
      const additive = boxSelect3D.additive; // shift was held at drag start

      // Only count as box select if dragged past the click slop: a hand's click moves a few
      // pixels, and a rectangle that small selects nothing, so the click was lost.
      if (x2 - x1 > clickSlop() || y2 - y1 > clickSlop()) {
        /*
         * Respect the active select subtype: what is highlighted has to be
         * what a Delete would remove, and plates and quads share the frame
         * elements' numeric id space, so a marquee filling `selectedElements`
         * from shells mode would resolve to the wrong things entirely.
         *
         * Supports and Loads used to fall through every branch: the rectangle
         * was drawn, the drag ended, and nothing was selected. Those two now
         * go through the same `box-select` module the 2D viewport uses, so a
         * distributed load is judged on the stretch it covers and a support on
         * its node, identically in both modes.
         */
        const sm = uiStore.selectMode;
        /*
         * Nodes only when nodes were asked for. Members used to bring their
         * ends along so the highlight would not look half-finished, and that
         * made Delete on a swept frame take the nodes too — and with them the
         * supports and the loads standing on them. The selection is what
         * Delete removes, so it holds what was asked for and nothing else;
         * wanting both is the multi-kind switch's job.
         */
        const allowNodes = uiStore.selectsKind('nodes');
        const allowElems = uiStore.selectsKind('elements');
        const allowShells = sm === 'shells';

        // Collect new selection items
        const newNodes = additive ? new Set(uiStore.selectedNodes) : new Set<number>();
        const newElems = additive ? new Set(uiStore.selectedElements) : new Set<number>();

        // Nodes: project to screen, check containment. Only what the view draws — a hidden
        // object is not picked either, or a crossing sweep would select what Delete then
        // removes without the user ever seeing it.
        const project2D = shouldProject2DModel();
        if (allowNodes) for (const node of visibleNodes().values()) {
          const pos = projectNodeToScene(node, project2D);
          const s = projectToScreen(pos.x, pos.y, pos.z);
          if (s.x >= x1 && s.x <= x2 && s.y >= y1 && s.y <= y2) {
            newNodes.add(node.id);
          }
        }
        // Elements: project both endpoints
        if (allowElems) for (const elem of visibleElements().values()) {
          const ni = modelStore.getNode(elem.nodeI);
          const nj = modelStore.getNode(elem.nodeJ);
          if (!ni || !nj) continue;
          const siPos = projectNodeToScene(ni, project2D);
          const sjPos = projectNodeToScene(nj, project2D);
          const si = projectToScreen(siPos.x, siPos.y, siPos.z);
          const sj = projectToScreen(sjPos.x, sjPos.y, sjPos.z);
          const iIn = si.x >= x1 && si.x <= x2 && si.y >= y1 && si.y <= y2;
          const jIn = sj.x >= x1 && sj.x <= x2 && sj.y >= y1 && sj.y <= y2;

          if (isWindow) {
            if (iIn && jIn) newElems.add(elem.id);
          } else {
            if ((iIn || jIn) || segmentIntersectsRect2D(si.x, si.y, sj.x, sj.y, x1, y1, x2, y2)) {
              newElems.add(elem.id);
            }
          }
        }

        // Shells (plates + quads): select by their corner nodes, same Window
        // (all corners inside) / Crossing (any corner inside) rule — but ONLY in
        // shells select mode. Gating by selectMode (like nodes/elements above)
        // keeps box-select highlight == delete target: a marquee in nodes/
        // supports/loads/elements mode must not silently fill selectedShells and
        // delete shells the user never targeted.
        const newShells = additive ? new Set(uiStore.selectedShells) : new Set<string>();
        if (allowShells) {
          const cornerIn = (nodeId: number): boolean => {
            const nd = modelStore.getNode(nodeId);
            if (!nd) return false;
            const sp = projectNodeToScene(nd, project2D);
            const s = projectToScreen(sp.x, sp.y, sp.z);
            return s.x >= x1 && s.x <= x2 && s.y >= y1 && s.y <= y2;
          };
          const collectShell = (key: string, nodeIds: number[]) => {
            const flags = nodeIds.map(cornerIn);
            if (isWindow ? flags.every(Boolean) : flags.some(Boolean)) newShells.add(key);
          };
          for (const p of visiblePlates().values()) if (!underPlanFloor({ type: 'plate', id: p.id })) collectShell('p' + p.id, p.nodes);
          for (const q of visibleQuads().values()) if (!underPlanFloor({ type: 'quad', id: q.id })) collectShell('q' + q.id, q.nodes);
        }

        /*
         * Supports and loads, through the shared module. Projection differs —
         * 3D goes through the camera — so the transform is passed in rather
         * than assumed, which is the whole reason that module takes one.
         */
        if (uiStore.selectsKind('supports') || uiStore.selectsKind('loads')) {
          const picked = boxSelectTargets({
            rect: { x1, y1, x2, y2 },
            isWindow,
            // `SelectMode` is wider than `BoxSelectMode` (it adds 'shells' and
            // 'stress'), so narrow with a type predicate rather than a cast.
            kinds: [...uiStore.selectKinds].filter(
              (k): k is BoxSelectMode => k === 'supports' || k === 'loads',
            ),
            /*
             * The camera projection, with the node's own z. Flattening to
             * z = 0 — which a two-number signature forces — would have judged
             * every member as if the model were flat, so a marquee on a tower
             * would select from the wrong storey.
             */
            toScreen: (pt) => {
              const pos = projectNodeToScene({ x: pt.x, y: pt.y, z: pt.z ?? 0 } as never, project2D);
              return projectToScreen(pos.x, pos.y, pos.z);
            },
            model: {
              nodes: [],
              elements: modelStore.elements.values(),
              /*
               * Only what the view draws: a support on a hidden node and a
               * load on a hidden node, member or shell are not drawn, and what
               * is not drawn is not picked — the same rule syncSupports and
               * syncLoads draw them with. For loads that rule is also the
               * layer toggle, a diagram hiding them and the ticked load cases:
               * `isLoadDrawn` is the one predicate syncLoads draws by.
               */
              supports: viewVisibility.active
                ? [...modelStore.supports.values()].filter((s) => !viewVisibility.isNodeHidden(s.nodeId))
                : modelStore.supports.values(),
              loads: ((v) => modelStore.model.loads.filter((l) => isLoadDrawn(l as never, v)))(currentLoadDrawView()) as never,
              getNode: (id) => modelStore.getNode(id) as never,
              getElement: (id) => modelStore.elements.get(id),
              getQuad: (id) => modelStore.quads.get(id),
              getPlate: (id) => modelStore.plates.get(id),
            },
          });
          /*
           * Assigned unconditionally, exactly like nodes/elements below: a
           * non-additive sweep REPLACES the selection, even with an empty
           * result. Guarding on `size > 0` left a marquee over empty space
           * keeping the old supports/loads selection — still highlighted,
           * still what Delete would remove, and no longer what the user
           * pointed at.
           */
          uiStore.selectedSupports = additive
            ? new Set([...uiStore.selectedSupports, ...picked.supports])
            : picked.supports;
          uiStore.selectedLoads = additive
            ? new Set([...uiStore.selectedLoads, ...picked.loads])
            : picked.loads;
        }

        // Reassign sets to trigger Svelte reactivity (manual box-select)
        uiStore.setSelection(newNodes, newElems, true, newShells);
        // Picking plates whole: the plates the marquee takes (by their shells, or by their outline
        // when they have no mesh) are selected whole, mesh and all.
        if (allowShells && uiStore.shellPickScope === 'plate') {
          const cornerIn = (nodeId: number): boolean => {
            const nd = modelStore.getNode(nodeId);
            if (!nd) return false;
            const sp = projectNodeToScene(nd, project2D);
            const sc = projectToScreen(sp.x, sp.y, sp.z);
            return sc.x >= x1 && sc.x <= x2 && sc.y >= y1 && sc.y <= y2;
          };
          const plates = platesInMarquee(newShells, cornerIn, isWindow);
          if (plates.length) uiStore.selectPlates(plates, true);
        }
      } else {
        // Small drag = click → delegate to normal click selection
        boxSelect3D = null;
        controls.enabled = true;
        handleSelectionClick(e);
        return;
      }
      boxSelect3D = null;
      controls.enabled = true;
      return;
    }

    // Only count as click if mouse didn't move much (not an orbit drag)
    const dx = e.clientX - mouseDownPos.x;
    const dy = e.clientY - mouseDownPos.y;
    if (Math.abs(dx) > Math.max(5, clickSlop()) || Math.abs(dy) > Math.max(5, clickSlop())) return;

    // Measurement tool intercepts all clicks when active
    if (uiStore.measureMode) {
      handleMeasureTool(e);
      return;
    }

    // Dispatch based on active tool
    const tool = uiStore.currentTool;

    if (tool === 'node') {
      handleNodeTool(e);
      return;
    }
    if (tool === 'element') {
      handleElementTool(e);
      return;
    }
    if (tool === 'support') {
      handleSupportTool(e);
      return;
    }
    if (tool === 'load') {
      handleLoadTool(e);
      return;
    }

    // Default: selection (select or pan tool)
    handleSelectionClick(e);
  }

  /** The load whose drawn arrows are nearest the pointer, within a few pixels. */
  /** Every load whose drawing is within a few pixels of the pointer, with its distance, nearest first. */
  function loadsNearPointer(e: MouseEvent): { id: number; d: number }[] {
    const fp = sceneCtx?.loadFootprints;
    if (!fp || fp.size === 0 || viewCategories.isHidden('loads')) return [];
    const rect = container.getBoundingClientRect();
    const pointLoads = new Set<number>();
    for (const l of modelStore.loads) if (l.type === 'nodal' || l.type === 'nodal3d' || l.type === 'pointOnElement' || l.type === 'pointOnElement3d') pointLoads.add(l.data.id);
    return pickLoadsWithDistance(e.clientX - rect.left, e.clientY - rect.top, fp, projectToScreen, 10, pointLoads, sceneCtx?.loadAreas)
      .filter((h) => !underPlanFloor({ type: 'load', id: h.id }));
  }
  /**
   * The load a click selects. Loads drawn on top of each other (the same load twice on a member,
   * two cases on one beam) are all candidates, and a click again on the same spot steps to the next.
   */
  function loadUnderPointer(e: MouseEvent): number | null {
    const rect = container.getBoundingClientRect();
    const pick = pickCycle.pick(loadsNearPointer(e).map((h): PickTarget => ({ kind: 'load', id: h.id })),
      e.clientX - rect.left, e.clientY - rect.top, cycledToast, e.detail);
    return pick?.id ?? null;
  }

  /** How far a press may wander and still be a click. PRO allows a hand's tremor; Basic keeps its 3 px. */
  function clickSlop(): number { return uiStore.analysisMode === 'pro' ? 6 : 3; }

  /**
   * A click whose ray hit nothing takes the nearest node or member on the screen
   * (`viewport3d/screen-pick.ts`): the picking cylinder of a member is a pixel or two wide once a
   * building is framed whole. Basic and PRO alike; a plane model drawn in 3D is measured where
   * it is drawn.
   */
  function screenPickAll(e: MouseEvent, kind: 'node' | 'member', tolPx?: number): number[] {
    if (!camera) return [];
    const rect = container.getBoundingClientRect();
    const px = e.clientX - rect.left, py = e.clientY - rect.top;
    const project2D = shouldProject2DModel();
    const v = new THREE.Vector3();
    const project = (x: number, y: number, z: number) => {
      const p = projectNodeToScene({ x, y, z }, project2D);
      v.set(p.x, p.y, p.z).project(camera);
      if (v.z < -1 || v.z > 1) return null;
      return { x: (v.x * 0.5 + 0.5) * rect.width, y: (-v.y * 0.5 + 0.5) * rect.height };
    };
    if (kind === 'node') return nodesNearPointer(px, py, [...visibleNodes().values()], project, tolPx ?? 9);
    return membersNearPointer(px, py, [...visibleElements().values()], (id) => modelStore.nodes.get(id), project, tolPx ?? 7);
  }
  function screenPick(e: MouseEvent, kind: 'node' | 'member'): number | null {
    return screenPickAll(e, kind)[0] ?? null;
  }
  /** How far a member is drawn from the pointer, in pixels. */
  function memberDistance(e: MouseEvent, id: number): number {
    if (!camera) return Infinity;
    const el = modelStore.elements.get(id);
    if (!el) return Infinity;
    const rect = container.getBoundingClientRect();
    const project2D = shouldProject2DModel();
    const v = new THREE.Vector3();
    const project = (x: number, y: number, z: number) => {
      const p = projectNodeToScene({ x, y, z }, project2D);
      v.set(p.x, p.y, p.z).project(camera);
      if (v.z < -1 || v.z > 1) return null;
      return { x: (v.x * 0.5 + 0.5) * rect.width, y: (-v.y * 0.5 + 0.5) * rect.height };
    };
    return membersNearPointerWithDistance(e.clientX - rect.left, e.clientY - rect.top, [el], (nid) => modelStore.nodes.get(nid), project, Infinity)[0]?.d ?? Infinity;
  }

  /*
   * A click again on the same spot steps to the next node or member under the
   * pointer (`viewport/pick-cycle.ts`): what the ray hit, nearest first, then
   * what lies within a few pixels on the screen. It steps only while what the
   * last click took is still selected.
   */
  const pickCycle = createPickCycle({
    isSelected: (p) => p.kind === 'node' ? uiStore.selectedNodes.has(p.id)
      : p.kind === 'element' ? uiStore.selectedElements.has(p.id) : uiStore.selectedLoads.has(p.id),
  });
  const cycledToast = (at: number, of: number) =>
    uiStore.toast(t('select.cycled').replace('{i}', String(at)).replace('{n}', String(of)), 'info');
  function pickUnderPointer(e: MouseEvent, kinds: { nodes: boolean; elements: boolean; loads?: boolean }): PickTarget | null {
    const rayHits = (parent: THREE.Object3D, type: 'node' | 'element'): PickTarget[] => {
      const out: PickTarget[] = [];
      for (const h of raycaster.intersectObjects(parent.children, true)) {
        const ud = resolveHitUserData(h);
        if (ud?.type === type) out.push({ kind: type, id: ud.id });
      }
      return out;
    };
    const asTargets = (ids: number[], kind: 'node' | 'element' | 'load') => ids.map((id): PickTarget => ({ kind, id }));
    const nodeT = kinds.nodes ? mergeTargets(rayHits(nodesParent, 'node'), asTargets(screenPickAll(e, 'node'), 'node')) : [];
    const memberRay = kinds.elements ? rayHits(elementsParent, 'element') : [];
    const memberT = kinds.elements ? mergeTargets(memberRay, asTargets(screenPickAll(e, 'member'), 'element')) : [];
    const loadHits = kinds.loads ? loadsNearPointer(e) : [];
    const loadT = asTargets(loadHits.map((h) => h.id), 'load');
    /*
     * Load arrows are drawn over everything, so a click on one means the load, even where the
     * arrow crosses a member or ends on it: the load goes first when its drawing is nearer the
     * pointer than any member's (a ray through a member's cylinder counts as on it).
     */
    const nearestMember = memberRay.length ? 0 : (memberT.length ? memberDistance(e, memberT[0]!.id) : Infinity);
    const loadsFirst = loadHits.length > 0 && loadHits[0]!.d + 1 < nearestMember && nodeT.length === 0;
    const targets = loadsFirst ? mergeTargets(loadT, nodeT, memberT) : mergeTargets(nodeT, memberT, loadT);
    const rect = container.getBoundingClientRect();
    return pickCycle.pick(targets, e.clientX - rect.left, e.clientY - rect.top, cycledToast, e.detail);
  }

  /**
   * The stair or wall under the pointer on the plan of a storey, taken by its drawing: a stair's
   * plates are not drawn there, a wall's stand edge-on to the ray, and the ceiling's slab lies over both.
   */
  function drawnOnPlanAt(): number | null {
    if (uiStore.analysisMode !== 'pro' || !uiStore.planView3D) return null;
    const floor = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(new THREE.Plane(GLOBAL_Z.clone(), -uiStore.nodeCreateZ), floor)) return null;
    const p = { x: floor.x, y: floor.y };
    return stairAt(p, uiStore.nodeCreateZ) ?? wallAt(p, storeyAt(modelStore.grid?.levels ?? [], uiStore.nodeCreateZ).ceiling?.z ?? uiStore.nodeCreateZ);
  }
  /** The plates and shells under the pointer that are drawn, nearest first; on the plan, the storey's own before its ceiling's slab and what shows from below. */
  function shellHitsUnderPointer(): Array<{ type: string; id: number }> {
    const hits = raycaster.intersectObjects(shellsParent.children, true)
      .filter((h) => shownInScene(h.object))
      .map((h) => resolveHitUserData(h))
      .filter((ud): ud is { type: string; id: number } => ud !== null && (ud.type === 'physicalPlate' || shellSelectionKey(ud) !== null));
    if (uiStore.planView3D) hits.sort((a, b) => planPickRank(a) - planPickRank(b));
    return hits;
  }

  /**
   * Double-click in PRO opens the quick editor on what is under the pointer: a node first, as
   * a point is the most specific thing at a joint, then a member, then a shell
   * (`ProQuickEdit.svelte`). The two clicks before it have already selected it.
   */
  function handleDoubleClick3D(e: MouseEvent) {
    if (!onView(e, container, renderer?.domElement)) return;
    if (uiStore.analysisMode !== 'pro' || uiStore.currentTool !== 'select' || !camera || uiStore.viewerMode) return;
    if (uiStore.shellNodePick.active || drawState.active) return;
    // A node or member the clicks on this spot stepped to (see pick-cycle) is what is lit, and what opens.
    const rect = container.getBoundingClientRect();
    const picked = pickCycle.steppedTo(e.clientX - rect.left, e.clientY - rect.top);
    if (picked?.kind === 'node' || picked?.kind === 'element') {
      quickEdit.open({ kind: picked.kind === 'node' ? 'node' : 'member', id: picked.id }, e.clientX, e.clientY);
      return;
    }
    updateMouseNDC(e);
    raycaster.setFromCamera(mouse, camera);
    raycaster.camera = camera;
    const first = (parent: THREE.Object3D, types: string[]) => {
      for (const h of raycaster.intersectObjects(parent.children, true)) {
        const ud = resolveHitUserData(h);
        if (ud && types.includes(ud.type)) return ud;
      }
      return null;
    };
    const nodeHit = first(nodesParent, ['node'])?.id ?? screenPick(e, 'node');
    if (nodeHit !== null && nodeHit !== undefined) { quickEdit.open({ kind: 'node', id: nodeHit }, e.clientX, e.clientY); return; }
    const memberHit = first(elementsParent, ['element'])?.id ?? screenPick(e, 'member');
    if (memberHit !== null && memberHit !== undefined) { quickEdit.open({ kind: 'member', id: memberHit }, e.clientX, e.clientY); return; }
    // A stair or wall taken on the plan is edited in its step's list, opened on it by the clicks before.
    const drawn = drawnOnPlanAt();
    if (drawn !== null) {
      const kind = (modelStore.model.groups.get(drawn)?.data as { kind?: string } | undefined)?.kind;
      buildingUi.tool = kind === 'wall' ? 'columns' : 'stairs';
      uiStore.proActiveTab = 'building';
      return;
    }
    const shellHit = shellHitsUnderPointer().find((h) => h.type === 'plate' || h.type === 'quad');
    if (shellHit) quickEdit.open({ kind: shellHit.type as 'plate' | 'quad', id: shellHit.id }, e.clientX, e.clientY);
  }

  const footingAt = () => uiStore.analysisMode === 'pro' && foundationResults.shown ? footingUnderRay(raycaster, footingsGroup) : null;
  function pickFooting() {
    const id = footingAt();
    if (id !== null) void openFootingSheet(id);
  }

  function handleSelectionClick(e: MouseEvent) {
    updateMouseNDC(e);
    if (!camera) return;

    raycaster.setFromCamera(mouse, camera);
    raycaster.camera = camera;

    if (planDraw.active) {
      const p = planDrawPoint(e);
      if (p) planDraw.add({ x: p.x, y: p.y });
      return;
    }

    // ── Drawing a use zone: a click is a point of its outline, captured as a new node would be ──
    if (zoneDraw.active) {
      const place = nodePlacement3D(e);
      if (place) {
        const p = place.kind === 'onNode' ? modelStore.nodes.get(place.nodeId)
          : place.kind === 'onMember' ? (() => {
            const el = modelStore.elements.get(place.elementId);
            const i = el ? modelStore.nodes.get(el.nodeI) : undefined, j = el ? modelStore.nodes.get(el.nodeJ) : undefined;
            return i && j ? { x: i.x + (j.x - i.x) * place.t, y: i.y + (j.y - i.y) * place.t } : undefined;
          })()
            : { x: place.p.x, y: place.p.y };
        if (p) zoneDraw.add({ x: p.x, y: p.y });
      }
      return;
    }

    // ── Shell node-pick mode: clicks collect node ids for a shell creator ──
    if (uiStore.shellNodePick.active) {
      const nodeHits = raycaster.intersectObjects(nodesParent.children, true);
      for (const hit of nodeHits) {
        const ud = resolveHitUserData(hit);
        // The last corner, or the first one again on an outline, makes the plate (`drawState`).
        if (ud?.type === 'node') { drawState.pickPlateNode(ud.id); break; }
      }
      return; // consume the click while picking (no normal selection / clear)
    }

    /*
     * ── A click on the joint's own steel keeps the joint selected ──
     *
     * The joint meshes live in `jointsParent`, and no raycast consulted it. So a click on the
     * plate you were inspecting hit nothing, fell through to «no hit → clear the selection»,
     * and DELETED the geometry you had just clicked on: the meshes exist only for the selected
     * node. Inspecting a joint by clicking it was the one gesture guaranteed to close it.
     *
     * Selecting the node again rather than doing nothing is deliberate — it is what makes the
     * selection bidirectional. The list already drives the scene; this is the scene driving the
     * list, and with `addToSel` honoured so shift-click still accumulates.
     */
    {
      const jointHits = raycaster.intersectObjects(jointsParent.children, true);
      for (const hit of jointHits) {
        const ud = hit.object.userData as { jointPickable?: boolean; nodeId?: number } | undefined;
        if (ud?.jointPickable && typeof ud.nodeId === 'number') {
          uiStore.selectNode(ud.nodeId, e.shiftKey || e.ctrlKey || e.metaKey);
          return;
        }
      }
    }

    // ── Despiece inspection: while the free-body view is active, a click inspects
    // the converging actions (node) or both member ends (member) — without
    // disturbing the normal selection used when Despiece is off. ──
    if (resultsStore.diagramType === 'despiece' && resultsStore.results3D) {
      const nodeHits = raycaster.intersectObjects(nodesParent.children, true);
      for (const hit of nodeHits) {
        const ud = resolveHitUserData(hit);
        if (ud?.type === 'node') { uiStore.despieceInspect = { type: 'node', id: ud.id }; invalidate(); return; }
      }
      const elemHits = raycaster.intersectObjects(elementsParent.children, true);
      for (const hit of elemHits) {
        const ud = resolveHitUserData(hit);
        if (ud?.type === 'element') { uiStore.despieceInspect = { type: 'member', id: ud.id }; invalidate(); return; }
      }
      uiStore.despieceInspect = null;
      invalidate();
      return;
    }

    // ── Stress mode: click on element → stress query ──
    if (uiStore.selectMode === 'stress' && resultsStore.queryable3D) {
      const elemHits = raycaster.intersectObjects(elementsParent.children, true);
      for (const hit of elemHits) {
        const ud = resolveHitUserData(hit);
        if (ud?.type === 'element') {
          const elem = modelStore.elements.get(ud.id);
          if (!elem) continue;
          const ni = modelStore.getNode(elem.nodeI);
          const nj = modelStore.getNode(elem.nodeJ);
          if (!ni || !nj) continue;
          const niz = ni.z ?? 0;
          const njz = nj.z ?? 0;
          const edx = nj.x - ni.x;
          const edy = nj.y - ni.y;
          const edz = njz - niz;
          const lenSq = edx * edx + edy * edy + edz * edz;
          if (lenSq < 1e-12) continue;
          // Project hit point onto element axis to get t
          const p = hit.point;
          let t = ((p.x - ni.x) * edx + (p.y - ni.y) * edy + (p.z - niz) * edz) / lenSq;
          t = Math.max(0, Math.min(1, t));
          const wx = ni.x + t * edx;
          const wy = ni.y + t * edy;
          const wz = niz + t * edz;
          resultsStore.stressQuery = { elementId: ud.id, t, worldX: wx, worldY: wy, worldZ: wz };
          uiStore.selectElement(ud.id);
          return;
        }
      }
      // Clicked empty → clear stress query
      resultsStore.stressQuery = null;
      return;
    }

    const addToSel = e.shiftKey;
    const sm = uiStore.selectMode;

    // ── Per-subtype filtering (mirrors the 2D viewport): in a dedicated
    // select mode, only that entity class is pickable. This also keeps
    // selectedElements type-consistent — frame elements and plates/quads have
    // overlapping numeric ids, disambiguated only by selectMode. ──
    /**
     * The plate or shell under the pointer, selected as the shell scope says: a physical plate with no
     * mesh is only ever the plate; an element of a plate's mesh is the plate when picking plates whole.
     */
    const pickShell = (): boolean => {
      const whole = uiStore.shellPickScope === 'plate';
      const drawn = whole ? drawnOnPlanAt() : null;
      if (drawn !== null) { selectPhysical([drawn], addToSel); return true; }
      // A stair put as loads, or an infill or partition, has no shell: its drawing is what a click meets.
      const carried = uiStore.analysisMode === 'pro' && !uiStore.planView3D ? carriedUnderRay(raycaster.ray) : null;
      if (carried) {
        const near = raycaster.intersectObjects(shellsParent.children, true).find((h) => shownInScene(h.object));
        if (!near || carried.d < near.distance) { selectPhysical([carried.id], addToSel); return true; }
      }
      const ud = shellHitsUnderPointer()[0];
      if (!ud) return false;
      if (ud.type === 'physicalPlate') { uiStore.selectPlates([ud.id], addToSel); return true; }
      const key = shellSelectionKey(ud)!;
      const plate = whole ? plateOfShell(key) : null;
      const element = whole && plate === null ? physicalOfShell(key) : null;
      if (plate !== null) uiStore.selectPlates([plate], addToSel);
      else if (element !== null) selectPhysical([element], addToSel);
      else uiStore.selectShell(key, addToSel);
      return true;
    };

    if (sm === 'shells') {
      if (!pickShell() && !addToSel) uiStore.clearSelection();
      return;
    }

    /*
     * ── Multi-kind: pick the nearest among ALL armed kinds ──
     *
     * Mirrors the 2D viewport's multi-kind click. Tried in the order a click
     * identifies things — a node is a point, a member a line, a support a
     * glyph, a load its arrows — so the most specific answer wins at a joint,
     * where all of them sit on the same spot.
     * ('shells' is not re-checked: that mode returned just above.)
     */
    if (uiStore.multiKindSelect && sm !== 'stress') {
      /*
       * Clear up front, as the 2D branch does: selectNode/selectElement only
       * reset the node/element/shell channels, so a hit on one kind would
       * otherwise leave another kind's selection stale — still highlighted,
       * still what Delete removes. The trailing clear-on-miss the single-kind
       * branches need is covered by this. The pick is asked first: a click
       * again steps on only from what is still selected.
       */
      const pick = pickUnderPointer(e, { nodes: uiStore.selectsKind('nodes'), elements: uiStore.selectsKind('elements'), loads: uiStore.selectsKind('loads') });
      if (!addToSel) uiStore.clearSelection();
      let hit = false;
      if (pick?.kind === 'node') { uiStore.selectNode(pick.id, addToSel); hit = true; }
      else if (pick?.kind === 'element') {
        selectPiece(pick.id, addToSel);
        if (dsmStepsStore.isOpen) dsmStepsStore.selectElement(pick.id);
        hit = true;
      } else if (pick?.kind === 'load') { uiStore.selectLoad(pick.id, addToSel); hit = true; }
      if (!hit && uiStore.selectsKind('supports') && !viewCategories.isHidden('supports')) {
        const onFooting = footingAt() !== null;
        for (const h of raycaster.intersectObjects(supportsParent.children, true)) {
          // A line is hit from up to 1 m away, which over a footing is most of the footing.
          if (onFooting && !(h.object instanceof THREE.Mesh)) continue;
          const ud = resolveHitUserData(h);
          if (ud?.type === 'support') {
            uiStore.selectSupport(ud.id, addToSel);
            hit = true;
            break;
          }
        }
      }
      // Plates and shells last: a node, member, load or support on them is what the click meant.
      if (!hit && uiStore.selectsKind('shells')) hit = pickShell();
      if (!hit && !addToSel) pickFooting();
      return;
    }

    if (sm === 'nodes') {
      const pick = pickUnderPointer(e, { nodes: true, elements: false });
      if (pick) { uiStore.selectNode(pick.id, addToSel); return; }
      if (!addToSel) uiStore.clearSelection();
      return;
    }

    if (sm === 'supports') {
      const supHits = !viewCategories.isHidden('supports') ? raycaster.intersectObjects(supportsParent.children, true) : [];
      for (const hit of supHits) {
        const ud = resolveHitUserData(hit);
        if (ud?.type === 'support') {
          uiStore.selectSupport(ud.id, addToSel);
          return;
        }
      }
      if (!addToSel) uiStore.clearSelection();
      return;
    }

    if (sm === 'loads') {
      // Measured against the arrows each load drew; never a member or a node.
      const id = loadUnderPointer(e);
      if (id !== null) uiStore.selectLoad(id, addToSel);
      else if (!addToSel) uiStore.clearSelection();
      return;
    }

    /*
     * ── Members mode: members only ──
     * Each kind brings exactly itself, as in 2D and as the panel says. This took a node first,
     * then a support or a shell, so a click near a joint took whatever lay there, and what
     * Delete would then remove was not what the mode promised.
     */
    const pick = pickUnderPointer(e, { nodes: false, elements: true });
    if (pick) {
      // In PRO, the whole piece the member belongs to unless one segment is asked for.
      selectPiece(pick.id, addToSel);
      // Sync with DSM Matrix Explorer if wizard is open
      if (dsmStepsStore.isOpen) dsmStepsStore.selectElement(pick.id);
      return;
    }
    /*
     * No member under the pointer, and a plate is: a plate is an object of PRO's model, and a click
     * on it with nothing else there takes it, in the plates' mode (as opening the Plates panel
     * does). A member under the pointer still wins. Basic draws no physical plates.
     */
    if (uiStore.appMode === 'pro' && !addToSel && sm === 'elements') {
      const before = uiStore.selectMode;
      uiStore.selectMode = 'shells';
      if (pickShell()) return;
      uiStore.selectMode = before;
    }

    // Clicked on empty space → clear selection
    if (!addToSel) {
      uiStore.clearSelection();
      pickFooting();
    }
  }

  function handleMouseMove(e: MouseEvent) {
    updateMouseNDC(e);
    gizmoHover = uiStore.showAxes3D && overGizmo(e, axesHit3D) && onView(e, container, renderer?.domElement);
    if (!camera || !initialized) return;
    if (!e.buttons && !onView(e, container, renderer?.domElement)) { clearHover(); return; }

    // Update status bar with 3D world position (cheap single-plane raycast)
    raycaster.setFromCamera(mouse, camera);
    raycaster.camera = camera;
    const wp = uiStore.workingPlane;
    let groundPlane: THREE.Plane;
    if (wp === 'XY') {
      groundPlane = new THREE.Plane(planeNormal('XY'), -uiStore.nodeCreateZ);
    } else if (wp === 'YZ') {
      groundPlane = new THREE.Plane(planeNormal('YZ'), -uiStore.nodeCreateZ);
    } else {
      groundPlane = new THREE.Plane(planeNormal('XZ'), -uiStore.nodeCreateZ);
    }
    const worldPt = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(groundPlane, worldPt)) {
      const rect = container.getBoundingClientRect();
      uiStore.setMouse(e.clientX - rect.left, e.clientY - rect.top, worldPt.x, worldPt.y);
    }

    if (placementStore.active) { if (placementStore.follow) schedulePlacementHover(e); return; }

    if (uiStore.currentTool === 'node' && uiStore.nodeMode !== 'hinge') scheduleNodeHint(e);
    else if (nodeHint) nodeHint = null;
    if (uiStore.currentTool === 'element') scheduleSnapHint(e);
    else if (snapHint) snapHint = null;
    if (planDraw.active) schedulePlanHint(e);
    if (uiStore.currentTool === 'load' && uiStore.loadType === 'distributed' && uiStore.distLoadPartial && uiStore.appMode !== 'pro') scheduleStretchHint(e);
    else if (stretchHint) stretchHint = null;

    // Schedule the expensive hover/diagram raycast on the next animation frame.
    // During orbit we clear any stale hover and skip entirely — recursive raycasts
    // over a large scene are the main cost of orbit on pro fixtures.
    scheduleHoverRaycast(e);

    // ─── A stretch end dragged along its member: one undo step for the whole drag ──
    if (stretchDrag && camera) {
      updateMouseNDC(e);
      raycaster.setFromCamera(mouse, camera);
      if (!stretchDrag.moved) { historyStore.pushState(); stretchDrag.moved = true; }
      const s = stationOnRay(stretchDrag.h, raycaster.ray);
      const drag = stretchDrag;
      modelStore.withoutUndo(() => moveStretchEnd(drag.h, drag.end, s));
      // The other end, as it now stands.
      const now = activeStretchHandles();
      if (now) stretchDrag = { ...drag, h: now };
      resultsStore.clear3D();
      return;
    }

    // ─── Node dragging ────────────────────────────────────────
    if (draggedNodeId3D !== null && dragStartWorld3D) {
      /*
       * A pixel of jitter during a click is not a drag. It moved the node onto its own snapped
       * position and cleared every result, so clicking a node to look at it took the results
       * away. Past the click threshold, and only when the node would actually move.
       */
      if (!dragMoved3D && Math.hypot(e.clientX - mouseDownPos.x, e.clientY - mouseDownPos.y) <= 5) return;
      const newWorld = getGroundIntersection(e);
      if (newWorld) {
        // The drag works in space coordinates: a standing plane model is
        // rewritten in them before any node is read (undo was pushed on press).
        modelStore.ensureSpaceCoordinates();
        const snapped = uiStore.snapWorld3D(newWorld.x, newWorld.y, newWorld.z);
        const snappedVec = new THREE.Vector3(snapped.x, snapped.y, snapped.z);
        const delta = snappedVec.clone().sub(dragStartWorld3D);
        if (delta.lengthSq() < 1e-18) return;
        if (!dragMoved3D) {
          historyStore.pushState();
          setGeometryDrag(true);
          // Dragging a node that is not selected takes it (shift adds it).
          if (!uiStore.selectedNodes.has(draggedNodeId3D)) uiStore.selectNode(draggedNodeId3D, e.shiftKey);
        }

        if (uiStore.selectedNodes.size > 1 && uiStore.selectedNodes.has(draggedNodeId3D)) {
          for (const nodeId of uiStore.selectedNodes) {
            const node = modelStore.getNode(nodeId);
            if (node) {
              modelStore.updateNode(nodeId, node.x + delta.x, node.y + delta.y, (node.z ?? 0) + delta.z);
            }
          }
        } else {
          modelStore.updateNode(draggedNodeId3D, snapped.x, snapped.y, snapped.z);
        }

        dragStartWorld3D = snappedVec;
        dragMoved3D = true;
        resultsStore.clear();
        resultsStore.clear3D();
      }
      return;
    }

    // ─── Box selection tracking ───────────────────────────────
    if (boxSelect3D) {
      const rect = container.getBoundingClientRect();
      boxSelect3D = { ...boxSelect3D, endX: e.clientX - rect.left, endY: e.clientY - rect.top };
      if (viewState.lasso) lassoPath = extendLasso(lassoPath, { x: boxSelect3D.endX, y: boxSelect3D.endY });
      // Keep re-rendering during the drag so the model stays visible (the camera
      // is static during box-select, so without this the canvas wouldn't repaint).
      invalidate();
      return;
    }

    // ─── Preview while drawing a member or a plate: from what is picked to the pointer ──
    // Once a frame, on the latest move (the snap raycasts and projects every node).
    if (uiStore.currentTool === 'element' || uiStore.shellNodePick.active) drawPreviewFrame.schedule(e);
  }

  const drawPreviewFrame = createFrameCoalescer<MouseEvent>((e) => {
    if (!camera || !initialized) return;
    // Uses cached hoveredData (may lag ≤1 frame behind mouse) so this stays cheap.
    const pick = uiStore.shellNodePick;
    const picked = uiStore.currentTool === 'element' && drawState.memberStart !== null ? [drawState.memberStart]
      : pick.active && pick.target === 'quad' ? pick.picked : [];
    // Drawing a member: the node the next click takes, caught within a few pixels, is ringed,
    // and the preview line ends on it rather than on the floor under the pointer.
    const drawingMember = uiStore.currentTool === 'element' && uiStore.elementMode !== 'hinge';
    const snapId = drawingMember ? memberSnapNode(e) : null;
    const snapAt = snapId !== null && snapId !== drawState.memberStart ? nodeScenePoint(snapId) : null;
    // A frame only when the ring moved, appeared or went.
    if (drawingMember && drawFeedback.setTarget(snapAt)) invalidate();
    if (picked.length > 0) {
      const pts = picked.map(nodeScenePoint).filter((v): v is THREE.Vector3 => v !== null);
      const hovered = hoveredData?.type === 'node' ? nodeScenePoint(hoveredData.id) : null;
      drawFeedback.setPreview(pts, snapAt ?? hovered ?? getGroundIntersection(e));
      invalidate();
    }
  });

  /**
   * rAF-coalesce the expensive hover raycast so a burst of mousemove events
   * collapses to one raycast per animation frame. Skips entirely while the user
   * is orbiting — hover is irrelevant during camera manipulation, and the
   * recursive raycast dominates orbit cost on large fixtures.
   */
  function scheduleHoverRaycast(e: MouseEvent) {
    if (isOrbiting) {
      if (hoveredData) {
        restoreColor(hoveredData);
        hoveredData = null;
        hoveredNodeId3D = null;
        invalidate();
      }
      hoverTooltip = null;
      return;
    }
    pendingHoverEvent = e;
    if (hoverRafId !== null) return;
    hoverRafId = requestAnimationFrame(() => {
      hoverRafId = null;
      const ev = pendingHoverEvent;
      pendingHoverEvent = null;
      if (!ev || !camera || !initialized) return;
      // Re-check orbit in case it started between schedule and frame.
      if (isOrbiting) return;
      runHoverRaycast(ev);
    });
  }

  function runHoverRaycast(e: MouseEvent) {
    updateMouseNDC(e);
    raycaster.setFromCamera(mouse, camera);
    raycaster.camera = camera;

    // Recurse from the parents directly (recursive=true) instead of spreading
    // every child into a new array each hover frame — on shell-heavy models that
    // spread allocated an array of thousands of objects per pointer-move.
    const hits = raycaster.intersectObjects([nodesParent, elementsParent, supportsParent, shellsParent], true);

    let newHover: { type: string; id: number } | null = null;
    for (const hit of hits) {
      const ud = resolveHitUserData(hit);
      if (ud) {
        newHover = ud;
        break;
      }
    }

    if (hoveredData && (!newHover || newHover.id !== hoveredData.id || newHover.type !== hoveredData.type)) {
      restoreColor(hoveredData);
    }

    if (newHover && (!hoveredData || newHover.id !== hoveredData.id || newHover.type !== hoveredData.type)) {
      applyHoverColor(newHover);

      const rect = container.getBoundingClientRect();
      let tooltipText = '';
      if (newHover.type === 'node') {
        const n = modelStore.nodes.get(newHover.id);
        // In the chosen units, as the status bar shows the cursor: the hover read metres beside feet.
        // To the millimetre (`fmtCoord`): automatic precision read x = 150.25 m as «150.3».
        const shown = n ? nodeShown3D(n) : null;
        if (n && shown) tooltipText = t('viewport3d.nodeTooltip').replace('{id}', String(n.id))
          .replace('{x}', `${fmtCoord(shown[0])}`).replace('{y}', `${fmtCoord(shown[1])}`).replace('{z}', `${fmtCoord(shown[2])} ${unitQ('length')}`);
      } else if (newHover.type === 'element') {
        const el = modelStore.elements.get(newHover.id);
        if (el) tooltipText = `Elem ${el.id} [${el.type}] ${el.nodeI}→${el.nodeJ}`;
      } else if (newHover.type === 'support') {
        const s = modelStore.supports.get(newHover.id);
        if (s) tooltipText = t('viewport3d.supportTooltip').replace('{id}', String(s.id)).replace('{type}', supportTypeShown(s.type, uiStore.is3DWorkspace));
      } else if (newHover.type === 'plate' || newHover.type === 'quad') {
        const sh = newHover.type === 'plate' ? modelStore.plates.get(newHover.id) : modelStore.quads.get(newHover.id);
        if (sh) tooltipText = `${newHover.type === 'plate' ? 'Plate' : 'Quad'} ${newHover.id} · t=${dimSaid(sh.thickness)}`;
        const reading = sh && shellContourActive() ? shellReading(newHover.type === 'plate' ? 'p' : 'q', newHover.id) : null;
        if (reading) tooltipText += ` · ${reading}`;
      }
      if (tooltipText) {
        hoverTooltip = { text: tooltipText, x: e.clientX - rect.left + 15, y: e.clientY - rect.top - 10 };
      }
    }

    if (!newHover) {
      const query = resultsStore.queryable3D;
      const dt = query?.diagram;
      const r3d = query?.results;
      if (r3d && dt && DIAGRAM_3D_TYPES.has(dt) && resultsParent.children.length > 0) {
        const diagramHits = raycaster.intersectObjects(resultsParent.children, true);
        let diagramTooltip: string | null = null;
        for (const hit of diagramHits) {
          const ud = hit.object.userData;
          if (ud?.type === 'diagram3dMesh' || ud?.type === 'diagram3dLine') {
            const elemId: number = ud.elementId;
            const kind: Diagram3DKind = ud.kind;
            const elem = modelStore.elements.get(elemId);
            if (!elem) break;
            const ni = modelStore.getNode(elem.nodeI);
            const nj = modelStore.getNode(elem.nodeJ);
            if (!ni || !nj) break;
            const niz = ni.z ?? 0;
            const njz = nj.z ?? 0;
            // Project hit point onto element axis to get t
            const edx = nj.x - ni.x;
            const edy = nj.y - ni.y;
            const edz = njz - niz;
            const lenSq = edx * edx + edy * edy + edz * edz;
            if (lenSq < 1e-12) break;
            const p = hit.point;
            let station = ((p.x - ni.x) * edx + (p.y - ni.y) * edy + (p.z - niz) * edz) / lenSq;
            station = Math.max(0, Math.min(1, station));
            // Find ElementForces3D for this element
            const ef = r3d.elementForces.find(f => f.elementId === elemId);
            if (!ef) break;
            let val: number;
            try {
              val = evaluateDiagramAt(ef, kind, station);
            } catch (error) {
              if (!(error instanceof Error) || error.message !== DIAGRAM_EXTREMA_UNAVAILABLE) throw error;
              diagramTooltip = t(DIAGRAM_EXTREMA_UNAVAILABLE);
              break;
            }
            const formatted = formatDiagramValue3D(val, kind, uiStore.unitSystem);
            const posLabel = `x=${lengthSaid(station * ef.length)}`;
            // The certified bound holds at every point of an engine member (not a split or combined one).
            const cert = ef.pieces?.length || ef.combined ? null
              : diagramBound3D(certificateStore.stationBound<StationBound3D>(true, elemId), kind);
            const qty = kind === 'momentY' || kind === 'momentZ' || kind === 'torsion' ? 'moment' : 'force';
            const pm = boundBeside(formatted, cert ? toDisplay(cert.atPoint, qty, uiStore.unitSystem) : null);
            diagramTooltip = `Elem ${elemId} (${posLabel}): ${formatted}${pm}`;
            break;
          }
        }
        if (diagramTooltip) {
          const rect = container.getBoundingClientRect();
          hoverTooltip = { text: diagramTooltip, x: e.clientX - rect.left + 15, y: e.clientY - rect.top - 10 };
        } else {
          hoverTooltip = null;
        }
      } else {
        hoverTooltip = null;
      }
    }

    // Re-render only when the hover highlight actually changed. newHover is a
    // fresh object literal each call, so the old `hoveredData !== newHover`
    // reference check fired on EVERY mouse move over the SAME object — a wasted
    // full-scene redraw (thousands of draw calls on shell-heavy models). The
    // tooltip is a DOM element (Svelte-reactive), so it doesn't need a WebGL
    // redraw; only the material recolor (applyHoverColor/restoreColor, gated by
    // value) does, and that happens exactly when the value below changes.
    const sameHover = hoveredData?.id === newHover?.id && hoveredData?.type === newHover?.type;
    if (!sameHover) invalidate();
    hoveredData = newHover;
    hoveredNodeId3D = (newHover?.type === 'node') ? newHover.id : null;
  }

  function handleMouseLeave() {
    forgetGizmoPress(axesHit3D);
    gizmoHover = false;
    clearHover();

    // Cancel box select / drag on mouse leave
    if (boxSelect3D) {
      boxSelect3D = null;
      controls.enabled = true;
    }
    if (draggedNodeId3D !== null) {
      // Nothing was pushed before the first movement, so there is nothing to take back.
      draggedNodeId3D = null;
      dragMoved3D = false;
      dragStartWorld3D = null;
      controls.enabled = true;
      finalizeDecorAfterDrag(); // triads/offset viz were suppressed during the drag
    }
  }

  function clearHover() {
    drawFeedback.setTarget(null);
    nodeHint = null;
    stretchHint = null;
    if (hoverRafId !== null) {
      cancelAnimationFrame(hoverRafId);
      hoverRafId = null;
      pendingHoverEvent = null;
    }
    if (hoveredData) {
      restoreColor(hoveredData);
      hoveredData = null;
      invalidate();
    }
    hoverTooltip = null;
    hoveredNodeId3D = null;
  }

  function restoreColor(data: { type: string; id: number }) {
    if (data.type === 'node') {
      const selected = uiStore.selectedNodes.has(data.id);
      nodesInstanced.setBaseColor(data.id, selected ? COLORS.nodeSelected : COLORS.node);
    } else if (data.type === 'element') {
      // Same as applyHoverColor: the group is optional, the batched colour is
      // not. Gated on the group, this restored nothing in wireframe — which
      // did not show, only because the hover it was undoing never painted.
      const group = elementGroups.get(data.id);
      const dt = resultsStore.diagramType;
      if (resultsStore.results3D && (dt === 'axialColor' || dt === 'colorMap' || dt === 'verification')) {
        // No-op: applyHoverColor skips painting while a color mode is
        // active, so there is nothing to restore — and a full
        // syncColorMap3D() here recolored EVERY element (plus a batched
        // position+color re-upload) per hover-out, a multi-ms stall per
        // element crossed on large models. Mode changes mid-hover are
        // covered by the colorMap $effect, which repaints everything.
      } else {
        // In shells mode selectedElements holds plate/quad ids — a frame
        // element with an overlapping id is not selected.
        const selected = uiStore.selectMode !== 'shells' && uiStore.selectedElements.has(data.id);
        const elem = modelStore.elements.get(data.id);
        const wireframe = uiStore.renderMode3D === 'wireframe';
        const isTruss = elem?.type === 'truss';
        const base = wireframe
          ? (isTruss ? COLORS.truss : COLORS.frameWire)
          : (isTruss ? COLORS.truss : COLORS.frame);
        const color = selected ? COLORS.elementSelected : base;
        if (group) setGroupColor(group, color);
        elementsBatched.setBaseColor(data.id, color);
        elementsBatched.flush();
      }
    } else if (data.type === 'support') {
      const gizmo = supportGizmos.get(data.id);
      if (gizmo) {
        const selected = uiStore.selectedSupports.has(data.id);
        setGroupColor(gizmo, selected ? COLORS.elementSelected : COLORS.support);
      }
    } else if (data.type === 'plate' || data.type === 'quad') {
      const key = (data.type === 'plate' ? 'p' : 'q') + data.id;
      const group = sceneCtx.shellGroups.get(key);
      if (group) {
        const sel = uiStore.selectedShells.has(key);
        if (shellContourActive()) {
          paintShellEdge(group, sel ? COLORS.elementSelected : (group.userData.baseEdgeColor as number) ?? COLORS.support);
        } else if (sel) {
          paintShell(group, COLORS.elementSelected, COLORS.elementSelected);
        } else {
          restoreShellColor(group);
        }
      }
    }
  }

  /** Mirror of scene-sync's contour check (so hover/selection don't clobber an
   *  active shell contour). */
  /** The contour's value on one shell, as the hover reads it: the element's own, and the painted corners' span. */
  function shellReading(prefix: 'p' | 'q', id: number): string | null {
    const r3d = resultsStore.results3D;
    if (!r3d) return null;
    const c = resultsStore.shellContourComponent;
    const inputs = shellStressInputs(r3d, c);
    const st = (prefix === 'p' ? inputs.plates : inputs.quads).find((x) => x.elementId === id);
    if (!st) return null;
    const v = shellComponentValue(st, c, contourOptions.face);
    if (!Number.isFinite(v)) return null;
    const meta = shellComponentMeta(c);
    const fmt = (x: number) => (Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 1 ? x.toFixed(2) : x.toPrecision(3));
    const corners = currentShellContourField(r3d, c)?.corners.get(`${prefix}${id}`);
    const span = corners && corners.length ? ` (${fmt(Math.min(...corners))} … ${fmt(Math.max(...corners))})` : '';
    return `${t(shellComponentLabelKey(c))} = ${fmt(v)} ${meta.unit}${span}`;
  }


  function applyHoverColor(data: { type: string; id: number }) {
    if (data.type === 'node') {
      nodesInstanced.setColor(data.id, COLORS.nodeHovered);
    } else if (data.type === 'element') {
      /*
       * NOT gated on having a group. In wireframe — Basic 3D's default — a
       * plain member is a segment of the batched mesh and has no group at
       * all, so `if (group)` skipped the hover highlight on every member in
       * the model. The group is decoration where it exists; the batched
       * colour is the visual.
       */
      const group = elementGroups.get(data.id);
      // Don't override color map colors with hover
      const dt = resultsStore.diagramType;
      if (dt !== 'axialColor' && dt !== 'colorMap' && dt !== 'verification') {
        if (group) setGroupColor(group, COLORS.elementHovered);
        elementsBatched.setColor(data.id, COLORS.elementHovered);
        elementsBatched.flush();
      }
    } else if (data.type === 'support') {
      const gizmo = supportGizmos.get(data.id);
      if (gizmo) setGroupColor(gizmo, COLORS.elementHovered);
    } else if (data.type === 'plate' || data.type === 'quad') {
      const key = (data.type === 'plate' ? 'p' : 'q') + data.id;
      const group = sceneCtx.shellGroups.get(key);
      if (group) {
        if (shellContourActive()) paintShellEdge(group, COLORS.elementHovered);
        else paintShell(group, COLORS.elementHovered, COLORS.elementHovered);
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════
  //  CAMERA HELPERS
  // ═══════════════════════════════════════════════════════════════


  function zoomToFit(opts: { tight?: boolean } = {}) {
    if (uiStore.planView3D) { framePlan(); return; }
    _zoomToFit(camera, controls, modelStore.nodes.size ? modelStore.nodes : templateCorners(), orthoCamera, container, opts);
    invalidate();
  }
  /** With nothing modelled yet, a fit frames the templates: what there is to model over. */
  function templateCorners(): Map<number, { x: number; y: number; z: number }> {
    const shown = modelStore.underlays.filter((u) => u.visible);
    const e = laidExtent(shown);
    const z = shown[0]?.z ?? 0;
    return e ? new Map([[1, { x: e.x0, y: e.y0, z }], [2, { x: e.x1, y: e.y1, z }]]) : modelStore.nodes;
  }

  function frameView() {
    if (uiStore.planView3D) { framePlan(); return; }
    const covers = [...document.querySelectorAll('[data-covers-model]')].map((el) => el.getBoundingClientRect());
    frameKeepingView(camera, controls, modelStore.nodes, orthoCamera, container, container ? coveredTopPx(container.getBoundingClientRect(), covers) : 0);
    invalidate();
  }

  let framedAt: { pose: number[]; model: number } | null = null;
  const cameraPose = () => (controls ? [...camera.position.toArray(), ...controls.target.toArray()] : []);
  /** Outside the plan view, a second press with the camera still where the first left it, on the same model, goes back to the home view. */
  function fitThenHome() {
    if (!controls) return;
    const now = cameraPose();
    const reach = Math.max(1e-6, camera.position.distanceTo(controls.target));
    const still = framedAt !== null && framedAt.model === modelStore.modelVersion && now.every((v, i) => Math.abs(v - framedAt!.pose[i]) < reach * 0.01);
    if (still && !uiStore.planView3D) setView('iso');
    else frameView();
    framedAt = { pose: cameraPose(), model: modelStore.modelVersion };
  }

  // ─── Navigation: what a drag does, and the plan view ──────────
  /**
   * What the mouse does to the camera. By default a left drag orbits (right drag and Shift slide).
   * With the Pan tool set to slide, or in the plan view, a left drag slides the view over its own
   * plane, which seen from above is the floor; the plan view also holds the camera there (no orbit).
   */
  function applyNavigation() {
    if (!controls) return;
    const plan = uiStore.planView3D;
    // In the plan view the Pan tool slides over the floor; another tool keeps its own drag.
    const leftSlides = uiStore.currentTool === 'pan' && (plan || uiStore.dragMode3D === 'slide');
    applyDefaultNavigation(controls, { leftSlides, plan });
  }
  $effect(() => {
    void uiStore.planView3D; void uiStore.dragMode3D; void uiStore.currentTool;
    untrack(applyNavigation);
  });

  /** What the plan view replaced, put back when it is left. */
  let beforePlan: { mode: 'perspective' | 'orthographic'; tool: typeof uiStore.currentTool } | null = null;
  /** With no level above, the cut a little over the floor: the beams and the slab on it stay. */
  const PLAN_CUT_M = 0.15;
  /**
   * The plan view of the storey on level `z`: the camera over it and the plan's own cut at the next
   * level, its ceiling, so its beams and slab show. The cut plane a person set stays as it was.
   */
  function followLevel(z: number) {
    if (!camera || !controls) return;
    uiStore.planCutZ = storeyAt(modelStore.grid?.levels ?? [], z).ceiling?.z ?? z + PLAN_CUT_M;
    const dz = z - controls.target.z;
    controls.target.z += dz;
    camera.position.z += dz;
    controls.update();
    invalidate();
  }
  const OVERHEAD_TIP = 2e-6;
  const TOP_VIEW_TIP = 0.018;
  type Box = { x0: number; x1: number; y0: number; y1: number };
  const spanBoth = (a: Box | null, b: Box | null): Box | null =>
    a && b ? { x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1) } : a ?? b;
  function framePlan() {
    if (!camera || !controls) return;
    let { center, maxDim } = _getModelBounds(modelStore.nodes);
    // The plan frames what there is to draw over (the templates laid, the grid's axes) with what is already drawn, close.
    const under = uiStore.analysisMode === 'pro' ? spanBoth(laidExtent(modelStore.underlays), axesExtent(modelStore.grid)) : null;
    let near = 1.8;
    if (under) {
      const h = modelStore.nodes.size ? maxDim / 2 : 0;
      const b = modelStore.nodes.size
        ? { x0: Math.min(under.x0, center.x - h), x1: Math.max(under.x1, center.x + h), y0: Math.min(under.y0, center.y - h), y1: Math.max(under.y1, center.y + h) }
        : under;
      center = new THREE.Vector3((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, 0);
      maxDim = Math.max(b.x1 - b.x0, b.y1 - b.y0, 4);
      near = 1.45;
      // Held a little high, clear of the drawing bar along the bottom of the view.
      const r = (uiStore.planRotation * Math.PI) / 180, lift = maxDim * 0.1;
      center = new THREE.Vector3(center.x + Math.sin(r) * lift, center.y - Math.cos(r) * lift, 0);
    }
    placeOverhead(camera, controls, { x: center.x, y: center.y, z: uiStore.nodeCreateZ }, maxDim * near, uiStore.planRotation, OVERHEAD_TIP);
    if (camera === orthoCamera) syncOrthoFrustum(container ? container.clientWidth / container.clientHeight : 1);
    invalidate();
  }
  function turnPlan() {
    if (!camera || !controls) return;
    placeOverhead(camera, controls, controls.target, camera.position.distanceTo(controls.target), uiStore.planRotation, OVERHEAD_TIP);
    invalidate();
  }
  function enterPlanView() {
    if (!camera || !controls || beforePlan) return;
    beforePlan = { mode: uiStore.cameraMode3D, tool: uiStore.currentTool };
    if (uiStore.cameraMode3D === 'perspective') setCameraMode('orthographic');
    framePlan();
    followLevel(uiStore.nodeCreateZ);
    // On entering, a drag slides over the floor (the Pan tool); any other tool can still be taken.
    uiStore.currentTool = 'pan';
    applyNavigation();
  }
  function exitPlanView() {
    if (!beforePlan) return;
    const b = beforePlan;
    beforePlan = null;
    uiStore.planCutZ = null;
    if (uiStore.currentTool === 'pan' && b.tool !== 'pan') uiStore.currentTool = b.tool;
    // Left straight down, the first orbit would spin about the pole.
    if (camera && controls && camera.position.z - controls.target.z > 0.999 * camera.position.distanceTo(controls.target)) {
      placeOverhead(camera, controls, controls.target, camera.position.distanceTo(controls.target), uiStore.planRotation, TOP_VIEW_TIP);
    }
    if (uiStore.cameraMode3D !== b.mode) setCameraMode(b.mode);
    applyNavigation();
    invalidate();
  }
  $effect(() => {
    const on = uiStore.planView3D;
    untrack(() => { if (on) enterPlanView(); else exitPlanView(); });
  });
  $effect(() => {
    void uiStore.planRotation;
    untrack(() => { if (uiStore.planView3D && beforePlan) turnPlan(); });
  });
  $effect(() => {
    void uiStore.planView3D; void uiStore.planCutZ; void uiStore.planBelow; void uiStore.nodeCreateZ; void modelStore.grid;
    toneDirty = true;
    invalidate();
  });
  // The working level moves the plan view with it: the camera and the cut follow.
  $effect(() => {
    const z = uiStore.nodeCreateZ;
    void (modelStore.grid?.levels ?? []).map((l) => l.z).join();
    untrack(() => { if (uiStore.planView3D && beforePlan) followLevel(z); });
  });

  function handleCameraViewEvent(e: Event) {
    const which = (e as CustomEvent<PresetView>).detail;
    if (['top', 'bottom', 'front', 'back', 'right', 'left', 'side', 'iso'].includes(which)) setView(which);
  }

  /**
   * Frame the selected joint, so it can actually be looked at.
   *
   * A designed plate is a couple of hundred millimetres across and the shed around it is tens of
   * metres, so at model zoom the joint is smaller than a pixel: the geometry was correct and
   * unusable at the same time. This puts the orbit target on the joint and pulls the camera to a
   * distance derived from the joint's own bounding radius — measured from the parts, heads
   * included, so a bolt head is not cropped.
   *
   * It does NOT fire on selection. Re-framing the camera because someone clicked a row would
   * take the view away from a user who was looking at the whole structure; this is a command
   * they ask for, next to «zoom to fit».
   */
  function zoomToJoint() {
    if (!camera || !controls || !jointCentreM || jointBoundingRadiusM <= 0) return;
    const centre = new THREE.Vector3(jointCentreM.x, jointCentreM.y, jointCentreM.z);
    // Three radii back: the joint fills a comfortable part of the frame without touching the
    // near plane, on either camera.
    const distance = jointBoundingRadiusM * 3;
    const direction = camera.position.clone().sub(controls.target).normalize();
    if (direction.lengthSq() < 1e-9) direction.set(1, 1, 1).normalize();
    controls.target.copy(centre);
    camera.position.copy(centre).addScaledVector(direction, distance);
    if (camera === orthoCamera) {
      // An orthographic camera does not zoom by moving, so its frustum is what has to shrink.
      const aspect = container ? container.clientWidth / container.clientHeight : 1;
      const halfH = jointBoundingRadiusM * 1.5;
      orthoCamera.top = halfH;
      orthoCamera.bottom = -halfH;
      orthoCamera.left = -halfH * aspect;
      orthoCamera.right = halfH * aspect;
      orthoCamera.updateProjectionMatrix();
    }
    controls.update();
    invalidate();
  }

  function setView(view: PresetView) {
    // Another standard view leaves the plan view (which holds the camera above the floor).
    if (view !== 'top' && uiStore.planView3D) uiStore.planView3D = false;
    if (uiStore.planView3D) { framePlan(); return; }
    _setView(view, camera, controls, modelStore.nodes);
    invalidate();
  }

  // ─── 3D Axis gizmo (bottom-left corner) ────────────────────
  let gizmoCanvas: HTMLCanvasElement | null = null;
  let axesHit3D: HTMLButtonElement | undefined = $state();
  let gizmoHover = $state(false);

  /*
   * A second window on a saved view, in the lower-right corner of the same canvas.
   *
   * Drawn with the scissor on the one renderer rather than as a second viewport: the scene, its
   * results and its labels are shared, so the corner always shows the model as it is now, and a
   * PNG export takes both. The camera is its own, placed from the saved view on every frame.
   */
  let insetCamera: THREE.PerspectiveCamera | null = null;
  const insetBox = $derived.by(() => {
    const id = viewState.insetViewId;
    return id === null ? null : modelStore.views.find((v) => v.id === id) ?? null;
  });
  function renderInset() {
    const v = insetBox;
    if (!v || !renderer || !container) return;
    const w = container.clientWidth, h = container.clientHeight;
    const iw = Math.max(160, Math.round(w * 0.28)), ih = Math.max(120, Math.round(h * 0.28));
    const x = w - iw - 12, y = 12;
    insetCamera ??= new THREE.PerspectiveCamera(50, 1, 0.01, 1e6);
    insetCamera.aspect = iw / ih;
    setCameraUp(insetCamera);
    insetCamera.position.set(v.position.x, v.position.y, v.position.z);
    insetCamera.lookAt(v.target.x, v.target.y, v.target.z);
    insetCamera.updateProjectionMatrix();
    renderer.setScissorTest(true);
    renderer.setViewport(x, y, iw, ih);
    renderer.setScissor(x, y, iw, ih);
    renderer.render(scene, insetCamera);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, w, h);
  }
  $effect(() => { insetBox; invalidate(); });

  function drawAxisGizmo() {
    if (!gizmoCanvas || !camera) return;
    drawAxisGizmoOn(gizmoCanvas, camera);
  }


  function toggleCameraMode() {
    setCameraMode(camera === orthoCamera ? 'perspective' : 'orthographic');
  }
  function setCameraMode(newMode: 'perspective' | 'orthographic') {
    if (!camera || !controls || !renderer) return;
    if (uiStore.planView3D && newMode === 'perspective') { uiStore.cameraMode3D = 'orthographic'; return; }
    const isPersp = camera !== orthoCamera;
    if ((newMode === 'perspective') === isPersp) { uiStore.cameraMode3D = newMode; return; }
    const from = isPersp ? perspCamera : orthoCamera;
    const to = isPersp ? orthoCamera : perspCamera;

    // Copy position, rotation, up
    to.position.copy(from.position);
    to.up.copy(from.up);
    to.lookAt(controls.target);

    camera = to;
    controls.object = camera;

    // Sync ortho frustum from distance
    if (newMode === 'orthographic') {
      const aspect = container ? container.clientWidth / container.clientHeight : 1;
      syncOrthoFrustum(aspect);
    } else {
      perspCamera.updateProjectionMatrix();
    }

    uiStore.cameraMode3D = newMode;
    invalidate();
  }
  $effect(() => {
    const m = uiStore.cameraMode3D;
    untrack(() => { if (camera && (m === 'orthographic') !== (camera === orthoCamera)) setCameraMode(m); });
  });

  // ─── Utils ──────────────────────────────────────────────────

  function handleResize() {
    if (!container || !renderer || !camera) return;
    _handleResize(container, renderer, perspCamera, orthoCamera, camera, controls);
  }

  function updateClippingPlane() {
    if (!renderer) return;
    const planes: THREE.Plane[] = [];
    // The plan view's own cut, beside the cut plane a person set.
    if (uiStore.planView3D && uiStore.planCutZ !== null) {
      planPlane.constant = planClipZ(uiStore.planCutZ);
      planes.push(planPlane);
    }
    if (uiStore.clippingEnabled) {
      // Normal vector: axis direction (clips on negative side of plane)
      const normal = new THREE.Vector3(
        uiStore.clippingAxis === 'x' ? -1 : 0,
        uiStore.clippingAxis === 'y' ? -1 : 0,
        uiStore.clippingAxis === 'z' ? -1 : 0,
      );
      clippingPlane.normal.copy(normal);
      clippingPlane.constant = uiStore.clippingPosition;
      planes.push(clippingPlane);
    }
    renderer.clippingPlanes = planes;
  }

  function syncOrthoFrustum(aspect?: number) {
    if (!orthoCamera || !controls) return;
    const containerAspect = timelapseAspect ?? (container ? container.clientWidth / container.clientHeight : 1);
    _syncOrthoFrustum(orthoCamera, camera.position, controls.target, containerAspect, aspect ?? timelapseAspect ?? undefined);
  }

  /** Where the camera is looking, in the working plane, and how wide the view is. */
  function gridView(): { u: number; v: number; span: number } | undefined {
    if (!camera || !controls || !container) return undefined;
    const dist = camera.position.distanceTo(controls.target);
    if (!(dist > 0)) return undefined;
    const fov = (camera as THREE.PerspectiveCamera).isPerspectiveCamera
      ? ((camera as THREE.PerspectiveCamera).fov * Math.PI) / 180
      : (50 * Math.PI) / 180;
    const span = 2 * dist * Math.tan(fov / 2);
    const t = controls.target;
    /* The two in-plane axes, in the plane's own order. */
    if (uiStore.workingPlane === 'XY') return { u: t.x, v: t.y, span };
    if (uiStore.workingPlane === 'XZ') return { u: t.x, v: t.z, span };
    return { u: t.y, v: t.z, span };
  }

  function updateGrid() {
    if (!scene) return;
    const view = gridView();
    /* Kept in step with what was just drawn: a settings change or a model load calls
       this directly, and a stale key would make the next frame rebuild it again. */
    lastGridKey = gridKey(gridLayout(uiStore.gridSize3D, uiStore.gridExtent3D, view));
    gridGroup = _updateGrid(
      scene, gridGroup, uiStore.showGrid3D, uiStore.gridSize3D, uiStore.gridExtent3D,
      uiStore.workingPlane, uiStore.nodeCreateZ, view,
    );
    syncCameraRange();
  }

  /**
   * Keep the view frustum big enough for everything that must be drawn.
   *
   * The far plane was a literal 1000 from when the grid was 50 m across; see
   * the note where the cameras are built. A grid of extent E reaches E/2 from
   * the centre, and the camera can be that far out again, so the diagonal a
   * frustum has to contain is comfortably a few times E. The cost of too
   * little is a floor that disappears in pieces while you orbit; the cost of
   * too much is depth precision (the depth buffer is not logarithmic), so the
   * perspective camera's far plane follows the distance too (farPlaneFor,
   * kept by syncNearPlane); the orthographic one, whose depth is linear,
   * keeps the generous range.
   */
  /**
   * The near plane follows the distance to what is looked at, so zooming in on a
   * part a few millimetres across does not cut it away, and a whole building
   * keeps the depth precision of the old fixed 0.1 m. The far plane follows it
   * as well, still reaching the grid's far corner.
   */
  function syncNearPlane() {
    if (!camera || !(camera as THREE.PerspectiveCamera).isPerspectiveCamera) return;
    const cam = camera as THREE.PerspectiveCamera;
    const dist = cam.position.distanceTo(controls.target);
    const near = nearPlaneFor(dist);
    const far = farPlaneFor(dist, uiStore.gridExtent3D);
    if (Math.abs(cam.near - near) > near * 0.05 || Math.abs(cam.far - far) > far * 0.05) {
      cam.near = near;
      cam.far = far;
      cam.updateProjectionMatrix();
    }
  }

  function syncCameraRange() {
    const reach = Math.max(uiStore.gridExtent3D, 50);
    const far = Math.max(2000, reach * 4);
    if (orthoCamera && orthoCamera.far !== far) {
      orthoCamera.far = far;
      orthoCamera.updateProjectionMatrix();
    }
    if (perspCamera && controls) {
      const pf = farPlaneFor(perspCamera.position.distanceTo(controls.target), uiStore.gridExtent3D);
      if (perspCamera.far !== pf) {
        perspCamera.far = pf;
        perspCamera.updateProjectionMatrix();
      }
    }
  }

  function createFatAxes(): THREE.Group {
    return _createFatAxes(fatLineResolution);
  }

  function addAxisLabels() {
    axisLabelSprites = _addAxisLabels(scene);
  }
  /** The view split in two (PRO, not on a phone): this view on the left, the other half beside it. */
  const splitOn = $derived(viewState.split && uiStore.analysisMode === 'pro' && !uiStore.isMobile
    && (!__PUBLIC_FEATURES__.proRcSheets || !sceneHost.solo));
  let splitView: { render: () => void } | undefined = $state();
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="viewport3d-wrapper"
  class:split-main={splitOn}
  bind:this={container}
  style="cursor: {gizmoHover ? 'pointer' : cursorStyle};"
  onmousedown={__PUBLIC_FEATURES__.proRcSheets ? (e) => { if (!sceneHost.solo) handleMouseDown(e); } : handleMouseDown}
  onpointerdowncapture={onRightDown}
  onpointerupcapture={onRightUp}
  onmouseup={__PUBLIC_FEATURES__.proRcSheets ? (e) => { if (!sceneHost.solo) handleMouseUp(e); } : handleMouseUp}
  ondblclick={__PUBLIC_FEATURES__.proRcSheets ? (e) => { if (!sceneHost.solo) handleDoubleClick3D(e); } : handleDoubleClick3D}
  onmousemove={__PUBLIC_FEATURES__.proRcSheets ? (e) => { if (!sceneHost.solo) handleMouseMove(e); } : handleMouseMove}
  onmouseleave={handleMouseLeave}
  oncontextmenu={__PUBLIC_FEATURES__.proRcSheets ? (e) => { if (sceneHost.solo) e.preventDefault(); else handleContextMenu3D(e); } : handleContextMenu3D}
  data-scene-solo={(__PUBLIC_FEATURES__.proRcSheets && sceneHost.solo) || undefined}
>
  {#if resultsStore.screen.held}<span class="pending-result" role="status">{t('pro.calculating')}</span>{/if}
  {#if uiStore.planView3D}<PlanViewChip />{/if}

  <!-- The despiece, drawn over the scene in screen space (`canvas/free-body.ts`); only while it is on. -->
  {#if resultsStore.diagramType === 'despiece'}
    <canvas class="fb-overlay" bind:this={fbCanvas} aria-hidden="true"></canvas>
  {/if}
  {#if stretchHint && uiStore.currentTool === 'load'}
    {@const h = stretchHint}
    {@const dx = h.I.x - h.J.x}
    {@const dy = h.I.y - h.J.y}
    {@const n = Math.hypot(dx, dy) || 1}
    <svg class="node-hint" aria-hidden="true" data-testid="stretch-hint-3d" data-ok={h.ok}>
      {#if h.ok && h.p && h.q}
        <line class="nh-member" x1={h.p.x} y1={h.p.y} x2={h.q.x} y2={h.q.y} />
        <circle class="nh-free" cx={h.p.x} cy={h.p.y} r="3.5" />
        <circle class="nh-free" cx={h.q.x} cy={h.q.y} r="3.5" />
      {:else if h.text}
        <text class="nh-text nh-warn" x={h.mx + 12} y={h.my - 14}>{h.text}</text>
      {/if}
      <text class="nh-text nh-end" class:nh-warn={!h.ok} x={h.I.x + dx / n * 14 + dy / n * 10} y={h.I.y + dy / n * 14 - dx / n * 10}>I</text>
    </svg>
  {/if}
  {#if nodeHint && uiStore.currentTool === 'node'}
    {@const h = nodeHint}
    <svg class="node-hint" aria-hidden="true" data-testid="node-hint-3d" data-kind={h.kind}>
      {#if h.kind === 'onMember'}
        <line class="nh-member" x1={h.a.x} y1={h.a.y} x2={h.b.x} y2={h.b.y} />
        <circle class="nh-split" cx={h.sx} cy={h.sy} r="6" />
        <path class="nh-plus" d={`M${h.sx - 3} ${h.sy}h6M${h.sx} ${h.sy - 3}v6`} />
        <text class="nh-text" x={h.sx + 12} y={h.sy - 12}>{t(h.midpoint ? 'viewport.nodeSplitsMid' : 'viewport.nodeSplits').replace('{id}', String(h.elementId))}</text>
      {:else if h.kind === 'onNode'}
        <circle class="nh-there" cx={h.sx} cy={h.sy} r="11" />
        <text class="nh-text nh-warn" x={h.sx + 14} y={h.sy - 12}>{t('viewport.nodeAlreadyThere')}</text>
      {:else if h.snap?.mode}
        {@render osnapGlyph(h.snap.mode, h.sx, h.sy, h.snap.label)}
      {:else}
        <circle class="nh-free" cx={h.sx} cy={h.sy} r="5" />
        {#if h.snap?.label}<text class="nh-text" x={h.sx + 12} y={h.sy - 12}>{h.snap.label}</text>{/if}
      {/if}
    </svg>
  {/if}
  <!-- The snap's mark, as CAD programs draw them: square end, triangle middle, circle centre,
       diamond quadrant, cross intersection, right angle perpendicular, hourglass nearest. -->
  {#snippet osnapGlyph(mode: string, x: number, y: number, label?: string)}
    <g class="osnap" data-mode={mode}>
      {#if mode === 'endpoint'}<rect x={x - 6} y={y - 6} width="12" height="12" />
      {:else if mode === 'midpoint'}<path d={`M${x} ${y - 7}L${x + 7} ${y + 5}L${x - 7} ${y + 5}Z`} />
      {:else if mode === 'center'}<circle cx={x} cy={y} r="7" />
      {:else if mode === 'quadrant'}<path d={`M${x} ${y - 7}L${x + 7} ${y}L${x} ${y + 7}L${x - 7} ${y}Z`} />
      {:else if mode === 'intersection'}<path d={`M${x - 6} ${y - 6}L${x + 6} ${y + 6}M${x + 6} ${y - 6}L${x - 6} ${y + 6}`} />
      {:else if mode === 'perpendicular'}<path d={`M${x - 7} ${y + 6}H${x + 7}M${x - 3} ${y + 6}V${y - 7}M${x - 3} ${y + 2}H${x + 1}V${y + 6}`} />
      {:else if mode === 'grid'}<circle cx={x} cy={y} r="5" /><path d={`M${x - 8} ${y}H${x + 8}M${x} ${y - 8}V${y + 8}`} />
      {:else}<path d={`M${x - 6} ${y - 6}H${x + 6}L${x - 6} ${y + 6}H${x + 6}Z`} />{/if}
      {#if label}<text class="nh-text" x={x + 12} y={y - 12}>{label}</text>{/if}
    </g>
  {/snippet}
  {#if planDraw.active && planHint}
    <svg class="node-hint plan-draw-hint" aria-hidden="true" data-testid="plan-draw-hint">
      {#each planHint.empty as e, i (i)}<polygon class="pd-empty" points={e.points} /><text class="pd-empty-q" x={e.x} y={e.y} data-testid="plan-draw-empty-panel">?</text>{/each}
      {#each planHint.guides as g, i (i)}<line class="pd-guide" x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} data-testid="plan-draw-guide" />{/each}
      {#each planHint.acquired as q, i (i)}<path class="pd-acq" d="M {q.x - 4} {q.y} h 8 M {q.x} {q.y - 4} v 8" />{/each}
      {#each planHint.frames as f, i (i)}<polygon class="pd-frames" points={f} data-testid="plan-draw-frames" />{/each}
      {#each planHint.outlines as o, i (i)}<polygon points={o} data-testid="plan-draw-outline" />{/each}
      {#each planHint.sides as f, i (i)}
        <line class={f.kind === 'free' ? 'pd-free' : 'pd-held'} x1={f.x1} y1={f.y1} x2={f.x2} y2={f.y2} data-testid={f.kind === 'free' ? 'plan-draw-free-edge' : 'plan-draw-held-edge'} />
        {#if f.label}<text class="pd-side-label" class:free={f.kind === 'free'} x={f.mx} y={f.my - 6}>{f.label}</text>{/if}
      {/each}
      {#if planHint.snap}<g data-testid="plan-draw-snap" data-mode={planHint.snap.mode}>{@render osnapGlyph(planHint.snap.mode, planHint.snap.sx, planHint.snap.sy, planHint.snap.label)}</g>{/if}
      {#if planHint.text}<text class="nh-text" x={planHint.mx + 14} y={planHint.my + 22}>{planHint.text}</text>{/if}
    </svg>
  {/if}
  {#if uiStore.analysisMode === 'pro' && uiStore.planView3D}<PlanGrips project={projectToScreen} />{/if}
  {#if !planDraw.active && planDraw.paused && uiStore.planView3D}
    <div class="vp-plan-draw vp-plan-resume" onmousedown={(e) => e.stopPropagation()} onpointerdown={(e) => e.stopPropagation()} role="toolbar" tabindex="-1">
      <button class="pk-btn pk-btn-primary" onclick={() => planDraw.resume()} data-testid="plan-draw-resume">▶ {tp('planDraw.resume', { kind: t(`planDraw.kind.${planDraw.paused}`) })}</button>
      <button class="vp-resume-x" onclick={() => planDraw.forgetPause()} aria-label={t('planDraw.exit')} title={t('planDraw.exit')} data-testid="plan-draw-resume-close">×</button>
    </div>
  {/if}
  {#if planDraw.active}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="vp-plan-draw" onmousedown={(e) => e.stopPropagation()} onpointerdown={(e) => e.stopPropagation()}><PlanDrawBar /></div>
  {/if}
  {#if snapHint && uiStore.currentTool === 'element'}
    <svg class="node-hint" aria-hidden="true" data-testid="osnap-hint" data-mode={snapHint.mode}>
      {@render osnapGlyph(snapHint.mode, snapHint.sx, snapHint.sy, snapHint.label)}
    </svg>
  {/if}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="vp-prompt" onmousedown={(e) => e.stopPropagation()} onpointerdown={(e) => e.stopPropagation()}
    ontouchstart={(e) => e.stopPropagation()}><ConnectionPrompt /></div>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="vp-hidden-chip" onmousedown={(e) => e.stopPropagation()} onpointerdown={(e) => e.stopPropagation()}
    ontouchstart={(e) => e.stopPropagation()}><HiddenItemsChip /></div>
  {#if uiStore.isMobile && uiStore.appMode === 'basico'}
    <!-- The phone's delete button: over the model's lower right corner, level
         with the axes; the canvas shrinks for the sheet, so it rises with it.
         A press here is not a press on the model. -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="vp-delete" onmousedown={(e) => e.stopPropagation()} onpointerdown={(e) => e.stopPropagation()}
      ontouchstart={(e) => e.stopPropagation()}><SelectionClipboardButtons floating /><SelectionDeleteButton floating /></div>
  {/if}
  <!-- Dev perf HUD (Shift+P or ?perf). Reads: high `calls` + stable `geos` = GPU
       draw-call bound; `geos`/`texs` spiking + high `syncMs` while editing = CPU
       teardown/rebuild churn. -->
  {#if perfHud.on}
    <div class="perf-hud" data-flush={perfHud.flush}>
      <div><b>3D perf</b> <span style="opacity:.6">(Shift+P)</span></div>
      <div>fps <b>{perfHud.fps}</b> · render <b>{perfHud.renderMs}</b>ms</div>
      <!-- "/window", not "/250ms": the loop renders on demand, so a window is ≥250ms
           and is however long it took to accumulate — it spans idle gaps. -->
      <div>sync <b>{perfHud.syncMs}</b>ms/window</div>
      <div>draw calls <b>{perfHud.calls}</b> · tris <b>{(perfHud.tris / 1000).toFixed(0)}</b>k</div>
      <div>geos <b>{perfHud.geos}</b> · texs <b>{perfHud.texs}</b></div>
    </div>
  {/if}
  <!-- Camera preset buttons -->
  <!--
    Not on a PRO or Basic phone.
    ──────────────────
    Nine buttons down the right edge cost a 44 px column of the only thing the
    reader came to look at, and the last of them sat behind the bottom sheet
    where nothing could reach it. PRO's phone bar carries the same set as one
    split button, and so does Basic's.
  -->
  {#if !(uiStore.isMobile && (uiStore.appMode === 'pro' || uiStore.appMode === 'basico'))}
  <div class="camera-controls" class:view-dock={!uiStore.isMobile} data-tour="camera-controls" style:top={uiStore.isMobile ? `${uiStore.floatingToolsTopOffset}px` : undefined}>
    <!--
      ── Two buttons, not nine ────────────────────────────────────────
      The stack had grown to nine: fit, three axis views, projection,
      clipping, measure and the sections toggle, all permanently on screen.
      That is a 32 px column down the side of the only thing the reader came
      to look at, and eight of the nine are things you reach for once and
      then leave alone.

      What stays visible is what changes moment to moment: the pointer mode.
      Everything about HOW THE MODEL IS SHOWN goes behind one cube, because
      that is the question they all answer. The menu closes on a choice —
      picking a view is a thing you do once, not a mode you live in.
    -->
    <PointerModeButton />
    {#if !uiStore.isMobile}
      <button onclick={fitThenHome} title={t('appShell.fitThenHome')} aria-label={t('appShell.fitThenHome')} data-testid="dock-fit">
        <Icon name="fit" size={17} />
      </button>
      <span class="view-dock-rule" aria-hidden="true"></span>
    {/if}

    <div class="cam-menu-wrap">
      <button
        class="cam-btn cam-cube"
        class:on={camMenuOpen}
        onclick={() => (camMenuOpen = !camMenuOpen)}
        title={t('viewport3d.viewOptions')}
        aria-label={t('viewport3d.viewOptions')}
        aria-expanded={camMenuOpen}
        data-testid="cam-menu"
      >
        <Icon name="viewCube" size={17} />
        <span class="cam-caret" aria-hidden="true"></span>
      </button>

      {#if camMenuOpen}
        <!-- A backdrop that only closes, so the menu does not trap the pointer. -->
        <button
          class="cam-backdrop"
          onclick={() => (camMenuOpen = false)}
          aria-label={t('ribbon.close')}
          tabindex="-1"
        ></button>
        <ViewMenu3D pro={uiStore.analysisMode === 'pro'} onfit={frameView} onhome={() => setView('iso')} onview={setView} onprojection={(m) => { if (uiStore.cameraMode3D !== m) toggleCameraMode(); }} onclose={() => (camMenuOpen = false)} />
      {/if}
    </div>
  </div>
  {/if}

  {#if buildTimelapse.active}
    <!-- What the timelapse records, shown as it will be: the picture, fitted and letterboxed. -->
    <div class="tl-stage" class:studio={buildTimelapse.style === 'studio'} use:mountTimelapseFrame></div>
    <BuildTimelapsePanel picture={timelapseFrame?.canvas ?? null} stage={container} />
  {/if}

  <!-- Clipping plane controls -->
  {#if uiStore.clippingEnabled}
    <div class="clip-controls" style="top: {uiStore.floatingToolsTopOffset}px; left: {uiStore.showFloatingTools ? 12 : 48}px">
      <div class="clip-axis-btns">
        {#each ['X', 'Y', 'Z'] as const as ax}
          {@const k = modelAxisOf(ax)}
          <button
            class:active-ax={uiStore.clippingAxis === XYZ[k.index]}
            onclick={() => { uiStore.clippingAxis = XYZ[k.index]; }}
          >{ax}</button>
        {/each}
      </div>
      <input
        type="range"
        min="-30"
        max="30"
        step="0.1"
        value={clipSign * uiStore.clippingPosition}
        oninput={(e) => { uiStore.clippingPosition = clipSign * +e.currentTarget.value; }}
        class="clip-slider"
      />
      <span class="clip-val">{(clipSign * uiStore.clippingPosition).toFixed(1)}</span>
    </div>
  {/if}

  <!-- Coordinate input dialog -->
  {#if showCoordDialog}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="coord-dialog-overlay" onkeydown={(e) => { if (e.key === 'Escape') cancelCoordDialog(); }}>
      <div class="coord-dialog">
        <div class="coord-title">{t('viewport3d.createNodeCoords')}</div>
        <div class="coord-row">
          <label>X ({unitQ('length')})</label>
          <!-- svelte-ignore a11y_autofocus -->
          <input type="number" step="any" bind:value={coordX} autofocus
            onkeydown={(e) => { if (e.key === 'Enter') submitCoordDialog(); }}
          />
        </div>
        <div class="coord-row">
          <label>Y ({unitQ('length')})</label>
          <input type="number" step="any" bind:value={coordY}
            onkeydown={(e) => { if (e.key === 'Enter') submitCoordDialog(); }}
          />
        </div>
        <div class="coord-row">
          <label>Z ({unitQ('length')})</label>
          <input type="number" step="any" bind:value={coordZ}
            onkeydown={(e) => { if (e.key === 'Enter') submitCoordDialog(); }}
          />
        </div>
        <div class="coord-actions">
          <button class="coord-btn-ok" onclick={submitCoordDialog}>{t('viewport3d.create')}</button>
          <button class="coord-btn-cancel" onclick={cancelCoordDialog}>{t('viewport3d.cancel')}</button>
        </div>
      </div>
    </div>
  {/if}

  <!-- Box select overlay (AutoCAD-style) -->
  {#if boxSelect3D && viewState.lasso && lassoPath.length > 1}
    <svg class="lasso-path" data-testid="lasso-path"><polygon points={lassoPath.map((p) => `${p.x},${p.y}`).join(' ')} /></svg>
  {:else if boxSelect3D}
    {@const x = Math.min(boxSelect3D.startX, boxSelect3D.endX)}
    {@const y = Math.min(boxSelect3D.startY, boxSelect3D.endY)}
    {@const w = Math.abs(boxSelect3D.endX - boxSelect3D.startX)}
    {@const h = Math.abs(boxSelect3D.endY - boxSelect3D.startY)}
    {@const isWindow = boxSelect3D.endX >= boxSelect3D.startX}
    <div
      class="box-select-rect"
      class:window-mode={isWindow}
      class:crossing-mode={!isWindow}
      style="left: {x}px; top: {y}px; width: {w}px; height: {h}px;"
    ></div>
  {/if}

  <!-- Hover tooltip -->
  {#if hoverTooltip}
    <div class="hover-tooltip" style="left: {hoverTooltip.x}px; top: {hoverTooltip.y}px;">
      {hoverTooltip.text}
    </div>
  {/if}
  {#if insetBox}
    <div class="inset-frame" data-testid="view-inset" style="width:max(160px, 28%);height:max(120px, 28%)">
      <span>{insetBox.name}</span>
    </div>
  {/if}
  <canvas
    bind:this={gizmoCanvas}
    class="axis-gizmo"
    width="80"
    height="80"
  ></canvas>
  {#if __PUBLIC_FEATURES__.globalAxes && uiStore.showAxes3D}
    <button type="button" class="axis-gizmo-hit" bind:this={axesHit3D} title={t('axes.open')} aria-label={t('axes.open')} data-testid="axes-open-3d" onclick={() => { axesStore.pickerOpen = true; }}></button>
    <AxesAffordance hover={gizmoHover} size={80} z={10} />
  {/if}

  <QuickInfoCard />
  {#if __PUBLIC_FEATURES__.proPlatesUnified}<PlateSelectionCard />{/if}
</div>
{#if splitOn && scene}
  <SplitView3D bind:this={splitView} {scene} parents={() => ({ elements: elementsParent, nodes: nodesParent })} />
{/if}


<style>
  .pending-result { position: absolute; top: 0.5rem; left: 50%; transform: translateX(-50%); z-index: 2; pointer-events: none; background: var(--st-surface); color: var(--st-text); padding: 0.25rem 0.5rem; }
  .viewport3d-wrapper {
    width: 100%;
    height: 100%;
    position: relative;
    overflow: hidden;
    container-type: size;
  }
  .viewport3d-wrapper.split-main { width: 50%; }

  /* Dev perf HUD — measurement only (Shift+P / ?perf). */
  .perf-hud {
    position: absolute;
    bottom: 8px;
    left: 8px;
    z-index: 50;
    pointer-events: none;
    font: 11px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace;
    color: var(--st-text);
    background: color-mix(in srgb, var(--st-bg) 82%, transparent);
    border: 1px solid rgba(120, 180, 255, 0.25);
    border-radius: 6px;
    padding: 6px 8px;
    white-space: nowrap;
  }
  .perf-hud b { color: #fff; }

  /* The scene's canvas fills the viewport; the timelapse picture sizes itself (letterboxed). */
  .fb-overlay {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 2;
  }
  .node-hint { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 2; overflow: visible; }
  .vp-plan-resume { display: flex; align-items: center; gap: 4px; }
  .vp-resume-x { border: none; background: var(--st-surface); color: var(--st-text-2); border-radius: 4px; cursor: pointer; padding: 2px 6px; }
  .plan-draw-hint .pd-free { stroke: var(--st-warn, #e0a030); stroke-width: 3; stroke-dasharray: 7 5; }
  .plan-draw-hint .pd-held { stroke: var(--st-ok); stroke-width: 3.5; }
  .plan-draw-hint .pd-side-label { font-size: 10px; font-weight: 600; fill: var(--st-ok); text-anchor: middle; paint-order: stroke; stroke: var(--st-surface); stroke-width: 3px; }
  .plan-draw-hint .pd-side-label.free { fill: var(--st-warn, #e0a030); }
  .plan-draw-hint .pd-empty { fill: var(--st-accent); fill-opacity: 0.06; stroke: var(--st-accent); stroke-opacity: 0.35; stroke-dasharray: 4 3; }
  .plan-draw-hint .pd-empty-q { fill: var(--st-accent); font-size: 18px; font-weight: 600; text-anchor: middle; dominant-baseline: middle; }
  .plan-draw-hint polygon { fill: color-mix(in srgb, var(--st-accent) 18%, transparent); stroke: var(--st-accent); stroke-width: 1.5; stroke-dasharray: 5 3; }
  .plan-draw-hint .pd-guide { stroke: var(--st-interactive, #4ecdc4); stroke-width: 1; stroke-dasharray: 2 4; }
  .plan-draw-hint .pd-acq { stroke: var(--st-interactive, #4ecdc4); stroke-width: 1.5; }
  .plan-draw-hint polygon.pd-frames { fill: color-mix(in srgb, var(--st-ok, #3fb68b) 22%, transparent); stroke: var(--st-ok, #3fb68b); stroke-width: 2; stroke-dasharray: none; }
  .vp-plan-draw { position: absolute; left: 50%; bottom: 52px; transform: translateX(-50%); width: max-content; max-width: calc(100% - 24px); z-index: 7; }
  .nh-member { stroke: var(--st-accent); stroke-width: 6; stroke-linecap: round; opacity: 0.45; }
  .nh-split { fill: var(--st-surface); stroke: var(--st-accent); stroke-width: 2; }
  .nh-plus { stroke: var(--st-accent); stroke-width: 2; }
  .nh-free { fill: none; stroke: var(--st-accent); stroke-width: 1.5; opacity: 0.85; }
  .osnap rect, .osnap path, .osnap circle { fill: none; stroke: var(--st-warn, #e2b33c); stroke-width: 2; }
  .nh-there { fill: none; stroke: var(--st-amber, #e0a030); stroke-width: 1.5; stroke-dasharray: 3 3; }
  .nh-text { font: 11px sans-serif; fill: var(--st-accent); paint-order: stroke; stroke: var(--st-bg, #0b1220); stroke-width: 3px; }
  .nh-warn { fill: var(--st-amber, #e0a030); }
  .nh-end { font-weight: 700; text-anchor: middle; dominant-baseline: middle; }
  .viewport3d-wrapper :global(canvas:not(.axis-gizmo):not(.tl-frame)) {
    display: block;
    width: 100% !important;
    height: 100% !important;
  }
  .inset-frame {
    position: absolute;
    right: 12px;
    bottom: 12px;
    border: 1px solid var(--st-hair-strong);
    border-radius: 3px;
    pointer-events: none;
    z-index: 9;
  }
  .inset-frame span {
    position: absolute;
    top: 2px;
    left: 4px;
    font-size: 0.6rem;
    color: var(--st-text-2);
  }
  .lasso-path { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 15; }
  .lasso-path polygon { fill: color-mix(in srgb, var(--st-value) 12%, transparent); stroke: #7fd4cc; stroke-width: 1.5; stroke-dasharray: 4 3; }

  /* The card positions itself; this only keeps presses on it off the model. */
  .vp-prompt, .vp-hidden-chip { display: contents; }

  .vp-delete {
    display: flex;
    gap: 6px;
    position: absolute;
    right: 12px;
    bottom: calc(14px + env(safe-area-inset-bottom, 0px));
    z-index: 11;
  }


  .clip-controls {
    position: absolute;
    transition: top 0.15s ease, left 0.15s ease;
    display: flex;
    align-items: center;
    gap: 6px;
    z-index: 10;
    background: color-mix(in srgb, var(--st-surface) 92%, transparent);
    padding: 4px 8px;
    border-radius: 4px;
    border: 1px solid var(--st-hair-strong);
  }
  .clip-axis-btns {
    display: flex;
    gap: 2px;
  }
  .clip-axis-btns button {
    width: 24px;
    height: 24px;
    border: 1px solid var(--st-hair-strong);
    border-radius: 3px;
    background: transparent;
    color: var(--st-text-2);
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
  }
  /* Same palette as the menu that turns it on — it appears right beside it. */
  .clip-axis-btns button.active-ax {
    background: var(--st-selected-bg);
    color: var(--st-accent);
    border-color: var(--st-accent);
  }
  .clip-slider {
    width: 100px;
    accent-color: #4ecdc4;
  }
  .clip-val {
    color: var(--st-text-2);
    font-size: 0.65rem;
    min-width: 30px;
    text-align: right;
  }

  .coord-dialog-overlay {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 50;
    background: rgba(0,0,0,0.35);
  }

  .coord-dialog {
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: 8px;
    padding: 1rem 1.25rem;
    min-width: 200px;
    box-shadow: 0 4px 20px rgba(0,0,0,0.5);
  }

  .coord-title {
    font-size: 0.85rem;
    color: var(--st-value);
    margin-bottom: 0.75rem;
    font-weight: 600;
  }

  .coord-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.5rem;
  }

  .coord-row label {
    width: 20px;
    color: var(--st-text-2);
    font-size: 0.8rem;
    font-weight: 600;
    text-align: center;
  }

  .coord-row input {
    flex: 1;
    background: var(--st-surface-3);
    border: 1px solid var(--st-hair-strong);
    border-radius: 4px;
    color: var(--st-text);
    padding: 0.3rem 0.5rem;
    font-size: 0.85rem;
    text-align: right;
    font-family: monospace;
  }

  .coord-row input:focus {
    outline: none;
    border-color: var(--st-value);
  }

  .coord-actions {
    display: flex;
    gap: 0.5rem;
    justify-content: flex-end;
    margin-top: 0.75rem;
  }

  .coord-btn-ok {
    padding: 0.3rem 0.8rem;
    background: var(--st-accent-fill);
    border: none;
    border-radius: 4px;
    color: var(--st-text-on-accent);
    font-size: 0.8rem;
    cursor: pointer;
  }

  .coord-btn-ok:hover { background: var(--st-accent-fill-hover); }

  .coord-btn-cancel {
    padding: 0.3rem 0.8rem;
    background: var(--st-surface-3);
    border: none;
    border-radius: 4px;
    color: var(--st-text-2);
    font-size: 0.8rem;
    cursor: pointer;
  }

  .coord-btn-cancel:hover { background: color-mix(in srgb, var(--st-text) 10%, var(--st-surface-3)); }


  .hover-tooltip {
    position: absolute;
    background: color-mix(in srgb, var(--st-bg) 92%, transparent);
    color: var(--st-text-2);
    padding: 4px 10px;
    border-radius: 4px;
    font-size: 0.75rem;
    font-family: monospace;
    pointer-events: none;
    white-space: nowrap;
    border: 1px solid var(--st-hair-strong);
    z-index: 20;
  }

  /* ─── Box select overlay ─── */
  .box-select-rect {
    position: absolute;
    pointer-events: none;
    z-index: 15;
  }
  .box-select-rect.window-mode {
    border: 1px solid var(--st-value);
    background: color-mix(in srgb, var(--st-value) 8%, transparent);
  }
  .box-select-rect.crossing-mode {
    border: 1px dashed #44bb44;
    background: rgba(68, 187, 68, 0.06);
  }
  .tl-stage {
    position: absolute;
    inset: 0;
    z-index: 21;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #04070b;
    /* Drags pass through to the camera beneath. */
    pointer-events: none;
  }
  .tl-stage.studio { background: #2a323c; }
  .tl-stage :global(canvas.tl-frame) {
    display: block;
    flex: none;
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--st-text) 6%, transparent);
  }
  .axis-gizmo-hit {
    position: absolute;
    bottom: 8px;
    left: 8px;
    width: 80px;
    height: 80px;
    z-index: 11;
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--st-radius);
    background: transparent;
    pointer-events: none;
  }
  .axis-gizmo-hit:hover, .axis-gizmo-hit:focus-visible { border-color: var(--st-interactive); }
</style>
