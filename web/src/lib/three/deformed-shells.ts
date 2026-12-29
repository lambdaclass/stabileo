import * as THREE from 'three';
import type { Displacement3D } from '../engine/types-3d';
import { shellMaterials, type DeformScale } from './deform-materials';
import { evenLevels, sliceTriangles } from './slice-soup';

type Pt = { x: number; y: number; z: number };

export interface ShellSolid {
  key: string;
  nodes: readonly number[];
  corners: readonly Pt[];
  thickness: number;
  /** Where its mid-surface is from its nodes, global. */
  offset?: Pt;
  /** Its volume as built, in place, when beams or columns take part of it. */
  net?: THREE.BufferGeometry;
  color: () => THREE.Color;
}

export interface DeformedShellsOptions {
  /** `solid` draws its thickness; `surface`, its mid-surface, see-through. */
  look: 'solid' | 'surface';
  /** Edges curved by the nodes' rotations, as the members' are; else straight between displaced nodes. */
  curved: boolean;
  edgeColor: number;
}

const MAX_VERTICES = 350_000;
const MAX_PIECES = 6;

interface Frame { n: THREE.Vector3; corners: THREE.Vector3[]; mid: THREE.Vector3; h: number }
const V = (p: Pt) => new THREE.Vector3(p.x, p.y, p.z);

function frameOf(s: ShellSolid): Frame {
  const corners = s.corners.map(V);
  const n = new THREE.Vector3().subVectors(corners[1]!, corners[0]!).cross(new THREE.Vector3().subVectors(corners[2]!, corners[0]!));
  if (n.lengthSq() < 1e-24) n.set(0, 0, 1); else n.normalize();
  const mid = s.offset ? V(s.offset) : new THREE.Vector3();
  const h = mid.dot(n);
  return { n, corners, mid: mid.addScaledVector(n, -h), h };
}

/** Shares of the corners at a point: bilinear on a quad, barycentric on a triangle. */
export function cornerShares(count: number, a: number, b: number): number[] {
  return count === 4 ? [(1 - a) * (1 - b), a * (1 - b), a * b, (1 - a) * b] : [1 - a - b, a, b];
}

/** Floats per shell: four corners' displacement and director tilt, then four edges' end slopes beyond the chord, and length. */
const MOTION = 36, TILT = 12, BEND = 24;

function writeMotion(out: Float64Array, at: number, s: ShellSolid, f: Frame, byNode: ReadonlyMap<number, Displacement3D>, curved: boolean): void {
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
function locate(f: Frame, p: THREE.Vector3): [number, number] {
  const [c0, c1, c2, c3] = f.corners as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3 | undefined];
  const e1 = new THREE.Vector3().subVectors(c1, c0).normalize(), e2 = new THREE.Vector3().crossVectors(f.n, e1);
  const flat = (q: THREE.Vector3): [number, number] => { const r = new THREE.Vector3().subVectors(q, c0); return [r.dot(e1), r.dot(e2)]; };
  const [px, py] = flat(p), [x1, y1] = flat(c1), [x2, y2] = flat(c2);
  if (!c3) {
    const det = x1 * y2 - x2 * y1 || 1e-12;
    return [(px * y2 - x2 * py) / det, (x1 * py - px * y1) / det];
  }
  const [x3, y3] = flat(c3);
  let a = 0.5, b = 0.5;
  for (let k = 0; k < 8; k++) {
    const rx = a * (1 - b) * x1 + a * b * x2 + (1 - a) * b * x3 - px, ry = a * (1 - b) * y1 + a * b * y2 + (1 - a) * b * y3 - py;
    const xa = (1 - b) * x1 + b * x2 - b * x3, ya = (1 - b) * y1 + b * y2 - b * y3;
    const xb = -a * x1 + a * x2 + (1 - a) * x3, yb = -a * y1 + a * y2 + (1 - a) * y3;
    const det = xa * yb - xb * ya;
    if (Math.abs(det) < 1e-14) break;
    a -= (rx * yb - xb * ry) / det;
    b -= (xa * ry - rx * ya) / det;
  }
  return [a, b];
}

/** The edges where a shell's side is seen: those no shell in its plane, as thick and as high, goes on from. */
function openEdges(shells: readonly ShellSolid[], frames: readonly Frame[]): boolean[][] {
  const at = new Map<string, number[]>();
  const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  shells.forEach((s, i) => s.nodes.forEach((a, k) => {
    const id = key(a, s.nodes[(k + 1) % s.nodes.length]!);
    const l = at.get(id);
    if (l) l.push(i); else at.set(id, [i]);
  }));
  return shells.map((s, i) => s.nodes.map((a, k) => !at.get(key(a, s.nodes[(k + 1) % s.nodes.length]!))!.some((j) => {
    if (j === i || Math.abs(shells[j]!.thickness - s.thickness) > 1e-6) return false;
    const along = frames[i]!.n.dot(frames[j]!.n);
    return Math.abs(along) > 0.985 && Math.abs(frames[j]!.h * Math.sign(along) - frames[i]!.h) < 1e-6;
  })));
}

