import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { bandEdges } from '../engine/contour-scale';
import { fatLineResolution } from './create-element-mesh';
import { themedContext } from '../theme/ink';

export function niceStep(span: number, count: number): number {
  if (!(span > 0) || !(count > 0)) return 0;
  const raw = span / count;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

/** About this many levels across the range, at a round step. */
export const ISOLINE_COUNT = 12;

export function isolineLevels(min: number, max: number, bands: number, count = ISOLINE_COUNT): number[] {
  if (!(max > min)) return [];
  if (bands > 0) return bandEdges(min, max, bands).slice(1, -1);
  const step = niceStep(max - min, count);
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v < max - step * 1e-9; v += step) if (v > min + step * 1e-9) out.push(Math.round(v / step) * step);
  return out;
}

/** Must interpolate exactly as `applyShellNodalColors` does, or the lines leave the colours' edges. */
export function shellVertexValues(geo: THREE.BufferGeometry, cornerValues: readonly number[], isQuad: boolean): Float32Array {
  const pos = geo.getAttribute('position');
  const n = pos ? pos.count : 0;
  const out = new Float32Array(n);
  const weights = geo.userData?.vertexNodeWeights as number[][] | undefined;
  const nodeIndex = geo.userData?.vertexNodeIndex as number[] | undefined;
  const vertexToCorner = isQuad ? [0, 1, 2, 0, 2, 3] : [0, 1, 2];
  for (let i = 0; i < n; i++) {
    const w = weights?.[i];
    if (w) { let v = 0; for (let k = 0; k < w.length; k++) v += w[k]! * (cornerValues[k] ?? 0); out[i] = v; }
    else if (nodeIndex && nodeIndex.length === n) out[i] = cornerValues[nodeIndex[i]!] ?? 0;
    else out[i] = cornerValues[vertexToCorner[i % vertexToCorner.length] ?? 0] ?? 0;
  }
  return out;
}

export interface IsolineSegment { level: number; a: THREE.Vector3; b: THREE.Vector3; normal: THREE.Vector3 }

export function isolineSegments(mesh: THREE.Mesh, values: Float32Array, levels: readonly number[]): IsolineSegment[] {
  const geo = mesh.geometry;
  const pos = geo.getAttribute('position');
  if (!pos || !levels.length) return [];
  mesh.updateWorldMatrix(true, false);
  const world = Array.from({ length: pos.count }, (_, i) => new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mesh.matrixWorld));
  const index = geo.getIndex();
  const tri = index ? index.count / 3 : pos.count / 3;
  const out: IsolineSegment[] = [];
  const at = (i: number, j: number, level: number) => {
    const vi = values[i]!, vj = values[j]!;
    const t = (level - vi) / (vj - vi);
    return world[i]!.clone().lerp(world[j]!, t);
  };
  for (let k = 0; k < tri; k++) {
    const ids = index ? [index.getX(3 * k), index.getX(3 * k + 1), index.getX(3 * k + 2)] : [3 * k, 3 * k + 1, 3 * k + 2];
    const v = ids.map((i) => values[i]!);
    const normal = new THREE.Vector3().subVectors(world[ids[1]!]!, world[ids[0]!]!).cross(new THREE.Vector3().subVectors(world[ids[2]!]!, world[ids[0]!]!)).normalize();
    const lo = Math.min(v[0]!, v[1]!, v[2]!), hi = Math.max(v[0]!, v[1]!, v[2]!);
    for (const level of levels) {
      // A vertex on the level counts as above it, so a line along the triangles' edges is drawn once.
      if (level <= lo && lo !== level || level > hi) continue;
      const cut: THREE.Vector3[] = [];
      for (const [p, q] of [[0, 1], [1, 2], [2, 0]] as const) {
        const a = v[p]!, b = v[q]!;
        if ((a >= level) !== (b >= level)) cut.push(at(ids[p]!, ids[q]!, level));
      }
      if (cut.length === 2) out.push({ level, a: cut[0]!, b: cut[1]!, normal });
    }
  }
  return out;
}

