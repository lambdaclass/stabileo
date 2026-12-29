// Results synchronization for Viewport3D — diagrams, deformed shape, reactions, labels, color maps
// Extracted from Viewport3D.svelte to reduce file size and improve modularity.
//
// Exports:
//   - ResultsSyncContext (interface)
//   - DIAGRAM_3D_TYPES (constant)
//   - syncDeformed(), syncDiagrams3D(), syncColorMap3D(), syncVerificationLabels(), syncReactions(), syncConstraintForces(), syncLabels3D()

import { hiddenPlateMeshNodes } from './shell-members';
import { BUILDING_DETAIL, dimBuildingDetail } from '../three/slab-detail';
import * as THREE from 'three';
import { batchSources } from '../three/shell-batch';
import { canvasUnitSystem } from '../canvas/canvas-units';
import { fixedQuantity, displacementText } from '../utils/unit-format';
import { modelStore, uiStore, resultsStore } from '../store';
import { t, tp } from '../i18n';
import type { ElementForces3D } from '../engine/types-3d';
import { forEachElementVisual } from './scene-sync';
export { forEachElementVisual };
import { colourScaleSource, stressMapWithheld } from '../store/result-view';
import { DeformedSolids } from './deformed-solids';
import { createDeformedLines, type ElementEI } from '../three/deformed-shape-3d';
import { eiOf } from '../engine/member-deflection';
import { mapStressModel, type SectionStressModel } from '../engine/member-stresses';
import { sectionReading, type ColourScale, type SectionReading } from '../viewport/colour-scale';
import { solveStiffnessFactors } from '../engine/member-behaviour';
import { deformedView, nodesToLabel } from '../store/deformed-view.svelte';
import { viewState, memberLabelText, nodeLabelText, viewVisibility, visibleElements, visiblePlates, visibleQuads, visibleNodes } from '../store/view-state.svelte';
import { viewCategories } from '../store/view-categories.svelte';
import { createDiagramGroup3D, createEnvelopeDiagramGroup3D, tintOverlayDiagram } from '../three/diagram-render-3d';
import { shapeColors } from '../three/result-colors';
import { structureNodes } from '../three/node-scale';
import { ink3 } from '../theme/ink';
import { COLORS, setGroupColor, disposeObject, axialForceColor, verificationVisual, createTextSpriteCached, heatmapColor, LABEL_SCREEN } from '../three/selection-helpers';
import { verificationStore } from '../store/verification.svelte';
import { discretizationStore } from '../store/discretization.svelte';
import { createReactionArrow, createConstraintForceArrow } from '../three/create-load-arrow';
import { dofQuantity, toDisplay, unitLabel } from '../utils/units';
import { envelopeAxialRanges, signedAxialRange, axialPaintLabel } from '../viewport/axial-paint';
import { hasUnsignedForces, computeDiagram3D, type Diagram3DKind } from '../engine/diagrams-3d';
import type { Displacement3D } from '../engine/types-3d';
import { timeHistoryView } from '../store/time-history-view.svelte';
import { sampleElementValues, createHeatmapCylinder, orientHeatmapMesh, applyShellNodalColors, applyShellFlatColor, displaceShellFace, shellContourColor, type HeatmapVariable } from '../three/stress-heatmap';
import { chainIsolines, isolineLabelMesh, isolineLayout, isolineLevels, isolineObject, isolineSegments, isolineValueText, shellVertexValues, type IsolineSegment } from '../three/shell-isolines';
import type { ShellContourComponent } from '../engine/shell-stress';
import { currentShellContourField, currentShellIsolineField, shellNodesOf, shellStressInputs } from '../store/shell-contour';
import { buildShellOverlay, overlayUnit, replaceShellOverlay } from './shell-overlay';
import { contourOptions } from '../store/contour-options.svelte';
import { colourMapUnit } from '../three/colour-ramp';
import { restoreShellColor } from '../three/create-shell-mesh';
import { getCachedProjectModelToXZ, projectNodeToScene, shouldProjectModelToXZ } from '../geometry/coordinate-system';

/** Cached shouldProjectModelToXZ, keyed on modelVersion + analysisMode + presentation. */
function projectFlag(): boolean {
  return getCachedProjectModelToXZ(
    modelStore.modelVersion,
    uiStore.analysisMode,
    uiStore.viewportPresentation3D,
    () => shouldProjectModelToXZ({
      analysisMode: uiStore.analysisMode,
      viewportPresentation3D: uiStore.viewportPresentation3D,
      nodes: modelStore.nodes.values(),
      supports: modelStore.supports.values(),
      loads: modelStore.loads,
      plateCount: modelStore.plates.size,
      quadCount: modelStore.quads.size,
    }),
  );
}

export const DIAGRAM_3D_TYPES: Set<string> = new Set(['momentY', 'momentZ', 'shearY', 'shearZ', 'axial', 'torsion']);

/** Build a node map projected to scene coordinates (handles 2D→XZ swap for embedded models). */
let projectedNodesCache: { key: string; map: Map<number, { id: number; x: number; y: number; z?: number }> } | null = null;

function getProjectedNodes(): Map<number, { id: number; x: number; y: number; z?: number }> {
  const project2D = projectFlag();
  // Node coords only change with modelVersion — one rebuild per edit total,
  // not one per animation frame / per results publish.
  const key = `${modelStore.modelVersion}|${project2D}`;
  if (projectedNodesCache?.key === key) return projectedNodesCache.map;
  const projected = new Map<number, { id: number; x: number; y: number; z?: number }>();
  for (const [id, n] of modelStore.nodes) {
    const p = projectNodeToScene(n, project2D);
    projected.set(id, { id, x: p.x, y: p.y, z: p.z });
  }
  projectedNodesCache = { key, map: projected };
  return projected;
}

/**
 * Mutable context for results visualization.
 * Created once in Viewport3D.svelte, passed to all sync functions.
 */
export interface ResultsSyncContext {
  initialized: boolean;

  // Parent groups
  resultsParent: THREE.Group;
  scene: THREE.Scene;

  // Element groups (needed for color map + deformed opacity)
  elementGroups: Map<number, THREE.Group>;

  // Batched wireframe mesh — needed so axialColor / colorMap / verification
  // colors propagate to the visible primary in wireframe render mode (where
  // elementGroups are empty and setGroupColor is a no-op).
  elementsBatched: import('../three/elements-batched').ElementsBatched;

  // Shell groups (needed for shell stress heatmap) — key: "p{id}" or "q{id}"
  shellGroups: Map<string, THREE.Group>;

  // Results groups (replaced on each sync)
  deformedGroup: THREE.Group | null;
  /** The volumes drawn deformed, kept while only the field or its scale changes. */
  deformedSolids?: DeformedSolids | null;
  offsetGuides?: () => ReadonlyArray<THREE.Object3D | null>;
  /** Whether the members at rest are faded behind a deformed shape. */
  restFaded?: boolean;
  detailDimmed?: boolean;
  diagramGroup: THREE.Group | null;
  overlayDiagramGroup: THREE.Group | null;
  reactionGroup: THREE.Group | null;
  constraintForcesGroup: THREE.Group | null;
  nodeLabelsGroup: THREE.Group | null;
  elementLabelsGroup: THREE.Group | null;
  lengthLabelsGroup: THREE.Group | null;
  shellLabelsGroup: THREE.Group | null;
  /** Principal directions and the extreme values written over a shell contour (`shell-overlay.ts`). */
  shellOverlayGroup?: THREE.Group | null;
  verificationLabelsGroup: THREE.Group | null;

  // Mutable state flags
  lastDeformedAnimScale: number | null;
  lastDespieceSep: number | null;
  colorMapApplied: boolean;
}

let structureSize: { key: string; value: number } | null = null;

