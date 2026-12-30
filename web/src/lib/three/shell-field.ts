import * as THREE from 'three';
import type { Displacement3D } from '../engine/types-3d';

type Pt = { x: number; y: number; z: number };

/** What a shell's movement is read from: its nodes, where they are and where its mid-surface is from them. */
export interface ShellPatch { nodes: readonly number[]; corners: readonly Pt[]; offset?: Pt }

export interface Frame {
  n: THREE.Vector3; corners: THREE.Vector3[]; mid: THREE.Vector3; h: number;
  /** Two directions in its plane, and the corners after the first along them. */
  e1: THREE.Vector3; e2: THREE.Vector3; flat: Float64Array;
}
const V = (p: Pt) => new THREE.Vector3(p.x, p.y, p.z);

export function frameOf(s: ShellPatch): Frame {
  const corners = s.corners.map(V);
  const n = new THREE.Vector3().subVectors(corners[1]!, corners[0]!).cross(new THREE.Vector3().subVectors(corners[2]!, corners[0]!));
  if (n.lengthSq() < 1e-24) n.set(0, 0, 1); else n.normalize();
  const e1 = new THREE.Vector3().subVectors(corners[1]!, corners[0]!).normalize(), e2 = new THREE.Vector3().crossVectors(n, e1);
  const flat = new Float64Array(6), r = new THREE.Vector3();
  for (let k = 1; k < corners.length; k++) { r.subVectors(corners[k]!, corners[0]!); flat[k * 2 - 2] = r.dot(e1); flat[k * 2 - 1] = r.dot(e2); }
  const mid = s.offset ? V(s.offset) : new THREE.Vector3();
  const h = mid.dot(n);
  return { n, corners, mid: mid.addScaledVector(n, -h), h, e1, e2, flat };
}

/** Shares of the corners at a point: bilinear on a quad, barycentric on a triangle. */
export function cornerShares(count: number, a: number, b: number): number[] {
  return count === 4 ? [(1 - a) * (1 - b), a * (1 - b), a * b, (1 - a) * b] : [1 - a - b, a, b];
}

/** The nearest point of the shell itself to one that may lie past its edges, where its movement is not known. */
export function withinShell(count: number, a: number, b: number): [number, number] {
  const x = Math.min(1, Math.max(0, a)), y = Math.min(1, Math.max(0, b));
  return [x, count === 4 ? y : Math.min(y, 1 - x)];
}

/** Floats per shell: four corners' displacement and director tilt, then four edges' end slopes beyond the chord, and length. */
const MOTION = 36, TILT = 12, BEND = 24;

function writeMotion(out: Float64Array, at: number, s: ShellPatch, f: Frame, byNode: ReadonlyMap<number, Displacement3D>, curved: boolean): void {
  const count = s.nodes.length, { x: nx, y: ny, z: nz } = f.n;
  for (let i = 0; i < count; i++) {
    const q = byNode.get(s.nodes[i]!), d = at + i * 3, t = d + TILT;
    const rx = q?.rx ?? 0, ry = q?.ry ?? 0, rz = q?.rz ?? 0;
    out[d] = q?.ux ?? 0; out[d + 1] = q?.uy ?? 0; out[d + 2] = q?.uz ?? 0;
    out[t] = ry * nz - rz * ny; out[t + 1] = rz * nx - rx * nz; out[t + 2] = rx * ny - ry * nx;
  }
  if (!curved) return;
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count, a = f.corners[i]!, b = f.corners[j]!, e = at + BEND + i * 3;
    const ex = b.x - a.x, ey = b.y - a.y, ez = b.z - a.z, len = Math.hypot(ex, ey, ez);
    if (len < 1e-9) { out[e] = out[e + 1] = out[e + 2] = 0; continue; }
    const across = (k: number) => out[at + k * 3]! * nx + out[at + k * 3 + 1]! * ny + out[at + k * 3 + 2]! * nz;
    const slope = (k: number) => -(out[at + TILT + k * 3]! * ex + out[at + TILT + k * 3 + 1]! * ey + out[at + TILT + k * 3 + 2]! * ez) / len;
    const chord = (across(j) - across(i)) / len;
    out[e] = slope(i) - chord; out[e + 1] = slope(j) - chord; out[e + 2] = len;
  }
}

