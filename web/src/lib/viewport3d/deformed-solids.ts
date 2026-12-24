import * as THREE from 'three';
import { modelStore, resultsStore, uiStore } from '../store';
import { viewVisibility, visibleElements, visiblePlates, visibleQuads } from '../store/view-state.svelte';
import { viewCategories } from '../store/view-categories.svelte';
import { deformedView } from '../store/deformed-view.svelte';
import { eiOf } from '../engine/member-deflection';
import { resolveShellOffsetGlobal } from '../engine/shell-offsets';
import type { Displacement3D, ElementForces3D } from '../engine/types-3d';
import type { Element } from '../store/model.svelte';
import type { DeformScale } from '../three/deform-materials';
import { DeformedMembers, type MemberSolid } from '../three/deformed-members';
import { DeformedShells, type ShellSolid } from '../three/deformed-shells';
import type { ElementsBatched } from '../three/elements-batched';
import { memberStations, type MemberStations } from '../three/member-stations';

type Pt = { x: number; y: number; z: number };

export interface DeformedField {
  displacements: readonly Displacement3D[];
  /** The static solve's member forces; none for a mode, an instant of a record or the quick view. */
  forces: readonly ElementForces3D[];
}

export interface RestScene {
  elementGroups: Map<number, THREE.Group>;
  shellGroups: Map<string, THREE.Group>;
  elementsBatched: ElementsBatched;
}

const profileOf = (group: THREE.Group | undefined): THREE.Mesh | null =>
  (group?.children.find((c) => c instanceof THREE.Mesh && c.children.some((e) => e.userData.sectionEdge)) as THREE.Mesh | undefined) ?? null;

const faceOf = (group: THREE.Group | undefined): THREE.Mesh | null =>
  (group?.children.find((c) => c instanceof THREE.Mesh && c.userData.shellFace) as THREE.Mesh | undefined) ?? null;

const colorOf = (mesh: THREE.Mesh | null): THREE.Color | null => (mesh ? (mesh.material as THREE.MeshStandardMaterial).color : null);

/** The model's volumes (members and shells) drawn deformed in place of the ones at rest, or in the line views its shells' surfaces. */
export class DeformedSolids {
  readonly group = new THREE.Group();
  readonly scale: DeformScale = { value: 0 };
  private members: DeformedMembers | null = null;
  private shells: DeformedShells | null = null;
  private readonly elements = new Map<number, Element>();
  private readonly shellKeys: string[] = [];
  private readonly volumes = uiStore.renderMode3D === 'sections';

  static key(projected: boolean): string {
    return `${uiStore.renderMode3D}|${uiStore.planView3D}|${modelStore.modelVersion}|${viewVisibility.version}|${viewCategories.hiddenKey}|${deformedView.exact}|${projected}`;
  }

  constructor(private readonly rest: RestScene, private readonly nodes: ReadonlyMap<number, { x: number; y: number; z?: number }>, field: DeformedField, readonly key: string, private readonly surfaceColor: () => number) {
    this.group.name = 'deformed-solids';
    if (this.volumes && !viewCategories.isHidden('members')) this.buildMembers(field);
    if (!viewCategories.isHidden('shells')) this.buildShells(field);
    this.hideRest();
  }

  /** Whether this member is drawn here, so nothing else has to draw it. */
  has(id: number): boolean { return this.elements.has(id); }

  private at(id: number): Pt | null {
    const n = this.nodes.get(id);
    return n ? { x: n.x, y: n.y, z: n.z ?? 0 } : null;
  }

