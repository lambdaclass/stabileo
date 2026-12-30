import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { HEAD_TEXELS, memberMaterials, ROW_TEXELS, ROWS_PER_LINE, type DeformScale } from './deform-materials';
import { STATION_INTERVALS, stationSlopes, type MemberStations } from './member-stations';
import { evenLevels, sliceSegments, sliceTriangles } from './slice-soup';

type Pt = { x: number; y: number; z: number };

/** A member to draw deformed, read from the object that draws it at rest. */
export interface MemberSolid {
  id: number;
  nodeI: Pt; nodeJ: Pt;
  stations: MemberStations;
  mesh: THREE.Mesh;
  edges: THREE.LineSegments | null;
  /** `profile`: the mesh's own axes are y, z and the length. `world`: its vertices are already in place. */
  frame: 'profile' | 'world';
  color: () => THREE.Color;
}

const MAX_FACES = 700_000;
const PIECES = [16, 8, 4];

interface Template { face: THREE.BufferGeometry; edge: THREE.BufferGeometry | null; members: number[] }

const soupOf = (g: THREE.BufferGeometry): THREE.BufferGeometry => (g.index ? g.toNonIndexed() : g);

function readVertices(g: THREE.BufferGeometry, to: (x: number, y: number, z: number) => [number, number, number], turn?: (x: number, y: number, z: number) => [number, number, number]): number[][] {
  const soup = soupOf(g), p = soup.getAttribute('position'), n = turn ? soup.getAttribute('normal') : null;
  const out: number[][] = [];
  for (let i = 0; i < p.count; i++) {
    const v: number[] = to(p.getX(i), p.getY(i), p.getZ(i));
    if (n) v.push(...turn!(n.getX(i), n.getY(i), n.getZ(i)));
    out.push(v);
  }
  if (soup !== g) soup.dispose();
  return out;
}

function geometryOf(verts: readonly number[][], normals: boolean): THREE.BufferGeometry {
  const pos = new Float32Array(verts.length * 3), nor = normals ? new Float32Array(verts.length * 3) : null;
  verts.forEach((v, i) => { for (let k = 0; k < 3; k++) { pos[i * 3 + k] = v[k]!; if (nor) nor[i * 3 + k] = v[k + 3]!; } });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (nor) g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return g;
}

/** The same outline swept along any length has one key. */
function profileKey(g: THREE.BufferGeometry, length: number): string {
  const p = g.getAttribute('position');
  let a = 0x811c9dc5 | 0, b = 0;
  const mix = (v: number) => { const q = Math.round(v * 1e6) | 0; a = Math.imul(a ^ q, 16777619); b = (Math.imul(b, 31) + q) | 0; };
  for (let i = 0; i < p.count; i++) { mix(p.getX(i)); mix(p.getY(i)); mix(p.getZ(i) / length); }
  return `${p.count}:${g.index?.count ?? 0}:${a}:${b}`;
}

function lengthOf(s: MemberSolid): number {
  const g = s.mesh.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  return g.boundingBox!.max.z || s.stations.L;
}

export function memberTextureSize(count: number): [number, number] {
  return [ROW_TEXELS * Math.min(ROWS_PER_LINE, Math.max(1, count)), Math.max(1, Math.ceil(count / ROWS_PER_LINE))];
}

function rowOffset(row: number, width: number): number {
  return (Math.floor(row / ROWS_PER_LINE) * width + (row % ROWS_PER_LINE) * ROW_TEXELS) * 4;
}

export class DeformedMembers {
  readonly group = new THREE.Group();
  private readonly texture: THREE.DataTexture;
  private readonly data: Float32Array;
  private readonly width: number;
  private readonly rows = new Map<number, number>();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor(private readonly solids: readonly MemberSolid[], scale: DeformScale) {
    const [w, h] = memberTextureSize(solids.length);
    this.width = w;
    this.data = new Float32Array(w * h * 4);
    this.texture = new THREE.DataTexture(this.data, w, h, THREE.RGBAFormat, THREE.FloatType);
    const templates = new Map<string, Template>();
    const loose: number[] = [];
    solids.forEach((s, row) => {
      this.rows.set(s.id, row);
      this.writeFrame(row, s);
      this.setStations(s.id, s.stations);
      if (s.frame === 'world') { loose.push(row); return; }
      const key = `${profileKey(s.mesh.geometry, lengthOf(s))}|${s.stations.straight ? 1 : 0}`;
      const t = templates.get(key);
      if (t) t.members.push(row); else templates.set(key, { face: s.mesh.geometry, edge: s.edges?.geometry ?? null, members: [row] });
    });
    this.recolor();
    const { face, edge } = memberMaterials(scale, this.texture);
    this.materials.push(face, edge);
    const pieces = this.pieces([...templates.values()], loose);
    for (const t of templates.values()) this.addTemplate(t, pieces, face, edge);
    if (loose.length) this.addLoose(loose, pieces, face, edge);
  }

  private pieces(templates: readonly Template[], loose: readonly number[]): number {
    const sides = (row: number) => (this.solids[row]!.stations.straight ? 0 : this.solids[row]!.mesh.geometry.getAttribute('position').count / 6);
    const faces = templates.reduce((n, t) => n + sides(t.members[0]!) * t.members.length, 0) + loose.reduce((n, r) => n + sides(r), 0);
    return PIECES.find((p) => faces * p <= MAX_FACES) ?? PIECES[PIECES.length - 1]!;
  }

