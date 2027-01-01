import { columnArea, columnBars, tiesClear, type ColumnCase, type ColumnContext, type ColumnDemand } from '../column-row';
import { ratioOf, type ColumnAdopted } from '../types';
import { NBR_BENDS, minEccentricity, type NbrMat, type SectionMat } from './basis';
import { utilisation, type RectSection } from './biaxial';
import { shearState, vrOf } from './beam-shear';
import { columnBarsClear, heldBars } from '../column-layout';

export interface AxisResult { le: number; lambda: number; lambda1: number; alphaB: number; slender: boolean; m1: number; m2: number; m1min: number; curvature: number; total: number; e: number; depth: number }
export interface Tuple { pu: number; mx: number; my: number }
export interface CaseResult { c: ColumnCase; x: AxisResult; y: AxisResult; tuples: Tuple[]; ratio: number }

export const coverToBar = (c: ColumnContext, tie: number, dia: number) => c.cover + tie / 1000 + dia / 2000;

/** γn of 13.2.3 on a column thinner than 19 cm: 1.95 − 0.05·b (cm), b at least 14 cm. */
export const gammaN = (b: number, h: number): number => {
  const cm = Math.min(b, h) * 100;
  return cm >= 19 - 1e-9 ? 1 : 1.95 - 0.05 * cm;
};

/**
 * 15.8 for a column of nodes held by the global analysis: ℓe = min(ℓ0 + h; ℓ) (15.6), λ = ℓe/i;
 * slender past λ1 = (25 + 12.5·e1/h)/αb within 35 … 90, αb = 0.6 + 0.4·MB/MA ≥ 0.4 (1 where the
 * end moments fall under M1d,min); then the standard column with approximate curvature:
 * Md,tot = αb·M1d,A + Nd·ℓe²/10·(1/r) ≥ M1d,A, 1/r = 0.005/(h·(ν + 0.5)) ≤ 0.005/h (15.8.3.3.2).
 */
export function axis(d: ColumnDemand, t: NbrMat, cs: ColumnCase, about: 'x' | 'y'): AxisResult {
  const top = about === 'x' ? cs.mxTop : cs.myTop, bot = about === 'x' ? cs.mxBot : cs.myBot;
  const big = Math.abs(top) >= Math.abs(bot) ? top : bot, small = big === top ? bot : top;
  const m2 = Math.abs(big);
  const m1 = m2 > 1e-9 ? Math.sign(big * small) * Math.abs(small) : 0;
  const depth = about === 'x' ? d.h : d.b;
  const le = Math.min(d.lu + depth, Math.max(d.length, d.lu));
  const lambda = le / (depth / Math.sqrt(12));
  const nd = Math.max(0, cs.pu);
  const e = minEccentricity(depth);
  const m1min = nd * e;
  const underMin = m2 < m1min - 1e-9;
  const alphaB = underMin ? 1 : Math.max(0.4, 0.6 + 0.4 * (m2 > 1e-9 ? m1 / m2 : 0));
  const mA = Math.max(m2, m1min);
  const e1 = nd > 1e-9 ? mA / nd : 0;
  const lambda1 = Math.min(90, Math.max(35, (25 + 12.5 * e1 / depth) / alphaB));
  const slender = lambda > lambda1 + 1e-9;
  const nu = nd / (d.b * d.h * t.fcd * 1000);
  const curvature = Math.min(0.005 / (depth * (nu + 0.5)), 0.005 / depth);
  const total = slender ? Math.max(alphaB * mA + nd * le * le / 10 * curvature, mA) : mA;
  return { le, lambda, lambda1, alphaB, slender, m1, m2, m1min, curvature, total, e, depth };
}

export function tuplesOf(cs: ColumnCase, x: Pick<AxisResult, 'slender' | 'total' | 'e'>, y: Pick<AxisResult, 'slender' | 'total' | 'e'>, gn: number): Tuple[] {
  const scaled = (q: Tuple): Tuple => ({ pu: gn * q.pu, mx: gn * q.mx, my: gn * q.my });
  const raise = (n: number, mx: number, my: number): Tuple[] => {
    const nc = Math.max(0, n);
    return [{ pu: n, mx: Math.max(Math.abs(mx), nc * x.e), my: Math.abs(my) }, { pu: n, mx: Math.abs(mx), my: Math.max(Math.abs(my), nc * y.e) }];
  };
  const inner = cs.inner ?? [];
  if (x.slender || y.slender) {
    const both = cs.puMin !== undefined && cs.puMin < cs.pu - 1e-9 ? [cs.pu, cs.puMin] : [cs.pu];
    return [...both.flatMap((n) => raise(n, x.total, y.total)), ...inner.flatMap((q) => raise(q.pu, Math.max(Math.abs(q.mx), x.total), Math.max(Math.abs(q.my), y.total)))].map(scaled);
  }
  return [...raise(cs.puTop ?? cs.puMin ?? cs.pu, cs.mxTop, cs.myTop), ...raise(cs.puBottom ?? cs.pu, cs.mxBot, cs.myBot), ...inner.flatMap((q) => raise(q.pu, q.mx, q.my))].map(scaled);
}

