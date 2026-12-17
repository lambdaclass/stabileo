// Scene synchronization for Viewport3D — model entities
// Extracted from Viewport3D.svelte to reduce file size and improve modularity.
//
// These functions reconcile the Three.js scene graph with the model store:
//   - syncNodes(), syncElements(), syncSupports(), syncLoads(), syncSelection()

import { unifiedPlates } from '../features';
import { sharedValue } from './shared-value.svelte';
import { userVecParts } from '../axes/user-names';
import { untrack } from 'svelte';
import { buildTimelapse } from '../store/build-timelapse.svelte';
import { cellPlane, ExplicitShellBatches, type DisplayCell } from './explicit-shell-batches';
import { shellContourActive, meshHidden, meshOnlyNodes, hiddenPlateMeshNodes, platesAsPieces, syncShellMembers } from './shell-members';
import { plateLoadLayers, type PieceLoad } from './plate-load-layers';
import { shellLoadDirection, shellLoadExtent, shellLoadSamples } from '../engine/shell-load-integration';
import { distributedGlobalEnds } from '../engine/member-loads';
import { pointGlobal } from '../engine/member-point-loads';
import { tendonEccentricity } from '../engine/prestress';
import { formatValue, unitLabel, toDisplay, type Quantity } from '../utils/units';
import { slabTemperatureTag } from '../utils/load-tag-text';
import { displayUnits } from '../store/display-units.svelte';
import { loadedSegment } from '../model/loads/load-stretch';
import { colourCategory, categoryHex, firstGroupIndex } from '../viewport/element-colour';
import { viewVisibility, visibleElements, visibleNodes, visiblePlates, visibleQuads } from '../store/view-state.svelte';
import { circulationShellKeys } from '../model/building/circulation-on-plan';
import * as THREE from 'three';
import { physicalLayersOf, projectPhysicalFrame } from '../store/physical-frame';
import { modelStore, uiStore, resultsStore } from '../store';
import { memberLoadAxes } from '../model/member-load-axes';
import { transverseSign } from '../engine/transverse-sign-2d';
import { NodesInstanced } from '../three/nodes-instanced';
import { ElementsBatched } from '../three/elements-batched';
import { ElementsPicking } from '../three/elements-picking';
import { createElementGroup } from '../three/create-element-mesh';
import { createSupportGizmo } from '../three/create-support-gizmo';
import type { SupportGizmoType } from '../three/create-support-gizmo';
import { createLoadArrowsBatched } from '../three/load-arrows-batched';
import { COLORS, setGroupColor, disposeObject, liftSelected } from '../three/selection-helpers';
import { createPhysicalPlateMesh, createPlateMesh, createQuadMesh, shellColorForMaterial, paintShell, paintShellEdge, restoreShellColor } from '../three/create-shell-mesh';
import { computeLocalAxes3D } from '../engine/local-axes-3d';
import { createLocalAxesTriad } from '../three/create-local-axes';
import { createMemberOffsetViz } from '../three/create-offset-viz';
import { hasMemberOffset, resolveOffsetWorldVectors } from '../engine/member-offsets';
import { jointHasRelease, type Section } from '../store/model.svelte';
import { variableSectionPlan } from '../section/variable';
import { DEFAULT_VARIABLE_SEGMENTS } from '../engine/variable-members';
import { hasShellOffset, resolveShellOffsetGlobal } from '../engine/shell-offsets';
import { familyOfMaterial } from '../model/building/typology-defaults';

/** In the rendered views a steel member is drawn blue and a timber one brown, so a plan reads what each is made of; concrete keeps the members' colour. */
const TINT = { steel: () => ink3(0x6f9bd1), timber: () => ink3(0xb38a5c) } as const;
function materialTint(materialId: number | undefined): number | undefined {
  const m = materialId !== undefined ? modelStore.materials.get(materialId) : undefined;
  const f = m ? familyOfMaterial(m) : null;
  return f === 'steel' || f === 'timber' ? TINT[f]() : undefined;
}
import { physicalPlates, plateFaceShift } from '../store/physical-plates';
import { asBuiltRibElements, asBuiltShellKeys, asBuiltShown } from './building-detail';
import { byElement, memberElementColour, shellFaceColour } from './model-colours.svelte';
import { physicalDataOf } from '../model/physical';
import { piece } from '../store/curved-members';
import { facingUp, plateGeometry, plateLoops } from '../model/physical/plate';
import { syncStairSteps } from './stair-steps-sync';
import type { SolverNode3D } from '../engine/types-3d';
import {
  get2DDisplayNodalLoadMoment,
  get2DDisplayNodalLoadVertical,
  getCachedProjectModelToXZ,
  projectNodeToScene,
  shouldProjectModelToXZ,
} from '../geometry/coordinate-system';
import { computeLoadDirection } from '../canvas/draw-loads';
import { currentLoadDrawView, isLoadDrawn, loadsLayerDrawn, type LoadDrawView } from './load-drawn';
import { ink3 } from '../theme/ink';

/** Stable per-axis release fingerprint for the two ends of an element — 6 bits
 *  (I: my,mz,t then J: my,mz,t) so the element-cache signature rebuilds the mesh
 *  whenever ANY axis is toggled, not just mz (the old mz-only fragment silently
 *  ignored my/t changes). Pure — exported for the release-signature test. */
export function elementReleaseKey(
  ri: { my: boolean; mz: boolean; t: boolean } | undefined,
  rj: { my: boolean; mz: boolean; t: boolean } | undefined,
): string {
  const bit = (b?: boolean) => (b ? '1' : '0');
  return bit(ri?.my) + bit(ri?.mz) + bit(ri?.t) + bit(rj?.my) + bit(rj?.mz) + bit(rj?.t);
}

/** Compute shouldProjectModelToXZ with per-pass caching keyed on modelVersion. */
/**
 * The sections view, away from the plan view, shows only the volumes as built: no offset arms, no
 * outlines of offset surfaces, no mesh edges. The plan view keeps its marks to read supports by.
 */
export function volumesOnly(): boolean {
  return uiStore.renderMode3D === 'sections' && !uiStore.planView3D && !projectFlag();
}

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

/**
 * Mutable context holding Three.js scene graph references.
 * Created once in Viewport3D.svelte, passed to all sync functions.
 */
export interface SceneSyncContext {
  // Initialized flag — sync functions no-op if false
  initialized: boolean;

  // Parent groups (scoped for raycasting)
  nodesParent: THREE.Group;
  elementsParent: THREE.Group;
  supportsParent: THREE.Group;
  loadsParent: THREE.Group;
  resultsParent: THREE.Group;
  shellsParent: THREE.Group;
  scene: THREE.Scene;

  // Reconciliation maps (mutated in place)
  /** Batched node rendering — one InstancedMesh for all nodes. */
  nodesInstanced: NodesInstanced;
  /** Batched element rendering (wireframe mode) — one LineSegments2 for all. */
  elementsBatched: ElementsBatched;
  /** BVH-accelerated picking surface — one InstancedMesh of invisible cylinders. */
  elementsPicking: ElementsPicking;
  elementGroups: Map<number, THREE.Group>;
  supportGizmos: Map<number, THREE.Group>;
  shellGroups: Map<string, THREE.Group>; // key: "p{id}" or "q{id}"
  /** The slabs and walls drawn as members while their mesh is hidden (`shell-members.ts`). */
  shellMembers?: Map<string, THREE.Group>;
  explicitShells?: ExplicitShellBatches;

  // Single-instance groups (replaced on each sync)
  loadGroup: THREE.Group | null;
  localAxesGroup: THREE.Group | null;
  offsetVizGroup: THREE.Group | null;
  shellOffsetVizGroup: THREE.Group | null;
  /** Persistent parent for the triad group — LOD-managed (hidden in the
   *  heavy-model orbit fallback, like the other decorative parents). */
  localAxesParent: THREE.Group;

  // Results state (mutable flags shared with results-sync)
  colorMapApplied: boolean;

  // Memo of the last inputs syncLoads rendered from, so an unrelated model
  // mutation (e.g. dragging a node with no loads on it) skips the full rebuild.
  lastLoadsSig?: string;
  /** The world segments each drawn load occupies, by load id: what a click in loads mode picks from. */
  loadFootprints?: Map<number, number[]>;
  /** The faces a load on a plate covers, by load id: a click on its fill picks it too. */
  loadAreas?: Map<number, number[][]>;
}

// ─── 3D internal-joint glyph ──────────────────────────────────

/** Small orange octahedron marking a released internal joint at a member end.
 *  Geometry + material are created PER INSTANCE (not module-level singletons):
 *  the marker is added to an element group that disposeObject()'s on every
 *  re-sync, which disposes each child Mesh's geometry/material — a shared
 *  singleton would be freed on the first re-sync and break all other markers. */
function makeJointMarker(pos: { x: number; y: number; z: number }): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.13),
    new THREE.MeshBasicMaterial({ color: 0xffa500, wireframe: true }),
  );
  m.position.set(pos.x, pos.y, pos.z);
  m.userData.jointGlyph = true;
  return m;
}

// ─── Nodes ────────────────────────────────────────────────────

export function syncNodes(ctx: SceneSyncContext): void {
  if (!ctx.initialized) return;
  // Hidden in the view (store/view-state): not drawn, not picked. The model is untouched.
  const visible = visibleNodes();
  // While the slabs and walls are drawn as members, the nodes only their mesh has are not drawn.
  const meshOnly = meshHidden() ? meshOnlyNodes() : hiddenPlateMeshNodes();
  const storeNodes = meshOnly?.size ? new Map([...visible].filter(([id]) => !meshOnly.has(id))) : visible;
  const project2D = projectFlag();
  const ni = ctx.nodesInstanced;

  // Remove nodes no longer in store. Collect first — remove() mutates indices.
  const toRemove: number[] = [];
  for (const [id] of iterateIds(ni)) {
    if (!storeNodes.has(id)) toRemove.push(id);
  }
  for (const id of toRemove) ni.remove(id);

  // Add/update nodes
  for (const [id, node] of storeNodes) {
    const pos = projectNodeToScene(node, project2D);
    ni.upsert(id, pos.x, pos.y, pos.z);
  }
}

/** Enumerate (id, index) pairs in insertion order. Exposed for syncNodes. */
function* iterateIds(ni: NodesInstanced): IterableIterator<[number, number]> {
  for (let i = 0; i < ni.count; i++) {
    const id = ni.nodeIdAt(i);
    if (id !== null) yield [id, i];
  }
}

// ─── Elements ────────────────────────────────────────────────

/**
 * A member's colour when nothing is selected and no result owns it: its category's (section,
 * material or group, `uiStore.elementColorMode`), in PRO's solid views what it is (`model-colours`), or the type colour, frame or truss.
 */
function memberBaseColour(elem: { id: number; type?: string; materialId: number; sectionId: number; nodeI: number; nodeJ: number }, wireframe: boolean, groupOf: Map<number, number> | null): number {
  const cat = colourCategory(elem, uiStore.elementColorMode, groupOf ? (id) => groupOf.get(id) : undefined);
  if (cat !== null) return categoryHex(cat);
  if (!wireframe && byElement()) return memberElementColour(elem);
  const isTruss = elem.type === 'truss';
  return wireframe ? (isTruss ? COLORS.truss : COLORS.frameWire) : (isTruss ? COLORS.truss : COLORS.frame);
}
const groupIndex = () => (uiStore.elementColorMode === 'byGroup' ? firstGroupIndex(modelStore.model.groups.values()) : null);

