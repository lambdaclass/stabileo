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

/** A row's control perimeter as it runs, and what the lines from the column's centre tangent to its openings leave of it. */
export function perimeterLeft(figure: Outline, openings: readonly SlabOpening[]): { share: number; left: Side[]; sides: Side[] } {
  const { b, h, offset, open, position } = figure, cutting = cuttingOpenings(openings, open ?? {}, b, h, offset);
  const sides = figure.rounded ? roundedSides(b, h, offset, open) : criticalGeometry(b, h, 2 * offset, position, 'x', open).sides;
  return { share: lostShare(sides, cutting), left: sidesOutside(sides, cutting), sides };
}

/** The same share of the perimeter closed all round, an opening the joint stands on counted as any other. */
export function closedShare(figure: Outline, openings: readonly SlabOpening[]): number {
  const { b, h, offset } = figure;
  return lostShare(figure.rounded ? roundedSides(b, h, offset) : criticalGeometry(b, h, 2 * offset, 'interior').sides, openings.map((k) => k.outline));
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
