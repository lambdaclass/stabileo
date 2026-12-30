import * as THREE from 'three';
import { visibleElements, visiblePlates, visibleQuads } from '../store/view-state.svelte';
import { deformedView } from '../store/deformed-view.svelte';
import { Riders, type RiderLine } from '../three/deformed-riders';
import type { MemberStations } from '../three/member-stations';
import type { ShellPatch } from '../three/shell-field';
import type { DetailPiece } from '../three/slab-detail';
import { evenLevels, sliceTriangles } from '../three/slice-soup';
import type { DeformedField } from './deformed-solids';

type Pt = { x: number; y: number; z: number };

export interface RidingDrawings {
  /** Moved point by point: the loads and the labels. */
  drawn: ReadonlyArray<THREE.Object3D | null | undefined>;
  /** Moved whole by where they are placed: the supports and the footings. */
  placed: readonly THREE.Object3D[];
}

const WALL_PIECES = 8;

/** Moves with the deformed shape what is drawn on the structure and is not part of it: loads, labels, supports, and the stairs and walls that are only loads. */
export class DeformedRide {
  readonly group = new THREE.Group();
  private riders: Riders | null = null;
  private on: THREE.Object3D[] = [];
  private lines: ReadonlySet<number> = new Set();
  private field: DeformedField = { displacements: [], forces: [] };
  private scale = 0;
  private taken = false;
  private readonly meshes: Array<{ of: readonly number[]; own: THREE.Color; mesh: THREE.Mesh; between: NonNullable<DetailPiece['between']> }> = [];

  constructor(
    private readonly riding: () => RidingDrawings,
    private readonly nodeAt: (id: number) => Pt | null,
    private readonly motion: (ids: ReadonlySet<number>, f: DeformedField) => ReadonlyMap<number, MemberStations>,
    loads: readonly DetailPiece[],
  ) {
    for (const p of loads) {
      const own = new THREE.Color(p.color), geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(alongCut(p.triangles), 3));
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: own, roughness: 0.85, side: THREE.DoubleSide, flatShading: true, transparent: true, opacity: 0.3, depthWrite: false }));
      mesh.frustumCulled = false;
      mesh.raycast = () => {};
      this.group.add(mesh);
      this.meshes.push({ of: p.of, own, mesh, between: p.between ?? ((q) => ({ from: q, to: q, share: 0 })) });
    }
  }

  /** Take up the drawings there are now, if they were drawn again since. */
  follow(): void {
    const { drawn, placed } = this.riding();
    const roots = drawn.filter((o): o is THREE.Object3D => !!o && o.children.length > 0);
    const now = [...roots.flatMap((o) => [o, ...o.children]), ...placed];
    if (this.taken && now.length === this.on.length && now.every((o, i) => o === this.on[i])) return;
    this.riders?.release();
    this.taken = true;
    this.on = now;
    this.riders = null;
    this.lines = new Set();
    if (!now.length && !this.meshes.length) return;
    const shells: ShellPatch[] = [], lines: RiderLine[] = [];
    for (const s of [...visibleQuads().values(), ...visiblePlates().values()]) {
      const corners = s.nodes.map((id) => this.nodeAt(id));
      if (corners.every((c): c is Pt => c !== null)) shells.push({ nodes: s.nodes, corners });
    }
    for (const e of visibleElements().values()) {
      const a = this.nodeAt(e.nodeI), b = this.nodeAt(e.nodeJ);
      if (a && b) lines.push({ id: e.id, a, b });
    }
    this.riders = new Riders(shells, lines, deformedView.exact);
    for (const o of roots) this.riders.add(o);
    this.riders.addPlaced(placed);
    for (const m of this.meshes) this.riders.addBetween(m.mesh, m.between);
    this.lines = this.riders.lineIds();
    this.move(this.field);
    this.riders.to(this.scale);
  }

  move(field: DeformedField): void {
    this.field = field;
    this.riders?.move(field.displacements, this.motion(this.lines, field));
  }

  to(scale: number): void { this.scale = scale; this.riders?.to(scale); }

  recolor(tone: (of: readonly number[]) => THREE.Color | undefined): void {
    for (const { of, own, mesh } of this.meshes) (mesh.material as THREE.MeshStandardMaterial).color.copy(tone(of) ?? own);
  }

  dispose(): void {
    this.riders?.release();
    this.riders = null;
    this.on = [];
    for (const { mesh } of this.meshes) { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); }
  }
}

/** Triangles cut along the longer side of their plan, so a wall follows the beam it stands on. */
function alongCut(t: readonly number[]): number[] {
  const verts: number[][] = [];
  for (let i = 0; i + 2 < t.length; i += 3) verts.push([t[i]!, t[i + 1]!, t[i + 2]!]);
  const range = (k: number) => { let lo = Infinity, hi = -Infinity; for (const v of verts) { lo = Math.min(lo, v[k]!); hi = Math.max(hi, v[k]!); } return [lo, hi] as const; };
  const [x, y] = [range(0), range(1)], k = x[1] - x[0] >= y[1] - y[0] ? 0 : 1, [lo, hi] = k === 0 ? x : y;
  return sliceTriangles(verts, { at: k, levels: evenLevels(WALL_PIECES).map((s) => lo + s * (hi - lo)) }).flat();
}
