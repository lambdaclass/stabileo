import type { DimensionLine } from '../engine/architecture/architecture';
import type { Building } from './building';
import { asPrism } from './solids';
import { directionOf, type P2 } from './wall-bodies';

/** A dimension as drawn: `offset` to the left of `a → b`, m. */
export interface Dimension { uid?: string; a: P2; b: P2; offset: number; /** Nothing of the building is under one of its ends any more. */ loose?: true }

/** A corner standing out less than `LEAST` is not worth a dimension of its own, as a column a little wider than its wall. */
const SQUARE = 0.01, LEAST = 0.08, HIDDEN = 0.02;
interface Face { lo: number; hi: number; out: number; cuts: number[] }

/** The chains of the four sides of a level: near the building its corners and openings, and outside them the whole. */
export function outerDimensions(b: Building, levelId: string, gap = 0.9, step = 0.7): Dimension[] {
  const walls = b.elements.filter((e) => e.kind === 'wall' && e.levelId === levelId && e.line);
  const columns = b.elements.filter((e) => e.kind === 'column' && e.levelId === levelId && e.box);
  const rings = [...walls.flatMap((e) => (e.footprint?.length ? e.footprint.map((p) => p.outer) : e.solids.flatMap((s) => { const p = asPrism(s); return p ? [p.polygon.outer] : []; }))), ...columns.map((e) => [[e.box![0], e.box![1]], [e.box![3], e.box![4]]] as Array<[number, number]>)];
  const pts = rings.flat();
  if (!pts.length) return [];
  const box = [0, 1].map((k) => ({ lo: Math.min(...pts.map((p) => p[k]!)), hi: Math.max(...pts.map((p) => p[k]!)) })) as [{ lo: number; hi: number }, { lo: number; hi: number }];
  const out: Dimension[] = [];
  for (const k of [0, 1] as const) for (const side of [-1, 1] as const) {
    const o = (1 - k) as 0 | 1;
    const faces = walls.flatMap((e): Face[] => {
      const { u } = directionOf(e.line!), dir = [u.x, u.y][k]!, along = Math.abs(dir) > 1 - SQUARE;
      if (!along) return [];
      const mine = e.footprint?.length ? e.footprint.flatMap((p) => p.outer) : e.solids.flatMap((s) => asPrism(s)?.polygon.outer ?? []);
      if (!mine.length) return [];
      const from = [e.line!.a.x, e.line!.a.y][k]!, sign = Math.sign(dir);
      return [{ lo: Math.min(...mine.map((p) => p[k]!)), hi: Math.max(...mine.map((p) => p[k]!)), out: side * Math.max(...mine.map((p) => side * p[o]!)), cuts: (e.openings ?? e.piece?.openings ?? []).flatMap((x) => [from + sign * x.s0, from + sign * x.s1]) }];
    });
    const behind = (f: Face, v: number) => faces.some((g) => g !== f && side * (g.out - f.out) > 0.05 && g.lo < v - HIDDEN && g.hi > v + HIDDEN);
    const { lo, hi } = box[k], stops = [lo];
    for (const v of faces.flatMap((f) => [f.lo, f.hi, ...f.cuts].filter((x) => !behind(f, x))).sort((x, y) => x - y)) if (v - stops[stops.length - 1]! > LEAST && hi - v > LEAST) stops.push(v);
    stops.push(hi);
    const edge = side > 0 ? box[o].hi : box[o].lo, at = (v: number): P2 => (k === 0 ? { x: v, y: edge } : { x: edge, y: v });
    // To the left of a → b is outwards when the run goes this way round.
    const turn = (k === 0) === (side > 0), run = (p: number, q: number, offset: number) => out.push(turn ? { a: at(p), b: at(q), offset } : { a: at(q), b: at(p), offset });
    if (stops.length > 2) for (let i = 0; i + 1 < stops.length; i++) run(stops[i]!, stops[i + 1]!, gap);
    run(stops[0]!, stops[stops.length - 1]!, stops.length > 2 ? gap + step : gap);
  }
  return out;
}

/** The points of a level something can be measured from: the walls' ends and corners, the jambs of their openings, the columns. */
export function measurePoints(b: Building, levelId: string): P2[] {
  const out: P2[] = [];
  for (const e of b.elements) {
    if (e.levelId !== levelId || e.opening) continue;
    if (e.kind === 'wall' && e.line) {
      const { u, n, length } = directionOf(e.line), h = e.line.thickness / 2, at = (s: number, k: number): P2 => ({ x: e.line!.a.x + u.x * s + n.x * k, y: e.line!.a.y + u.y * s + n.y * k });
      for (const s of [0, length, ...(e.openings ?? []).flatMap((o) => [o.s0, o.s1])]) for (const k of [0, h, -h]) out.push(at(s, k));
      for (const p of e.footprint ?? []) for (const [x, y] of p.outer) out.push({ x, y });
    } else if (e.kind === 'column' && e.box) { const [x0, y0, , x1, y1] = e.box; out.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 }); for (const x of [x0, x1]) for (const y of [y0, y1]) out.push({ x, y }); }
  }
  return out;
}
export const onPoint = (p: P2, points: readonly P2[]): boolean => points.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 0.006);

/** The dimensions a person left on a level, each told loose when what an end was on is no longer there: its figure would be of a building that has changed. */
export function keptDimensions(list: readonly DimensionLine[], b: Building, levelId: string): Dimension[] {
  const mine = list.filter((d) => d.levelId === levelId), points = mine.length ? measurePoints(b, levelId) : [];
  return mine.map((d) => ({ uid: d.id, a: d.a, b: d.b, offset: d.offset, ...((d.held[0] && !onPoint(d.a, points)) || (d.held[1] && !onPoint(d.b, points)) ? { loose: true as const } : {}) }));
}
