import { criticalGeometry, type Side } from '../engine/detailing/punching-moment';
import { sidesOutside, type PlanPoint } from '../engine/detailing/punching-cut';
import { cuttingOpenings, type SlabOpening } from '../engine/detailing/slab-openings';
import type { PunchingFigure } from './punching-row';

type Outline = Pick<PunchingFigure, 'b' | 'h' | 'offset' | 'rounded' | 'open' | 'position'>;

const QUARTER = 24;
/** The sides of a control perimeter with rounded corners, run out to the slab's edges. */
function roundedSides(b: number, h: number, off: number, open: PunchingFigure['open'] = {}): Side[] {
  const x = { n: -(open.nx ?? b / 2), p: open.px ?? b / 2 }, y = { n: -(open.ny ?? h / 2), p: open.py ?? h / 2 }, sides: Side[] = [];
  const line = (x0: number, y0: number, x1: number, y1: number) => sides.push({ x0, y0, x1, y1 });
  if (open.ny === undefined) line(x.n, -h / 2 - off, x.p, -h / 2 - off);
  if (open.py === undefined) line(x.n, h / 2 + off, x.p, h / 2 + off);
  if (open.nx === undefined) line(-b / 2 - off, y.n, -b / 2 - off, y.p);
  if (open.px === undefined) line(b / 2 + off, y.n, b / 2 + off, y.p);
  for (const [i, j] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) {
    if (open[i > 0 ? 'px' : 'nx'] !== undefined || open[j > 0 ? 'py' : 'ny'] !== undefined) continue;
    const at = (k: number) => { const a = (k / QUARTER) * (Math.PI / 2); return [i * (b / 2 + off * Math.cos(a)), j * (h / 2 + off * Math.sin(a))] as const; };
    for (let k = 0; k < QUARTER; k++) line(...at(k), ...at(k + 1));
  }
  return sides;
}

const lengthOf = (sides: readonly Side[]) => sides.reduce((s, k) => s + Math.hypot(k.x1 - k.x0, k.y1 - k.y0), 0);
const lostShare = (sides: readonly Side[], openings: ReadonlyArray<readonly PlanPoint[]>) => { const all = lengthOf(sides); return all > 0 ? 1 - lengthOf(sidesOutside(sides, openings)) / all : 0; };

/** An outline grown across a way by the square root of its length that way over its width, its middle kept; null where it is no longer than wide or does not lie wholly past the column's face that way. */
function grownAcross(outline: readonly PlanPoint[], u: PlanPoint, b: number, h: number): PlanPoint[] | null {
  const along = outline.map((p) => p.x * u.x + p.y * u.y), across = outline.map((p) => p.y * u.x - p.x * u.y);
  const near = Math.min(...along), low = Math.min(...across), high = Math.max(...across), length = Math.max(...along) - near, width = high - low;
  if (near < (Math.abs(u.x) * b + Math.abs(u.y) * h) / 2 - 1e-3 || !(width > 1e-6) || length <= width * (1 + 1e-9)) return null;
  const middle = (low + high) / 2, k = Math.sqrt(length / width);
  return outline.map((_, i) => { const s = along[i]!, t = middle + (across[i]! - middle) * k; return { x: s * u.x - t * u.y, y: s * u.y + t * u.x }; });
}

/**
 * The openings as EN 1992-1-1 Fig. 6.14 takes them: one longer towards the column than wide counts √(l1·l2)
 * wide. The figure draws it straight in front of the column; for one in a diagonal l1 is read along each of
 * its sides and along the line to its middle, and the reading that hides the most of the perimeter kept.
 */
export function asWideAsLong(openings: readonly SlabOpening[], b: number, h: number, offset: number): SlabOpening[] {
  const around = roundedSides(b, h, offset);
  return openings.map((opening) => {
    const o = opening.outline, turn = o.map((p, i) => { const q = o[(i + 1) % o.length]!; return p.x * q.y - q.x * p.y; }), twice = turn.reduce((s, t) => s + t, 0);
    if (!(Math.abs(twice) > 1e-9)) return opening;
    const middle = (k: 'x' | 'y') => o.reduce((s, p, i) => s + turn[i]! * (p[k] + o[(i + 1) % o.length]![k]), 0) / (3 * twice), m = { x: middle('x'), y: middle('y') };
    const ways = [m, ...o.map((p, i) => { const q = o[(i + 1) % o.length]!, e = { x: q.x - p.x, y: q.y - p.y }, way = e.x * m.x + e.y * m.y < 0 ? -1 : 1; return { x: way * e.x, y: way * e.y }; })];
    let outline = o, lost = lostShare(around, [o]);
    for (const w of ways) {
      const l = Math.hypot(w.x, w.y), grown = l > 1e-6 ? grownAcross(o, { x: w.x / l, y: w.y / l }, b, h) : null, share = grown ? lostShare(around, [grown]) : 0;
      if (grown && share > lost + 1e-12) { outline = grown; lost = share; }
    }
    return outline === o ? opening : { ...opening, outline };
  });
}

/** A row's control perimeter as it runs, and what the lines from the column's centre tangent to its openings leave of it. */
export function perimeterLeft(figure: Outline, openings: readonly SlabOpening[]): { share: number; left: Side[]; sides: Side[] } {
  const { b, h, offset, open, position } = figure, cutting = cuttingOpenings(openings, open ?? {}, b, h, offset);
  const sides = figure.rounded ? roundedSides(b, h, offset, open) : criticalGeometry(b, h, 2 * offset, position, 'x', open).sides;
  return { share: lostShare(sides, cutting), left: sidesOutside(sides, cutting), sides };
}

/** The same share of the perimeter closed all round, save an opening the section already runs out to as to a free edge. */
export function closedShare(figure: Outline, openings: readonly SlabOpening[]): number {
  const { b, h, offset, open } = figure;
  return lostShare(figure.rounded ? roundedSides(b, h, offset) : criticalGeometry(b, h, 2 * offset, 'interior').sides, cuttingOpenings(openings, open ?? {}, b, h, offset));
}

/** The modulus ∫|e| dl of a perimeter about the column's axis, e along x or y. */
const modulus = (sides: readonly Side[], k: 'x' | 'y') => sides.reduce((s, v) => {
  const [p, q] = k === 'x' ? [v.x0, v.x1] : [v.y0, v.y1], l = Math.hypot(v.x1 - v.x0, v.y1 - v.y0);
  return s + l * (p * q >= 0 ? Math.abs(p + q) / 2 : (p * p + q * q) / (2 * Math.abs(q - p)));
}, 0);

/**
 * For the codes that set v = V/(u·d) + k·M/(W·d) with coefficients of their own: the share of u the
 * openings leave, never more than round the whole column, and how many times more the modulus W loses
 * than u does, for the moment along the column's b and along its h.
 */
export function openingsTake(figure: Outline, openings: readonly SlabOpening[] | undefined): { kept: number; alongB: number; alongH: number } {
  if (!openings?.length) return { kept: 1, alongB: 1, alongH: 1 };
  const { share, left, sides } = perimeterLeft(figure, openings), kept = 1 - Math.max(share, closedShare(figure, openings));
  const more = (k: 'x' | 'y') => Math.max(1, (kept * modulus(sides, k)) / modulus(left, k));
  return { kept, alongB: more('x'), alongH: more('y') };
}
