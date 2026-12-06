/**
 * EN 1991-2 Load Model 1 over an influence surface: the carriageway divided into notional lanes
 * (Table 4.1), each with its tandem system travelling centrally along the lane's axis (4.3.2(6)a),
 * two axles 1.20 m apart with their wheels 2.00 m apart, and its uniformly distributed load on the
 * parts of the lane where it adds (4.3.2(4)); the remaining area's load wherever it adds (Table 4.2).
 * The lanes' places and numbers are those giving the most adverse effect (4.2.4(2)): every set of
 * non-overlapping lanes, each numbered once, by dynamic programming over the lanes' places. The α
 * factors are unity (4.3.2(3) Note 2) and the dynamic amplification is in the values (4.3.2(1)).
 *
 * Footways carry 3 kN/m² with the traffic (gr1a) or 5 kN/m² on their own (gr3), the worse. Besides
 * the characteristic effects, the frequent ones (EN 1990 Table A2.1: ψ1 = 0.75 on TS, 0.40 on UDL
 * and footways) the serviceability checks of EN 1992-2 read.
 */
import type { Sampling } from './live-load';

export interface LoadModel1 {
  /** Axle load of the tandem in lanes 1, 2, 3, kN; and the UDL in each, kN/m². */
  ts: number[]; udl: number[];
  /** UDL of the other lanes and the remaining area, kN/m². */
  remaining: number;
  axleGap: number; wheelGap: number;
  psi1: { ts: number; udl: number };
  /** Footway load in gr1a, its combination value, and in gr3 on its own, its characteristic value, kN/m² (EN 1991-2 Table 4.4a, 5.3.2.1). */
  footway: number; footwayAlone: number;
}

export const LM1: Readonly<LoadModel1> = Object.freeze({
  ts: [300, 200, 100], udl: [9, 2.5, 2.5], remaining: 2.5, axleGap: 1.2, wheelGap: 2.0,
  psi1: { ts: 0.75, udl: 0.4 }, footway: 3, footwayAlone: 5,
});

/** Notional lanes on a carriageway `w` wide and their width (EN 1991-2 Table 4.1). */
export function notionalLanes(w: number): { count: number; width: number } {
  if (w < 5.4) return { count: 1, width: 3 };
  if (w < 6) return { count: 2, width: w / 2 };
  return { count: Math.floor(w / 3 + 1e-9), width: 3 };
}

export interface LM1Envelope { max: number; min: number; freqMax: number; freqMin: number }

/**
 * The largest and smallest effect of LM1 on a response with ordinates `values` at the deck's nodes,
 * characteristic and frequent. `lanes` from `notionalLanes` of the carriageway.
 */