export function governing(tuples: Tuple[]): Tuple[] {
  if (tuples.length <= 8) return tuples;
  const by = (f: (t: Tuple) => number) => tuples.reduce((a, t) => (f(t) > f(a) ? t : a));
  return [...new Set([by((t) => t.pu), by((t) => -t.pu), by((t) => t.mx), by((t) => t.my), by((t) => t.mx + t.my),
    by((t) => (t.mx + t.my) / Math.max(Math.abs(t.pu), 1)), by((t) => t.mx - t.pu * 1e-3), by((t) => t.my - t.pu * 1e-3)])];
}

export const sectionOf = (d: ColumnDemand, a: ColumnAdopted, c: ColumnContext): RectSection => ({ b: d.b, h: d.h, bars: columnBars(d, a, c) });

export const utilOf = (sec: RectSection, t: SectionMat, demands: Tuple[]): number =>
  demands.reduce((w, q) => Math.max(w, utilisation(sec, t, q.pu, q.mx, q.my)), 0);

export function evenLayout(d: ColumnDemand, c: ColumnContext, dia: number, tie: number, pitch: number): ColumnAdopted {
  const span = (side: number) => side - 2 * coverToBar(c, tie, dia);
  const n = (side: number) => Math.max(0, Math.ceil(span(side) / pitch) - 1);
  return { corner: dia, nx: n(d.b), dx: dia, ny: n(d.h), dy: dia, tieDia: tie, tieSpacing: 0 };
}

/** 18.4.2.2 (2014): max(20 mm; Ø; 1.2·dmáx) clear between bars, every bar inside the tie, and the ties laid round them clear of every bar. */
export function clearOk(d: ColumnDemand, c: ColumnContext, a: ColumnAdopted): boolean {
  return columnBarsClear(d, a, c.cover, c.aggregate, dia => Math.max(0.02, dia / 1000, c.aggregate !== undefined ? 1.2 * c.aggregate / 1000 : 0)) && tiesClear(d, a, c.cover, NBR_BENDS, c.aggregate);
}

/** 18.4.3 (2014): Øt ≥ max(5 mm; Øl/4). */
export const tieDiaFor = (longDia: number): number => [5, 6.3, 8, 10, 12.5].find((x) => x >= Math.max(5, longDia / 4) - 1e-9) ?? 12.5;

/** 18.4.3 (2014): s ≤ min(200 mm; least dimension; 12·Øl for CA-50, 24·Øl for CA-25). */
export const tieMaxOf = (thinnest: number, minDim: number, fyk: number): number => Math.min(0.2, minDim, (fyk <= 300 ? 24 : 12) * thinnest / 1000);

/** 18.4.2.2 (2014): bars at most min(2·b; 400 mm) apart, centre to centre. */
export const barPitchMax = (minDim: number): number => Math.min(2 * minDim, 0.4);

/** 18.2.4 (2014): a tie's corner holds the bars within 20·Øt of it, clear; every bar past that is held by a crosstie. Null where two neighbours stand farther apart than 18.4.2.2 allows. */
export function heldFaceBars(side: number, n: number, cornerDia: number, c: ColumnContext, tie: number, minDim: number): number[] | null {
  const pitch = (side - 2 * coverToBar(c, tie, cornerDia)) / (n + 1);
  if (pitch > barPitchMax(minDim) + 1e-9) return null;
  return heldBars(n, pitch, cornerDia, { limit: 20 * tie / 1000 });
}

export function crosstiesOf(d: ColumnDemand, a: ColumnAdopted, c: ColumnContext): { x: number; y: number; ok: boolean } {
  const minDim = Math.min(d.b, d.h);
  const x = heldFaceBars(d.b, a.nx, a.corner, c, a.tieDia, minDim), y = heldFaceBars(d.h, a.ny, a.corner, c, a.tieDia, minDim);
  return { x: x?.length ?? 0, y: y?.length ?? 0, ok: !!x && !!y };
}

/** 17.4.2.2, model I, for a column: Vc0 under compression (Vc0 at most doubles there, not taken), none in tension. */
export function shearRatios(d: ColumnDemand, c: ColumnContext, t: NbrMat, a: ColumnAdopted, ct: { x: number; y: number }): Array<{ x: number; y: number; px: number; py: number }> {
  const dx = d.h - coverToBar(c, a.tieDia, a.corner), dy = d.b - coverToBar(c, a.tieDia, a.corner);
  return d.cases.map((cs) => {
    const nd = cs.puMin ?? cs.pu;
    const vr = (bw: number, dd: number, legs: number) => vrOf(t, shearState(t, bw, dd, 0, nd), { dia: a.tieDia, legs, spacing: a.tieSpacing });
    const px = vr(d.b, dx, 2 + ct.x), py = vr(d.h, dy, 2 + ct.y);
    return { x: ratioOf(cs.vx ?? 0, px), y: ratioOf(cs.vy ?? 0, py), px, py };
  });
}

export function anyTension(d: ColumnDemand, tuples: Tuple[]): boolean {
  const ac = d.b * d.h, wx = d.b * d.h * d.h / 6, wy = d.h * d.b * d.b / 6;
  return tuples.some((q) => q.pu / ac - q.mx / wx - q.my / wy < 0);
}

export const areaOf = columnArea;
