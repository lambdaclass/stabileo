import { barArea } from '../bars';
import { columnArea, tiesClear, type ColumnCase, type ColumnContext, type ColumnDemand } from '../column-row';
import { columnBarsClear, heldBars } from '../column-layout';
import { swayMagnified } from '../column-sway';
import type { Bar2 } from '../nbr6118/biaxial';
import { coverToBar, governing, sectionOf, tuplesOf, utilOf, type Tuple } from '../nbr6118/column-design';
import { ratioOf, type ColumnAdopted } from '../types';
import { accidentalEccentricity, muMin, TCVN_BENDS, type TcvnMat } from './basis';
import { shearState, vrOf } from './shear';

/** φl of 8.1.2.4 with the whole load long-term, 1 + Ml1/M1 ≤ 2; the model does not say how much of a combination lasts. */
const PHI_L = 2;
/** Ψ from which a joint is read as a hinge. */
const HINGED = 10;
/** 1/(1 − Q) of a storey whose Q passes a third is past a first-order reading, the sheets' criterion. */
export const SWAY_Q = 0.05, SWAY_Q_MAX = 1 / 3;

/** ℓ0 over the storey height (8.1.2.4): 0.8 between joints that do not move and 1.2 between ones that do, longer with hinged ends. */
export function lengthFactor(d: Pick<ColumnDemand, 'psiTop' | 'psiBot'>, sways: boolean): number {
  const hinges = Number(d.psiTop >= HINGED) + Number(d.psiBot >= HINGED);
  return sways ? (hinges ? 2 : 1.2) : [0.8, 0.9, 1][hinges]!;
}

export interface TcvnAxis { l0: number; lambda: number; ea: number; e0: number; ncr: number; eta: number; total: number; e: number; slender: boolean; stable: boolean }

/**
 * η = 1/(1 − N/Ncr) on e0 = max(M/N, ea) (8.1.2.2, 8.1.2.4) where ℓ0/i passes 14: Ncr = π²·D/ℓ0²,
 * D = 0.15·Eb·I/(φl·(0.3 + δe)) + 0.7·Es·Is, δe = e0/h within 0.15 … 1.5. η reads the bars, so it belongs to a layout.
 */
export function axisOf(d: Pick<ColumnDemand, 'b' | 'h' | 'length' | 'lu'>, t: TcvnMat, cs: Pick<ColumnCase, 'pu' | 'mxTop' | 'mxBot' | 'myTop' | 'myBot'>, bars: readonly Bar2[], about: 'x' | 'y', factor: number): TcvnAxis {
  const h = about === 'x' ? d.h : d.b, b = about === 'x' ? d.b : d.h;
  const m = Math.max(Math.abs(about === 'x' ? cs.mxTop : cs.myTop), Math.abs(about === 'x' ? cs.mxBot : cs.myBot));
  const n = Math.max(0, cs.pu), length = Math.max(d.length, d.lu), l0 = factor * length;
  const lambda = l0 / (h / Math.sqrt(12)), ea = accidentalEccentricity(h, length);
  const e0 = n > 1e-9 ? Math.max(m / n, ea) : 0;
  const deltaE = Math.min(1.5, Math.max(0.15, e0 / h));
  const is = bars.reduce((s, x) => s + x.area * (about === 'x' ? x.y : x.x) ** 2, 0);
  const rigidity = (0.15 * t.eb * (b * h ** 3 / 12) / (PHI_L * (0.3 + deltaE)) + 0.7 * t.es * is) * 1000;
  const ncr = Math.PI ** 2 * rigidity / l0 ** 2;
  const slender = lambda > 14 + 1e-9 && n > 1e-9, stable = !slender || n < ncr * (1 - 1e-6);
  const eta = slender ? (stable ? 1 / (1 - n / ncr) : Infinity) : 1;
  return { l0, lambda, ea, e0, ncr, eta, total: n > 1e-9 ? n * e0 * eta : m, e: ea, slender, stable };
}

export interface CaseResult { c: ColumnCase; x: TcvnAxis; y: TcvnAxis; tuples: Tuple[] }

export interface Sway { sways: boolean; factor: (combo: string) => number }

export function resultsOf(d: ColumnDemand, t: TcvnMat, bars: readonly Bar2[], sway: Sway): CaseResult[] {
  const factor = lengthFactor(d, sway.sways);
  return d.cases.map((c) => {
    const moved = sway.factor(c.combo), cs = moved > 1 + 1e-12 ? swayMagnified(c, moved, { x: true, y: true }) : c;
    const x = axisOf(d, t, cs, bars, 'x', factor), y = axisOf(d, t, cs, bars, 'y', factor);
    return { c, x, y, tuples: tuplesOf(cs, x, y, 1) };
  });
}