export function syncElements(ctx: SceneSyncContext): void {
  if (!ctx.initialized) return;
  const storeElements = visibleElements();
  const project2D = projectFlag();
  const renderMode = uiStore.renderMode3D;
  const leftHand = uiStore.axisConvention3D === 'leftHand';
  const eb = ctx.elementsBatched;
  const ep = ctx.elementsPicking;

  // Remove stale (groups, batched segments, picking instances).
  // Driven off the batched structures, not `elementGroups`: in wireframe a
  // plain member has no group, so the group map is only a partial registry and
  // using it here left deleted elements in the picking mesh forever.
  for (const id of eb.ids()) {
    if (!storeElements.has(id)) eb.remove(id);
  }
  for (const id of ep.ids()) {
    if (!storeElements.has(id)) ep.remove(id);
  }
  for (const [id, group] of ctx.elementGroups) {
    if (!storeElements.has(id)) {
      ctx.elementsParent.remove(group);
      disposeObject(group);
      ctx.elementGroups.delete(id);
    }
  }

  const groupOf = groupIndex();
  // The concrete as built: each member's solid and the joints attributed to it. Swept from node to
  // node, two beams meeting at a corner overlapped in one quarter and left the outer one empty.
  const physical = renderMode === 'sections' && !project2D ? projectPhysicalFrame() : null;
  const physicalOf = (id: number) => (physical ? physicalLayersOf(physical, id) : undefined);
  const physicalKey = (id: number) => {
    const ls = physicalOf(id);
    return ls ? ls.map((l) => `${l.z0.toFixed(4)}:${l.z1.toFixed(4)}:${l.polygons.map((p) => p.outer.map(([x, y]) => `${x.toFixed(4)},${y.toFixed(4)}`).join(';')).join('/')}`).join('|') : '';
  };
  // Signature captures everything that forces a rebuild of the element mesh:
  // endpoint positions, type, hinges, section geometry, roll, render mode.
  for (const [id, elem] of storeElements) {
    const nI = modelStore.nodes.get(elem.nodeI);
    const nJ = modelStore.nodes.get(elem.nodeJ);
    if (!nI || !nJ) continue;

    const sec = modelStore.sections.get(elem.sectionId);
    const posI = projectNodeToScene(nI, project2D);
    const posJ = projectNodeToScene(nJ, project2D);

    // Always maintain the batched wireframe segment so toggling render mode
    // doesn't require a full rebuild.
    eb.upsert(id, posI.x, posI.y, posI.z, posJ.x, posJ.y, posJ.z);
    // Push the per-type base color so frame vs truss is visually distinct
    // even before the user makes a selection. Without this, the batched
    // mesh keeps the default COLORS.frame for every element on first load
    // and trusses look identical to frames until syncSelection runs.
    // Mirror the wireframe-vs-solid color choice from syncSelection.
    // Skip the write when the color is already right: setBaseColor marks the
    // whole buffer dirty, and on a 2476-element model that forced a GPU upload
    // per sync even when nothing had changed.
    {
      /*
       * Not while a colour map owns the members.
       * ────────────────────────────────────────
       * This writes the per-type base colour — frame grey, truss grey — on
       * every element sync, including syncs that happen after
       * `syncColorMap3D` has painted the axial map. The guard below only skips
       * a write when the colour already MATCHES, and an axial colour never
       * matches the type default, so every sync repainted the map away: member
       * colouring turned on, was correct for a frame, and was grey again
       * before anyone saw it.
       *
       * While axialColor / colorMap / verification is showing, the map owns
       * these colours; `syncColorMap3D` sets them and turning the map off
       * restores the type default on the next sync.
       */
      const mapDt = resultsStore.screen.diagram;
      const mapOwnsColors = resultsStore.screen.results3D != null
        && (mapDt === 'axialColor' || mapDt === 'colorMap' || mapDt === 'verification');
      if (!mapOwnsColors) {
        const baseColor = memberBaseColour(elem, renderMode === 'wireframe', groupOf);
        if (eb.getBaseColor(id) !== baseColor) {
          eb.setBaseColor(id, baseColor);
        }
      }
    }
    // BVH-accelerated picking surface (invisible) — kept in sync with positions.
    ep.upsert(id, posI, posJ);

    // In wireframe the member is drawn by the batched LineSegments2, so the
    // per-element Group exists only to carry a hinge marker or an internal-joint
    // glyph. With neither it would be empty — and an empty Object3D still costs
    // a matrix update and a cull test on every frame. On a stadium-sized model
    // that is thousands of objects in the graph drawing nothing at all.
    const releaseKey = elementReleaseKey(elem.releaseI, elem.releaseJ);
    const hasRelease = releaseKey !== '000000';
    const hasJoint = jointHasRelease(elem.jointI) || jointHasRelease(elem.jointJ);
    const needsGroup = renderMode !== 'wireframe' || hasRelease || hasJoint;

    if (!needsGroup) {
      // Drop a group left over from solid/sections mode.
      const stale = ctx.elementGroups.get(id);
      if (stale) {
        ctx.elementsParent.remove(stale);
        disposeObject(stale);
        ctx.elementGroups.delete(id);
      }
      continue;
    }

    // Signature captures everything that forces a rebuild. In wireframe the
    // group holds only markers, so section geometry, roll and offsets cannot
    // change it; building the full string for every element was the bulk of the
    // per-edit cost and none of it was load-bearing.
    const jointKey = `${elem.jointI ? 'I' + elem.jointI.dof.map(b => b ? 1 : 0).join('') : ''}${elem.jointJ ? 'J' + elem.jointJ.dof.map(b => b ? 1 : 0).join('') : ''}`;
    const signature = renderMode === 'wireframe'
      ? `wireframe|${elem.type}|${releaseKey}` +
        `|${posI.x}:${posI.y}:${posI.z}|${posJ.x}:${posJ.y}:${posJ.z}|jnt:${jointKey}`
      : `${renderMode}|${elem.type}|${releaseKey}` +
        `|${posI.x}:${posI.y}:${posI.z}|${posJ.x}:${posJ.y}:${posJ.z}` +
        `|${elem.sectionId}:${sec?.shape ?? ''}:${sec?.a ?? ''}:${sec?.b ?? ''}:${sec?.h ?? ''}:${sec?.tw ?? ''}:${sec?.tf ?? ''}:${sec?.t ?? ''}:${sec?.tl ?? ''}:${sec?.rotation ?? ''}:${sec?.canonical?.kind === 'geometry-backed' ? sec.canonical.digest : ''}` +
        `|vs:${variableKey(elem)}` +
        `|${elem.rollAngle ?? ''}:${elem.localYx ?? ''}:${elem.localYy ?? ''}:${elem.localYz ?? ''}|${leftHand ? 'L' : 'R'}` +
        `|off:${elem.offset ? JSON.stringify(elem.offset) : ''}` +
        `|jnt:${jointKey}` + `|m:${materialTint(elem.materialId) ?? ''}` +
        (physical ? `|ph:${physicalKey(id)}` : '');

    const existing = ctx.elementGroups.get(id);
    if (existing && existing.userData.elementSig === signature) continue;
    if (existing) {
      ctx.elementsParent.remove(existing);
      disposeObject(existing);
    }

    // Local axes orient extruded sections so they sit the way the solver sees
    // them (e.g. an I-beam web vertical on a horizontal member — depth h up, not
    // lying sideways). Computed here on rebuild from the SCENE coordinates the
    // mesh actually spans (posI/posJ). For a flat 2D model embedded into the XZ
    // plane this is essential: the projected vertical is global Z, so axes built
    // from raw model (x,y) coords would be 90° off, but axes from projected
    // coords keep the section depth vertical. Falls back to undefined (legacy
    // +Z→dir orientation) only on a degenerate/zero-length element.
    let localAxes: { ex: [number, number, number]; ey: [number, number, number]; ez: [number, number, number] } | undefined;
    {
      try {
        // Explicit per-element local_y / roll only apply to genuine 3D models;
        // a 2D model has none, and its section rotation is handled via secRot.
        const elemLocalY = (!project2D && elem.localYx !== undefined && elem.localYy !== undefined && elem.localYz !== undefined)
          ? { x: elem.localYx, y: elem.localYy, z: elem.localYz } : undefined;
        const ax = computeLocalAxes3D(
          { id: 0, x: posI.x, y: posI.y, z: posI.z },
          { id: 0, x: posJ.x, y: posJ.y, z: posJ.z },
          // Right-handed, as the solver: the profile is physical, and the axis
          // convention is a drawing choice for diagrams and local-axis labels.
          elemLocalY, project2D ? undefined : elem.rollAngle, false,
        );
        localAxes = { ex: ax.ex, ey: ax.ey, ez: ax.ez };
      } catch {
        localAxes = undefined;
      }
    }

    // In solid/sections modes, render the actual section/cylinder at the OFFSET
    // analytical location (same endpoints the solver expansion uses), so an
    // eccentric member's profile sits where it acts. Wireframe stays on the
    // centerline (the offset preview line shows the shift). Picking + batched
    // wireframe always track the centerline.
    let gI = posI, gJ = posJ;
    if (renderMode !== 'wireframe' && !project2D && hasMemberOffset(elem)) {
      // NOT the mesh-orientation axes: the solver expansion composes the
      // section rotation into the roll angle, so the shifted profile must use
      // the same resolver or it renders away from where the member acts.
      const off = resolveOffsetWorldVectors(elem, posI, posJ, sec?.rotation, false);
      if (off) {
        gI = { ...posI, x: posI.x + (off.i?.x ?? 0), y: posI.y + (off.i?.y ?? 0), z: posI.z + (off.i?.z ?? 0) };
        gJ = { ...posJ, x: posJ.x + (off.j?.x ?? 0), y: posJ.y + (off.j?.y ?? 0), z: posJ.z + (off.j?.z ?? 0) };
      }
    }

    const group = createElementGroup(
      gI,
      gJ,
      {
        elementId: id,
        elementType: elem.type,
        releaseI: elem.releaseI,
        releaseJ: elem.releaseJ,
        section: sec,
        sectionRotation: sec?.rotation,
        elementRollAngle: elem.rollAngle,
        renderMode,
        localAxes,
        ...variableDrawing(elem, sec),
        ...(physical ? { physicalLayers: physicalOf(id) } : {}),
        ...((tint) => (tint !== undefined ? { tint } : {}))(materialTint(elem.materialId)),
      },
    );
    // Basic 3D internal-joint glyph: a small orange octahedron at each released
    // end (distinct from node spheres). Lives in the element group so it rebuilds
    // with the element; parent-walk picking still resolves to the element.
    // Anchor at the (possibly offset) member end gI/gJ so the glyph sits on the
    // visible member end, not the un-offset centerline node.
    if (jointHasRelease(elem.jointI)) group.add(makeJointMarker(gI));
    if (jointHasRelease(elem.jointJ)) group.add(makeJointMarker(gJ));

    group.userData.elementSig = signature;
    ctx.elementsParent.add(group);
    ctx.elementGroups.set(id, group);
  }

  // Only the wireframe primary renders the batched LineSegments2.
  eb.mesh.visible = renderMode === 'wireframe';
  eb.flush();
  ghostDetailedSlabs(ctx);
}

/**
 * Authoritative element-mesh visibility, re-asserted on despiece toggle AND on
 * every scene re-sync (model load, example/tab switch, element edit, render-mode
 * change). Despiece hides element meshes by setting `group.visible = false`;
 * `syncElements` reuses groups on a matching signature WITHOUT resetting their
 * visibility, so a stale `false` could ride along onto a reused group for a new
 * model — the root cause of the intermittent "only some members render" bug.
 * Calling this after each sync guarantees the live despiece state wins.
 *
 * The batched wireframe shows only in wireframe mode AND when not in despiece.
 * `elementsParent` is forced visible to undo any transient LOD hide that a model
 * load mid-orbit could otherwise leave stuck.
 */
export function applyElementVisibility(
  groups: Map<number, THREE.Group>,
  batchedMesh: THREE.Object3D | null | undefined,
  elementsParent: THREE.Object3D | null | undefined,
  hideForDespiece: boolean,
  wireframe: boolean,
): void {
  if (batchedMesh) batchedMesh.visible = !hideForDespiece && wireframe;
  for (const g of groups.values()) g.visible = !hideForDespiece;
  if (elementsParent) elementsParent.visible = true;
}

// ─── Supports ────────────────────────────────────────────────