/** How far the surface leaves the flat patch of its `count` corners, along its normal: `m[at…]` holds each edge's end slopes beyond its chord, and its length. */
export function patchBend(m: ArrayLike<number>, at: number, count: number, a: number, b: number): number {
  const edge = (k: number, t: number, back: number) => m[at + k * 3 + 2]! * t * back * (m[at + k * 3]! * back - m[at + k * 3 + 1]! * t);
  if (count === 4) return (1 - b) * edge(0, a, 1 - a) + a * edge(1, b, 1 - b) + b * edge(2, 1 - a, a) + (1 - a) * edge(3, 1 - b, b);
  const c = 1 - a - b;
  return edge(0, a, c) + edge(1, b, a) + edge(2, c, b);
}

/** Where a point stands on a shell's mid-surface: the inverse of its corner shares. */
export function locate(f: Frame, p: THREE.Vector3): [number, number] {
  const { e1, e2 } = f, c0 = f.corners[0]!, dx = p.x - c0.x, dy = p.y - c0.y, dz = p.z - c0.z;
  const px = dx * e1.x + dy * e1.y + dz * e1.z, py = dx * e2.x + dy * e2.y + dz * e2.z;
  const x1 = f.flat[0]!, y1 = f.flat[1]!, x2 = f.flat[2]!, y2 = f.flat[3]!, x3 = f.flat[4]!, y3 = f.flat[5]!;
  if (f.corners.length === 3) {
    const det = x1 * y2 - x2 * y1 || 1e-12;
    return [(px * y2 - x2 * py) / det, (x1 * py - px * y1) / det];
  }
  let a = 0.5, b = 0.5;
  for (let k = 0; k < 8; k++) {
    const rx = a * (1 - b) * x1 + a * b * x2 + (1 - a) * b * x3 - px, ry = a * (1 - b) * y1 + a * b * y2 + (1 - a) * b * y3 - py;
    const xa = (1 - b) * x1 + b * x2 - b * x3, ya = (1 - b) * y1 + b * y2 - b * y3;
    const xb = -a * x1 + a * x2 + (1 - a) * x3, yb = -a * y1 + a * y2 + (1 - a) * y3;
    const det = xa * yb - xb * ya;
    if (Math.abs(det) < 1e-14) break;
    const da = (rx * yb - xb * ry) / det, db = (xa * ry - rx * ya) / det;
    a -= da;
    b -= db;
    if (Math.abs(da) + Math.abs(db) < 1e-13) break;
  }
  return [a, b];
}

/** The movement of every shell under a field, read at any point of any of them. */
export class ShellField {
  readonly frames: Frame[];
  private readonly m: Float64Array;

  constructor(readonly shells: readonly ShellPatch[], private readonly curved: boolean) {
    this.frames = shells.map(frameOf);
    this.m = new Float64Array(shells.length * MOTION);
  }

  set(displacements: readonly Displacement3D[]): void {
    const byNode = new Map(displacements.map((d) => [d.nodeId, d]));
    this.shells.forEach((s, i) => writeMotion(this.m, i * MOTION, s, this.frames[i]!, byNode, this.curved));
  }

  /** The displacement at (a, b) of shell `i` into `disp`, and its director's tilt into `tilt`, both from `o` on. */
  at(i: number, a: number, b: number, disp: Float32Array, tilt: Float32Array | null, o: number): void {
    const m = this.m, at = i * MOTION, n = this.frames[i]!.n, four = this.shells[i]!.nodes.length === 4;
    const w0 = four ? (1 - a) * (1 - b) : 1 - a - b, w1 = four ? a * (1 - b) : a, w2 = four ? a * b : b, w3 = four ? (1 - a) * b : 0;
    const up = this.curved ? patchBend(m, at + BEND, four ? 4 : 3, a, b) : 0;
    for (let k = 0; k < 3; k++) {
      const c = at + k, t = c + TILT;
      disp[o + k] = w0 * m[c]! + w1 * m[c + 3]! + w2 * m[c + 6]! + w3 * m[c + 9]! + up * (k === 0 ? n.x : k === 1 ? n.y : n.z);
      if (tilt) tilt[o + k] = w0 * m[t]! + w1 * m[t + 3]! + w2 * m[t + 6]! + w3 * m[t + 9]!;
    }
  }
}