  private addTemplate(t: Template, pieces: number, face: THREE.Material, edge: THREE.Material): void {
    const first = this.solids[t.members[0]!]!, L = lengthOf(first);
    const levels = evenLevels(first.stations.straight ? 1 : pieces);
    const to = (x: number, y: number, z: number): [number, number, number] => [x, y, z / L];
    const raw = geometryOf(sliceTriangles(readVertices(t.face, to, (x, y, z) => [x, y, z]), { at: 2, levels }), true);
    const merged = mergeVertices(raw, 1e-6);
    raw.dispose();
    this.add(new THREE.Mesh(this.instanced(merged, t.members), face));
    if (t.edge) this.add(new THREE.LineSegments(this.instanced(geometryOf(sliceSegments(readVertices(t.edge, to), 2, levels), false), t.members), edge));
  }

  private instanced(from: THREE.BufferGeometry, members: readonly number[]): THREE.InstancedBufferGeometry {
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(from.index);
    for (const [name, a] of Object.entries(from.attributes)) g.setAttribute(name, a);
    g.setAttribute('aMember', new THREE.InstancedBufferAttribute(new Float32Array(members), 1));
    g.instanceCount = members.length;
    return g;
  }

  private addLoose(rows: readonly number[], pieces: number, face: THREE.Material, edge: THREE.Material): void {
    const faces: number[][] = [], lines: number[][] = [], faceRow: number[] = [], lineRow: number[] = [];
    const levels = evenLevels(pieces);
    for (const row of rows) {
      const s = this.solids[row]!, { ex, ey, ez, L } = s.stations;
      const turn = (x: number, y: number, z: number): [number, number, number] => [
        x * ey[0]! + y * ey[1]! + z * ey[2]!, x * ez[0]! + y * ez[1]! + z * ez[2]!, x * ex[0]! + y * ex[1]! + z * ex[2]!];
      const to = (x: number, y: number, z: number): [number, number, number] => {
        const [a, b, c] = turn(x - s.nodeI.x, y - s.nodeI.y, z - s.nodeI.z);
        return [a, b, c / L];
      };
      const cut = sliceTriangles(readVertices(s.mesh.geometry, to, turn), { at: 2, levels: s.stations.straight ? [] : levels });
      for (const v of cut) { faces.push(v); faceRow.push(row); }
      if (!s.edges) continue;
      for (const v of sliceSegments(readVertices(s.edges.geometry, to), 2, s.stations.straight ? [] : levels)) { lines.push(v); lineRow.push(row); }
    }
    const f = geometryOf(faces, true);
    f.setAttribute('aMember', new THREE.BufferAttribute(new Float32Array(faceRow), 1));
    this.add(new THREE.Mesh(f, face));
    if (!lines.length) return;
    const l = geometryOf(lines, false);
    l.setAttribute('aMember', new THREE.BufferAttribute(new Float32Array(lineRow), 1));
    this.add(new THREE.LineSegments(l, edge));
  }

  private add(o: THREE.Mesh | THREE.LineSegments): void {
    o.frustumCulled = false;
    o.raycast = () => {};
    o.renderOrder = 2;
    this.geometries.push(o.geometry);
    this.group.add(o);
  }

  private writeFrame(row: number, s: MemberSolid): void {
    const { L } = s.stations;
    let { ex, ey, ez } = s.stations;
    const span = [s.nodeJ.x - s.nodeI.x, s.nodeJ.y - s.nodeI.y, s.nodeJ.z - s.nodeI.z];
    const offI = [0, 0, 0], offJ = [0, 0, 0];
    if (s.frame === 'profile') {
      s.mesh.updateMatrix();
      const m = s.mesh.matrix.elements, len = lengthOf(s);
      ey = [m[0]!, m[1]!, m[2]!]; ez = [m[4]!, m[5]!, m[6]!]; ex = [m[8]!, m[9]!, m[10]!];
      const from = [s.nodeI.x, s.nodeI.y, s.nodeI.z];
      for (let k = 0; k < 3; k++) {
        offI[k] = m[12 + k]! - from[k]!;
        offJ[k] = m[12 + k]! + ex[k]! * len - from[k]! - span[k]!;
      }
    }
    const at = rowOffset(row, this.width);
    this.data.set([
      s.nodeI.x, s.nodeI.y, s.nodeI.z, L,
      ex[0]!, ex[1]!, ex[2]!, span[0]!, ey[0]!, ey[1]!, ey[2]!, span[1]!, ez[0]!, ez[1]!, ez[2]!, span[2]!,
      offI[0]!, offI[1]!, offI[2]!, 0, offJ[0]!, offJ[1]!, offJ[2]!, 0,
    ], at);
  }

  setStations(id: number, s: MemberStations): void {
    const row = this.rows.get(id);
    if (row === undefined) return;
    const at = rowOffset(row, this.width) + HEAD_TEXELS * 4, slope = stationSlopes(s);
    for (let i = 0; i <= STATION_INTERVALS; i++) {
      const u = at + i * 4, d = u + (STATION_INTERVALS + 1) * 4;
      for (let k = 0; k < 3; k++) { this.data[u + k] = s.u[i * 3 + k]!; this.data[d + k] = slope[i * 3 + k]!; }
      this.data[u + 3] = s.twist[i]!;
    }
    this.texture.needsUpdate = true;
  }

  recolor(): void {
    this.solids.forEach((s, row) => {
      const c = s.color();
      this.data.set([c.r, c.g, c.b, 1], rowOffset(row, this.width) + (HEAD_TEXELS - 1) * 4);
    });
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.texture.dispose();
  }
}
