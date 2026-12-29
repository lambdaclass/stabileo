import * as THREE from 'three';
import type { Displacement3D } from '../engine/types-3d';
import { shellMaterials, type DeformScale } from './deform-materials';
import { CarrierIndex, type Anchor } from './carrier-index';
import { cornerShares, locate, ShellField, withinShell, type Frame, type ShellPatch } from './shell-field';
import { evenLevels, sliceSegments, sliceTriangles } from './slice-soup';

export interface ShellSolid extends ShellPatch {
  key: string;
  thickness: number;
  /** Whether something else is drawn in its place (its steps, its ribs), so that it only lends them its movement. */
  bare?: boolean;
  /** Its volume as built, in place, when beams or columns take part of it. */
  net?: THREE.BufferGeometry;
  color: () => THREE.Color;
}

/** What is drawn riding on some of the shells: a flight's steps, a slab's ribs or planks. */
export interface ShellDetail {
  /** Three floats a vertex, in place. */
  triangles: readonly number[];
  segments?: readonly number[];
  /** Keys of the shells that carry it. */
  on: readonly string[];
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
const MAX_DETAIL_VERTICES = 240_000;
const WELD = 1e-5;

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
  /** Whose colour each vertex takes. */
  readonly paint: number[] = [];
  painter = 0;
  readonly uv: number[] = [];
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly director: number[] = [];

  push(i: number, f: Frame, a: number, b: number, h: number, n: readonly number[], at?: readonly number[]): void {
    this.shell.push(i);
    this.paint.push(this.painter);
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

/** A detail's triangles, each vertex with its face's normal, and its segments, cut fine enough in plan to bend with its shells within `room` vertices. */
function cutToBend(d: ShellDetail, frames: readonly Frame[], curved: boolean, room: number): { triangles: number[][]; segments: number[][] } {
  const t = d.triangles, s = d.segments ?? [], raw: number[][] = [], lines: number[][] = [];
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const box = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i + 8 < t.length; i += 9) {
    e1.set(t[i + 3]! - t[i]!, t[i + 4]! - t[i + 1]!, t[i + 5]! - t[i + 2]!);
    e2.set(t[i + 6]! - t[i]!, t[i + 7]! - t[i + 1]!, t[i + 8]! - t[i + 2]!);
    e1.cross(e2);
    if (e1.lengthSq() < 1e-20) continue;
    e1.normalize();
    for (const k of [0, 3, 6]) {
      const x = t[i + k]!, y = t[i + k + 1]!;
      raw.push([x, y, t[i + k + 2]!, e1.x, e1.y, e1.z]);
      box[0] = Math.min(box[0]!, x); box[1] = Math.max(box[1]!, x); box[2] = Math.min(box[2]!, y); box[3] = Math.max(box[3]!, y);
    }
  }
  for (let i = 0; i + 2 < s.length; i += 3) lines.push([s[i]!, s[i + 1]!, s[i + 2]!]);
  const side = frames.reduce((sum, f) => sum + f.corners[0]!.distanceTo(f.corners[1]!) + f.corners[1]!.distanceTo(f.corners[2]!), 0) / (2 * frames.length);
  const levels = (lo: number, hi: number, step: number) => { const from = Math.ceil(lo / step); return Array.from({ length: Math.max(0, Math.floor(hi / step) - from + 1) }, (_, k) => (from + k) * step); };
  for (let step = Math.max(0.05, curved ? side / 2 : side); ; step *= 2) {
    const xs = levels(box[0]!, box[1]!, step), ys = levels(box[2]!, box[3]!, step);
    const triangles = sliceTriangles(sliceTriangles(raw, 0, xs), 1, ys);
    if (triangles.length > room && (xs.length || ys.length)) continue;
    return { triangles, segments: sliceSegments(sliceSegments(lines, 0, xs), 1, ys) };
  }
}

export class DeformedShells {
  readonly group = new THREE.Group();
  private readonly field: ShellField;
  private readonly frames: readonly Frame[];
  private readonly painters: Array<() => THREE.Color> = [];
  private readonly parts: Array<{ soup: Soup; geo: THREE.BufferGeometry }> = [];
  private readonly materials: THREE.Material[];

