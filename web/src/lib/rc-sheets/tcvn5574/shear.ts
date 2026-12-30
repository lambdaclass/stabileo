import { barArea } from '../bars';
import type { Stirrups } from '../types';
import type { TcvnMat } from './basis';

export interface ShearState {
  d: number; vd: number; nd: number;
  /** φn of 8.1.3 for the mean axial stress; compression takes no benefit. */
  phiN: number;
  /** kN: the strip between inclined sections (0.3·Rb·b·h0) and the concrete alone (0.5·Rbt·b·h0). */
  qMax: number; qb: number;
  /** cm²/m over all legs. */
  swReq: number; swMin: number;
  sMax: number;
}

/** φn (8.1.3) with σ in MPa, + compression: over 0.75·Rb it falls to zero at Rb, and tension takes 1 − σt/(2·Rbt). */
export function phiNOf(t: TcvnMat, sigma: number): number {
  if (sigma < 0) return Math.max(0, 1 + sigma / (2 * t.rbt));
  return sigma <= 0.75 * t.rb ? 1 : Math.min(1, Math.max(0, 5 * (1 - sigma / t.rb)));
}

/**
 * φn with `as` m² of bars in the section, `nd` kN of compression: σ = N/(b·h + α·As), α = Es·εb0/Rb of
 * concrete past its elastic range, and 2.5·(1 − σ/Rb) over Rb/2 (SP 63.13330.2018 8.1.34, amendment 2,
 * the code this one adapts). A bar's share of a column's load is not the concrete's.
 */
export function phiNWithBars(t: TcvnMat, nd: number, area: number, as: number): number {
  const sigma = nd / 1000 / (area + (t.es * t.ec2 / t.rb) * as);
  return Math.min(1, Math.max(0, 2.5 * (1 - sigma / t.rb)));
}

/**
 * The least of Qb(C) + Qsw(C) over the inclined sections (8.1.3.3), kN for qsw in kN/m:
 * Qb = 1.5·Rbt·b·h0²/C within 0.5 … 2.5·Rbt·b·h0 and Qsw = 0.75·qsw·C with C from h0 to 2·h0;
 * past 2·h0 the stirrups give no more while the concrete falls to 0.5·Rbt·b·h0 at 3·h0.
 */
export function inclinedCapacity(rbt: number, b: number, d: number, qsw: number, phiN = 1): number {
  const base = rbt * 1000 * b * d;
  const at = (c: number) => Math.min(2.5, Math.max(0.5, 1.5 / c)) * base * phiN + 0.75 * qsw * d * Math.min(c, 2);
  const cStar = qsw > 0 ? Math.sqrt(1.5 * base * phiN / (0.75 * qsw * d)) : 3;
  return Math.min(at(Math.min(2, Math.max(1, cStar))), at(3));
}

/** qsw below 0.25·Rbt·b counts with the concrete it can hold, Qb = 6·h0²·qsw/C (8.1.3.3): the section's Rbt falls with it. */
export function capacityOf(t: TcvnMat, b: number, d: number, qsw: number, phiN = 1): number {
  const least = 0.25 * t.rbt * 1000 * b;
  const alone = 0.5 * t.rbt * 1000 * b * d * phiN;
  if (qsw >= least - 1e-9) return inclinedCapacity(t.rbt, b, d, qsw, phiN);
  return Math.max(alone, inclinedCapacity(t.rbt * qsw / least, b, d, qsw, phiN));
}

export const swMinOf = (t: TcvnMat, b: number): number => 0.25 * t.rbt * b / t.rsw * 1e4;

/** `as`: a column's bars, m². */
export function shearState(t: TcvnMat, b: number, h: number, d: number, vd: number, nd: number, as = 0): ShearState {
  const phiN = Math.max(phiNOf(t, nd / (b * h * 1000)), as > 0 && nd > 0 ? phiNWithBars(t, nd, b * h, as) : 0);
  const qMax = 0.3 * t.rb * b * d * 1000 * phiN, qb = 0.5 * t.rbt * b * d * 1000 * phiN;
  const needs = vd > qb + 1e-9;
  const swMin = needs ? swMinOf(t, b) : 0;
  let swReq = 0;
  if (needs) {
    const cap = (sw: number) => capacityOf(t, b, d, sw * 1e-4 * t.rsw * 1000, phiN);
    let lo = swMin, hi = swMin;
    if (cap(lo) < vd) {
      while (cap(hi) < vd && hi < 1e4) hi *= 2;
      for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (cap(mid) >= vd) hi = mid; else lo = mid; }
    }
    swReq = hi;
  }
  const crack = vd > 1e-9 ? t.rbt * 1000 * b * d * d * phiN / vd : Infinity;
  return { d, vd, nd, phiN, qMax, qb, swReq, swMin, sMax: needs ? Math.min(0.5 * d, 0.3, crack) : Math.min(0.75 * d, 0.5) };
}

export const qswOf = (t: TcvnMat, st: Stirrups): number => (st.spacing > 0 ? st.legs * barArea(st.dia) * 1e-4 / st.spacing : 0) * t.rsw * 1000;

/** Stirrups farther apart than Rbt·b·h0²/Q carry nothing (8.1.3.3); `shearState` puts that bound in `sMax`. */
export const vrOf = (t: TcvnMat, b: number, s: ShearState, st: Stirrups): number =>
  Math.min(st.spacing > s.sMax + 1e-6 ? s.qb : capacityOf(t, b, s.d, qswOf(t, st), s.phiN), s.qMax);
