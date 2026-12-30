import { baseLook, setBaseLook, type BaseLook } from './category-tone';
import * as THREE from 'three';
import { untrack } from 'svelte';
import { modelStore, resultsStore, uiStore } from '../store';
import { viewVisibility, visibleElements, visiblePlates, visibleQuads } from '../store/view-state.svelte';
import { viewCategories } from '../store/view-categories.svelte';
import { deformedView } from '../store/deformed-view.svelte';
import { eiOf } from '../engine/member-deflection';
import { solveStiffnessFactors } from '../engine/member-behaviour';
import { resolveShellOffsetGlobal } from '../engine/shell-offsets';
import type { Displacement3D, ElementForces3D } from '../engine/types-3d';
import type { Element } from '../store/model.svelte';
import type { DeformScale } from '../three/deform-materials';
import { finishOf, type MasonryFinish } from '../three/masonry-finish';
import { DeformedMembers, type MemberSolid } from '../three/deformed-members';
import { DeformedRide, type RidingDrawings } from './deformed-ride';
import { DeformedShells, type ShellDetail, type ShellSolid } from '../three/deformed-shells';
import { asBuiltRibElements, asBuiltShellKeys, asBuiltShown, buildingDetailSpecs, detailColour } from './building-detail';
import { drawnStairSteps } from './stair-steps-sync';
import { BUILDING_DETAIL, detailPieces, type DetailPiece } from '../three/slab-detail';
import { buildingView } from '../store/building-view.svelte';
import type { ElementsBatched } from '../three/elements-batched';
import { memberStations, type MemberStations } from '../three/member-stations';
import { movedMemberEnds } from '../engine/member-offsets';
import { COLORS } from '../three/selection-helpers';

type Pt = { x: number; y: number; z: number };

export interface DeformedField {
  displacements: readonly Displacement3D[];
  /** The static solve's member forces; none for a mode, an instant of a record or the quick view. */
  forces: readonly ElementForces3D[];
}

export interface RestScene {
  scene?: THREE.Object3D;
  /** What is drawn on the structure and goes where it goes. The line views leave it on the structure at rest, which stays in sight. */
  riding?: () => RidingDrawings;
  elementGroups: Map<number, THREE.Group>;
  shellGroups: Map<string, THREE.Group>;
  elementsBatched: ElementsBatched;
  /** The members' and shells' offset arms and outlines, which belong to the structure at rest. */
  offsetGuides?: () => ReadonlyArray<THREE.Object3D | null>;
}

/** The mesh at rest under a deformed one, in the line views. */
const REST_EDGE = 0.16, REST_FACE = 0.03;

const profileOf = (group: THREE.Group | undefined): THREE.Mesh | null =>
  (group?.children.find((c) => c instanceof THREE.Mesh && c.children.some((e) => e.userData.sectionEdge)) as THREE.Mesh | undefined) ?? null;

const faceOf = (group: THREE.Group | undefined): THREE.Mesh | null =>
  (group?.children.find((c) => c instanceof THREE.Mesh && c.userData.shellFace) as THREE.Mesh | undefined) ?? null;

/** The bond a wall is drawn with at rest: none while a result is painted on it. */
const bondOf = (mesh: THREE.Mesh | null): MasonryFinish | undefined => {
  const m = mesh?.material as THREE.MeshStandardMaterial | undefined;
  return m && !m.vertexColors ? finishOf(m) : undefined;
};

const colorOf = (mesh: THREE.Mesh | null): THREE.Color | null => (mesh ? (mesh.material as THREE.MeshStandardMaterial).color : null);

/** The model's volumes (members and shells) drawn deformed in place of the ones at rest, or in the line views its shells' surfaces. */
export class DeformedSolids {
  readonly group = new THREE.Group();
  readonly scale: DeformScale = { value: 0 };
  private readonly ride: DeformedRide;
  private members: DeformedMembers | null = null;
  private shells: DeformedShells | null = null;
  private readonly elements = new Map<number, Element>();
  private readonly shellKeys: string[] = [];
  private readonly volumes = uiStore.renderMode3D === 'sections';
  private readonly hidden = new Set<THREE.Object3D>();
  private readonly ribs: ReadonlySet<number>;
  private pieces: DetailPiece[] = [];
  private last: { field: DeformedField; disp: Map<number, Displacement3D>; forces: Map<number, ElementForces3D>; known: Map<number, MemberStations | null> } | null = null;
  private readonly faded = new Map<THREE.Material, BaseLook & { to: number }>();