export function syncSupports(ctx: SceneSyncContext): void {
  if (!ctx.initialized) return;
  // Turned off by the reader (Settings › Model), or standing on a hidden node.
  const storeSupports = !uiStore.showSupports
    ? new Map([...modelStore.supports].filter(() => false))
    : viewVisibility.active
      ? new Map([...modelStore.supports].filter(([, s]) => !viewVisibility.isNodeHidden(s.nodeId)))
      : modelStore.supports;
  const project2D = projectFlag();

  // Remove stale
  for (const [id, gizmo] of ctx.supportGizmos) {
    if (!storeSupports.has(id)) {
      ctx.supportsParent.remove(gizmo);
      disposeObject(gizmo);
      ctx.supportGizmos.delete(id);
    }
  }

  // Rebuild only changed gizmos. A node drag bumps modelVersion and re-runs this
  // every tick, so without the per-support signature it disposed+recreated EVERY
  // gizmo each frame; now an unchanged support is left untouched.
  for (const [id, sup] of storeSupports) {
    const node = modelStore.nodes.get(sup.nodeId);
    if (!node) continue;

    // Determine gizmo type: if dofRestraints present, derive visual type
    let gizmoType: SupportGizmoType = sup.type as SupportGizmoType;
    if (sup.dofRestraints) {
      const r = sup.dofRestraints;
      const allT = r.tx && r.ty && r.tz;
      const allR = r.rx && r.ry && r.rz;
      if (allT && allR) gizmoType = 'fixed3d';
      else if (allT && !r.rx && !r.ry && !r.rz) gizmoType = 'pinned3d';
      else if (!r.tx && !r.ty && !r.tz && !r.rx && !r.ry && !r.rz) gizmoType = 'spring3d';
      else gizmoType = 'custom3d';
    }

    const springs = { kx: sup.kx, ky: sup.ky, kz: sup.kz, krx: sup.krx, kry: sup.kry, krz: sup.krz };
    const sig = `${node.x},${node.y},${node.z ?? 0}|${gizmoType}|${project2D ? 1 : 0}|${sup.dofRestraints ? JSON.stringify(sup.dofRestraints) : ''}|${JSON.stringify(springs)}`;
    const old = ctx.supportGizmos.get(id);
    if (old && old.userData.supportSig === sig) continue; // unchanged → reuse
    if (old) {
      ctx.supportsParent.remove(old);
      disposeObject(old);
    }

    const gizmo = createSupportGizmo(
      projectNodeToScene(node, project2D),
      { supportId: id, supportType: gizmoType, dofRestraints: sup.dofRestraints, springs },
    );
    gizmo.userData.supportSig = sig;
    ctx.supportsParent.add(gizmo);
    ctx.supportGizmos.set(id, gizmo);
  }
}

// ─── Shells (Plates + Quads) ────────────────────────────────

/** Set while `syncShells` runs, so the selection it re-applies does not ask for it again. */
let inShellSync = false;
const MIN_BATCHED_CELLS = 64;

export function syncShells(ctx: SceneSyncContext): void {
  if (!ctx.initialized) return;
  inShellSync = true;
  try { syncShellsNow(ctx); } finally { inShellSync = false; }
}

function syncShellsNow(ctx: SceneSyncContext): void {

  const project2D = projectFlag();
  const renderMode = uiStore.renderMode3D;

  const modelNodes = modelStore.nodes;
  const getNode = (id: number) => {
    const n = modelNodes.get(id);
    return n ? projectNodeToScene(n, project2D) : null;
  };

  // Signature of a shell: node ids + positions + project flag + render mode +
  // thickness + material (mode/thickness/material drive the extruded slab and
  // its colour, so a change must rebuild the mesh).
  const sig = (
    project: boolean,
    pts: Array<{ x: number; y: number; z: number }>,
    ids: number[],
    thickness: number,
    materialId: number,
  ): string => {
    let s = `${project ? '1' : '0'}|${renderMode}|t${thickness}|m${materialId}`;
    for (let i = 0; i < ids.length; i++) {
      const p = pts[i];
      s += `|${ids[i]}:${p.x}:${p.y}:${p.z}`;
    }
    return s;
  };

  const seen = new Set<string>();
  // A large model being modelled: its slabs and walls as members, and as shells only those selected.
  const merged = meshHidden();
  syncShellMembers(ctx, project2D, merged);
  const plates = visiblePlates(), quads = visibleQuads();
  const physicalEntries = physicalPlates();
  // Contours and staged views operate on individually addressable shell meshes.
  const explicit = !merged && !buildTimelapse.active && !resultsStore.results3D && !resultsStore.screen.results3D && !uiStore.planView3D
    && uiStore.platesShowMesh && (renderMode === 'wireframe' || renderMode === 'solid')
    && plates.size + quads.size >= MIN_BATCHED_CELLS;
  const buckets = new Map<string, DisplayCell[]>();
  if (explicit) {
    const detailed = asBuiltShown() ? asBuiltShellKeys() : undefined;
    const owner = new Map<string, number>();
    for (const plate of physicalEntries) {
      for (const id of plate.group.members.quads ?? []) owner.set('q' + id, plate.id);
      for (const id of plate.group.members.plates ?? []) owner.set('p' + id, plate.id);
    }
    // Adjacent cells share corners. Keep projections for this sync only.
    const projected = new Map<number, ReturnType<typeof projectNodeToScene>>();
    const corner = (id: number) => {
      const cached = projected.get(id);
      if (cached) return cached;
      const p = getNode(id);
      if (p) projected.set(id, p);
      return p;
    };
    const add = (key: string, shell: Pick<DisplayCell, 'nodes' | 'materialId'>) => {
      if (detailed?.has(key)) return;
      const points = shell.nodes.map(corner);
      if (!points.every(p => p !== null)) return;
      const plane = cellPlane(points);
      if (plane === null) return;
      const faceColor = shellFaceColour(key, shell.materialId, shell.nodes, shellColorForMaterial(shell.materialId));
      const id = `${owner.get(key) ?? 'ungrouped'}|${shell.materialId}|${faceColor}|${plane}`;
      const cell = { key, nodes: shell.nodes, points, materialId: shell.materialId, faceColor };
      const list = buckets.get(id);
      if (list) list.push(cell);
      else buckets.set(id, [cell]);
    };
    for (const [id, plate] of plates) add('p' + id, plate);
    for (const [id, quad] of quads) add('q' + id, quad);
    // Isolated planes/materials have no draw calls to combine.
    let eligible = 0;
    for (const [id, cells] of buckets) {
      if (cells.length === 1) buckets.delete(id);
      else eligible += cells.length;
    }
    if (eligible < MIN_BATCHED_CELLS) buckets.clear();
    if (buckets.size) ctx.explicitShells ??= new ExplicitShellBatches();
  }
  ctx.explicitShells?.sync(ctx.shellsParent, buckets, renderMode === 'wireframe' ? 'wireframe' : 'solid');
  const allBatched = ctx.explicitShells?.size === plates.size + quads.size;
  const drawn = (key: string) => !ctx.explicitShells?.has(key) && (!merged || uiStore.selectedShells.has(key));
  const physical = renderMode === 'sections' && !project2D ? projectPhysicalFrame() : null;
  const netOf = (key: string) => physical?.slab.get(key) ?? physical?.wall.get(key);
  const netKey = (key: string) => {
    const s = netOf(key);
    return s ? `|ph:${s.volume.toFixed(9)}:${s.layers.length}` : '';
  };

  // In 'sections' (rendered) mode, draw an offset shell at its analytical
  // offset location (like member offsets). The offset is genuine-3D only, so
  // skip when projecting a planar model. Shifting the points here makes the
  // signature change too → the mesh rebuilds when the offset changes.
  const shiftForOffset = (
    pts: Array<{ x: number; y: number; z: number }>,
    offset: import('../model/element-3d-metadata').ShellOffset | undefined,
  ): Array<{ x: number; y: number; z: number }> => {
    if (renderMode !== 'sections' || project2D || !offset) return pts;
    const v = resolveShellOffsetGlobal(offset, pts);
    if (!v) return pts;
    return pts.map(p => ({ x: p.x + v.x, y: p.y + v.y, z: p.z + v.z }));
  };

  // Plates (triangular DKT)
  for (const [id, plate] of allBatched ? [] : plates) {
    const key = `p${id}`;
    if (!drawn(key)) continue;
    const nodes = plate.nodes.map(nid => getNode(nid));
    if (nodes.some(n => !n)) continue;
    const [n0, n1, n2] = shiftForOffset(nodes as Array<{ x: number; y: number; z: number }>, plate.offset);
    const faceColor = shellFaceColour(key, plate.materialId, plate.nodes, shellColorForMaterial(plate.materialId));
    const signature = sig(project2D, [n0, n1, n2], [...plate.nodes], plate.thickness, plate.materialId) + netKey(key) + `|c${faceColor}`;

    const existing = ctx.shellGroups.get(key);
    if (existing && existing.userData.shellSig === signature) {
      seen.add(key);
      continue;
    }
    if (existing) {
      ctx.shellsParent.remove(existing);
      disposeObject(existing);
    }
    const group = createPlateMesh(n0, n1, n2, id, {
      renderMode, thickness: plate.thickness, faceColor,
      ...(netOf(key) ? { physicalLayers: netOf(key)!.layers } : {}),
    });
    group.userData.shellSig = signature;
    ctx.shellsParent.add(group);
    ctx.shellGroups.set(key, group);
    seen.add(key);
  }

  // Quads (MITC4)
  for (const [id, quad] of allBatched ? [] : quads) {
    const key = `q${id}`;
    if (!drawn(key)) continue;
    const nodes = quad.nodes.map(nid => getNode(nid));
    if (nodes.some(n => !n)) continue;
    const [n0, n1, n2, n3] = shiftForOffset(nodes as Array<{ x: number; y: number; z: number }>, quad.offset);
    const faceColor = shellFaceColour(key, quad.materialId, quad.nodes, shellColorForMaterial(quad.materialId));
    const signature = sig(project2D, [n0, n1, n2, n3], [...quad.nodes], quad.thickness, quad.materialId) + netKey(key) + `|c${faceColor}`;

    const existing = ctx.shellGroups.get(key);
    if (existing && existing.userData.shellSig === signature) {
      seen.add(key);
      continue;
    }
    if (existing) {
      ctx.shellsParent.remove(existing);
      disposeObject(existing);
    }
    const group = createQuadMesh(n0, n1, n2, n3, id, {
      renderMode, thickness: quad.thickness, faceColor,
      ...(netOf(key) ? { physicalLayers: netOf(key)!.layers } : {}),
    });
    group.userData.shellSig = signature;
    ctx.shellsParent.add(group);
    ctx.shellGroups.set(key, group);
    seen.add(key);
  }

  // Physical plates with no mesh yet: drawn from their outline, so they can be seen and picked.
  for (const pl of physicalEntries) {
    if ((pl.group.members.quads?.length ?? 0) + (pl.group.members.plates?.length ?? 0) > 0) continue;
    const key = `P${pl.id}`;
    const geo = plateGeometry(modelStore, pl.group);
    if (!geo) continue;
    // The outline as drawn, its curved sides sampled: the face is triangulated over these very points.
    const off = pl.surface.offset ? resolveShellOffsetGlobal(pl.surface.offset, geo.outer.map(([x, y, z]) => ({ x, y, z }))) : null;
    const dz = renderMode === 'sections' && !project2D && !off ? plateFaceShift(pl.surface) : 0;
    const toScene = (loop: Array<[number, number, number]>) => loop.map(([x, y, z]) =>
      projectNodeToScene({ x: x + (off?.x ?? 0), y: y + (off?.y ?? 0), z: z + (off?.z ?? 0) + dz }, project2D));
    const outer = toScene(geo.outer), holes = geo.holes.map(toScene);
    const f = geo.frame;
    const uv = (p: [number, number, number]): [number, number] => {
      const d = [p[0] - f.o[0], p[1] - f.o[1], p[2] - f.o[2]];
      return [d[0]! * f.u[0] + d[1]! * f.u[1] + d[2]! * f.u[2], d[0]! * f.v[0] + d[1]! * f.v[1] + d[2]! * f.v[2]];
    };
    const d = physicalDataOf(pl.group);
    const loops = plateLoops(pl.group);
    const faceColor = shellFaceColour(key, pl.surface.materialId, loops.outer, shellColorForMaterial(pl.surface.materialId), d ? { kind: d.kind, ...(d.typology ? { typology: d.typology } : {}), group: pl.id } : undefined);
    const signature = `${renderMode}|${pl.surface.materialId}|${pl.surface.thickness}|${dz}|${faceColor}|` + [outer, ...holes].map((l) => l.map((n) => `${n.x}:${n.y}:${n.z}`).join(';')).join('|');
    const existing = ctx.shellGroups.get(key);
    if (existing && existing.userData.shellSig === signature) { seen.add(key); continue; }
    if (existing) { ctx.shellsParent.remove(existing); disposeObject(existing); }
    const group = createPhysicalPlateMesh(outer, holes,
      { outer: geo.outer.map(uv), holes: geo.holes.map((h) => h.map(uv)) }, pl.id, { renderMode, faceColor, thickness: pl.surface.thickness });
    group.userData.shellSig = signature;
    ctx.shellsParent.add(group);
    ctx.shellGroups.set(key, group);
    seen.add(key);
  }

  // Meshed plates drawn as pieces: their elements' edges hidden and their outline drawn over them.
  // Only the drawing changes: the faces stay, so picking and contours are as with the mesh shown.
  const pieceView = platesAsPieces();
  const edgeless = new Set<string>();
  for (const pl of physicalEntries) {
    const keys = [...(pl.group.members.quads ?? []).map((q) => `q${q}`), ...(pl.group.members.plates ?? []).map((q) => `p${q}`)];
    if (!keys.length || !pieceView) continue;
    for (const k of keys) edgeless.add(k);
    const key = `O${pl.id}`;
    const loops = plateLoops(pl.group);
    const pts = [loops.outer, ...loops.holes].map((l) => l.map((nid) => getNode(nid)));
    if (pts.some((l) => l.some((n) => !n))) continue;
    const signature = pts.map((l) => l.map((n) => `${n!.x}:${n!.y}:${n!.z}`).join(';')).join('|');
    const existing = ctx.shellGroups.get(key);
    if (existing && existing.userData.shellSig === signature) { seen.add(key); continue; }
    if (existing) { ctx.shellsParent.remove(existing); disposeObject(existing); }
    const seg: number[] = [];
    for (const l of pts) for (let i = 0; i < l.length; i++) { const a = l[i]!, b = l[(i + 1) % l.length]!; seg.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(seg), 3));
    const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x88ddcc }));
    lines.raycast = () => {};
    const group = new THREE.Group();
    group.add(lines);
    group.userData = { shellSig: signature, plateOutline: pl.id };
    ctx.shellsParent.add(group);
    ctx.shellGroups.set(key, group);
    seen.add(key);
  }

  if (unifiedPlates()) syncStairSteps(ctx.shellsParent, renderMode, getNode);
  for (const [key, group] of ctx.shellGroups) group.userData.edgeless = edgeless.has(key);

  // Re-apply selection tint to surviving/rebuilt shell groups.
  if (buckets.size) untrack(() => applyShellSelection(ctx));
  else applyShellSelection(ctx);

  // Remove shell groups whose backing plate/quad no longer exists
  for (const [key, group] of ctx.shellGroups) {
    if (seen.has(key)) continue;
    ctx.shellsParent.remove(group);
    disposeObject(group);
    ctx.shellGroups.delete(key);
  }
}

