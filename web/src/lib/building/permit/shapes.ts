import { insidePolygon, planIntersection, polygonArea, type PlanPolygon, type XY } from '../../engine/physical/physical-frame';
import type { P2 } from '../wall-bodies';

const segment = (p: XY, a: XY, b: XY): number => {
  const dx = b[0] - a[0], dy = b[1] - a[1], k = dx * dx + dy * dy, t = k > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / k)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
const edges = (r: readonly XY[]): Array<[XY, XY]> => r.map((p, i) => [p, r[(i + 1) % r.length]!]);

/** How far a point is from the edge of a polygon, m; negative outside it. */
function depthIn(p: XY, poly: PlanPolygon): number {
  let d = Infinity;
  for (const ring of [poly.outer, ...poly.holes]) for (const [a, b] of edges(ring)) d = Math.min(d, segment(p, a, b));
  return insidePolygon(p, poly) ? d : -d;
}

/** The diameter of the largest circle that fits, m, short of it by less than `near`. */
export function inscribed(poly: PlanPolygon, near = 0.001): number {
  const xs = poly.outer.map((p) => p[0]), ys = poly.outer.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
  const size = Math.min(w, h);
  if (!(size > 0)) return 0;
  interface Cell { x: number; y: number; r: number; d: number; most: number }
  const cell = (x: number, y: number, r: number): Cell => { const d = depthIn([x, y], poly); return { x, y, r, d, most: d + r * Math.SQRT2 }; };
  let list: Cell[] = [], best = 0;
  for (let x = x0; x < x0 + w; x += size) for (let y = y0; y < y0 + h; y += size) list.push(cell(x + size / 2, y + size / 2, size / 2));
  while (list.length) {
    for (const c of list) best = Math.max(best, c.d);
    list = list.filter((c) => c.most > best + near / 2).flatMap((c) => { const r = c.r / 2; return [cell(c.x - r, c.y - r, r), cell(c.x + r, c.y - r, r), cell(c.x - r, c.y + r, r), cell(c.x + r, c.y + r, r)]; });
  }
  return best * 2;
}

export interface Extent { long: number; short: number; /** Along the longer side. */ along: XY; /** The polygon is that rectangle. */ whole: boolean; centre: XY }

/** The smallest rectangle round a polygon that lies along one of its sides. */
export function extentOf(poly: PlanPolygon): Extent {
  let best: (Extent & { area: number }) | null = null;
  for (const [a, b] of edges(poly.outer)) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-6) continue;
    const u: XY = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], s = poly.outer.map((p) => p[0] * u[0] + p[1] * u[1]), t = poly.outer.map((p) => -p[0] * u[1] + p[1] * u[0]);
    const s0 = Math.min(...s), s1 = Math.max(...s), t0 = Math.min(...t), t1 = Math.max(...t), ds = s1 - s0, dt = t1 - t0, area = ds * dt;
    if (best && area >= best.area - 1e-9) continue;
    const cs = (s0 + s1) / 2, ct = (t0 + t1) / 2;
    best = { area, long: Math.max(ds, dt), short: Math.min(ds, dt), along: ds >= dt ? u : [-u[1], u[0]], whole: false, centre: [cs * u[0] - ct * u[1], cs * u[1] + ct * u[0]] };
  }
  const { area, ...e } = best!;
  return { ...e, whole: polygonArea(poly) > area * 0.995 };
}

/** The least side of a room as the code takes it: of a rectangle its shorter side, of any other shape the circle that fits. */
export const sideOf = (poly: PlanPolygon): number => { const e = extentOf(poly); return e.whole ? e.short : inscribed(poly); };

/** The sides of a lot seen from its front: `across` along the front line, `in` from it. */
export interface LotFrame { o: P2; u: P2; n: P2; width: number; depth: number; sides: [[XY, XY], [XY, XY]] }

export function frameOf(outline: readonly P2[], front: number): LotFrame | null {
  const k = outline.length, a0 = outline[front], b0 = outline[(front + 1) % k];
  if (k < 3 || !a0 || !b0) return null;
  const turn = outline.reduce((s, p, i) => { const q = outline[(i + 1) % k]!; return s + p.x * q.y - q.x * p.y; }, 0), ccw = turn > 0;
  const [o, e] = ccw ? [a0, b0] : [b0, a0], width = Math.hypot(e.x - o.x, e.y - o.y);
  if (width < 0.1 || Math.abs(turn) < 0.1) return null;
  const u = { x: (e.x - o.x) / width, y: (e.y - o.y) / width }, n = { x: -u.y, y: u.x }, ring = ccw ? outline : [...outline].reverse(), at = ring.indexOf(o);
  const xy = (i: number): XY => { const p = ring[((i % k) + k) % k]!; return [p.x, p.y]; };
  const mid = { x: (o.x + e.x) / 2, y: (o.y + e.y) / 2 };
  let depth = Infinity;
  for (let i = 0; i < k; i++) { const t = hit([mid.x, mid.y], [n.x, n.y], xy(i), xy(i + 1)); if (t !== null && t > 1e-6) depth = Math.min(depth, t); }
  return Number.isFinite(depth) ? { o, u, n, width, depth, sides: [[xy(at - 1), xy(at)], [xy(at + 1), xy(at + 2)]] } : null;
}

export const depthFrom = (f: LotFrame, p: XY): number => (p[0] - f.o.x) * f.n.x + (p[1] - f.o.y) * f.n.y;
/** How far inside a side line of the lot a point is, m. */
export const fromSide = (s: [XY, XY], p: XY): number => { const L = Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) || 1; return ((s[1][0] - s[0][0]) * (p[1] - s[0][1]) - (s[1][1] - s[0][1]) * (p[0] - s[0][0])) / L; };

/** How far along a ray it meets a segment, or null. */
export function hit(p: XY, d: XY, a: XY, b: XY): number | null {
  const ex = b[0] - a[0], ey = b[1] - a[1], k = d[0] * ey - d[1] * ex;
  if (Math.abs(k) < 1e-12) return null;
  const t = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / k, s = ((a[0] - p[0]) * d[1] - (a[1] - p[1]) * d[0]) / k;
  return t >= 0 && s >= -1e-9 && s <= 1 + 1e-9 ? t : null;
}
export function reachOf(p: XY, d: XY, list: readonly PlanPolygon[]): number {
  let t = Infinity;
  for (const q of list) for (const r of [q.outer, ...q.holes]) for (const [a, b] of edges(r)) { const h = hit(p, d, a, b); if (h !== null) t = Math.min(t, h); }
  return t;
}

/** What of some polygons lies between two depths of the lot. */
export function between(f: LotFrame, list: readonly PlanPolygon[], from: number, to: number): PlanPolygon[] {
  const R = 1000, at = (s: number, t: number): XY => [f.o.x + f.u.x * s + f.n.x * t, f.o.y + f.u.y * s + f.n.y * t];
  return planIntersection([...list], [{ outer: [at(-R, from), at(R, from), at(R, to), at(-R, to)], holes: [] }]).filter((p) => polygonArea(p) > 1e-4);
}
