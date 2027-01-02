import type { PressureField } from '../engine/foundation/pressure-field';
import { gammaV, type Side } from '../engine/detailing/punching-moment';
import { PHI_SHEAR, type ColumnPosition } from '../engine/detailing/punching-shear';
import { alphaOfSides, clip, columnRect, grow, plainPunchingVc, punched, soilOn, type FootingPlan, type Punch, type Rect } from './footing-mechanics';
import { actingTogether, groupedArea, holding, type OtherLoad } from './footing-shared-sections';
import type { FootingAction } from './footing-types';

/** A rectangle's sides as a critical section inside the plan less `inset`: a side at or past an edge is left out, the others cut at the edges. */
export function sidesIn(r: Rect, B: number, L: number, inset = 0): Side[] {
  const X = B / 2 - inset, Y = L / 2 - inset;
  const c = clip(r, X, Y);
  if (c.x1 - c.x0 < 1e-9 || c.y1 - c.y0 < 1e-9) return [];
  const out: Side[] = [];
  if (r.y0 > -Y + 1e-6) out.push({ x0: c.x0, y0: r.y0, x1: c.x1, y1: r.y0 });
  if (r.y1 < Y - 1e-6) out.push({ x0: c.x0, y0: r.y1, x1: c.x1, y1: r.y1 });
  if (r.x0 > -X + 1e-6) out.push({ x0: r.x0, y0: c.y0, x1: r.x0, y1: c.y1 });
  if (r.x1 < X - 1e-6) out.push({ x0: r.x1, y0: c.y0, x1: r.x1, y1: c.y1 });
  return out;
}

export const lenOf = (s: Side) => Math.hypot(s.x1 - s.x0, s.y1 - s.y0);
const lengthOf = (sides: readonly Side[]) => sides.reduce((t, s) => t + lenOf(s), 0);

/**
 * A critical section: its sides, and the rectangle they close, without end where it runs out to an
 * edge; `middle` where it runs out to two round a column near neither. Where it holds other loads
 * too, which they are and the rectangle round all of them.
 */
export interface CriticalSection { sides: Side[]; rect: Rect; middle?: true; inside?: number[]; loaded?: Rect }

interface Ending { out: readonly [boolean, boolean]; near: boolean }
type Reach = readonly [lo: boolean, hi: boolean];

/** The column whose place tells which edges are near, and how far past it its own section stands. */
interface Judged { area: Rect; off: number }

/**
 * Which edges along an axis a column is near: where it leaves one less than half the room it leaves
 * the one across, which is out of the middle third of the room it has, or where its section would
 * be shorter running out to that edge alone.
 */
const nearAlong = (from: number, to: number, off: number, E: number, across: number): Reach => {
  const near = (room: number, facing: number) => 2 * room < facing - 1e-6 || 2 * (room - off) < across + 2 * off - 1e-9;
  return [near(from + E, E - to), near(E - to, from + E)];
};

/** How a section may end along an axis: an edge it reaches ends it; clear of both, it closes or runs out to either. */
const endings = (from: number, to: number, off: number, E: number, near: Reach): readonly Ending[] => {
  const met = [from + E <= off + 1e-6, E - to <= off + 1e-6] as const;
  return met[0] || met[1] ? [{ out: met, near: true }] : [{ out: [false, false], near: true }, { out: [true, false], near: near[0] }, { out: [false, true], near: near[1] }];
};

/**
 * The sections `off` past a loaded area that can punch a plan (§22.6.4.1): the one closed on every
 * side the edges leave, and each that runs out to an edge and would be longer closed there. Two
 * edges at once make a corner where the column is near each: round one in the middle of an
 * ordinary footing, or of its line at an edge, the corner is left out. The shortest holds more
 * soil inside and may be the less stressed, so they are all read.
 */
export const criticalSections = (area: Rect, off: number, B: number, L: number, column: Judged = { area, off }): CriticalSection[] => sectionsRound(area, off, B, L, column).filter((s) => !s.middle);

