import * as THREE from 'three';
import type { Displacement3D } from '../engine/types-3d';
import { CarrierIndex, type Anchor, type CarrierLine } from './carrier-index';
import type { MemberStations } from './member-stations';
import { ShellField, type ShellPatch } from './shell-field';

type Pt = { x: number; y: number; z: number };

export interface RiderLine extends CarrierLine { id: number }

/** An arrow's end this near the structure, m, is the one it acts on. */
const TOUCH = 0.3;

type Numbers = Float32Array | Float64Array;

interface Moved {
  base: Numbers; at: Numbers; disp: Float32Array;
  anchors: Array<Anchor | null>;
  /** Of vertices that stand between two anchors, which two of them and the second one's share, three numbers each. */
  between?: Float64Array;
  write: (at: Numbers) => void;
}

/**
 * Drawings moved whole with whatever they stand on, without turning: the loads' arrows and their
 * values. The deformed shape carries them so that they stay on the structure that took them.
 */
export class Riders {
  private readonly field: ShellField;
  private readonly index: CarrierIndex;
  private readonly moved: Moved[] = [];
  private stations: ReadonlyMap<number, MemberStations> = new Map();
  private scale = 0;

  constructor(shells: readonly ShellPatch[], private readonly lines: readonly RiderLine[], curved: boolean) {
    this.field = new ShellField(shells, curved);
    this.index = new CarrierIndex(this.field.frames, shells.map((_, i) => i), lines);
  }