/** Tint selected shell groups (key = "p{id}"/"q{id}"), restore the rest.
 *  While a contour is active, only the OUTLINE is highlighted — the contour
 *  keeps the face colours (otherwise selection/hover would clobber it). */
export function applyShellSelection(ctx: SceneSyncContext): void {
  if (!ctx.initialized) return;
  const selected = uiStore.selectedShells;
  ctx.explicitShells?.selection(selected);
  // Drawn as members, a shell has a group of its own only while selected: the selection changed, so do they.
  if (!inShellSync && meshHidden() && (selected.size !== [...ctx.shellGroups.keys()].filter((k) => k[0] !== 'P' && k[0] !== 'O').length || [...selected].some((k) => !ctx.shellGroups.has(k)))) {
    syncShells(ctx);
    return;
  }
  const contour = shellContourActive();
  const plates = uiStore.selectedPlates;
  const volumes = volumesOnly();
  for (const [key, group] of ctx.shellGroups) {
    if (key[0] === 'O') { group.visible = !volumes; continue; }
    const isSel = key[0] === 'P' ? plates.has(Number(key.slice(1))) : selected.has(key);
    // In the volumes-only view a selected shell keeps its outline only when a contour owns its face, the outline then its only highlight.
    const edges = volumes ? contour && isSel : !group.userData.edgeless;
    group.traverse((c) => { if (c.userData?.shellEdge) c.visible = edges; });
    if (contour) {
      paintShellEdge(group, isSel ? COLORS.elementSelected : (group.userData.baseEdgeColor as number) ?? COLORS.support);
    } else if (isSel) {
      paintShell(group, COLORS.elementSelected, COLORS.elementSelected);
    } else {
      restoreShellColor(group);
    }
    liftSelected(group, isSel && !contour);
  }
  ghostDetailedSlabs(ctx);
}

/**
 * In the solid and sections views a slab of a detailed type, and a stair with its steps, is drawn as built (`slab-detail.ts`),
 * so its equivalent plate is shown only as a ghost, still there to be picked; elsewhere, and in
 * the plan view, which draws the plan of formwork instead, it is drawn as before.
 */
export function ghostDetailedSlabs(ctx: SceneSyncContext): void {
  if (!ctx.initialized) return;
  const shown = asBuiltShown();
  const keys = shown ? asBuiltShellKeys() : new Set<string>();
  const ribs = shown ? asBuiltRibElements() : new Set<number>();
  for (const [key, group] of ctx.shellGroups) ghostGroup(group, keys.has(key));
  const picked = uiStore.selectMode === 'shells' ? new Set<number>() : uiStore.selectedElements;
  for (const [id, group] of ctx.elementGroups ?? []) setOffLayer(group, ribs.has(id) && !picked.has(id));
}

/** A layer neither the camera draws nor the picking ray meets. */
const OFF_LAYER = 31;

function setOffLayer(group: THREE.Object3D, off: boolean): void {
  group.traverse((c) => {
    const was = c.userData.layersWas as number | undefined;
    if (off && was === undefined) { c.userData.layersWas = c.layers.mask; c.layers.set(OFF_LAYER); }
    else if (!off && was !== undefined) { c.layers.mask = was; delete c.userData.layersWas; }
  });
}

type GhostWas = Pick<THREE.MeshBasicMaterial, 'opacity' | 'transparent' | 'depthWrite' | 'polygonOffset' | 'polygonOffsetFactor' | 'polygonOffsetUnits'>;

function ghostGroup(group: THREE.Object3D, ghost: boolean): void {
  group.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh || c.userData?.pickingHelper || c.userData?.shellEdge || Array.isArray(m.material)) return;
    const mat = m.material as THREE.MeshBasicMaterial;
    if (ghost) {
      if (!c.userData.ghost) {
        m.material = mat.clone();
        delete m.material.userData.shared;
        c.userData.ghost = { opacity: mat.opacity, transparent: mat.transparent, depthWrite: mat.depthWrite, polygonOffset: mat.polygonOffset, polygonOffsetFactor: mat.polygonOffsetFactor, polygonOffsetUnits: mat.polygonOffsetUnits } satisfies GhostWas;
      }
      const g = m.material as THREE.MeshBasicMaterial;
      g.transparent = true; g.opacity = 0.1; g.depthWrite = false; g.polygonOffset = true; g.polygonOffsetFactor = 2; g.polygonOffsetUnits = 2;
    } else if (c.userData.ghost) {
      Object.assign(m.material as THREE.MeshBasicMaterial, c.userData.ghost as GhostWas);
      delete c.userData.ghost;
    }
  });
}

// ─── Loads ───────────────────────────────────────────────────

/**
 * The loads beside a selected one. The selection colour and the load red are close, so with the
 * rest in their case colours a selected load did not stand out; dimmed, it does.
 */
const LOAD_DIMMED = 0x5d6d7a;

/** Cheap O(loads) hash of everything syncLoads renders from (load data → arrow
 *  scale/colour, referenced node positions, and the UI toggles). When it matches
 *  the previous run the entire load-group rebuild is skipped — so dragging a node
 *  that carries no load (the common case) no longer rebuilds every arrow per tick. */
/**
 * The scene point `s` m along the segment a member load is placed on, clamped to it; the segment's
 * end when `s` is absent. The segment is the one the engine loads and the stretch handles move on
 * (`loadedSegment`): on a member with rigid end offsets it starts at the end of the offset at I, so
 * a load drawn node to node sat off where it acts. Null when the member has no segment.
 */
export function loadStationInScene(elementId: number, s: number | undefined, project2D: boolean): { x: number; y: number; z: number } | null {
  const seg = loadedSegment(modelStore.model as never, elementId);
  if (!seg) return null;
  const t = s === undefined ? 1 : Math.min(1, Math.max(0, s / seg.L));
  const p = [0, 1, 2].map((k) => seg.I[k]! + (seg.J[k]! - seg.I[k]!) * t);
  return projectNodeToScene({ x: p[0]!, y: p[1]!, z: p[2]! }, project2D);
}

export function loadsSignature(project2D: boolean): string {
  const parts: (string | number)[] = [
    uiStore.showLoads3D ? 1 : 0,
    uiStore.hideLoadsWithDiagram ? 1 : 0,
    String(uiStore.momentStyle3D),
    resultsStore.screen.diagram,
    (uiStore.visibleLoadCases3D ?? []).join(','),
    project2D ? 1 : 0,
    viewVisibility.version,
    // A selected load is drawn in the selection colour and the rest dimmed beside it.
    [...uiStore.selectedLoads].sort((x, y) => x - y).join(','),
    // The labels' units and decimals, and the reader's arrow scale.
    uiStore.unitSystem, JSON.stringify(displayUnits.decimals), uiStore.loadArrowScale,
  ];
  if (unifiedPlates()) parts.push(platesAsPieces() ? 1 : 0, modelStore.modelVersion);
  const once = <T,>(read: () => T) => { let got = false, value: T; return () => { if (!got) { value = read(); got = true; } return value!; }; };
  const nodes = once(() => modelStore.nodes), elements = once(() => modelStore.elements), sections = once(() => modelStore.sections);
  const quads = once(() => modelStore.quads), plates = once(() => modelStore.plates), axisConvention = once(() => uiStore.axisConvention3D);
  const placed = new Map<number, string>();
  const np = (id: number | undefined): string => {
    if (id == null) return '_';
    let at = placed.get(id);
    if (at === undefined) {
      const n = nodes().get(id);
      at = n ? `${n.x},${n.y},${n.z ?? 0}` : '_';
      placed.set(id, at);
    }
    return at;
  };
  const positions = (ids: readonly number[]) => JSON.stringify(ids.map(np));
  const colours = new Map<number, string>();
  const colour = (caseId: number): string => {
    let c = colours.get(caseId);
    if (c === undefined) { c = modelStore.getLoadCaseColor(caseId); colours.set(caseId, c); }
    return c;
  };
  for (const load of modelStore.loads) {
    const d = load.data as unknown as Record<string, number | undefined>;
    parts.push(load.type, JSON.stringify(d), colour((d.caseId as number) ?? 1));
    // Every drawing placed by nodes holds their positions, or it stays where a moved node left it:
    // a tendon (its profile also along the member's z, so the roll and section rotation), a
    // member's temperature, a slab's, an imposed displacement.
    if (load.type === 'nodal' || load.type === 'nodal3d' || load.type === 'displacement3d') {
      parts.push(np(d.nodeId));
    } else if (load.type === 'distributed' || load.type === 'distributed3d'
      || load.type === 'pointOnElement' || load.type === 'pointOnElement3d'
      || load.type === 'thermal' || load.type === 'prestress3d') {
      const elem = elements().get(d.elementId as number);
      // element endpoints + (for distributed3d) the local frame that orients qY/qZ
      parts.push(elem ? positions([elem.nodeI, elem.nodeJ]) : '_',
        elem?.localYx ?? '', elem?.localYy ?? '', elem?.localYz ?? '', elem?.rollAngle ?? '',
        // A rigid end offset moves the segment a member load is drawn on.
        elem?.offset ? JSON.stringify(elem.offset) : '',
        // Local loads are drawn along the displayed axes: section rotation and convention.
        elem ? (sections().get(elem.sectionId)?.rotation ?? 0) : '', axisConvention(),
        (d as { frame?: string }).frame ?? '', (d as { qXI?: number }).qXI ?? '', (d as { qXJ?: number }).qXJ ?? '');
    } else if (load.type === 'surface3d' || load.type === 'thermalQuad3d') {
      const shell = (d as { on?: string }).on === 'plate' ? plates().get(d.quadId as number) : quads().get(d.quadId as number);
      parts.push(shell ? positions(shell.nodes) : '_');
    }
  }
  // Load zones: their name and their outline where it is.
  for (const g of modelStore.model.groups.values()) if (g.kind === 'loadZone') parts.push('zone', g.name, (g.members.nodes ?? []).map(np).join(';'));
  return parts.join('|');
}