  static key(projected: boolean): string {
    return `${uiStore.analysisMode}|${uiStore.renderMode3D}|${uiStore.planView3D}|${modelStore.modelVersion}|${viewVisibility.version}|${viewCategories.hiddenKey}|${deformedView.exact}|${projected}|${buildingView.stairs}`;
  }

  constructor(private readonly rest: RestScene, private readonly nodes: ReadonlyMap<number, { x: number; y: number; z?: number }>, field: DeformedField, readonly key: string, private readonly surfaceColor: () => number, private readonly projected = false) {
    this.group.name = 'deformed-solids';
    this.ribs = this.volumes && asBuiltShown() ? asBuiltRibElements() : new Set();
    if (this.volumes && uiStore.analysisMode === 'pro' && !uiStore.planView3D) {
      const d = buildingDetailSpecs(asBuiltShown());
      this.pieces = detailPieces(d.slabs, d.stairs, d.walls);
    }
    if (this.volumes && !viewCategories.isHidden('members')) this.buildMembers(field);
    this.buildShells(field);
    this.ride = new DeformedRide((this.volumes && rest.riding) || (() => ({ drawn: [], placed: [] })), (id) => this.at(id), (ids, f) => this.motion([...ids].map((id) => modelStore.elements.get(id)!), f), this.pieces.filter((p) => p.load));
    if (this.ride.group.children.length) this.group.add(this.ride.group);
    this.ride.move(field);
    this.hideRest();
  }

  /** Whether this member is drawn here, so nothing else has to draw it. */
  has(id: number): boolean { return this.elements.has(id) || this.ribs.has(id); }

  setScale(scale: number): void { this.scale.value = scale; this.ride.to(scale); }

  private at(id: number): Pt | null {
    const n = this.nodes.get(id);
    return n ? { x: n.x, y: n.y, z: n.z ?? 0 } : null;
  }

  /** How these members move, each worked out once for a field: the volumes and what stands on them ask for the same ones. */
  private motion(elements: Iterable<Element>, field: DeformedField): Map<number, MemberStations> {
    if (this.last?.field !== field) {
      this.last = { field, disp: new Map(field.displacements.map((d) => [d.nodeId, d])), forces: new Map(field.forces.map((f) => [f.elementId, f])), known: new Map() };
    }
    const { known } = this.last, out = new Map<number, MemberStations>();
    for (const e of elements) {
      if (!known.has(e.id)) known.set(e.id, this.stationsOf(e, this.last.disp, this.last.forces.get(e.id)));
      const s = known.get(e.id);
      if (s) out.set(e.id, s);
    }
    return out;
  }

  private stationsOf(e: Element, disp: ReadonlyMap<number, Displacement3D>, f: ElementForces3D | undefined): MemberStations | null {
    const nodeI = this.at(e.nodeI), nodeJ = this.at(e.nodeJ), dispI = disp.get(e.nodeI), dispJ = disp.get(e.nodeJ);
    if (!nodeI || !nodeJ || !dispI || !dispJ) return null;
    const section = modelStore.sections.get(e.sectionId);
    const ends = this.projected ? { pI: nodeI, pJ: nodeJ, dI: dispI, dJ: dispJ } : movedMemberEnds(e, nodeI, nodeJ, dispI, dispJ, section?.rotation);
    return memberStations(e, {
      nodeI: ends.pI, nodeJ: ends.pJ, dispI: ends.dI, dispJ: ends.dJ, quick: !deformedView.exact, roll: (e.rollAngle ?? 0) + (section?.rotation ?? 0),
      ...(f ? { forces: f, ei: eiOf(modelStore.materials.get(e.materialId), section, modelStore.analysis, solveStiffnessFactors(modelStore.model, e.id)) } : {}),
    });
  }