export function isolineObject(segments: readonly IsolineSegment[], colourOf: (level: number) => number, width = 2): LineSegments2 {
  const positions = new Float32Array(segments.length * 6);
  const colours = new Float32Array(segments.length * 6);
  const c = new THREE.Color();
  segments.forEach((s, i) => {
    positions.set([s.a.x, s.a.y, s.a.z, s.b.x, s.b.y, s.b.z], i * 6);
    c.setHex(colourOf(s.level));
    colours.set([c.r, c.g, c.b, c.r, c.g, c.b], i * 6);
  });
  const geo = new LineSegmentsGeometry();
  geo.setPositions(positions);
  geo.setColors(colours);
  const mat = new LineMaterial({ linewidth: width, worldUnits: false, resolution: fatLineResolution, vertexColors: true });
  mat.polygonOffset = true; mat.polygonOffsetFactor = -4; mat.polygonOffsetUnits = -4;
  const lines = new LineSegments2(geo, mat);
  lines.raycast = () => {};
  lines.renderOrder = 5;
  lines.userData.shellIsolines = true;
  return lines;
}

export interface IsolineLabelSpot { level: number; at: THREE.Vector3; dir: THREE.Vector3; normal: THREE.Vector3 }

export interface IsolineChain { level: number; points: THREE.Vector3[]; normals: THREE.Vector3[] }

/** The segments of each level joined end to end into lines, as they cross from triangle to triangle. */
export function chainIsolines(segments: readonly IsolineSegment[]): IsolineChain[] {
  const box = new THREE.Box3();
  for (const s of segments) { box.expandByPoint(s.a); box.expandByPoint(s.b); }
  const tol = Math.max(1e-9, box.getSize(new THREE.Vector3()).length() * 1e-7);
  const key = (p: THREE.Vector3) => `${Math.round(p.x / tol)},${Math.round(p.y / tol)},${Math.round(p.z / tol)}`;
  const byLevel = new Map<number, IsolineSegment[]>();
  for (const s of segments) (byLevel.get(s.level) ?? byLevel.set(s.level, []).get(s.level)!).push(s);
  const chains: IsolineChain[] = [];
  for (const [level, list] of byLevel) {
    const at = new Map<string, number[]>();
    list.forEach((s, i) => { for (const p of [s.a, s.b]) (at.get(key(p)) ?? at.set(key(p), []).get(key(p))!).push(i); });
    const used = new Uint8Array(list.length);
    const next = (p: THREE.Vector3) => (at.get(key(p)) ?? []).find((i) => !used[i]);
    for (let i = 0; i < list.length; i++) {
      if (used[i]) continue;
      used[i] = 1;
      const s0 = list[i]!;
      const points = [s0.a, s0.b], normals = [s0.normal, s0.normal];
      for (const forward of [true, false]) {
        for (;;) {
          const end = forward ? points[points.length - 1]! : points[0]!;
          const j = next(end);
          if (j === undefined) break;
          used[j] = 1;
          const s = list[j]!;
          const far = key(s.a) === key(end) ? s.b : s.a;
          if (forward) { points.push(far); normals.push(s.normal); } else { points.unshift(far); normals.unshift(s.normal); }
        }
      }
      chains.push({ level, points, normals });
    }
  }
  return chains;
}

/**
 * Where each line is labelled, and the line with a gap under each label: at even distances along
 * it, every `gap`, a short line once in its middle, a line too short for its value left bare; no
 * label nearer than a label's width to another.
 */
