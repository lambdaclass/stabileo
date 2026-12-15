/**
 * The deck slab across the bridge as a continuous beam over the girders or the webs, with its
 * overhangs, under the slab's weight, the wearing surface, the barriers and the sidewalks' load,
 * and the wheels anywhere across the roadway. Moments per metre of bridge, kN·m/m, positive sagging.
 *
 * CIRSOC 801 / AASHTO (4.6.2.1): the design truck's wheels with their centres no nearer than 0.30 m
 * to the barrier's face (3.6.1.3.1), one truck or two side by side 1.20 m apart, with multiple
 * presence and the dynamic allowance, each axle spread over the strip widths of Table 4.6.2.1.3-1:
 * 1140 + 0.833X on the overhang (X from the outer support to the nearest wheel), 660 + 0.55S for
 * positive and 1220 + 0.25S for negative moment (mm).
 *
 * Eurocode: LM1 for local verifications (EN 1991-2 4.3.2): the tandems of lanes 1, 2 and 3 (wheels
 * of 150, 100 and 50 kN, 2.00 m apart) at their most adverse places on the carriageway, wheels of
 * neighbouring tandems at least 0.50 m apart (4.3.2(6)b, Figure 4.2b), each wheel's 0.40 m contact
 * spread 1:1 through the surfacing and the slab to its middle plane (4.3.6); the UDL, 9 kN/m² on
 * lane 1 and 2.5 kN/m² on the rest of the carriageway where it adds; footways at their combination
 * value 3 kN/m² with it (Table 4.4a, gr1a) or 5 kN/m² alone (5.3.2.1, gr3). EN 1992 leaves the slab's
 * analysis to the designer (5.1.1): the tandem's two axles, 1.20 m apart, share the strip widths
 * above lengthened by that gap, the widths being an elastic plate's distribution and not the
 * vehicle's.
 */
import type { LiveLoadCode } from '../codes';

export interface StripInput {
  /** The supports across, m from the axis (left positive), and the slab's edges. */
  supports: number[];
  left: number; right: number;
  /** The roadway between the barriers' or kerbs' faces. */
  roadLeft: number; roadRight: number;
  /** Slab thickness, m; its unit weight, kN/m³; wearing surface, kN/m²; each barrier, kN/m at `barrierArm` inside each edge. */
  slab: number; gamma: number; wearing: number; barrier: number; barrierArm: number;
  code: LiveLoadCode;
  /** Sidewalks, each [right, left] across, and their load with the traffic and alone, kN/m². */
  walks?: { bands: Array<[number, number]>; withTraffic: number; alone: number };
  /** LM1 for local verifications instead of the design truck, with the surfacing's thickness, m. */
  lm1?: { surfacing: number };
}

export interface StripMoment {
  strength: number;
  /** Characteristic (Service I) and quasi-permanent (permanent loads alone: ψ2 of road traffic is 0) moments. */
  service: number; qp: number;
  at: number;
}

export interface StripMoments {
  /** Largest positive moment between supports. */
  positive: StripMoment;
  /** Largest negative moment over the interior supports. */
  negative: StripMoment;
  /** The overhangs' moment at the outer supports, the worse of the two. */
  overhang: StripMoment;
  /** Strip widths used, m. */
  widths: { positive: number; negative: number; overhang: number };
  /** The heaviest wheel load, kN, and the girder spacing the widths come from, m. */
  wheel: number; spacing: number;
}

const STEP = 0.05;

