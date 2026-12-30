/**
 * How a column storey's bars go on from the storey below: the bars from below (or a footing's
 * dowels) are cranked in at 1:6 by one bar's diameter, so they lap in contact beside this storey's
 * bars, which stand straight at the faces (§10.7.4.1, §25.5.1.3; FIUBA §11.5, §15.7, Fig. 7.8.1);
 * where its faces step in, the crank takes the step as well or, past the offset the code allows a
 * crank, the bars stop and leave the lap to separate dowels (ACI 318-19 and CIRSOC 201-2025
 * §10.7.4.1–10.7.4.2: 75 mm; the FIUBA notes round it to 80 mm, §15.7, and the code in force
 * prevails); and how long a lap between bars of two sizes is.
 */
import { stackPattern, type ColumnDemand, type ColumnRow, type StackPlace } from './column-row';
import type { PlacedBar } from './column-layout';
import type { Fmt } from './format';
import { check, type CheckLine } from './types';

/** The largest offset of a face the bars from below are cranked through, m. */
export const CRANK_LIMIT = 0.075;
/** The steepest a cranked bar runs, horizontal to vertical. */
export const CRANK_SLOPE = 1 / 6;

export interface StackStep {
  /** How far the faces step in, m. */
  offset: number;
  /** Separate dowels instead of the bars from below cranked. */
  dowels: boolean;
  changedPattern?: true;
}

/** How far a bar from below is cranked in to lap in contact beside the bar it meets, m: the larger bar's diameter, centre to centre. */
export const lapOffset = (below: number, own: number): number => Math.max(below, own) / 1000;

/** Which way a bar is cranked in to lap beside the one above, in the section's axes: a corner along its diagonal, a face bar square to its face, an inner bar square to the nearer face. */
export function inwardOf(bar: Pick<PlacedBar, 'x' | 'y' | 'row'>, d: { b: number; h: number }): [number, number] {
  const sx = bar.x < 0 ? 1 : -1, sy = bar.y < 0 ? 1 : -1;
  if (bar.row === 'ring') { const r = Math.hypot(bar.x, bar.y); return [-bar.x / r, -bar.y / r]; }
  if (bar.row === 'corner') return [sx / Math.SQRT2, sy / Math.SQRT2];
  if (bar.row === 'b') return [0, sy];
  if (bar.row === 'h') return [sx, 0];
  return d.b / 2 - Math.abs(bar.x) <= d.h / 2 - Math.abs(bar.y) ? [sx, 0] : [0, sy];
}

/** The step the storey's faces make over the one below, none where they do not step in. */
type Pattern = NonNullable<StackPlace['pattern']>;
type Section = Pick<ColumnDemand, 'b' | 'h' | 'shift'>;

export function faceMovement(lower: Section, upper: Section) {
  const [lx, ly] = lower.shift ?? [0, 0], [ux, uy] = upper.shift ?? [0, 0];
  const b = (lower.b - upper.b) / 2, h = (lower.h - upper.h) / 2;
  const mm = (m: number) => Math.round(m * 1e6) / 1e6 + 0;
  return { pb: mm(b + lx - ux), nb: mm(b - lx + ux), ph: mm(h + ly - uy), nh: mm(h - ly + uy) };
}

function maxFaceMovement(lower: Section, upper: Section) {
  const s = faceMovement(lower, upper);
  return Math.max(Math.abs(s.pb), Math.abs(s.nb), Math.abs(s.ph), Math.abs(s.nh));
}

export function stackStep(offset: number | undefined, lower?: Pattern, upper?: Pattern): StackStep | null {
  const changed = lower && upper && (lower.nx !== upper.nx || lower.ny !== upper.ny || lower.ring !== upper.ring ||
    lower.inner?.nx !== upper.inner?.nx || lower.inner?.ny !== upper.inner?.ny ||
    (lower.inner?.rows ?? 1) !== (upper.inner?.rows ?? 1));
  if (changed) return { offset: offset ?? 0, dowels: true, changedPattern: true };
  return offset !== undefined && offset > 1e-4 ? { offset, dowels: offset >= CRANK_LIMIT - 1e-6 } : null;
}

export function jointStep(lower: ColumnRow, upper: ColumnRow) {
  return stackStep(maxFaceMovement(lower.demand, upper.demand), stackPattern(lower.adopted), stackPattern(upper.adopted));
}

/** The note a storey whose faces step in carries: the crank or the dowels, with the code's clause and the FIUBA criterion. */
export function stepCheck(step: StackStep | null, fmt: Fmt, clause: string): CheckLine | null {
  if (!step) return null;
  if (step.changedPattern) return check('rcSheets.v.colPatternDowels', true, { clause });
  const at = `${fmt(step.offset * 100, 1)} cm`;
  return step.dowels
    ? check('rcSheets.v.colOffset', true, { clause, demand: at, capacity: `≥ ${fmt(CRANK_LIMIT * 100, 1)} cm` })
    : check('rcSheets.v.colCrank', true, { clause, demand: at, capacity: `< ${fmt(CRANK_LIMIT * 100, 1)} cm · 1:${fmt(1 / CRANK_SLOPE, 0)}` });
}

export function stockLapBasis(diameters: readonly number[], largest: number, own: (dia: number) => number, tension: (dia: number) => number) {
  const lowerAnchorage: Record<number, { own: number; tension: number }> = {};
  for (const dia of new Set([...diameters, largest])) lowerAnchorage[dia] = { own: own(dia), tension: tension(dia) };
  return { stockLap: own(largest), lowerAnchorage };
}

export function mixedLap(own: number, below: number | undefined, lap: (dia: number) => number, development: (dia: number) => number): number {
  if (below === undefined || below === own) return lap(own);
  return Math.max(lap(Math.min(own, below)), development(Math.max(own, below)));
}

/** Where a storey sits over the one below: that one's pattern of bars, inner rows included, its largest bar, and how far the faces step in, m. */
export function stackOver(below: Pick<ColumnRow, 'adopted' | 'b' | 'h'> & { demand?: Section }, d: Section): StackPlace {
  const a = below.adopted, largest = Math.max(a.corner, a.dx, a.dy, a.inner && a.inner.nx + a.inner.ny > 0 ? a.inner.dia : 0);
  return {
    pattern: stackPattern(a),
    fromBelow: true, offset: maxFaceMovement(below.demand ?? below, d), belowDia: largest,
  };
}
