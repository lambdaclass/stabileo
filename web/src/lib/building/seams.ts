import { planDifference, planUnion, type PlanPolygon } from '../engine/physical/physical-frame';
import { add, bodyEdges, bodySurface, cross, dot, facesOf, length, prismsOf, ringNormal, sub, unit, type BodySurface, type Solid, type Vec3 } from './solids';

const TOL = 1e-4;
type Edge = [Vec3, Vec3];
interface Side { a: Vec3; u: Vec3; len: number; n: Vec3; inward: Vec3 }

function sidesOf(s: Solid): Side[] {
  return facesOf(s).flatMap((f) => [f.r, ...f.holes].flatMap((ring, k) => {
    const turn = dot(ringNormal(ring), f.n) > 0 === (k === 0) ? 1 : -1;
    return ring.flatMap((a, i): Side[] => {
      const d = sub(ring[(i + 1) % ring.length]!, a), len = length(d);
      if (len < TOL) return [];
      const u = unit(d), c = cross(f.n, u);
      return [{ a, u, len, n: f.n, inward: [c[0] * turn, c[1] * turn, c[2] * turn] }];
    });
  }));
}

const same = (a: Vec3, b: Vec3) => dot(a, b) > 1 - 1e-6;
const against = (a: Vec3, b: Vec3) => dot(a, b) < -1 + 1e-6;

/** Whether the body's surface is smooth there: the faces where two solids touch hide each other, and what is left lies in one plane. */
function smooth(at: readonly Side[]): boolean {
  const left = [...at];
  for (let i = 0; i < left.length; i++) {
    const k = left.findIndex((q, j) => j > i && against(q.n, left[i]!.n) && same(q.inward, left[i]!.inward));
    if (k > 0) { left.splice(k, 1); left.splice(i, 1); i--; }
  }
  return left.length === 0 || (left.length === 2 && same(left[0]!.n, left[1]!.n) && against(left[0]!.inward, left[1]!.inward));
}

/** The edges to draw of a body, without the lines where one of its solids only continues another. */
export function outlineOf(solids: readonly Solid[]): Edge[] {
  const body = bodySurface(solids), edges = bodyEdges(body);
  if (!body.sweeps.length || solids.length < 2) return edges;
  const sides = [...prismsOf(body.layers), ...body.sweeps].flatMap(sidesOf);
  const drawn = new Set<string>(), key = (p: Vec3) => p.map((v) => Math.round(v / TOL) + 0).join(',');
  return edges.flatMap(([a, b]): Edge[] => {
    const d = sub(b, a), len = length(d);
    if (len < TOL) return [];
    const u = unit(d), at = (s: number): Vec3 => add(a, [u[0] * s, u[1] * s, u[2] * s]);
    const near = sides.flatMap((s) => {
      if (Math.abs(dot(s.u, u)) < 1 - 1e-6 || length(cross(sub(s.a, a), u)) > TOL) return [];
      const p = dot(sub(s.a, a), u), q = p + s.len * Math.sign(dot(s.u, u));
      return [{ s, from: Math.min(p, q), to: Math.max(p, q) }];
    });
    const cuts = [0, len, ...near.flatMap((x) => [x.from, x.to]).filter((x) => x > TOL && x < len - TOL)].sort((x, y) => x - y);
    const out: Edge[] = [];
    let open: number | null = null;
    for (let i = 0; i + 1 < cuts.length; i++) {
      const m = (cuts[i]! + cuts[i + 1]!) / 2, hide = cuts[i + 1]! - cuts[i]! < TOL || smooth(near.filter((x) => x.from < m && x.to > m).map((x) => x.s));
      if (!hide && open === null) open = cuts[i]!;
      if (hide && open !== null) { out.push([at(open), at(cuts[i]!)]); open = null; }
    }
    if (open !== null) out.push([at(open), b]);
    return out.filter(([p, q]) => { const k = [key(p), key(q)].sort().join(' '); return !drawn.has(k) && drawn.add(k); });
  });
}

/**
 * The surface to draw in 3D: where a sweep rests on a prism the sweep goes 2 mm into it and the prism
 * loses its top there. `foot` is the height of the sweep's own underside, not to be drawn either: any
 * of them would show through as a light crack, as the corners of the two do not match.
 */
export function drawnSurface(solids: readonly Solid[]): Omit<BodySurface, 'sweeps'> & { sweeps: Array<Solid & { foot?: number }> } {
  const body = bodySurface(solids), feet = new Map<number, PlanPolygon[]>();
  const sweeps = body.sweeps.map((s) => {
    const z = Math.min(...s.base.map((p) => p[2])), low = (p: Vec3) => p[2] - z < TOL, [dx, dy] = s.extrude;
    if (Math.abs(s.extrude[2]) > 1e-9 || !body.caps.some((c) => c.up && Math.abs(c.z - z) < TOL)) return s;
    s.base.forEach((a, i) => {
      const b = s.base[(i + 1) % s.base.length]!;
      if (low(a) && low(b)) feet.set(z, [...(feet.get(z) ?? []), ...planUnion([{ outer: [[a[0], a[1]], [b[0], b[1]], [b[0] + dx, b[1] + dy], [a[0] + dx, a[1] + dy]], holes: [] }])]);
    });
    return { ...s, foot: z - 0.002, base: s.base.map((p): Vec3 => (low(p) ? [p[0], p[1], z - 0.002] : p)) };
  });
  const caps = body.caps.flatMap((c) => { const under = c.up ? [...feet].flatMap(([z, ps]) => (Math.abs(z - c.z) < TOL ? ps : [])) : []; return under.length ? planDifference([c.polygon], under).map((polygon) => ({ ...c, polygon })) : [c]; });
  return { layers: body.layers, caps, sweeps };
}