const currentLoadsSignature = sharedValue(() => loadsSignature(projectFlag()));

function groupedPlateLoads(drawView: LoadDrawView, project2D: boolean) {
  const pieceOf = new Map<string, number>();
  const shellsOf = new Map<number, number>();
  const pieceGeometry = new Map<number, NonNullable<ReturnType<typeof plateGeometry>>>();
  const pieceLoad = (load: (typeof modelStore.loads)[number]): PieceLoad | null => {
    if (load.type !== 'surface3d') return null;
    const d = load.data;
    const kind = d.on === 'plate' ? 'plate' : 'quad';
    const shell = `${kind === 'plate' ? 'p' : 'q'}${d.quadId}`;
    const plate = pieceOf.get(shell);
    if (plate === undefined || (d.frame && d.frame !== 'local') || d.qNodes || d.vary || d.region || !isLoadDrawn(load as never, drawView)) return null;
    const element = (kind === 'plate' ? modelStore.plates : modelStore.quads).get(d.quadId);
    if (!element) return null;
    const points = element.nodes.map(id => modelStore.nodes.get(id));
    if (points.some(node => !node)) return null;
    const dir = shellLoadDirection(kind, points.map(node => projectNodeToScene(node!, project2D)), d);
    if (!dir) return null;
    return { id: d.id, shell, plate, q: d.q, caseId: d.caseId, dir };
  };
  for (const p of physicalPlates()) {
    const keys = [...(p.group.members.quads ?? []).map((q) => `q${q}`), ...(p.group.members.plates ?? []).map((q) => `p${q}`)];
    if (keys.length < 2) continue;
    const geo = plateGeometry(modelStore, p.group);
    if (!geo) continue;
    pieceGeometry.set(p.id, geo);
    for (const k of keys) pieceOf.set(k, p.id);
    shellsOf.set(p.id, keys.length);
  }
  const pieces: PieceLoad[] = [];
  for (const load of modelStore.loads) {
    const candidate = pieceLoad(load);
    if (candidate) pieces.push(candidate);
  }
  const layers = plateLoadLayers(pieces, shellsOf).map(layer => ({ ...layer, geometry: pieceGeometry.get(layer.plate)! }));
  return { layers, loadIds: new Set(layers.flatMap(layer => layer.ids)) };
}

