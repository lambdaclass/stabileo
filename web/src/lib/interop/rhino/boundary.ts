import { cross, dot, norm, type Vec3 } from '../../model/edit/affine';
import { frameOfLoop, insidePlate, plateArea, type PlateGeometry } from '../../model/physical/plate';

export type Segment = [Vec3, Vec3];
// Pairwise checks below run in the file reader worker before meshing.
export const MAX_SIDES = 512;
const JOIN = 1e-7;
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export function sides(ring: Vec3[]): Segment[] {
  return ring.map((a, i) => [a, ring[(i + 1) % ring.length]!]);
}

export function onSegment(p: Vec3, a: Vec3, b: Vec3, tol = 1e-6): boolean {
  const d = sub(b, a), r = sub(p, a);
  const t = Math.max(0, Math.min(1, dot(d, r) / dot(d, d)));
  return Math.hypot(r[0] - t * d[0], r[1] - t * d[1], r[2] - t * d[2]) <= tol;
}

/** Single planar face. Neither the order nor the direction of Brep edges identifies the outer loop. */
export function boundary(input: Segment[], normal: Vec3): Pick<PlateGeometry, 'outer' | 'holes'> | null {
  if (input.length < 3 || input.length > MAX_SIDES) return null;
  const same = (p: Vec3, q: Vec3) => norm(sub(p, q)) <= JOIN;
  const pending = [...input];
  const rings: Vec3[][] = [];
  while (pending.length) {
    const ring: Vec3[] = [...pending.shift()!];
    while (!same(ring[ring.length - 1]!, ring[0]!)) {
      const last = ring[ring.length - 1]!;
      const i = pending.findIndex(pair => pair.some(p => same(p, last)));
      if (i < 0) return null;
      const [p, q] = pending.splice(i, 1)[0]!;
      ring.push(same(p, last) ? q : p);
    }
    ring.pop();
    if (ring.length < 3) return null;
    rings.push(ring);
  }

  // Reject spikes, touching holes and non-adjacent crossings, even when all
  // vertices of a hole happen to lie inside a concave outline.
  const edges = rings.flatMap(sides);
  const side = (a: Vec3, b: Vec3, p: Vec3) => dot(cross(sub(b, a), sub(p, a)), normal);
  for (const [a, b] of edges) {
    if (norm(sub(a, b)) <= 1e-4 || Math.abs(dot(sub(a, input[0]![0]), normal)) > JOIN) return null;
    for (const [c, d] of edges) {
      if (c !== a && c !== b && onSegment(c, a, b)) return null;
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return null;
    }
  }
  const origin = input[0]![0];
  const signed = (ring: Vec3[]) => sides(ring).reduce((s, [a, b]) => s + side(origin, a, b), 0);
  const ordered = rings.map(ring => ({ ring, area: signed(ring) })).sort((a, b) => Math.abs(b.area) - Math.abs(a.area));
  if (ordered.some(r => Math.abs(r.area) < 2e-9)) return null;
  ordered.forEach(({ ring, area }, i) => { if ((area > 0) !== (i === 0)) ring.reverse(); });
  const outer = ordered[0]!.ring, holes = ordered.slice(1).map(r => r.ring);
  const frame = frameOfLoop(outer);
  if (!frame) return null;
  for (const h of holes) {
    if (!insidePlate({ frame, outer, holes: holes.filter(other => other !== h) }, h[0]!)) return null;
  }
  return plateArea({ outer, holes, frame }) > 1e-9 ? { outer, holes } : null;
}