  private buildMembers(field: DeformedField): void {
    const drawn = [...visibleElements().values()].filter((e) => !this.ribs.has(e.id) && profileOf(this.rest.elementGroups.get(e.id)));
    const stations = this.motion(drawn, field);
    const solids: MemberSolid[] = [];
    for (const e of drawn) {
      const s = stations.get(e.id), mesh = profileOf(this.rest.elementGroups.get(e.id))!;
      if (!s) continue;
      this.elements.set(e.id, e);
      solids.push({
        id: e.id, nodeI: this.at(e.nodeI)!, nodeJ: this.at(e.nodeJ)!, stations: s, mesh,
        edges: (mesh.children.find((c) => c.userData.sectionEdge) as THREE.LineSegments | undefined) ?? null,
        frame: mesh.userData.physicalConcrete ? 'world' : 'profile',
        color: () => colorOf(profileOf(this.rest.elementGroups.get(e.id))) ?? colorOf(mesh)!,
      });
    }
    if (!solids.length) return;
    this.members = new DeformedMembers(solids, this.scale);
    this.group.add(this.members.group);
  }

  private buildShells(field: DeformedField): void {
    const hidden = viewCategories.isHidden('shells');
    if (hidden && !this.pieces.some((p) => !p.load)) return;
    const covered = this.volumes && asBuiltShown() ? asBuiltShellKeys() : new Set<string>();
    const moved = new Set(field.displacements.map((d) => d.nodeId));
    const solids: ShellSolid[] = [];
    const surface = new THREE.Color();
    const add = (key: string, s: { nodes: readonly number[]; thickness: number; offset?: import('../model/element-3d-metadata').ShellOffset }) => {
      const corners = s.nodes.map((id) => this.at(id));
      if (corners.some((c) => !c) || !s.nodes.some((id) => moved.has(id))) return;
      const group = this.rest.shellGroups.get(key), face = faceOf(group);
      if (this.volumes) {
        if (!covered.has(key) && group?.userData.asBuilt === 'covered') { this.shellKeys.push(key); return; }
        if (!face && !covered.has(key)) return;
      }
      this.shellKeys.push(key);
      const offset = this.volumes && s.offset ? resolveShellOffsetGlobal(s.offset, corners as Pt[]) : null;
      solids.push({
        key, ...(hidden || covered.has(key) ? { bare: true } : {}), nodes: s.nodes, corners: corners as Pt[], thickness: s.thickness,
        ...(offset ? { offset } : {}),
        ...(this.volumes && face && group?.userData.asBuilt === 'net' ? { net: face.geometry } : {}),
        color: this.volumes ? () => colorOf(faceOf(this.rest.shellGroups.get(key))) ?? colorOf(face) ?? surface : () => surface.setHex(this.surfaceColor()),
        ...(this.volumes ? { masonry: () => bondOf(faceOf(this.rest.shellGroups.get(key))) } : {}),
      });
    };
    for (const [id, q] of hidden ? modelStore.quads : visibleQuads()) add(`q${id}`, q);
    for (const [id, p] of hidden ? modelStore.plates : visiblePlates()) add(`p${id}`, p);
    if (!solids.length) return;
    this.shells = new DeformedShells(solids, field.displacements, {
      look: this.volumes ? 'solid' : 'surface', curved: deformedView.exact,
      edgeColor: this.volumes ? COLORS.solidEdge! : this.surfaceColor(),
    }, this.scale, this.volumes ? this.details(hidden) : []);
    this.group.add(this.shells.group);
  }

  /** The slabs' and stairs' drawings as built, and the steps over the flights, on the shells that carry them. */
  private details(shellsHidden: boolean): ShellDetail[] {
    const out: ShellDetail[] = [];
    for (const p of this.pieces) {
      if (p.load) continue;
      const on = p.of.flatMap((id) => { const m = modelStore.model.groups.get(id)?.members; return [...(m?.quads ?? []).map((q) => `q${q}`), ...(m?.plates ?? []).map((q) => `p${q}`)]; });
      out.push({ triangles: p.triangles, segments: p.lines, on, color: () => this.toneOf(p.of) ?? new THREE.Color(p.color) });
    }
    if (shellsHidden) return out;
    for (const [plate, g] of this.steps()) {
      const [faces, lines] = g.children as [THREE.Mesh, THREE.LineSegments];
      out.push({
        triangles: Array.from(faces.geometry.getAttribute('position').array), segments: Array.from(lines.geometry.getAttribute('position').array),
        on: g.userData.on as string[], color: () => colorOf((this.steps().get(plate) ?? g).children[0] as THREE.Mesh)!,
      });
    }
    return out;
  }