const sameRect = (a: Rect, b: Rect) => (['x0', 'x1', 'y0', 'y1'] as const).every((k) => a[k] === b[k] || Math.abs(a[k] - b[k]) < 1e-9);

/**
 * The sections that can punch a footing at one of its columns, with the other loads of the footing
 * that fall inside. Round the column `off` past `area`; and, `grouped`, round it and the columns
 * whose own sections overlap its own. One that would cross a load passes `past` it instead. Where
 * that leaves only sides that face each other, the strip is cut from edge to edge and its one-way
 * shear is checked apart.
 */
function sectionsAmong(area: Rect, off: number, B: number, L: number, column: Judged, others: readonly OtherLoad[], grouped: boolean, past: number): CriticalSection[] {
  const own = sectionsRound(area, off, B, L, column);
  if (!others.length) return own;
  const group = grouped ? groupedArea(area, others, off) : area;
  const all = (group === area ? own : [...own, ...sectionsRound(group, off, B, L, { area: group, off })]).map((s): CriticalSection => {
    const { rect, loaded, inside } = holding(s.rect, area, others, past);
    return inside.length ? { ...s, rect, sides: sidesIn(rect, B, L), loaded, inside } : s;
  });
  const apart = all.filter((s, i) => s.sides.length > 0 && all.findIndex((o) => sameRect(o.rect, s.rect)) === i), read = apart.filter((s) => !s.inside || positionOfSides(s.sides).read);
  return read.length ? read : apart;
}

/** Those, and the corners left out round a column in the middle of its plan. */
function sectionsRound(area: Rect, off: number, B: number, L: number, { area: k, off: own }: Judged): CriticalSection[] {
  const r = grow(area, off);
  const xs = endings(area.x0, area.x1, off, B / 2, nearAlong(k.x0, k.x1, own, B / 2, k.y1 - k.y0)), ys = endings(area.y0, area.y1, off, L / 2, nearAlong(k.y0, k.y1, own, L / 2, k.x1 - k.x0));
  const grid = xs.map(({ out: x }) => ys.map(({ out: y }) => {
    const rect = { x0: x[0] ? -Infinity : r.x0, x1: x[1] ? Infinity : r.x1, y0: y[0] ? -Infinity : r.y0, y1: y[1] ? Infinity : r.y1 };
    const sides = sidesIn(rect, B, L);
    return { rect, sides, length: lengthOf(sides) };
  }));
  const shorter = (i: number, j: number, m: number, n: number) => grid[i]![j]!.length < grid[m]![n]!.length - 1e-9;
  const counts = (i: number, j: number) => {
    if (!i && !j) return true;
    const { sides } = grid[i]![j]!;
    if (!sides.some((k) => k.x0 === k.x1) || !sides.some((k) => k.y0 === k.y1) || !shorter(i, j, 0, 0)) return false;
    return !i || !j || (shorter(i, j, 0, j) && shorter(i, j, i, 0));
  };
  const runsOut = ({ out }: Ending) => out[0] || out[1];
  const near = (i: number, j: number) => !runsOut(xs[i]!) || !runsOut(ys[j]!) || (xs[i]!.near && ys[j]!.near);
  return grid.flatMap((row, i) => row.flatMap(({ sides, rect }, j) => (sides.length > 0 && counts(i, j) ? [{ sides, rect, ...(near(i, j) ? {} : { middle: true as const }) }] : [])));
}

/** A footing deeper under a drop: the drop's plan, and the depth outside it. */
export interface Shallower { within: Rect; d: number }

