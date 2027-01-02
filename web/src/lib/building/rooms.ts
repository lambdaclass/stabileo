import { insidePolygon, planDifference, planUnion, polygonArea, type PlanPolygon, type XY } from '../engine/physical/physical-frame';
import type { P2 } from './wall-bodies';

/** What a room separator takes off each of the rooms it parts, m. */
const SEPARATOR = 0.001;
const SMALLEST = 0.25;

const ring = (r: readonly XY[]): P2[] => r.map(([x, y]) => ({ x, y }));
const reversed = (r: readonly XY[]): XY[] => [...r].reverse();

export function separatorStrip(a: P2, b: P2): PlanPolygon {
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / L * SEPARATOR, uy = (b.y - a.y) / L * SEPARATOR;
  return { outer: [[a.x - ux + uy, a.y - uy - ux], [b.x + ux + uy, b.y + uy - ux], [b.x + ux - uy, b.y + uy + ux], [a.x - ux - uy, a.y - uy + ux]], holes: [] };
}

const HAIR = 0.002;
const toSegment = (p: XY, a: XY, b: XY): number => {
  const dx = b[0] - a[0], dy = b[1] - a[1], k = dx * dx + dy * dy, t = k > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / k)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
/** A ring without the corners where it comes back on itself: the hairline slits rounding leaves between two walls that touch. */
function withoutSlits(r: XY[]): XY[] {
  const out = [...r];
  for (let i = 0; i < out.length && out.length > 3;) {
    const k = out.length, a = out[(i + k - 1) % k]!, b = out[i]!, c = out[(i + 1) % k]!;
    if (toSegment(a, b, c) < HAIR || toSegment(c, a, b) < HAIR) { out.splice(i, 1); i = Math.max(0, i - 2); } else i++;
  }
  return out;
}

export interface FoundRoom { polygon: PlanPolygon; area: number; outline: P2[]; holes: P2[][] }

/** The spaces closed by walls, columns and separators: net areas, to the walls' faces, less what stands inside. */
export function findRooms(obstacles: readonly PlanPolygon[]): FoundRoom[] {
  const solid = planUnion([...obstacles]);
  const out: FoundRoom[] = [];
  for (const s of solid) for (const h of s.holes) {
    const space: PlanPolygon = { outer: withoutSlits(reversed(h)), holes: [] };
    const within = solid.filter((o) => o !== s && insidePolygon(o.outer[0]!, space));
    const net = within.length ? planDifference([space], within) : [space];
    for (const polygon of net) {
      const area = polygonArea(polygon);
      if (area >= SMALLEST) out.push({ polygon, area, outline: ring(polygon.outer), holes: polygon.holes.map(ring) });
    }
  }
  return out.sort((a, b) => b.area - a.area);
}

export const roomAt = (rooms: readonly FoundRoom[], p: P2): FoundRoom | undefined => rooms.find((r) => insidePolygon([p.x, p.y], r.polygon));

/** A point well inside a polygon, where a label or a room's seed can go. */
export function innerPoint(polygon: PlanPolygon): P2 {
  const o = polygon.outer, a = o.reduce((s, p, i) => { const q = o[(i + 1) % o.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  if (Math.abs(a) > 1e-9) {
    const c = o.reduce((s, p, i) => { const q = o[(i + 1) % o.length]!, k = p[0] * q[1] - q[0] * p[1]; return [s[0]! + (p[0] + q[0]) * k, s[1]! + (p[1] + q[1]) * k]; }, [0, 0]).map((v) => v / (3 * a)) as XY;
    if (insidePolygon(c, polygon)) return { x: c[0], y: c[1] };
  }
  const ys = polygon.outer.map((p) => p[1]);
  const lo = Math.min(...ys), hi = Math.max(...ys);
  let best: { p: P2; w: number } | null = null;
  for (let k = 1; k < 12; k++) {
    const y = lo + ((hi - lo) * (k + 0.137)) / 12.2;
    const xs: number[] = [];
    for (const r of [polygon.outer, ...polygon.holes]) for (let i = 0; i < r.length; i++) {
      const a = r[i]!, b = r[(i + 1) % r.length]!;
      if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const w = Math.min(xs[i + 1]! - xs[i]!, 2 * Math.min(y - lo, hi - y) + 0.5);
      if (!best || w > best.w + 1e-9) best = { p: { x: (xs[i]! + xs[i + 1]!) / 2, y }, w };
    }
  }
  return best?.p ?? { x: polygon.outer[0]![0], y: polygon.outer[0]![1] };
}
