import type { V3 } from './ifc-writer';

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** A flat piece of a mesh in space: its unit normal, upwards, and its outline, counter-clockwise about it, with its openings clockwise. */
export interface PlanePatch { keys: string[]; normal: V3; outer: V3[]; holes: V3[][] }

/** The unit normal of a shell, upwards; null for one without area. */
export function shellNormal(points: readonly V3[]): V3 | null {
  const n: V3 = points.length === 4
    ? cross(sub(points[2]!, points[0]!), sub(points[3]!, points[1]!))
    : cross(sub(points[1]!, points[0]!), sub(points[2]!, points[0]!));
  const l = Math.hypot(...n);
  if (!(l > 1e-9)) return null;
  const s = (Math.abs(n[2]) > 1e-9 * l ? Math.sign(n[2]) : Math.sign(n[0]) || Math.sign(n[1])) / l;
  return [n[0] * s, n[1] * s, n[2] * s];
}

/** The closed rings of a set of directed edges, or null where they do not close one by one. */
function ringsOf(edges: ReadonlyArray<readonly [number, number]>): number[][] | null {
  const next = new Map<number, number>();
  for (const [a, b] of edges) {
    if (next.has(a)) return null;
    next.set(a, b);
  }
  const rings: number[][] = [];
  while (next.size) {
    const start = next.keys().next().value!, ring: number[] = [];
    for (let at = start; ;) {
      const to = next.get(at);
      if (to === undefined) return null;
      ring.push(at);
      next.delete(at);
      if (to === start) break;
      at = to;
    }
    rings.push(ring);
  }
  return rings;
}

/** The corners of a ring, without the points that lie on a side. */
function corners(ring: readonly V3[]): V3[] {
  return ring.filter((p, i) => {
    const a = sub(p, ring[(i + ring.length - 1) % ring.length]!), b = sub(ring[(i + 1) % ring.length]!, p);
    return Math.hypot(...cross(a, b)) > 1e-6 * Math.hypot(...a) * Math.hypot(...b);
  });
}

/** Twice the area a ring encloses about a normal, positive counter-clockwise. */
const turn = (ring: readonly V3[], n: V3) => dot(ring.reduce<V3>((s, p, i) => { const c = cross(p, ring[(i + 1) % ring.length]!); return [s[0] + c[0], s[1] + c[1], s[2] + c[2]]; }, [0, 0, 0]), n);

/** A ring without the points on its sides, counter-clockwise about `n` or clockwise (`way` −1). */
export function turned(ring: readonly V3[], n: V3, way: 1 | -1): V3[] {
  const r = corners(ring);
  return turn(r, n) * way > 0 ? r : r.reverse();
}

/** Whether a ring encloses more than the line a node left on a neighbour's side, or a seam, draws: 0.1 mm wide. */
const wide = (ring: readonly V3[], n: V3) => Math.abs(turn(ring, n)) > 1e-4 * ring.reduce((s, p, i) => s + Math.hypot(...sub(ring[(i + 1) % ring.length]!, p)), 0);

/** The flat pieces a mesh of shells is made of: the shells of one `body` (thickness, material) that share an edge and a plane, as one outline with its openings. */
export function planePatches(shells: ReadonlyArray<{ key: string; nodes: readonly number[]; body: string }>, at: (node: number) => V3 | null): PlanePatch[] {
  const read = shells.flatMap((s) => {
    const points = s.nodes.map(at);
    if (points.some((p) => !p)) return [];
    const normal = shellNormal(points as V3[]);
    if (!normal) return [];
    const nodes = turn(points as V3[], normal) > 0 ? [...s.nodes] : [...s.nodes].reverse();
    return [{ ...s, nodes, normal, points: points as V3[], patch: -1 }];
  });
  const byEdge = new Map<string, number[]>();
  const edge = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);
  read.forEach((s, i) => s.nodes.forEach((a, k) => {
    const key = edge(a, s.nodes[(k + 1) % s.nodes.length]!);
    byEdge.set(key, [...(byEdge.get(key) ?? []), i]);
  }));
  const flush = (a: (typeof read)[number], b: (typeof read)[number]) => dot(a.normal, b.normal) > 1 - 1e-6 && a.body === b.body;
  const patches: number[][] = [];
  read.forEach((s, i) => {
    if (s.patch >= 0) return;
    const own = [i];
    s.patch = patches.length;
    for (let k = 0; k < own.length; k++) {
      const here = read[own[k]!]!;
      here.nodes.forEach((a, j) => {
        for (const o of byEdge.get(edge(a, here.nodes[(j + 1) % here.nodes.length]!))!) {
          if (read[o]!.patch >= 0 || !flush(s, read[o]!)) continue;
          read[o]!.patch = s.patch;
          own.push(o);
        }
      });
    }
    patches.push(own);
  });
  return patches.flatMap((own) => {
    const members = own.map((i) => read[i]!), normal = members[0]!.normal;
    const sides = new Map<string, [number, number]>();
    for (const s of members) s.nodes.forEach((a, k) => {
      const b = s.nodes[(k + 1) % s.nodes.length]!;
      if (!sides.delete(`${b}:${a}`)) sides.set(`${a}:${b}`, [a, b]);
    });
    const rings = ringsOf([...sides.values()])?.map((r) => corners(r.map((n) => at(n)!))).filter((r) => wide(r, normal));
    const outer = rings?.filter((r) => turn(r, normal) > 0);
    if (outer?.length !== 1) return members.map((s) => ({ keys: [s.key], normal: s.normal, outer: s.nodes.map((n) => at(n)!), holes: [] }));
    return [{ keys: members.map((s) => s.key), normal, outer: outer[0]!, holes: rings!.filter((r) => turn(r, normal) <= 0) }];
  });
}