/** The diagonal of the structure's bounding box, for the mode shapes' scale. */
function computeStructureBBox(): number {
  const project2D = projectFlag();
  const key = `${modelStore.modelVersion}|${project2D}`;
  if (structureSize?.key === key) return structureSize.value;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const n of structureNodes(modelStore.nodes, modelStore.elements.values(), [...modelStore.plates.values(), ...modelStore.quads.values()])) {
    const p = projectNodeToScene(n, project2D);
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
    if (p.z < minZ) minZ = p.z; if (p.z > maxZ) maxZ = p.z;
  }
  const dx = maxX - minX, dy = maxY - minY, dz = maxZ - minZ;
  structureSize = { key, value: Math.sqrt(dx * dx + dy * dy + dz * dz) || 1 };
  return structureSize.value;
}

// ─── Deformed shape ──────────────────────────────────────────

/** How far a mode shape's largest motion reaches, as a share of the structure's size. */
const MODE_SPAN = 0.15;

function deformedState() {
  const dt = resultsStore.screen.diagram;
  const isDeformedLike = dt === 'deformed' || dt === 'modeShape' || dt === 'bucklingMode';
  /*
   * A time-history instant takes the deformed view when the user asked to see it, and only for
   * the model it was computed on: a frame keyed by node id over an edited model would move the
   * wrong nodes.
   */
  const thFrame = dt === 'deformed' && timeHistoryView.shown && timeHistoryView.result
    && timeHistoryView.modelVersion === modelStore.modelVersion;
  // A mode shape needs its own analysis, not a static solve.
  const shapeShown = (dt === 'modeShape' && !!resultsStore.modalResult3D) || (dt === 'bucklingMode' && !!resultsStore.bucklingResult3D);
  const showing = !!((resultsStore.screen.results3D && isDeformedLike) || shapeShown || thFrame);
  return { dt, isDeformedLike, thFrame, showing };
}

export function deformedOnScreen(): boolean {
  return deformedState().showing;
}

/** Take the deformed shape off the scene and show the structure at rest again. */
export function dropDeformed(ctx: ResultsSyncContext): void {
  ctx.deformedSolids?.dispose();
  ctx.deformedSolids = null;
  dropDeformedLines(ctx);
}

function dropDeformedLines(ctx: ResultsSyncContext): void {
  if (!ctx.deformedGroup) return;
  ctx.deformedSolids?.group.removeFromParent();
  ctx.resultsParent.remove(ctx.deformedGroup);
  disposeObject(ctx.deformedGroup);
  ctx.deformedGroup = null;
}

function fadeRest(ctx: ResultsSyncContext, faded: boolean): void {
  if (ctx.restFaded === faded) return;
  ctx.restFaded = faded;
  for (const group of ctx.elementGroups.values()) {
    group.traverse((child) => {
      if (child.userData?.pickingHelper || child.userData?.heatmapMesh || child.userData?.sectionEdge) return;
      const mat = (child as THREE.Mesh).material as THREE.Material | undefined;
      if (!mat) return;
      mat.transparent = faded;
      mat.opacity = faded ? 0.2 : 1;
    });
  }
}

export function syncDeformed(ctx: ResultsSyncContext, scaleOverride?: number): void {
  if (!ctx.initialized) return;

  const { dt, thFrame, showing: showingDeformed } = deformedState();
  if (ctx.detailDimmed !== showingDeformed) {
    ctx.detailDimmed = showingDeformed;
    dimBuildingDetail(ctx.resultsParent.parent?.getObjectByName(BUILDING_DETAIL) ?? null, showingDeformed);
  }

  // Determine displacements source: static deformed, modal mode, or buckling mode
  let displacements: Displacement3D[] | null = null;
  let scale = scaleOverride ?? resultsStore.deformedScale;
  let modeColor: number | null = null;

  const nothing = () => { dropDeformed(ctx); fadeRest(ctx, false); };

  if (thFrame) {
    // Scaled against the structure's size and the record's own peak, so the motion reads at any
    // amplitude: at the deformed view's own scale of 1 the peak spans 15 % of the structure, and
    // the scale control amplifies from there. The chart beside the slider carries true values.
    displacements = timeHistoryView.frame();
    const peak = timeHistoryView.peak;
    scale = peak > 0 ? computeStructureBBox() * 0.15 * scale / peak : 0;
    modeColor = shapeColors().mode;
  } else if (dt === 'deformed') {
    const r3d = resultsStore.screen.results3D;
    if (!r3d) { nothing(); return; }
    displacements = r3d.displacements;
    // Scale x1 = true physical deformation (1:1). No auto-amplification.
    // The user increases the scale slider to amplify if needed.
  } else if (dt === 'modeShape') {
    const modal = resultsStore.modalResult3D;
    if (!modal || !modal.modes.length) { nothing(); return; }
    const mode = modal.modes[resultsStore.activeModeIndex];
    if (!mode) { nothing(); return; }
    /*
     * A mode is a shape with no physical amplitude (the eigenvector is
     * normalized to max = 1), so its largest motion spans 15 % of the structure
     * whatever the deformed view's scale, as the 2D view draws it at a fixed
     * size. This used that scale divided by 100, from when it started at 100;
     * since it starts at 1 a mode moved 0.15 % of the structure and read as
     * standing still, and at 1000 it would span 150 %.
     */
    const structureSize = computeStructureBBox();
    const modeScale = structureSize * MODE_SPAN;
    scale = modeScale * Math.sin(performance.now() / 500);
    displacements = mode.displacements;
    modeColor = shapeColors().mode;
  } else if (dt === 'bucklingMode') {
    const buckling = resultsStore.bucklingResult3D;
    if (!buckling || !buckling.modes.length) { nothing(); return; }
    const mode = buckling.modes[resultsStore.activeBucklingMode];
    if (!mode) { nothing(); return; }
    // As a mode shape: 15 % of the structure.
    const structureSize = computeStructureBBox();
    const modeScale = structureSize * MODE_SPAN;
    scale = modeScale * Math.sin(performance.now() / 500);
    displacements = mode.displacements;
    modeColor = shapeColors().buckling;
  } else {
    // Any other diagram — including 'none' after a model swap.
    nothing();
    return;
  }

  if (!displacements) { nothing(); return; }

  // In-place scale update when the underlying data is unchanged: the group
  // carries preallocated base/displacement buffers and a setScale() that
  // rewrites positions without rebuilding any geometry (previously every
  // animation frame disposed and recreated the whole group per element).
  const r3d = resultsStore.screen.results3D;
  const sigDisp = displacements;
  // A time-history frame is a shape, like a mode: the static solve's forces do not belong to it.
  const staticDeformed = dt === 'deformed' && !thFrame;
  const sigDt = thFrame ? 'timeHistory' : dt;
  // Quick draws straight lines between displaced nodes: no forces, no EI, no particular solution.
  const exact = deformedView.exact;
  const sigForces = staticDeformed && exact && r3d ? r3d.elementForces : null;
  const sigVer = modelStore.modelVersion;
  const sigHand = uiStore.axisConvention3D === 'leftHand';
  // The labels' text depends on the unit system too: a change rebuilds them.
  const sigLabels = staticDeformed && resultsStore.showDeformedValues ? uiStore.unitSystem : false;
  const field = { displacements, forces: sigForces ?? [] };
  const surfaceColor = modeColor ?? shapeColors().shell;
  const solidsKey = `${DeformedSolids.key(projectFlag())}|${surfaceColor}`;
  const prev = ctx.deformedGroup?.userData;
  if (ctx.deformedGroup && ctx.deformedSolids?.key === solidsKey && prev?.sigDt === sigDt && prev?.sigDisp === sigDisp
      && prev?.sigForces === sigForces && prev?.sigVer === sigVer && prev?.sigHand === sigHand
      && prev?.sigExact === exact && prev?.sigLabels === sigLabels) {
    prev.setScale(scale);
    return;
  }

  dropDeformedLines(ctx);
  if (ctx.deformedSolids?.key === solidsKey) ctx.deformedSolids.move(field);
  else {
    ctx.deformedSolids?.dispose();
    ctx.deformedSolids = new DeformedSolids(ctx, getProjectedNodes(), field, solidsKey, () => surfaceColor, projectFlag());
  }
  const solids = ctx.deformedSolids;
  ctx.restFaded = undefined;
  fadeRest(ctx, true);

  // Build EI map for particular solution (only for static deformed — modes don't need it)
  let eiMap: Map<number, ElementEI> | undefined;
  if (staticDeformed && exact) {
    eiMap = new Map<number, ElementEI>();
    for (const [id, elem] of modelStore.elements) {
      const ei = eiOf(modelStore.materials.get(elem.materialId), modelStore.sections.get(elem.sectionId), modelStore.analysis, solveStiffnessFactors(modelStore.model, id));
      if (ei) eiMap.set(id, ei);
    }
  }

  ctx.deformedGroup = createDeformedLines(
    new Map([...visibleElements()].filter(([id]) => !solids.has(id))),
    getProjectedNodes(),
    displacements,
    staticDeformed && exact && r3d ? r3d.elementForces : [],
    scale,
    eiMap,
    sigHand,
    modelStore.sections,
    !staticDeformed && exact,
    projectFlag(),
  );
  const setLinesScale = ctx.deformedGroup.userData.setScale as (s: number) => void;
  ctx.deformedGroup.userData.setScale = (s: number) => { setLinesScale(s); solids.scale.value = s; };
  solids.scale.value = scale;
  if (modeColor !== null) {
    ctx.deformedGroup.userData.material.color.setHex(modeColor);
  }
  ctx.deformedGroup.userData.sigDt = sigDt;
  ctx.deformedGroup.userData.sigDisp = sigDisp;
  ctx.deformedGroup.userData.sigForces = sigForces;
  ctx.deformedGroup.userData.sigVer = sigVer;
  ctx.deformedGroup.userData.sigHand = sigHand;
  ctx.deformedGroup.userData.sigExact = exact;
  ctx.deformedGroup.userData.sigLabels = sigLabels;

  // Displacement labels at the nodes that moved most, carried along by the scale control.
  if (sigLabels) {
    const nodes = getProjectedNodes();
    const byId = new Map(displacements.map((d) => [d.nodeId, d]));
    const labels = new THREE.Group();
    labels.name = 'displacement-labels';
    const placed: Array<{ sprite: THREE.Object3D; x: number; y: number; z: number; d: Displacement3D }> = [];
    for (const { nodeId, magnitude } of nodesToLabel(displacements)) {
      const n = nodes.get(nodeId), d = byId.get(nodeId);
      if (!n || !d) continue;
      const sprite = createTextSpriteCached(displacementText(magnitude, 2, canvasUnitSystem()), '#7fd4cc', 22, true);
      // Screen-sized: without a scale the sprite keeps the default 0.6 — 60 % of the viewport.
      sprite.scale.set(LABEL_SCREEN * 0.85, LABEL_SCREEN * 0.85, 1);
      labels.add(sprite);
      placed.push({ sprite, x: n.x, y: n.y, z: n.z ?? 0, d });
    }
    const place = (s: number) => {
      for (const p of placed) p.sprite.position.set(p.x + p.d.ux * s, p.y + p.d.uy * s, p.z + p.d.uz * s);
    };
    place(scale);
    ctx.deformedGroup.add(labels);
    const setScale = ctx.deformedGroup.userData.setScale as ((s: number) => void) | undefined;
    ctx.deformedGroup.userData.setScale = (s: number) => { setScale?.(s); place(s); };
  }

  ctx.deformedGroup.add(solids.group);
  ctx.resultsParent.add(ctx.deformedGroup);
}

