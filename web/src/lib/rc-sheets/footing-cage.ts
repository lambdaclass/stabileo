import { barArea } from './bars';
import { criticalSections, lenOf, sidesIn, type CriticalSection } from './footing-critical';
import { columnRect, grow, type FootingPlan, type Rect } from './footing-mechanics';
import type { PunchingCage } from './footing-types';

/** A leg stands this far inside the footing's sides past the cover, m: within the meshes' outer bars. */
export const LEG_INSET = 0.05;

type End = keyof Rect;
/** A leg, m from the footing's centroid, with the way to the column its hooks turn. */
export interface CageLeg { x: number; y: number; toward: [number, number] }
interface LineSide { end: End; x0: number; y0: number; x1: number; y1: number }

const alongX = (end: End) => end === 'y0' || end === 'y1';
const TOWARD: Record<End, [number, number]> = { x0: [1, 0], x1: [-1, 0], y0: [0, 1], y1: [0, -1] };
const endOf = (l: CageLeg): End => (l.toward[0] > 0 ? 'x0' : l.toward[0] < 0 ? 'x1' : l.toward[1] > 0 ? 'y0' : 'y1');

/** The sides of a line of stirrups `dist` from the column inside the footing's cover: every side a section crosses, out to an edge where one runs out to it. */
function lineSides(p: FootingPlan, sections: readonly CriticalSection[], cover: number, dist: number): LineSide[] {
  const line = grow(columnRect(p), dist), open = (e: End) => sections.some((s) => !Number.isFinite(s.rect[e]));
  const reach = { x0: open('x0') ? -Infinity : line.x0, x1: open('x1') ? Infinity : line.x1, y0: open('y0') ? -Infinity : line.y0, y1: open('y1') ? Infinity : line.y1 };
  return (['y0', 'y1', 'x0', 'x1'] as const).filter((e) => sections.some((s) => Number.isFinite(s.rect[e]))).flatMap((end) => {
    const only: Rect = alongX(end)
      ? { x0: reach.x0, x1: reach.x1, y0: end === 'y0' ? line.y0 : -Infinity, y1: end === 'y1' ? line.y1 : Infinity }
      : { y0: reach.y0, y1: reach.y1, x0: end === 'x0' ? line.x0 : -Infinity, x1: end === 'x1' ? line.x1 : Infinity };
    return sidesIn(only, p.B, p.L, cover + LEG_INSET).filter((s) => (Math.abs(s.y1 - s.y0) < 1e-12) === alongX(end)).map((s) => ({ ...s, end }));
  });
}

/** Where along a side of a line a section crosses its legs: the line's own length, or all of it towards an edge the section runs out to. Where it passes another column, d/2 beyond that one, it crosses none of these. */
const crossedBy = (s: CriticalSection, line: Rect, end: End, own: Rect): readonly [number, number] | null => {
  if (!Number.isFinite(s.rect[end]) || Math.abs(s.rect[end] - own[end]) > 1e-6) return null;
  const [lo, hi] = alongX(end) ? (['x0', 'x1'] as const) : (['y0', 'y1'] as const);
  return [Number.isFinite(s.rect[lo]) ? line[lo] : -Infinity, Number.isFinite(s.rect[hi]) ? line[hi] : Infinity];
};

const ownSection = (p: FootingPlan, d: number): Rect => grow(columnRect(p), d / 2);
const sectionsOf = (p: FootingPlan, d: number) => criticalSections(columnRect(p), d / 2, p.B, p.L);
const lineAt = (p: FootingPlan, cage: PunchingCage, k: number): Rect => grow(columnRect(p), cage.first + k * cage.spacing);

/** Each line's legs, spread evenly along its sides, never more than 2d apart (§8.7.6.3). */
export function cageLegs(p: FootingPlan, d: number, cover: number, cage: PunchingCage): CageLeg[][] {
  const sections = sectionsOf(p, d);
  return Array.from({ length: cage.lines }, (_, k) => {
    const sides = lineSides(p, sections, cover, cage.first + k * cage.spacing), total = sides.reduce((t, s) => t + lenOf(s), 0);
    if (!(total > 1e-9)) return [];
    const g = Math.min(total / Math.max(1, cage.legs), 2 * d);
    return sides.flatMap((s) => {
      const n = Math.max(1, Math.ceil(lenOf(s) / g - 1e-9));
      return Array.from({ length: n }, (_, j): CageLeg => { const t = (j + 0.5) / n; return { x: s.x0 + (s.x1 - s.x0) * t, y: s.y0 + (s.y1 - s.y0) * t, toward: TOWARD[s.end] }; });
    });
  });
}

/** The legs a section d/2 from the column crosses, in the line that gives it fewest. */
export function legsCrossed(p: FootingPlan, d: number, cage: PunchingCage, lines: readonly CageLeg[][], s: CriticalSection): number {
  const own = ownSection(p, d);
  const counts = lines.flatMap((legs, k) => (legs.length ? [legs.filter((l) => {
    const span = crossedBy(s, lineAt(p, cage, k), endOf(l), own), at = l.toward[0] ? l.y : l.x;
    return !!span && at > span[0] - 1e-9 && at < span[1] + 1e-9;
  }).length] : []));
  return counts.length ? Math.min(...counts) : 0;
}

/** The length of a cage's first line, and the legs it takes for each section to cross the steel it needs, mm²: no number is enough where one that needs steel crosses none of the line. */
export function legsFor(p: FootingPlan, d: number, cover: number, cage: Omit<PunchingCage, 'legs' | 'lines'>, needs: ReadonlyArray<{ section: CriticalSection; area: number }>): { total: number; legs: number } {
  const own = ownSection(p, d), sides = lineSides(p, sectionsOf(p, d), cover, cage.first), line = grow(columnRect(p), cage.first), total = sides.reduce((t, s) => t + lenOf(s), 0);
  const crossed = (s: CriticalSection) => sides.reduce((t, k) => {
    const span = crossedBy(s, line, k.end, own), [lo, hi] = alongX(k.end) ? [k.x0, k.x1] : [k.y0, k.y1];
    return span ? t + Math.max(0, Math.min(hi, span[1]) - Math.max(lo, span[0])) : t;
  }, 0);
  const legs = Math.max(2, ...needs.filter((n) => n.area > 0).map((n) => { const length = crossed(n.section); return length > 1e-9 ? Math.ceil((n.area / (barArea(cage.dia) * 100)) * (total / length) - 1e-9) : Infinity; }));
  return { total, legs };
}