  constructor(private readonly shells: readonly ShellSolid[], displacements: readonly Displacement3D[], private readonly opts: DeformedShellsOptions, scale: DeformScale, details: readonly ShellDetail[] = []) {
    this.group.userData = { type: 'deformedShells' };
    this.field = new ShellField(shells, opts.curved);
    this.frames = this.field.frames;
    const pieces = shellPieces(shells.length, opts.curved);
    const faces = new Soup(), lines = new Soup();
    const open = opts.look === 'solid' ? openEdges(shells, this.frames) : [];
    shells.forEach((s, i) => {
      faces.painter = this.painters.push(s.color) - 1;
      if (s.bare) return;
      if (opts.look === 'solid' && s.net) this.netFaces(faces, s, i, pieces);
      else this.wholeFaces(faces, s, i, pieces, open[i]);
      this.outline(lines, s, i, pieces);
    });
    if (details.length) this.details(faces, lines, details);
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
    const levels = evenLevels(pieces), marks = [0, ...levels, 1];
    const onto = (v: number) => marks.find((m) => Math.abs(m - v) < WELD) ?? v;
    let verts: number[][] = [];
    for (let k = 0; k < p.count; k++) {
      at.fromBufferAttribute(p, k);
      const [a, b] = locate(f, at);
      verts.push([onto(a), onto(b), at.x, at.y, at.z, n.getX(k), n.getY(k), n.getZ(k)]);
    }
    if (g !== s.net) g.dispose();
    verts = sliceTriangles(sliceTriangles(verts, 0, levels), 1, levels);
    const c0 = f.corners[0]!;
    for (const v of verts) {
      const h = (v[2]! - c0.x) * f.n.x + (v[3]! - c0.y) * f.n.y + (v[4]! - c0.z) * f.n.z;
      const a = onto(v[0]!), b = onto(v[1]!), n = v.slice(5);
      if (marks.includes(a) && marks.includes(b)) {
        // From the corners, as its neighbour works it out too: a difference in the last digit opens the seam.
        const w = cornerShares(f.corners.length, a, b), p = [h * f.n.x, h * f.n.y, h * f.n.z];
        f.corners.forEach((c, k) => { p[0]! += w[k]! * c.x; p[1]! += w[k]! * c.y; p[2]! += w[k]! * c.z; });
        soup.push(i, f, a, b, h, n, p);
      } else soup.push(i, f, ...withinShell(s.nodes.length, a, b), h, n, v.slice(2, 5));
    }
  }

  private details(faces: Soup, lines: Soup, details: readonly ShellDetail[]): void {
    const byKey = new Map(this.shells.map((s, i) => [s.key, i]));
    let room = MAX_DETAIL_VERTICES;
    details.forEach((d, k) => {
      const on = d.on.map((key) => byKey.get(key)).filter((i): i is number => i !== undefined);
      if (!on.length) return;
      const index = new CarrierIndex(this.frames, on), known = new Map<string, Anchor | null>();
      const put = (soup: Soup, v: readonly number[]) => {
        const id = `${Math.round(v[0]! / WELD)},${Math.round(v[1]! / WELD)},${Math.round(v[2]! / WELD)}`;
        let at = known.get(id);
        if (at === undefined) known.set(id, (at = index.nearest({ x: v[0]!, y: v[1]!, z: v[2]! })));
        const i = at?.i ?? on[0]!, f = this.frames[i]!, c0 = f.corners[0]!;
        const h = (v[0]! - c0.x) * f.n.x + (v[1]! - c0.y) * f.n.y + (v[2]! - c0.z) * f.n.z;
        soup.push(i, f, at?.a ?? 0, at?.b ?? 0, h, v.length > 3 ? v.slice(3) : [0, 0, 1], v);
      };
      const { triangles, segments } = cutToBend(d, on.map((i) => this.frames[i]!), this.opts.curved, room / (details.length - k));
      room -= triangles.length;
      faces.painter = this.painters.push(d.color) - 1;
      for (const v of triangles) put(faces, v);
      for (const v of segments) put(lines, v);
    });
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
    this.field.set(displacements);
    for (const { soup, geo } of this.parts) {
      const disp = geo.getAttribute('aDisp') as THREE.BufferAttribute, tilt = geo.getAttribute('aTilt') as THREE.BufferAttribute;
      const D = disp.array as Float32Array, T = tilt.array as Float32Array;
      for (let v = 0; v < soup.shell.length; v++) this.field.at(soup.shell[v]!, soup.uv[v * 2]!, soup.uv[v * 2 + 1]!, D, T, v * 3);
      disp.needsUpdate = true;
      tilt.needsUpdate = true;
    }
  }

  recolor(): void {
    const { soup, geo } = this.parts[0]!, color = geo.getAttribute('color') as THREE.BufferAttribute, C = color.array as Float32Array;
    const of = this.painters.map((color) => color());
    soup.paint.forEach((i, v) => { const c = of[i]!; C[v * 3] = c.r; C[v * 3 + 1] = c.g; C[v * 3 + 2] = c.b; });
    color.needsUpdate = true;
  }

  dispose(): void {
    for (const p of this.parts) p.geo.dispose();
    for (const m of this.materials) m.dispose();
  }
}
