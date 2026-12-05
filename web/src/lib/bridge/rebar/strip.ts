/**
 * The deck slab across the bridge by the equivalent strip method (CIRSOC 801 / AASHTO 4.6.2.1): a
 * continuous beam over the girders or the webs, with its overhangs, under the slab's weight, the
 * wearing surface and the barriers, and the design truck's wheels anywhere across the roadway
 * with their wheel centres no nearer than 0.30 m to the barrier's face (3.6.1.3.1), one truck or
 * two side by side 1.20 m apart, with multiple presence and the dynamic allowance. Live moments are
 * spread over the strip widths of Table 4.6.2.1.3-1: 1140 + 0.833X on the overhang (X from the outer
 * support to the nearest wheel, 0.30 m inside the barrier's face), 660 + 0.55S
 * for positive and 1220 + 0.25S for negative moment (mm). Moments per metre of bridge, kN·m/m,
 * positive sagging.
 */
import type { LiveLoadCode } from '../codes';

export interface StripInput {
  /** The supports across, m from the axis (left positive), and the slab's edges. */
  supports: number[];
  left: number; right: number;
  /** The roadway between the barriers' faces. */
  roadLeft: number; roadRight: number;
  /** Slab thickness, m; its unit weight, kN/m³; wearing surface, kN/m²; each barrier, kN/m at `barrierArm` inside each edge. */
  slab: number; gamma: number; wearing: number; barrier: number; barrierArm: number;
  code: LiveLoadCode;
}

export interface StripMoments {
  /** Largest positive moment between supports, its live part and its service value. */
  positive: { strength: number; service: number; at: number };
  /** Largest negative moment over the interior supports. */
  negative: { strength: number; service: number; at: number };
  /** The overhangs' moment at the outer supports, the worse of the two. */
  overhang: { strength: number; service: number; at: number };
  /** Strip widths used, m. */
  widths: { positive: number; negative: number; overhang: number };
  /** The wheel load, kN, and the girder spacing the widths come from, m. */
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

export function stripMoments(o: StripInput): StripMoments {
  const n = Math.max(2, Math.round((o.left - o.right) / STEP));
  const xs = Array.from({ length: n + 1 }, (_, i) => o.right + ((o.left - o.right) * i) / n);
  const near = (x: number) => xs.reduce((best, v, i) => (Math.abs(v - x) < Math.abs(xs[best]! - x) ? i : best), 0);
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

  const c = o.code;
  const wheel = Math.max(...c.truck.map((a) => a.weight)) / 2;
  const lo = o.roadRight + 0.3, hi = o.roadLeft - 0.3;
  const wheelsOf = (x0: number) => [x0, x0 + c.gauge];
  const positions: Array<{ wheels: number[]; presence: number }> = [];
  for (let x = lo; x + c.gauge <= hi + 1e-9; x += STEP) positions.push({ wheels: wheelsOf(x), presence: c.presence[0] });
  for (let x = lo; x + 2 * c.gauge + 1.2 <= hi + 1e-9; x += STEP) positions.push({ wheels: [...wheelsOf(x), ...wheelsOf(x + c.gauge + 1.2)], presence: c.presence[1] });
  const live = (at: number, sign: 1 | -1) => {
    let best = 0;
    for (const p of positions) {
      const v = p.presence * p.wheels.reduce((s, x) => s + wheel * M(near(x), at), 0);
      if (sign * v > best) best = sign * v;
    }
    return sign * best * (1 + c.im);
  };

  const S = sup.length > 1 ? (sup[sup.length - 1]! - sup[0]!) / (sup.length - 1) : 1;
  const widths = {
    positive: (660 + 0.55 * S * 1000) / 1000,
    negative: (1220 + 0.25 * S * 1000) / 1000,
    overhang: (1140 + 0.833 * Math.max(0, Math.min(o.roadLeft - 0.3 - sup[sup.length - 1]!, sup[0]! - (o.roadRight + 0.3))) * 1000) / 1000,
  };
  const f = c.factors.strengthI;
  const pick = (at: number[], sign: 1 | -1, width: number) => {
    let best = { strength: 0, service: 0, at: 0 };
    for (const i of at) {
      const dc = deadAt(i, false), dw = deadAt(i, true), ll = live(i, sign) / width;
      const strength = (dc * sign > 0 ? f.dcMax : f.dcMin) * dc + (dw * sign > 0 ? f.dwMax : f.dwMin) * dw + f.ll * ll;
      if (sign * strength > sign * best.strength) best = { strength, service: dc + dw + ll, at: xs[i]! };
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