// ─── Force/moment diagrams ─────────────────────────────────

/** How many member diagrams the scene holds now, for the specs that check a diagram is drawn. */
function publishDiagramState(members: number): void {
  if (typeof window !== 'undefined') (window as unknown as { __diagramMembers?: number }).__diagramMembers = members;
}

export function syncDiagrams3D(ctx: ResultsSyncContext): void {
  if (!ctx.initialized) return;

  // Remove old diagram + overlay
  if (ctx.diagramGroup) {
    ctx.resultsParent.remove(ctx.diagramGroup);
    disposeObject(ctx.diagramGroup);
    ctx.diagramGroup = null;
  }
  if (ctx.overlayDiagramGroup) {
    ctx.resultsParent.remove(ctx.overlayDiagramGroup);
    disposeObject(ctx.overlayDiagramGroup);
    ctx.overlayDiagramGroup = null;
  }

  const r3d = resultsStore.screen.results3D;
  const dt = resultsStore.screen.diagram;
  publishDiagramState(0);
  if (import.meta.env.VITE_E2E === '1') Reflect.deleteProperty(window, '__overlayMomentPeak');
  if (!r3d || !DIAGRAM_3D_TYPES.has(dt)) return;

  const leftHand = uiStore.axisConvention3D === 'leftHand';
  const kind = dt as Diagram3DKind;
  const projectedNodes = getProjectedNodes();

  // Check if envelope dual curves should be rendered
  const isEnvelope = resultsStore.screen.envelopeActive && resultsStore.screen.envelope3D;
  if (isEnvelope) {
    const envData = resultsStore.screen.envelope3D!;
    const envDiagram = envData[kind as keyof typeof envData] as import('../engine/types-3d').EnvelopeDiagramData3D | undefined;
    if (envDiagram && 'elements' in envDiagram) {
      ctx.diagramGroup = createEnvelopeDiagramGroup3D(
        visibleElements(),
        projectedNodes,
        envDiagram,
        kind,
        resultsStore.diagramScale,
        resultsStore.showDiagramValues,
        leftHand,
        modelStore.sections,
        resultsStore.drawPositiveTowardLocalAxes,
        uiStore.unitSystem,
      );
      ctx.resultsParent.add(ctx.diagramGroup);
    }
  } else {
    // Normal single diagram
    ctx.diagramGroup = createDiagramGroup3D(
      visibleElements(),
      projectedNodes,
      r3d.elementForces,
      kind,
      resultsStore.diagramScale,
      resultsStore.showDiagramValues,
      leftHand,
      modelStore.sections,
      resultsStore.drawPositiveTowardLocalAxes,
      uiStore.unitSystem,
    );
    ctx.resultsParent.add(ctx.diagramGroup);
    publishDiagramState(ctx.diagramGroup.children.length);

    // Overlay diagram (comparison)
    const overlay3D = resultsStore.overlayResults3D;
    if (overlay3D) {
      ctx.overlayDiagramGroup = createDiagramGroup3D(
        visibleElements(),
        projectedNodes,
        overlay3D.elementForces,
        kind,
        resultsStore.diagramScale,
        false, // don't show values on overlay to avoid clutter
        leftHand,
        modelStore.sections,
        resultsStore.drawPositiveTowardLocalAxes,
      );
      tintOverlayDiagram(ctx.overlayDiagramGroup);
      ctx.resultsParent.add(ctx.overlayDiagramGroup);
      if (import.meta.env.VITE_E2E === '1' && kind === 'momentY' && ctx.overlayDiagramGroup.children.length) {
        Reflect.set(window, '__overlayMomentPeak', ctx.overlayDiagramGroup.userData.peak);
      }
    }
  }
}

// ─── Color map (axialColor / colorMap) ──────────────────────


type RenderedItem = { object: THREE.Object3D; material: THREE.Material; geometry: THREE.BufferGeometry | null };
type RenderedLists = Record<'opaque' | 'transparent' | 'transmissive', readonly RenderedItem[]>;

function hasDrawnVertices(geometry: THREE.BufferGeometry | null): boolean {
  if (!geometry) return false;
  const available = geometry.index?.count ?? geometry.getAttribute('position')?.count ?? 0;
  const { start, count } = geometry.drawRange;
  return Math.max(0, start) < Math.min(available, start + count);
}