/** The utilisation of a layout under the demands its own stiffness gives it; `scale` multiplies its bars' area. */
export function layoutUtil(d: ColumnDemand, c: ColumnContext, t: TcvnMat, a: ColumnAdopted, sway: Sway, scale = 1): number {
  const own = sectionOf(d, a, c), sec = scale === 1 ? own : { ...own, bars: own.bars.map((x) => ({ ...x, area: x.area * scale })) };
  const results = resultsOf(d, t, sec.bars, sway);
  if (results.some((r) => !r.x.stable || !r.y.stable)) return Infinity;
  return utilOf(sec, t, governing(results.flatMap((r) => r.tuples)));
}

export const lambdaOf = (d: ColumnDemand, sways: boolean): number => lengthFactor(d, sways) * Math.max(d.length, d.lu) / (Math.min(d.b, d.h) / Math.sqrt(12));

/** All the bars' least area, cm²: twice μs,min of 10.3.3 on the whole section, the bars standing round it. */
export const leastBars = (d: ColumnDemand, lambda: number): number => 2 * muMin(lambda) * d.b * d.h * 1e4;

/** 10.3.2: 50 mm clear between bars cast upright and the thickest one's diameter, the ties laid round them clear of every bar. */
export const clearOk = (d: ColumnDemand, c: ColumnContext, a: ColumnAdopted): boolean =>
  columnBarsClear(d, a, c.cover, c.aggregate, (dia) => Math.max(0.05, dia / 1000)) && tiesClear(d, a, c.cover, TCVN_BENDS, c.aggregate);

/** 10.3.4: Øw ≥ max(0.25·Ø; 6 mm). */
export const tieDiaFor = (longDia: number): number => [6, 8, 10, 12].find((x) => x >= Math.max(6, longDia / 4) - 1e-9) ?? 12;

export const MAX_PITCH = 0.4;

/** 10.3.4: ties at most 15·Ø and 500 mm apart, 10·Ø and 300 mm where the bars at one face pass 1.5 %. */
export function tieMaxOf(d: Pick<ColumnDemand, 'b' | 'h'>, a: ColumnAdopted): { s: number; dense: boolean } {
  const face = (n: number, dia: number) => (2 * barArea(a.corner) + n * barArea(dia)) * 1e-4;
  const share = Math.max(face(a.nx, a.dx) / (d.b * d.h * 0.9), face(a.ny, a.dy) / (d.b * d.h * 0.9));
  const thin = Math.min(a.corner, a.nx > 0 ? a.dx : Infinity, a.ny > 0 ? a.dy : Infinity, a.inner ? a.inner.dia : Infinity) / 1000;
  return share > 0.015 ? { s: Math.min(10 * thin, 0.3), dense: true } : { s: Math.min(15 * thin, 0.5), dense: false };
}

/** 10.3.4: every other bar at a tie's corner and corners 400 mm apart at most; a face up to 400 mm with four bars or fewer needs one tie. Null where bars stand over 400 mm apart (10.3.3). */
export function heldFaceBars(side: number, n: number, cornerDia: number, c: ColumnContext, tie: number): number[] | null {
  const pitch = (side - 2 * coverToBar(c, tie, cornerDia)) / (n + 1);
  if (pitch > MAX_PITCH + 1e-9) return null;
  if (side <= 0.4 + 1e-9 && n + 2 <= 4) return [];
  return heldBars(n, pitch, cornerDia, { alternate: true, maxRun: 0.4 });
}

export function crosstiesOf(d: ColumnDemand, a: ColumnAdopted, c: ColumnContext): { x: number; y: number; ok: boolean } {
  const x = heldFaceBars(d.b, a.nx, a.corner, c, a.tieDia), y = heldFaceBars(d.h, a.ny, a.corner, c, a.tieDia);
  return { x: x?.length ?? 0, y: y?.length ?? 0, ok: !!x && !!y };
}

export interface ShearRatio { x: number; y: number; px: number; py: number }

export function shearRatios(d: ColumnDemand, c: ColumnContext, t: TcvnMat, a: ColumnAdopted, ct: { x: number; y: number }): ShearRatio[] {
  const cover = coverToBar(c, a.tieDia, a.corner), as = columnArea(a) * 1e-4;
  return d.cases.map((cs) => {
    const strength = (b: number, h: number, v: number, legs: number) => Math.min(...[cs.pu, cs.puMin ?? cs.pu].map((n) =>
      vrOf(t, b, shearState(t, b, h, h - cover, Math.abs(v), n, as), { dia: a.tieDia, legs, spacing: a.tieSpacing })));
    const px = strength(d.b, d.h, cs.vx ?? 0, 2 + ct.x), py = strength(d.h, d.b, cs.vy ?? 0, 2 + ct.y);
    return { x: ratioOf(Math.abs(cs.vx ?? 0), px), y: ratioOf(Math.abs(cs.vy ?? 0), py), px, py };
  });
}

