import { cross, dot, prism, ringNormal, sub, triangulate, type Solid, type Vec3 } from '../solids';
import { drawnSurface, outlineOf } from '../seams';

type Tri = (a: Vec3, b: Vec3, c: Vec3) => void;
const sides = (tri: Tri, r: readonly Vec3[], up: (p: Vec3) => Vec3, foot?: number) => r.forEach((a, i) => { const b = r[(i + 1) % r.length]!; if (a[2] === foot && b[2] === foot) return; tri(a, b, up(b)); tri(a, up(b), up(a)); });
function sweep(tri: Tri, s: Solid & { foot?: number }): void {
  const { points, triangles } = triangulate(s), up = (p: Vec3): Vec3 => [p[0] + s.extrude[0], p[1] + s.extrude[1], p[2] + s.extrude[2]];
  for (const [i, j, k] of triangles as Array<[number, number, number]>) {
    const a = points[i]!, out = dot(cross(sub(points[j]!, a), sub(points[k]!, a)), s.extrude) > 0, b = points[out ? j : k]!, c = points[out ? k : j]!;
    tri(a, c, b); tri(up(a), up(b), up(c));
  }
  [s.base, ...s.holes].forEach((r, h) => sides(tri, dot(ringNormal(r), s.extrude) > 0 === !h ? r : [...r].reverse(), up, s.foot));
}

/** What is drawn of some solids: the triangles of their outer faces, and their lines. */
export function soupOf(solids: readonly Solid[]): { position: Float32Array; lines: Float32Array } {
  const pos: number[] = [], line: number[] = [], body = drawnSurface(solids), tri: Tri = (a, b, c) => pos.push(...a, ...b, ...c);
  for (const c of body.caps) { const { points, triangles } = triangulate(prism(c.polygon, c.z, c.z + 1)); for (const [i, j, k] of triangles as Array<[number, number, number]>) if (c.up) tri(points[i]!, points[j]!, points[k]!); else tri(points[i]!, points[k]!, points[j]!); }
  for (const l of body.layers) for (const p of l.polygons) for (const r of [p.outer, ...p.holes]) sides(tri, r.map((q): Vec3 => [q[0], q[1], l.z0]), (q) => [q[0], q[1], l.z1]);
  for (const s of body.sweeps) sweep(tri, s);
  for (const [a, b] of outlineOf(solids)) line.push(...a, ...b);
  return { position: new Float32Array(pos), lines: new Float32Array(line) };
}
/** Each solid closed on itself, which what is drawn is not where one piece hides another: what fills a cut. */
export function closedSoup(solids: readonly Solid[]): number[] {
  const pos: number[] = [];
  for (const s of solids) sweep((a, b, c) => pos.push(...a, ...b, ...c), s);
  return pos;
}
/** What a closed soup encloses, m³: negative where its faces look in. */
export function soupVolume(p: ArrayLike<number>, from = 0, to = p.length / 9): number {
  let v = 0;
  for (let t = from; t < to; t++) { const i = t * 9, [ax, ay, az, bx, by, bz, cx, cy, cz] = [p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!, p[i + 4]!, p[i + 5]!, p[i + 6]!, p[i + 7]!, p[i + 8]!]; v += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6; }
  return v;
}