export function renderedResultLayer(lists: RenderedLists, layer: THREE.Object3D | null): boolean {
  if (!layer) return false;
  const submitted = ({ object, material, geometry }: RenderedItem) => {
    if (!material.visible || material.opacity <= 0 || !hasDrawnVertices(geometry)) return false;
    for (let ancestor: THREE.Object3D | null = object; ancestor; ancestor = ancestor.parent) {
      if (ancestor === layer) return true;
    }
    return false;
  };
  return lists.opaque.some(submitted) || lists.transparent.some(submitted) || lists.transmissive.some(submitted);
}

export function renderedShellContour(lists: RenderedLists): boolean {
  const painted = (o: THREE.Object3D) => o instanceof THREE.Mesh && o.visible && o.userData.shellFace && !Array.isArray(o.material) &&
    o.material.vertexColors && o.geometry.hasAttribute('color') && hasDrawnVertices(o.geometry);
  const contour = ({ object, material, geometry }: RenderedItem) => object instanceof THREE.Mesh && material.visible && material.opacity > 0 &&
    (object.userData.shellFace ? material.vertexColors && geometry?.hasAttribute('color') && hasDrawnVertices(geometry) : batchSources(object).some(painted));
  return lists.opaque.some(contour) || lists.transparent.some(contour) || lists.transmissive.some(contour);
}

function axialRangeReader() {
  const envelope = resultsStore.screen.envelopeActive ? envelopeAxialRanges(resultsStore.screen.envelope3D?.axial) : null;
  return (member: ElementForces3D) => {
    if (resultsStore.screen.results3D?.magnitude || hasUnsignedForces(member)) return null;
    return envelope ? envelope.get(member.elementId) : signedAxialRange(() => computeDiagram3D(member, 'axial'));
  };
}

export function syncColorMap3D(ctx: ResultsSyncContext): void {
  if (!ctx.initialized) return;

  const r3d = resultsStore.screen.results3D;
  const dt = resultsStore.screen.diagram;
  const wireframe = uiStore.renderMode3D === 'wireframe';
  const eb = ctx.elementsBatched;

  // The discretization-error map (an estimate, `store/discretization.svelte.ts`) takes over the
  // shells while it is switched on; members are dimmed so the shells read.
  if (r3d && discretizationStore.mapActive()) {
    clearHeatmapMeshes(ctx);
    forEachElementVisual(ctx, (id, group) => {
      if (group) { showOriginalMeshes(group, true); setGroupColor(group, 0x888888); }
      eb.setBaseColor(id, 0x888888);
    });
    eb.flush();
    applyDiscretizationMap(ctx);
    resultsStore.setColourScale(null);
    ctx.colorMapApplied = true;
    return;
  }

  // Restore default state if not in color mode
  if (!r3d || (dt !== 'axialColor' && dt !== 'colorMap' && dt !== 'verification') || stressMapWithheld()) {
    if (ctx.colorMapApplied) {
      clearHeatmapMeshes(ctx);
      forEachElementVisual(ctx, (id, group) => {
        if (group) showOriginalMeshes(group, true);
        const elem = modelStore.elements.get(id);
        const isTruss = elem?.type === 'truss';
        const wireBaseColor = isTruss ? COLORS.truss : COLORS.frameWire;
        const baseColor = wireframe ? wireBaseColor : (isTruss ? COLORS.truss : COLORS.frame);
        const selected = uiStore.selectedElements.has(id);
        const finalColor = selected ? COLORS.elementSelected : baseColor;
        if (group) setGroupColor(group, finalColor);
        // Sync batched mesh too — wireframe primary needs explicit reset
        // since the per-group color path doesn't reach the LineSegments2.
        eb.setBaseColor(id, finalColor);
      });
      eb.flush();
      resetShellColors(ctx);
      ctx.colorMapApplied = false;
    }
    resultsStore.setColourScale(null);
    return;
  }

  // Build forces lookup
  const forcesMap = new Map<number, typeof r3d.elementForces[0]>();
  for (const ef of r3d.elementForces) {
    forcesMap.set(ef.elementId, ef);
  }

  if (dt === 'axialColor') {
    const axialRange3D = axialRangeReader();
    clearHeatmapMeshes(ctx);
    forEachElementVisual(ctx, (id, group) => {
      if (group) showOriginalMeshes(group, true);
      const ef = forcesMap.get(id);
      const range = ef && axialRange3D(ef);
      const c = !range ? (modelStore.elements.get(id)?.type === 'truss' ? COLORS.truss : wireframe ? COLORS.frameWire : COLORS.frame)
        : range.mixed ? 0x895a70 : axialForceColor(Math.sign(range.tension || range.compression || 0));
      if (group) setGroupColor(group, c);
      // The batched wireframe primary is where a plain member's colour lives:
      // without this, axial colours are silently invisible in wireframe.
      eb.setBaseColor(id, c);
    });
    eb.flush();
    resetShellColors(ctx);
    // Member colour is a two-colour key, not a scale: the tension/compression
    // legend says everything there is to say and a gradient bar would be a
    // second, wrong story about the same picture.
    resultsStore.setColourScale(null);
    ctx.colorMapApplied = true;
  } else if (dt === 'colorMap') {
    const cmKind = resultsStore.colorMapKind;

    if (cmKind === 'stress') {
      /*
       * ── Everything that carries load, unless a kind is switched off ──
       *
       * Stress was two entries in a dropdown — von Mises for members, "shell
       * contour" for plates — so a structure made of both could only ever be
       * half painted, and a reader had to know which half they were looking
       * at. A raft with columns on it has stresses in both, and wanting to
       * see them together is the ordinary case rather than an advanced one.
       */
      if (resultsStore.stressShowMembers) {
        applyFrameHeatmap(ctx, forcesMap, 'vonMises');
      } else {
        clearHeatmapMeshes(ctx);
        forEachElementVisual(ctx, (id, group) => {
          if (group) { showOriginalMeshes(group, true); setGroupColor(group, 0x888888); }
          eb.setBaseColor(id, 0x888888);
        });
        eb.flush();
        resultsStore.setColourScale(null);
      }
      if (resultsStore.stressShowShells) applyShellContour(ctx, r3d);
      else resetShellColors(ctx);
    } else if (cmKind === 'shellVonMises' || cmKind === 'shellBending') {
      // Shell-only mode: restore frame elements, paint shells by the selected
      // contour component (Von Mises / principal / σ / moment).
      clearHeatmapMeshes(ctx);
      forEachElementVisual(ctx, (id, group) => {
        if (group) {
          showOriginalMeshes(group, true);
          setGroupColor(group, 0x888888); // dim frames
        }
        eb.setBaseColor(id, 0x888888);
      });
      eb.flush();
      applyShellContour(ctx, r3d);
    } else {
      // Continuous heatmap on frame elements. applyFrameHeatmap also mirrors
      // the SELECTED variable's color onto the batched wireframe mesh (and
      // flushes), so wireframe mode shows the right gradient — not axial force.
      resetShellColors(ctx);
      applyFrameHeatmap(ctx, forcesMap, cmKind as HeatmapVariable);
    }

    ctx.colorMapApplied = true;
  } else if (dt === 'verification') {
    // Verification status color map: flat per-element colors based on CIRSOC ratio
    clearHeatmapMeshes(ctx);
    // THREE HONEST STATES: current / stale / unavailable. The previous code read
    // `designMap` (the auto-design baseline, which is "designed to pass" by
    // construction) and therefore stayed green after a user weakened rebar.
    forEachElementVisual(ctx, (id, group) => {
      if (group) showOriginalMeshes(group, true);
      // The colour follows the member's verdict, not its worst local ratio (`verificationVisual`).
      const v = verificationStore.memberVerdict(id);
      const c = verificationVisual({ status: v.status, local: v.local, ratio: verificationStore.getDisplayRatio(id) }).color;
      if (group) setGroupColor(group, c);
      eb.setBaseColor(id, c);
    });
    eb.flush();
    resetShellColors(ctx);
    ctx.colorMapApplied = true;
  }
}

// ─── Verification ratio labels ────────────────────────────────

/**
 * Show floating ratio labels (e.g. "0.87") on each element at its midpoint.
 * Only visible when diagramType === 'verification'.
 */
