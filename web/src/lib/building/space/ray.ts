import { Box3, Ray, Vector3 } from 'three';
import type { Vec3 } from '../solids';

/** A face met by a line of sight: where, how far, its outward normal towards the eye, and which triangles it is one of. */
export interface Hit { at: Vec3; far: number; n: Vec3; id: string; steel: boolean; position: ArrayLike<number>; from: number; to: number; triangle: number }
interface Piece { box: Box3; id: string; steel: boolean; position: ArrayLike<number>; from: number; to: number }
const vec = (v: Vector3): Vec3 => [v.x, v.y, v.z];

/** The pieces that can be met, each in its box, so that a look costs what is near its line and no more. */
export class RayIndex {
  private pieces: Piece[] = [];
  add(position: ArrayLike<number>, id: string, steel: boolean, from = 0, to = position.length / 9): void {
    if (to <= from) return;
    const box = new Box3(), q = new Vector3();
    for (let i = from * 9; i < to * 9; i += 3) box.expandByPoint(q.set(position[i]!, position[i + 1]!, position[i + 2]!));
    this.pieces.push({ box, id, steel, position, from, to });
  }
  /** The corners of the boxes that hold the pieces: what a view has to take in. */
  corners(): Vec3[] { return this.pieces.flatMap(({ box: { min: a, max: b } }) => [a.x, b.x].flatMap((x) => [a.y, b.y].flatMap((y) => [a.z, b.z].map((z): Vec3 => [x, y, z])))); }
  /** The nearest face along a line within `reach` that `ok` takes. */
  cast(from: Vec3, way: Vec3, reach = Infinity, ok: (h: { at: Vec3; id: string }) => boolean = () => true): Hit | null {
    const ray = new Ray(new Vector3(...from), new Vector3(...way).normalize()), q = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3(), list: Array<{ p: Piece; far: number }> = [];
    for (const p of this.pieces) { if (p.box.containsPoint(ray.origin)) list.push({ p, far: 0 }); else if (ray.intersectBox(p.box, q)) { const far = q.distanceTo(ray.origin); if (far <= reach) list.push({ p, far }); } }
    list.sort((x, y) => x.far - y.far);
    let best: Hit | null = null;
    for (const { p, far } of list) {
      if (best && far > best.far) break;
      for (let t = p.from; t < p.to; t++) {
        const i = t * 9, s = p.position;
        if (!ray.intersectTriangle(a.set(s[i]!, s[i + 1]!, s[i + 2]!), b.set(s[i + 3]!, s[i + 4]!, s[i + 5]!), c.set(s[i + 6]!, s[i + 7]!, s[i + 8]!), false, q)) continue;
        const d = q.distanceTo(ray.origin);
        if (d > reach || (best && d >= best.far)) continue;
        const at = vec(q);
        if (!ok({ at, id: p.id })) continue;
        const n = b.sub(a).cross(c.sub(a)).normalize();
        if (n.dot(ray.direction) > 0) n.negate();
        best = { at, far: d, n: vec(n), id: p.id, steel: p.steel, position: s, from: p.from, to: p.to, triangle: t };
      }
    }
    return best;
  }
}