export function shellPieces(count: number, curved: boolean): number {
  return curved ? Math.max(1, Math.min(MAX_PIECES, Math.floor(Math.sqrt(MAX_VERTICES / 12 / Math.max(1, count))))) : 1;
}

class Soup {
  readonly shell: number[] = [];
  readonly uv: number[] = [];
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly director: number[] = [];

  push(i: number, f: Frame, a: number, b: number, h: number, n: readonly number[], at?: readonly number[]): void {
    this.shell.push(i);
    this.uv.push(a, b);
    if (at) this.position.push(at[0]!, at[1]!, at[2]!);
    else {
      const w = cornerShares(f.corners.length, a, b);
      let x = f.mid.x + f.n.x * h, y = f.mid.y + f.n.y * h, z = f.mid.z + f.n.z * h;
      f.corners.forEach((c, k) => { x += w[k]! * c.x; y += w[k]! * c.y; z += w[k]! * c.z; });
      this.position.push(x, y, z);
    }
    this.normal.push(n[0]!, n[1]!, n[2]!);
    this.director.push(f.n.x, f.n.y, f.n.z, h);
  }
}

const EDGE_ENDS: Record<number, Array<[[number, number], [number, number]]>> = {
  4: [[[0, 0], [1, 0]], [[1, 0], [1, 1]], [[1, 1], [0, 1]], [[0, 1], [0, 0]]],
  3: [[[0, 0], [1, 0]], [[1, 0], [0, 1]], [[0, 1], [0, 0]]],
};