/** Each side cut where it leaves the drop, with how deep each piece is for `d` under it. */
function piecesOf(sides: readonly Side[], d: number, past?: Shallower): Array<Side & { k: number }> {
  if (!past) return sides.map((s) => ({ ...s, k: 1 }));
  const { within: w } = past, k = past.d / d;
  return sides.flatMap((s) => {
    const level = Math.abs(s.y1 - s.y0) < 1e-12, [at, lo, hi, from, to] = level ? [s.y0, w.y0, w.y1, w.x0, w.x1] : [s.x0, w.x0, w.x1, w.y0, w.y1], [a, b] = level ? [s.x0, s.x1] : [s.y0, s.y1];
    if (at < lo - 1e-9 || at > hi + 1e-9) return [{ ...s, k }];
    const cuts = [a, Math.min(b, Math.max(a, from)), Math.max(a, Math.min(b, to)), b];
    return [0, 1, 2].filter((i) => cuts[i + 1]! - cuts[i]! > 1e-9).map((i) => ({ ...(level ? { x0: cuts[i]!, x1: cuts[i + 1]!, y0: s.y0, y1: s.y1 } : { x0: s.x0, x1: s.x1, y0: cuts[i]!, y1: cuts[i + 1]! }), k: i === 1 ? 1 : k }));
  });
}

/**
 * The largest shear stress on a section of these sides, MPa (§8.4.4.2): the shear over bo·d and
 * its moments about the section's centroid, each carried by eccentric shear in γv on Jc of the
 * sides as laid, each on the depth it has, about both axes at once. The moments are the statics of what punches where edges
 * cut the section; round a whole one, or a `held` one, the column's own and the shear times its
 * offset, in the worst of their senses.
 */