export function syncVerificationLabels(ctx: ResultsSyncContext): void {
  if (!ctx.initialized) return;

  // Remove old labels
  if (ctx.verificationLabelsGroup) {
    ctx.resultsParent.remove(ctx.verificationLabelsGroup);
    disposeObject(ctx.verificationLabelsGroup);
    ctx.verificationLabelsGroup = null;
  }

  const axial = resultsStore.screen.diagram === 'axialColor' && resultsStore.screen.results3D;
  if (!axial && (resultsStore.screen.diagram !== 'verification' || (!verificationStore.hasResults && !verificationStore.hasDemandData))) return;
  const forces = new Map(axial ? axial.elementForces.map(ef => [ef.elementId, ef] as const) : []);
  const axialRange3D = axialRangeReader();
  const axialLabel = (id: number) => {
    const ef = forces.get(id);
    const range = ef && axialRange3D(ef);
    if (range && !range.mixed) return null;
    return { text: range ? axialPaintLabel(range, uiStore.unitSystem) : t('whatif.paint.axialUnavailable'), color: '#e8eef4' };
  };

  const project2D = projectFlag();

  const group = new THREE.Group();
  group.name = 'verification-labels';

  // Same partial-registry trap as the colour maps: in wireframe the labels
  // would appear only on the handful of members that happen to have a group.
  forEachElementVisual(ctx, (id) => {
    const v = axial ? null : verificationStore.memberVerdict(id);
    const label = v ? verificationVisual({ status: v.status, local: v.local, ratio: verificationStore.getDisplayRatio(id) }).label : axialLabel(id);
    if (!label) return;

    const elem = modelStore.elements.get(id);
    if (!elem) return;
    const nI = modelStore.nodes.get(elem.nodeI);
    const nJ = modelStore.nodes.get(elem.nodeJ);
    if (!nI || !nJ) return;

    // Position at element midpoint (projected to scene coordinates)
    const sceneI = projectNodeToScene(nI, project2D);
    const sceneJ = projectNodeToScene(nJ, project2D);
    const mx = (sceneI.x + sceneJ.x) / 2;
    const my = (sceneI.y + sceneJ.y) / 2;
    const mz = (sceneI.z + sceneJ.z) / 2;

    // Colour + glyph carry the verdict so it is never colour-only (a11y); ⊘ marks a held member.
    const sprite = createTextSpriteCached(label.text, label.color, 32);
    sprite.position.set(mx, my + 0.15, mz); // offset slightly above element
    sprite.scale.set(0.45, 0.45, 1);
    group.add(sprite);
  });

  ctx.verificationLabelsGroup = group;
  ctx.resultsParent.add(group);
}

// ─── Heatmap helpers ─────────────────────────────────────────

/** Remove all heatmap overlay meshes from element groups */
function clearHeatmapMeshes(ctx: ResultsSyncContext): void {
  for (const [, group] of ctx.elementGroups) {
    const toRemove: THREE.Object3D[] = [];
    group.traverse((child) => {
      if (child.userData?.heatmapMesh) toRemove.push(child);
    });
    for (const obj of toRemove) {
      group.remove(obj);
      disposeObject(obj);
    }
  }
}

/** Show or hide original (non-heatmap) meshes in an element group */
function showOriginalMeshes(group: THREE.Group, visible: boolean): void {
  group.traverse((child) => {
    if (child === group) return;
    if (child.userData?.heatmapMesh) return;
    if (child.userData?.pickingHelper) return;
    child.visible = visible;
  });
}

/** Reset shell meshes to default teal */
function resetShellColors(ctx: ResultsSyncContext): void {
  for (const [, group] of ctx.shellGroups) resetShellGroup(group);
  ctx.shellOverlayGroup = replaceShellOverlay(ctx.resultsParent, ctx.shellOverlayGroup, null);
}

/** One shell back to its base look: no contour colours, undisplaced, base opacity and colour. */
function resetShellGroup(group: THREE.Group): void {
  // Clear any contour vertex-colour, then restore the per-material base
  // colour stored on the group at creation (CP1).
  group.traverse((child) => {
    // Only the shell FACE mesh carries a contour colour + its own material.
    // Restrict the mutation to it so a non-owning child (were one ever added)
    // can't have its material altered.
    if (child instanceof THREE.Mesh && child.userData.shellFace) {
      const geo = child.geometry;
      if (geo.hasAttribute('color')) geo.deleteAttribute('color');
      displaceShellFace(child, null, 0, false);
      const mat = child.material as THREE.MeshStandardMaterial;
      mat.vertexColors = false;
      // Restore the mode's base look (contour may have forced it opaque).
      if (child.userData.baseOpacity !== undefined) {
        mat.opacity = child.userData.baseOpacity;
        mat.transparent = child.userData.baseTransparent;
        mat.depthWrite = child.userData.baseDepthWrite;
      }
      mat.needsUpdate = true;
    }
  });
  restoreShellColor(group);
}

/** What the element's normal stress is read on; null when its section has nothing to read it on. */
function elementStressModel(elemId: number): SectionStressModel | null {
  const elem = (resultsStore.screen.model?.elements ?? modelStore.elements).get(elemId);
  const sec = elem && (resultsStore.screen.model?.sections ?? modelStore.sections).get(elem.sectionId);
  return sec ? mapStressModel(sec, 4) : null;
}

/** Build section props for an element */
export function getSectionProps(elemId: number) {
  const elem = (resultsStore.screen.model?.elements ?? modelStore.elements).get(elemId);
  if (!elem) return null;
  const sec = (resultsStore.screen.model?.sections ?? modelStore.sections).get(elem.sectionId);
  if (!sec) return null;
  const mat = (resultsStore.screen.model?.materials ?? modelStore.materials).get(elem.materialId);
  return {
    A: sec.a,
    Iz: sec.iz,
    Iy: sec.iy ?? sec.iz,
    h: sec.h ?? 0,
    b: sec.b ?? 0,
    /*
     * fy arrives in MPa (the model store's unit) and the section-stress
     * evaluation works in kPa (kN/m²) — feeding one into the other made every
     * utilisation a thousand times too small. Null when the material has no
     * yield strength: the stressRatio painter skips the member rather than
     * grade it against a steel strength nobody entered.
     */
    fy: mat?.fy ? mat.fy * 1000 : null,
  };
}

/**
 * What the legend publishes for a frame heat map, or null when nothing is
 * painted.
 *
 * The map normalises in the units the sampling produces — kN, kN·m, and kPa
 * for the stresses, which come straight from `computeSectionStress`. The
 * legend labels stresses MPa, so the conversion happens HERE, at publish
 * time: the one place the number and its unit are decided together. Keeping
 * the internal normalisation in kPa and converting only what is published is
 * what keeps the painted gradient and the legend from drifting a factor of
 * 1000 apart.
 */
export function publishedHeatmapScale(
  variable: HeatmapVariable,
  globalMax: number,
  sections: SectionReading = {},
): ColourScale | null {
  if (globalMax <= 1e-10 && !sections.unread) return null;
  const isStress = variable === 'vonMises' || variable === 'sigmaMax' || variable === 'tauMax';
  return {
    max: isStress ? globalMax / 1000 : globalMax,
    unit: colourMapUnit(variable),
    source: colourScaleSource(),
    ...sectionReading(sections),
  };
}

/**
 * Apply continuous per-vertex heatmap on frame elements.
 * Creates overlay cylinder meshes with color gradients along length.
 */
