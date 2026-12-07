/** Rectangles and bands of ground from which the regions of a ground model are cut. */
import type { Point } from './engine-types';
import type { GroundLayer } from './study';

export interface Rect { x0: number; x1: number; y0: number; y1: number }

export const outlineOf = (r: Rect): Point[] => [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]];

const EPS = 1e-9;
const solid = (r: Rect): boolean => r.x1 - r.x0 > EPS && r.y1 - r.y0 > EPS;

/** What is left of a rectangle with another cut out of it: below, above, left and right of the cut. */
export function carve(r: Rect, hole: Rect): Rect[] {
  const cut = { x0: Math.max(r.x0, hole.x0), x1: Math.min(r.x1, hole.x1), y0: Math.max(r.y0, hole.y0), y1: Math.min(r.y1, hole.y1) };
  if (!solid(cut)) return [r];
  return [
    { x0: r.x0, x1: r.x1, y0: r.y0, y1: cut.y0 },
    { x0: r.x0, x1: r.x1, y0: cut.y1, y1: r.y1 },
    { x0: r.x0, x1: cut.x0, y0: cut.y0, y1: cut.y1 },
    { x0: cut.x1, x1: r.x1, y0: cut.y0, y1: cut.y1 },
  ].filter(solid);
}

/** The pieces of a rectangle between vertical lines at `xs` and horizontal lines at `ys`. */
export function split(r: Rect, xs: readonly number[], ys: readonly number[]): Rect[] {
  const stops = (low: number, high: number, at: readonly number[]) => [low, ...[...at].filter((v) => v > low + EPS && v < high - EPS).sort((a, b) => a - b), high];
  const [cx, cy] = [stops(r.x0, r.x1, xs), stops(r.y0, r.y1, ys)];
  const out: Rect[] = [];
  for (let j = 0; j + 1 < cy.length; j++) for (let i = 0; i + 1 < cx.length; i++) out.push({ x0: cx[i]!, x1: cx[i + 1]!, y0: cy[j]!, y1: cy[j + 1]! });
  return out;
}

export interface Band { layer: GroundLayer; y0: number; y1: number }

/** The layers as bands from `top` down to `bottom`; the last one reaches the bottom. */
export function bands(layers: readonly GroundLayer[], top: number, bottom: number): Band[] {
  const out: Band[] = [];
  let y = top;
  layers.forEach((layer, k) => {
    const y0 = k === layers.length - 1 ? bottom : Math.max(bottom, y - layer.thickness);
    if (y - y0 > EPS) out.push({ layer, y0, y1: y });
    y = y0;
  });
  return out;
}

/** Height of a ground surface, given left to right, at `x`. */
export function surfaceAt(surface: readonly Point[], x: number): number {
  if (x <= surface[0]![0]) return surface[0]![1];
  for (let k = 0; k + 1 < surface.length; k++) {
    const [a, b] = [surface[k]!, surface[k + 1]!];
    if (x <= b[0]) return b[0] > a[0] ? a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]) : b[1];
  }
  return surface[surface.length - 1]![1];
}

/** The part of the band between `y0` and `y1` that lies under a ground surface, as an outline; nothing when none does. */
export function bandUnder(surface: readonly Point[], y0: number, y1: number): Point[] | null {
  const xs = new Set<number>(surface.map((p) => p[0]));
  for (let k = 0; k + 1 < surface.length; k++) {
    const [a, b] = [surface[k]!, surface[k + 1]!];
    for (const y of [y0, y1]) if ((a[1] - y) * (b[1] - y) < 0) xs.add(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
  }
  const top = [...xs].sort((a, b) => a - b).map((x): Point => [x, Math.min(y1, surfaceAt(surface, x))]);
  const first = top.findIndex((p, k) => p[1] > y0 + EPS || (top[k + 1]?.[1] ?? -Infinity) > y0 + EPS);
  const last = top.findLastIndex((p, k) => p[1] > y0 + EPS || (top[k - 1]?.[1] ?? -Infinity) > y0 + EPS);
  if (first < 0 || last <= first) return null;
  const upper = top.slice(first, last + 1).map((p): Point => [p[0], Math.max(p[1], y0)]);
  const outline: Point[] = [[upper[0]![0], y0], [upper[upper.length - 1]![0], y0], ...upper.reverse()];
  const distinct = outline.filter((p, k) => { const q = outline[(k + outline.length - 1) % outline.length]!; return Math.abs(p[0] - q[0]) > EPS || Math.abs(p[1] - q[1]) > EPS; });
  return distinct.filter((p, k) => {
    const [a, b] = [distinct[(k + distinct.length - 1) % distinct.length]!, distinct[(k + 1) % distinct.length]!];
    return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > EPS;
  });
}