export function syncLoads(ctx: SceneSyncContext): void {
  if (!ctx.initialized) return;
  const project2D = projectFlag();

  // Skip the full rebuild when nothing syncLoads depends on changed.
  const sig = currentLoadsSignature();
  if (ctx.lastLoadsSig === sig) return;
  ctx.lastLoadsSig = sig;

  // Clear all load visuals
  if (ctx.loadGroup) {
    ctx.loadsParent.remove(ctx.loadGroup);
    disposeObject(ctx.loadGroup);
  }
  ctx.loadGroup = new THREE.Group();
  ctx.loadGroup.name = 'loadsContainer';
  ctx.loadsParent.add(ctx.loadGroup);
  ctx.loadFootprints = new Map();

  // Respect showLoads toggle and hideLoadsWithDiagram — the rule the box selection picks by too
  const drawView = currentLoadDrawView();
  if (!loadsLayerDrawn(drawView)) return;

  const loads = modelStore.loads;
  // A load zone is drawn before anything loads it: it is drawn to be loaded.
  if (loads.length === 0 && ![...modelStore.model.groups.values()].some((g) => g.kind === 'loadZone')) return;

  // Compute max force magnitude for scaling
  let maxForce = 0;
  let maxQ = 0;
  for (const load of loads) {
    if (load.type === 'nodal') {
      const d = load.data;
      maxForce = Math.max(maxForce, Math.abs(d.fx), Math.abs(get2DDisplayNodalLoadVertical(d)), Math.abs(get2DDisplayNodalLoadMoment(d)));
    } else if (load.type === 'nodal3d') {
      const d = load.data;
      maxForce = Math.max(maxForce, Math.abs(d.fx), Math.abs(d.fy), Math.abs(d.fz));
    } else if (load.type === 'distributed') {
      maxQ = Math.max(maxQ, Math.abs(load.data.qI), Math.abs(load.data.qJ));
    } else if (load.type === 'distributed3d') {
      const d = load.data;
      maxQ = Math.max(maxQ, Math.abs(d.qYI), Math.abs(d.qYJ), Math.abs(d.qZI), Math.abs(d.qZJ), Math.abs(d.qXI ?? 0), Math.abs(d.qXJ ?? 0));
    } else if (load.type === 'surface3d') {
      const d = load.data;
      maxQ = Math.max(maxQ, Math.abs(d.q), ...(d.qNodes ?? []).map(Math.abs), ...(d.vary ? [Math.abs(d.vary.q1), Math.abs(d.vary.q2)] : []));
    } else if (load.type === 'pointOnElement3d') {
      const d = load.data;
      maxForce = Math.max(maxForce, Math.abs(d.px ?? 0), Math.abs(d.py), Math.abs(d.pz));
    }
  }
  if (maxForce < 1e-10) maxForce = 10;
  if (maxQ < 1e-10) maxQ = 10;

  const loadGrp = ctx.loadGroup;

  // Batched accumulator: all arrows/envelopes/fills/cones merge into ~5
  // draw calls total instead of ~18-35 per load (the load-heavy GPU bottleneck).
  const batch = createLoadArrowsBatched();
  // The project's units and the reader's decimals on every label (as `fmtQ` writes every other
  // value in the app), and the reader's scale on every arrow.
  const sys = uiStore.unitSystem;
  const withUnit = (v: number, q: Quantity) => `${formatValue(v, q, sys, displayUnits.decimals[q])} ${unitLabel(q, sys)}`;
  batch.format = {
    force: (v) => withUnit(v, 'force'),
    moment: (v) => withUnit(v, 'moment'),
    distributed: (v) => withUnit(v, 'distributedLoad'),
    pressure: (v) => `${formatValue(toDisplay(v, 'force', sys) / toDisplay(1, 'length', sys) ** 2, 'force', 'SI', displayUnits.decimals.force)} ${unitLabel('force', sys)}/${unitLabel('length', sys)}²`,
  };
  batch.scale = uiStore.loadArrowScale;
  const selected = uiStore.selectedLoads;

  // Color helper
  function getCaseColor(caseId: number | undefined): number {
    const hex = modelStore.getLoadCaseColor(caseId ?? 1);
    return parseInt(hex.replace('#', ''), 16);
  }

  const grouped = unifiedPlates() && platesAsPieces() ? groupedPlateLoads(drawView, project2D) : null;
  for (let i = 0; i < loads.length; i++) {
    const load = loads[i];
    const caseId: number | undefined = load.data.caseId;
    if (grouped?.loadIds.has(load.data.id)) continue;

    // Not a load case left unticked, nor one on what the view hides.
    if (!isLoadDrawn(load as never, drawView)) continue;

    const cc = getCaseColor(caseId);
    batch.own(load.data.id, selected.size === 0 ? null : selected.has(load.data.id) ? COLORS.nodeSelected : LOAD_DIMMED);

    if (load.type === 'nodal') {
      const node = modelStore.nodes.get(load.data.nodeId);
      if (!node) continue;
      const pos = projectNodeToScene(node, project2D);
      const vertical = get2DDisplayNodalLoadVertical(load.data);
      const moment = get2DDisplayNodalLoadMoment(load.data);
      batch.addNodalLoadArrow(
        pos,
        load.data.fx, project2D ? 0 : vertical, project2D ? vertical : 0,
        0, project2D ? moment : 0, project2D ? 0 : moment,
        maxForce,
        uiStore.momentStyle3D,
        cc,
      );
    } else if (load.type === 'nodal3d') {
      const node = modelStore.nodes.get(load.data.nodeId);
      if (!node) continue;
      const d = load.data;
      batch.addNodalLoadArrow(
        projectNodeToScene(node, project2D),
        d.fx, d.fy, d.fz,
        d.mx, d.my, d.mz,
        maxForce,
        uiStore.momentStyle3D,
        cc,
      );
    } else if (load.type === 'distributed') {
      const elem = modelStore.elements.get(load.data.elementId);
      if (!elem) continue;
      const nI = modelStore.nodes.get(elem.nodeI);
      const nJ = modelStore.nodes.get(elem.nodeJ);
      if (!nI || !nJ) continue;
      const posI = projectNodeToScene(nI, project2D);
      const posJ = projectNodeToScene(nJ, project2D);
      batch.addDistributedLoad(
        posI,
        posJ,
        load.data.qI, load.data.qJ,
        maxQ, 'Z', undefined, cc,
      );
    } else if (load.type === 'distributed3d') {
      const elem = modelStore.elements.get(load.data.elementId);
      if (!elem) continue;
      const nI = modelStore.nodes.get(elem.nodeI);
      const nJ = modelStore.nodes.get(elem.nodeJ);
      if (!nI || !nJ) continue;
      // Compute local axes to get the actual ey/ez directions in global coordinates
      const posI = { id: 0, x: nI.x, y: nI.y, z: nI.z ?? 0 } as SolverNode3D;
      const posJ = { id: 0, x: nJ.x, y: nJ.y, z: nJ.z ?? 0 } as SolverNode3D;
      const nodeI = projectNodeToScene(nI, project2D);
      const nodeJ = projectNodeToScene(nJ, project2D);
      const elemLocalY = (elem.localYx !== undefined && elem.localYy !== undefined && elem.localYz !== undefined)
        ? { x: elem.localYx, y: elem.localYy, z: elem.localYz } : undefined;
      // The axes the user sees and types the load along: the analysis roll
      // (element roll + section rotation) and the chosen convention.
      const localAxes = computeLocalAxes3D(posI, posJ, elemLocalY,
        (elem.rollAngle ?? 0) + (modelStore.sections.get(elem.sectionId)?.rotation ?? 0),
        uiStore.axisConvention3D === 'leftHand');
      const ey = { x: localAxes.ey[0], y: localAxes.ey[1], z: localAxes.ey[2] };
      const ez = { x: localAxes.ez[0], y: localAxes.ez[1], z: localAxes.ez[2] };
      // Drawn on its stretch a–b, not node to node: a floor's or a generator's partial loads sat
      // over the whole member, one on top of the other. Measured as the engine and the handles
      // measure it (`loadStationInScene`).
      const sceneI = loadStationInScene(load.data.elementId, load.data.a ?? 0, project2D) ?? nodeI;
      const sceneJ = loadStationInScene(load.data.elementId, load.data.b, project2D) ?? nodeJ;
      const frame = load.data.frame ?? 'local';
      if (frame !== 'local') {
        // Along the global axes, at the intensity per metre of member the solve applies.
        const g = distributedGlobalEnds(load.data, localAxes, false);
        const axisDir = [{ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }] as const;
        for (let k = 0; k < 3; k++) {
          if (Math.abs(g.gI[k]!) > 0.01 || Math.abs(g.gJ[k]!) > 0.01) {
            batch.addDistributedLoad(sceneI, sceneJ, g.gI[k]!, g.gJ[k]!, maxQ, k === 1 ? 'Y' : 'Z', axisDir[k], cc);
          }
        }
        continue;
      }
      // An axial part acts along the member.
      if (Math.abs(load.data.qXI ?? 0) > 0.01 || Math.abs(load.data.qXJ ?? 0) > 0.01) {
        const ex = { x: localAxes.ex[0], y: localAxes.ex[1], z: localAxes.ex[2] };
        batch.addDistributedLoad(sceneI, sceneJ, load.data.qXI ?? 0, load.data.qXJ ?? 0, maxQ, 'Z', ex, cc);
      }
      // qY loads act along local ey
      if (Math.abs(load.data.qYI) > 0.01 || Math.abs(load.data.qYJ) > 0.01) {
        batch.addDistributedLoad(
          sceneI, sceneJ,
          load.data.qYI, load.data.qYJ,
          maxQ, 'Y', ey, cc,
        );
      }
      // qZ loads act along local ez
      if (Math.abs(load.data.qZI) > 0.01 || Math.abs(load.data.qZJ) > 0.01) {
        batch.addDistributedLoad(
          sceneI, sceneJ,
          load.data.qZI, load.data.qZJ,
          maxQ, 'Z', ez, cc,
        );
      }
    }
    // surface3d: render as a grid of arrows covering the quad area
    else if (load.type === 'surface3d') {
      const d = load.data;
      const onPlate = d.on === 'plate';
      const shell = onPlate ? modelStore.plates.get(d.quadId) : modelStore.quads.get(d.quadId);
      if (!shell) continue;
      const ns = shell.nodes.map((nid: number) => modelStore.nodes.get(nid));
      if (ns.some((n: any) => !n)) continue;
      // The fill a click takes is the part the load covers (a rectangle, a range), not the whole
      // shell: a load on a rectangle of a slab claimed every click on the slab.
      const cornersInScene = (ns as Array<{ x: number; y: number; z?: number }>).map((n) => projectNodeToScene(n as never, project2D));
      for (const piece of shellLoadExtent(onPlate ? 'plate' : 'quad', cornersInScene, d)) batch.markArea(piece.map(([x, y, z]) => ({ x, y, z })));
      if (!onPlate && !d.frame && !d.qNodes && !d.vary && !d.region) {
        batch.addSurfaceLoad(ns as Array<{ x: number; y: number; z: number }>, d.q, maxQ, cc);
      } else {
        // Sampled from the field the solve integrates (`shell-load-integration.ts`).
        const s = shellLoadSamples(onPlate ? 'plate' : 'quad', (ns as Array<{ x: number; y: number; z?: number }>).map((n) => projectNodeToScene(n as never, project2D)), d);
        const v = (x: number) => formatValue(x, 'areaLoad', sys);
        const text = d.qNodes ? d.qNodes.map(v).join(' / ') : d.vary ? `${v(d.vary.q1)} … ${v(d.vary.q2)}` : v(d.q);
        if (s) batch.addShellLoad(s.samples, s.dir, maxQ, `${text} ${unitLabel('areaLoad', sys)}`, cc);
      }
    }
    // pointOnElement (2D): draw the applied load in its actual local direction
    // instead of a hard-coded downward arrow.
    else if (load.type === 'pointOnElement') {
      const elem = modelStore.elements.get(load.data.elementId);
      if (!elem) continue;
      const nI = modelStore.nodes.get(elem.nodeI);
      const nJ = modelStore.nodes.get(elem.nodeJ);
      if (!nI || !nJ) continue;
      const L = Math.sqrt((nJ.x-nI.x)**2 + (nJ.y-nI.y)**2 + ((nJ.z??0)-(nI.z??0))**2);
      const t = L > 0 ? load.data.a / L : 0.5;
      const sceneI = projectNodeToScene(nI, project2D);
      const sceneJ = projectNodeToScene(nJ, project2D);
      const px = sceneI.x + (sceneJ.x - sceneI.x) * t;
      const py = sceneI.y + (sceneJ.y - sceneI.y) * t;
      const pz = sceneI.z + (sceneJ.z - sceneI.z) * t;

      // Local frame in scene coordinates: ex along the element, ey perpendicular
      // in the model plane. For 2D-in-XZ projection the model y maps to scene z.
      const dx = sceneJ.x - sceneI.x;
      const dz = sceneJ.z - sceneI.z;
      const len = Math.sqrt(dx * dx + dz * dz);
      let fx = 0, fz = 0;
      if (len > 1e-12) {
        const cosTheta = dx / len;
        const sinTheta = dz / len;
        // Honor angle/isGlobal exactly like the 2D canvas renderer
        // (computeLoadDirection returns viewport xy, which maps to scene xz).
        const dir = computeLoadDirection(load.data.angle ?? 0, load.data.isGlobal ?? false, cosTheta, sinTheta);
        const ex = cosTheta, ez = sinTheta;
        fx = (load.data.px ?? 0) * ex + load.data.p * dir.dx;
        fz = (load.data.px ?? 0) * ez + load.data.p * dir.dy;
      }
      batch.addNodalLoadArrow(
        { x: px, y: py, z: pz },
        fx, 0, fz,
        0, load.data.my ?? load.data.mz ?? 0, 0,
        maxForce,
        'double-arrow', cc,
      );
    }
    // pointOnElement3d: resolve the local Y/Z load components into global space
    // using the element's local frame, then draw the resulting arrow.
    else if (load.type === 'pointOnElement3d') {
      const elem = modelStore.elements.get(load.data.elementId);
      if (!elem) continue;
      const nI = modelStore.nodes.get(elem.nodeI);
      const nJ = modelStore.nodes.get(elem.nodeJ);
      if (!nI || !nJ) continue;
      // At a from the start of the flexible segment, as the engine places it (past a rigid offset).
      const at = loadStationInScene(load.data.elementId, load.data.a, project2D);
      if (!at) continue;
      const { x: px, y: py, z: pz } = at;

      // The axes the user sees and types the load along (model/member-load-axes.ts).
      const localAxes = memberLoadAxes(elem, modelStore.nodes, modelStore.sections, uiStore.axisConvention3D === 'leftHand');
      if (!localAxes) continue;
      // Its force and moment, local or global, as the solve reads them; the axes already carry the
      // displayed convention.
      const g = pointGlobal(load.data, localAxes as never, false);
      batch.addNodalLoadArrow(
        { x: px, y: py, z: pz },
        g.F[0], g.F[1], g.F[2],
        g.M[0], g.M[1], g.M[2],
        maxForce,
        uiStore.momentStyle3D, cc,
      );
    }
    // A temperature or an initial strain: said at the member's middle.
    else if (load.type === 'thermal') {
      const elem = modelStore.elements.get(load.data.elementId);
      const nI = elem && modelStore.nodes.get(elem.nodeI), nJ = elem && modelStore.nodes.get(elem.nodeJ);
      if (!elem || !nI || !nJ) continue;
      const a = projectNodeToScene(nI, project2D), b = projectNodeToScene(nJ, project2D);
      const d = load.data;
      // Temperature changes, not temperatures: converted without the 32 °F offset.
      const temp = (v: number) => withUnit(v, 'temperatureDelta');
      // Basic names the uniform change ΔTg and the gradient ∇T (its load bar and tables do too).
      const basic = uiStore.appMode !== 'pro';
      const parts = [
        d.dtUniform ? `${basic ? 'ΔTg' : 'ΔT'} ${temp(d.dtUniform)}` : '',
        d.dtGradient ? `${basic ? '∇T' : 'ΔTgz'} ${temp(d.dtGradient)}` : '',
        d.dtGradientY ? `ΔTgy ${temp(d.dtGradientY)}` : '',
        d.strain ? `ε₀ ${(d.strain * 1000).toFixed(3)} ‰` : '',
      ].filter(Boolean);
      if (parts.length) batch.addTag({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 + 0.15 }, parts.join(' · '), cc);
      drawThermalSigns(batch, elem, nI, nJ, a, b, d.dtUniform ?? 0, d.dtGradient ?? 0, project2D);
    }
    // A tendon: its profile along the member, and its force.
    else if (load.type === 'prestress3d') {
      const elem = modelStore.elements.get(load.data.elementId);
      const nI = elem && modelStore.nodes.get(elem.nodeI), nJ = elem && modelStore.nodes.get(elem.nodeJ);
      if (!elem || !nI || !nJ) continue;
      const a = projectNodeToScene(nI, project2D), b = projectNodeToScene(nJ, project2D);
      let ax;
      try {
        ax = computeLocalAxes3D({ id: 0, x: nI.x, y: nI.y, z: nI.z ?? 0 }, { id: 0, x: nJ.x, y: nJ.y, z: nJ.z ?? 0 },
          elem.localYx !== undefined ? { x: elem.localYx, y: elem.localYy ?? 0, z: elem.localYz ?? 0 } : undefined,
          (elem.rollAngle ?? 0) + (modelStore.sections.get(elem.sectionId)?.rotation ?? 0));
      } catch { continue; }
      const pts = Array.from({ length: 13 }, (_, k) => {
        const t = k / 12, e = tendonEccentricity(load.data, t);
        return { x: a.x + (b.x - a.x) * t - ax.ez[0] * e, y: a.y + (b.y - a.y) * t - ax.ez[1] * e, z: a.z + (b.z - a.z) * t - ax.ez[2] * e };
      });
      batch.addPolyline(pts, cc);
      batch.addTag(pts[6]!, `P ${withUnit(load.data.force, 'force')}`, cc);
    }
    // A slab's temperature: said at its middle.
    else if (load.type === 'thermalQuad3d') {
      const quad = load.data.on === 'plate' ? modelStore.plates.get(load.data.quadId) : modelStore.quads.get(load.data.quadId);
      const ns = quad?.nodes.map((nid: number) => modelStore.nodes.get(nid));
      if (!quad || !ns || ns.some((n) => !n)) continue;
      const ps = (ns as Array<{ x: number; y: number; z?: number }>).map((n) => projectNodeToScene(n as never, project2D));
      batch.markArea(ps);
      const c = ps.reduce((acc, p) => ({ x: acc.x + p.x / ps.length, y: acc.y + p.y / ps.length, z: acc.z + p.z / ps.length }), { x: 0, y: 0, z: 0 });
      // Changes, not temperatures (no 32 °F offset), as on a member.
      const text = slabTemperatureTag(load.data.dtUniform, load.data.dtGradient, sys, displayUnits.decimals);
      if (text) batch.addTag({ x: c.x, y: c.y, z: c.z + 0.15 }, text, cc);
    }
    // An imposed displacement: an arrow along it at the node, and its values.
    else if (load.type === 'displacement3d') {
      const node = modelStore.nodes.get(load.data.nodeId);
      if (!node) continue;
      const p = projectNodeToScene(node, project2D);
      const d = load.data;
      const u = { x: d.dx ?? 0, y: d.dy ?? 0, z: d.dz ?? 0 };
      if (Math.hypot(u.x, u.y, u.z) > 0) batch.addPointer(p, u, 0.6 * uiStore.loadArrowScale, cc);
      // In the displacement and rotation units the results use, with the reader's decimals.
      const text = [
        ...userVecParts('d', [d.dx ?? 0, d.dy ?? 0, d.dz ?? 0]).filter((c) => c.value).map((c) => `${c.name} ${withUnit(c.value, 'displacement')}`),
        ...userVecParts('dr', [d.drx ?? 0, d.dry ?? 0, d.drz ?? 0], true).filter((c) => c.value).map((c) => `${c.name} ${withUnit(c.value, 'rotation')}`),
      ].join(' · ');
      batch.addTag({ x: p.x, y: p.y, z: p.z - 0.3 }, text, cc);
    }
  }

  // Load zones: their outline, closed, and their name (`floor-definitions.ts`).
  if (!project2D) {
    for (const g of modelStore.model.groups.values()) {
      if (g.kind !== 'loadZone') continue;
      const pts = (g.members.nodes ?? []).map((id) => modelStore.nodes.get(id)).filter((n): n is NonNullable<typeof n> => !!n)
        .map((n) => projectNodeToScene(n as never, project2D));
      if (pts.length < 3) continue;
      batch.addPolyline([...pts, pts[0]!], COLORS.load);
      const c = pts.reduce((a, p) => ({ x: a.x + p.x / pts.length, y: a.y + p.y / pts.length, z: a.z + p.z / pts.length }), { x: 0, y: 0, z: 0 });
      batch.addTag(c, g.name, COLORS.load);
    }
  }

  // Build the merged renderables (shafts, envelopes, cones, fills, labels) and
  // attach. In a solid view what stands in front of a load hides it; in wireframe it is drawn over all.
  if (grouped) for (const e of grouped.layers) {
    const geo = e.geometry;
    const scene = (l: Array<[number, number, number]>) => l.map(([x, y, z]) => projectNodeToScene({ x, y, z }, project2D));
    batch.own(e.ids[0]!, selected.size === 0 ? null : e.ids.some((id) => selected.has(id)) ? COLORS.nodeSelected : LOAD_DIMMED);
    batch.addPlateLoad(scene(geo.outer), geo.holes.map(scene), e.q, maxQ, new THREE.Vector3(...e.dir), getCaseColor(e.caseId));
  }
  loadGrp.add(batch.build(unifiedPlates() || uiStore.renderMode3D !== 'wireframe'));
  ctx.loadFootprints = batch.footprints;
  ctx.loadAreas = batch.areas;
  // Read by the browser tests, which click a load where it is drawn.
  (window as unknown as { __loadFootprints?: Map<number, number[]> }).__loadFootprints = batch.footprints;
  (window as unknown as { __loadAreas?: Map<number, number[][]> }).__loadAreas = batch.areas;
}