export function isolineLayout(chains: readonly IsolineChain[], o: { width: (level: number) => number; gap: number }): { spots: IsolineLabelSpot[]; segments: IsolineSegment[] } {
  const spots: IsolineLabelSpot[] = [];
  const segments: IsolineSegment[] = [];
  for (const c of chains) {
    const cum = [0];
    for (let i = 1; i < c.points.length; i++) cum.push(cum[i - 1]! + c.points[i]!.distanceTo(c.points[i - 1]!));
    const L = cum[cum.length - 1]!;
    const w = o.width(c.level);
    const pointAt = (s: number) => {
      const t = Math.min(L, Math.max(0, s));
      let lo = 1, hi = cum.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m]! < t) lo = m + 1; else hi = m; }
      const i = lo;
      const span = cum[i]! - cum[i - 1]!;
      return { p: c.points[i - 1]!.clone().lerp(c.points[i]!, span > 0 ? (t - cum[i - 1]!) / span : 0), n: c.normals[i]! };
    };
    const cuts: Array<[number, number]> = [];
    if (L >= 1.8 * w) {
      const n = Math.max(1, Math.floor(L / o.gap));
      for (let k = 0; k < n; k++) {
        const s = (L * (k + 0.5)) / n;
        const here = pointAt(s);
        if (spots.some((q) => q.at.distanceTo(here.p) < 1.1 * w)) continue;
        const dir = pointAt(s + w / 2).p.sub(pointAt(s - w / 2).p);
        if (dir.lengthSq() === 0) continue;
        spots.push({ level: c.level, at: here.p, dir: dir.normalize(), normal: here.n.clone() });
        cuts.push([s - 0.55 * w, s + 0.55 * w]);
      }
    }
    for (let i = 1; i < c.points.length; i++) {
      let pieces: Array<[number, number]> = [[cum[i - 1]!, cum[i]!]];
      for (const [a, b] of cuts) {
        pieces = pieces.flatMap(([u, v]): Array<[number, number]> => (b <= u || a >= v ? [[u, v]] : [[u, Math.max(u, a)], [Math.min(v, b), v]]))
          .filter(([x, y]) => y - x > 1e-12);
      }
      const s0 = cum[i - 1]!, len = cum[i]! - s0, A = c.points[i - 1]!, B = c.points[i]!;
      const at = (x: number) => (len > 0 ? A.clone().lerp(B, (x - s0) / len) : A.clone());
      for (const [u, v] of pieces) segments.push({ level: c.level, a: u === s0 ? A : at(u), b: v === cum[i] ? B : at(v), normal: c.normals[i]! });
    }
  }
  return { spots, segments };
}

/**
 * The frame a label is printed in: along the line, upright on a wall and left to right on a slab,
 * so it reads the same from either side of the plate.
 */
export function labelFrame(dir: THREE.Vector3, normal: THREE.Vector3): { along: THREE.Vector3; up: THREE.Vector3; normal: THREE.Vector3 } {
  const n = normal.clone().normalize();
  let t = dir.clone().addScaledVector(n, -dir.dot(n)).normalize();
  const upOf = (x: THREE.Vector3) => new THREE.Vector3().crossVectors(n, x);
  const wall = Math.abs(n.z) < 0.7;
  if (wall ? upOf(t).z < 0 : t.x < -1e-9 || (Math.abs(t.x) <= 1e-9 && t.y < 0)) t = t.negate();
  return { along: t, up: upOf(t), normal: n };
}

/** A level's value printed on the plate along its line, `height` tall in the model's units. */
export function isolineLabelMesh(text: string, spot: IsolineLabelSpot, height: number): THREE.Group | null {
  const canvas = document.createElement('canvas');
  const px = 128, pad = 24;
  const probe = themedContext(canvas);
  if (!probe) return null;
  probe.font = `600 ${px}px sans-serif`;
  canvas.width = Math.ceil((probe.measureText?.(text)?.width ?? px * 0.6 * text.length) + 2 * pad);
  canvas.height = Math.ceil(px * 1.3);
  const ctx = themedContext(canvas)!;
  ctx.font = `600 ${px}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 22;
  ctx.strokeStyle = '#1b2026';
  ctx.strokeText(text, canvas.width / 2, canvas.height / 2);
  ctx.fillStyle = '#e8edf2';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  const width = height * (canvas.width / canvas.height);
  const geo = new THREE.PlaneGeometry(width, height);
  const f = labelFrame(spot.dir, spot.normal);
  const group = new THREE.Group();
  group.userData.shellIsolineLabel = text;
  for (const side of [1, -1] as const) {
    const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    if (side === 1) mat.addEventListener('dispose', () => texture.dispose());
    const mesh = new THREE.Mesh(side === 1 ? geo : geo.clone(), mat);
    // The back copy turns half a turn about the label's up, so it is not read mirrored.
    const x = f.along.clone().multiplyScalar(side), z = f.normal.clone().multiplyScalar(side);
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, f.up, z));
    mesh.position.copy(spot.at).addScaledVector(z, height * 0.02);
    mesh.renderOrder = 6;
    mesh.raycast = () => {};
    group.add(mesh);
  }
  return group;
}

export function isolineValueText(v: number, unit = ''): string {
  const a = Math.abs(v);
  const text = a < 1e-12 ? '0' : a >= 1000 ? v.toFixed(0) : String(+v.toPrecision(3));
  return unit ? `${text} ${unit}` : text;
}