function gridTriangles(count: number, pieces: number): Array<[number, number]> {
  const out: Array<[number, number]> = [], at = (i: number, j: number): [number, number] => [i / pieces, j / pieces];
  for (let i = 0; i < pieces; i++) for (let j = 0; j < (count === 4 ? pieces : pieces - i); j++) {
    out.push(at(i, j), at(i + 1, j), at(i, j + 1));
    if (count === 4 || j < pieces - i - 1) out.push(at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
  }
  return out;
}

export class DeformedShells {
  readonly group = new THREE.Group();
  private readonly frames: Frame[];
  private readonly parts: Array<{ soup: Soup; geo: THREE.BufferGeometry }> = [];
  private readonly materials: THREE.Material[];

  constructor(private readonly shells: readonly ShellSolid[], displacements: readonly Displacement3D[], private readonly opts: DeformedShellsOptions, scale: DeformScale) {
    this.group.userData = { type: 'deformedShells' };
    this.frames = shells.map(frameOf);
    const pieces = shellPieces(shells.length, opts.curved);
    const faces = new Soup(), lines = new Soup();
    const open = opts.look === 'solid' ? openEdges(shells, this.frames) : [];
    shells.forEach((s, i) => {
      if (opts.look === 'solid' && s.net) this.netFaces(faces, s, i, pieces);
      else this.wholeFaces(faces, s, i, pieces, open[i]);
      this.outline(lines, s, i, pieces);
    });
    const { face, edge } = shellMaterials(scale, opts.look, opts.edgeColor);
    this.materials = [face, edge];
    this.add(new THREE.Mesh(this.geometry(faces, true), face));
    this.add(new THREE.LineSegments(this.geometry(lines, false), edge));
    this.setDisplacements(displacements);
    this.recolor();
  }

  private wholeFaces(soup: Soup, s: ShellSolid, i: number, pieces: number, open?: readonly boolean[]): void {
    const f = this.frames[i]!, up = f.n.toArray(), down = f.n.clone().negate().toArray(), half = open ? Math.max(s.thickness, 1e-4) / 2 : 0;
    const tris = gridTriangles(s.nodes.length, pieces);
    for (const [a, b] of tris) soup.push(i, f, a, b, f.h + half, up);
    if (!open) return;
    for (let t = 0; t < tris.length; t += 3) for (const k of [0, 2, 1]) soup.push(i, f, ...tris[t + k]!, f.h - half, down);
    EDGE_ENDS[s.nodes.length]!.forEach(([p, q], k) => {
      if (!open[k]) return;
      const e = new THREE.Vector3().subVectors(f.corners[(k + 1) % s.nodes.length]!, f.corners[k]!).normalize();
      const out = new THREE.Vector3().crossVectors(e, f.n).toArray();
      const at = (t: number): [number, number] => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      for (let c = 0; c < pieces; c++) {
        const a = at(c / pieces), b = at((c + 1) / pieces), lo = f.h - half, hi = f.h + half;
        soup.push(i, f, ...a, lo, out); soup.push(i, f, ...b, lo, out); soup.push(i, f, ...b, hi, out);
        soup.push(i, f, ...a, lo, out); soup.push(i, f, ...b, hi, out); soup.push(i, f, ...a, hi, out);
      }
    });
  }

  private netFaces(soup: Soup, s: ShellSolid, i: number, pieces: number): void {
    const f = this.frames[i]!, g = s.net!.index ? s.net!.toNonIndexed() : s.net!;
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), at = new THREE.Vector3();
    let verts: number[][] = [];
    for (let k = 0; k < p.count; k++) {
      at.fromBufferAttribute(p, k);
      const [a, b] = locate(f, at);
      verts.push([a, b, at.x, at.y, at.z, n.getX(k), n.getY(k), n.getZ(k)]);
    }
    if (g !== s.net) g.dispose();
    const levels = evenLevels(pieces);
    verts = sliceTriangles(sliceTriangles(verts, 0, levels), 1, levels);
    const c0 = f.corners[0]!;
    for (const v of verts) {
      const h = (v[2]! - c0.x) * f.n.x + (v[3]! - c0.y) * f.n.y + (v[4]! - c0.z) * f.n.z;
      soup.push(i, f, v[0]!, v[1]!, h, v.slice(5), v.slice(2, 5));
    }
  }

  private outline(soup: Soup, s: ShellSolid, i: number, pieces: number): void {
    const f = this.frames[i]!, half = Math.max(s.thickness, 1e-4) / 2;
    const heights = this.opts.look === 'solid' ? (s.net ? this.netHeights(s, f) : [f.h + half, f.h - half]) : [f.h];
    for (const h of heights) for (const [p, q] of EDGE_ENDS[s.nodes.length]!) for (let c = 0; c < pieces; c++) for (const t of [c / pieces, (c + 1) / pieces]) {
      soup.push(i, f, p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, h, [0, 0, 1]);
    }
  }

  private netHeights(s: ShellSolid, f: Frame): number[] {
    const p = s.net!.getAttribute('position'), c0 = f.corners[0]!;
    let lo = Infinity, hi = -Infinity;
    for (let k = 0; k < p.count; k++) {
      const h = (p.getX(k) - c0.x) * f.n.x + (p.getY(k) - c0.y) * f.n.y + (p.getZ(k) - c0.z) * f.n.z;
      if (h < lo) lo = h;
      if (h > hi) hi = h;
    }
    return [lo, hi];
  }

  private geometry(soup: Soup, lit: boolean): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), count = soup.shell.length;
    g.setAttribute('position', new THREE.Float32BufferAttribute(soup.position, 3));
    if (lit) {
      g.setAttribute('normal', new THREE.Float32BufferAttribute(soup.normal, 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    }
    g.setAttribute('aDirector', new THREE.Float32BufferAttribute(soup.director, 4));
    g.setAttribute('aDisp', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('aTilt', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    soup.position.length = soup.normal.length = soup.director.length = 0;
    this.parts.push({ soup, geo: g });
    return g;
  }

  private add(o: THREE.Mesh | THREE.LineSegments): void {
    o.frustumCulled = false;
    o.raycast = () => {};
    this.group.add(o);
  }

  /** Move the same shells by another field, as each instant of a record does. */
  setDisplacements(displacements: readonly Displacement3D[]): void {
    const byNode = new Map(displacements.map((d) => [d.nodeId, d]));
    const m = new Float64Array(this.shells.length * MOTION), curved = this.opts.curved;
    this.shells.forEach((s, i) => writeMotion(m, i * MOTION, s, this.frames[i]!, byNode, curved));
    for (const { soup, geo } of this.parts) {
      const disp = geo.getAttribute('aDisp') as THREE.BufferAttribute, tilt = geo.getAttribute('aTilt') as THREE.BufferAttribute;
      const D = disp.array as Float32Array, T = tilt.array as Float32Array;
      for (let v = 0; v < soup.shell.length; v++) {
        const i = soup.shell[v]!, at = i * MOTION, n = this.frames[i]!.n, four = this.shells[i]!.nodes.length === 4;
        const a = soup.uv[v * 2]!, b = soup.uv[v * 2 + 1]!;
        const w0 = four ? (1 - a) * (1 - b) : 1 - a - b, w1 = four ? a * (1 - b) : a, w2 = four ? a * b : b, w3 = four ? (1 - a) * b : 0;
        const up = curved ? patchBend(m, at + BEND, four ? 4 : 3, a, b) : 0;
        for (let k = 0; k < 3; k++) {
          const c = at + k, t = c + TILT;
          D[v * 3 + k] = w0 * m[c]! + w1 * m[c + 3]! + w2 * m[c + 6]! + w3 * m[c + 9]! + up * (k === 0 ? n.x : k === 1 ? n.y : n.z);
          T[v * 3 + k] = w0 * m[t]! + w1 * m[t + 3]! + w2 * m[t + 6]! + w3 * m[t + 9]!;
        }
      }
      disp.needsUpdate = true;
      tilt.needsUpdate = true;
    }
  }

  recolor(): void {
    const { soup, geo } = this.parts[0]!, color = geo.getAttribute('color') as THREE.BufferAttribute, C = color.array as Float32Array;
    const of = this.shells.map((s) => s.color());
    soup.shell.forEach((i, v) => { const c = of[i]!; C[v * 3] = c.r; C[v * 3 + 1] = c.g; C[v * 3 + 2] = c.b; });
    color.needsUpdate = true;
  }

  dispose(): void {
    for (const p of this.parts) p.geo.dispose();
    for (const m of this.materials) m.dispose();
  }
}