function applyFrameHeatmap(
  ctx: ResultsSyncContext,
  forcesMap: Map<number, import('../engine/types-3d').ElementForces3D>,
  variable: HeatmapVariable,
): void {
  // Remove old heatmap meshes first
  clearHeatmapMeshes(ctx);

  const project2D = projectFlag();

  // Pass 1: sample values for all elements and find global max
  const elemSamples = new Map<number, number[]>();
  let globalMax = 0;
  const readsSigma = variable === 'sigmaMax' || variable === 'vonMises' || variable === 'stressRatio';
  let bounds = 0, unread = 0;

  /*
   * Sampled for every element on screen, not only the ones with a group.
   *
   * In wireframe almost none has a group, so this pass collected nothing and
   * `globalMax` stayed zero: the heat map painted a uniform nothing, which is
   * the same partial-registry trap the flat colour maps fell into. The comment
   * below about mirroring onto the batched mesh was true and useless — it
   * mirrored an empty sample set.
   */
  forEachElementVisual(ctx, (id) => {
    const ef = forcesMap.get(id);
    if (!ef) return;
    const sec = getSectionProps(id);
    if (!sec) return;
    /*
     * Utilisation divides by fy, so a member whose material has none cannot
     * be painted honestly — substituting a default strength graded a concrete
     * member against steel nobody entered, while the panel warned the measure
     * "cannot be computed". Skip it, as the 2D map does.
     */
    if (variable === 'stressRatio' && sec.fy === null) return;
    const section = readsSigma ? elementStressModel(id) : null;
    if (readsSigma && !section) { unread++; return; }
    if (section?.basis === 'bounds') bounds++;
    const values = sampleElementValues(ef, variable, sec, section);
    elemSamples.set(id, values);
    for (const v of values) {
      if (v > globalMax) globalMax = v;
    }
  });

  /*
   * Utilisation is read against a FIXED scale: 1.00 is the limit, whatever
   * the model, and a ratio past it is off the scale — painted magenta by the
   * shared ramp, never "red, but more so". Letting the maximum stretch the
   * scale (as the other variables do) would paint a member at 140% of fy with
   * the same red as one at 100%.
   */
  if (variable === 'stressRatio') globalMax = 1.0;

  // What the legend shows, published from where the maximum is decided.
  resultsStore.setColourScale(publishedHeatmapScale(variable, globalMax, { bounds, unread }));

  // Pass 2: create heatmap meshes (or restore visibility for skipped elements)
  // The textured cylinder is the solid-mode representation, so it is built
  // only where there is a group to hang it on. Wireframe gets its colour from
  // the batched mesh below.
  for (const [id, group] of ctx.elementGroups) {
    // The overlay cylinders can only hang off a Group; ids without one are
    // covered by the batched-colour mirror below, which is what wireframe
    // actually renders.
    const values = elemSamples.get(id);
    if (!values) {
      // Element has no sampled data — ensure originals stay visible (dimmed)
      showOriginalMeshes(group, true);
      setGroupColor(group, 0x555555);
      continue;
    }
    const ef = forcesMap.get(id);
    if (!ef) {
      showOriginalMeshes(group, true);
      setGroupColor(group, 0x555555);
      continue;
    }

    // Get node positions
    const elem = modelStore.elements.get(id);
    if (!elem) { showOriginalMeshes(group, true); setGroupColor(group, 0x555555); continue; }
    const nI = modelStore.nodes.get(elem.nodeI);
    const nJ = modelStore.nodes.get(elem.nodeJ);
    if (!nI || !nJ) { showOriginalMeshes(group, true); setGroupColor(group, 0x555555); continue; }

    // Hide original mesh, show heatmap overlay
    showOriginalMeshes(group, false);

    const heatMesh = createHeatmapCylinder(ef.length, values, globalMax);
    const sceneI = projectNodeToScene(nI, project2D);
    const sceneJ = projectNodeToScene(nJ, project2D);
    orientHeatmapMesh(heatMesh, sceneI, sceneJ);
    heatMesh.renderOrder = 2;
    group.add(heatMesh);
  }

  // Mirror the heatmap color onto the batched wireframe mesh so wireframe mode
  // shows the SELECTED variable's gradient (one representative color per element)
  // instead of always axial force. Uses the same heatmapColor/globalMax mapping
  // as the textured cylinders above.
  forEachElementVisual(ctx, (id) => {
    const values = elemSamples.get(id);
    if (!values || values.length === 0) {
      ctx.elementsBatched.setBaseColor(id, 0x555555);
      return;
    }
    let peak = 0;
    for (const v of values) if (v > peak) peak = v;
    // Unclamped on purpose: past the top of the scale the shared ramp answers
    // magenta (utilisation over fy), which clamping to 1 would paint as red.
    const norm = globalMax > 0 ? peak / globalMax : 0;
    ctx.elementsBatched.setBaseColor(id, heatmapColor(norm));
  });
  ctx.elementsBatched.flush();
}

/**
 * Paint plates and quads by the selected shell contour component, from the shared field
 * (`engine/shell-contour-field.ts`): at the nodes or at each element's centre, over the range
 * the results occupy or the typed one, smooth or in bands (`store/contour-options.svelte.ts`).
 * The legend reads the same field, so it says what the shells show.
 *
 * On the deformed shape, each face is moved by its corners' displacements at the deformed view's
 * scale; otherwise its undeformed positions are put back.
 */
function applyShellContour(
  ctx: ResultsSyncContext,
  r3d: NonNullable<typeof resultsStore.screen.results3D>,
): void {
  const field = currentShellContourField(r3d);
  if (!field) { ctx.shellOverlayGroup = replaceShellOverlay(ctx.resultsParent, ctx.shellOverlayGroup, null); return; }
  const disp = contourOptions.onDeformed ? new Map(r3d.displacements.map((d) => [d.nodeId, d])) : null;
  const style = contourOptions.style;
  // Levels are rounded in the legend's unit (MPa), not in the field's kN/m².
  const shown = isolineDisplay(resultsStore.shellContourComponent);
  const lineField = style === 'fill' ? null : currentShellIsolineField(r3d);
  const levels = lineField ? isolineLevels(field.range.min * shown.k, field.range.max * shown.k, contourOptions.bands).map((v) => v / shown.k) : [];
  const segments: IsolineSegment[] = [];
  for (const [key, group] of ctx.shellGroups) {
    const values = field.corners.get(key);
    if (!values) { resetShellGroup(group); continue; }
    const isQuad = key.startsWith('q');
    const nodes = isQuad ? modelStore.quads.get(+key.slice(1))?.nodes : modelStore.plates.get(+key.slice(1))?.nodes;
    const corners = disp && nodes
      ? nodes.map((n) => { const d = disp.get(n); return [d?.ux ?? 0, d?.uy ?? 0, d?.uz ?? 0] as const; })
      : null;
    group.traverse((child) => {
      if (child instanceof THREE.Mesh && child.userData?.shellFace) {
        if (style === 'lines') applyShellFlatColor(child, ink3(0x353c44));
        else applyShellNodalColors(child, values, field.range, isQuad, contourOptions.bands);
        displaceShellFace(child, corners, resultsStore.deformedScale, isQuad);
        if (style !== 'fill' && levels.length && !viewCategories.isHidden('shells') && !viewVisibility.isShellHidden(key)) {
          const along = lineField?.corners.get(key);
          if (along) segments.push(...isolineSegments(child, shellVertexValues(child.geometry, along, isQuad), levels));
        }
      }
    });
  }
  const component = resultsStore.shellContourComponent;
  const project2D = projectFlag();
  const scale = resultsStore.deformedScale;
  const at = (id: number) => {
    const n = modelStore.nodes.get(id);
    if (!n) return null;
    const p = projectNodeToScene(n, project2D);
    const d = disp?.get(id);
    return { x: p.x + (d ? d.ux * scale : 0), y: p.y + (d ? d.uy * scale : 0), z: (p.z ?? 0) + (d ? d.uz * scale : 0) };
  };
  const unit = overlayUnit(component);
  const overlay = contourOptions.directions || contourOptions.values ? buildShellOverlay({
    field, stresses: shellStressInputs(r3d, component), component, face: contourOptions.face,
    directions: contourOptions.directions, values: contourOptions.values,
    corners: (key) => { const ids = shellNodesOf(key); const pts = ids?.map(at); return pts && pts.every(Boolean) ? pts as Array<{ x: number; y: number; z: number }> : null; },
    format: (v) => `${Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 1 ? v.toFixed(2) : v.toPrecision(3)} ${unit}`,
    shown: (key) => !viewCategories.isHidden('shells') && !viewVisibility.isShellHidden(key),
  }) : null;
  const combined = overlay ?? (segments.length ? new THREE.Group() : null);
  if (combined && segments.length) {
    const shade = new THREE.Color();
    // Over the colours, each line a dark shade of its own band, so it reads on every colour of the ramp.
    const lineColour = (level: number) => {
      const c = shellContourColor(level, field.range.min, field.range.max);
      return style === 'lines' ? c : shade.setHex(c).multiplyScalar(0.18).getHex();
    };
    const box = new THREE.Box3();
    for (const sg of segments) { box.expandByPoint(sg.a); box.expandByPoint(sg.b); }
    // Printed on the plate, in proportion to the drawing and to the labels' size in the settings.
    const height = box.getSize(new THREE.Vector3()).length() * 0.022 * uiStore.labelScale;
    const textOf = (level: number) => isolineValueText(level * shown.k, '');
    const layout = isolineLayout(chainIsolines(segments), { width: (level) => height * (0.62 * textOf(level).length + 0.5), gap: height * 22 });
    combined.add(isolineObject(layout.segments, lineColour));
    for (const spot of layout.spots) {
      const label = isolineLabelMesh(textOf(spot.level), spot, height);
      if (label) combined.add(label);
    }
  }
  ctx.shellOverlayGroup = replaceShellOverlay(ctx.resultsParent, ctx.shellOverlayGroup, combined);
}

