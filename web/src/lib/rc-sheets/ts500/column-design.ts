import { barArea } from '../bars';
import { columnArea, columnBars, tiesClear, type ColumnCase, type ColumnContext, type ColumnDemand } from '../column-row';
import { ratioOf, type ColumnAdopted } from '../types';
import { TS500_BENDS, minEccentricity, vcrOf, vmaxOf, type Ts500Mat } from './basis';
import { utilisation, type RectSection } from './biaxial';
import { columnBarsClear, heldBars } from '../column-layout';

/** 7.13 holds 1.5·Q under 0.05. */
export const SWAY_INDEX = 0.05 / 1.5;
/** 7.6.2.5: ΣNd over ΣNk in a storey that sways. */
export const SWAY_SHARE = 0.45;
export const RHO_MIN = 0.01, RHO_MAX = 0.04, RHO_LAPPED = 0.06, MIN_DIA = 14, SLENDER_MAX = 100;

/** A column's slenderness in one plane (7.6.2); `both`, long enough for its own β and the storey's βs to multiply. */
export interface Slender { k: number; lk: number; lambda: number; lim: number; slender: boolean; cm: number; nk: number; beta: number; both: boolean }

export interface AxisResult extends Slender { m1: number; m2: number; /** What M2 is multiplied by. */ times: number; emin: number }
export interface Tuple { pu: number; mx: number; my: number }
export interface CaseResult { c: ColumnCase; x: AxisResult; y: AxisResult; tuples: Tuple[]; ratio: number }

export const coverToBar = (c: ColumnContext, tie: number, dia: number) => c.cover + tie / 1000 + dia / 2000;

export const kNonSway = (a1: number, a2: number): number => Math.min(1, 0.7 + 0.05 * (a1 + a2), 0.85 + 0.05 * Math.min(a1, a2));

/** Eq. 7.15. */
export function kSwayOf(a1: number, a2: number): number {
  const am = (a1 + a2) / 2;
  return am < 2 ? ((20 - am) / 20) * Math.sqrt(1 + am) : 0.9 * Math.sqrt(1 + am);
}

/** 7.6.2.3 to 7.6.2.5; `free` is ℓn, and Cm is 1 in a storey that sways or under a load along the column. */
export function slenderOf(t: Ts500Mat, sec: { area: number; inertia: number; radius: number }, p: { m1: number; m2: number; pu: number; puD?: number; loaded: boolean }, free: number, k: number, sway: boolean): Slender {
  const r = p.m2 > 1e-9 ? p.m1 / p.m2 : 0, lk = k * free, lambda = lk / sec.radius, lim = sway ? 22 : Math.min(40, 34 - 12 * r), nd = Math.max(0, p.pu);
  const rm = p.puD !== undefined && p.pu > 1e-9 ? Math.min(1, Math.max(0, p.puD / p.pu)) : 1, slender = lambda > lim + 1e-9;
  const nk = (Math.PI ** 2 * 0.4 * t.ec * 1000 * sec.inertia) / (1 + rm) / Math.max(lk * lk, 1e-9), cm = sway || p.loaded ? 1 : Math.max(0.4, 0.6 + 0.4 * r);
  return {
    k, lk, lambda, lim, slender, cm, nk, beta: !slender ? 1 : 1.3 * nd >= nk ? Infinity : Math.max(1, cm / (1 - (1.3 * nd) / nk)),
    both: sway && nd > 0 && free / sec.radius > 35 / Math.sqrt(nd / (t.fck * sec.area * 1000)),
  };
}

/** What a slender column's end moment is multiplied by, the storey's βs with it (7.6.2.5). */
export const magnifierOf = (s: Slender, betaS: number): number => (!s.slender ? 1 : s.both ? s.beta * betaS : Math.max(s.beta, betaS));

/** βs of eq. 7.27; Infinity where the storey is unstable. */
export const betaSOf = (share: number): number => (1.3 * share < 1 ? 1 / (1 - 1.3 * share) : Infinity);