  add(root: THREE.Object3D): void {
    root.updateMatrixWorld(true);
    const known = new Map<string, Anchor | null>();
    const id = (p: Pt) => `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)}`;
    const anchor = (p: Pt) => {
      const k = id(p);
      let a = known.get(k);
      if (a === undefined) known.set(k, (a = this.index.nearest(p)));
      return a;
    };
    const parts: Array<{ base: Numbers; write: Moved['write'] }> = [];
    root.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) {
        const m = o.instanceMatrix, base = new Float32Array(o.count * 3);
        for (let i = 0; i < o.count; i++) for (let k = 0; k < 3; k++) base[i * 3 + k] = m.array[i * 16 + 12 + k]!;
        parts.push({ base, write: (at) => { for (let i = 0; i < o.count; i++) for (let k = 0; k < 3; k++) m.array[i * 16 + 12 + k] = at[i * 3 + k]!; m.needsUpdate = true; } });
      } else if (o instanceof THREE.Sprite) {
        parts.push({ base: new Float64Array(o.position.toArray()), write: (at) => { o.position.fromArray(at); } });
      } else if (o instanceof THREE.LineSegments || o instanceof THREE.Mesh) {
        const p = o.geometry.getAttribute('position') as THREE.BufferAttribute;
        const base = Float32Array.from(p.array);
        if (o instanceof THREE.LineSegments) this.arrows(base, known, id);
        parts.push({ base, write: (at) => { (p.array as Float32Array).set(at); p.needsUpdate = true; } });
      }
    });
    for (const { base, write } of parts) {
      const anchors = Array.from({ length: base.length / 3 }, (_, i) => anchor({ x: base[i * 3]!, y: base[i * 3 + 1]!, z: base[i * 3 + 2]! }));
      this.moved.push({ base, at: base.slice(), write, anchors, disp: new Float32Array(base.length) });
    }
  }

  /** Drawings moved as one by what is nearest to where they are placed. */
  addPlaced(objects: Iterable<THREE.Object3D>): void {
    for (const o of objects) {
      const base = new Float64Array(o.position.toArray());
      this.moved.push({ base, at: new Float64Array(3), disp: new Float32Array(3), anchors: [this.index.nearest(o.position)], write: (at) => { o.position.fromArray(at); } });
    }
  }

  /** A mesh that hangs between points of the structure, each vertex moved by its two in their shares. */
  addBetween(mesh: THREE.Mesh, between: (p: Pt) => { from: Pt; to: Pt; share: number }): void {
    const p = mesh.geometry.getAttribute('position') as THREE.BufferAttribute, base = Float32Array.from(p.array), n = base.length / 3;
    const anchors: Array<Anchor | null> = [], known = new Map<string, number>(), stand = new Float64Array(base.length);
    const anchor = (q: Pt) => {
      const k = `${q.x.toFixed(4)},${q.y.toFixed(4)},${q.z.toFixed(4)}`;
      let i = known.get(k);
      if (i === undefined) known.set(k, (i = anchors.push(this.index.nearest(q)) - 1));
      return i;
    };
    for (let i = 0; i < n; i++) {
      const b = between({ x: base[i * 3]!, y: base[i * 3 + 1]!, z: base[i * 3 + 2]! });
      stand[i * 3] = anchor(b.from); stand[i * 3 + 1] = anchor(b.to); stand[i * 3 + 2] = b.share;
    }
    this.moved.push({ base, at: new Float32Array(base.length), disp: new Float32Array(base.length), anchors, between: stand, write: (at) => { (p.array as Float32Array).set(at); p.needsUpdate = true; mesh.geometry.computeVertexNormals(); } });
  }

  /** Both ends of an arrow move with the one that touches the structure. */
  private arrows(base: Float32Array, known: Map<string, Anchor | null>, id: (p: Pt) => string): void {
    const p = (i: number): Pt => ({ x: base[i * 3]!, y: base[i * 3 + 1]!, z: base[i * 3 + 2]! });
    for (let i = 0; i + 1 < base.length / 3; i += 2) {
      const ends = [p(i), p(i + 1)], at = ends.map((e) => this.index.nearest(e));
      const near = (at[0]?.distance ?? Infinity) <= (at[1]?.distance ?? Infinity) ? 0 : 1;
      if (!((at[near]?.distance ?? Infinity) < TOUCH)) continue;
      const other = id(ends[1 - near]!);
      known.set(id(ends[near]!), at[near]!);
      if (!((at[1 - near]?.distance ?? Infinity) < 1e-3)) known.set(other, at[near]!);
    }
  }

  move(displacements: readonly Displacement3D[], stations: ReadonlyMap<number, MemberStations>): void {
    this.field.set(displacements);
    this.stations = stations;
    for (const m of this.moved) {
      if (!m.between) { m.anchors.forEach((a, i) => this.read(a, m.disp, i * 3)); continue; }
      const u = new Float32Array(m.anchors.length * 3);
      m.anchors.forEach((a, i) => this.read(a, u, i * 3));
      for (let i = 0; i < m.disp.length; i += 3) {
        const from = m.between[i]! * 3, to = m.between[i + 1]! * 3, t = m.between[i + 2]!;
        for (let k = 0; k < 3; k++) m.disp[i + k] = u[from + k]! * (1 - t) + u[to + k]! * t;
      }
    }
    this.to(this.scale, true);
  }

  private read(a: Anchor | null, out: Float32Array, o: number): void {
    out[o] = out[o + 1] = out[o + 2] = 0;
    if (!a) return;
    if (a.kind === 'shell') { this.field.at(a.i, a.a, a.b, out, null, o); return; }
    const s = this.stations.get(this.lines[a.i]!.id);
    if (!s) return;
    const x = a.a * (s.xi.length - 1), i = Math.min(s.xi.length - 2, Math.floor(x)), f = x - i;
    for (let k = 0; k < 3; k++) out[o + k] = s.u[i * 3 + k]! * (1 - f) + s.u[(i + 1) * 3 + k]! * f;
  }

  to(scale: number, force = false): void {
    if (scale === this.scale && !force) return;
    this.scale = scale;
    for (const m of this.moved) {
      for (let i = 0; i < m.at.length; i++) m.at[i] = m.base[i]! + scale * m.disp[i]!;
      m.write(m.at);
    }
  }

  /** Put everything back where it was. */
  release(): void { this.to(0); }
}
