import { aided } from '../model/building/drafting-input';
import type { GridAxis } from '../model/grid';
import type { Building } from './building';
import { directionOf, type P2 } from './wall-bodies';

export type SnapKind = 'end' | 'mid' | 'axis' | 'column' | 'on' | 'angle' | 'grid' | 'free';
export interface Snapped { p: P2; kind: SnapKind }
export interface SnapTargets { points: Array<P2 & { kind: SnapKind }>; lines: Array<{ a: P2; b: P2 }>; axes: readonly GridAxis[] }

const dist = (p: P2, q: P2) => Math.hypot(p.x - q.x, p.y - q.y);

/** What a pointer can catch on a level: wall ends and middles, columns, crossings of the axes, the walls' lines. */
export function snapTargets(b: Building, levelId: string, axes: readonly GridAxis[]): SnapTargets {
  const points: SnapTargets['points'] = [], lines: SnapTargets['lines'] = [];
  for (const e of b.elements) {
    if (e.levelId !== levelId) continue;
    if (e.kind === 'wall' && e.line) {
      const { a, b: z } = e.line;
      points.push({ ...a, kind: 'end' }, { ...z, kind: 'end' }, { x: (a.x + z.x) / 2, y: (a.y + z.y) / 2, kind: 'mid' });
      lines.push({ a, b: z });
    } else if (e.kind === 'column' && e.box) points.push({ x: (e.box[0] + e.box[3]) / 2, y: (e.box[1] + e.box[4]) / 2, kind: 'column' });
  }
  const xs = axes.filter((a) => a.axis === 'x'), ys = axes.filter((a) => a.axis === 'y');
  for (const x of xs) for (const y of ys) points.push({ x: x.at, y: y.at, kind: 'axis' });
  return { points, lines, axes };
}

/** The point meant by the pointer, within `reach` metres: the nearest catch, else a squared or round one. */
export function snap(p: P2, t: SnapTargets, reach: number, last: P2 | null, o: { ortho: boolean; step: number; off?: boolean }): Snapped {
  if (o.off) return { p, kind: 'free' };
  const turned = aided(p, last, { ortho: o.ortho, polar: true, polarStep: 45, direction: 'free' });
  let best: Snapped | null = null, d = reach;
  for (const q of t.points) { const k = dist(p, q) * (q.kind === 'mid' ? 1.4 : 1); if (k < d) { d = k; best = { p: { x: q.x, y: q.y }, kind: q.kind }; } }
  if (best && !(o.ortho && last && dist(aided(best.p, last, { ortho: true, polar: false, polarStep: 0, direction: 'free' }), best.p) > 1e-6)) return best;
  for (const l of t.lines) {
    const { u, n, length } = directionOf(l), s = (turned.x - l.a.x) * u.x + (turned.y - l.a.y) * u.y, off = (turned.x - l.a.x) * n.x + (turned.y - l.a.y) * n.y;
    if (s < 0 || s > length || Math.abs(off) > reach * 0.7) continue;
    if (last) {
      const v = { x: turned.x - last.x, y: turned.y - last.y }, L = Math.hypot(v.x, v.y), k = (v.x * n.x + v.y * n.y) / (L || 1);
      if (L > 1e-6 && Math.abs(k) > 0.05) { const back = off / k; return { p: { x: turned.x - (v.x / L) * back, y: turned.y - (v.y / L) * back }, kind: 'on' }; }
    }
    return { p: { x: l.a.x + u.x * s, y: l.a.y + u.y * s }, kind: 'on' };
  }
  const onAxis = (k: 'x' | 'y', v: number) => t.axes.find((a) => a.axis === k && Math.abs(a.at - v) < reach * 0.7)?.at;
  const ax = onAxis('x', turned.x), ay = onAxis('y', turned.y);
  if (!last && (ax !== undefined || ay !== undefined)) return { p: { x: ax ?? round(turned.x, o.step), y: ay ?? round(turned.y, o.step) }, kind: 'axis' };
  if (last) {
    const L = dist(turned, last), to = round(L, o.step), squared = dist(turned, p) > 1e-9 || Math.abs(turned.x - last.x) < 1e-9 || Math.abs(turned.y - last.y) < 1e-9;
    if (L > 1e-9 && squared) return { p: { x: last.x + ((turned.x - last.x) / L) * to, y: last.y + ((turned.y - last.y) / L) * to }, kind: 'angle' };
  }
  return { p: { x: round(turned.x, o.step), y: round(turned.y, o.step) }, kind: 'grid' };
}
const round = (v: number, step: number) => Math.round(Math.round(v / step) * step * 1e6) / 1e6;