export function axis(d: ColumnDemand, t: Ts500Mat, cs: ColumnCase, about: 'x' | 'y', storey: { sway: boolean; betaS: number }): AxisResult {
  const top = about === 'x' ? cs.mxTop : cs.myTop, bot = about === 'x' ? cs.mxBot : cs.myBot;
  const big = Math.abs(top) >= Math.abs(bot) ? top : bot, small = big === top ? bot : top;
  const m2 = Math.abs(big);
  const m1 = m2 > 1e-9 ? Math.sign(big * small) * Math.abs(small) : 0;
  const depth = about === 'x' ? d.h : d.b, width = about === 'x' ? d.b : d.h;
  const k = storey.sway ? kSwayOf(d.psiTop, d.psiBot) : kNonSway(d.psiTop, d.psiBot);
  const own = slenderOf(t, { area: width * depth, inertia: (width * depth ** 3) / 12, radius: 0.3 * depth }, { m1, m2, pu: cs.pu, puD: cs.puD, loaded: !!cs.inner?.length }, d.lu, k, storey.sway);
  return { ...own, m1, m2, times: magnifierOf(own, storey.betaS), emin: minEccentricity(depth) };
}

export function tuplesOf(cs: ColumnCase, x: AxisResult, y: AxisResult): Tuple[] {
  const raise = (n: number, mx: number, my: number): Tuple[] => {
    const nc = Math.max(0, n);
    return [{ pu: n, mx: Math.max(Math.abs(mx), nc * x.emin), my: Math.abs(my) }, { pu: n, mx: Math.abs(mx), my: Math.max(Math.abs(my), nc * y.emin) }];
  };
  const inner = cs.inner ?? [];
  if (x.slender || y.slender) {
    const amplified = (n: number, m2x: number, m2y: number): Tuple[] => {
      const nc = Math.max(0, n);
      return [
        { pu: n, mx: x.times * Math.max(m2x, nc * x.emin), my: y.times * m2y },
        { pu: n, mx: x.times * m2x, my: y.times * Math.max(m2y, nc * y.emin) },
      ];
    };
    const both = cs.puMin !== undefined && cs.puMin < cs.pu - 1e-9 ? [cs.pu, cs.puMin] : [cs.pu];
    return [
      ...both.flatMap((n) => amplified(n, x.m2, y.m2)),
      ...inner.flatMap((t) => amplified(t.pu, Math.max(x.m2, Math.abs(t.mx)), Math.max(y.m2, Math.abs(t.my)))),
    ];
  }
  return [...raise(cs.puTop ?? cs.puMin ?? cs.pu, cs.mxTop, cs.myTop), ...raise(cs.puBottom ?? cs.pu, cs.mxBot, cs.myBot), ...inner.flatMap((t) => raise(t.pu, t.mx, t.my))];
}

export function governing(tuples: Tuple[]): Tuple[] {
  if (tuples.length <= 8) return tuples;
  const by = (f: (t: Tuple) => number) => tuples.reduce((a, t) => (f(t) > f(a) ? t : a));
  return [...new Set([by((t) => t.pu), by((t) => -t.pu), by((t) => t.mx), by((t) => t.my), by((t) => t.mx + t.my),
    by((t) => (t.mx + t.my) / Math.max(Math.abs(t.pu), 1)), by((t) => t.mx - t.pu * 1e-3), by((t) => t.my - t.pu * 1e-3)])];
}

export const sectionOf = (d: ColumnDemand, a: ColumnAdopted, c: ColumnContext): RectSection => ({ b: d.b, h: d.h, bars: columnBars(d, a, c) });

export const utilOf = (sec: RectSection, t: Ts500Mat, demands: Tuple[]): number =>
  demands.reduce((w, q) => Math.max(w, utilisation(sec, t, q.pu, q.mx, q.my)), 0);

export function evenLayout(d: ColumnDemand, c: ColumnContext, dia: number, tie: number, pitch: number): ColumnAdopted {
  const span = (side: number) => side - 2 * coverToBar(c, tie, dia);
  const n = (side: number) => Math.max(0, Math.ceil(span(side) / pitch) - 1);
  return { corner: dia, nx: n(d.b), dx: dia, ny: n(d.h), dy: dia, tieDia: tie, tieSpacing: 0 };
}