// ─── Selection highlight ─────────────────────────────────────

/**
 * Every element that is on screen, with its group when it has one.
 *
 * `ctx.elementGroups` is a PARTIAL registry, and that is by design: in
 * wireframe render mode a plain member is a segment of the batched
 * `LineSegments2` and gets no group of its own. Only members that need extra
 * geometry — a section extrusion, a hinge glyph — are given one.
 *
 * Every flat colour map iterated that map, so in wireframe they reached
 * almost nothing: the axial colour map left an industrial shed entirely white,
 * because 633 wireframe members have no group between them. The batched mesh
 * is where their colour actually lives.
 *
 * So iteration is driven off the batched mesh, which knows every element, and
 * the group is applied only where one exists.
 *
 * Typed on the two fields it reads rather than on a named context, because
 * both the scene sync and the results sync need it and they carry different
 * contexts — and a copy in each is how one of them ends up fixed and the other
 * does not. That is precisely what happened: the colour maps were repaired
 * here and `syncSelection` was left iterating the partial map, so selecting a
 * member in Basic 3D highlighted nothing at all.
 */
export function forEachElementVisual(
  ctx: { elementsBatched: { ids(): Iterable<number> }; elementGroups: Map<number, THREE.Group> },
  fn: (id: number, group: THREE.Group | undefined) => void,
): void {
  const seen = new Set<number>();
  for (const id of ctx.elementsBatched.ids()) {
    seen.add(id);
    fn(id, ctx.elementGroups.get(id));
  }
  // A group with no batched segment should not exist, but if one does it is
  // still on screen and still has to be coloured.
  for (const [id, group] of ctx.elementGroups) {
    if (!seen.has(id)) fn(id, group);
  }
}


export function syncSelection(ctx: SceneSyncContext): void {
  if (!ctx.initialized) return;

  // selectedElements is shared between frame elements and plates/quads, whose
  // id counters overlap; selectMode tells us which entity class the ids refer
  // to. In shells mode a selected shell id must not light up a frame element.
  const shellMode = uiStore.selectMode === 'shells';

  // Nodes
  const ni = ctx.nodesInstanced;
  for (let i = 0; i < ni.count; i++) {
    const id = ni.nodeIdAt(i);
    if (id === null) continue;
    const selected = uiStore.selectedNodes.has(id);
    ni.setBaseColor(id, selected ? COLORS.nodeSelected : COLORS.node);
  }

  // Elements
  const wireframe = uiStore.renderMode3D === 'wireframe';
  const eb = ctx.elementsBatched;
  const groupOf = groupIndex();
  forEachElementVisual(ctx, (id, group) => {
    const selected = !shellMode && uiStore.selectedElements.has(id);
    const elem = modelStore.elements.get(id);
    // Brightened colours in wireframe for grid contrast; the category's when colouring by one.
    const baseColor = elem ? memberBaseColour(elem, wireframe, groupOf) : (wireframe ? COLORS.frameWire : COLORS.frame);
    const color = selected ? COLORS.elementSelected : baseColor;
    if (group) { setGroupColor(group, color); liftSelected(group, selected); }
    // Wireframe mode: batched LineSegments2 carries the visual, so push the
    // color into it as well. In solid/sections, the batched mesh is hidden
    // but we keep the base color in sync for toggle-back.
    eb.setBaseColor(id, color);
  });
  eb.flush();

  // Supports
  for (const [id, gizmo] of ctx.supportGizmos) {
    const selected = uiStore.selectedSupports.has(id);
    const color = selected ? COLORS.elementSelected : COLORS.support;
    setGroupColor(gizmo, color);
  }

  // Shells (plates + quads): selectedShells keys ("p{id}"/"q{id}") are
  // unambiguous, superseding the old opacity boost keyed on colliding
  // selectedElements ids.
  applyShellSelection(ctx);

  // Re-apply color map if active (syncSelection overwrites element colors)
  const dt = resultsStore.screen.diagram;
  if (resultsStore.screen.results3D && (dt === 'axialColor' || dt === 'colorMap' || dt === 'verification')) {
    // Import dynamically avoided — call syncColorMap3D from Viewport3D after syncSelection
    // The caller is responsible for re-applying color map.
    // We just set a flag so the caller knows.
    ctx.colorMapApplied = false; // force re-apply
  }
}

// ─── Local-axis triads (visual only) ─────────────────────────
//
// Draws an x/y/z triad on the selected member(s), plus every member when the
// "show all local axes" toggle is on. Always consumes computeLocalAxes3D as the
// source of truth — it never changes the axis convention. Single-instance group
// rebuilt on each call (same pattern as loadGroup).

export function syncLocalAxes(ctx: SceneSyncContext): void {
  if (!ctx.initialized) return;

  // Tear down the previous triad group.
  if (ctx.localAxesGroup) {
    ctx.localAxesParent.remove(ctx.localAxesGroup);
    disposeObject(ctx.localAxesGroup);
    ctx.localAxesGroup = null;
  }

  // When the viewport projects a planar (2D) model into XZ, the triads must be
  // built from the SAME projected scene coordinates the meshes span (PR [12]) —
  // otherwise they'd point along the raw model axes and disagree with the render.
  const project2D = projectFlag();

  const LABEL_CAP = 8;

  // ── MEMBER local axes (independent setting: localAxesMode3D) ──
  const memberMode = uiStore.localAxesMode3D;
  // 'always' on an arbitrarily large model would mean tens of thousands of
  // arrow objects rebuilt per model mutation — beyond this cap the mode is a
  // no-op (the 'selected' path still works on models of any size).
  const MAX_ALWAYS_TRIADS = 1500;
  const memberShowAll = memberMode === 'always' && modelStore.elements.size <= MAX_ALWAYS_TRIADS;
  // In 'always' mode the selection is deliberately NOT read: it isn't needed
  // (every member gets a triad, labels off), and reading it would make the
  // whole group dispose + rebuild on every selection click. In shells
  // select-mode the ids in selectedElements are plate/quad ids (colliding
  // counters) — never frame elements. And "When selected" means MANUALLY
  // selected only: result diagrams / result-query / AI highlight via
  // selectedElements too, but with elementSelectionManual=false — reviewing
  // diagrams must not flood the scene with triads.
  const selected = memberShowAll || uiStore.selectMode === 'shells' || !uiStore.elementSelectionManual
    ? new Set<number>()
    : uiStore.selectedElements;
  const labelSelected = selected.size > 0 && selected.size <= LABEL_CAP;
  const drawMembers = memberMode !== 'never' && (memberShowAll || selected.size > 0);

  const leftHandTriads = uiStore.axisConvention3D === 'leftHand';
  const group = new THREE.Group();
  group.name = 'localAxesContainer';

  /*
   * A piece selected whole (an arc, or a member a mesh cut) shows ONE triad, on its middle segment,
   * instead of one per segment: picking pieces, its segments are all selected with it. A segment
   * picked alone, or the 'always' setting, still shows each.
   */
  const pieceHidden = new Set<number>();
  if (!memberShowAll && selected.size > 1 && selected.size <= 5000 && uiStore.analysisMode === 'pro' && uiStore.memberPickScope === 'piece') {
    const seen = new Set<number>();
    for (const id of selected) {
      if (seen.has(id)) continue;
      const pc = piece(id);
      if (!pc || pc.segments.length <= 1) { seen.add(id); continue; }
      const ids = pc.segments.map((sg) => sg.elementId);
      for (const e of ids) seen.add(e);
      if (!ids.every((e) => selected.has(e))) continue;
      const keep = ids[Math.floor(ids.length / 2)]!;
      for (const e of ids) if (e !== keep) pieceHidden.add(e);
    }
  }

  if (drawMembers) for (const [id, elem] of visibleElements()) {
    const isSelected = selected.has(id);
    if (!memberShowAll && !isSelected) continue;
    if (pieceHidden.has(id)) continue;

    const nI = modelStore.nodes.get(elem.nodeI);
    const nJ = modelStore.nodes.get(elem.nodeJ);
    if (!nI || !nJ) continue;

    // Use the PROJECTED scene coordinates the mesh actually spans (2D → XZ),
    // so the triad shares the rendered member basis.
    const posI = projectNodeToScene(nI, project2D);
    const posJ = projectNodeToScene(nJ, project2D);

    let axes;
    try {
      // For a projected 2D model the basis comes purely from the projected
      // coordinates (no explicit localY/roll) — matching the rendered section.
      // For genuine 3D, mirror the solver exactly: explicit localY + section
      // rotation folded into the roll angle + the leftHand convention.
      const elemLocalY = (!project2D && elem.localYx !== undefined && elem.localYy !== undefined && elem.localYz !== undefined)
        ? { x: elem.localYx, y: elem.localYy, z: elem.localYz } : undefined;
      const secRot = modelStore.sections.get(elem.sectionId)?.rotation ?? 0;
      const roll = project2D ? undefined : (elem.rollAngle ?? 0) + secRot;
      axes = computeLocalAxes3D({ id: 0, ...posI }, { id: 0, ...posJ }, elemLocalY, roll, leftHandTriads);
    } catch {
      continue; // zero-length member — skip
    }

    const origin = new THREE.Vector3(
      (posI.x + posJ.x) / 2, (posI.y + posJ.y) / 2, (posI.z + posJ.z) / 2,
    );
    // Labels only on selected members, and only for a small selected set.
    group.add(createLocalAxesTriad(origin, axes, { withLabels: isSelected && labelSelected }));
  }

  // ── SHELL local axes / normals (independent setting: shellAxesMode3D) ──
  // In-plane x/y + normal (local z). Shells are always MANUALLY selected
  // (selectedShells is only set by click / table / box-select), so "When
  // selected" naturally shows just the picked shell — never a result flood.
  const shellMode = uiStore.shellAxesMode3D;
  const shellShowAll = shellMode === 'always';
  const selShells = uiStore.selectedShells;
  const drawShells = shellMode !== 'never' && (shellShowAll || selShells.size > 0 || uiStore.selectedPlates.size > 0);
  const shellLabel = selShells.size > 0 && selShells.size <= LABEL_CAP;
  // The plan draws a stair as a stair: its plates are hidden there, and so are their triads.
  const drawnApart = drawShells && uiStore.planView3D && uiStore.analysisMode === 'pro' ? circulationShellKeys() : null;
  if (drawShells) {
    const addShellTriad = (key: string, nodeIds: number[]) => {
      const isSel = selShells.has(key);
      if (!shellShowAll && !isSel) return;
      if (drawnApart?.has(key)) return;
      const verts = nodeIds.map(id => modelStore.nodes.get(id));
      if (verts.some(v => !v) || verts.length < 3) return;
      const axes = shellLocalAxes(verts as Array<{ x: number; y: number; z?: number }>);
      if (!axes) return;
      let cx = 0, cy = 0, cz = 0;
      for (const v of verts as Array<{ x: number; y: number; z?: number }>) { cx += v.x; cy += v.y; cz += v.z ?? 0; }
      const origin = new THREE.Vector3(cx / verts.length, cy / verts.length, cz / verts.length);
      group.add(createLocalAxesTriad(origin, axes, { withLabels: isSel && shellLabel }));
    };
    /*
     * A physical plate selected whole shows ONE triad: the plate's own axes (u along its outline's
     * first side, n its normal, v = n × u, as its results are read), at its centroid. Its mesh's
     * elements, all selected with it, would otherwise each draw theirs. 'Always' still draws every
     * element's: that setting asks for them.
     */
    const wholePlates = shellShowAll ? [] : physicalPlates().filter((pl) => uiStore.selectedPlates.has(pl.id));
    const ownedByWhole = new Set<string>();
    for (const pl of wholePlates) {
      for (const q of pl.group.members.quads ?? []) ownedByWhole.add(`q${q}`);
      for (const q of pl.group.members.plates ?? []) ownedByWhole.add(`p${q}`);
      const geo = plateGeometry(modelStore, pl.group);
      if (!geo) continue;
      const f = geo.frame;
      const pts = geo.outer;
      let per = 0, cx = 0, cy = 0, cz = 0;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
        per += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        cx += a[0]; cy += a[1]; cz += a[2];
      }
      const origin = new THREE.Vector3(cx / pts.length, cy / pts.length, cz / pts.length);
      const up = facingUp(f);
      group.add(createLocalAxesTriad(origin, { ex: up.u, ey: up.v, ez: up.n, L: per / pts.length } as never, { withLabels: wholePlates.length <= LABEL_CAP }));
    }
    for (const [id, plate] of visiblePlates()) if (!ownedByWhole.has(`p${id}`)) addShellTriad(`p${id}`, [...plate.nodes]);
    for (const [id, quad] of visibleQuads()) if (!ownedByWhole.has(`q${id}`)) addShellTriad(`q${id}`, [...quad.nodes]);
  }

  ctx.localAxesGroup = group;
  ctx.localAxesParent.add(group);
  // How many triads are drawn, for the e2e hooks (as `__loadFootprints` is for the load arrows).
  (window as unknown as { __localAxesTriads?: number }).__localAxesTriads = group.children.length;
}