/** A continuous beam of unit EI on rigid point supports, nodes every STEP: moments at every node under a unit load at every node. */
function influence(xs: number[], supports: number[]): (load: number, at: number) => number {
  const n = xs.length, dof = 2 * n, bw = 4;
  const K = Array.from({ length: dof }, () => new Float64Array(2 * bw + 1));
  const add = (i: number, j: number, v: number) => { K[i]![j - i + bw]! += v; };
  for (let e = 0; e < n - 1; e++) {
    const L = xs[e + 1]! - xs[e]!;
    const k = [
      [12 / L ** 3, 6 / L ** 2, -12 / L ** 3, 6 / L ** 2],
      [6 / L ** 2, 4 / L, -6 / L ** 2, 2 / L],
      [-12 / L ** 3, -6 / L ** 2, 12 / L ** 3, -6 / L ** 2],
      [6 / L ** 2, 2 / L, -6 / L ** 2, 4 / L],
    ];
    const ix = [2 * e, 2 * e + 1, 2 * e + 2, 2 * e + 3];
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) add(ix[a]!, ix[b]!, k[a]![b]!);
  }
  const held = supports.map((x) => xs.reduce((best, v, i) => (Math.abs(v - x) < Math.abs(xs[best]! - x) ? i : best), 0));
  for (const i of held) add(2 * i, 2 * i, 1e12);
  for (let i = 0; i < dof; i++) {
    const piv = K[i]![bw]!;
    for (let r = i + 1; r <= Math.min(dof - 1, i + bw); r++) {
      const f = K[r]![i - r + bw]! / piv;
      if (f === 0) continue;
      for (let c = i; c <= Math.min(dof - 1, i + bw); c++) K[r]![c - r + bw]! -= f * K[i]![c - i + bw]!;
      K[r]![i - r + bw] = f;
    }
  }
  const solve = (rhs: Float64Array) => {
    for (let i = 0; i < dof; i++) for (let r = i + 1; r <= Math.min(dof - 1, i + bw); r++) rhs[r]! -= K[r]![i - r + bw]! * rhs[i]!;
    for (let i = dof - 1; i >= 0; i--) {
      let v = rhs[i]!;
      for (let c = i + 1; c <= Math.min(dof - 1, i + bw); c++) v -= K[i]![c - i + bw]! * rhs[c]!;
      rhs[i] = v / K[i]![bw]!;
    }
    return rhs;
  };
  const cache = new Map<number, Float64Array>();
  const momentsFor = (load: number): Float64Array => {
    const hit = cache.get(load);
    if (hit) return hit;
    const rhs = new Float64Array(dof);
    rhs[2 * load] = -1;
    const u = solve(rhs);
    const m = new Float64Array(n);
    for (let e = 0; e < n - 1; e++) {
      const L = xs[e + 1]! - xs[e]!;
      const v1 = u[2 * e]!, t1 = u[2 * e + 1]!, v2 = u[2 * e + 2]!, t2 = u[2 * e + 3]!;
      m[e] = -((6 / L ** 2) * v1 + (4 / L) * t1 - (6 / L ** 2) * v2 + (2 / L) * t2);
      if (e === n - 2) m[e + 1] = (6 / L ** 2) * v1 + (2 / L) * t1 - (6 / L ** 2) * v2 + (4 / L) * t2;
    }
    cache.set(load, m);
    return m;
  };
  return (load, at) => momentsFor(load)[at]!;
}

/** The largest of `v` over index ranges, by a sparse table. */
function rangeMax(v: Float64Array): (lo: number, hi: number) => number {
  const n = v.length, levels = [v];
  for (let k = 1; 1 << k <= n; k++) {
    const prev = levels[k - 1]!, cur = new Float64Array(n - (1 << k) + 1), half = 1 << (k - 1);
    for (let i = 0; i < cur.length; i++) cur[i] = Math.max(prev[i]!, prev[i + half]!);
    levels.push(cur);
  }
  return (lo, hi) => {
    lo = Math.max(0, lo); hi = Math.min(n - 1, hi);
    if (hi < lo) return -Infinity;
    const k = Math.floor(Math.log2(hi - lo + 1));
    return Math.max(levels[k]![lo]!, levels[k]![hi - (1 << k) + 1]!);
  };
}