/** 9.5.2 for columns, m; `aggregate` in mm. */
export const clearOf = (dia: number, aggregate = 0): number => Math.max((1.5 * dia) / 1000, 0.04, ((4 / 3) * aggregate) / 1000);

/** `clearOf` between every pair of bars, the inner rows' included, every bar inside the tie, and the ties laid round them clear of every bar. */
export function clearOk(d: ColumnDemand, c: ColumnContext, a: ColumnAdopted): boolean {
  return columnBarsClear(d, a, c.cover, c.aggregate, dia => clearOf(dia, c.aggregate)) && tiesClear(d, a, c.cover, TS500_BENDS, c.aggregate);
}

/** Ø/3 of the thickest bar (7.4.1), and Ø8 at least where the bars are lapped (9.2.5a), mm. */
export const tieDiaFor = (longDia: number, lapped = false): number => [6, 8, 10, 12].find((x) => x >= longDia / 3 - 1e-9 && (!lapped || x >= 8)) ?? 12;

/** The hoops over a lap `length` long in a section `least` deep, m: a quarter of it, 200 mm, and six of them (9.2.5a, 9.2.6a). */
export const lapHoops = (least: number, length: number): number => Math.min(least / 4, 0.2, length / 5);

export const tieMaxOf = (thinnest: number): number => Math.min(12 * thinnest / 1000, 0.2);

export const HELD_SPACING = 0.3;

/** The face bars (1 … n between the corners) a crosstie holds so that held bars are at most 300 mm apart, centre to centre, symmetric about the face's middle; null where two neighbours are already farther apart. */
export function heldFaceBars(side: number, n: number, cornerDia: number, c: ColumnContext, tie: number): number[] | null {
  const pitch = (side - 2 * coverToBar(c, tie, cornerDia)) / (n + 1);
  if (pitch > HELD_SPACING + 1e-9) return null;
  return heldBars(n, pitch, 0, { maxRun: HELD_SPACING });
}

export function crosstiesOf(d: ColumnDemand, a: ColumnAdopted, c: ColumnContext): { x: number; y: number; ok: boolean } {
  const x = heldFaceBars(d.b, a.nx, a.corner, c, a.tieDia), y = heldFaceBars(d.h, a.ny, a.corner, c, a.tieDia);
  return { x: x?.length ?? 0, y: y?.length ?? 0, ok: !!x && !!y };
}

export function shearRatios(d: ColumnDemand, c: ColumnContext, t: Ts500Mat, a: ColumnAdopted, ct: { x: number; y: number }): Array<{ x: number; y: number; px: number; py: number }> {
  const ab = barArea(a.tieDia) * 1e-4;
  const dx = d.h - coverToBar(c, a.tieDia, a.corner), dy = d.b - coverToBar(c, a.tieDia, a.corner);
  const vr = (bw: number, dd: number, legs: number, nd: number) => {
    const vw = a.tieSpacing > 0 ? legs * ab / a.tieSpacing * t.fyd * 1000 * dd : 0;
    return Math.min(0.8 * vcrOf(t, bw, dd, nd, d.b * d.h) + vw, vmaxOf(t, bw, dd));
  };
  return d.cases.map((cs) => {
    const nd = cs.puMin ?? cs.pu;
    const px = vr(d.b, dx, 2 + ct.x, nd), py = vr(d.h, dy, 2 + ct.y, nd);
    return { x: ratioOf(cs.vx ?? 0, px), y: ratioOf(cs.vy ?? 0, py), px, py };
  });
}

export function anyTension(d: ColumnDemand, tuples: Tuple[]): boolean {
  const ac = d.b * d.h, wx = d.b * d.h * d.h / 6, wy = d.h * d.b * d.b / 6;
  return tuples.some((q) => q.pu / ac - q.mx / wx - q.my / wy < 0);
}

/** Whether some tuple leaves no part of the gross section in compression (7.4.2). */
export function wholeTension(d: ColumnDemand, tuples: Tuple[]): boolean {
  const ac = d.b * d.h, wx = (d.b * d.h * d.h) / 6, wy = (d.h * d.b * d.b) / 6;
  return tuples.some((q) => q.pu / ac + q.mx / wx + q.my / wy < 0);
}

export const areaOf = columnArea;
