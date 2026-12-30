import * as THREE from 'three';
import { CarrierIndex } from './carrier-index';
import type { Frame, ShellField } from './shell-field';
import { sliceSegments, sliceTriangles } from './slice-soup';

/** What is drawn riding on some of the shells: a flight's steps, a slab's ribs or planks. */
export interface ShellDetail {
  /** Three floats a vertex, in place. */
  triangles: readonly number[];
  segments?: readonly number[];
  /** Keys of the shells that carry it. */
  on: readonly string[];
  color: () => THREE.Color;
}

/** Vertices with the three points of the grid that move each of them, and their shares. */
export interface GridPart { position: number[]; normal: number[]; nodes: number[]; shares: number[] }

interface Carrier { shell: number; a: number; b: number; across: number; along: THREE.Vector3; sign: number }

const SHARE = 2 ** 20, MOTION = 2 ** 36, MARGIN = 0.05;
const U = 6, V = 7, W = 8;

/**
 * A drawing over some shells, moved by a grid of triangles laid on them in plan. Everything over one
 * triangle moves with it as a whole, so nothing in the drawing opens or runs through its neighbour,
 * however coarse the grid or large the scale.
 */
export class DetailGrid {
  readonly faces: GridPart = { position: [], normal: [], nodes: [], shares: [] };
  readonly lines: GridPart = { position: [], normal: [], nodes: [], shares: [] };
  readonly n = new THREE.Vector3();
  readonly center = new THREE.Vector3();
  private readonly index: CarrierIndex;
  private readonly ids = new Map<number, number>();
  private readonly carriers: Carrier[] = [];
  private x0 = 0; private y0 = 0; private dx = 1; private dy = 1; private nx = 1; private ny = 1;
  private motion = new Float64Array(0);

  constructor(d: ShellDetail, on: readonly number[], private readonly frames: readonly Frame[], curved: boolean, room: number) {
    const box = new THREE.Box3(), p = new THREE.Vector3(), t = d.triangles;
    for (let i = 0; i + 2 < t.length; i += 3) box.expandByPoint(p.set(t[i]!, t[i + 1]!, t[i + 2]!));
    const own = this.under(box.clone().expandByScalar(MARGIN), on);
    this.index = new CarrierIndex(frames, own);
    const raw = flatFaces(t), s = d.segments ?? [], ends: number[][] = [];
    for (let i = 0; i + 2 < s.length; i += 3) ends.push([s[i]!, s[i + 1]!, s[i + 2]!, 0, 0, 1]);
    const side = own.reduce((sum, i) => { const c = frames[i]!.corners; return sum + c[0]!.distanceTo(c[1]!) + c[1]!.distanceTo(c[2]!); }, 0) / (2 * own.length);
    this.x0 = box.min.x; this.y0 = box.min.y;
    const lx = Math.max(1e-6, box.max.x - box.min.x), ly = Math.max(1e-6, box.max.y - box.min.y);
    for (let step = Math.max(MARGIN, curved ? side / 2 : side); ; step *= 1.5) {
      this.nx = Math.max(1, Math.ceil(lx / step - 1e-6)); this.ny = Math.max(1, Math.ceil(ly / step - 1e-6));
      this.dx = lx / this.nx; this.dy = ly / this.ny;
      const cuts = [[U, this.nx], [V, this.ny], [W, this.nx + this.ny]].map(([at, n]) => ({ at: at!, levels: Array.from({ length: n! - 1 }, (_, k) => k + 1) }));
      const faces = sliceTriangles(raw.map((v) => this.onGrid(v)), ...cuts);
      if (faces.length > room && this.nx + this.ny > 2) continue;
      this.take(this.faces, faces, 3);
      this.take(this.lines, cuts.reduce((l, c) => sliceSegments(l, c.at, c.levels), ends.map((v) => this.onGrid(v))), 2);
      break;
    }
  }

  /** Of the shells that may carry it, those in its place: a stair's shells are its flights' and its landings', each in a plane of its own. */
  private under(box: THREE.Box3, on: readonly number[]): readonly number[] {
    const c = new THREE.Vector3(), centre = (i: number) => { c.set(0, 0, 0); for (const q of this.frames[i]!.corners) c.add(q); return c.divideScalar(this.frames[i]!.corners.length); };
    const inside = on.filter((i) => box.containsPoint(centre(i))), own = inside.length ? inside : on;
    for (const i of own) { this.center.add(centre(i)); this.n.addScaledVector(this.frames[i]!.n, this.frames[i]!.n.z < 0 ? -1 : 1); }
    this.center.divideScalar(own.length);
    if (this.n.z < 0.1 * own.length) this.n.set(0, 0, 1); else this.n.normalize();
    return own;
  }

  private onGrid(v: readonly number[]): number[] {
    const at = (x: number) => { const r = Math.round(x); return Math.abs(x - r) < 1e-7 ? r : x; };
    const u = at((v[0]! - this.x0) / this.dx), w = at((v[1]! - this.y0) / this.dy);
    return [...v, u, w, at(u + w)];
  }

