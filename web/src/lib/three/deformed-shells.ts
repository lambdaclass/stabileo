import * as THREE from 'three';
import type { Displacement3D } from '../engine/types-3d';
import { shellMaterials, type DeformScale } from './deform-materials';
import { BOND_CODE, type MasonryFinish } from './masonry-finish';
import { DetailGrid, type GridPart, type ShellDetail } from './detail-grid';
import { cornerShares, locate, ShellField, withinShell, type Frame, type ShellPatch } from './shell-field';
import { evenLevels, sliceTriangles } from './slice-soup';

export type { ShellDetail };

export interface ShellSolid extends ShellPatch {
  key: string;
  thickness: number;
  /** Whether something else is drawn in its place (its steps, its ribs), so that it only lends them its movement. */
  bare?: boolean;
  /** Its volume as built, in place, when beams or columns take part of it. */
  net?: THREE.BufferGeometry;
  color: () => THREE.Color;
  /** The bond drawn on it, a masonry wall's. */
  masonry?: () => MasonryFinish | undefined;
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

  /** Vertices moved by a grid instead of by one shell each; where the first one stands. */
  ride(grid: DetailGrid, part: GridPart): number {
    const from = this.shell.length, { n, center: c } = grid, p = part.position;
    for (let i = 0; i < p.length; i += 3) {
      this.shell.push(-1);
      this.paint.push(this.painter);
      this.uv.push(0, 0);
      this.position.push(p[i]!, p[i + 1]!, p[i + 2]!);
      this.normal.push(part.normal[i]!, part.normal[i + 1]!, part.normal[i + 2]!);
      this.director.push(n.x, n.y, n.z, (p[i]! - c.x) * n.x + (p[i + 1]! - c.y) * n.y + (p[i + 2]! - c.z) * n.z);
    }
    return from;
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
  private readonly field: ShellField;
  private readonly frames: readonly Frame[];
  private readonly painters: Array<Pick<ShellSolid, 'color' | 'masonry'>> = [];
  private readonly parts: Array<{ soup: Soup; geo: THREE.BufferGeometry }> = [];
  private readonly grids: Array<{ grid: DetailGrid; faces: number; lines: number }> = [];
  private readonly materials: THREE.Material[];

  constructor(private readonly shells: readonly ShellSolid[], displacements: readonly Displacement3D[], private readonly opts: DeformedShellsOptions, scale: DeformScale, details: readonly ShellDetail[] = []) {
    this.group.userData = { type: 'deformedShells' };
    this.field = new ShellField(shells, opts.curved);
    this.frames = this.field.frames;
    const pieces = shellPieces(shells.length, opts.curved);
    const faces = new Soup(), lines = new Soup();
    const open = opts.look === 'solid' ? openEdges(shells, this.frames) : [];
    shells.forEach((s, i) => {
      faces.painter = this.painters.push(s) - 1;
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
    verts = sliceTriangles(verts, { at: 0, levels }, { at: 1, levels });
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
      if (!on.length || !d.triangles.length) return;
      const grid = new DetailGrid(d, on, this.frames, this.opts.curved, room / (details.length - k));
      room -= grid.faces.position.length / 3;
      faces.painter = this.painters.push(d) - 1;
      this.grids.push({ grid, faces: faces.ride(grid, grid.faces), lines: lines.ride(grid, grid.lines) });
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
      g.setAttribute('aBond', new THREE.BufferAttribute(new Float32Array(count), 1));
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
    for (const { grid } of this.grids) grid.set(this.field);
    this.parts.forEach(({ soup, geo }, k) => {
      const disp = geo.getAttribute('aDisp') as THREE.BufferAttribute, tilt = geo.getAttribute('aTilt') as THREE.BufferAttribute;
      const D = disp.array as Float32Array, T = tilt.array as Float32Array;
      for (let v = 0; v < soup.shell.length; v++) if (soup.shell[v]! >= 0) this.field.at(soup.shell[v]!, soup.uv[v * 2]!, soup.uv[v * 2 + 1]!, D, T, v * 3);
      for (const g of this.grids) g.grid.write(k ? g.grid.lines : g.grid.faces, D, T, k ? g.lines : g.faces);
      disp.needsUpdate = true;
      tilt.needsUpdate = true;
    });
  }

  recolor(): void {
    const { soup, geo } = this.parts[0]!, color = geo.getAttribute('color') as THREE.BufferAttribute, bond = geo.getAttribute('aBond') as THREE.BufferAttribute;
    const C = color.array as Float32Array, B = bond.array as Float32Array;
    const of = this.painters.map((p) => { const m = p.masonry?.(); return { c: p.color(), bond: m ? BOND_CODE[m] : 0 }; });
    soup.paint.forEach((i, v) => { const { c, bond } = of[i]!; C[v * 3] = c.r; C[v * 3 + 1] = c.g; C[v * 3 + 2] = c.b; B[v] = bond; });
    color.needsUpdate = true;
    bond.needsUpdate = true;
  }

  dispose(): void {
    for (const p of this.parts) p.geo.dispose();
    for (const m of this.materials) m.dispose();
  }
}
