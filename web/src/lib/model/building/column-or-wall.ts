/**
 * Whether what is drawn as a column is a column or a wall, by CYPECAD's rule: a wall when its side
 * is more than five times its thickness. And the walls a shape gives: one along the long side of a
 * rectangle, or one per side of a polyline drawn with a thickness.
 */
import type { Footprint, P2 } from './draw-on-plan';

export const WALL_RATIO = 5;

export const isWallShape = (f: Pick<Footprint, 'b' | 'h'>): boolean => {
  const lo = Math.min(f.b, f.h), hi = Math.max(f.b, f.h);
  return lo > 1e-6 && hi > WALL_RATIO * lo;
};

/** The wall a rectangle gives: its axis along the long side, through the middle, and its thickness. */
export function wallFromFootprint(f: Footprint): { a: P2; b: P2; thickness: number } {
  const alongU = f.b >= f.h;
  const half = (alongU ? f.b : f.h) / 2;
  const d = alongU ? f.u : f.v;
  return {
    a: { x: f.center.x - d.x * half, y: f.center.y - d.y * half },
    b: { x: f.center.x + d.x * half, y: f.center.y + d.y * half },
    thickness: alongU ? f.h : f.b,
  };
}

/**
 * The walls of a polyline drawn with a thickness: one per side, each moved half its thickness to
 * the left (`align` +1), the right (−1) or not at all (0) of the line drawn, so a wall can be drawn
 * along one face of the template. Consecutive sides meet where their axes do.
 */
export function polylineWalls(pts: readonly P2[], thickness: number, align: -1 | 0 | 1): Array<{ a: P2; b: P2 }> {
  if (pts.length < 2) return [];
  const off = align * thickness / 2;
  const lines = pts.slice(1).map((q, i) => {
    const p = pts[i]!;
    const L = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const n = { x: -(q.y - p.y) / L * off, y: (q.x - p.x) / L * off };
    return { a: { x: p.x + n.x, y: p.y + n.y }, b: { x: q.x + n.x, y: q.y + n.y } };
  });
  if (off === 0) return lines;
  for (let i = 0; i + 1 < lines.length; i++) {
    const s = lines[i]!, r = lines[i + 1]!;
    const d1 = { x: s.b.x - s.a.x, y: s.b.y - s.a.y }, d2 = { x: r.b.x - r.a.x, y: r.b.y - r.a.y };
    const den = d1.x * d2.y - d1.y * d2.x;
    if (Math.abs(den) < 1e-9) continue;
    const w = { x: r.a.x - s.a.x, y: r.a.y - s.a.y };
    const t = (w.x * d2.y - w.y * d2.x) / den;
    const meet = { x: s.a.x + d1.x * t, y: s.a.y + d1.y * t };
    s.b = meet; r.a = { ...meet };
  }
  return lines;
}
