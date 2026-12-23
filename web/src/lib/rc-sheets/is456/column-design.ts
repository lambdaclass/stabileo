import { barArea } from '../bars';
import { columnArea, columnBars, tiesClear, type ColumnCase, type ColumnContext, type ColumnDemand } from '../column-row';
import { ratioOf, type ColumnAdopted } from '../types';
import { IS456_BENDS, minEccentricity, type Is456Mat } from './basis';
import { utilisation, type RectSection } from './biaxial';
import { shearState, vrOf } from './beam-shear';
import { columnBarsClear, heldBars } from '../column-layout';

export interface AxisResult { k: number; lex: number; ratio: number; slender: boolean; m1: number; m2: number; mi: number; ma: number; total: number; emin: number; depth: number }
export interface Tuple { pu: number; mx: number; my: number }
export interface CaseResult { c: ColumnCase; x: AxisResult; y: AxisResult; tuples: Tuple[]; ratio: number }

export const coverToBar = (c: ColumnContext, tie: number, dia: number) => c.cover + tie / 1000 + dia / 2000;

/** β = ΣKc/(ΣKc + ΣKb) of Figs. 26 and 27 from the joint's ψ = ΣKc/ΣKb. */
const betaOf = (psi: number): number => (Number.isFinite(psi) ? Math.max(0, psi) / (1 + Math.max(0, psi)) : 1);

/** ℓef/ℓ of Fig. 26 (no sway) and Fig. 27 (sway, never under 1.2 by E-1), by Wood's expressions the figures are drawn from. */
export function effectiveLengthRatio(psiTop: number, psiBot: number, sway: boolean): number {
  const b1 = betaOf(psiTop), b2 = betaOf(psiBot);
  if (!sway) return (1 + 0.145 * (b1 + b2) - 0.265 * b1 * b2) / (2 - 0.364 * (b1 + b2) - 0.247 * b1 * b2);
  const den = 1 - 0.8 * (b1 + b2) + 0.6 * b1 * b2;
  return den <= 1e-9 ? Number.POSITIVE_INFINITY : Math.max(1.2, Math.sqrt((1 - 0.2 * (b1 + b2) - 0.12 * b1 * b2) / den));
}

/**
 * 25.1.2 and 39.7: short where ℓex/D < 12; otherwise the additional moment Ma = Pu·D/2000·(ℓex/D)²,
 * not reduced by the k of 39.7.1.1 (the clause allows it, the sheets keep the larger moment). A
 * braced column adds it to 0.4·M1 + 0.6·M2 ≥ 0.4·M2 with the total no less than M2; one that
 * sways, to its end moment (39.7.1, notes 2 and 3).
 */
export function axis(d: ColumnDemand, cs: ColumnCase, about: 'x' | 'y', sway: boolean): AxisResult {
  const top = about === 'x' ? cs.mxTop : cs.myTop, bot = about === 'x' ? cs.mxBot : cs.myBot;
  const big = Math.abs(top) >= Math.abs(bot) ? top : bot, small = big === top ? bot : top;
  const m2 = Math.abs(big);
  const m1 = m2 > 1e-9 ? Math.sign(big * small) * Math.abs(small) : 0;
  const depth = about === 'x' ? d.h : d.b;
  const k = effectiveLengthRatio(d.psiTop, d.psiBot, sway);
  const lex = k * d.lu;
  const ratio = lex / depth;
  const slender = ratio >= 12 - 1e-9;
  const pu = Math.max(0, cs.pu);
  const ma = slender ? pu * depth / 2000 * ratio * ratio : 0;
  const mi = Math.max(0.4 * m1 + 0.6 * m2, 0.4 * m2);
  const total = !slender ? m2 : sway ? m2 + ma : Math.max(mi + ma, m2);
  return { k, lex, ratio, slender, m1, m2, mi, ma, total, emin: minEccentricity(d.lu, depth), depth };
}