  private steps(): ReadonlyMap<number, THREE.Group> {
    const parent = this.rest.shellGroups.values().next().value?.parent;
    return parent ? drawnStairSteps(parent) : new Map();
  }

  private toneOf(groups: readonly number[]): THREE.Color | undefined {
    const c = untrack(() => detailColour(groups));
    return c === undefined ? undefined : new THREE.Color(c);
  }

  /** The same volumes moved by another field: another combination, another mode, the next instant. */
  move(field: DeformedField): void {
    for (const [id, s] of this.motion(this.elements.values(), field)) this.members!.setStations(id, s);
    this.shells?.setDisplacements(field.displacements);
    this.ride.move(field);
  }

  recolor(): void {
    this.ride.recolor((of) => this.toneOf(of));
    this.members?.recolor();
    this.shells?.recolor();
  }

  private fadeShell(key: string): void {
    const picked = uiStore.selectedShells.has(key);
    for (const c of this.rest.shellGroups.get(key)?.children ?? []) {
      const m = (c as THREE.Mesh).material as THREE.Material | undefined;
      const to = c.userData.shellEdge ? REST_EDGE : c.userData.shellFace ? REST_FACE : null;
      if (!m || to === null || picked === !this.faded.has(m)) continue;
      if (picked) { this.unfade(m); continue; }
      this.faded.set(m, { ...baseLook(m), to });
      setBaseLook(m, { transparent: true, opacity: to });
    }
  }

  private unfade(m: THREE.Material): void {
    const was = this.faded.get(m);
    if (was && baseLook(m).opacity === was.to) setBaseLook(m, { opacity: was.opacity, transparent: was.transparent });
    this.faded.delete(m);
  }

  /** Keep what is drawn deformed from being drawn at rest too: gone under the volumes, their axes left as the reference, and faint under the lines. */
  hideRest(): void {
    untrack(() => this.ride.follow());
    for (const g of this.rest.offsetGuides?.() ?? []) if (g) g.visible = false;
    if (!this.volumes) {
      if (uiStore.renderMode3D !== 'wireframe') return;
      for (const key of this.shellKeys) this.fadeShell(key);
      this.rest.elementsBatched.setReference(true, 1.5);
      return;
    }
    for (const id of this.elements.keys()) { const g = this.rest.elementGroups.get(id); if (g) g.visible = false; }
    for (const key of this.shellKeys) { const g = this.rest.shellGroups.get(key); if (g) g.visible = false; }
    const outlines = [...this.rest.shellGroups].filter(([key]) => key[0] === 'O' || key[0] === 'P').map(([, g]) => g);
    for (const o of [...outlines, ...this.steps().values(), this.rest.scene?.getObjectByName(BUILDING_DETAIL)]) if (o?.visible) { this.hidden.add(o); o.visible = false; }
    this.rest.elementsBatched.setReference(true);
    this.rest.elementsBatched.mesh.visible = !viewCategories.isHidden('members');
  }

  dispose(): void {
    this.group.removeFromParent();
    this.ride.dispose();
    for (const o of this.hidden) o.visible = true;
    this.members?.dispose();
    this.shells?.dispose();
    for (const g of this.rest.offsetGuides?.() ?? []) if (g) g.visible = true;
    for (const m of [...this.faded.keys()]) this.unfade(m);
    if (!this.volumes) { this.rest.elementsBatched.setReference(false); return; }
    const apart = resultsStore.diagramType === 'despiece';
    for (const id of this.elements.keys()) { const g = this.rest.elementGroups.get(id); if (g) g.visible = !apart; }
    for (const key of this.shellKeys) { const g = this.rest.shellGroups.get(key); if (g) g.visible = true; }
    this.rest.elementsBatched.setReference(false);
    this.rest.elementsBatched.mesh.visible = !apart && uiStore.renderMode3D === 'wireframe';
  }
}