/** Shell local frame: ex along node0→node1 edge, ez the face normal, ey = ez×ex.
 *  Visual only — mirrors the convention shells are assembled with, never changes
 *  it. Returns a LocalAxes3D-shaped triad sized to the element. */
function shellLocalAxes(
  verts: Array<{ x: number; y: number; z?: number }>,
): { ex: [number, number, number]; ey: [number, number, number]; ez: [number, number, number]; L: number } | null {
  const p = (v: { x: number; y: number; z?: number }) => new THREE.Vector3(v.x, v.y, v.z ?? 0);
  const a = p(verts[0]), b = p(verts[1]), c = p(verts[2]);
  const ex = new THREE.Vector3().subVectors(b, a);
  const L = ex.length();
  if (L < 1e-9) return null;
  ex.multiplyScalar(1 / L);
  const ez = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
  if (ez.length() < 1e-12) return null;
  ez.normalize();
  const ey = new THREE.Vector3().crossVectors(ez, ex).normalize();
  // Characteristic size = mean edge length, for a legible triad.
  let per = 0;
  for (let i = 0; i < verts.length; i++) per += p(verts[i]).distanceTo(p(verts[(i + 1) % verts.length]));
  return {
    ex: [ex.x, ex.y, ex.z], ey: [ey.x, ey.y, ey.z], ez: [ez.x, ez.y, ez.z],
    L: per / verts.length,
  };
}

// ─── Member-offset preview (visual only) ─────────────────────
//
// For every element carrying offset metadata, draw the ghost centerline, the
// offset analytical line, and the rigid arms. Mirrors the solver's ephemeral
// expansion (shared resolveOffsetWorldVectors) so the preview shows exactly
// where the analysis places the member. Single-instance group.

export function syncMemberOffsets(ctx: SceneSyncContext): void {
  if (!ctx.initialized) return;

  if (ctx.offsetVizGroup) {
    ctx.scene.remove(ctx.offsetVizGroup);
    disposeObject(ctx.offsetVizGroup);
    ctx.offsetVizGroup = null;
  }

  // Offsets are a genuine-3D feature (matches solver gating); skip projected 2D.
  if (projectFlag() || volumesOnly()) return;

  // Cheap early-out without materializing an array — this sync runs on every
  // model mutation tick (node drags) even when the feature isn't in use.
  let any = false;
  for (const e of modelStore.elements.values()) {
    if (hasMemberOffset(e)) { any = true; break; }
  }
  if (!any) return;

  const group = new THREE.Group();
  group.name = 'memberOffsetContainer';

  for (const elem of modelStore.elements.values()) {
    if (!hasMemberOffset(elem)) continue;
    const nI = modelStore.nodes.get(elem.nodeI);
    const nJ = modelStore.nodes.get(elem.nodeJ);
    if (!nI || !nJ) continue;
    const pI = { x: nI.x, y: nI.y, z: nI.z ?? 0 };
    const pJ = { x: nJ.x, y: nJ.y, z: nJ.z ?? 0 };

    // Solver-faithful axes (effectiveRoll, right-handed) — the preview's whole
    // point is showing where the ANALYSIS places the member.
    const sec = modelStore.sections.get(elem.sectionId);
    const off = resolveOffsetWorldVectors(elem, pI, pJ, sec?.rotation, false);
    if (!off) continue;
    group.add(createMemberOffsetViz(pI, pJ, off.i, off.j));
  }

  ctx.offsetVizGroup = group;
  ctx.scene.add(group);
}

// ─── Shell-offset preview (visual only) ──────────────────────
//
// For every offset shell, draw the rigid arms (base corner → offset corner)
// and the ghost outline of the offset surface. Mirrors the solver's per-corner
// helper-node expansion (same resolveShellOffsetGlobal) so the preview shows
// exactly where the analysis places the shell. Single-instance group.

const SHELL_OFFSET_COLOR = 0xffb347; // amber, matches member rigid arms

export function syncShellOffsets(ctx: SceneSyncContext): void {
  if (!ctx.initialized) return;

  if (ctx.shellOffsetVizGroup) {
    ctx.scene.remove(ctx.shellOffsetVizGroup);
    disposeObject(ctx.shellOffsetVizGroup);
    ctx.shellOffsetVizGroup = null;
  }

  // Offsets are a genuine-3D feature (matches solver gating); skip projected 2D.
  if (projectFlag() || volumesOnly()) return;

  // Drawn as members (`shell-members.ts`), a floor's shells show their offset only while selected:
  // every shell's arm and outline drew its mesh again.
  const merged = meshHidden();
  const shown = (key: string) => !merged || uiStore.selectedShells.has(key);
  const shellsWithOffset: Array<{ nodeIds: number[]; offset: import('../model/element-3d-metadata').ShellOffset }> = [];
  for (const [id, p] of modelStore.plates) if (hasShellOffset(p) && shown(`p${id}`)) shellsWithOffset.push({ nodeIds: [...p.nodes], offset: p.offset! });
  for (const [id, q] of modelStore.quads) if (hasShellOffset(q) && shown(`q${id}`)) shellsWithOffset.push({ nodeIds: [...q.nodes], offset: q.offset! });
  if (shellsWithOffset.length === 0) return;

  const group = new THREE.Group();
  group.name = 'shellOffsetContainer';
  const armMat = new THREE.LineBasicMaterial({ color: SHELL_OFFSET_COLOR });
  const ghostMat = new THREE.LineBasicMaterial({ color: SHELL_OFFSET_COLOR, transparent: true, opacity: 0.5 });

  // All the arms in one geometry and all the outlines in another: two draw calls, not two a shell.
  const arms: number[] = [], ghosts: number[] = [];
  for (const { nodeIds, offset } of shellsWithOffset) {
    const corners = nodeIds.map(id => modelStore.nodes.get(id));
    if (corners.some(c => !c)) continue;
    const cv = (corners as Array<{ x: number; y: number; z?: number }>).map(n => ({ x: n.x, y: n.y, z: n.z ?? 0 }));
    const v = resolveShellOffsetGlobal(offset, cv);
    if (!v) continue;
    // Rigid arms: base corner → offset corner.
    for (const c of cv) arms.push(c.x, c.y, c.z, c.x + v.x, c.y + v.y, c.z + v.z);
    // Ghost outline of the offset surface, its sides as segments.
    cv.forEach((c, k) => {
      const d = cv[(k + 1) % cv.length]!;
      ghosts.push(c.x + v.x, c.y + v.y, c.z + v.z, d.x + v.x, d.y + v.y, d.z + v.z);
    });
  }
  for (const [pts, mat] of [[arms, armMat], [ghosts, ghostMat]] as const) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const lines = new THREE.LineSegments(geo, mat);
    lines.raycast = () => {};
    group.add(lines);
  }

  ctx.shellOffsetVizGroup = group;
  ctx.scene.add(group);
}

/** A member of variable section draws from its sections along it (`create-element-mesh.ts`). */
function variableDrawing(elem: { variableSection?: { sectionJ: number; segments?: number } }, sec: Section | undefined): { sectionAt?: (t: number) => Section; variableSegments?: number } {
  const v = elem.variableSection;
  if (!v) return {};
  const plan = variableSectionPlan(sec, modelStore.sections.get(v.sectionJ));
  return plan.ok ? { sectionAt: plan.at, variableSegments: v.segments ?? DEFAULT_VARIABLE_SEGMENTS } : {};
}

function variableKey(elem: { variableSection?: { sectionJ: number; segments?: number } }): string {
  const v = elem.variableSection;
  if (!v) return '';
  const j = modelStore.sections.get(v.sectionJ);
  return `${v.sectionJ}:${v.segments ?? ''}:${j?.canonical?.kind === 'geometry-backed' ? j.canonical.digest : j?.name ?? ''}`;
}

/**
 * The signs of a member temperature, as the 2D drawing shows them. A uniform change (ΔTg) puts
 * the same sign on both sides: the member lengthens (+) or shortens (−). A gradient (∇T, the
 * bottom face's change minus the top's, top = the member's drawn local z) puts "+" on the warmer
 * face and "−" on the other: the member bends toward the colder one.
 */
function drawThermalSigns(
  batch: { addSign(pos: { x: number; y: number; z: number }, warmer: boolean): void },
  elem: Parameters<typeof memberLoadAxes>[0],
  nI: { x: number; y: number; z?: number }, nJ: { x: number; y: number; z?: number },
  a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number },
  dtUniform: number, dtGradient: number, project2D: boolean,
): void {
  if (Math.abs(dtUniform) < 0.01 && Math.abs(dtGradient) < 0.01) return;
  // The member's drawn local z, in the scene. A plane model drawn in 3D uses the 2D rule
  // (transverseSign: turned over for members drawn right to left or upward).
  let ez: [number, number, number] | null = null;
  if (project2D) {
    const dx = nJ.x - nI.x, dy = nJ.y - nI.y, L = Math.hypot(dx, dy);
    if (L < 1e-9) return;
    const zs = transverseSign(dx, dy);
    ez = [zs * (-dy / L), 0, zs * (dx / L)];
  } else {
    const ax = memberLoadAxes(elem, modelStore.nodes, modelStore.sections, uiStore.axisConvention3D === 'leftHand');
    if (ax) ez = [ax.ez[0], ax.ez[1], ax.ez[2]];
  }
  if (!ez) return;
  const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  const off = Math.max(0.1, Math.min(0.4, 0.08 * L));
  const at = (t: number, side: number, k: number) => ({
    x: a.x + (b.x - a.x) * t + ez![0] * off * side * k,
    y: a.y + (b.y - a.y) * t + ez![1] * off * side * k,
    z: a.z + (b.z - a.z) * t + ez![2] * off * side * k,
  });
  const ts = [0.15, 0.32, 0.5, 0.68, 0.85];
  if (Math.abs(dtUniform) >= 0.01) {
    for (const t of ts) for (const side of [1, -1]) batch.addSign(at(t, side, 1), dtUniform > 0);
  }
  if (Math.abs(dtGradient) >= 0.01) {
    // Outside the uniform signs when both are there.
    const k = Math.abs(dtUniform) >= 0.01 ? 2 : 1;
    // Positive: the bottom (−z) face is the warmer one.
    for (const t of ts) {
      batch.addSign(at(t, -1, k), dtGradient > 0);
      batch.addSign(at(t, 1, k), dtGradient < 0);
    }
  }
}