  private take(part: GridPart, verts: readonly number[][], each: number): void {
    for (let k = 0; k + each <= verts.length; k += each) {
      let u = 0, v = 0;
      for (let j = 0; j < each; j++) { u += verts[k + j]![U]! / each; v += verts[k + j]![V]! / each; }
      const i = Math.min(this.nx - 1, Math.max(0, Math.floor(u))), j = Math.min(this.ny - 1, Math.max(0, Math.floor(v))), low = u - i + v - j <= 1;
      const nodes = low ? [this.node(i, j), this.node(i + 1, j), this.node(i, j + 1)] : [this.node(i + 1, j + 1), this.node(i, j + 1), this.node(i + 1, j)];
      for (let q = 0; q < each; q++) {
        const p = verts[k + q]!, a = p[U]! - i, b = p[V]! - j;
        part.position.push(p[0]!, p[1]!, p[2]!);
        part.normal.push(p[3]!, p[4]!, p[5]!);
        part.nodes.push(...nodes);
        // Rounded, so that two triangles that meet at a point give it the same shares to the last digit.
        for (const s of low ? [1 - a - b, a, b] : [a + b - 1, 1 - a, 1 - b]) part.shares.push(Math.round(s * SHARE) / SHARE);
      }
    }
  }

  private node(i: number, j: number): number {
    const key = j * (this.nx + 1) + i, known = this.ids.get(key);
    if (known !== undefined) return known;
    const { n, center: c } = this, x = this.x0 + i * this.dx, y = this.y0 + j * this.dy;
    const at = new THREE.Vector3(x, y, c.z - (n.x * (x - c.x) + n.y * (y - c.y)) / n.z);
    const on = this.index.nearest(at, Infinity, Infinity)!, f = this.frames[on.i]!, along = at.clone();
    const w = f.corners.length === 4 ? [(1 - on.a) * (1 - on.b), on.a * (1 - on.b), on.a * on.b, (1 - on.a) * on.b] : [1 - on.a - on.b, on.a, on.b];
    f.corners.forEach((q, k) => along.addScaledVector(q, -w[k]!));
    const across = along.dot(n);
    this.carriers.push({ shell: on.i, a: on.a, b: on.b, across, along: along.addScaledVector(n, -across), sign: f.n.dot(n) < 0 ? -1 : 1 });
    this.ids.set(key, this.carriers.length - 1);
    return this.carriers.length - 1;
  }

  /** Read the grid's movement: past the edge of the shells it goes on straight from there. */
  set(field: ShellField): void {
    const u = new Float32Array(3), t = new Float32Array(3), { n } = this, N = [n.x, n.y, n.z];
    if (this.motion.length !== this.carriers.length * 6) this.motion = new Float64Array(this.carriers.length * 6);
    this.carriers.forEach((c, i) => {
      field.at(c.shell, c.a, c.b, u, t, 0);
      const down = (t[0]! * c.along.x + t[1]! * c.along.y + t[2]! * c.along.z) * c.sign;
      for (let k = 0; k < 3; k++) {
        this.motion[i * 6 + k] = Math.round((u[k]! + c.across * c.sign * t[k]! - down * N[k]!) * MOTION) / MOTION;
        this.motion[i * 6 + 3 + k] = Math.round(c.sign * t[k]! * MOTION) / MOTION;
      }
    });
  }

  write(part: GridPart, disp: Float32Array, tilt: Float32Array, from: number): void {
    const { nodes, shares } = part, m = this.motion;
    for (let v = 0; v < nodes.length; v += 3) {
      const a = nodes[v]! * 6, b = nodes[v + 1]! * 6, c = nodes[v + 2]! * 6, p = shares[v]!, q = shares[v + 1]!, r = shares[v + 2]!, o = from * 3 + v;
      for (let k = 0; k < 3; k++) {
        disp[o + k] = p * m[a + k]! + q * m[b + k]! + r * m[c + k]!;
        tilt[o + k] = p * m[a + 3 + k]! + q * m[b + 3 + k]! + r * m[c + 3 + k]!;
      }
    }
  }
}

function flatFaces(t: readonly number[]): number[][] {
  const out: number[][] = [], e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (let i = 0; i + 8 < t.length; i += 9) {
    e1.set(t[i + 3]! - t[i]!, t[i + 4]! - t[i + 1]!, t[i + 5]! - t[i + 2]!);
    e2.set(t[i + 6]! - t[i]!, t[i + 7]! - t[i + 1]!, t[i + 8]! - t[i + 2]!);
    e1.cross(e2);
    if (e1.lengthSq() < 1e-20) continue;
    e1.normalize();
    for (const k of [0, 3, 6]) out.push([t[i + k]!, t[i + k + 1]!, t[i + k + 2]!, e1.x, e1.y, e1.z]);
  }
  return out;
}