export function stripMoments(o: StripInput): StripMoments {
  const n = Math.max(2, Math.round((o.left - o.right) / STEP));
  const xs = Array.from({ length: n + 1 }, (_, i) => o.right + ((o.left - o.right) * i) / n);
  const near = (x: number) => Math.max(0, Math.min(n, Math.round((x - o.right) / ((o.left - o.right) / n))));
  const sup = [...o.supports].sort((a, b) => a - b);
  const M = influence(xs, sup);
  const sIdx = sup.map(near);
  const outer = [sIdx[0]!, sIdx[sIdx.length - 1]!];
  const interior = sIdx.slice(1, -1);
  const between: number[] = [];
  for (let k = 0; k < sIdx.length - 1; k++) for (let i = sIdx[k]! + 1; i < sIdx[k + 1]!; i++) between.push(i);

  const trib = (i: number) => ((xs[Math.min(n, i + 1)]! - xs[Math.max(0, i - 1)]!) / 2);
  const deadAt = (at: number, roadOnly: boolean) => {
    let m = 0;
    for (let i = 0; i <= n; i++) {
      const w = roadOnly ? (xs[i]! >= o.roadRight - 1e-9 && xs[i]! <= o.roadLeft + 1e-9 ? o.wearing : 0) : o.gamma * o.slab;
      if (w) m += w * trib(i) * M(i, at);
    }
    if (!roadOnly) for (const x of [o.left - o.barrierArm, o.right + o.barrierArm]) m += o.barrier * M(near(x), at);
    return m;
  };
  /** A load per m² over [a, b] across, where its effect has the sign `sign`, per metre of bridge. */
  const spread = (a: number, b: number, q: number, at: number, sign: 1 | -1) => {
    let m = 0;
    for (let i = near(a); i <= near(b); i++) { const v = q * trib(i) * M(i, at); if (sign * v > 0) m += v; }
    return m;
  };
  const walkAt = (at: number, sign: 1 | -1, q: number) => (o.walks?.bands ?? []).reduce((m, [a, b]) => m + spread(a, b, q, at, sign), 0);

  const c = o.code;
  const S = sup.length > 1 ? (sup[sup.length - 1]! - sup[0]!) / (sup.length - 1) : 1;
  const widths = {
    positive: (660 + 0.55 * S * 1000) / 1000,
    negative: (1220 + 0.25 * S * 1000) / 1000,
    overhang: (1140 + 0.833 * Math.max(0, Math.min(o.roadLeft - 0.3 - sup[sup.length - 1]!, sup[0]! - (o.roadRight + 0.3))) * 1000) / 1000,
  };

  let wheel: number;
  let live: (at: number, sign: 1 | -1, width: number) => number;
  if (!o.lm1) {
    wheel = Math.max(...c.truck.map((a) => a.weight)) / 2;
    const lo = o.roadRight + 0.3, hi = o.roadLeft - 0.3;
    const positions: Array<{ wheels: number[]; presence: number }> = [];
    for (let x = lo; x + c.gauge <= hi + 1e-9; x += STEP) positions.push({ wheels: [x, x + c.gauge], presence: c.presence[0] });
    for (let x = lo; x + 2 * c.gauge + 1.2 <= hi + 1e-9; x += STEP) positions.push({ wheels: [x, x + c.gauge, x + c.gauge + 1.2, x + 2 * c.gauge + 1.2], presence: c.presence[1] });
    live = (at, sign, width) => {
      let best = 0;
      for (const p of positions) {
        const v = p.presence * p.wheels.reduce((s, x) => s + wheel * M(near(x), at), 0);
        if (sign * v > best) best = sign * v;
      }
      const traffic = (sign * best * (1 + c.im)) / width + walkAt(at, sign, o.walks?.withTraffic ?? 0), alone = walkAt(at, sign, o.walks?.alone ?? 0);
      return sign > 0 ? Math.max(traffic, alone) : Math.min(traffic, alone);
    };
  } else {
    const ts = [150, 100, 50];
    wheel = ts[0]!;
    const patch = 0.4 + 2 * o.lm1.surfacing + o.slab;
    const gap = 0.5, gauge = 2.0, edge = 0.5;
    const first = o.roadRight + edge, last = o.roadLeft - edge - gauge;
    const dp = 0.1, P = Math.max(1, Math.floor((last - first) / dp + 1e-9) + 1);
    const clear = Math.round((gauge + gap) / dp);
    live = (at, sign, width) => {
      const wheelEffect = (x: number) => {
        let v = 0, k = 0;
        for (let i = near(x - patch / 2); i <= near(x + patch / 2); i++) { v += M(i, at); k++; }
        return k ? v / k : 0;
      };
      const pair = new Float64Array(P);
      for (let p = 0; p < P; p++) { const x = first + p * dp; pair[p] = sign * (wheelEffect(x) + wheelEffect(x + gauge)); }
      const best = rangeMax(pair);
      const along = 2 / (width + 1.2);
      const udlRest = sign * spread(o.roadRight, o.roadLeft, 2.5, at, sign);
      let top = 0;
      for (let p1 = 0; p1 < P; p1++) {
        const x1 = first + p1 * dp;
        const lane = sign * spread(x1 - edge, x1 + gauge + edge, 9 - 2.5, at, sign);
        const base = ts[0]! * along * pair[p1]! + lane;
        let two = 0;
        for (let p2 = 0; p2 < P; p2++) {
          if (Math.abs(p2 - p1) < clear) continue;
          const lo = Math.min(p1, p2), hi = Math.max(p1, p2);
          const third = Math.max(0, best(0, lo - clear), best(lo + clear, hi - clear), best(hi + clear, P - 1));
          two = Math.max(two, ts[1]! * along * pair[p2]! + ts[2]! * along * third);
        }
        top = Math.max(top, base + Math.max(0, two));
      }
      return sign * Math.max(Math.max(0, top + udlRest) + sign * walkAt(at, sign, o.walks?.withTraffic ?? 0), sign * walkAt(at, sign, o.walks?.alone ?? 0));
    };
  }

  const f = c.factors.strengthI;
  const pick = (at: number[], sign: 1 | -1, width: number): StripMoment => {
    let best: StripMoment = { strength: 0, service: 0, qp: 0, at: 0 };
    for (const i of at) {
      const dc = deadAt(i, false), dw = deadAt(i, true), ll = live(i, sign, width);
      const strength = (dc * sign > 0 ? f.dcMax : f.dcMin) * dc + (dw * sign > 0 ? f.dwMax : f.dwMin) * dw + f.ll * ll;
      if (sign * strength > sign * best.strength) best = { strength, service: dc + dw + ll, qp: dc + dw, at: xs[i]! };
    }
    return best;
  };
  return {
    positive: pick(between, 1, widths.positive),
    negative: pick(interior.length ? interior : outer, -1, widths.negative),
    overhang: pick(outer, -1, widths.overhang),
    widths, wheel, spacing: S,
  };
}