export function tuplesOf(cs: ColumnCase, x: AxisResult, y: AxisResult): Tuple[] {
  const raise = (n: number, mx: number, my: number): Tuple[] => {
    const nc = Math.max(0, n);
    return [{ pu: n, mx: Math.max(Math.abs(mx), nc * x.emin), my: Math.abs(my) }, { pu: n, mx: Math.abs(mx), my: Math.max(Math.abs(my), nc * y.emin) }];
  };
  const inner = cs.inner ?? [];
  if (x.slender || y.slender) {
    const both = cs.puMin !== undefined && cs.puMin < cs.pu - 1e-9 ? [cs.pu, cs.puMin] : [cs.pu];
    return [...both.flatMap((n) => raise(n, x.total, y.total)), ...inner.flatMap((t) => raise(t.pu, Math.max(Math.abs(t.mx), x.total), Math.max(Math.abs(t.my), y.total)))];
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

export const utilOf = (sec: RectSection, t: Is456Mat, demands: Tuple[]): number =>
  demands.reduce((w, q) => Math.max(w, utilisation(sec, t, q.pu, q.mx, q.my)), 0);

export function evenLayout(d: ColumnDemand, c: ColumnContext, dia: number, tie: number, pitch: number): ColumnAdopted {
  const span = (side: number) => side - 2 * coverToBar(c, tie, dia);
  const n = (side: number) => Math.max(0, Math.ceil(span(side) / pitch) - 1);
  return { corner: dia, nx: n(d.b), dx: dia, ny: n(d.h), dy: dia, tieDia: tie, tieSpacing: 0 };
}

/** 26.3.2(a): max(Ø; 25 mm) clear between bars, every bar inside the tie, and the ties laid round them clear of every bar. */
export function clearOk(d: ColumnDemand, c: ColumnContext, a: ColumnAdopted): boolean {
  return columnBarsClear(d, a, c.cover, c.aggregate, dia => Math.max(dia / 1000, c.aggregate !== undefined ? (c.aggregate + 5) / 1000 : 0.025)) && tiesClear(d, a, c.cover, IS456_BENDS, c.aggregate);
}

/** 26.5.3.2(c)(2): Øt ≥ Øl,max/4 and 6 mm. */
export const tieDiaFor = (longDia: number): number => [6, 8, 10, 12].find((x) => x >= Math.max(longDia / 4, 6) - 1e-9) ?? 12;

/** 26.5.3.2(c)(1): the least of the least lateral dimension, 16·Øl,min and 300 mm. */
export const tieMaxOf = (thinnest: number, minDim: number): number => Math.min(minDim, 16 * thinnest / 1000, 0.3);

/** 26.5.3.1(g): bars at most 300 mm apart round the periphery. */
export const PERIPHERY_SPACING = 0.3;

/** 26.5.3.2(b)(1): ties round the corner and alternate bars where the bars stand no more than 75 mm apart; every bar held otherwise. Null where two neighbours stand farther apart than 300 mm. */
export function heldFaceBars(side: number, n: number, cornerDia: number, c: ColumnContext, tie: number): number[] | null {
  const pitch = (side - 2 * coverToBar(c, tie, cornerDia)) / (n + 1);
  if (pitch > PERIPHERY_SPACING + 1e-9) return null;
  return heldBars(n, pitch, 0, { alternate: true, maxRun: 0.15 });
}

export function crosstiesOf(d: ColumnDemand, a: ColumnAdopted, c: ColumnContext): { x: number; y: number; ok: boolean } {
  const x = heldFaceBars(d.b, a.nx, a.corner, c, a.tieDia), y = heldFaceBars(d.h, a.ny, a.corner, c, a.tieDia);
  return { x: x?.length ?? 0, y: y?.length ?? 0, ok: !!x && !!y };
}

/** 40 for a column: τc of Table 19 on the steel of the outer row against the shear, × δ of 40.2.2, with the ties' legs across. */
export function shearRatios(d: ColumnDemand, c: ColumnContext, t: Is456Mat, a: ColumnAdopted, ct: { x: number; y: number }): Array<{ x: number; y: number; px: number; py: number }> {
  const dx = d.h - coverToBar(c, a.tieDia, a.corner), dy = d.b - coverToBar(c, a.tieDia, a.corner);
  const rowArea = (n: number, faceDia: number) => (2 * barArea(a.corner) + n * barArea(faceDia)) * 1e-4;
  const ptX = 100 * rowArea(a.nx, a.dx) / (d.b * dx), ptY = 100 * rowArea(a.ny, a.dy) / (d.h * dy);
  return d.cases.map((cs) => {
    const nu = cs.puMin ?? cs.pu;
    const vr = (bw: number, h: number, dd: number, legs: number, pt: number) => vrOf(t, shearState(t, bw, h, dd, 0, nu, pt), { dia: a.tieDia, legs, spacing: a.tieSpacing });
    const px = vr(d.b, d.h, dx, 2 + ct.x, ptX), py = vr(d.h, d.b, dy, 2 + ct.y, ptY);
    return { x: ratioOf(cs.vx ?? 0, px), y: ratioOf(cs.vy ?? 0, py), px, py };
  });
}

export function anyTension(d: ColumnDemand, tuples: Tuple[]): boolean {
  const ac = d.b * d.h, wx = d.b * d.h * d.h / 6, wy = d.h * d.b * d.b / 6;
  return tuples.some((q) => q.pu / ac - q.mx / wx - q.my / wy < 0);
}

export const areaOf = columnArea;
