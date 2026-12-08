import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { bandEdges } from '../engine/contour-scale';
import { fatLineResolution } from './create-element-mesh';

export function niceStep(span: number, count: number): number {
  if (!(span > 0) || !(count > 0)) return 0;
  const raw = span / count;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

export function isolineLevels(min: number, max: number, bands: number, count = 10): number[] {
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

export interface IsolineSegment { level: number; a: THREE.Vector3; b: THREE.Vector3 }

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
    const lo = Math.min(v[0]!, v[1]!, v[2]!), hi = Math.max(v[0]!, v[1]!, v[2]!);
    for (const level of levels) {
      // A vertex on the level counts as above it, so a line along the triangles' edges is drawn once.
      if (level <= lo && lo !== level || level > hi) continue;
      const cut: THREE.Vector3[] = [];
      for (const [p, q] of [[0, 1], [1, 2], [2, 0]] as const) {
        const a = v[p]!, b = v[q]!;
        if ((a >= level) !== (b >= level)) cut.push(at(ids[p]!, ids[q]!, level));
      }
      if (cut.length === 2) out.push({ level, a: cut[0]!, b: cut[1]! });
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

export function isolineLabelSpots(segments: readonly IsolineSegment[], spacing: number, perLevel = 3): Array<{ level: number; at: THREE.Vector3 }> {
  const byLevel = new Map<number, IsolineSegment[]>();
  for (const s of segments) byLevel.set(s.level, [...(byLevel.get(s.level) ?? []), s]);
  const spots: Array<{ level: number; at: THREE.Vector3 }> = [];
  for (const [level, list] of byLevel) {
    const ranked = [...list].sort((p, q) => q.a.distanceTo(q.b) - p.a.distanceTo(p.b));
    const mine: THREE.Vector3[] = [];
    for (const s of ranked) {
      if (mine.length >= perLevel) break;
      const mid = s.a.clone().lerp(s.b, 0.5);
      if ([...mine, ...spots.map((p) => p.at)].some((p) => p.distanceTo(mid) < spacing)) continue;
      mine.push(mid);
    }
    for (const at of mine) spots.push({ level, at });
  }
  return spots;
}

export function isolineValueText(v: number, unit: string): string {
  const a = Math.abs(v);
  const text = a === 0 ? '0' : a >= 1000 ? v.toFixed(0) : String(+v.toPrecision(3));
  return `${text} ${unit}`;
}
