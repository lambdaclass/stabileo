/**
 * The strands of a pretensioned girder along its length, and their losses (CIRSOC 802).
 *
 * Each strand is bonded from its end, or from the end of its sheathing, and its stress grows over
 * the transfer length, 60 diameters (5.11.4.1). Harped strands run straight from their height at
 * the ends to the hold-down points. Losses: elastic shortening at transfer, 5.9.5.2.3a, with fcgp
 * at midspan from the strands and the girder's own weight; the long-term loss by the approximate
 * estimate of 5.9.5.3, for standard precast girders made composite with a cast slab.
 */
import { concreteModulus } from './codes';
import type { SectionProps } from './girders';
import { STRAND_AREA, type PrestressSpec } from './spec';

export const EP = 197_000;

export interface StrandState {
  /** Bonded and transferred strand area at x, m², and the height of its centroid above the soffit. */
  aps: number; yps: number;
  /** Slope of the harped strands' resultant, for their vertical component. */
  slope: number;
  /** Strand area fully bonded at x, for the strength. */
  bonded: number;
}

/** The strands at `x` along a girder of `L`, each transferring its force over `lt` from where it bonds (60·db, AASHTO 5.11.4.1, unless given). */
export function strandAt(p: PrestressSpec, L: number, x: number, lt = 60 * (p.strand / 1000)): StrandState {
  const a1 = STRAND_AREA[String(p.strand)] ?? 140e-6;
  const ramp = (from: number) => Math.max(0, Math.min(1, (x - from) / lt, (L - from - x) / lt));
  let aps = 0, moment = 0, bonded = 0, slopeArea = 0;
  for (const r of p.rows) {
    const plain = r.count - r.debondCount;
    const w = plain * ramp(0) + r.debondCount * ramp(r.debondLength);
    aps += a1 * w; moment += a1 * w * r.y;
    bonded += a1 * (plain * (ramp(0) > 0 ? 1 : 0) + r.debondCount * (ramp(r.debondLength) > 0 ? 1 : 0));
  }
  const h = p.harped;
  if (h.count > 0) {
    const xh = h.hold * L, u = Math.min(x, L - x);
    const y = u >= xh ? h.yHold : h.yEnd + ((h.yHold - h.yEnd) * u) / xh;
    const w = h.count * ramp(0);
    aps += a1 * w; moment += a1 * w * y; bonded += a1 * h.count * (ramp(0) > 0 ? 1 : 0);
    if (u < xh) slopeArea = a1 * w * Math.abs(h.yEnd - h.yHold) / xh;
  }
  return { aps, yps: aps > 0 ? moment / aps : 0, slope: aps > 0 ? slopeArea / aps : 0, bonded };
}

export function totalStrandArea(p: PrestressSpec): number {
  const a1 = STRAND_AREA[String(p.strand)] ?? 140e-6;
  return a1 * (p.rows.reduce((n, r) => n + r.count, 0) + p.harped.count);
}

export interface Losses {
  fpbt: number; es: number; lt: number;
  /** After transfer and after all losses, MPa. */
  fpt: number; fpe: number;
  fpy: number;
}

/**
 * Elastic shortening solved with the force it leaves (fcgp from the strands after it), and the
 * approximate long-term loss. `mg`: the girder's own-weight moment at midspan, kN·m.
 */
export function losses(p: PrestressSpec, g: SectionProps, fci: number, mg: number, L: number): Losses {
  const fpbt = p.jack * p.fpu, fpy = 0.9 * p.fpu;
  const mid = strandAt(p, L, L / 2);
  const e = g.yb - mid.yps, n = EP / concreteModulus(fci);
  const k = 1 / g.a + (e * e) / g.ix;
  const es = Math.max(0, (n * (mid.aps * fpbt * k - (mg / 1000) * e / g.ix)) / (1 + n * mid.aps * k));
  const gh = 1.7 - 0.01 * p.humidity, gst = 34.5 / (6.9 + fci);
  const lt = 10 * fpbt * (totalStrandArea(p) / g.a) * gh * gst + 82.74 * gh * gst + 16.5;
  return { fpbt, es, lt, fpt: fpbt - es, fpe: fpbt - es - lt, fpy };
}

/** Concrete stresses of the strands alone (tension positive), MPa: force at fibre stress `f` (MPa). */
export function prestressStress(s: StrandState, g: SectionProps, f: number): { top: number; bot: number; force: number; e: number } {
  const P = s.aps * f, e = g.yb - s.yps;
  return { top: -P / g.a + (P * e * g.yt) / g.ix, bot: -P / g.a - (P * e * g.yb) / g.ix, force: P, e };
}

/**
 * Midspan camber of a simply supported girder at transfer, upward positive, m: the strands'
 * moment and the girder's weight `w` (kN/m), by the unit-load integral over 200 slices.
 */
export function transferCamber(p: PrestressSpec, g: SectionProps, fci: number, fpt: number, w: number, L: number, eci = concreteModulus(fci)): { prestress: number; weight: number } {
  const EI = eci * 1000 * g.ix;
  let ps = 0, wt = 0;
  const n = 200, dx = L / n;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * dx, m1 = x <= L / 2 ? x / 2 : (L - x) / 2;
    const s = strandAt(p, L, x);
    ps += (s.aps * fpt * 1000 * (g.yb - s.yps)) * m1 * dx;
    wt += ((w * x * (L - x)) / 2) * m1 * dx;
  }
  return { prestress: ps / EI, weight: -wt / EI };
}
