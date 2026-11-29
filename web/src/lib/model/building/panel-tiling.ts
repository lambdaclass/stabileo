import { cross, dot, norm, type Vec3 } from '../edit/affine';

type Point = { x: number; y: number; z?: number };
type Cell = { nodes: readonly number[] };

const delta = (a: Point, b: Point): Vec3 => [a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0)];

export function panelTiling(panel: readonly number[], cells: readonly Cell[], nodes: ReadonlyMap<number, Point>) {
  const corners = panel.map(id => nodes.get(id));
  if (corners.length !== 4 || corners.some(n => !n)) return null;
  const origin = corners[0]!;
  const normal = cross(delta(corners[1]!, origin), delta(corners[3]!, origin));
  const length = norm(normal);
  if (!(length > 0)) return null;
  const scale = Math.max(1, ...corners.map(p => norm(delta(p!, origin))));
  const epsilon = 32 * Number.EPSILON * scale;
  const positiveTurn = (a: Point, b: Point, c: Point) => dot(cross(delta(b, a), delta(c, b)), normal) > 0;
  if (!corners.every((p, i) => positiveTurn(p!, corners[(i + 1) % 4]!, corners[(i + 2) % 4]!))) return null;

  const edges = new Map<string, [number, number] | null>();
  const intermediate = new Set<number>();
  for (const cell of cells) {
    if (cell.nodes.length !== 4) return null;
    const points = cell.nodes.map(id => nodes.get(id));
    if (!points.every(p => p && Math.abs(dot(delta(p, origin), normal)) <= epsilon * length)) return null;
    for (const [i, a] of cell.nodes.entries()) {
      if (!positiveTurn(points[i]!, points[(i + 1) % 4]!, points[(i + 2) % 4]!)) return null;
      if (!panel.includes(a)) intermediate.add(a);
      const b = cell.nodes[(i + 1) % 4]!;
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      const other = edges.get(key);
      if (other === undefined) edges.set(key, [a, b]);
      else if (other && other[0] === b && other[1] === a) edges.set(key, null);
      else return null;
    }
  }

  const next = new Map<number, number>();
  for (const edge of edges.values()) {
    if (!edge) continue;
    if (next.has(edge[0])) return null;
    next.set(...edge);
  }
  const sides = new Map<number, number[]>();
  for (const [i, start] of panel.entries()) {
    const end = panel[(i + 1) % 4]!;
    const a = nodes.get(start)!;
    const side = delta(nodes.get(end)!, a);
    const span = norm(side);
    let previous = 0;
    let id = start;
    while (id !== end) {
      const n = next.get(id);
      if (n === undefined) return null;
      next.delete(id);
      const from = delta(nodes.get(n)!, a);
      const along = dot(from, side);
      if (along <= previous || along > dot(side, side) || norm(cross(from, side)) > epsilon * span) return null;
      sides.set(id, [...(sides.get(id) ?? []), i]);
      if (n === end) sides.set(end, [...(sides.get(end) ?? []), i]);
      previous = along;
      id = n;
    }
  }
  return next.size ? null : { intermediate, sides };
}