function isolineDisplay(component: ShellContourComponent): { k: number; unit: string } {
  const unit = overlayUnit(component);
  if (unit === 'kN/m²') return { k: toDisplay(1 / 1000, 'stress', uiStore.unitSystem), unit: unitLabel('stress', uiStore.unitSystem) };
  return { k: 1, unit };
}

/**
 * Paint each plate and quad by its estimated discretization error (one colour per element, on
 * the scale of the global percentage; `mapRange` is also the scale of the panel's legend). Shells
 * without an indicator get their base colour back.
 */
function applyDiscretizationMap(ctx: ResultsSyncContext): void {
  const values = discretizationStore.elementMap();
  const range = discretizationStore.mapRange();
  for (const [key, group] of ctx.shellGroups) {
    const v = values.get(key);
    // A stress contour left on it (on the deformed shape, maybe) would read as an error value.
    if (v === undefined) { resetShellGroup(group); continue; }
    const isQuad = key.startsWith('q');
    group.traverse((child) => {
      if (child instanceof THREE.Mesh && child.userData?.shellFace) {
        applyShellNodalColors(child, isQuad ? [v, v, v, v] : [v, v, v], range, isQuad, 0);
        displaceShellFace(child, null, 0, isQuad);
      }
    });
  }
}

// ─── Reactions ───────────────────────────────────────────────

export function syncReactions(ctx: ResultsSyncContext): void {
  if (!ctx.initialized) return;

  if (ctx.reactionGroup) {
    ctx.resultsParent.remove(ctx.reactionGroup);
    disposeObject(ctx.reactionGroup);
    ctx.reactionGroup = null;
  }

  const r3d = resultsStore.screen.results3D;
  // In despiece the free-body overlay draws each reaction ONCE — don't double them.
  if (!r3d || !resultsStore.screen.showReactions || resultsStore.screen.diagram === 'despiece') return;

  const project2D = projectFlag();

  ctx.reactionGroup = new THREE.Group();
  ctx.reactionGroup.name = 'reactions';

  // Max reaction for scaling
  let maxR = 0;
  for (const r of r3d.reactions) {
    maxR = Math.max(maxR, Math.abs(r.fx), Math.abs(r.fy), Math.abs(r.fz));
  }
  if (maxR < 1e-10) maxR = 10;

  for (const r of r3d.reactions) {
    const node = modelStore.nodes.get(r.nodeId);
    if (!node || viewVisibility.isNodeHidden(r.nodeId)) continue;
    const pos = projectNodeToScene(node, project2D);
    const arrow = createReactionArrow(
      pos,
      r.fx, r.fy, r.fz,
      r.mx, r.my, r.mz,
      maxR,
    );
    ctx.reactionGroup.add(arrow);
  }

  ctx.resultsParent.add(ctx.reactionGroup);
}

// ─── Despiece / Free-body view (3D) ──────────────────────────
// Drawn over the scene by the viewport (`canvas/free-body.ts`), not as scene objects.

// ─── Constraint Forces ───────────────────────────────────────

export function syncConstraintForces(ctx: ResultsSyncContext): void {
  if (!ctx.initialized) return;

  if (ctx.constraintForcesGroup) {
    ctx.resultsParent.remove(ctx.constraintForcesGroup);
    disposeObject(ctx.constraintForcesGroup);
    ctx.constraintForcesGroup = null;
  }

  const forces = resultsStore.constraintForces3D;
  if (!forces || forces.length === 0 || !resultsStore.showConstraintForces) return;

  const project2D = projectFlag();

  ctx.constraintForcesGroup = new THREE.Group();
  ctx.constraintForcesGroup.name = 'constraintForces';

  // Max force for scaling (translational only: a bimoment on `warping` is neither, and is not drawn)
  let maxF = 0;
  for (const cf of forces) {
    if (dofQuantity(cf.dof) === 'force') {
      maxF = Math.max(maxF, Math.abs(cf.force));
    }
  }
  if (maxF < 1e-10) maxF = 10;

  // Group by nodeId so arrows at same node are positioned together
  const byNode = new Map<number, typeof forces>();
  for (const cf of forces) {
    let arr = byNode.get(cf.nodeId);
    if (!arr) { arr = []; byNode.set(cf.nodeId, arr); }
    arr.push(cf);
  }

  for (const [nodeId, cfs] of byNode) {
    const node = modelStore.nodes.get(nodeId);
    if (!node) continue;
    const pos = projectNodeToScene(node, project2D);

    for (const cf of cfs) {
      const arrow = createConstraintForceArrow(pos, cf.dof, cf.force, maxF);
      ctx.constraintForcesGroup.add(arrow);
    }
  }

  ctx.resultsParent.add(ctx.constraintForcesGroup);
}

// ─── Labels (node/element IDs, lengths) ─────────────────────

/** A member nearer the vertical (scene Z) than the horizontal: its labels go beside it, not over and under. */
function isUpright(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): boolean {
  return Math.abs(b.z - a.z) > Math.hypot(b.x - a.x, b.y - a.y);
}

const viewDir = new THREE.Vector3();

/**
 * Puts a member's label beside the member as the camera shows it, frame by frame: beside it
 * (`beside`, the sprite's anchor) when the member runs up the screen, over or under it (`across`)
 * when it runs across. Judged once by the world's Z, a beam along Y seen in plan runs up the
 * screen and had its number and length written across its line. A member seen end-on keeps
 * the world's rule.
 */
export function keepLabelBeside(
  sprite: THREE.Sprite, a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number },
  beside: [number, number], across: [number, number],
): void {
  const d = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z);
  const world = isUpright(a, b);
  const place = (upright: boolean) => { const c = upright ? beside : across; sprite.center.set(c[0], c[1]); };
  place(world);
  if (d.lengthSq() < 1e-18) return;
  sprite.onBeforeRender = (_renderer, _scene, camera) => {
    viewDir.copy(d).transformDirection(camera.matrixWorldInverse);
    place(Math.hypot(viewDir.x, viewDir.y) < 0.2 ? world : Math.abs(viewDir.y) > Math.abs(viewDir.x));
  };
}

/**
 * The most labels of one kind drawn at once. Each is a canvas texture on the GPU: the 20 000
 * nodes of a building's exchange file, all numbered, took the tab's graphics memory with them.
 * Past it, a kind is labelled on the selection only, and the view says so once.
 */
const LABEL_BUDGET = 2000;
let crowdedNotice = '';

