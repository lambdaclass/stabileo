import * as THREE from 'three';
import type { Displacement3D } from '../engine/types-3d';
import { CarrierIndex, type Anchor, type CarrierLine } from './carrier-index';
import type { MemberStations } from './member-stations';
import { ShellField, type ShellPatch } from './shell-field';

type Pt = { x: number; y: number; z: number };

export interface RiderLine extends CarrierLine { id: number }

/** An arrow's end this near the structure, m, is the one it acts on. */
const TOUCH = 0.3;
/** This near, m, a point is on the structure. */
const ON = 1e-3;

/** A number for each place in a box, the same for two points a fraction of a millimetre apart. */
function placeIn(box: THREE.Box3): (x: number, y: number, z: number) => number {
  const S = 2 ** 17, { min, max } = box, q = (S - 1) / Math.max(1, max.x - min.x, max.y - min.y, max.z - min.z);
  const at = (v: number, lo: number) => Math.min(S - 1, Math.max(0, Math.round((v - lo) * q)));
  return (x, y, z) => (at(x, min.x) * S + at(y, min.y)) * S + at(z, min.z);
}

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
    const parts: Array<{ base: Numbers; arrows?: boolean; write: Moved['write'] }> = [];
    root.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) {
        const m = o.instanceMatrix, base = new Float32Array(o.count * 3);
        for (let i = 0; i < o.count; i++) for (let k = 0; k < 3; k++) base[i * 3 + k] = m.array[i * 16 + 12 + k]!;
        parts.push({ base, write: (at) => { for (let i = 0; i < o.count; i++) for (let k = 0; k < 3; k++) m.array[i * 16 + 12 + k] = at[i * 3 + k]!; m.needsUpdate = true; o.boundingSphere = o.boundingBox = null; } });
      } else if (o instanceof THREE.Sprite) {
        parts.push({ base: new Float64Array(o.position.toArray()), write: (at) => { o.position.fromArray(at); } });
      } else if (o instanceof THREE.LineSegments || o instanceof THREE.Mesh) {
        const p = o.geometry.getAttribute('position') as THREE.BufferAttribute;
        const base = Float32Array.from(p.array);
        parts.push({ base, arrows: o instanceof THREE.LineSegments, write: (at) => { (p.array as Float32Array).set(at); p.needsUpdate = true; o.geometry.boundingSphere = o.geometry.boundingBox = null; } });
      }
    });
    const box = new THREE.Box3(), v = new THREE.Vector3();
    for (const { base } of parts) for (let i = 0; i < base.length; i += 3) box.expandByPoint(v.set(base[i]!, base[i + 1]!, base[i + 2]!));
    if (box.isEmpty()) return;
    const id = placeIn(box), known = new Map<number, Anchor | null>();
    for (const { base, arrows } of parts) if (arrows) this.arrows(base, known, id);
    for (const { base, write } of parts) {
      const anchors = Array.from({ length: base.length / 3 }, (_, i) => {
        const x = base[i * 3]!, y = base[i * 3 + 1]!, z = base[i * 3 + 2]!, k = id(x, y, z);
        let a = known.get(k);
        if (a === undefined) known.set(k, (a = this.index.nearest({ x, y, z })));
        return a;
      });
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

  /** The members something here stands on. */
  lineIds(): Set<number> {
    const out = new Set<number>();
    for (const m of this.moved) for (const a of m.anchors) if (a?.kind === 'line') out.add(this.lines[a.i]!.id);
    return out;
  }

  /** A mesh that hangs between points of the structure, each vertex moved by its two in their shares: with nothing `within` reach of the second, by the first alone. */
  addBetween(mesh: THREE.Mesh, between: (p: Pt) => { from: Pt; to: Pt; share: number; within?: number }): void {
    const p = mesh.geometry.getAttribute('position') as THREE.BufferAttribute, base = Float32Array.from(p.array), n = base.length / 3;
    const anchors: Array<Anchor | null> = [], known = new Map<string, number>(), stand = new Float64Array(base.length);
    const anchor = (q: Pt, within?: number) => {
      const k = `${q.x.toFixed(4)},${q.y.toFixed(4)},${q.z.toFixed(4)}`;
      let i = known.get(k);
      if (i === undefined) known.set(k, (i = anchors.push(this.index.nearest(q, within)) - 1));
      return i;
    };
    for (let i = 0; i < n; i++) {
      const b = between({ x: base[i * 3]!, y: base[i * 3 + 1]!, z: base[i * 3 + 2]! });
      const from = anchor(b.from, b.within), to = anchor(b.to, b.within);
      stand[i * 3] = from; stand[i * 3 + 1] = anchors[to] ? to : from; stand[i * 3 + 2] = b.share;
    }
    this.moved.push({ base, at: new Float32Array(base.length), disp: new Float32Array(base.length), anchors, between: stand, write: (at) => { (p.array as Float32Array).set(at); p.needsUpdate = true; } });
  }

  /** Both ends of an arrow move with the one that touches the structure. */
  private arrows(base: Numbers, known: Map<number, Anchor | null>, id: (x: number, y: number, z: number) => number): void {
    for (let i = 0; i + 5 < base.length; i += 6) {
      const p = { x: base[i]!, y: base[i + 1]!, z: base[i + 2]! }, q = { x: base[i + 3]!, y: base[i + 4]!, z: base[i + 5]! };
      let a = this.index.nearest(p, ON), b = this.index.nearest(q, ON);
      if (!a && !b) {
        a = this.index.nearest(p, TOUCH);
        b = this.index.nearest(q, TOUCH);
        if (a && b) { if (a.distance <= b.distance) b = null; else a = null; }
      }
      if (!a && !b) continue;
      known.set(id(p.x, p.y, p.z), a ?? b);
      known.set(id(q.x, q.y, q.z), b ?? a);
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