export function lm1Envelope(values: Float64Array, smp: Sampling, lanes: { count: number; width: number }, m: LoadModel1 = LM1): LM1Envelope {
  const { ns, nt, ds, dt } = smp;
  const surf = new Float64Array(nt * ns);
  for (let q = 0; q < nt * ns; q++) {
    let v = 0;
    for (let k = 0; k < 4; k++) { const ix = smp.idx[q * 4 + k]!; if (ix >= 0) v += smp.w[q * 4 + k]! * values[ix]!; }
    surf[q] = v;
  }
  const rowAt = (t: number, out: Float64Array) => {
    const f = Math.min(nt - 1, Math.max(0, t / dt)), j = Math.floor(f), u = f - j, j1 = Math.min(nt - 1, j + 1);
    for (let i = 0; i < ns; i++) out[i] = surf[j * ns + i]! * (1 - u) + surf[j1 * ns + i]! * u;
  };
  const cum = new Float64Array(nt * ns);
  for (let j = 1; j < nt; j++) for (let i = 0; i < ns; i++) cum[j * ns + i] = cum[(j - 1) * ns + i]! + 0.5 * (surf[(j - 1) * ns + i]! + surf[j * ns + i]!) * dt;
  const strip = (from: number, to: number) => {
    let pos = 0, neg = 0;
    for (let i = 0; i < ns; i++) {
      const w = (cum[to * ns + i]! - cum[from * ns + i]!) * ds * (i === 0 || i === ns - 1 ? 0.5 : 1);
      if (w > 0) pos += w; else neg += w;
    }
    return { pos, neg };
  };
  const band = Math.max(1, Math.floor(lanes.width / dt + 1e-9));
  const P = Math.max(1, nt - band);
  const tsMax = new Float64Array(P), tsMin = new Float64Array(P), uPos = new Float64Array(P), uNeg = new Float64Array(P);
  const a = new Float64Array(ns), b = new Float64Array(ns);
  const k = Math.round(m.axleGap / ds);
  for (let q = 0; q < P; q++) {
    const centre = q * dt + (band * dt) / 2;
    rowAt(centre - m.wheelGap / 2, a); rowAt(centre + m.wheelGap / 2, b);
    let hi = -Infinity, lo = Infinity;
    for (let p = -k; p < ns; p++) {
      let v = 0;
      if (p >= 0) v += 0.5 * (a[p]! + b[p]!);
      if (p + k < ns && p + k >= 0) v += 0.5 * (a[p + k]! + b[p + k]!);
      if (v > hi) hi = v;
      if (v < lo) lo = v;
    }
    tsMax[q] = Math.max(0, hi); tsMin[q] = Math.min(0, lo);
    const u = strip(q, Math.min(nt - 1, q + band));
    uPos[q] = u.pos; uNeg[q] = u.neg;
  }
  const whole = strip(0, nt - 1);
  const ranks = Math.min(m.ts.length, lanes.count);
  const pick = (sign: 1 | -1, fTs: number, fUdl: number) => {
    const value = (q: number, r: number) => sign > 0
      ? fTs * m.ts[r]! * tsMax[q]! + fUdl * (m.udl[r]! - m.remaining) * uPos[q]!
      : -(fTs * m.ts[r]! * tsMin[q]! + fUdl * (m.udl[r]! - m.remaining) * uNeg[q]!);
    const S = 1 << ranks;
    const best = Array.from({ length: P + band + 1 }, () => new Float64Array(S));
    for (let q = P - 1; q >= 0; q--) {
      for (let mask = 0; mask < S; mask++) {
        let v = best[q + 1]![mask]!;
        for (let r = 0; r < ranks; r++) {
          if (mask & (1 << r)) continue;
          const next = Math.min(P + band, q + band);
          v = Math.max(v, value(q, r) + best[next]![mask | (1 << r)]!);
        }
        best[q]![mask] = v;
      }
    }
    const rest = sign > 0 ? fUdl * m.remaining * whole.pos : -fUdl * m.remaining * whole.neg;
    return rest + best[0]![0]!;
  };
  let walkP = 0, walkN = 0;
  const alone = m.footwayAlone / m.footway;
  if (smp.walk.n > 0) {
    for (let j = 0; j < smp.walk.n; j++) for (let i = 0; i < ns; i++) {
      let v = 0;
      for (let kk = 0; kk < 4; kk++) { const ix = smp.walk.idx[(j * ns + i) * 4 + kk]!; if (ix >= 0) v += smp.walk.w[(j * ns + i) * 4 + kk]! * values[ix]!; }
      const w = v * m.footway * smp.walk.width * ds * (i === 0 || i === ns - 1 ? 0.5 : 1);
      if (w > 0) walkP += w; else walkN += w;
    }
  }
  return {
    max: Math.max(pick(1, 1, 1) + walkP, alone * walkP), min: Math.min(-pick(-1, 1, 1) + walkN, alone * walkN),
    freqMax: Math.max(pick(1, m.psi1.ts, m.psi1.udl) + m.psi1.udl * walkP, m.psi1.udl * alone * walkP),
    freqMin: Math.min(-pick(-1, m.psi1.ts, m.psi1.udl) + m.psi1.udl * walkN, m.psi1.udl * alone * walkN),
  };
}
