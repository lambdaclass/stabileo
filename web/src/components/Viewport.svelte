<script lang="ts">
  import { deformedAnimationShare } from '../lib/utils/deformed-animation';
  import { axialColors, axialPair } from '../lib/theme/axial-colors.svelte';
  import { themeCanvas } from '../lib/theme/ink';
  import { resultComponents } from '../lib/axes/result-components';
  import { displayUnits, fmtQ, fmtCoord, unitQ, toQ } from '../lib/store/display-units.svelte';
  import { certificateStore, formatBound } from '../lib/store/certificate.svelte';
  import { boundBeside } from '../lib/utils/certificate-format';
  import { diagramBound2D, forceReactionBound } from '../lib/engine/certificate-read';
  import type { StationBound2D, ReactionBound2D } from '../lib/engine/wasm-solver';
  import { setCanvasUnitSystem, setCanvasLoadScale } from '../lib/canvas/canvas-units';
  import { displacementText, fixedQuantity } from '../lib/utils/unit-format';
  import type { Quantity } from '../lib/utils/units';
  import { nodesToLabel } from '../lib/store/deformed-view.svelte';
  import { firstGroupIndex } from '../lib/viewport/element-colour';
  import { onMount } from 'svelte';
  import PointerModeButton from './PointerModeButton.svelte';
  import SelectionDeleteButton from './ribbon/SelectionDeleteButton.svelte';
  import SelectionClipboardButtons from './ribbon/SelectionClipboardButtons.svelte';
  import Icon from './ribbon/Icon.svelte';
  import { t } from '../lib/i18n';
  import { modelStore, uiStore, resultsStore, historyStore, dsmStepsStore } from '../lib/store';
  import { viewVisibility, isLoadHidden } from '../lib/store/view-state.svelte';
  import { scaleCanvasText } from '../lib/canvas/text-scale';
  import HiddenItemsChip from './viewport/HiddenItemsChip.svelte';
  import { TWO_D_DISPLACEMENT_LABELS, get2DDisplayDisplacementVertical } from '../lib/geometry/coordinate-system';
  import { planeDistributedLoad, planeGlobalAngle, planeGlobalValue, twoD } from '../lib/axes/display';
  import { axesStore } from '../lib/axes/axes.svelte';
  import { forgetGizmoPress, pressOnGizmo, releaseOnGizmo } from '../lib/axes/gizmo-press';
  import { overGizmo } from '../lib/axes/gizmo-press';
  import AxesAffordance from './AxesAffordance.svelte';
  let axesHit2D: HTMLButtonElement | undefined = $state();
  let gizmoHover = $state(false);
  import { projectNode, to2D, to3D } from '../lib/geometry/plane-projection';
  import { placementStore } from '../lib/store/placement.svelte';
  import { drawPlacementGhost } from '../lib/canvas/draw-placement';
  import { drawDiagrams, drawEnvelopeDiagrams, computeDiagramGlobalMax, setDiagramUnitSystem, type DiagramKind } from '../lib/canvas/draw-diagrams';
  import { envelopeAxialRanges, signedAxialRange, axialPaintLabel } from '../lib/viewport/axial-paint';
  import { computeElementDiagram, computeDisplacementAt } from '../lib/engine/diagrams';
  import { DIAGRAM_EXTREMA_UNAVAILABLE } from '../lib/engine/member-diagram';
  import { solverBendingForces2D } from '../lib/engine/transverse-sign-2d';
  import { effectiveBendingInertia } from '../lib/engine/solver-service';
  import { computeLocalAxes3D } from '../lib/engine/local-axes-3d';
  import { drawDeformed, maxDeformedDisplacement2D } from '../lib/canvas/draw-deformed';
  import { drawFreeBody, screenPieces, freeBodyFocus, freeBodyGap } from '../lib/canvas/free-body';
  import { freeBodyActions2D } from '../lib/canvas/free-body-2d';
  import { despieceElementSpan, remapLoadSpanToShrunk, distributedResultantForces, DESPIECE_LOAD_COLOR } from '../lib/canvas/draw-despiece';
  import { displayedLoads2D, despieceNote2D } from '../lib/store/displayed-loads-2d';
  import { despieceDrawsActions, despieceNoteText } from '../lib/store/displayed-loads-3d';
  import { drawDistributedLoads, drawPointLoadsOnElements, drawThermalLoads, drawMovingLoadAxles, drawMomentSymbol, computeLoadDirection } from '../lib/canvas/draw-loads';
  import { segmentToBoxes } from '../lib/canvas/label-layout';
  import { createLabelCollector, type LabelCollector } from '../lib/canvas/label-layout';
  import { computeAxleWorldPositions } from '../lib/engine/moving-loads';
  import { drawInfluenceLine } from '../lib/canvas/draw-influence';
  import { pickInfluenceTarget } from '../lib/actions/influence-line';
  import { influenceTool } from '../lib/store/influence-tool.svelte';
  import { drawModeShape, drawPlasticHinges } from '../lib/canvas/draw-modes';
  import { drawPlasticCourseLayer, tapPlasticHinge } from '../lib/canvas/plastic-course-layer';
  import { plasticCourse } from '../lib/store/plastic-course.svelte';
  import { computeElementStress } from '../lib/store/results.svelte';
  import { mapStressModel } from '../lib/engine/member-stresses';
  import { sectionReading } from '../lib/viewport/colour-scale';
  import { colourScaleSource, stressMapWithheld } from '../lib/store/result-view';
  import { colourRampCss, colourMapUnit } from '../lib/three/colour-ramp';
  import {
    drawGrid as _drawGrid,
    drawAxes as _drawAxes,
    AXES_GIZMO_HEIGHT,
    drawNode as _drawNode,
    drawElement as _drawElement,
    drawSupport as _drawSupport,
    drawNodalLoad as _drawNodalLoad,
    drawReactions as _drawReactions,
    drawConstraintForces as _drawConstraintForces,
    drawTooltip as _drawTooltip,
    type DrawElementOpts,
    type ReactionData,
    type ConstraintForceData,
  } from '../lib/viewport/draw-entities';
  import {
    findNearestNode as _findNearestNode,
    findNearestElement as _findNearestElement,
    findNearestSupport as _findNearestSupport,
    findNearestMidpoint as _findNearestMidpoint,
    findAllLoadsNear as _findAllLoadsNear,
    findElementsNear as _findElementsNear,
    findNodesNear as _findNodesNear,
    snapWithMidpoint as _snapWithMidpoint,
  } from '../lib/viewport/spatial-queries';
  import { createPickCycle, type PickTarget } from '../lib/viewport/pick-cycle';
  import { pickable2D, loadsDrawn2D } from '../lib/viewport/pick-visibility';
  import { PICK_PX, pickTolAt, nodeToolTolerances } from '../lib/viewport/pick-tolerance';
  import { boxSelect as boxSelectTargets, normaliseDrag, type BoxSelectMode } from '../lib/viewport/box-select';
  import { canvasTheme } from '../lib/canvas/theme';
  import { registerFigure2D, diagramFor, type ExportFrame, type FrameView } from '../lib/export/view-figure';
  import { drawHiddenLabelsNote } from '../lib/export/hidden-labels-note';
  import { drawMemberDimensions } from '../lib/canvas/draw-member-dimensions';
  import { drawMemberSnap } from '../lib/canvas/draw-member-snap';
  import ConnectionPrompt from './ConnectionPrompt.svelte';
  import { askAboutNewMember, askToConnectNode } from '../lib/model/edit/connection-questions';
  import { resolveMemberSnap, MEMBER_SNAP_PX, type MemberSnap, type SnapMember } from '../lib/viewport/member-snap';
  import { toolStretch } from '../lib/model/loads/load-stretch';
  import { resolveNodePlacement2D, type NodePlacement } from '../lib/viewport/node-placement';
  import { modeDrawGeometry } from '../lib/engine/second-order/mode-geometry';
  import { queryInMode, readDiagram, type DiagramQuery, type DiagramSource } from '../lib/canvas/diagram-query';
  import { envelopeSources } from '../lib/engine/envelope-sources';
  import type { DiagramType } from '../lib/store/results.svelte';

  let canvas: HTMLCanvasElement;
  let ctx: CanvasRenderingContext2D | null = null;
  let width = 800;
  let height = 600;

  // Pan state
  let isPanning = false;
  let panStartX = 0;
  let panStartY = 0;

  // Element creation chain mode
  let pendingNode: { x: number; y: number } | null = null;
  /** Where the member tool's next click would put an end, and what it catches (see memberEndAt). */
  let memberSnapPreview: MemberSnap | null = null;
  let placementDown: { x: number; y: number } | null = null;
  /** What a dragged node has caught (another node, a member), or null on the grid. */
  let dragSnap: MemberSnap | null = null;

  // Node drag state
  let draggedNodeId: number | null = null;
  let dragMoved = false;
  let dragStartWorld: { x: number; y: number } | null = null;

  // Box selection state
  let boxSelect: { startX: number; startY: number; endX: number; endY: number } | null = null;

  let clickedQuery: DiagramQuery | null = null;

  // Diagram hover state (real-time value as mouse moves)
  let diagramHover: { elementId: number; t: number; value: number | null; worldX: number; worldY: number; diagram: DiagramType; label?: string; unit?: string; qty?: 'force' | 'moment' | 'stress' | null; lines?: string[]; bounds?: [number, number]; range?: DiagramKind; notice?: string } | null = null;

  function pinDiagramReading(x: number, y: number): void {
    clickedQuery = null;
    const dt = resultsStore.queryable2D?.diagram;
    if (dt !== 'moment' && dt !== 'shear' && dt !== 'axial') return;
    const nearElem = findNearestElement(x, y, pickTol(PICK_PX.tight));
    if (!nearElem) return;
    const ni = getProjectedNode(nearElem.nodeI);
    const nj = getProjectedNode(nearElem.nodeJ);
    if (!ni || !nj) return;
    const edx = nj.x - ni.x;
    const edy = nj.y - ni.y;
    const t = Math.max(0, Math.min(1, ((x - ni.x) * edx + (y - ni.y) * edy) / (edx * edx + edy * edy)));
    const reading = readDiagram(dt, nearElem.id, t, diagramSource());
    if (reading?.value === null) uiStore.toast(diagramExtremaNotice(), 'error');
    else if (reading) clickedQuery = { elementId: nearElem.id, t, value: reading.value, bounds: reading.bounds, worldX: ni.x + t * edx, worldY: ni.y + t * edy, mode: uiStore.selectMode, diagram: dt };
  }

  function diagramSource(): DiagramSource {
    const envelope = resultsStore.screen.envelopeActive ? resultsStore.screen.envelope2D : null;
    const moving = !resultsStore.isEnvelopeActive;
    const states = !envelope ? [] : moving
      ? resultsStore.movingLoadEnvelope?.positions.map(p => p.results) ?? []
      : (envelopeSources(envelope) ?? []) as DiagramSource['envelopeStates'];
    return { forces: id => resultsStore.getElementForces(id), envelope, envelopeStates: states, moving };
  }

  function rangeLines(kind: DiagramKind, bounds: [number, number]) {
    const quantity = kind === 'moment' ? 'moment' : 'force';
    const symbol = kind === 'moment' ? 'M' : kind === 'shear' ? 'V' : 'N';
    return bounds.map((v, i) => `${symbol} ${t(i === 0 ? 'tables.min' : 'tables.max')} = ${fmtQ(v, quantity)} ${unitQ(quantity)}`);
  }

  function diagramExtremaNotice(): string {
    return t(DIAGRAM_EXTREMA_UNAVAILABLE);
  }

  function envelopeStressNotice(): string {
    return t('colorMap.envelopeNoState');
  }

  function noOutlineNotice(): string {
    return t('mstress.noOutline');
  }


  // Clear pending node when tool changes away from element
  $effect(() => {
    if (uiStore.currentTool !== 'element') {
      pendingNode = null;
      uiStore.elementMode = 'create';
    }
    if (uiStore.currentTool !== 'node') {
      uiStore.nodeMode = 'create';
    }
  });
  $effect(() => {
    if (uiStore.elementMode === 'hinge') {
      pendingNode = null;
    }
  });

  // Clear selected supports/loads when switching away from select tool
  $effect(() => {
    if (uiStore.currentTool !== 'select') {
      uiStore.clearSelectedSupports();
      uiStore.clearSelectedLoads();
    }
  });

  // Clear diagram query/hover when results or diagram type changes
  $effect(() => {
    resultsStore.diagramType;
    resultsStore.results;
    clickedQuery = null;
    diagramHover = null;
  });

  // Clear stressQuery when leaving stress mode; auto-switch to elements if results cleared
  $effect(() => {
    if (uiStore.selectMode !== 'stress') {
      resultsStore.stressQuery = null;
    }
  });
  $effect(() => {
    uiStore.selectMode;
    invalidate();
  });
  $effect(() => {
    if (!resultsStore.results && uiStore.selectMode === 'stress' && !uiStore.liveCalc) {
      uiStore.selectMode = 'elements';
    }
  });

  /** Project a 3D node to the selected 2D drawing plane using central helpers. */
  function project2DNode(node: { id: number; x: number; y: number; z?: number }): { id: number; x: number; y: number; z?: number } {
    return projectNode(uiStore.drawPlane2D, node);
  }

  /** Get a node projected to the current 2D drawing plane. */
  function getProjectedNode(id: number) {
    const n = modelStore.getNode(id);
    return n ? project2DNode(n) : undefined;
  }

  // ── Invalidation-based rendering ──────────────────────────────
  // Instead of running requestAnimationFrame every frame, we only redraw
  // when state changes (invalidate()) or when an animation is active.
  let needsRedraw = true;
  let animating = false;
  let rafId: number | null = null;
  const DESPIECE_ANIM_MS = 700;   // one-shot pull-apart duration for the despiece view
  let despieceStart = 0;

  /*
   * ── Export frames ──────────────────────────────────────────────
   * While a figure is being exported (`lib/export/view-figure.ts`) the draw routine runs on
   * another context with what the figure shows: these say what that is, in place of what the
   * screen shows. Outside an export they read the stores, as before.
   */
  let exportFrame: ExportFrame | null = null;
  const dtNow = () => (exportFrame ? diagramFor(exportFrame.content) : resultsStore.screen.diagram);
  const resNow = () => (exportFrame ? resultsStore.results : resultsStore.screen.results);
  const displayModel = () => (!exportFrame && resultsStore.screen.model) || modelStore;
  const resultNode = (id: number) => {
    const node = displayModel().nodes.get(id);
    return node && project2DNode(node);
  };
  const valuesNow = () => (exportFrame ? exportFrame.options.values : resultsStore.showDiagramValues);
  const reactionsNow = () => (exportFrame
    ? exportFrame.content === 'reactions' || exportFrame.content === 'despiece'
    : resultsStore.screen.showReactions);
  const nodeLabelsNow = () => (exportFrame ? exportFrame.options.numbering : uiStore.showNodeLabels);
  /**
   * The deformed shape in a figure: at the reader's scale when they set one, otherwise drawn so
   * the largest movement reads at about a twentieth of the structure. At the default true scale
   * a millimetre on a six-metre frame is not on the page at all.
   */
  function exportDeformedScale(): number {
    const user = resultsStore.deformedScale;
    const res = resultsStore.results;
    if (user !== 1 || !res) return user;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const n of modelStore.nodes.values()) {
      const p = project2DNode(n);
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    }
    const span = Math.max(x1 - x0, y1 - y0);
    const dmax = maxDeformedDisplacement2D(res, makeDrawContext());
    return dmax > 1e-12 && span > 0 ? (0.05 * span) / dmax : user;
  }

  $effect(() => { void axesStore.frame; invalidate(); });
  $effect(() => { void axialColors.swapped; invalidate(); });
  function invalidate() {
    if (!needsRedraw) {
      needsRedraw = true;
      if (rafId === null) {
        rafId = requestAnimationFrame(drawOnce);
      }
    }
  }

  function drawOnce() {
    rafId = null;
    if (!needsRedraw && !animating && !uiStore.continuousRendering) return;
    needsRedraw = false;
    draw();
    // Re-evaluate so time-based one-shot animations (e.g. despiece pull-apart) settle and stop.
    updateAnimating();

    if (animating || uiStore.continuousRendering) {
      rafId = requestAnimationFrame(drawOnce);
    }
  }

  /** Recalculate whether continuous animation is needed and start/stop the loop. */
  function updateAnimating() {
    const wasAnimating = animating;
    animating =
      (resultsStore.ilAnimating && !!resultsStore.influenceLine) ||
      (resultsStore.animateDeformed && dtNow() === 'deformed' && !!resNow()) ||
      (resultsStore.diagramType === 'modeShape' && !!resultsStore.modalResult) ||
      (resultsStore.diagramType === 'bucklingMode' && !!resultsStore.bucklingResult) ||
      (resultsStore.diagramType === 'despiece' && !!resultsStore.results && (performance.now() - despieceStart) < DESPIECE_ANIM_MS);
    // If we just became animating, kick the loop
    if ((animating || uiStore.continuousRendering) && !wasAnimating && rafId === null) {
      rafId = requestAnimationFrame(drawOnce);
    }
  }

  // ── Reactive effects that trigger invalidation ──────────────────

  // Model data changes
  $effect(() => { modelStore.nodes; modelStore.elements; invalidate(); });
  $effect(() => { void placementStore.revision; invalidate(); });
  $effect(() => { modelStore.supports; invalidate(); });
  $effect(() => { modelStore.loads; invalidate(); });
  $effect(() => { modelStore.materials; modelStore.sections; invalidate(); });

  // Results changes
  $effect(() => { resultsStore.results; resultsStore.diagramType; invalidate(); });
  $effect(() => {
    resultsStore.screen.results; resultsStore.screen.diagram; resultsStore.screen.showReactions;
    resultsStore.screen.held;
    invalidate();
  });
  // Despiece: restart the pull-apart animation whenever the view (re)activates.
  $effect(() => {
    if (resultsStore.diagramType === 'despiece') {
      despieceStart = performance.now();
      updateAnimating();
      invalidate();
    } else if (uiStore.despieceInspect) {
      uiStore.despieceInspect = null; // clear stale inspection when leaving despiece
    }
  });
  $effect(() => { resultsStore.deformedScale; resultsStore.diagramScale; invalidate(); });
  $effect(() => { resultsStore.showDiagramValues; resultsStore.showDeformedValues; resultsStore.drawPositiveTowardLocalAxes; invalidate(); });
  $effect(() => { resultsStore.colorMapKind; invalidate(); });
  $effect(() => { resultsStore.showReactions; resultsStore.showConstraintForces; invalidate(); });
  // Despiece controls must redraw the canvas immediately (no mouse-move needed).
  $effect(() => {
    uiStore.despieceVectorMode; uiStore.despieceBasis;
    uiStore.despieceVectorSize; uiStore.despieceLabelSize;
    uiStore.despieceCombineVectors; uiStore.despieceLoadMode;
    uiStore.despieceInspect;
    invalidate();
  });
  $effect(() => { resultsStore.influenceLine; influenceTool.envelope; invalidate(); });
  $effect(() => { resultsStore.overlayResults; resultsStore.overlayLabel; invalidate(); });
  $effect(() => { resultsStore.movingLoadEnvelope; resultsStore.activeMovingLoadPosition; resultsStore.movingLoadShowEnvelope; invalidate(); });
  $effect(() => { resultsStore.modalResult; resultsStore.activeModeIndex; invalidate(); });
  $effect(() => { resultsStore.bucklingResult; resultsStore.activeBucklingMode; invalidate(); });
  $effect(() => { resultsStore.plasticResult; resultsStore.plasticStep; invalidate(); });
  $effect(() => { plasticCourse.view; plasticCourse.user; plasticCourse.userShows; plasticCourse.hinges; invalidate(); });
  $effect(() => { resultsStore.stressQuery; invalidate(); });
  $effect(() => { resultsStore.envelope; invalidate(); });

  // Animation state changes need both invalidate and loop management
  $effect(() => {
    resultsStore.ilAnimating;
    resultsStore.animateDeformed;
    resultsStore.animSpeed;
    resultsStore.diagramType;
    resultsStore.modalResult;
    resultsStore.bucklingResult;
    updateAnimating();
    invalidate();
  });

  // UI state changes
  $effect(() => { uiStore.selectedNodes; uiStore.selectedElements; invalidate(); });
  $effect(() => { uiStore.selectedLoads; uiStore.selectedSupports; invalidate(); });
  $effect(() => { uiStore.zoom; uiStore.panX; uiStore.panY; invalidate(); });
  $effect(() => { uiStore.showGrid; uiStore.showAxes; uiStore.showLoads; invalidate(); });
  $effect(() => { uiStore.showSupports; uiStore.labelScale; uiStore.loadArrowScale; viewVisibility.version; invalidate(); });
  $effect(() => { uiStore.showNodeLabels; uiStore.showElementLabels; uiStore.showLengths; invalidate(); });
  $effect(() => { uiStore.elementColorMode; invalidate(); });
  // Each member's group, only while colouring by group.
  const memberGroups = $derived(uiStore.elementColorMode === 'byGroup' ? firstGroupIndex([...modelStore.model.groups.values()].filter((g) => g.kind !== 'floorLoad')) : null);
  $effect(() => { void memberGroups; invalidate(); });
  $effect(() => { uiStore.localAxesMode3D; uiStore.elementSelectionManual; invalidate(); });
  $effect(() => { uiStore.hideLoadsWithDiagram; invalidate(); });
  $effect(() => { uiStore.currentTool; invalidate(); });
  $effect(() => { uiStore.gridSize; uiStore.snapToGrid; invalidate(); });
  $effect(() => { uiStore.selectMode; invalidate(); });
  $effect(() => { uiStore.drawPlane2D; invalidate(); });
  $effect(() => { uiStore.unitSystem; displayUnits.decimals; invalidate(); });

  // Continuous rendering toggle
  $effect(() => {
    uiStore.continuousRendering;
    updateAnimating();
    invalidate();
  });

  /*
   * Certified bounds (`store/certificate.svelte.ts`) on what the canvas shows: a diagram value at a
   * point, the exact extreme against the max label, a point of the deflection curve. The tooltip
   * line reads "exact value within ± b"; nothing is added while no certificate is there.
   */
  type DiagramKind2D = 'moment' | 'shear' | 'axial';
  /** The diagram a hover label reads (stress labels have no diagram bound). */
  const HOVER_DIAGRAM_KIND: Record<string, DiagramKind2D | undefined> = { M: 'moment', V: 'shear', N: 'axial' };
  const diagramCert = (elementId: number, kind: DiagramKind2D) =>
    diagramBound2D(certificateStore.stationBound<StationBound2D>(false, elementId), kind);
  const certLine = (b: number | null, qty: 'force' | 'moment' | 'displacement'): string[] =>
    b === null ? [] : [t('certificate.atPoint').replace('{b}', `${formatBound(toQ(b, qty))} ${unitQ(qty)}`)];
  const diagramCertLine = (elementId: number, kind: DiagramKind2D) =>
    certLine(diagramCert(elementId, kind)?.atPoint ?? null, kind === 'moment' ? 'moment' : 'force');
  const extremeBound = (elementId: number, kind: DiagramKind2D) => diagramCert(elementId, kind)?.extreme ?? null;

  // Draw context helper for canvas renderers
  function makeDrawContext() {
    return {
      ctx: ctx!,
      worldToScreen: (wx: number, wy: number) => uiStore.worldToScreen(wx, wy),
      getNode: resultNode,
      // A hidden member is not drawn: no diagram, no deformed shape, no loads on it.
      getElement: (id: number) => {
        const elem = viewVisibility.isElementHidden(id) ? undefined : displayModel().elements.get(id);
        return elem ? { nodeI: elem.nodeI, nodeJ: elem.nodeJ, materialId: elem.materialId, sectionId: elem.sectionId, type: elem.type } : undefined;
      },
      getMaterial: (id: number) => {
        const mat = displayModel().materials.get(id);
        return mat ? { e: mat.e } : undefined;
      },
      getSection: (id: number) => {
        const sec = displayModel().sections.get(id);
        // 2D bending uses effective inertia (accounts for section rotation via Mohr)
        return sec ? { iz: effectiveBendingInertia(sec) } : undefined;
      },
      /*
       * Every member on screen, so load labels can be laid out around the
       * structure instead of across it. A lazy callback rather than an array:
       * only the renderers that place labels need it, and building it on every
       * frame for the ones that do not would cost a pass over the whole model
       * each time.
       */
      memberSegments: memberScreenSegments,
      labels: currentFrameLabels,
    };
  }

  /**
   * The collector the current frame is filling, or undefined outside a draw.
   *
   * Module-level rather than threaded through `makeDrawContext`'s callers
   * because every one of them wants the same answer — the frame's collector —
   * and passing it explicitly through a dozen call sites would only create
   * opportunities to forget.
   */
  let currentFrameLabels: LabelCollector | undefined;

  /**
   * The structure in screen coordinates, as the things a label must not cover.
   *
   * Node markers are included as degenerate segments: the node number is drawn
   * there, and a load value written across it makes both unreadable — which is
   * exactly what a horizontal nodal force did, its label starting at the arrow
   * tail and running straight through the node it was applied to.
   */
  function memberScreenSegments(): { x1: number; y1: number; x2: number; y2: number }[] {
    const segs: { x1: number; y1: number; x2: number; y2: number }[] = [];
    for (const el of modelStore.elements.values()) {
      const a = modelStore.getNode(el.nodeI);
      const b = modelStore.getNode(el.nodeJ);
      if (!a || !b) continue;
      const pa = project2DNode(a);
      const pb = project2DNode(b);
      const sa = uiStore.worldToScreen(pa.x, pa.y);
      const sb = uiStore.worldToScreen(pb.x, pb.y);
      segs.push({ x1: sa.x, y1: sa.y, x2: sb.x, y2: sb.y });
    }
    if (nodeLabelsNow()) {
      for (const n of modelStore.nodes.values()) {
        const pn = project2DNode(n);
        const s = uiStore.worldToScreen(pn.x, pn.y);
        segs.push({ x1: s.x, y1: s.y - 12, x2: s.x + 14, y2: s.y + 2 });
      }
    }
    return segs;
  }

  /**
   * Draw a figure for the exports on `target` instead of the screen: what `frame` asks for, at
   * `view`'s zoom and pan, with nothing of the pointer's. Everything is put back after, in the
   * same task, so the screen never draws the figure's state.
   */
  function renderExportFrame(target: CanvasRenderingContext2D, w: number, h: number, frame: ExportFrame, view: FrameView): void {
    const keep = { ctx, width, height, zoom: uiStore.zoom, panX: uiStore.panX, panY: uiStore.panY };
    ctx = target; width = w; height = h;
    uiStore.zoom = view.zoom; uiStore.panX = view.panX; uiStore.panY = view.panY;
    exportFrame = frame;
    try {
      draw();
    } finally {
      exportFrame = null;
      ctx = keep.ctx; width = keep.width; height = keep.height;
      uiStore.zoom = keep.zoom; uiStore.panX = keep.panX; uiStore.panY = keep.panY;
    }
  }

  onMount(() => {
    const unregisterFigures = registerFigure2D({
      render: renderExportFrame,
      nodes: () => [...modelStore.nodes.values()].filter((n) => !viewVisibility.isNodeHidden(n.id)).map((n) => project2DNode(n)),
    });
    ctx = themeCanvas(canvas.getContext('2d')!);
    // Text on the drawing follows the reader's label size (Settings › Model).
    scaleCanvasText(ctx, () => uiStore.labelScale);
    resizeCanvas();

    // Use ResizeObserver to detect any container size changes
    // (sidebar open/close, window resize, etc.)
    // Also schedule a delayed re-check in case CSS transitions cause intermediate sizes
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    const ro = new ResizeObserver(() => {
      resizeCanvas();
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => resizeCanvas(), 300);
    });
    ro.observe(canvas.parentElement!);

    // Listen for zoom-to-fit events (same mechanism as Viewport3D)
    const handleZoomToFitEvent = (retries = 3) => {
      if (modelStore.nodes.size === 0) return;
      /*
       * Wait for the canvas to have its final size before framing against it.
       *
       * On a phone the fit fires while the layout is still settling — a drawer
       * closing, the address bar resizing the viewport — and `canvas.width`
       * is still the previous size or zero. The model is then framed for a
       * canvas that no longer exists: loading the portal frame on a 375 px
       * screen put node 1 at x = 400, off the right edge, and what the user
       * saw was an empty grid with one load label clipped at the border.
       *
       * The backing store is set from the CSS box by the resize observer, so
       * disagreement between the two means the layout has not caught up.
       */
      const box = canvas.getBoundingClientRect();
      const settled = box.width > 0
        && Math.abs(canvas.width - box.width * (window.devicePixelRatio || 1)) < 2;
      if (!settled && retries > 0) {
        requestAnimationFrame(() => handleZoomToFitEvent(retries - 1));
        return;
      }
      const projected = [...modelStore.nodes.values()].map(n => project2DNode(n));
      uiStore.zoomToFit(projected, canvas.width, canvas.height);
      invalidate();
    };
    const onZoomToFit = () => handleZoomToFitEvent();
    window.addEventListener('stabileo-zoom-to-fit', onZoomToFit);
    /*
     * Frame the selection (Alt+Z, a double click on a table row): its nodes,
     * the ends of its members, and the nodes its supports and loads stand on.
     * The 3D view had it; the 2D one ignored the event.
     */
    const onZoomToSelection = () => {
      const ids = new Set<number>(uiStore.selectedNodes);
      for (const id of uiStore.selectedElements) {
        const e = modelStore.elements.get(id);
        if (e) { ids.add(e.nodeI); ids.add(e.nodeJ); }
      }
      for (const id of uiStore.selectedSupports) {
        const sup = modelStore.supports.get(id);
        if (sup) ids.add(sup.nodeId);
      }
      for (const load of modelStore.loads) {
        if (!uiStore.selectedLoads.has(load.data.id)) continue;
        const d = load.data as { nodeId?: number; elementId?: number };
        if (d.nodeId !== undefined) ids.add(d.nodeId);
        const e = d.elementId !== undefined ? modelStore.elements.get(d.elementId) : undefined;
        if (e) { ids.add(e.nodeI); ids.add(e.nodeJ); }
      }
      const pts = [...ids].map((id) => modelStore.getNode(id)).filter((n) => !!n).map((n) => project2DNode(n!));
      if (!pts.length) return;
      uiStore.zoomToFit(pts, canvas.width, canvas.height);
      invalidate();
    };
    window.addEventListener('stabileo-zoom-to-selection', onZoomToSelection);

    // Initial draw — needsRedraw is already true, so schedule the first frame directly
    rafId = requestAnimationFrame(drawOnce);

    return () => {
      unregisterFigures();
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
      ro.disconnect();
      if (resizeTimer) clearTimeout(resizeTimer);
      window.removeEventListener('stabileo-zoom-to-fit', onZoomToFit);
      window.removeEventListener('stabileo-zoom-to-selection', onZoomToSelection);
    };
  });

  function resizeCanvas() {
    const rect = canvas.parentElement!.getBoundingClientRect();
    // Guard: skip if container has zero/tiny dimensions (layout reflow in progress)
    if (rect.width < 1 || rect.height < 1) return;
    width = rect.width;
    height = rect.height;
    canvas.width = width;
    canvas.height = height;
    invalidate();
  }

  let lastFrameTime = 0;

  function draw() {
    if (!ctx) return;
    const shown = resNow();
    const probe = import.meta.env.VITE_E2E === '1' && !exportFrame;
    if (probe) {
      canvas.dataset.paintedResults = 'false';
      canvas.dataset.paintedDiagram = 'none';
      delete canvas.dataset.paintedPeak;
      delete canvas.dataset.overlayPeak;
      canvas.dataset.paintedHeld = String(resultsStore.screen.held);
    }

    /*
     * Every frame starts from the canvas's own text and compositing defaults.
     * The context persists between frames, and some thirty drawers set
     * textBaseline, textAlign or alpha without putting them back; whatever the
     * LAST of them left then applied to the text drawn first in the next frame
     * (the axis letters, the deformed shape's displacement values), so the same
     * view drew its labels a few pixels apart, off their boxes, depending on
     * what had been on screen before it — e.g. after closing the free-body view
     * or the plastic collapse.
     */
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'start';
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.setLineDash([]);

    /*
     * ONE label layout pass for the whole frame.
     *
     * Loads and diagrams are drawn by half a dozen functions — nodal, point,
     * distributed and thermal loads, plus the diagram values — and each used to
     * place its own text. Each was therefore correct in isolation and blind to
     * the other five: two values on one beam simply overlapped, and whichever
     * drew last won. Everything is queued here and resolved together at the end
     * of the frame, which is the only level at which the guarantee can hold.
     */
    currentFrameLabels = createLabelCollector();
    // The load, support and reaction labels are drawn by pure functions that
    // cannot read the store; they take the unit system from here, once a frame.
    setCanvasUnitSystem(uiStore.unitSystem);
    setCanvasLoadScale(uiStore.loadArrowScale);

    // Advance IL animation
    const now = performance.now();
    if (resultsStore.ilAnimating && resultsStore.influenceLine && lastFrameTime > 0) {
      const dt = (now - lastFrameTime) / 1000; // seconds
      const speed = resultsStore.ilAnimSpeed * 0.3; // base: ~3.3s to traverse
      resultsStore.ilAnimProgress += dt * speed;
      if (resultsStore.ilAnimProgress >= 1) {
        resultsStore.ilAnimProgress = 0; // loop
      }
    }
    lastFrameTime = now;

    if (!exportFrame) ctx.clearRect(0, 0, width, height);

    // Background
    // Same ground as the shell: the model sits on the page, not in a box on it.
    // An exported figure lays its own page under the drawing.
    if (!exportFrame) {
      ctx.fillStyle = canvasTheme().surface;
      ctx.fillRect(0, 0, width, height);
    }

    // Draw grid
    if (uiStore.showGrid && !exportFrame) {
      drawGrid();
    }

    // Draw axes
    if (uiStore.showAxes && !exportFrame) {
      drawAxes();
    }

    // Compute color map for elements if active
    const colorMapOverrides = new Map<number, string>();
    // The value behind each member's colour, for its label when values are shown.
    let colorMapValues: { values: Map<number, number>; kind: string } | null = null;
    const axialLabels = new Map<number, { text: string; color: string }>();
    if (shown && dtNow() === 'axialColor') {
      // Axial color: blue = compression, red = tension, intensity by magnitude
      const signed = resultsStore.screen.envelopeActive ? envelopeAxialRanges(resultsStore.screen.envelope2D?.axial) : null;
      const ranges = shown.elementForces.flatMap(ef => {
        const range = signed ? signed.get(ef.elementId) : signedAxialRange(() => computeElementDiagram('axial', ef, 0, 0, ef.length, 0));
        if (range) return [{ id: ef.elementId, ...range }];
        axialLabels.set(ef.elementId, { text: t('whatif.paint.axialUnavailable'), color: '#e8eef4' });
        return [];
      });
      const globalMaxN = ranges.reduce((m, r) => Math.max(m, r.peak), 0);
      if (globalMaxN > 0) {
        const axTheme = canvasTheme();
        /*
         * Tension and compression are the palette's, not screen primaries.
         *
         * These ramped toward `rgb(255,0,0)` and `rgb(0,0,255)` — colours
         * that appear nowhere else in the application and read as a
         * different program's output beside the vermillion and steel blue
         * the landing's truss figure, the 3D axial map and the diagrams all
         * use. Magnitude still drives intensity; it now fades the palette
         * hue toward the neutral member instead of toward black.
         *
         * Hoisted out of the loop: the closure and the hex parsing are
         * per-redraw work, not per-element.
         */
        const parse = (hex: string) => [0, 1, 2].map((i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16));
        const labelInk = axialPair('#ff6b6b', '#6bc5ff');
        const tensionRgb = parse(axTheme.tension);
        const compressionRgb = parse(axTheme.compression);
        const mix = (rgb: number[], k: number) => {
          const n = 0.35 + 0.65 * k;
          const g = (i: number, base: number) => Math.round(rgb[i] * n + base * (1 - n));
          return `rgb(${g(0, 143)},${g(1, 163)},${g(2, 179)})`;
        };
        for (const range of ranges) {
          const { id, tension, mixed, peak } = range;
          const rgb = mixed ? tensionRgb.map((v, i) => (v + compressionRgb[i]) / 2) : tension > 0 ? tensionRgb : compressionRgb;
          colorMapOverrides.set(id, peak > 0 ? mix(rgb, peak / globalMaxN) : axTheme.neutralMember);
          if (peak > 0) {
            axialLabels.set(id, { text: axialPaintLabel(range, uiStore.unitSystem), color: mixed ? '#e8eef4' : tension > 0 ? labelInk.tension : labelInk.compression });
          }
        }
      }
    } else if (shown && dtNow() === 'colorMap') {
      const kind = resultsStore.colorMapKind;
      let globalMax = 0;
      let bounds = 0, unread = 0;
      const elemMaxes = new Map<number, number>();

      if (kind === 'stressRatio' || kind === 'vonMises' || kind === 'sigmaMax' || kind === 'tauMax') {
        for (const ef of stressMapWithheld() ? [] : shown.elementForces) {
          const elem = displayModel().elements.get(ef.elementId);
          if (!elem) continue;
          const sec = displayModel().sections.get(elem.sectionId);
          const mat = displayModel().materials.get(elem.materialId);
          /*
           * `fy` is required by the RATIO alone — it is the denominator. Von
           * Mises, the normal stress and the shear stress are absolute
           * quantities that do not know the material's strength exists, and
           * demanding it for them left every concrete member unpainted while
           * the number was perfectly computable.
           */
          if (!sec || !mat) continue;
          if (kind === 'stressRatio' && !mat.fy) continue;
          const stress = computeElementStress(ef, sec, mat);
          if (kind !== 'tauMax' && stress.sigmaStart === null) { unread++; continue; }
          if (kind !== 'tauMax' && mapStressModel(sec, Math.sqrt(12))?.basis === 'bounds') bounds++;
          const val = kind === 'stressRatio' ? (stress.ratio ?? 0)
            : kind === 'vonMises' ? Math.max(stress.vonMisesStart ?? 0, stress.vonMisesEnd ?? 0)
            : kind === 'sigmaMax' ? Math.max(Math.abs(stress.sigmaStart ?? 0), Math.abs(stress.sigmaEnd ?? 0))
            : Math.max(Math.abs(stress.tauStart ?? 0), Math.abs(stress.tauEnd ?? 0));
          elemMaxes.set(ef.elementId, val);
          if (kind !== 'stressRatio' && val > globalMax) globalMax = val;
        }
        if (kind === 'stressRatio') globalMax = 1.0; // fixed scale: 0% → 100%+ of fy
      } else {
        for (const ef of shown.elementForces) {
          /*
           * A 2D frame has one bending axis and one shear, so the 3D names for
           * them land on the same two quantities. Accepting both spellings
           * matters because the quantity is chosen in a control shared with 3D:
           * without this, switching a 2D moment diagram to a colour map fell
           * through to the axial branch and painted N.
           */
          let val: number;
          if (kind === 'moment' || kind === 'momentY' || kind === 'momentZ') {
            val = Math.max(Math.abs(ef.mStart), Math.abs(ef.mEnd));
          } else if (kind === 'shear' || kind === 'shearY' || kind === 'shearZ') {
            val = Math.max(Math.abs(ef.vStart), Math.abs(ef.vEnd));
          } else {
            val = Math.max(Math.abs(ef.nStart), Math.abs(ef.nEnd));
          }
          elemMaxes.set(ef.elementId, val);
          if (val > globalMax) globalMax = val;
        }
      }

      /*
       * Publish what the legend has to show. Done here, where the maximum is
       * actually decided, rather than recomputed beside the legend: the same
       * number derived twice is two numbers waiting to disagree.
       */
      resultsStore.setColourScale(globalMax > 1e-10 || unread > 0
        ? { max: globalMax, unit: colourMapUnit(kind), source: colourScaleSource(), ...sectionReading({ bounds, unread }) }
        : null);

      colorMapValues = { values: elemMaxes, kind };
      if (globalMax > 1e-10) {
        for (const [eid, val] of elemMaxes) {
          /*
           * One ramp for both viewports and the legend (lib/three/colour-ramp).
           * Unclamped on purpose: a utilisation past 1.00 comes back magenta —
           * "past the limit", not "red, but more so".
           */
          colorMapOverrides.set(eid, colourRampCss(val / globalMax));
        }
      }
    }

    // Pre-compute bar count per node (for hinge offset logic)
    const paintedModel = displayModel();
    const nodeBarCount = new Map<number, number>();
    for (const elem of paintedModel.elements.values()) {
      nodeBarCount.set(elem.nodeI, (nodeBarCount.get(elem.nodeI) ?? 0) + 1);
      nodeBarCount.set(elem.nodeJ, (nodeBarCount.get(elem.nodeJ) ?? 0) + 1);
    }

    // Draw elements — suppressed in despiece (the free-body overlay draws its
    // own separated solid members + ghost remnants; the full member would
    // otherwise show through under the dashed remnant).
    if (dtNow() !== 'despiece') {
      for (const elem of paintedModel.elements.values()) {
        if (viewVisibility.isElementHidden(elem.id)) continue;
        drawElement(elem, paintedModel, colorMapOverrides.get(elem.id), nodeBarCount);
      }
    }

    // Member local axes (Basic 2D): one unified "Local axes" setting (localAxesMode3D).
    if (!exportFrame) drawLocalAxes2D();

    for (const [id, label] of axialLabels) drawMemberValueLabel(id, label.text, label.color);

    /*
     * A colour map says "more" and "less"; with values shown, each member
     * also says how much: the largest along it, the one its colour stands for.
     */
    if (colorMapValues && valuesNow()) {
      const k = colorMapValues.kind;
      const qty: Quantity | null = k === 'stressRatio' ? null
        : (k === 'vonMises' || k === 'sigmaMax' || k === 'tauMax') ? 'stress'
        : (k === 'moment' || k === 'momentY' || k === 'momentZ') ? 'moment'
        : 'force';
      for (const [eid, val] of colorMapValues.values) {
        if (!(Math.abs(val) > 1e-9)) continue;
        const text = qty === null
          ? `${(val * 100).toFixed(0)} %`
          : `${fmtQ(val, qty)} ${unitQ(qty)}`;
        drawMemberValueLabel(eid, text, '#e8eef4');
      }
    }

    // Draw supports, unless the reader turned them off or hid their node
    if (uiStore.showSupports) for (const sup of modelStore.supports.values()) {
      if (viewVisibility.isNodeHidden(sup.nodeId)) continue;
      drawSupport(sup);
    }

    // Compute effective load visibility
    const diagramActive = !!(shown && dtNow() !== 'none');
    const loadsVisible = exportFrame
      ? exportFrame.options.loads && (exportFrame.content === 'model' || exportFrame.content === 'reactions')
      : loadsDrawn2D(uiStore.showLoads, uiStore.hideLoadsWithDiagram, diagramActive);

    // Draw all loads (nodal, distributed, point, thermal) if visible
    // A load is hidden with the node or member it stands on.
    // A reaction figure must carry the same applied loads as its selected result.
    const figureLoads = (reactionsNow() || (!exportFrame && diagramActive && resultsStore.screen.scopedPlaneDiagram)) && resNow()
      ? (exportFrame ? displayedLoads2D() : resultsStore.screen.reactionLoads2D)
      : paintedModel.loads;
    const shownLoads = !loadsVisible ? [] : viewVisibility.active ? figureLoads.filter((l) => !isLoadHidden(l.data as never)) : figureLoads;

    if (loadsVisible) {
    // Draw nodal loads (grouped by node for stacked labels)
    {
      const nodalByNode = new Map<number, Array<{ type: string; data: any }>>();
      for (const load of shownLoads) {
        if (load.type !== 'nodal') continue;
        const nid = (load.data as any).nodeId;
        if (!nodalByNode.has(nid)) nodalByNode.set(nid, []);
        nodalByNode.get(nid)!.push(load);
      }
      for (const [_, loadsAtNode] of nodalByNode) {
        for (let i = 0; i < loadsAtNode.length; i++) {
          const ld = loadsAtNode[i];
          const caseId = (ld.data as any).caseId ?? 1;
          drawNodalLoad(
            ld,
            modelStore.getLoadCaseColor(caseId),
            caseLabel(caseId),
            currentFrameLabels!,
          );
        }
      }
    }

    // Draw distributed loads (with case colors and stacked labels)
    {
      const distLoads = shownLoads
        .filter(l => l.type === 'distributed')
        .map(l => {
          const d = l.data as any;
          const caseId = d.caseId ?? 1;
          return {
            elementId: d.elementId, qI: d.qI, qJ: d.qJ,
            angle: d.angle, isGlobal: d.isGlobal,
            a: d.a, b: d.b,
            caseColor: modelStore.getLoadCaseColor(caseId),
            caseName: caseLabel(caseId),
          };
        });
      /*
       * No stacking offsets are computed here any more.
       *
       * This used to nudge every label after the first on an element down by a
       * fixed 16 px. That separated them from each other and from nothing else:
       * it moved labels that were not colliding, left colliding ones colliding
       * whenever they sat on different elements, and ordered them by whatever
       * order the loads happened to be stored in rather than by size. The
       * renderer now lays them out against what is actually on screen.
       */
      if (distLoads.length > 0) {
        drawDistributedLoads(distLoads, makeDrawContext());
      }
    }

    // Draw point loads on elements (with case colors and stacked labels)
    {
      const ptLoads = shownLoads
        .filter(l => l.type === 'pointOnElement')
        .map(l => {
          const d = l.data as any;
          const caseId = d.caseId ?? 1;
          return {
            elementId: d.elementId, a: d.a, p: d.p,
            px: d.px, my: d.my ?? d.mz,
            angle: d.angle, isGlobal: d.isGlobal,
            caseColor: modelStore.getLoadCaseColor(caseId),
            caseName: caseLabel(caseId),
          };
        });
      if (ptLoads.length > 0) {
        drawPointLoadsOnElements(ptLoads, makeDrawContext());
      }
    }

    // Draw thermal loads (with case name prefixes and stacked labels)
    {
      const thermLoads = shownLoads
        .filter(l => l.type === 'thermal')
        .map(l => {
          const d = l.data as any;
          const caseId = d.caseId ?? 1;
          return {
            elementId: d.elementId, dtUniform: d.dtUniform, dtGradient: d.dtGradient,
            caseName: caseLabel(caseId),
          };
        });
      if (thermLoads.length > 0) {
        drawThermalLoads(thermLoads, makeDrawContext());
      }
    }

    } // end loadsVisible

    // Draw moving load train axles for the current position
    if (resultsStore.movingLoadEnvelope && !resultsStore.movingLoadShowEnvelope) {
      const env = resultsStore.movingLoadEnvelope;
      const pos = env.positions[resultsStore.activeMovingLoadPosition];
      if (pos && env.path && env.train) {
        const axlePositions = computeAxleWorldPositions(
          pos.refPosition,
          env.train,
          env.path,
          (id: number) => modelStore.getNode(id),
        );
        if (axlePositions.length > 0) {
          drawMovingLoadAxles(axlePositions, makeDrawContext());
        }
      }
    }

    // Draw selected load highlights
    if (!exportFrame && uiStore.selectedLoads.size > 0) {
      for (const loadId of uiStore.selectedLoads) {
        const load = shownLoads.find(l => l.data.id === loadId);
        if (!load) continue;
        let hx = 0, hy = 0;
        if (load.type === 'nodal') {
          const d = load.data as { nodeId: number };
          const node = paintedModel.nodes.get(d.nodeId);
          if (!node) continue;
          const pn = project2DNode(node);
          hx = pn.x; hy = pn.y;
        } else {
          const d = load.data as { elementId: number; a?: number };
          const elem = paintedModel.elements.get(d.elementId);
          if (!elem) continue;
          const ni = resultNode(elem.nodeI);
          const nj = resultNode(elem.nodeJ);
          if (!ni || !nj) continue;
          if (load.type === 'pointOnElement' && d.a != null) {
            const L = Math.sqrt((nj.x - ni.x) ** 2 + (nj.y - ni.y) ** 2);
            const t = L > 0 ? d.a / L : 0.5;
            hx = ni.x + t * (nj.x - ni.x);
            hy = ni.y + t * (nj.y - ni.y);
          } else {
            hx = (ni.x + nj.x) / 2;
            hy = (ni.y + nj.y) / 2;
          }
        }
        const sp = uiStore.worldToScreen(hx, hy);
        ctx!.save();
        ctx!.strokeStyle = '#4ecdc4';
        ctx!.lineWidth = 2;
        ctx!.setLineDash([4, 3]);
        ctx!.beginPath();
        ctx!.arc(sp.x, sp.y, 14, 0, Math.PI * 2);
        ctx!.stroke();
        ctx!.setLineDash([]);
        ctx!.fillStyle = 'rgba(78, 205, 196, 0.15)';
        ctx!.fill();
        ctx!.restore();
      }
    }

    // Draw nodes (projected to current 2D drawing plane)
    for (const node of paintedModel.nodes.values()) {
      if (viewVisibility.isNodeHidden(node.id)) continue;
      drawNode(project2DNode(node));
    }

    // Draw snap highlight when using tools that target nodes/elements
    const tool = exportFrame ? null : uiStore.currentTool;
    // The member tool draws its own snap markers (drawMemberSnap, below).
    if (tool === 'support' || tool === 'load') {
      const nearNode = findNearestNode(uiStore.worldX, uiStore.worldY, pickTol(PICK_PX.loose));
      if (nearNode) {
        const s = uiStore.worldToScreen(nearNode.x, nearNode.y);
        ctx.beginPath();
        ctx.arc(s.x, s.y, 12, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(78, 205, 196, 0.6)';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        // Check midpoint snap
        const midSnap = findNearestMidpoint(uiStore.worldX, uiStore.worldY, pickTol(PICK_PX.mid));
        if (midSnap) {
          const s = uiStore.worldToScreen(midSnap.x, midSnap.y);
          const d = 8;
          ctx.beginPath();
          ctx.moveTo(s.x, s.y - d);
          ctx.lineTo(s.x + d, s.y);
          ctx.lineTo(s.x, s.y + d);
          ctx.lineTo(s.x - d, s.y);
          ctx.closePath();
          ctx.strokeStyle = 'rgba(233, 196, 106, 0.8)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
    }

    // Draw node tool sliding-joint hover highlight: teal ring at the nearest
    // bar end where a click would place the slider.
    if (!exportFrame && uiStore.currentTool === 'node' && uiStore.nodeMode !== 'hinge' && draggedNodeId === null) drawNodePlacementPreview();
    if (!exportFrame && uiStore.currentTool === 'load' && uiStore.loadType === 'distributed' && uiStore.distLoadPartial) drawStretchPreview();

    if (!exportFrame && uiStore.currentTool === 'node' && uiStore.nodeMode === 'hinge' && uiStore.jointType !== 'hinge') {
      const nearElem = findNearestElement(uiStore.worldX, uiStore.worldY, pickTol(PICK_PX.loose));
      if (nearElem) {
        const ni = getProjectedNode(nearElem.nodeI);
        const nj = getProjectedNode(nearElem.nodeJ);
        if (ni && nj) {
          const di = (uiStore.worldX - ni.x) ** 2 + (uiStore.worldY - ni.y) ** 2;
          const dj = (uiStore.worldX - nj.x) ** 2 + (uiStore.worldY - nj.y) ** 2;
          const endNode = di <= dj ? ni : nj;
          const sp = uiStore.worldToScreen(endNode.x, endNode.y);
          ctx!.save();
          ctx!.beginPath();
          ctx!.arc(sp.x, sp.y, 12, 0, Math.PI * 2);
          ctx!.strokeStyle = '#4ecdc4';
          ctx!.fillStyle = 'rgba(78, 205, 196, 0.15)';
          ctx!.lineWidth = 2.5;
          ctx!.fill();
          ctx!.stroke();
          // direction hint: double bar (perpendicular to slide motion)
          const horiz = uiStore.jointType === 'slideX';
          ctx!.beginPath();
          if (horiz) { ctx!.moveTo(sp.x - 7, sp.y - 9); ctx!.lineTo(sp.x - 7, sp.y + 9); ctx!.moveTo(sp.x + 7, sp.y - 9); ctx!.lineTo(sp.x + 7, sp.y + 9); }
          else { ctx!.moveTo(sp.x - 9, sp.y - 7); ctx!.lineTo(sp.x + 9, sp.y - 7); ctx!.moveTo(sp.x - 9, sp.y + 7); ctx!.lineTo(sp.x + 9, sp.y + 7); }
          ctx!.strokeStyle = '#4ecdc4';
          ctx!.lineWidth = 2;
          ctx!.stroke();
          ctx!.restore();
        }
      }
    }

    // Draw node tool hinge mode hover highlight
    if (!exportFrame && uiStore.currentTool === 'node' && uiStore.nodeMode === 'hinge' && uiStore.jointType === 'hinge') {
      const nearNode = findNearestNode(uiStore.worldX, uiStore.worldY, pickTol(PICK_PX.tight));
      if (nearNode) {
        // Hovering over a node: teal circle
        const sp = uiStore.worldToScreen(nearNode.x, nearNode.y);
        ctx!.save();
        ctx!.beginPath();
        ctx!.arc(sp.x, sp.y, 12, 0, Math.PI * 2);
        ctx!.strokeStyle = '#4ecdc4';
        ctx!.fillStyle = 'rgba(78, 205, 196, 0.15)';
        ctx!.lineWidth = 2.5;
        ctx!.fill();
        ctx!.stroke();
        ctx!.restore();
      } else {
        // Hovering over a bar: golden indicator at cut point
        const nearElem = findNearestElement(uiStore.worldX, uiStore.worldY, pickTol(PICK_PX.loose));
        if (nearElem) {
          const ni = getProjectedNode(nearElem.nodeI);
          const nj = getProjectedNode(nearElem.nodeJ);
          if (ni && nj) {
            const edx = nj.x - ni.x;
            const edy = nj.y - ni.y;
            const lenSq = edx * edx + edy * edy;
            let t = ((uiStore.worldX - ni.x) * edx + (uiStore.worldY - ni.y) * edy) / lenSq;
            t = Math.max(0.05, Math.min(0.95, t));
            const cutX = ni.x + t * edx;
            const cutY = ni.y + t * edy;
            const sp = uiStore.worldToScreen(cutX, cutY);
            ctx!.save();
            // Golden circle at cut point
            ctx!.beginPath();
            ctx!.arc(sp.x, sp.y, 10, 0, Math.PI * 2);
            ctx!.strokeStyle = '#e9c46a';
            ctx!.fillStyle = 'rgba(233, 196, 106, 0.2)';
            ctx!.lineWidth = 2.5;
            ctx!.fill();
            ctx!.stroke();
            // Cross (+) inside
            ctx!.beginPath();
            ctx!.moveTo(sp.x - 5, sp.y);
            ctx!.lineTo(sp.x + 5, sp.y);
            ctx!.moveTo(sp.x, sp.y - 5);
            ctx!.lineTo(sp.x, sp.y + 5);
            ctx!.strokeStyle = '#e9c46a';
            ctx!.lineWidth = 1.5;
            ctx!.stroke();
            ctx!.restore();
          }
        }
      }
    }

    // Draw pending node + rubber band line
    if (!exportFrame && pendingNode) {
      const screen = uiStore.worldToScreen(pendingNode.x, pendingNode.y);
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, 6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(233, 69, 96, 0.5)';
      ctx.fill();

      // Rubber band to where the click would put the end: the member that
      // would be made, not the raw cursor.
      if (uiStore.currentTool === 'element') {
        const end = memberSnapPreview ?? { x: uiStore.worldX, y: uiStore.worldY };
        const mouseScreen = uiStore.worldToScreen(end.x, end.y);
        ctx.beginPath();
        ctx.moveTo(screen.x, screen.y);
        ctx.lineTo(mouseScreen.x, mouseScreen.y);
        ctx.strokeStyle = 'rgba(233, 69, 96, 0.4)';
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.setLineDash([]);
        if (uiStore.showMemberDimensions) {
          drawMemberDimensions(ctx, pendingNode, end, (x, y) => uiStore.worldToScreen(x, y), canvasTheme());
        }
      }
    }

    // What a dragged node has caught, as the member tool shows it.
    if (!exportFrame && draggedNodeId !== null && dragSnap) {
      drawMemberSnap(ctx, dragSnap, null, t(`float.snap.${dragSnap.kind}`),
        (x, y) => uiStore.worldToScreen(x, y), { x: uiStore.mouseX, y: uiStore.mouseY }, canvasTheme(), { width, height }, touchInput ? 48 : 14);
    }
    if (!exportFrame && placementStore.active && placementStore.fragment) {
      const plane = uiStore.drawPlane2D;
      drawPlacementGhost(ctx, placementStore.fragment, placementStore.transform(), placementStore.mergePreview().welds,
        placementStore.target, placementStore.onNode,
        (p) => { const q = to2D(plane, p[0], p[1], p[2]); return uiStore.worldToScreen(q.x, q.y); }, canvasTheme());
    }
    // What the member tool's next click catches: a marker on the point and its name by the cursor.
    if (!exportFrame && uiStore.currentTool === 'element' && memberSnapPreview) {
      drawMemberSnap(ctx, memberSnapPreview, pendingNode, t(`float.snap.${memberSnapPreview.kind}`),
        (x, y) => uiStore.worldToScreen(x, y), { x: uiStore.mouseX, y: uiStore.mouseY }, canvasTheme(), { width, height }, touchInput ? 48 : 14);
    }

    /*
     * Mode shapes and buckling modes come from their own analysis: they are
     * drawn whether or not the model has had a static solve. Inside the
     * results block below, Dynamic on a model not yet solved computed its
     * modes, listed them, and left the structure standing still.
     */
    const mdt = dtNow();
    if (mdt === 'modeShape' && resultsStore.modalResult) {
      const mode = resultsStore.modalResult.modes[resultsStore.activeModeIndex];
      if (mode) {
        const animScale = 50 / uiStore.zoom * Math.sin(performance.now() / 500);
        const mdc = {
          ctx,
          worldToScreen: (wx: number, wy: number) => uiStore.worldToScreen(wx, wy),
          ...modeDrawGeometry(resultsStore.modalResult, {
            nodes: modelStore.nodes as Map<number, { x: number; y: number }>,
            elements: modelStore.elements as Map<number, { nodeI: number; nodeJ: number }>,
          }),
        };
        drawModeShape(mode.displacements, mdc, uiStore.zoom, animScale, '#4ecdc4');
        if (probe) canvas.dataset.paintedResults = 'true';
      }
    } else if (mdt === 'bucklingMode' && resultsStore.bucklingResult) {
      const mode = resultsStore.bucklingResult.modes[resultsStore.activeBucklingMode];
      if (mode) {
        const animScale = 50 / uiStore.zoom * Math.sin(performance.now() / 500);
        const mdc = {
          ctx,
          worldToScreen: (wx: number, wy: number) => uiStore.worldToScreen(wx, wy),
          ...modeDrawGeometry(resultsStore.bucklingResult, {
            nodes: modelStore.nodes as Map<number, { x: number; y: number }>,
            elements: modelStore.elements as Map<number, { nodeI: number; nodeJ: number }>,
          }),
        };
        drawModeShape(mode.displacements, mdc, uiStore.zoom, animScale, '#e96941');
        if (probe) canvas.dataset.paintedResults = 'true';
      }
    }

    /*
     * An influence line needs no solve of the loaded model: it is its own sweep of a unit load. It
     * was drawn only inside the results below, so on a model not yet calculated a click computed
     * the line, said so, and showed nothing.
     */
    if (!shown && dtNow() === 'influenceLine' && resultsStore.influenceLine) {
      drawInfluenceLine(resultsStore.influenceLine, makeDrawContext(), uiStore.zoom, resultsStore.ilAnimating ? resultsStore.ilAnimProgress : undefined);
      if (probe) canvas.dataset.paintedResults = 'true';
    }

    if (shown) {
      ctx.globalAlpha = resultsStore.screen.held && !exportFrame ? 0.45 : 1;
      const dt = dtNow();
      if (probe && (dt !== 'none' || reactionsNow())) canvas.dataset.paintedResults = 'true';
      setDiagramUnitSystem(uiStore.unitSystem);

      if (dt === 'deformed') {
        const scale = exportFrame ? exportDeformedScale() : resultsStore.deformedScale;
        const animScale = resultsStore.animateDeformed && !exportFrame
          ? scale * deformedAnimationShare(performance.now(), resultsStore.animSpeed)
          : scale;
        drawDeformed(shown, makeDrawContext(), uiStore.zoom, animScale);
        drawDeformedValues(animScale);
      } else if (dt === 'despiece') {
        // Member free-body / "despiece": pull members off their joints (animated)
        // and draw the transmitted end forces + support reactions. Solver-free overlay.
        // An export is the pulled-apart picture, not a moment of the animation.
        const tNorm = exportFrame ? 1 : Math.max(0, Math.min(1, (performance.now() - despieceStart) / DESPIECE_ANIM_MS));
        const sep = 1 - Math.pow(1 - tNorm, 3); // easeOutCubic 0→1
        const fbNote = despieceNote2D();
        const fbActs = despieceDrawsActions(fbNote);
        const reactions = new Map<number, { rx: number; rz: number; my: number }>();
        for (const sup of modelStore.supports.values()) {
          const r = resultsStore.getReaction(sup.nodeId);
          if (r) reactions.set(sup.nodeId, { rx: r.rx, rz: r.rz, my: r.my });
        }
        const despieceElements = [...modelStore.elements.values()].map(e => ({ id: e.id, nodeI: e.nodeI, nodeJ: e.nodeJ }));
        const despieceNode = (id: number) => { const n = modelStore.getNode(id); return n ? project2DNode(n) : undefined; };
        const despieceForces = (id: number) => {
          const f = resultsStore.getElementForces(id);
          return f ? { elementId: f.elementId, nStart: f.nStart, nEnd: f.nEnd, vStart: f.vStart, vEnd: f.vEnd, mStart: f.mStart, mEnd: f.mEnd } : undefined;
        };
        // One free-body drawing for the screen and the figures (`canvas/free-body.ts`): pieces cut
        // back the same distance at shared joints, arrows in their sense, magnitudes, one block of
        // values per cut tied to it by a leader. The loads go on first, on those same pieces, so
        // the blocks keep clear of them.
        const vSizeFb = exportFrame ? 1 : Math.max(0.5, uiStore.despieceVectorSize);
        const lSizeFb = exportFrame ? 1 : Math.max(0.6, uiStore.despieceLabelSize);
        const fbMembers = despieceElements.map((e) => ({ ...e, i: despieceNode(e.nodeI)!, j: despieceNode(e.nodeJ)! })).filter((m) => m.i && m.j);
        const fbMode = exportFrame ? (exportFrame.options.dcl ?? 'members') : uiStore.despieceVectorMode;
        const fbPieces = screenPieces(fbMembers, (p) => uiStore.worldToScreen(p.x, p.y), freeBodyGap(fbMode, sep));
        const fbSpan = (id: number, ni: { x: number; y: number }, nj: { x: number; y: number }) => {
          const p = fbPieces.get(id);
          if (!p) return despieceElementSpan(ni, nj, sep);
          const aI = uiStore.screenToWorld(p.a.x, p.a.y), aJ = uiStore.screenToWorld(p.b.x, p.b.y);
          return { aI, aJ, lenOrig: Math.hypot(nj.x - ni.x, nj.y - ni.y), lenShrunk: Math.hypot(aJ.x - aI.x, aJ.y - aI.y) };
        };
        const fbObstacles: Array<{ x: number; y: number; width: number; height: number }> = [];
        /** The band a load's arrows fill, on the side they come from, kept clear of the values. */
        const obstructBand = (a: { x: number; y: number }, b: { x: number; y: number }, fx: number, fy: number, depth = 46) => {
          const sa = uiStore.worldToScreen(a.x, a.y), sb = uiStore.worldToScreen(b.x, b.y);
          const l = Math.hypot(fx, fy) || 1, tx = -fx / l, ty = fy / l;
          for (let k = 0; k <= depth; k += 12) fbObstacles.push(...segmentToBoxes({ x1: sa.x + tx * k, y1: sa.y + ty * k, x2: sb.x + tx * k, y2: sb.y + ty * k, pad: 7 }));
        };
        // Applied loads as EXTERNAL actions in free-body mode (drawn once, never
        // mirrored). 'all' = full glyphs; 'resultant' = one equivalent force per
        // load (distributed → arrow at its centroid). Element loads ride the
        // SHRUNKEN member segment; nodal loads stay at their node. Amber color.
        // A printed free body is in equilibrium only with its loads on it: shown even when the
        // screen has them off.
        const loadMode = exportFrame && uiStore.despieceLoadMode === 'off' ? 'all' : uiStore.despieceLoadMode;
        if (loadMode !== 'off') {
          const LOAD = DESPIECE_LOAD_COLOR;
          const vSize = Math.max(0.3, uiStore.despieceVectorSize);
          const lSize = Math.max(0.3, uiStore.despieceLabelSize);
          /*
           * The free-body view has its own pass: the members here are drawn
           * shrunk and pulled apart, so the segments the main pass uses as
           * obstacles do not describe what is on screen.
           */
          // In a figure the load values join the free body's layout, so they dodge each other too.
          const overlayLabels = exportFrame ? currentFrameLabels! : createLabelCollector();
          const baseCtx = { ...makeDrawContext(), labels: overlayLabels };
          // Fixed-size amber arrow (screen space) so big load values don't dominate.
          const loadArrow = (sx: number, sy: number, ux: number, uy: number, label: string) => {
            const len = 38 * vSize, tx = sx + ux * len, ty = sy + uy * len;
            ctx!.strokeStyle = LOAD; ctx!.fillStyle = LOAD; ctx!.lineWidth = 2;
            ctx!.beginPath(); ctx!.moveTo(sx, sy); ctx!.lineTo(tx, ty); ctx!.stroke();
            fbObstacles.push(...segmentToBoxes({ x1: sx, y1: sy, x2: tx, y2: ty, pad: 6 }));
            const a = Math.atan2(uy, ux), h = 8;
            ctx!.beginPath(); ctx!.moveTo(tx, ty);
            ctx!.lineTo(tx - h * Math.cos(a - 0.4), ty - h * Math.sin(a - 0.4));
            ctx!.lineTo(tx - h * Math.cos(a + 0.4), ty - h * Math.sin(a + 0.4));
            ctx!.closePath(); ctx!.fill();
            if (label) { ctx!.font = `${10 * lSize}px sans-serif`; ctx!.fillText(label, tx + 4, ty - 4); }
          };
          // Screen-space unit direction for a world force vector from a world anchor.
          const screenDir = (wx: number, wy: number, fwx: number, fwy: number) => {
            const a = uiStore.worldToScreen(wx, wy), b = uiStore.worldToScreen(wx + fwx, wy + fwy);
            const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
            return { ux: dx / d, uy: dy / d };
          };
          // The loads of the result drawn (its case's, its combination's factored, the single
          // solve's, self-weight included), not every case's unfactored: those the actions balance.
          for (const load of displayedLoads2D()) {
            if (load.type === 'nodal') {
              const d = load.data as { nodeId: number; fx?: number; fz?: number; fy?: number; my?: number; mz?: number };
              const node = baseCtx.getNode(d.nodeId); if (!node) continue;
              if (loadMode === 'all') {
                drawNodalLoad(load, LOAD, undefined, overlayLabels);
                const sn = uiStore.worldToScreen(node.x, node.y);
                fbObstacles.push({ x: sn.x - 44, y: sn.y - 44, width: 88, height: 88 });
                continue;
              }
              // resultant: one combined force arrow (fx, fz-up) + one moment glyph
              const s = uiStore.worldToScreen(node.x, node.y);
              const fx = d.fx ?? 0, fz = d.fz ?? d.fy ?? 0, fmag = Math.hypot(fx, fz);
              if (fmag > 1e-9) { const dir = screenDir(node.x, node.y, fx, fz); loadArrow(s.x, s.y, dir.ux, dir.uy, fixedQuantity(fmag, 'force', 1, uiStore.unitSystem)); }
              const m = d.my ?? d.mz ?? 0;
              if (Math.abs(m) > 1e-9) drawMomentSymbol(ctx!, s.x, s.y, m, LOAD, 16 * vSize);
            } else if (load.type === 'distributed' || load.type === 'pointOnElement') {
              const d = load.data as { elementId: number; qI?: number; qJ?: number; a?: number; b?: number; p?: number; px?: number; my?: number; mz?: number; angle?: number; isGlobal?: boolean };
              const el = modelStore.elements.get(d.elementId); if (!el) continue;
              const ni = baseCtx.getNode(el.nodeI), nj = baseCtx.getNode(el.nodeJ); if (!ni || !nj) continue;
              const span = fbSpan(el.id, ni, nj);
              const elemCtx = { ...baseCtx, getNode: (id: number) => id === el.nodeI ? span.aI : id === el.nodeJ ? span.aJ : baseCtx.getNode(id) };
              if (load.type === 'distributed' && loadMode === 'resultant') {
                // The equivalent resultant arrow at the (remapped) load centroid, pointing in the
                // APPLIED load direction (e.g. downward load → down); a sign-reversing trapezoid
                // is its two triangles, so the arrows keep its moment (`distributedResultantForces`).
                const a0 = d.a ?? 0, b0 = d.b ?? span.lenOrig;
                const L = Math.hypot(nj.x - ni.x, nj.y - ni.y) || 1;
                for (const r of distributedResultantForces(d.qI ?? 0, d.qJ ?? 0, a0, b0, d.angle ?? 0, d.isGlobal ?? false, (nj.x - ni.x) / L, (nj.y - ni.y) / L)) {
                  if (!(span.lenOrig > 1e-9)) break;
                  const f = r.at / span.lenOrig;
                  const cx = span.aI.x + f * (span.aJ.x - span.aI.x), cy = span.aI.y + f * (span.aJ.y - span.aI.y);
                  const dir = screenDir(cx, cy, r.wx, r.wy);
                  const s = uiStore.worldToScreen(cx, cy);
                  loadArrow(s.x, s.y, dir.ux, dir.uy, fixedQuantity(Math.abs(r.magnitude), 'force', 1, uiStore.unitSystem));
                }
              } else if (load.type === 'distributed') {
                const rem = remapLoadSpanToShrunk(d.a ?? 0, d.b ?? span.lenOrig, span.lenOrig, span.lenShrunk);
                drawDistributedLoads([{ elementId: d.elementId, qI: d.qI ?? 0, qJ: d.qJ ?? 0, angle: d.angle, isGlobal: d.isGlobal, a: rem.a, b: rem.b, caseColor: LOAD, caseName: '' }], elemCtx);
                {
                  const L0 = Math.hypot(nj.x - ni.x, nj.y - ni.y) || 1;
                  const ld = computeLoadDirection(d.angle ?? 0, d.isGlobal ?? false, (nj.x - ni.x) / L0, (nj.y - ni.y) / L0);
                  const sg = Math.sign((d.qI ?? 0) + (d.qJ ?? 0)) || 1;
                  obstructBand(span.aI, span.aJ, ld.dx * sg, ld.dy * sg);
                }
              } else {
                // point load — already concentrated; draw at mapped point in both modes
                const aRem = span.lenOrig > 1e-9 ? ((d.a ?? 0) / span.lenOrig) * span.lenShrunk : 0;
                drawPointLoadsOnElements([{ elementId: d.elementId, a: aRem, p: d.p ?? 0, px: d.px, my: d.my ?? d.mz, angle: d.angle, isGlobal: d.isGlobal, caseColor: LOAD, caseName: '' }], elemCtx);
              }
            }
          }
          if (!exportFrame) overlayLabels.flush(ctx!);
        }
        drawFreeBody({
          ctx: ctx!,
          toScreen: (p) => uiStore.worldToScreen(p.x, p.y),
          members: fbMembers,
          nodes: despieceNode,
          ...freeBodyActions2D({
            // An envelope is no state of equilibrium: its pieces only, and the note says so.
            elements: despieceElements, getNode: despieceNode, getElementForces: fbActs ? despieceForces : () => undefined, reactions: fbActs ? reactions : new Map(),
            basis: uiStore.despieceBasis, resultant: uiStore.despieceCombineVectors, showReactions: reactionsNow(),
            negligible: 0.02,
          }),
          // A large model shows the selected members' actions; a figure, everything it can.
          focus: exportFrame ? undefined : freeBodyFocus(fbMembers, uiStore.selectedElements, uiStore.selectedNodes),
          hint: t('despiece.selectToSee'),
          note: despieceNoteText(fbNote),
          mode: fbMode,
          sep,
          planar: true,
          fmt: (v, q) => fixedQuantity(v, q, 1, uiStore.unitSystem),
          labelPx: 10.5 * lSizeFb,
          arrowPx: 32 * vSizeFb,
          labels: currentFrameLabels,
          obstacles: fbObstacles,
        });
      } else if (dt === 'moment' || dt === 'shear' || dt === 'axial') {
        const dkind = dt as DiagramKind;
        // Check if we should render envelope dual curves
        const envSrc = resultsStore.screen.envelopeActive && resultsStore.screen.envelope2D;
        if (envSrc) {
          const envData = dkind === 'moment' ? envSrc.moment
                        : dkind === 'shear'  ? envSrc.shear
                        :                       envSrc.axial;
          drawEnvelopeDiagrams(envData, makeDrawContext(), resultsStore.diagramScale, valuesNow(), resultsStore.drawPositiveTowardLocalAxes);
          // Draw envelope legend
          if (!exportFrame) {
          ctx.save();
          ctx.font = '11px sans-serif';
          const legendX = 10;
          const legendY = canvas.height - 40;
          // Positive line
          ctx.strokeStyle = dkind === 'moment' ? '#4169E1' : dkind === 'shear' ? '#32CD32' : '#BA55D3';
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(legendX, legendY); ctx.lineTo(legendX + 20, legendY); ctx.stroke();
          ctx.fillStyle = '#ccc';
          ctx.fillText(t('viewport.envPlus'), legendX + 24, legendY + 4);
          // Negative line
          ctx.strokeStyle = dkind === 'moment' ? '#E15041' : dkind === 'shear' ? '#CD3232' : '#D35565';
          ctx.beginPath(); ctx.moveTo(legendX, legendY + 16); ctx.lineTo(legendX + 20, legendY + 16); ctx.stroke();
          ctx.fillText(t('viewport.envMinus'), legendX + 24, legendY + 20);
          ctx.restore();
          }
        } else {
          try {
            // Normal mode: overlay + main diagram
            let peak: number | null;
            if (resultsStore.overlayResults && !exportFrame) {
              // Compute shared globalMax so both diagrams use the same scale
              const sharedMax = Math.max(
                computeDiagramGlobalMax(shown, dkind),
                computeDiagramGlobalMax(resultsStore.overlayResults, dkind),
              );
              const overlayColors = { fill: 'rgba(255, 165, 0, 0.12)', stroke: 'rgba(255, 165, 0, 0.5)', text: 'rgba(255, 165, 0, 0.6)' };
              const overlayPeak = drawDiagrams(resultsStore.overlayResults, dkind, makeDrawContext(), resultsStore.diagramScale, false, overlayColors, sharedMax, resultsStore.drawPositiveTowardLocalAxes);
              if (import.meta.env.VITE_E2E === '1') canvas.dataset.overlayPeak = String(overlayPeak);
              peak = drawDiagrams(shown, dkind, { ...makeDrawContext(), extremeBound }, resultsStore.diagramScale, valuesNow(), undefined, sharedMax, resultsStore.drawPositiveTowardLocalAxes);
            } else {
              // The certified ± beside the max label on screen only; a figure export stays as it was.
              const dc = exportFrame ? makeDrawContext() : { ...makeDrawContext(), extremeBound };
              peak = drawDiagrams(shown, dkind, dc, resultsStore.diagramScale, valuesNow(), undefined, undefined, resultsStore.drawPositiveTowardLocalAxes);
            }
            if (import.meta.env.VITE_E2E === '1' && !exportFrame && peak !== null) {
              canvas.dataset.paintedDiagram = dkind;
              canvas.dataset.paintedPeak = String(peak);
            }
          } catch (error) {
            if (!(error instanceof Error) || error.message !== DIAGRAM_EXTREMA_UNAVAILABLE) throw error;
            if (exportFrame) throw error;
            drawTooltip(12, 32, [diagramExtremaNotice()]);
          }
        }
      } else if (dt === 'influenceLine' && resultsStore.influenceLine) {
        drawInfluenceLine(resultsStore.influenceLine, makeDrawContext(), uiStore.zoom, resultsStore.ilAnimating ? resultsStore.ilAnimProgress : undefined);
      } else if (dt === 'plasticHinges' && resultsStore.plasticResult
        && !drawPlasticCourseLayer({ ctx, worldToScreen: (wx, wy) => uiStore.worldToScreen(wx, wy) }, makeDrawContext(),
          { scale: resultsStore.diagramScale, values: valuesNow(), towardLocal: resultsStore.drawPositiveTowardLocalAxes })) {
        /*
         * The step's accumulated moment diagram, on one scale for every step so
         * it visibly grows toward collapse, then the hinges formed so far.
         */
        const pr = resultsStore.plasticResult;
        const stepRes = pr.steps[resultsStore.plasticStep]?.results;
        if (stepRes) {
          const scaleAll = Math.max(...pr.steps.map((st) => computeDiagramGlobalMax(st.results, 'moment')));
          drawDiagrams(stepRes, 'moment', makeDrawContext(), resultsStore.diagramScale, valuesNow(), undefined, scaleAll, resultsStore.drawPositiveTowardLocalAxes);
        }
        const mdc = {
          ctx,
          worldToScreen: (wx: number, wy: number) => uiStore.worldToScreen(wx, wy),
          nodes: modelStore.nodes as Map<number, { x: number; y: number }>,
          elements: modelStore.elements as Map<number, { nodeI: number; nodeJ: number }>,
        };
        drawPlasticHinges(resultsStore.plasticResult, resultsStore.plasticStep, mdc, uiStore.zoom);
      }

      // Draw reactions when results exist and toggle is on. In despiece the
      // free-body overlay already draws each reaction ONCE — don't double them.
      if (reactionsNow() && dtNow() !== 'despiece') drawReactions();
      if (resultsStore.showConstraintForces && !exportFrame) drawConstraintForces();

      // Overlay label
      if (!exportFrame && resultsStore.overlayResults && resultsStore.overlayLabel) {
        const dt = dtNow();
        if (dt === 'moment' || dt === 'shear' || dt === 'axial') {
          ctx.fillStyle = 'rgba(255, 165, 0, 0.7)';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(t('viewport.overlay').replace('{label}', resultsStore.overlayLabel), 10, height - 15);
          ctx.textAlign = 'left';
        }
      }

      /*
       * The gradient key is drawn by `ColourScaleLegend`, an HTML overlay
       * shared with the 3D viewport, and not here.
       *
       * It used to be painted onto the canvas for the utilisation map alone,
       * with hardcoded 0/50/100% labels — correct for a fixed 0–1 scale and
       * wrong for the other three measures, whose maximum is whatever the
       * model happens to reach. Two legends also appeared at once the moment
       * the shared one arrived, drawn over each other in the same corner.
       *
       * The two-colour axial key below stays: it is a key, not a scale, and
       * has no gradient to explain.
       */
      if (dtNow() === 'axialColor') {
        // Same rule as the gradient key above: clear the axis indicator by
        // construction. The block is 32 px tall plus its title.
        const lx = 12, ly = height - AXES_GIZMO_HEIGHT - 40;
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#aaa';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(t('viewport.axial'), lx, ly);
        ctx.font = '10px sans-serif';
        ctx.fillStyle = canvasTheme().tension;
        ctx.fillRect(lx, ly + 6, 12, 12);
        ctx.fillStyle = '#ccc';
        ctx.fillText(t('viewport.tension'), lx + 16, ly + 16);
        ctx.fillStyle = canvasTheme().compression;
        ctx.fillRect(lx, ly + 22, 12, 12);
        ctx.fillStyle = '#ccc';
        ctx.fillText(t('viewport.compression'), lx + 16, ly + 32);
      }
      ctx.globalAlpha = 1;
    }

    // Draw diagram query marker
    // A figure ends here: what follows is the pointer's (queries, hover, tooltips, box select).
    if (exportFrame) {
      drawHiddenLabelsNote(ctx, height, currentFrameLabels.flush(ctx, memberScreenSegments(), { drop: true }));
      currentFrameLabels = undefined;
      return;
    }

    const diagramQuery = resultsStore.queryable2D ? queryInMode(clickedQuery, uiStore.selectMode, dtNow()) : null;
    if (diagramQuery) {
      const dt = dtNow();
      if (dt === 'moment' || dt === 'shear' || dt === 'axial') {
        const s = uiStore.worldToScreen(diagramQuery.worldX, diagramQuery.worldY);
        // Cross marker
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(s.x - 6, s.y - 6); ctx.lineTo(s.x + 6, s.y + 6);
        ctx.moveTo(s.x + 6, s.y - 6); ctx.lineTo(s.x - 6, s.y + 6);
        ctx.stroke();

        const label = dt === 'moment' ? 'M' : dt === 'shear' ? 'V' : 'N';
        // In the chosen units and decimals, as the hover reads the same point: the click printed
        // kN·m beside a hover in tf·m.
        const qty = dt === 'moment' ? 'moment' : 'force';
        // Negate moment for display (internal: hogging=+, display: sagging=+)
        const displayVal = dt === 'moment' ? -diagramQuery.value : diagramQuery.value;
        const xPos = (diagramQuery.t * 100).toFixed(1);
        drawTooltip(s.x + 12, s.y - 25, diagramQuery.bounds
          ? [...rangeLines(dt, diagramQuery.bounds), `x/L = ${xPos}%`]
          : [`${label} = ${fmtQ(displayVal, qty)} ${unitQ(qty)}`, `x/L = ${xPos}%`, ...diagramCertLine(diagramQuery.elementId, dt)]);
      }
    }

    // Draw stress query marker (section analysis point)
    if (resultsStore.stressQuery && resultsStore.queryable2D) {
      const sq = resultsStore.stressQuery;
      const s = uiStore.worldToScreen(sq.worldX, sq.worldY);

      // Find element direction for perpendicular line
      const elem = modelStore.elements.get(sq.elementId);
      if (elem) {
        const ni = getProjectedNode(elem.nodeI);
        const nj = getProjectedNode(elem.nodeJ);
        if (ni && nj) {
          const edx = nj.x - ni.x;
          const edy = nj.y - ni.y;
          const len = Math.sqrt(edx * edx + edy * edy);
          // Perpendicular direction (in screen space, Y inverted)
          const px = -edy / len;
          const py = edx / len;
          const markLen = 18;

          // Perpendicular line
          ctx.strokeStyle = '#4ecdc4';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(s.x - px * markLen, s.y + py * markLen);
          ctx.lineTo(s.x + px * markLen, s.y - py * markLen);
          ctx.stroke();

          // Circle at point
          ctx.beginPath();
          ctx.arc(s.x, s.y, 4, 0, Math.PI * 2);
          ctx.fillStyle = '#4ecdc4';
          ctx.fill();
          ctx.strokeStyle = '#16213e';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    }

    // Draw diagram hover crosshair + tooltip (only if no click query active)
    if (diagramHover && diagramHover.diagram === dtNow() && resultsStore.queryable2D && !diagramQuery) {
      const dt = dtNow();
      if (dt === 'moment' || dt === 'shear' || dt === 'axial' || dt === 'deformed' || dt === 'colorMap') {
        const s = uiStore.worldToScreen(diagramHover.worldX, diagramHover.worldY);

        // Dashed crosshair line perpendicular to element
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - 30);
        ctx.lineTo(s.x, s.y + 30);
        ctx.stroke();
        ctx.setLineDash([]);

        // Small dot at projected position
        ctx.beginPath();
        ctx.arc(s.x, s.y, 3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.fill();

        const xPos = (diagramHover.t * 100).toFixed(1);
        if (diagramHover.value === null) {
          drawTooltip(s.x + 12, s.y - 25, [diagramHover.notice ?? diagramExtremaNotice(), `x/L = ${xPos}%`]);
        } else if (diagramHover.bounds && diagramHover.range) {
          drawTooltip(s.x + 12, s.y - 25, [...rangeLines(diagramHover.range, diagramHover.bounds), `x/L = ${xPos}%`]);
        } else if (diagramHover.lines) {
          // Multi-line tooltip (e.g. deformed mode: ux, uz, θy)
          drawTooltip(s.x + 12, s.y - 25, [
            ...diagramHover.lines,
            `x/L = ${xPos}%`,
            ...(dt === 'deformed' ? certLine(certificateStore.deflectionBound(false, diagramHover.elementId), 'displacement') : []),
          ]);
        } else {
          // Determine label/unit from type or from hover data
          const label = diagramHover.label ?? (dt === 'moment' ? 'M' : dt === 'shear' ? 'V' : 'N');
          // In the chosen units and decimals, as the diagram's own labels.
          const qty = diagramHover.qty !== undefined ? diagramHover.qty : (dt === 'moment' ? 'moment' : 'force');
          // Negate moment for display (internal: hogging=+, display: sagging=+)
          const isMomentHover = label === 'M' && (dt === 'moment' || dt === 'colorMap');
          const displayVal = isMomentHover ? -diagramHover.value : diagramHover.value;
          const text = qty === null ? (Number.isFinite(displayVal) ? `${(displayVal * 100).toFixed(0)} %` : '—') : `${fmtQ(displayVal, qty)} ${unitQ(qty)}`;
          const certKind = HOVER_DIAGRAM_KIND[label];
          drawTooltip(s.x + 12, s.y - 25, [
            `${label} = ${text}`,
            `x/L = ${xPos}%`,
            ...(certKind ? diagramCertLine(diagramHover.elementId, certKind) : []),
          ]);
        }
      }
    }

    // Draw hover tooltip (suppress when diagram hover or diagram query is active to avoid overlap)
    if (uiStore.currentTool === 'select' && !boxSelect && draggedNodeId === null && !diagramHover && !diagramQuery) {
      const hoverNode = findNearestNode(uiStore.worldX, uiStore.worldY, pickTol(PICK_PX.tight));
      if (hoverNode) {
        const lines: string[] = [t('viewport.nodeTooltip').replace('{id}', String(hoverNode.id))];
        const projected = project2DNode(hoverNode);
        lines.push(`(${fmtCoord(twoD.x(projected.x))}, ${fmtCoord(twoD.z(projected.y))}) ${unitQ('length')} [${twoD.horizontal}, ${twoD.vertical}]`);
        if (resultsStore.queryable2D) {
          const d = resultsStore.getDisplacement(hoverNode.id);
          if (d) {
            lines.push(`δ: ${displacementText(Math.sqrt(d.ux**2 + get2DDisplayDisplacementVertical(d)**2), 3, uiStore.unitSystem)}`);
          }
          const r = resultsStore.getReaction(hoverNode.id);
          if (r) {
            const rb = forceReactionBound(certificateStore.reactionBound<ReactionBound2D>(false, hoverNode.id));
            const shown = (['x', 'z'] as const).map((c) => fmtQ(resultComponents(axesStore.frame, resultsStore.results).plane(c === 'x' ? r.rx : r.rz, c), 'force'));
            lines.push(`R: ${shown.join('; ')}${boundBeside(shown[1]!, rb === null ? null : toQ(rb, 'force'))} ${unitQ('force')}`);
          }
        }
        drawTooltip(uiStore.mouseX + 15, uiStore.mouseY - 10, lines);
      } else {
        const hoverElem = findNearestElement(uiStore.worldX, uiStore.worldY, pickTol(PICK_PX.tight));
        if (hoverElem) {
          const lines: string[] = [t('viewport.elemTooltip').replace('{id}', String(hoverElem.id)).replace('{type}', hoverElem.type)];
          const L = modelStore.getElementLength(hoverElem.id);
          lines.push(`L: ${fmtCoord(L)} ${unitQ('length')}`);
          if (resultsStore.queryable2D) {
            const f = resultsStore.getElementForces(hoverElem.id);
            if (f) {
              lines.push(`M: ${fmtQ(f.mStart, 'moment')}/${fmtQ(f.mEnd, 'moment')} ${unitQ('moment')}`);
              lines.push(`V: ${fmtQ(f.vStart, 'force')}/${fmtQ(f.vEnd, 'force')} ${unitQ('force')}`);
              lines.push(`N: ${fmtQ(f.nStart, 'force')}/${fmtQ(f.nEnd, 'force')} ${unitQ('force')}`);
            }
          }
          drawTooltip(uiStore.mouseX + 15, uiStore.mouseY - 10, lines);
        }
      }
    }

    // Draw box selection rectangle (AutoCAD-style: Window vs Crossing)
    if (boxSelect) {
      const x = Math.min(boxSelect.startX, boxSelect.endX);
      const y = Math.min(boxSelect.startY, boxSelect.endY);
      const w = Math.abs(boxSelect.endX - boxSelect.startX);
      const h = Math.abs(boxSelect.endY - boxSelect.startY);
      const isWindow = boxSelect.endX >= boxSelect.startX;

      if (isWindow) {
        // Window (left→right): solid border, teal — only fully contained
        ctx.strokeStyle = '#4ecdc4';
        ctx.lineWidth = 1;
        ctx.setLineDash([]);
        ctx.strokeRect(x, y, w, h);
        ctx.fillStyle = 'rgba(78, 205, 196, 0.08)';
        ctx.fillRect(x, y, w, h);
      } else {
        // Crossing (right→left): dashed border, green — touching counts
        ctx.strokeStyle = '#77dd77';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(x, y, w, h);
        ctx.fillStyle = 'rgba(119, 221, 119, 0.08)';
        ctx.fillRect(x, y, w, h);
        ctx.setLineDash([]);
      }
    }

    // Everything queued above is laid out now, against the structure itself.
    currentFrameLabels.flush(ctx, memberScreenSegments());
    currentFrameLabels = undefined;
  }


  function drawGrid() {
    _drawGrid(ctx!, width, height, uiStore.gridSize, (wx, wy) => uiStore.worldToScreen(wx, wy), (sx, sy) => uiStore.screenToWorld(sx, sy));
  }

  function drawAxes() {
    _drawAxes(ctx!, width, height, (wx, wy) => uiStore.worldToScreen(wx, wy));
  }

  /** A value beside a member's midpoint, on a dark box so it reads over any colour. */
  function drawMemberValueLabel(elementId: number, label: string, color: string) {
    if (!ctx || viewVisibility.isElementHidden(elementId)) return;
    const elem = displayModel().elements.get(elementId);
    if (!elem) return;
    const ni = resultNode(elem.nodeI);
    const nj = resultNode(elem.nodeJ);
    if (!ni || !nj) return;
    const si = uiStore.worldToScreen(ni.x, ni.y);
    const sj = uiStore.worldToScreen(nj.x, nj.y);
    const dx = sj.x - si.x, dy = sj.y - si.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    // Offset perpendicular to the element
    const x = (si.x + sj.x) / 2 - dy / len * 16;
    const y = (si.y + sj.y) / 2 + dx / len * 16;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(label).width;
    const th = 14 * uiStore.labelScale;
    ctx.fillStyle = 'rgba(10, 10, 30, 0.85)';
    ctx.fillRect(x - tw / 2 - 3, y - th * 0.6, tw + 6, th);
    ctx.fillStyle = color;
    ctx.fillText(label, x, y + th * 0.2);
    ctx.textAlign = 'left';
  }

  /**
   * With values shown, the deformed shape names how far its nodes moved: the
   * ones that moved most (as the 3D view does), at where they moved to.
   */
  function drawDeformedValues(scale: number) {
    const res = resNow();
    if (!ctx || !res || !(exportFrame ? exportFrame.options.values : resultsStore.showDeformedValues)) return;
    const byId = new Map(res.displacements.map((d) => [d.nodeId, d]));
    const picks = nodesToLabel(res.displacements.map((d) => ({ nodeId: d.nodeId, ux: d.ux, uy: 0, uz: d.uz })));
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    // The box below is laid out around an alphabetic baseline at s.y - 8.
    ctx.textBaseline = 'alphabetic';
    for (const { nodeId, magnitude } of picks) {
      if (viewVisibility.isNodeHidden(nodeId)) continue;
      const n = displayModel().nodes.get(nodeId), d = byId.get(nodeId);
      if (!n || !d) continue;
      const p = project2DNode(n);
      const s = uiStore.worldToScreen(p.x + d.ux * scale, p.y + d.uz * scale);
      // Millimetres in SI, as the results table gives them; centimetres in MKS, inches in imperial.
      const label = displacementText(magnitude, 2, uiStore.unitSystem);
      const tw = ctx.measureText(label).width;
      const th = 14 * uiStore.labelScale;
      ctx.fillStyle = 'rgba(10, 10, 30, 0.85)';
      ctx.fillRect(s.x + 6, s.y - th - 4, tw + 6, th);
      ctx.fillStyle = '#7fd4cc';
      ctx.fillText(label, s.x + 9, s.y - 8);
    }
  }

  function drawNode(node: { id: number; x: number; y: number }) {
    _drawNode(ctx!, node, (wx, wy) => uiStore.worldToScreen(wx, wy), !exportFrame && uiStore.selectedNodes.has(node.id), nodeLabelsNow());
  }

  function drawElement(elem: { id: number; type: string; nodeI: number; nodeJ: number; materialId: number; sectionId: number; releaseI?: { my: boolean; mz: boolean; t: boolean }; releaseJ?: { my: boolean; mz: boolean; t: boolean } }, geometry: ReturnType<typeof displayModel>, colorOverride?: string, nodeBarCount?: Map<number, number>) {
    const niRaw = geometry.nodes.get(elem.nodeI);
    const njRaw = geometry.nodes.get(elem.nodeJ);
    if (!niRaw || !njRaw) return;
    const ni = project2DNode(niRaw);
    const nj = project2DNode(njRaw);

    const opts: DrawElementOpts = {
      worldToScreen: (wx, wy) => uiStore.worldToScreen(wx, wy),
      isSelected: !exportFrame && uiStore.selectedElements.has(elem.id),
      elementColorMode: uiStore.elementColorMode,
      groupOf: memberGroups ? (id: number) => memberGroups!.get(id) : undefined,
      showElementLabels: exportFrame ? exportFrame.options.numbering : uiStore.showElementLabels,
      showLengths: exportFrame ? exportFrame.options.lengths : uiStore.showLengths,
      zoom: uiStore.zoom,
      diagramType: dtNow(),
      worldLength: Math.hypot(njRaw.x - niRaw.x, njRaw.y - niRaw.y, (njRaw.z ?? 0) - (niRaw.z ?? 0)),
      labels: currentFrameLabels,
    };
    _drawElement(ctx!, elem, ni, nj, opts, colorOverride, nodeBarCount);
  }

  // Local-axis colors match the 3D triad (x = red, z = blue). In Basic 2D the
  // model lives in the canonical X-Z plane, so the two in-plane axes are local x
  // (along the member) and local z (vertical/perpendicular). Local y is out of
  // the plane (global Y) and is not drawn.
  const AXIS2D_X_COLOR = '#ff7070';
  const AXIS2D_Z_COLOR = '#7ab8ff';

  /** Draw member local axes for the Basic "Local axes" setting. Mirrors the 3D
   *  triad gating ('never'/'always'/'selected'-manual) and uses the SAME
   *  computeLocalAxes3D basis as the 3D viewport, projected onto the X-Z plane —
   *  so the upward axis reads as z (not y) and agrees with Basic 3D. */
  function drawLocalAxes2D() {
    const mode = uiStore.localAxesMode3D; // unified Basic "Local axes" setting
    if (mode === 'never') return;
    const showAll = mode === 'always' && modelStore.elements.size <= 1500;
    // "When selected" = manual selection only (result-query/AI highlights excluded),
    // consistent with the 3D triads.
    const selected = showAll || !uiStore.elementSelectionManual ? null : uiStore.selectedElements;
    if (!showAll && (!selected || selected.size === 0)) return;
    const labelSet = !!selected && selected.size > 0 && selected.size <= 8;
    const leftHand = uiStore.axisConvention3D === 'leftHand';
    const AX = 34; // arrow length in px (legible at normal zoom; zoom-independent)

    for (const elem of modelStore.elements.values()) {
      const isSel = selected ? selected.has(elem.id) : false;
      if (!showAll && !isSel) continue;
      const niRaw = modelStore.getNode(elem.nodeI);
      const njRaw = modelStore.getNode(elem.nodeJ);
      if (!niRaw || !njRaw) continue;
      const ni = project2DNode(niRaw);
      const nj = project2DNode(njRaw);
      const mx = (ni.x + nj.x) / 2, my = (ni.y + nj.y) / 2;
      if (Math.hypot(nj.x - ni.x, nj.y - ni.y) < 1e-9) continue;

      // Embed the 2D member into the canonical X-Z plane (2D-y -> 3D-z) and use the
      // same local-axis solver as the 3D triad. In-plane components are (vx, vz);
      // canvas-x = world x, canvas-up = world y (= 3D z). Local y is out of plane.
      let axes;
      try {
        axes = computeLocalAxes3D(
          { id: 0, x: ni.x, y: 0, z: ni.y },
          { id: 0, x: nj.x, y: 0, z: nj.y },
          undefined, undefined, leftHand,
        );
      } catch { continue; }

      const origin = uiStore.worldToScreen(mx, my);
      const exTip = uiStore.worldToScreen(mx + axes.ex[0], my + axes.ex[2]);
      const ezTip = uiStore.worldToScreen(mx + axes.ez[0], my + axes.ez[2]);
      const showLabel = labelSet && isSel;
      drawAxisArrow2D(origin, exTip, AXIS2D_X_COLOR, AX, showLabel ? 'x' : '');
      drawAxisArrow2D(origin, ezTip, AXIS2D_Z_COLOR, AX, showLabel ? 'z' : '');
    }
  }

  function drawAxisArrow2D(
    origin: { x: number; y: number }, towards: { x: number; y: number },
    color: string, lenPx: number, label: string,
  ) {
    const dx = towards.x - origin.x, dy = towards.y - origin.y;
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) return;
    const ux = dx / d, uy = dy / d;
    const tipX = origin.x + ux * lenPx, tipY = origin.y + uy * lenPx;
    ctx!.save();
    ctx!.strokeStyle = color; ctx!.fillStyle = color; ctx!.lineWidth = 2;
    ctx!.beginPath(); ctx!.moveTo(origin.x, origin.y); ctx!.lineTo(tipX, tipY); ctx!.stroke();
    const a = Math.atan2(uy, ux), ah = 7;
    ctx!.beginPath();
    ctx!.moveTo(tipX, tipY);
    ctx!.lineTo(tipX - ah * Math.cos(a - 0.4), tipY - ah * Math.sin(a - 0.4));
    ctx!.lineTo(tipX - ah * Math.cos(a + 0.4), tipY - ah * Math.sin(a + 0.4));
    ctx!.closePath(); ctx!.fill();
    if (label) {
      // Readable label just past the arrow tip, with a dark halo for contrast.
      ctx!.font = 'bold 13px sans-serif'; ctx!.textAlign = 'center'; ctx!.textBaseline = 'middle';
      const lx = tipX + ux * 9, ly = tipY + uy * 9;
      ctx!.lineWidth = 3; ctx!.strokeStyle = 'rgba(10,14,24,0.85)';
      ctx!.strokeText(label, lx, ly);
      ctx!.fillStyle = color;
      ctx!.fillText(label, lx, ly);
    }
    ctx!.restore();
  }

  function drawSupport(sup: { id: number; nodeId: number; type: string; dx?: number; dz?: number; dry?: number; dy?: number; drz?: number; angle?: number; isGlobal?: boolean }) {
    const node = modelStore.getNode(sup.nodeId);
    if (!node) return;
    const pn = project2DNode(node);
    const screen = uiStore.worldToScreen(pn.x, pn.y);
    _drawSupport(ctx!, sup, screen, !exportFrame && uiStore.selectedSupports.has(sup.id), (nid) => modelStore.getElementAngleAtNode(nid));
  }

  /** A load's case, written before its value: not in Basic with load cases off, where none shows. */
  function caseLabel(caseId: number): string | undefined {
    return uiStore.showLoadCasePicker ? modelStore.getLoadCaseName(caseId) : undefined;
  }

  function drawNodalLoad(load: { type: string; data: any }, caseColor: string | undefined, caseName: string | undefined, labels: LabelCollector) {
    const node = modelStore.getNode(load.data.nodeId);
    if (!node) return;
    const pn = project2DNode(node);
    const screen = uiStore.worldToScreen(pn.x, pn.y);
    _drawNodalLoad(ctx!, screen, load.data, caseColor, caseName, labels);
  }

  function drawReactions() {
    const res = resNow();
    if (!res) return;
    _drawReactions(ctx!, res.reactions as ReactionData[], (nodeId) => {
      // A reaction is drawn with its support: not at a node the view hides.
      const node = viewVisibility.isNodeHidden(nodeId) ? undefined : displayModel().nodes.get(nodeId);
      if (!node) return null;
      const pn = project2DNode(node);
      return uiStore.worldToScreen(pn.x, pn.y);
    });
  }

  function drawConstraintForces() {
    const forces = resultsStore.constraintForces;
    if (!forces || forces.length === 0) return;
    _drawConstraintForces(ctx!, forces as ConstraintForceData[], (nodeId) => {
      const node = modelStore.getNode(nodeId);
      if (!node) return null;
      const pn = project2DNode(node);
      return uiStore.worldToScreen(pn.x, pn.y);
    });
  }

  function handleMouseDown(e: MouseEvent) {
    if (uiStore.showAxes && pressOnGizmo(e, axesHit2D)) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const world = uiStore.screenToWorld(mx, my);
    const snapped = uiStore.snapWorld(world.x, world.y);

    // Close context menu on any click
    uiStore.contextMenu = null;

    // While something is being placed the left button places it, whatever tool is armed.
    if (placementStore.active && e.button === 0) {
      placementDown = { x: mx, y: my };
      return;
    }

    if (plasticCourse.picking && e.button === 0) { tapPlasticHinge(world.x, world.y, pickTol(PICK_PX.loose)); return; }

    // Pan: middle mouse or pan tool
    if (uiStore.currentTool === 'pan' || e.button === 1) {
      isPanning = true;
      panStartX = mx;
      panStartY = my;
      return;
    }

    if (placementStore.active) return;


    // Block creation/mutation tools in simplified 2D mode
    if (uiStore.simplified2DMode
      && uiStore.currentTool !== 'select' && uiStore.currentTool !== 'pan'
      && uiStore.currentTool !== 'moveNodes') {
      uiStore.toast(t('viewport.simplifiedReadOnly'), 'info');
      return;
    }

    /*
     * ── Move nodes, and ONLY move them ──────────────────────────────
     *
     * The whole point of this mode is that the gesture has one outcome.
     * Inside the Node tool a drag either moves a node or creates one,
     * depending on whether the press landed within a threshold of an
     * existing one — so a hand that wanders by a few pixels changes the
     * model in a way nobody asked for. Here a press that is not on a node
     * does nothing, which is what "move" should mean.
     *
     * Connections come along for free: members are stored by node ID, so a
     * node that moves carries its bars with it and nothing has to be
     * relinked.
     */
    if (uiStore.currentTool === 'moveNodes') {
      /*
       * The same 0.5 m the node tool uses to decide "the cursor is on an
       * existing node". Two thresholds for one question drift apart.
       */
      // Under the cursor, or under where it snaps. (This read `ms`, a name that
      // does not exist here: a press off every node threw a ReferenceError.)
      const onNode = findNearestNode(world.x, world.y, pickTol(PICK_PX.loose)) ?? findNearestNode(snapped.x, snapped.y, pickTol(PICK_PX.loose));
      if (!onNode) return;
      if (!uiStore.selectedNodes.has(onNode.id)) uiStore.selectNode(onNode.id, e.shiftKey);
      historyStore.pushState();
      draggedNodeId = onNode.id;
      dragMoved = false;
      dragStartWorld = { x: snapped.x, y: snapped.y };
      return;
    }

    if (uiStore.currentTool === 'node') {
      if (uiStore.nodeMode === 'hinge' && uiStore.jointType !== 'hinge') {
        // Sliding-joint mode: click on a bar → set/clear the slider on its
        // nearest end (a slider is a per-member-end translational release, the
        // dual of the hinge). Node clicks are ignored (a slider is relative
        // between one member and its joint, not a whole-node property).
        const slideKind = uiStore.jointType === 'slideX' ? 'x' : 'z';
        const axis = uiStore.jointAxis;
        const nearElem = findNearestElement(world.x, world.y, pickTol(PICK_PX.loose));
        if (nearElem) {
          const ni = getProjectedNode(nearElem.nodeI);
          const nj = getProjectedNode(nearElem.nodeJ);
          if (ni && nj) {
            const di = (world.x - ni.x) ** 2 + (world.y - ni.y) ** 2;
            const dj = (world.x - nj.x) ** 2 + (world.y - nj.y) ** 2;
            const end: 'i' | 'j' = di <= dj ? 'i' : 'j';
            const cur = end === 'i' ? nearElem.releaseI : nearElem.releaseJ;
            const already = cur?.slide === slideKind && (cur?.slideAxis ?? 'global') === axis;
            modelStore.setSlide(nearElem.id, end, already ? undefined : slideKind, axis);
            resultsStore.clear();
            uiStore.selectElement(nearElem.id);
            uiStore.toast(already ? t('viewport.sliderRemoved') : t('viewport.sliderAdded'), 'info');
          }
        }
      } else if (uiStore.nodeMode === 'hinge') {
        // Hinge mode: click on node → select + show hinges; click on bar → split + hinge
        const nearNode = findNearestNode(world.x, world.y, pickTol(PICK_PX.tight));
        if (nearNode) {
          // Click on existing node → toggle all hinges at that node
          const hinges = modelStore.getHingesAtNode(nearNode.id);
          if (hinges.length > 0) {
            const anyRigid = hinges.some(h => !h.hasHinge);
            modelStore.batch(() => {
              for (const h of hinges) {
                if (anyRigid && !h.hasHinge) modelStore.toggleHinge(h.elementId, h.end);
                else if (!anyRigid && h.hasHinge) modelStore.toggleHinge(h.elementId, h.end);
              }
            });
            resultsStore.clear();
            uiStore.selectNode(nearNode.id);
            uiStore.toast(anyRigid ? t('viewport.nodeHinged') : t('viewport.hingesRemoved'), 'info');
          }
          // Stay in hinge mode to continue articulating other nodes
        } else {
          // Click on bar → split and add hinges at the split point
          const nearElem = findNearestElement(world.x, world.y, pickTol(PICK_PX.loose));
          if (nearElem) {
            const ni = getProjectedNode(nearElem.nodeI);
            const nj = getProjectedNode(nearElem.nodeJ);
            if (ni && nj && ((nj.x - ni.x) ** 2 + (nj.y - ni.y) ** 2) > 1e-10) {
              // (zero-length guard: a degenerate element would make t NaN)
              const edx = nj.x - ni.x;
              const edy = nj.y - ni.y;
              const lenSq = edx * edx + edy * edy;
              let tParam = ((world.x - ni.x) * edx + (world.y - ni.y) * edy) / lenSq;
              tParam = Math.max(0.05, Math.min(0.95, tParam));
              const result = modelStore.splitElementAtPoint(nearElem.id, tParam);
              if (result) {
                modelStore.toggleHinge(result.elemA, 'end');
                modelStore.toggleHinge(result.elemB, 'start');
                resultsStore.clear();
                uiStore.selectNode(result.nodeId);
                uiStore.toast(t('viewport.barSubdividedWithHinge'), 'info');
              }
            }
          }
        }
      } else {
        // Create node mode (default): this tool creates nodes and nothing else
        // (`resolveNodePlacement2D`). Right on a node it does nothing; on a member it splits
        // it there, carrying its loads along (`splitElementAtPoint`); anywhere else it places
        // a free node. What a click will do is shown under the pointer before it is made.
        const place = nodePlacementAt(world.x, world.y);
        if (place.kind === 'onMember') {
          const result = modelStore.splitElementAtPoint(place.elementId, place.t);
          if (result) {
            uiStore.toast(t('viewport.barSubdivided'), 'info');
            resultsStore.clear();
          }
        } else if (place.kind === 'free') {
          const p3d = to3D(uiStore.drawPlane2D, place.x, place.y, { x: 0, y: 0, z: 0 });
          modelStore.addNode(p3d.x, p3d.y, p3d.z || undefined);
        }
      }
    } else if (uiStore.currentTool === 'element') {
      /*
       * ── Members drawn point to point, nodes made on the way ───────────
       * Each click names an end: an existing node (0.5 m of the cursor), a
       * point ON an existing member (its midpoint, or wherever the cursor
       * lies on it), or a free point on the grid. A member used to need both
       * ends to be nodes already, so a structure had to be drawn twice —
       * nodes first, then members — and a click on a member's midpoint put a
       * node ON the bar without splitting it: the new member looked joined
       * and was not.
       *
       * Nothing is created until a member is: the first click only remembers
       * the point (Esc leaves no stray node), and the second makes whatever
       * nodes are missing — splitting a member where an end lands on one, as
       * the node tool does — and the member, as one undo step. In polyline
       * mode the chain then continues from the second end, until Esc or a
       * click on that end again; in single-line mode each member stands alone.
       */
      const end = memberEndAt(world.x, world.y, snapped.x, snapped.y);
      if (!pendingNode) {
        pendingNode = { x: end.x, y: end.y };
        if (end.nodeId !== undefined) uiStore.selectNode(end.nodeId);
      } else if (Math.hypot(end.x - pendingNode.x, end.y - pendingNode.y) <= 1e-6) {
        // The last point again: the chain is finished.
        pendingNode = null;
      } else {
        const from = pendingNode;
        let made: { i: number; j: number; id: number } | null = null;
        modelStore.batch(() => {
          const i = realizeMemberEnd(from.x, from.y);
          const j = realizeMemberEnd(end.x, end.y);
          if (i !== j) made = { i, j, id: modelStore.addElement(i, j, uiStore.elementCreateType) };
        });
        if (made) {
          const m = made as { i: number; j: number; id: number };
          resultsStore.clear();
          uiStore.selectNode(m.j);
          // Drawn over a member already there: ask whether to keep both or
          // remove the new one. Otherwise, whether to connect where it crosses.
          askAboutNewMember(m.id);
        }
        pendingNode = uiStore.memberChains ? { x: end.x, y: end.y } : null;
      }
      // The model or the start changed: what the cursor catches now.
      memberSnapPreview = memberEndAt(world.x, world.y, snapped.x, snapped.y);
    } else if (uiStore.currentTool === 'support') {
      // Support: find nearest existing node using raw world coords (not snapped,
      // to avoid grid-snapping moving the search point away from the actual node)
      const nearNode = findNearestNode(world.x, world.y, pickTol(PICK_PX.loose));
      if (nearNode) {
        if (uiStore.supportType === 'spring') {
          const springAngle = uiStore.supportAngle;
          const springIsGlobal = uiStore.supportIsGlobal;
          const springOpts: { angle?: number; isGlobal?: boolean } = {};
          if (springAngle !== 0) springOpts.angle = springIsGlobal ? planeGlobalAngle(springAngle) + 0 : springAngle;
          if (!springIsGlobal) springOpts.isGlobal = false;
          modelStore.addSupport(nearNode.id, 'spring', {
            kx: uiStore.springKx,
            ky: uiStore.springKy,
            kz: uiStore.springKz || undefined,
          }, (springOpts.angle !== undefined || springOpts.isGlobal !== undefined) ? springOpts : undefined);
          // Reset angle to 0 after placing
          uiStore.supportAngle = 0;
        } else if (uiStore.supportType === 'roller') {
          // Deduce actual roller type based on direction setting
          const rollerType = uiStore.supportDirection === 'x' ? 'rollerX' : 'rollerZ';
          const angle = uiStore.supportAngle;
          const isGlobal = uiStore.supportIsGlobal;
          const opts: { angle?: number; isGlobal?: boolean } = {};
          if (angle !== 0) opts.angle = isGlobal ? planeGlobalAngle(angle) + 0 : angle;
          if (!isGlobal) opts.isGlobal = false;
          const rollerId = modelStore.addSupport(nearNode.id, rollerType, undefined, (opts.angle !== undefined || opts.isGlobal !== undefined) ? opts : undefined);
          // Apply prescribed displacement di (always in restrained direction, stored as dx)
          if (uiStore.supportDx !== 0) {
            modelStore.updateSupport(rollerId, { dx: uiStore.supportDx });
          }
          // Reset angle to 0 after placing
          uiStore.supportAngle = 0;
        } else {
          // fixed or pinned
          const angle = uiStore.supportAngle;
          const opts: { angle?: number } = {};
          if (angle !== 0) opts.angle = planeGlobalAngle(angle) + 0;
          const supId = modelStore.addSupport(nearNode.id, uiStore.supportType as any, undefined, opts.angle !== undefined ? opts : undefined);
          // Apply prescribed displacements if any are non-zero
          const presc: Record<string, number> = {};
          if (uiStore.supportDx !== 0) presc.dx = twoD.fromX(uiStore.supportDx);
          if (uiStore.supportDy !== 0) presc.dz = twoD.fromZ(uiStore.supportDy);
          if (uiStore.supportDrz !== 0) presc.dry = twoD.fromRot(uiStore.supportDrz);
          if (Object.keys(presc).length > 0) {
            modelStore.updateSupport(supId, presc);
          }
          // Reset angle to 0 after placing
          uiStore.supportAngle = 0;
        }
      }
    } else if (uiStore.currentTool === 'load') {
      // Use raw world coords for hit-testing (not grid-snapped) so loads
      // can be placed on nodes/elements that are off-grid.
      // Always create new loads — selection only from select tool in 'loads' mode.

      const activeCaseId = uiStore.activeLoadCaseId;

      if (uiStore.loadType === 'nodal') {
        // Nodal: click node → NodalLoad; click bar → PointLoadOnElement
        const nearNode = findNearestNode(world.x, world.y, pickTol(PICK_PX.loose));
        if (nearNode) {
          const v = uiStore.loadValue;
          const dir = uiStore.nodalLoadDir;
          const fx = dir === 'fx' ? twoD.fromX(v) : 0;
          const fz = dir === 'fz' ? twoD.fromZ(v) : 0;
          const my = dir === 'my' ? twoD.fromRot(v) : 0;
          modelStore.addNodalLoad(nearNode.id, fx, fz, my, activeCaseId);
        } else {
          // No node nearby — try element for PointLoadOnElement
          const nearElem = findNearestElement(world.x, world.y, pickTol(PICK_PX.loose));
          if (nearElem) {
            const ni = getProjectedNode(nearElem.nodeI);
            const nj = getProjectedNode(nearElem.nodeJ);
            if (ni && nj) {
              const dx = nj.x - ni.x;
              const dy = nj.y - ni.y;
              const lenSq = dx * dx + dy * dy;
              let t = ((world.x - ni.x) * dx + (world.y - ni.y) * dy) / lenSq;
              t = Math.max(0.01, Math.min(0.99, t));
              const a = t * Math.sqrt(lenSq);

              const dir = uiStore.nodalLoadDir;
              const v = uiStore.loadValue;
              /*
               * A point load on a member is a force along a direction (p, with
               * its angle, in global or member axes) plus an optional axial
               * component (px). Fx in global axes is horizontal: the global
               * direction turned 90° from Z, so it stays horizontal on an
               * inclined member. Fi (member axes) is along the member. Fz/Fj is
               * the global vertical or the perpendicular; My is a couple, the
               * same in any axes.
               */
              if (dir === 'my') {
                modelStore.addPointLoadOnElement(nearElem.id, a, 0, { mz: twoD.fromRot(v) || undefined, caseId: activeCaseId });
              } else if (dir === 'fx' && !uiStore.loadIsGlobal) {
                modelStore.addPointLoadOnElement(nearElem.id, a, 0, { px: v || undefined, caseId: activeCaseId });
              } else {
                const typed = (dir === 'fx' ? 90 : 0) + uiStore.loadAngle;
                const angle = uiStore.loadIsGlobal ? planeGlobalAngle(typed) + 0 : typed;
                const p = !uiStore.loadIsGlobal ? v : planeGlobalValue(v);
                modelStore.addPointLoadOnElement(nearElem.id, a, p, {
                  angle: angle !== 0 ? angle : undefined, isGlobal: uiStore.loadIsGlobal ? true : undefined, caseId: activeCaseId,
                });
              }
            }
          }
        }
      } else if (uiStore.loadType === 'distributed') {
        const nearElem = findNearestElement(world.x, world.y, pickTol(PICK_PX.loose));
        if (nearElem) {
          const d = planeDistributedLoad(uiStore.loadValue, uiStore.loadValueJ, uiStore.loadAngle, uiStore.loadIsGlobal);
          const L = modelStore.getElementLength(nearElem.id);
          const st = toolStretch(uiStore.distLoadPartial, uiStore.distLoadFrom, uiStore.distLoadTo, L);
          if (st.ok) modelStore.addDistributedLoad(nearElem.id, d.qI, d.qJ, d.angle, d.isGlobal, activeCaseId, st.a, st.b);
          else uiStore.toast(t('float.distStretchRefused').replace('{id}', String(nearElem.id)).replace('{L}', fixedQuantity(L, 'length', 2, uiStore.unitSystem)), 'error');
        }
      } else if (uiStore.loadType === 'thermal') {
        const nearElem = findNearestElement(world.x, world.y, pickTol(PICK_PX.loose));
        if (nearElem) {
          modelStore.addThermalLoad(nearElem.id, uiStore.thermalDT, uiStore.thermalDTg, activeCaseId);
        }
      }
    } else if (uiStore.currentTool === 'influenceLine') {
      const tol = pickTol(PICK_PX.loose);
      pickInfluenceTarget(world, findNearestNode(world.x, world.y, tol)?.id, findNearestElement(world.x, world.y, tol)?.id, tol);
    } else if (uiStore.currentTool === 'select') {
      // Despiece inspection: while the free-body view is active, a click inspects
      // the converging actions (node) or both member ends (member) — without
      // disturbing the normal selection used when Despiece is off.
      if (resultsStore.diagramType === 'despiece') {
        const insN = findNearestNode(world.x, world.y, pickTol(PICK_PX.tight));
        if (insN) { uiStore.despieceInspect = { type: 'node', id: insN.id }; invalidate(); return; }
        const insE = findNearestElement(world.x, world.y, pickTol(PICK_PX.tight));
        uiStore.despieceInspect = insE ? { type: 'member', id: insE.id } : null;
        invalidate();
        return;
      }
      const sm = uiStore.selectMode;

      if (sm === 'stress') {
        const query = resultsStore.queryable2D;
        const dt = query?.diagram;
        if (query) {
          const nearElem = findNearestElement(world.x, world.y, pickTol(PICK_PX.tight));
          if (nearElem) {
            const ni = getProjectedNode(nearElem.nodeI);
            const nj = getProjectedNode(nearElem.nodeJ);
            if (ni && nj) {
              const edx = nj.x - ni.x;
              const edy = nj.y - ni.y;
              const lenSq = edx * edx + edy * edy;
              let t = ((world.x - ni.x) * edx + (world.y - ni.y) * edy) / lenSq;
              t = Math.max(0, Math.min(1, t));
              const wx = ni.x + t * edx;
              const wy = ni.y + t * edy;
              resultsStore.stressQuery = { elementId: nearElem.id, t, worldX: wx, worldY: wy };
              if (dt === 'moment' || dt === 'shear' || dt === 'axial') {
                const reading = readDiagram(dt, nearElem.id, t, diagramSource());
                if (reading) {
                  const { value, bounds } = reading;
                  if (value === null) {
                    resultsStore.stressQuery = null;
                    clickedQuery = null;
                    uiStore.toast(diagramExtremaNotice(), 'error');
                  } else {
                    clickedQuery = { elementId: nearElem.id, t, value, bounds, worldX: wx, worldY: wy, mode: uiStore.selectMode, diagram: dt };
                  }
                }
              }
            }
          } else {
            resultsStore.stressQuery = null;
            clickedQuery = null;
          }
        }
      } else if (uiStore.multiKindSelect && sm !== 'stress' && sm !== 'shells') {
        /*
         * Multi-kind: try each active kind and take the first that hits.
         *
         * Ordered by how precisely a click identifies the thing — a node is a
         * point, a member is a line, a support and a load are glyphs with a
         * wider tolerance — so the most specific answer wins when several sit
         * on the same spot, which at a joint they always do. A drag is where
         * multi-kind earns its keep; this ordering just keeps a single click
         * predictable rather than arbitrary.
         */
        pinDiagramReading(world.x, world.y);
        let hit = false;
        // Nodes and members: tested where the cursor is (the snapped point
        // only as a second chance for a node), and a click again on the same
        // spot steps to the next one under it — asked before the selection is
        // cleared, since stepping goes on only from what is still selected.
        const pick = cyclePick(pickTargets(world.x, world.y, snapped.x, snapped.y, {
          nodes: uiStore.selectsKind('nodes'), elements: uiStore.selectsKind('elements'),
        }), mx, my, e.detail);
        if (!e.shiftKey) {
          uiStore.clearSelection();
          uiStore.clearSelectedSupports();
          uiStore.clearSelectedLoads();
        }
        if (pick?.kind === 'node') { uiStore.selectNode(pick.id, true); hit = true; }
        else if (pick?.kind === 'element') { uiStore.selectElement(pick.id, true); hit = true; }
        if (!hit && uiStore.selectsKind('supports')) {
          const sup = findNearestSupport(world.x, world.y, pickTol(PICK_PX.loose));
          if (sup) { uiStore.selectSupport(sup.id, true); hit = true; }
        }
        if (!hit && uiStore.selectsKind('loads')) {
          const ld = findAllLoadsNear(world.x, world.y, pickTol(PICK_PX.loose));
          if (ld.length > 0) { uiStore.selectLoad(ld[0], true); hit = true; }
        }
        if (!hit) boxSelect = { startX: mx, startY: my, endX: mx, endY: my };
      } else if (sm === 'supports') {
        // ── Supports mode: click to select a support, drag to box select ──
        const nearSup = findNearestSupport(world.x, world.y, pickTol(PICK_PX.loose));
        if (nearSup) {
          uiStore.selectSupport(nearSup.id, e.shiftKey);
        } else {
          if (!e.shiftKey) uiStore.clearSelectedSupports();
          boxSelect = { startX: mx, startY: my, endX: mx, endY: my };
        }
      } else if (sm === 'loads') {
        // ── Loads mode: click to select a load with cycling for overlapping loads ──
        const allNear = findAllLoadsNear(world.x, world.y, pickTol(PICK_PX.loose));
        if (allNear.length > 0) {
          if (e.shiftKey) {
            // Shift: add next unselected to selection, or toggle first
            const first = allNear.find(id => !uiStore.selectedLoads.has(id)) ?? allNear[0];
            uiStore.selectLoad(first, true);
          } else if (allNear.length > 1 && uiStore.selectedLoads.size === 1 && uiStore.selectedLoads.has(allNear[0])) {
            // Click same spot with one already selected → cycle to next
            uiStore.selectLoad(allNear[1], false);
          } else {
            uiStore.selectLoad(allNear[0], false);
          }
        } else {
          if (!e.shiftKey) uiStore.clearSelectedLoads();
          boxSelect = { startX: mx, startY: my, endX: mx, endY: my };
        }
      } else if (sm === 'nodes') {
        /*
         * ── Nodes mode: select nodes, drag to box select ──
         *
         * Hit-tested where the CURSOR is, not where the grid would snap it.
         * Snapping exists to place things on round coordinates; using it to
         * ask "what is under the pointer" moves the question to somewhere
         * the reader is not pointing, and with a coarse grid the answer came
         * back empty — clicking exactly on a node in node-selection mode
         * selected nothing at all.
         *
         * The snapped point stays as a second chance, for a node that sits
         * on a grid intersection just outside the tolerance.
         */
        const pick = cyclePick(pickTargets(world.x, world.y, snapped.x, snapped.y, { nodes: true, elements: false }), mx, my, e.detail);
        if (pick) {
          uiStore.selectNode(pick.id, e.shiftKey);
        } else {
          if (!e.shiftKey) uiStore.clearSelection();
          boxSelect = { startX: mx, startY: my, endX: mx, endY: my };
        }
      } else {
        // ── Elements mode (default): select nodes/bars, drag, box select ──
        pinDiagramReading(world.x, world.y);

        /*
         * ── In "bars" mode, a click selects a BAR ────────────────────
         *
         * This branch tried a node first and took it if one was near, so
         * asking to select bars and clicking anywhere close to a joint
         * handed back a node instead. At a joint the two are always within a
         * few pixels of each other, which is most of the places anybody
         * clicks on a frame.
         *
         * The node lookup stays for the general fallthrough, where a click
         * means "whatever is here" and a node — a point — is the more
         * specific answer. It is skipped when the reader has said which kind
         * they want.
         *
         * Drag-to-reposition is not here and must not come back: users were
         * moving nodes while trying to inspect the model. That lives in the
         * Move panel's "mover nodos".
         */
        const wantsOnlyElements = sm === 'elements';
        const pick = cyclePick(pickTargets(world.x, world.y, snapped.x, snapped.y, { nodes: !wantsOnlyElements, elements: true }), mx, my, e.detail);
        if (pick?.kind === 'node') {
          uiStore.selectNode(pick.id, e.shiftKey);
        } else {
          if (pick) {
            uiStore.selectElement(pick.id, e.shiftKey);
            // Sync with DSM Matrix Explorer if wizard is open
            if (dsmStepsStore.isOpen) dsmStepsStore.selectElement(pick.id);
          } else {
            if (!e.shiftKey) uiStore.clearSelection();
            boxSelect = { startX: mx, startY: my, endX: mx, endY: my };
          }
        }
      }
    }
    invalidate();
  }

  function handleMouseMove(e: MouseEvent) {
    gizmoHover = uiStore.showAxes && overGizmo(e, axesHit2D);
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const world = uiStore.screenToWorld(mx, my);
    const snapped = uiStore.snapWorld(world.x, world.y);

    // For tools that benefit from midpoint snap, update world coords accordingly
    const toolNow = uiStore.currentTool;
    memberSnapPreview = toolNow === 'element' ? memberEndAt(world.x, world.y, snapped.x, snapped.y) : null;
    if (toolNow === 'element' || toolNow === 'node' || toolNow === 'load') {
      const ms = snapWithMidpoint(world.x, world.y);
      uiStore.setMouse(mx, my, ms.x, ms.y);
    } else {
      uiStore.setMouse(mx, my, snapped.x, snapped.y);
    }

    if (isPanning) {
      uiStore.panX += mx - panStartX;
      uiStore.panY += my - panStartY;
      panStartX = mx;
      panStartY = my;
      return;
    }

    if (placementStore.active) {
      if (placementStore.follow) placementHover(world.x, world.y);
      return;
    }

    // Block dragging in simplified 2D mode
    if (uiStore.simplified2DMode && draggedNodeId !== null) {
      draggedNodeId = null;
      dragSnap = null;
      dragStartWorld = null;
      return;
    }

    // Node dragging (multi-node support)
    if (draggedNodeId !== null && dragStartWorld) {
      const dx = snapped.x - dragStartWorld.x;
      const dy = snapped.y - dragStartWorld.y;

      if (uiStore.selectedNodes.size > 1 && uiStore.selectedNodes.has(draggedNodeId)) {
        // Move all selected nodes by delta (back-projected to 3D)
        for (const nodeId of uiStore.selectedNodes) {
          const node = modelStore.getNode(nodeId);
          if (node) {
            const projected = project2DNode(node);
            const moved = to3D(uiStore.drawPlane2D, projected.x + dx, projected.y + dy, node);
            modelStore.updateNode(nodeId, moved.x, moved.y, moved.z || undefined);
          }
        }
      } else {
        // One node: it catches other nodes and members as it goes (shown, and
        // asked about on release), or follows the grid.
        const orig = modelStore.getNode(draggedNodeId);
        dragSnap = dragEndAt(draggedNodeId, world.x, world.y, snapped.x, snapped.y);
        const to = dragSnap ?? snapped;
        const moved = to3D(uiStore.drawPlane2D, to.x, to.y, orig ?? { x: 0, y: 0, z: 0 });
        modelStore.updateNode(draggedNodeId, moved.x, moved.y, moved.z || undefined);
      }

      dragStartWorld = { x: snapped.x, y: snapped.y };
      dragMoved = true;
      resultsStore.clear();
    }

    // Box selection tracking
    if (boxSelect) {
      boxSelect.endX = mx;
      boxSelect.endY = my;
    }

    // Diagram hover: compute value at mouse projection on nearest element
    const query = resultsStore.queryable2D;
    if (query && !isPanning && draggedNodeId === null) {
      const dt = query.diagram;
      if (dt === 'moment' || dt === 'shear' || dt === 'axial' || dt === 'deformed' || dt === 'colorMap') {
        const nearElem = findNearestElement(world.x, world.y, pickTol(PICK_PX.loose));
        if (nearElem) {
          const ni = getProjectedNode(nearElem.nodeI);
          const nj = getProjectedNode(nearElem.nodeJ);
          if (ni && nj) {
            const edx = nj.x - ni.x;
            const edy = nj.y - ni.y;
            const lenSq = edx * edx + edy * edy;
            let t = ((world.x - ni.x) * edx + (world.y - ni.y) * edy) / lenSq;
            t = Math.max(0, Math.min(1, t));
            const wx = ni.x + t * edx;
            const wy = ni.y + t * edy;

            if (dt === 'moment' || dt === 'shear' || dt === 'axial') {
              const reading = readDiagram(dt, nearElem.id, t, diagramSource());
              if (reading) {
                diagramHover = { elementId: nearElem.id, t, value: reading.value, bounds: reading.bounds, range: dt, worldX: wx, worldY: wy, diagram: dt };
              } else {
                diagramHover = null;
              }
            } else if (dt === 'deformed') {
              // Compute displacement using Hermite cubic interpolation (same as drawDeformed)
              // Linear interpolation gives wrong values when both end nodes have zero displacement
              // (e.g. simply supported beam: uy=0 at both ends, but deflects at midspan)
              const di = resultsStore.getDisplacement(nearElem.nodeI);
              const dj = resultsStore.getDisplacement(nearElem.nodeJ);
              const ef = resultsStore.getElementForces(nearElem.id);
              if (di && dj && ef && ni && nj) {
                // Get EI for particular solution
                const elem = modelStore.elements.get(nearElem.id);
                let EI: number | undefined;
                if (elem) {
                  const mat = modelStore.materials.get(elem.materialId);
                  const sec = modelStore.sections.get(elem.sectionId);
                  if (mat && sec) EI = mat.e * 1000 * effectiveBendingInertia(sec); // kN·m²
                }
                // A truss member stays straight between its nodes (see draw-deformed.ts).
                const truss = elem?.type === 'truss';
                const recovery = solverBendingForces2D(ef, nj.x - ni.x, nj.y - ni.y);
                const disp = computeDisplacementAt(
                  t,
                  ni.x, ni.y, nj.x, nj.y,
                  di.ux, di.uz ?? di.uy, di.ry ?? di.rz,
                  dj.ux, dj.uz ?? dj.uy, dj.ry ?? dj.rz,
                  ef.length,
                  truss || ef.hingeStart, truss || ef.hingeEnd,
                  truss ? undefined : EI, truss ? 0 : recovery.qI, truss ? 0 : recovery.qJ,
                  truss ? [] : recovery.pointLoads, truss ? [] : recovery.distributedLoads,
                );
                const ux = disp.ux * 1000; // mm
                const uz = get2DDisplayDisplacementVertical(disp) * 1000; // mm
                const ry = disp.ry;
                const totalDisp = Math.sqrt(ux * ux + uz * uz);
                diagramHover = {
                  elementId: nearElem.id, t, value: totalDisp, worldX: wx, worldY: wy, diagram: dt,
                  lines: [
                    `${TWO_D_DISPLACEMENT_LABELS.horizontal}: ${displacementText(resultComponents(axesStore.frame, query.results).plane(ux, 'x') / 1000, 3, uiStore.unitSystem)}`,
                    `${TWO_D_DISPLACEMENT_LABELS.vertical}: ${displacementText(resultComponents(axesStore.frame, query.results).plane(uz, 'z') / 1000, 3, uiStore.unitSystem)}`,
                    `${TWO_D_DISPLACEMENT_LABELS.rotation}: ${resultComponents(axesStore.frame, query.results).plane(ry, 'rot').toFixed(4)} rad`,
                  ],
                };
              } else {
                diagramHover = null;
              }
            } else if (dt === 'colorMap') {
              const cmKind = resultsStore.colorMapKind;
              const force: DiagramKind | null = cmKind === 'moment' || cmKind === 'momentY' || cmKind === 'momentZ' ? 'moment'
                : cmKind === 'shear' || cmKind === 'shearY' || cmKind === 'shearZ' ? 'shear'
                : cmKind === 'axial' ? 'axial' : null;
              if (force) {
                const reading = readDiagram(force, nearElem.id, t, diagramSource());
                diagramHover = reading
                  ? { elementId: nearElem.id, t, value: reading.value, bounds: reading.bounds, range: force, worldX: wx, worldY: wy, label: force === 'moment' ? 'M' : force === 'shear' ? 'V' : 'N', qty: force === 'moment' ? 'moment' : 'force', diagram: dt }
                  : null;
              } else if (resultsStore.getElementForces(nearElem.id)) {
                const ef = resultsStore.loadStateForces(nearElem.id);
                const elem = modelStore.elements.get(nearElem.id);
                const sec = elem ? modelStore.sections.get(elem.sectionId) : undefined;
                const mat = elem ? modelStore.materials.get(elem.materialId) : undefined;
                const st = ef && sec && mat ? computeElementStress(ef, sec, mat) : null;
                const noOutline = st?.sigmaStart === null && cmKind !== 'tauMax';
                const value = !ef || noOutline ? null : !st ? NaN
                  : cmKind === 'stressRatio' ? (st.ratio ?? NaN)
                  : cmKind === 'vonMises' ? Math.max(st.vonMisesStart ?? 0, st.vonMisesEnd ?? 0)
                  : cmKind === 'sigmaMax' ? Math.max(Math.abs(st.sigmaStart ?? 0), Math.abs(st.sigmaEnd ?? 0))
                  : Math.max(Math.abs(st.tauStart ?? 0), Math.abs(st.tauEnd ?? 0));
                const label = cmKind === 'stressRatio' ? 'σ/fy' : cmKind === 'vonMises' ? 'σvM' : cmKind === 'sigmaMax' ? 'σ' : 'τ';
                diagramHover = { elementId: nearElem.id, t, value, worldX: wx, worldY: wy, label, qty: cmKind === 'stressRatio' ? null : 'stress', diagram: dt, ...(!ef ? { notice: envelopeStressNotice() } : noOutline ? { notice: noOutlineNotice() } : {}) };
              } else {
                diagramHover = null;
              }
            }
          } else {
            diagramHover = null;
          }
        } else {
          diagramHover = null;
        }
      } else {
        diagramHover = null;
      }
    } else {
      diagramHover = null;
    }
    // Trigger redraw for cursor tracking, snap visualization, hover tooltips
    invalidate();
  }

  /** The placement target: a node under the pointer, else the snapped point on the plane. */
  function placementHover(wx: number, wy: number) {
    const s = snapWithMidpoint(wx, wy);
    const tol = 1e-9 + 1 / Math.max(uiStore.zoom, 1e-9);
    let nodeId: number | null = null;
    for (const n of getPickableProjectedNodes().values()) {
      if (Math.abs(n.x - s.x) <= tol && Math.abs(n.y - s.y) <= tol) { nodeId = n.id; break; }
    }
    const node = nodeId !== null ? modelStore.nodes.get(nodeId) : undefined;
    if (node) { placementStore.setTarget([node.x, node.y, node.z ?? 0], `${t('placement.node')} ${node.id}`, true); return; }
    const p = to3D(uiStore.drawPlane2D, s.x, s.y, { x: 0, y: 0, z: 0 });
    placementStore.setTarget([p.x, p.y, p.z]);
  }

  function handleMouseUp(e?: MouseEvent) {
    isPanning = false;
    if (e) {
      const onGizmo = releaseOnGizmo(e, axesHit2D);
      if (onGizmo === 'click') { axesStore.pickerOpen = true; return; }
      if (onGizmo === 'drag') return;
    }

    if (placementDown) {
      const down = placementDown;
      placementDown = null;
      if (!placementStore.active || !e) return;
      const rect = canvas.getBoundingClientRect();
      const moved = Math.hypot(e.clientX - rect.left - down.x, e.clientY - rect.top - down.y);
      if (moved < 5 && placementStore.follow) {
        const w = uiStore.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
        placementHover(w.x, w.y);
        placementStore.commit(e.shiftKey);
      }
      return;
    }

    if (draggedNodeId !== null) {
      if (!dragMoved) {
        historyStore.undo();
      } else if (uiStore.selectedNodes.size <= 1) {
        // A single node dropped: on another node, or on members, it asks.
        askToConnectNode(draggedNodeId);
      }
      draggedNodeId = null;
      dragSnap = null;
      dragMoved = false;
      dragStartWorld = null;
    }

    // Finalize box selection (AutoCAD-style: Window vs Crossing)
    if (boxSelect) {
      const { rect, isWindow } = normaliseDrag(
        boxSelect.startX, boxSelect.startY, boxSelect.endX, boxSelect.endY,
      );

      // Only count as box select if dragged at least a few pixels
      if (rect.x2 - rect.x1 > 3 || rect.y2 - rect.y1 > 3) {
        /*
         * What the rectangle takes is decided in `box-select.ts`, per entity
         * and per gesture, and filtered by the active mode.
         *
         * Supports, Loads and Nodes never reached this point at all: only the
         * Elements branch started the drag, so in the other three modes a
         * marquee did not even appear. The gathering is filtered by mode for
         * the same reason 3D filters it — what is highlighted has to be what
         * a Delete would remove.
         */
        const picked = boxSelectTargets({
          rect,
          isWindow,
          /*
           * Every kind the user asked for. `stress` is not a kind of thing to
           * select — it is a query about one point — so a marquee armed in
           * that mode falls back to elements rather than selecting nothing.
           */
          kinds: uiStore.selectMode === 'stress'
            ? (['elements'] as BoxSelectMode[])
            // `SelectMode` is wider than `BoxSelectMode` (it adds 'shells' and
            // 'stress'), so narrow with a type predicate rather than a cast.
            : [...uiStore.selectKinds].filter(
                (k): k is BoxSelectMode => k !== 'shells' && k !== 'stress',
              ),
          toScreen: (p) => uiStore.worldToScreen(p.x, p.y),
          // Only what is drawn: nothing hidden, no support or load whose layer is off.
          model: ((reach) => ({
            nodes: [...reach.nodes.values()].map((n) => {
              const p = project2DNode(n);
              return { id: n.id, x: p.x, y: p.y };
            }),
            elements: reach.elements.values(),
            supports: reach.supports.values(),
            loads: reach.loads as never,
            getNode: (id: number) => {
              const n = modelStore.getNode(id);
              return n ? project2DNode(n) : undefined;
            },
            getElement: (id: number) => modelStore.elements.get(id),
          }))(pickable()),
        });

        if (picked.nodes.size > 0 || picked.elements.size > 0) {
          uiStore.setSelection(
            new Set([...uiStore.selectedNodes, ...picked.nodes]),
            new Set([...uiStore.selectedElements, ...picked.elements]),
            true,
          );
        }
        if (picked.supports.size > 0) {
          uiStore.selectedSupports = new Set([...uiStore.selectedSupports, ...picked.supports]);
        }
        if (picked.loads.size > 0) {
          uiStore.selectedLoads = new Set([...uiStore.selectedLoads, ...picked.loads]);
        }
      }
      boxSelect = null;
    }
    invalidate();
  }

  function handleDblClick(e: MouseEvent) {
    if (uiStore.currentTool !== 'select') return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const world = uiStore.screenToWorld(mx, my);
    const snapped = uiStore.snapWorld(world.x, world.y);

    // A node or member the clicks on this spot stepped to (see pick-cycle) is
    // what is lit, and what the editor opens; otherwise the most specific thing here.
    const picked = pickCycle.steppedTo(mx, my);
    if (picked?.kind === 'node' || picked?.kind === 'element') {
      if (picked.kind === 'node') uiStore.editingNodeId = picked.id;
      else uiStore.editingElementId = picked.id;
      uiStore.editScreenPos = { x: e.clientX, y: e.clientY };
      return;
    }

    /*
     * At the cursor, not at the snapped point. Snapping exists to PLACE
     * things on round coordinates; asking it what is under the pointer moves
     * the question somewhere the reader is not pointing. With a coarse grid
     * a double-click straight on a node found nothing and fell through to
     * the member underneath — so the bar editor opened for a node.
     */
    const nearNode = findNearestNode(world.x, world.y, pickTol(PICK_PX.tight))
      ?? findNearestNode(snapped.x, snapped.y, pickTol(PICK_PX.tight));
    if (nearNode) {
      uiStore.editingNodeId = nearNode.id;
      uiStore.editScreenPos = { x: e.clientX, y: e.clientY };
      return;
    }

    const nearElem = findNearestElement(world.x, world.y, pickTol(PICK_PX.tight));
    if (nearElem) {
      uiStore.editingElementId = nearElem.id;
      uiStore.editScreenPos = { x: e.clientX, y: e.clientY };
    }
  }

  function getCursor(): string {
    if (gizmoHover) return 'pointer';
    switch (uiStore.currentTool) {
      case 'pan': return isPanning ? 'grabbing' : 'grab';
      case 'select':
        if (draggedNodeId !== null) return 'grabbing';
        if (uiStore.selectMode === 'stress') return 'crosshair';
        return 'default';
      case 'moveNodes': return draggedNodeId !== null ? 'grabbing' : 'move';
      case 'node': return uiStore.nodeMode === 'hinge' ? 'pointer' : 'cell';
      case 'element': return 'crosshair';
      case 'support': return 'crosshair';
      case 'load': return 'crosshair';
      case 'influenceLine': return 'crosshair';
      default: return 'default';
    }
  }

  function handleContextMenu(e: MouseEvent) {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const world = uiStore.screenToWorld(mx, my);

    const nearNode = findNearestNode(world.x, world.y, pickTol(PICK_PX.tight));
    const nearElem = nearNode ? null : findNearestElement(world.x, world.y, pickTol(PICK_PX.tight));

    uiStore.contextMenu = {
      x: e.clientX,
      y: e.clientY,
      nodeId: nearNode?.id,
      elementId: nearElem?.id,
    };
  }

  // ===== Touch event handlers (mobile) =====
  let touchState: {
    startTouches: Array<{ x: number; y: number }>;
    lastDist: number;
    lastCenter: { x: number; y: number };
    isPinch: boolean;
    longPressTimer: ReturnType<typeof setTimeout> | null;
    moved: boolean;
    /** The member tool places a point where the finger LIFTS, not where it lands (see handleTouchStart). */
    placeOnLift?: boolean;
    lastTouch?: { x: number; y: number };
  } | null = null;
  /** The last pointer was a finger: labels go higher, clear of it. */
  let touchInput = false;

  /**
   * The canvas's touchstart and touchmove listeners, attached non-passive.
   *
   * Both handlers call `preventDefault()`, so a finger on the model neither
   * scrolls the page nor turns into a synthetic mouse click on top of the one
   * the handlers already send. Svelte 5 attaches `ontouchstart` and
   * `ontouchmove` as passive listeners, and on a passive listener the call is
   * ignored: every tap logged "Unable to preventDefault inside passive event
   * listener". The handlers are the same ones; only the listener options differ.
   */
  function nonPassiveTouch(node: HTMLCanvasElement) {
    const start = (e: TouchEvent) => handleTouchStart(e);
    const move = (e: TouchEvent) => handleTouchMove(e);
    node.addEventListener('touchstart', start, { passive: false });
    node.addEventListener('touchmove', move, { passive: false });
    return {
      destroy() {
        node.removeEventListener('touchstart', start);
        node.removeEventListener('touchmove', move);
      },
    };
  }

  function handleTouchStart(e: TouchEvent) {
    e.preventDefault();
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const touches = Array.from(e.touches).map(t => ({
      x: t.clientX - rect.left,
      y: t.clientY - rect.top,
    }));

    touchInput = true;
    if (touches.length === 1 && (uiStore.currentTool === 'element' || placementStore.active)) {
      /*
       * The member tool on a finger: pressing shows where the point would go
       * (the snap, the ghost and its dimensions), sliding moves it, lifting
       * places it. Placing on the press gave no chance to see the snap, and
       * the finger hides what is under it. No long press here: holding still
       * to read the snap is the gesture, not a request for a menu.
       */
      touchState = {
        startTouches: touches, lastDist: 0, lastCenter: touches[0], isPinch: false,
        longPressTimer: null, moved: false, placeOnLift: true, lastTouch: touches[0],
      };
      handleMouseMove({ clientX: touches[0].x + rect.left, clientY: touches[0].y + rect.top, button: 0, shiftKey: false, preventDefault: () => {} } as MouseEvent);
      return;
    }
    if (touches.length === 1) {
      // Single touch — treat as mousedown + setup long-press
      touchState = {
        startTouches: touches,
        lastDist: 0,
        lastCenter: touches[0],
        isPinch: false,
        longPressTimer: null,
        moved: false,
      };
      touchState.longPressTimer = setTimeout(() => {
        // Long press → context menu
        if (touchState && !touchState.moved) {
          const world = uiStore.screenToWorld(touches[0].x, touches[0].y);
          const nearNode = findNearestNode(world.x, world.y, pickTol(PICK_PX.loose));
          const nearElem = nearNode ? null : findNearestElement(world.x, world.y, pickTol(PICK_PX.loose));
          uiStore.contextMenu = {
            x: touches[0].x + rect.left,
            y: touches[0].y + rect.top,
            nodeId: nearNode?.id,
            elementId: nearElem?.id,
          };
        }
      }, 500);

      // Dispatch as mousedown
      const synth = {
        clientX: touches[0].x + rect.left,
        clientY: touches[0].y + rect.top,
        button: 0,
        shiftKey: false,
        preventDefault: () => {},
      } as MouseEvent;
      handleMouseDown(synth);
    } else if (touches.length === 2) {
      // Two fingers — pinch/pan
      cancelLongPress();
      const dist = Math.hypot(touches[1].x - touches[0].x, touches[1].y - touches[0].y);
      const center = {
        x: (touches[0].x + touches[1].x) / 2,
        y: (touches[0].y + touches[1].y) / 2,
      };
      touchState = {
        startTouches: touches,
        lastDist: dist,
        lastCenter: center,
        isPinch: true,
        longPressTimer: null,
        moved: false,
      };
      // Cancel any ongoing single-touch interaction
      isPanning = false;
      draggedNodeId = null;
      dragSnap = null;
      boxSelect = null;
    }
  }

  function handleTouchMove(e: TouchEvent) {
    e.preventDefault();
    if (!touchState || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const touches = Array.from(e.touches).map(t => ({
      x: t.clientX - rect.left,
      y: t.clientY - rect.top,
    }));

    touchState.moved = true;
    cancelLongPress();

    if (touches.length === 1 && !touchState.isPinch) {
      touchState.lastTouch = touches[0];
      // Single finger drag → mousemove
      const synth = {
        clientX: touches[0].x + rect.left,
        clientY: touches[0].y + rect.top,
        button: 0,
        shiftKey: false,
        buttons: 1,
        preventDefault: () => {},
      } as MouseEvent;
      handleMouseMove(synth);
    } else if (touches.length === 2 && touchState.isPinch) {
      // Pinch-to-zoom + two-finger pan
      const dist = Math.hypot(touches[1].x - touches[0].x, touches[1].y - touches[0].y);
      const center = {
        x: (touches[0].x + touches[1].x) / 2,
        y: (touches[0].y + touches[1].y) / 2,
      };

      // Zoom
      if (touchState.lastDist > 0) {
        const scale = dist / touchState.lastDist;
        const worldBefore = uiStore.screenToWorld(center.x, center.y);
        uiStore.zoom *= scale;
        const worldAfter = uiStore.screenToWorld(center.x, center.y);
        uiStore.panX += (worldAfter.x - worldBefore.x) * uiStore.zoom;
        uiStore.panY -= (worldAfter.y - worldBefore.y) * uiStore.zoom;
      }

      // Pan
      uiStore.panX += center.x - touchState.lastCenter.x;
      uiStore.panY += center.y - touchState.lastCenter.y;

      touchState.lastDist = dist;
      touchState.lastCenter = center;
      invalidate();
    }
  }

  function handleTouchEnd(e: TouchEvent) {
    e.preventDefault();
    cancelLongPress();
    if (touchState?.placeOnLift && !touchState.isPinch && e.touches.length === 0 && touchState.lastTouch && canvas) {
      // The member tool, or a placement: the point goes where the finger lifted.
      const rect = canvas.getBoundingClientRect();
      const at = touchState.lastTouch;
      if (placementStore.active) {
        const w = uiStore.screenToWorld(at.x, at.y);
        placementHover(w.x, w.y);
        placementStore.commit(false);
        touchState = null;
        return;
      }
      handleMouseDown({ clientX: at.x + rect.left, clientY: at.y + rect.top, button: 0, shiftKey: false, preventDefault: () => {} } as MouseEvent);
      handleMouseUp();
      touchState = null;
      return;
    }
    if (touchState && !touchState.isPinch && e.touches.length === 0) {
      handleMouseUp();
    }
    if (e.touches.length === 0) {
      touchState = null;
    }
  }

  function cancelLongPress() {
    if (touchState?.longPressTimer) {
      clearTimeout(touchState.longPressTimer);
      touchState.longPressTimer = null;
    }
  }

  function handleWheel(e: WheelEvent) {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    const worldBefore = uiStore.screenToWorld(mx, my);
    uiStore.zoom *= e.deltaY < 0 ? 1.1 : 0.9;
    const worldAfter = uiStore.screenToWorld(mx, my);

    uiStore.panX += (worldAfter.x - worldBefore.x) * uiStore.zoom;
    uiStore.panY -= (worldAfter.y - worldBefore.y) * uiStore.zoom;
    invalidate();
  }

  function drawTooltip(sx: number, sy: number, lines: string[]) {
    if (!ctx) return;
    _drawTooltip(ctx, sx, sy, lines, width, height);
  }

  // Click tolerances, in screen pixels (lib/viewport/pick-tolerance), in metres at this zoom.
  function pickTol(px: number): number { return pickTolAt(uiStore.zoom, px); }

  /*
   * What a pointer can reach: what is drawn (lib/viewport/pick-visibility).
   * Every picking path below takes its nodes, members, supports and loads from
   * here, so nothing hidden or turned off is clicked, hovered, dragged,
   * loaded, edited or taken by a marquee.
   */
  function pickable() {
    return pickable2D(
      { nodes: modelStore.nodes, elements: modelStore.elements, supports: modelStore.supports, loads: modelStore.model.loads },
      {
        anyHidden: viewVisibility.active,
        isNodeHidden: (id) => viewVisibility.isNodeHidden(id),
        isElementHidden: (id) => viewVisibility.isElementHidden(id),
        isLoadHidden: (d) => isLoadHidden(d),
        showSupports: uiStore.showSupports,
        loadsDrawn: loadsDrawn2D(uiStore.showLoads, uiStore.hideLoadsWithDiagram, !!(resultsStore.results && resultsStore.diagramType !== 'none')),
      },
    );
  }

  // A click again on the same spot steps to the next thing under the pointer,
  // while what the last click took is still selected.
  const pickCycle = createPickCycle({
    isSelected: (p) => p.kind === 'node' ? uiStore.selectedNodes.has(p.id)
      : p.kind === 'element' ? uiStore.selectedElements.has(p.id) : uiStore.selectedLoads.has(p.id),
  });
  function cyclePick(targets: PickTarget[], mx: number, my: number, clickCount = 1): PickTarget | null {
    return pickCycle.pick(targets, mx, my, (at, of) => {
      uiStore.toast(t('select.cycled').replace('{i}', String(at)).replace('{n}', String(of)), 'info');
    }, clickCount);
  }
  /** What a click at this point could mean, the most specific first. */
  function pickTargets(wx: number, wy: number, sx: number, sy: number, kinds: { nodes: boolean; elements: boolean }): PickTarget[] {
    const out: PickTarget[] = [];
    const reach = pickable();
    if (kinds.nodes) {
      const near = _findNodesNear(wx, wy, pickTol(PICK_PX.tight), reach.nodes);
      // A node on a grid point just outside the tolerance still counts, as before.
      const ids = near.length ? near : _findNodesNear(sx, sy, pickTol(PICK_PX.tight), reach.nodes).slice(0, 1);
      for (const id of ids) out.push({ kind: 'node', id });
    }
    if (kinds.elements) {
      for (const id of _findElementsNear(wx, wy, pickTol(PICK_PX.tight), reach.elements, getProjectedNodes())) {
        out.push({ kind: 'element', id });
      }
    }
    return out;
  }

  // ── Thin wrappers that delegate to spatial-queries.ts, passing what can be picked ──

  function findNearestNode(x: number, y: number, maxDist: number) {
    const nodes = pickable().nodes;
    const drawn = new Map([...nodes].map(([id, node]) => [id, { ...node, ...project2DNode(node) }]));
    const hit = _findNearestNode(x, y, maxDist, drawn);
    return hit ? nodes.get(hit.id) ?? null : null;
  }

  /** The projected nodes a snap can catch: those drawn. */
  function getPickableProjectedNodes(): Map<number, { id: number; x: number; y: number }> {
    const all = getProjectedNodes();
    if (!viewVisibility.active) return all;
    for (const id of all.keys()) if (viewVisibility.isNodeHidden(id)) all.delete(id);
    return all;
  }

  /** Build a projected node map for hit testing / picking in the current 2D plane. */
  function getProjectedNodes(): Map<number, { id: number; x: number; y: number }> {
    const map = new Map<number, { id: number; x: number; y: number }>();
    for (const node of modelStore.nodes.values()) {
      map.set(node.id, project2DNode(node));
    }
    return map;
  }

  function findNearestElement(x: number, y: number, maxDist: number) {
    return _findNearestElement(x, y, maxDist, pickable().elements, getProjectedNodes());
  }

  function findNearestSupport(x: number, y: number, maxDist: number) {
    // Supports turned off or hidden are not drawn, so they are not clicked either.
    return _findNearestSupport(x, y, maxDist, pickable().supports, getProjectedNodes());
  }

  /**
   * Where a member-tool click puts an end, and what it catches there (see
   * lib/viewport/member-snap): a node, a crossing, a midpoint, the
   * perpendicular foot from the start, a point on a member, the start's
   * horizontal or vertical, or the grid. Nothing in the model changes.
   */
  function memberEndAt(wx: number, wy: number, sx: number, sy: number): MemberSnap {
    // Only what is drawn is caught.
    const nodes = getPickableProjectedNodes();
    const members: SnapMember[] = [];
    for (const e of pickable().elements.values()) {
      const a = nodes.get(e.nodeI), b = nodes.get(e.nodeJ);
      if (a && b) members.push({ id: e.id, a, b });
    }
    const px = (n: number) => n / Math.max(uiStore.zoom, 1e-9);
    return resolveMemberSnap({
      cursor: { x: wx, y: wy },
      grid: uiStore.snapToGrid && uiStore.showGrid ? { x: sx, y: sy } : null,
      start: pendingNode,
      nodes: nodes.values(),
      members,
      tol: { node: px(MEMBER_SNAP_PX.node), point: px(MEMBER_SNAP_PX.point), member: px(MEMBER_SNAP_PX.member), align: px(MEMBER_SNAP_PX.align) },
    });
  }

  /**
   * Where a dragged node goes when it catches something: another node or a
   * point on a member, not counting the node itself and its own members.
   * Null when it catches nothing, so it follows the grid.
   */
  function dragEndAt(nodeId: number, wx: number, wy: number, sx: number, sy: number): MemberSnap | null {
    const all = getPickableProjectedNodes();
    const members: SnapMember[] = [];
    for (const e of pickable().elements.values()) {
      if (e.nodeI === nodeId || e.nodeJ === nodeId) continue;
      const a = all.get(e.nodeI), b = all.get(e.nodeJ);
      if (a && b) members.push({ id: e.id, a, b });
    }
    all.delete(nodeId);
    const px = (n: number) => n / Math.max(uiStore.zoom, 1e-9);
    const snap = resolveMemberSnap({
      cursor: { x: wx, y: wy },
      grid: uiStore.snapToGrid && uiStore.showGrid ? { x: sx, y: sy } : null,
      start: null,
      nodes: all.values(),
      members,
      tol: { node: px(MEMBER_SNAP_PX.node), point: px(MEMBER_SNAP_PX.point), member: px(MEMBER_SNAP_PX.member), align: 0 },
    });
    return snap.kind === 'node' || snap.kind === 'midpoint' || snap.kind === 'intersection' || snap.kind === 'onMember' ? snap : null;
  }

  /**
   * The node at a member end, made if missing: the node already there, else
   * the node that splitting each member through the point makes (one member,
   * or two at a crossing; auto-split, as the node tool does), else a new
   * node. Re-read from the model at the moment it is made, so a split made
   * for one end cannot leave the other pointing at a member that no longer
   * exists.
   */
  function realizeMemberEnd(x: number, y: number): number {
    // A node exactly here, hidden or not: welding to it beats a coincident twin.
    const there = _findNearestNode(x, y, 1e-6, modelStore.nodes);
    if (there) return there.id;
    if (uiStore.autoSplitOnNodePlace) {
      const through: Array<{ id: number; t: number }> = [];
      for (const bar of modelStore.elements.values()) {
        const ni = getProjectedNode(bar.nodeI), nj = getProjectedNode(bar.nodeJ);
        if (!ni || !nj) continue;
        const dx = nj.x - ni.x, dy = nj.y - ni.y, lenSq = dx * dx + dy * dy;
        if (lenSq < 1e-10) continue;
        const t = ((x - ni.x) * dx + (y - ni.y) * dy) / lenSq;
        const off = Math.hypot(ni.x + t * dx - x, ni.y + t * dy - y);
        if (t > 1e-6 && t < 1 - 1e-6 && off < 1e-6 * Math.max(1, Math.sqrt(lenSq))) through.push({ id: bar.id, t });
      }
      // The first split makes the node; the next ones reuse it (within 1 cm).
      let made: number | null = null;
      for (const { id, t } of through) {
        const r = modelStore.splitElementAtPoint(id, t);
        if (r && made === null) made = r.nodeId;
      }
      if (made !== null) return made;
    }
    const p3d = to3D(uiStore.drawPlane2D, x, y, { x: 0, y: 0, z: 0 });
    return modelStore.addNode(p3d.x, p3d.y, p3d.z || undefined);
  }

  function findNearestMidpoint(x: number, y: number, maxDist: number) {
    return _findNearestMidpoint(x, y, maxDist, pickable().elements, getProjectedNodes());
  }

  /** The node tool's snap: a drawn node, a drawn member's midpoint, the grid; reaches in pixels. */
  /** Where a node-tool click at (wx, wy) would put its node (`resolveNodePlacement2D`). */
  function nodePlacementAt(wx: number, wy: number): NodePlacement {
    const snapped = uiStore.snapWorld(wx, wy);
    const nodes = getProjectedNodes();
    return resolveNodePlacement2D({
      cursor: { x: wx, y: wy },
      snapped: uiStore.snapToGrid ? snapped : { x: wx, y: wy },
      pxPerM: uiStore.zoom,
      nodes: [...nodes.values()],
      members: [...pickable().elements.values()],
      nodeAt: (id) => nodes.get(id),
      split: uiStore.autoSplitOnNodePlace,
    });
  }

  /**
   * What a node-tool click would do, drawn under the pointer: a mark on the member it would split
   * (the member lit), a ring on the node already there, or the free node to be.
   */
  function drawNodePlacementPreview(): void {
    if (!ctx || touchInput) return;
    // The raw pointer: `worldX/Y` are already pulled onto nearby nodes for the other tools.
    const raw = uiStore.screenToWorld(uiStore.mouseX, uiStore.mouseY);
    const place = nodePlacementAt(raw.x, raw.y);
    const s = uiStore.worldToScreen(place.x, place.y);
    const accent = canvasTheme().accent;
    ctx.save();
    ctx.font = '11px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    if (place.kind === 'onMember') {
      const el = modelStore.elements.get(place.elementId);
      const ni = el && getProjectedNode(el.nodeI), nj = el && getProjectedNode(el.nodeJ);
      if (ni && nj) {
        const a = uiStore.worldToScreen(ni.x, ni.y), b = uiStore.worldToScreen(nj.x, nj.y);
        ctx.strokeStyle = accent; ctx.globalAlpha = 0.45; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = canvasTheme().surface; ctx.strokeStyle = accent; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(s.x, s.y, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s.x - 3, s.y); ctx.lineTo(s.x + 3, s.y); ctx.moveTo(s.x, s.y - 3); ctx.lineTo(s.x, s.y + 3); ctx.stroke();
      ctx.fillStyle = accent;
      ctx.fillText(t(place.midpoint ? 'viewport.nodeSplitsMid' : 'viewport.nodeSplits').replace('{id}', String(place.elementId)), s.x + 12, s.y - 12);
    } else if (place.kind === 'onNode') {
      ctx.strokeStyle = canvasTheme().amber; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.arc(s.x, s.y, 11, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = canvasTheme().amber;
      ctx.fillText(t('viewport.nodeAlreadyThere'), s.x + 14, s.y - 12);
    } else {
      ctx.strokeStyle = accent; ctx.lineWidth = 1.5; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.arc(s.x, s.y, 5, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * The load tool set to a stretch: on the member under the pointer, the part the load would
   * cover and its node I, where "from" and "to" are measured; in amber when it does not fit.
   */
  function drawStretchPreview(): void {
    if (!ctx || touchInput) return;
    const raw = uiStore.screenToWorld(uiStore.mouseX, uiStore.mouseY);
    const el = findNearestElement(raw.x, raw.y, pickTol(PICK_PX.loose));
    const ni = el && getProjectedNode(el.nodeI), nj = el && getProjectedNode(el.nodeJ);
    if (!el || !ni || !nj) return;
    const L = modelStore.getElementLength(el.id);
    const st = toolStretch(true, uiStore.distLoadFrom, uiStore.distLoadTo, L);
    const A = uiStore.worldToScreen(ni.x, ni.y), B = uiStore.worldToScreen(nj.x, nj.y);
    const at = (s: number) => ({ x: A.x + (B.x - A.x) * s / L, y: A.y + (B.y - A.y) * s / L });
    const colour = st.ok ? canvasTheme().accent : canvasTheme().amber;
    ctx.save();
    ctx.strokeStyle = colour; ctx.lineCap = 'round';
    if (st.ok) {
      const p = at(st.a ?? 0), q = at(st.b ?? L);
      ctx.globalAlpha = 0.5; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
      ctx.globalAlpha = 1; ctx.lineWidth = 2;
      for (const e of [p, q]) { ctx.beginPath(); ctx.arc(e.x, e.y, 3.5, 0, Math.PI * 2); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = colour; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // "I" set off the member, on the far side of its node from J.
    const ux = (A.x - B.x), uy = (A.y - B.y), n = Math.hypot(ux, uy) || 1;
    ctx.fillText('I', A.x + ux / n * 14 + uy / n * 10, A.y + uy / n * 14 - ux / n * 10);
    if (!st.ok) {
      ctx.font = '11px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(t('float.distStretchRefused').replace('{id}', String(el.id)).replace('{L}', fixedQuantity(L, 'length', 2, uiStore.unitSystem)), uiStore.mouseX + 12, uiStore.mouseY - 14);
    }
    ctx.restore();
  }

  function snapWithMidpoint(worldX: number, worldY: number): { x: number; y: number } {
    const tol = nodeToolTolerances(uiStore.zoom);
    return _snapWithMidpoint(worldX, worldY, (x, y) => uiStore.snapWorld(x, y), getPickableProjectedNodes(), pickable().elements, tol.node, tol.midpoint);
  }

  function findAllLoadsNear(wx: number, wy: number, maxDist: number): number[] {
    return _findAllLoadsNear(wx, wy, maxDist, pickable().loads as never, modelStore.elements, modelStore.nodes);
  }


</script>

<div class="viewport2d-wrapper">
  <ConnectionPrompt />
  <HiddenItemsChip />
  {#if uiStore.isMobile && uiStore.appMode === 'basico'}
    <!-- The phone's delete button: over the model's lower right corner, level
         with the axes; the canvas shrinks for the sheet, so it rises with it. -->
    <div class="vp-delete"><SelectionClipboardButtons floating /><SelectionDeleteButton floating /></div>
  {/if}
  {#if resultsStore.screen.held}<span class="pending-result" role="status">{t('pro.calculating')}</span>{/if}
  <canvas
    bind:this={canvas}
    onmousedown={handleMouseDown}
    onmousemove={(e) => { touchInput = false; handleMouseMove(e); }}
    onmouseup={handleMouseUp}
    onmouseleave={(e) => { forgetGizmoPress(axesHit2D); handleMouseUp(e); }}
    onpointerleave={() => { gizmoHover = false; }}
    ondblclick={handleDblClick}
    onwheel={handleWheel}
    oncontextmenu={handleContextMenu}
    use:nonPassiveTouch
    ontouchend={handleTouchEnd}
    ondragover={(e) => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; }}
    ondrop={(e) => {
      e.preventDefault();
      const file = e.dataTransfer?.files[0];
      if (file && /\.(dxf|dwg)$/i.test(file.name)) {
        window.dispatchEvent(new CustomEvent('stabileo-dxf-drop', { detail: file }));
      }
    }}
    style="cursor: {getCursor()}"
  ></canvas>
  {#if __PUBLIC_FEATURES__.globalAxes && uiStore.showAxes}
    <button type="button" class="axes-hit-2d" bind:this={axesHit2D} title={t('axes.open')} aria-label={t('axes.open')} data-testid="axes-open-2d" onclick={() => { axesStore.pickerOpen = true; }}></button>
    <AxesAffordance hover={gizmoHover} size={76} z={2} />
  {/if}

  {#if !(uiStore.isMobile && uiStore.appMode === 'basico')}
  <div class="viewport-controls" class:view-dock={!uiStore.isMobile} style:top={uiStore.isMobile ? `${uiStore.floatingToolsTopOffset}px` : undefined}>
    <!-- Pointer mode first: it is the control used most, and it took this slot
         from zoom-to-fit, which moved down one. A Basic phone carries both in its bar. -->
    <PointerModeButton />
    <button onclick={() => {
      if (modelStore.nodes.size === 0) return;
      uiStore.zoomToFit(modelStore.nodes.values(), canvas.width, canvas.height);
    }} title={t('viewport.zoomToFit')} aria-label={t('viewport.zoomToFit')}>
      <Icon name="fit" size={17} />
    </button>
  </div>
  {/if}
</div>

<style>
  .pending-result { position: absolute; top: 0.5rem; left: 50%; transform: translateX(-50%); z-index: 2; pointer-events: none; background: var(--st-surface); color: var(--st-text); padding: 0.25rem 0.5rem; }
  .viewport2d-wrapper {
    width: 100%;
    height: 100%;
    position: relative;
    overflow: hidden;
    /* The drawing surface is the same ground as the shell, so the model sits
       on the page rather than in a differently-coloured box inside it. */
    background: var(--st-bg);
  }

  canvas {
    width: 100%;
    height: 100%;
    display: block;
    touch-action: none;
  }

  .viewport-controls {
    position: absolute;
    right: 12px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    z-index: 10;
    transition: top 0.15s ease;
    /* Right-aligned so every button in the stack shares an edge. */
    align-items: flex-end;
}

  .viewport-controls button {
    width: 32px;
    height: 32px;
    /* The one control that floats over the canvas in every mode, so it wears
       the shell's surface rather than a navy of its own. */
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    background: color-mix(in srgb, var(--st-surface) 90%, transparent);
    color: var(--st-text-2);
    font-size: 14px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: background 0.15s, color 0.15s;
  }

  .viewport-controls.view-dock {
    top: auto;
    bottom: 14px;
    left: 0;
    right: 0;
    width: max-content;
    margin: 0 auto;
    flex-direction: row;
    align-items: center;
    gap: 2px;
    padding: 3px;
    background: color-mix(in srgb, var(--st-surface) 92%, transparent);
    border: 1px solid var(--st-hair-strong);
    border-radius: 10px;
    box-shadow: 0 8px 24px -10px rgba(0, 0, 0, 0.6);
    transition: none;
  }

  .viewport-controls.view-dock button { border-color: transparent; background: transparent; }
  .viewport-controls.view-dock button:hover { background: var(--st-surface-3); color: var(--st-text); }

  .vp-delete {
    display: flex;
    gap: 6px;
    position: absolute;
    right: 12px;
    bottom: calc(14px + env(safe-area-inset-bottom, 0px));
    z-index: 11;
  }

  .viewport-controls button:hover {
    background: var(--st-surface-3);
    color: var(--st-text);
  }
  .axes-hit-2d {
    position: absolute;
    left: 8px;
    bottom: 8px;
    width: 76px;
    height: 76px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--st-radius);
    background: transparent;
    pointer-events: none;
    z-index: 2;
  }
  .axes-hit-2d:hover, .axes-hit-2d:focus-visible { border-color: var(--st-interactive); }
</style>