export function sectionStress(sides: readonly Side[], deep: number, on: Punch, past?: Shallower): { vu: number; bo: number; d: number } {
  const bo = sides.reduce((t, s) => t + lenOf(s), 0), pieces = piecesOf(sides, deep, past);
  if (!(bo > 1e-9)) return { vu: 0, bo: 0, d: deep };
  const weighed = pieces.reduce((t, s) => t + lenOf(s) * s.k, 0), area = weighed * deep;
  const cx = pieces.reduce((t, s) => t + lenOf(s) * s.k * (s.x0 + s.x1) / 2, 0) / weighed, cy = pieces.reduce((t, s) => t + lenOf(s) * s.k * (s.y0 + s.y1) / 2, 0) / weighed;
  let JcY = 0, JcX = 0, JcXY = 0;
  for (const s of pieces) {
    const d = s.k * deep, L = lenOf(s), mx = (s.x0 + s.x1) / 2 - cx, my = (s.y0 + s.y1) / 2 - cy, alongX = Math.abs(s.y1 - s.y0) < 1e-12;
    JcY += alongX ? d * L ** 3 / 12 + L * d ** 3 / 12 + d * L * mx * mx : d * L * mx * mx;
    JcX += alongX ? d * L * my * my : d * L ** 3 / 12 + L * d ** 3 / 12 + d * L * my * my;
    JcXY += d * L * mx * my;
  }
  const xs = sides.flatMap((s) => [s.x0, s.x1]), ys = sides.flatMap((s) => [s.y0, s.y1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const gY = gammaV(x1 - x0, y1 - y0), gX = gammaV(y1 - y0, x1 - x0), mean = on.N / area, D = JcX * JcY - JcXY * JcXY;
  const both = (mx: number, my: number): number => {
    const alongX = (gY * mx * JcX - gX * my * JcXY) / D, alongY = (gX * my * JcY - gY * mx * JcXY) / D;
    return Math.max(...xs.map((x, i) => Math.abs(mean + alongX * (x - cx) + alongY * (ys[i]! - cy))));
  };
  const turns = D > 1e-12 * JcX * JcY && D > 0;
  if (sides.length < 4 && !on.held && turns) return { vu: both(on.x - on.N * cx, on.y - on.N * cy) / 1000, bo, d: area / bo };
  const MscY = Math.abs(on.own.x) + Math.abs(on.N * (cx - on.at.x)), MscX = Math.abs(on.own.y) + Math.abs(on.N * (cy - on.at.y));
  const vMy = JcY > 1e-12 ? (gY * MscY * Math.max(x1 - cx, cx - x0)) / JcY : 0;
  const vMx = JcX > 1e-12 ? (gX * MscX * Math.max(y1 - cy, cy - y0)) / JcX : 0;
  const added = mean + vMy + vMx, skewed = turns && Math.abs(JcXY) > 1e-9 * Math.sqrt(JcX * JcY);
  return { vu: Math.max(added, ...(skewed ? [both(MscY, MscX), both(-MscY, MscX), both(MscY, -MscX), both(-MscY, -MscX)] : [])) / 1000, bo, d: area / bo };
}

/** vc of Table 22.6.5.2 for a loaded area of these proportions and a section of these sides, MPa (λs = 1, §13.2.6.2(b)). */
export const plainVc = (fc: number, r: Rect, sides: readonly Side[], d: number, bo: number): number => {
  const beta = Math.max(r.x1 - r.x0, r.y1 - r.y0) / Math.max(1e-9, Math.min(r.x1 - r.x0, r.y1 - r.y0));
  return plainPunchingVc(fc, beta, alphaOfSides(sides.length), d, bo);
};

/** `Vu` is the force that punches it, kN, in the sense it does: a column loaded less than the soil inside is punched upward. */
export interface SectionReading { section: CriticalSection; vu: number; Vu: number; phiVc: number; vc: number; bo: number }

/** What a column punches its footing with in one combination: the soil under the whole base, its action at its node `stub` above the footing, and the other loads on it. */
export interface Punching { f: PressureField; p: FootingPlan; a: FootingAction; stub: number; held: boolean; others?: readonly OtherLoad[] }

/** Every section `off` past a loaded area (`at` the column's own, a drop's or a line of stirrups') under one action of its column, each against the strength `vcOf` gives it on d. */
export const sectionReadings = (area: Rect, off: number, d: number, on: Punching, vcOf: VcOf, at: 'column' | 'beyond' = 'column', past?: Shallower): SectionReading[] =>
  sectionsAmong(area, off, on.p.B, on.p.L, { area: columnRect(on.p), off: d / 2 }, on.others ?? [], at === 'column', d / 2).filter((s) => !s.middle).map((s) => sectionReading(s, d, on, vcOf, past));

/** The strength of a section, MPa, on the mean depth `d` of its sides. */
export type VcOf = (s: CriticalSection, bo: number, d: number) => number;

export function sectionReading(section: CriticalSection, d: number, { f, p, a, stub, held, others = [] }: Punching, vcOf: VcOf, past?: Shallower): SectionReading {
  const own = { x: p.xc, y: p.yc }, soil = soilOn(f, clip(section.rect, p.B / 2, p.L / 2)), all = section.inside && actingTogether(a, own, stub, section.inside.map((i) => others[i]!), section.loaded!);
  const on = all ? punched(all.a, stub, all.at, soil, held) : punched(a, stub, own, soil, held), st = sectionStress(section.sides, d, on, past), vc = vcOf(section, st.bo, st.d);
  return { section, vu: st.vu, Vu: on.N, phiVc: PHI_SHEAR * vc, vc, bo: st.bo };
}

/** A section as the sheet tells it, and how much of its strength it takes: null for a corner left out round a column no nearer one edge than the one across. */
export interface SectionTold { position: ColumnPosition; bo: number; use: number | null; read: boolean; /** The other columns it holds. */ also?: string[] }

/**
 * What the sheet tells of the sections `off` past a column: the worst of each way of ending that
 * was read, the one that governs first, and the corner left out where there is one.
 */
export function sectionsTold(area: Rect, off: number, p: Pick<FootingPlan, 'B' | 'L' | 'xc' | 'yc'>, readingOf: (s: CriticalSection) => { vu: number; phiVc: number; bo: number }, others: readonly OtherLoad[] = []): SectionTold[] {
  const worst = new Map<string, SectionTold & { use: number }>();
  for (const s of sectionsAmong(area, off, p.B, p.L, { area, off }, others, true, off)) {
    const r = readingOf(s), { position } = positionOfSides(s.sides), also = (s.inside ?? []).flatMap((i) => others[i]!.name ?? []), key = s.middle ? 'left out' : [position, ...also].join('+'), use = r.phiVc > 0 ? r.vu / r.phiVc : 0;
    if (!((worst.get(key)?.use ?? -1) >= use)) worst.set(key, { position, bo: r.bo, use, read: !s.middle, ...(also.length ? { also } : {}) });
  }
  const moved = Math.abs(p.xc) > 1e-6 && Math.abs(p.yc) > 1e-6;
  return [...worst.values()].sort((a, b) => Number(b.read) - Number(a.read) || b.use - a.use).map((x) => (x.read || moved ? x : { ...x, use: null }));
}

/** The one nearest its strength. */
export const worstSection = <T extends { vu: number; phiVc: number }>(all: readonly T[]): T | null => all.reduce<T | null>((w, s) => (w && s.vu * w.phiVc <= w.vu * s.phiVc ? w : s), null);

/** Interior, edge or corner by the sides a section has left; `read` false where they face each other or none is. */
export function positionOfSides(sides: readonly Side[]): { position: ColumnPosition; read: boolean } {
  const alongX = sides.filter((s) => Math.abs(s.y1 - s.y0) < 1e-12).length, alongY = sides.length - alongX;
  return { position: sides.length >= 4 ? 'interior' : sides.length === 3 ? 'edge' : alongX === 1 && alongY === 1 ? 'corner' : 'edge', read: alongX > 0 && alongY > 0 };
}

/** What a column's punching is read on. */
export interface PunchingLoad extends Punching { d: number; fc: number }

export interface FootingPunching { vu: number; Vu: number; phiVc: number; vc: number; utilization: number; bo: number; beta: number; position: ColumnPosition; sectionChecked: boolean; load: PunchingLoad }

/** vc of the concrete alone on a section round `area`, or round all the loads it holds. */
export const plainOf = (fc: number, area: Rect): VcOf => (s, bo, d) => plainVc(fc, s.loaded ?? area, s.sides, d, bo);

/** The sections round a column the concrete alone carries, as the sheet tells them. */
export const toldOf = ({ d, fc, ...on }: PunchingLoad): SectionTold[] => {
  const area = columnRect(on.p);
  return sectionsTold(area, d / 2, on.p, (s) => sectionReading(s, d, on, plainOf(fc, area)), on.others);
};

/**
 * Two-way shear at d/2 from the column, on the worst of its sections (§22.6.4.1): the column load
 * less the soil inside, its moments by eccentric shear (§8.4.4.2), vc of Table 22.6.5.2 with λs = 1
 * (§13.2.6.2(b)).
 */
export function footingPunching(f: PressureField, p: FootingPlan, d: number, a: FootingAction, stub: number, fc: number, held = false, others: readonly OtherLoad[] = []): FootingPunching {
  const area = columnRect(p), beta = Math.max(p.b, p.h) / Math.max(1e-9, Math.min(p.b, p.h)), load = { f, p, d, a, stub, fc, held, ...(others.length ? { others } : {}) };
  const r = worstSection(sectionReadings(area, d / 2, d, load, plainOf(fc, area)));
  if (!r) return { vu: 0, Vu: 0, phiVc: 0, vc: 0, utilization: 0, bo: 0, beta, position: 'corner', sectionChecked: false, load };
  const at = positionOfSides(r.section.sides);
  return { vu: r.vu, Vu: r.Vu, phiVc: r.phiVc, vc: r.vc, utilization: r.vu / r.phiVc, bo: r.bo, beta, position: at.position, sectionChecked: at.read, load };
}
