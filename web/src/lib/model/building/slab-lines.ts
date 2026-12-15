/**
 * Lines across a slab in plan: a segment clipped to an outline less its holes, and the parallel
 * lines of a system (joists, planks, ribs) along a direction at given offsets. Pure.
 */
import type { P2 } from './draw-on-plan';
import { spanVector } from './slab-span';

/** The parts of the segment `a`–`b` inside the region the loops bound, by the even-odd rule: an outline less its holes. */
export function clipToRegion(a: P2, b: P2, loops: ReadonlyArray<readonly P2[]>): Array<[P2, P2]> {
  const d = { x: b.x - a.x, y: b.y - a.y };
  const ts = [0, 1];
  for (const loop of loops) for (let i = 0; i < loop.length; i++) {
    const p = loop[i]!, q = loop[(i + 1) % loop.length]!, e = { x: q.x - p.x, y: q.y - p.y };
    const den = d.x * e.y - d.y * e.x;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((p.x - a.x) * e.y - (p.y - a.y) * e.x) / den, u = ((p.x - a.x) * d.y - (p.y - a.y) * d.x) / den;
    if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
  }
  ts.sort((x, y) => x - y);
  const at = (t: number): P2 => ({ x: a.x + d.x * t, y: a.y + d.y * t });
  const out: Array<[P2, P2]> = [];
  for (let i = 0; i + 1 < ts.length; i++) {
    if (ts[i + 1]! - ts[i]! < 1e-9) continue;
    const m = at((ts[i]! + ts[i + 1]!) / 2);
    let inside = false;
    for (const loop of loops) for (let j = 0, k = loop.length - 1; j < loop.length; k = j++) {
      const p = loop[j]!, q = loop[k]!;
      if ((p.y > m.y) !== (q.y > m.y) && m.x < ((q.x - p.x) * (m.y - p.y)) / (q.y - p.y) + p.x) inside = !inside;
    }
    if (inside) out.push([at(ts[i]!), at(ts[i + 1]!)]);
  }
  return out;
}

/**
 * Lines along the direction `deg` across the outline, clipped to it less its holes: one at each of
 * `offsets` (m across the direction, from the outline's lowest point across it).
 */
export function linesAcross(loops: ReadonlyArray<readonly P2[]>, deg: number, offsets: (lo: number, hi: number) => number[]): Array<[P2, P2]> {
  const u = spanVector(deg), v = { x: -u.y, y: u.x };
  const outline = loops[0] ?? [];
  const along = outline.map((p) => p.x * u.x + p.y * u.y), across = outline.map((p) => p.x * v.x + p.y * v.y);
  const a0 = Math.min(...along) - 1, a1 = Math.max(...along) + 1, lo = Math.min(...across), hi = Math.max(...across);
  const out: Array<[P2, P2]> = [];
  for (const c of offsets(lo, hi)) {
    const p = { x: u.x * a0 + v.x * c, y: u.y * a0 + v.y * c }, q = { x: u.x * a1 + v.x * c, y: u.y * a1 + v.y * c };
    out.push(...clipToRegion(p, q, loops));
  }
  return out;
}