export function syncLabels3D(ctx: ResultsSyncContext): void {
  if (!ctx.initialized) return;
  /** Whether a kind with `count` items is labelled on the selection only (asked, or too many). */
  const crowded: string[] = [];
  const selectionOnly = (count: number, kind: string) => {
    if (viewState.labelsOnSelection) return true;
    if (count <= LABEL_BUDGET) return false;
    crowded.push(kind);
    return true;
  };

  // Clear old labels
  if (ctx.nodeLabelsGroup) {
    ctx.scene.remove(ctx.nodeLabelsGroup);
    disposeObject(ctx.nodeLabelsGroup);
    ctx.nodeLabelsGroup = null;
  }
  if (ctx.elementLabelsGroup) {
    ctx.scene.remove(ctx.elementLabelsGroup);
    disposeObject(ctx.elementLabelsGroup);
    ctx.elementLabelsGroup = null;
  }
  if (ctx.shellLabelsGroup) {
    ctx.scene.remove(ctx.shellLabelsGroup);
    disposeObject(ctx.shellLabelsGroup);
    ctx.shellLabelsGroup = null;
  }
  if (ctx.lengthLabelsGroup) {
    ctx.scene.remove(ctx.lengthLabelsGroup);
    disposeObject(ctx.lengthLabelsGroup);
    ctx.lengthLabelsGroup = null;
  }

  const project2D = projectFlag();

  /*
     ── Labels are sized and placed on SCREEN ─────────────────────────
     The glyph is a fraction of the viewport height (`LABEL_SCREEN`, see
     `createTextSpriteCached`). The nudge that puts an id up and to the right
     of its node is the sprite's anchor (`center`), so it is a fraction of the
     label itself and stays the same few pixels at every zoom. It used to be a
     share of the model's size in metres: one node added far from a shed made
     the model 500 m wide and every id slid metres away from its node.
  */

  // Node labels
  if (uiStore.showNodeLabels3D && modelStore.nodes.size > 0) {
    ctx.nodeLabelsGroup = new THREE.Group();
    ctx.nodeLabelsGroup.name = 'nodeLabels';

    const hidden = hiddenPlateMeshNodes();
    const nodes = hidden?.size ? new Map([...visibleNodes()].filter(([id]) => !hidden.has(id))) : visibleNodes();
    const only = selectionOnly(nodes.size, 'nodes');
    for (const [id, node] of nodes) {
      if (only && !uiStore.selectedNodes.has(id)) continue;
      const pos = projectNodeToScene(node, project2D);
      const sprite = createTextSpriteCached(nodeLabelText(viewState.memberLabel, node), '#ffffff', 28, true);
      sprite.position.set(pos.x, pos.y, pos.z);
      sprite.center.set(-0.05, -0.15);
      sprite.scale.set(LABEL_SCREEN, LABEL_SCREEN, 1);
      ctx.nodeLabelsGroup.add(sprite);
    }
    ctx.scene.add(ctx.nodeLabelsGroup);
  }

  // Element labels
  if (uiStore.showElementLabels3D && visibleElements().size > 0) {
    ctx.elementLabelsGroup = new THREE.Group();
    ctx.elementLabelsGroup.name = 'elementLabels';

    const only = selectionOnly(visibleElements().size, 'elements');
    for (const [, elem] of visibleElements()) {
      if (only && !uiStore.selectedElements.has(elem.id)) continue;
      const nI = modelStore.nodes.get(elem.nodeI);
      const nJ = modelStore.nodes.get(elem.nodeJ);
      if (!nI || !nJ) continue;

      // Midpoint
      const sceneI = projectNodeToScene(nI, project2D);
      const sceneJ = projectNodeToScene(nJ, project2D);
      const mx = (sceneI.x + sceneJ.x) / 2;
      const my = (sceneI.y + sceneJ.y) / 2;
      const mz = (sceneI.z + sceneJ.z) / 2;

      const sprite = createTextSpriteCached(memberLabelText(viewState.memberLabel, elem, modelStore.sections, modelStore.materials), '#88ccff', 24, true);
      sprite.position.set(mx, my, mz);
      // Above a beam; beside a column, to its left (its length goes to the right): centred on
      // the midpoint, the text crossed the column's line.
      keepLabelBeside(sprite, sceneI, sceneJ, [1.12, 0.5], [0.5, -0.1]);
      sprite.scale.set(LABEL_SCREEN * 0.85, LABEL_SCREEN * 0.85, 1);
      ctx.elementLabelsGroup.add(sprite);
    }
    ctx.scene.add(ctx.elementLabelsGroup);
  }

  // Length labels
  if (uiStore.showLengths3D && visibleElements().size > 0) {
    ctx.lengthLabelsGroup = new THREE.Group();
    ctx.lengthLabelsGroup.name = 'lengthLabels';

    const only = selectionOnly(visibleElements().size, 'lengths');
    for (const [, elem] of visibleElements()) {
      if (only && !uiStore.selectedElements.has(elem.id)) continue;
      const nI = modelStore.nodes.get(elem.nodeI);
      const nJ = modelStore.nodes.get(elem.nodeJ);
      if (!nI || !nJ) continue;

      const sceneI = projectNodeToScene(nI, project2D);
      const sceneJ = projectNodeToScene(nJ, project2D);
      const dx = sceneJ.x - sceneI.x;
      const dy = sceneJ.y - sceneI.y;
      const dz = sceneJ.z - sceneI.z;
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz);

      const mx = (sceneI.x + sceneJ.x) / 2;
      const my = (sceneI.y + sceneJ.y) / 2;
      const mz = (sceneI.z + sceneJ.z) / 2;

      const sprite = createTextSpriteCached(fixedQuantity(len, 'length', 2, canvasUnitSystem()), '#88cc88', 22, true);
      sprite.position.set(mx, my, mz);
      // Under a beam; to the right of a column, clear of its line and of its number.
      keepLabelBeside(sprite, sceneI, sceneJ, [-0.12, 0.5], [0.5, 1.1]);
      sprite.scale.set(LABEL_SCREEN * 0.75, LABEL_SCREEN * 0.75, 1);
      ctx.lengthLabelsGroup.add(sprite);
    }
    ctx.scene.add(ctx.lengthLabelsGroup);
  }

  /*
   * Plate and quad ids, at the face centroid.
   *
   * Shells were the one kind of element with no label, which on a raft of
   * sixty quads means a results row naming element 43 and no way to find it.
   * The centroid because a shell has no midpoint the way a member does, and
   * it is the one point inside every convex face.
   */
  if (uiStore.showShellLabels3D && (modelStore.plates.size > 0 || modelStore.quads.size > 0)) {
    ctx.shellLabelsGroup = new THREE.Group();
    ctx.shellLabelsGroup.name = 'shellLabels';

    const centroidLabel = (ids: readonly number[], text: string) => {
      let x = 0, y = 0, z = 0, n = 0;
      for (const nid of ids) {
        const node = modelStore.nodes.get(nid);
        if (!node) return;
        const p = projectNodeToScene(node, project2D);
        x += p.x; y += p.y; z += p.z; n++;
      }
      if (n === 0) return;
      const sprite = createTextSpriteCached(text, '#ffd479', 24, true);
      sprite.position.set(x / n, y / n, z / n);
      sprite.scale.set(LABEL_SCREEN * 0.85, LABEL_SCREEN * 0.85, 1);
      ctx.shellLabelsGroup!.add(sprite);
    };

    // Shells have no selection of their own to fall back on: past the budget they go unlabelled.
    if (!selectionOnly(visiblePlates().size + visibleQuads().size, 'shells')) {
      for (const [id, p] of visiblePlates()) centroidLabel(p.nodes, String(id));
      for (const [id, q] of visibleQuads()) centroidLabel(q.nodes, String(id));
    }
    ctx.scene.add(ctx.shellLabelsGroup);
  }

  const notice = crowded.join(',');
  if (notice && notice !== crowdedNotice) uiStore.toast(tp('viewport.labelsCrowded', { n: LABEL_BUDGET }), 'info');
  crowdedNotice = notice;
}