  private motion(elements: Iterable<Element>, field: DeformedField): Map<number, MemberStations> {
    const disp = new Map(field.displacements.map((d) => [d.nodeId, d]));
    const forces = new Map(field.forces.map((f) => [f.elementId, f]));
    const out = new Map<number, MemberStations>();
    for (const e of elements) {
      const nodeI = this.at(e.nodeI), nodeJ = this.at(e.nodeJ), dispI = disp.get(e.nodeI), dispJ = disp.get(e.nodeJ);
      if (!nodeI || !nodeJ || !dispI || !dispJ) continue;
      const section = modelStore.sections.get(e.sectionId), f = forces.get(e.id);
      const s = memberStations(e, {
        nodeI, nodeJ, dispI, dispJ, quick: !deformedView.exact, roll: (e.rollAngle ?? 0) + (section?.rotation ?? 0),
        ...(f ? { forces: f, ei: eiOf(modelStore.materials.get(e.materialId), section, modelStore.analysis) } : {}),
      });
      if (s) out.set(e.id, s);
    }
    return out;
  }

  private buildMembers(field: DeformedField): void {
    const drawn = [...visibleElements().values()].filter((e) => profileOf(this.rest.elementGroups.get(e.id)));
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
    const moved = new Set(field.displacements.map((d) => d.nodeId));
    const solids: ShellSolid[] = [];
    const surface = new THREE.Color();
    const add = (key: string, s: { nodes: readonly number[]; thickness: number; offset?: import('../model/element-3d-metadata').ShellOffset }) => {
      const corners = s.nodes.map((id) => this.at(id));
      if (corners.some((c) => !c) || !s.nodes.some((id) => moved.has(id))) return;
      const group = this.rest.shellGroups.get(key), face = faceOf(group);
      if (this.volumes) {
        if (!face || group!.userData.asBuilt === 'covered') return;
        this.shellKeys.push(key);
      }
      const offset = this.volumes && s.offset ? resolveShellOffsetGlobal(s.offset, corners as Pt[]) : null;
      solids.push({
        key, nodes: s.nodes, corners: corners as Pt[], thickness: s.thickness,
        ...(offset ? { offset } : {}),
        ...(this.volumes && group!.userData.asBuilt === 'net' ? { net: face!.geometry } : {}),
        color: this.volumes ? () => colorOf(faceOf(this.rest.shellGroups.get(key))) ?? colorOf(face)! : () => surface.setHex(this.surfaceColor()),
      });
    };
    for (const [id, q] of visibleQuads()) add(`q${id}`, q);
    for (const [id, p] of visiblePlates()) add(`p${id}`, p);
    if (!solids.length) return;
    this.shells = new DeformedShells(solids, field.displacements, {
      look: this.volumes ? 'solid' : 'surface', curved: deformedView.exact,
      edgeColor: this.volumes ? 0x12202e : this.surfaceColor(),
    }, this.scale);
    this.group.add(this.shells.group);
  }

  /** The same volumes moved by another field: another combination, another mode, the next instant. */
  move(field: DeformedField): void {
    for (const [id, s] of this.motion(this.elements.values(), field)) this.members!.setStations(id, s);
    this.shells?.setDisplacements(field.displacements);
  }

  recolor(): void {
    this.members?.recolor();
    this.shells?.recolor();
  }

  /** Keep what is drawn deformed from being drawn at rest too; the members' axes stay as the reference. */
  hideRest(): void {
    if (!this.volumes) return;
    for (const id of this.elements.keys()) { const g = this.rest.elementGroups.get(id); if (g) g.visible = false; }
    for (const key of this.shellKeys) { const g = this.rest.shellGroups.get(key); if (g) g.visible = false; }
    this.rest.elementsBatched.setReference(true);
    this.rest.elementsBatched.mesh.visible = !viewCategories.isHidden('members');
  }

  dispose(): void {
    this.group.removeFromParent();
    this.members?.dispose();
    this.shells?.dispose();
    if (!this.volumes) return;
    const apart = resultsStore.diagramType === 'despiece';
    for (const id of this.elements.keys()) { const g = this.rest.elementGroups.get(id); if (g) g.visible = !apart; }
    for (const key of this.shellKeys) { const g = this.rest.shellGroups.get(key); if (g) g.visible = true; }
    this.rest.elementsBatched.setReference(false);
    this.rest.elementsBatched.mesh.visible = !apart && uiStore.renderMode3D === 'wireframe';
  }
}
