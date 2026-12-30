import { lawStress, type ConcreteLaw } from '../parabola-rect';
import type { RingBar } from './geometry';

const KN = 1000;

/** Gauss–Legendre on (−1, 1), ten points. */
const NODES = [0.14887433898163122, 0.4333953941292472, 0.6794095682990244, 0.8650633666889845, 0.9739065285171717];
const WEIGHTS = [0.29552422471475287, 0.26926671930999635, 0.21908636251598204, 0.1494513491505806, 0.06667134430868814];

/** A stress `stress` over the depth `factor`·c, or a parabola–rectangle. MPa. */
export type RoundConcrete = { stress: number; factor: number } | ConcreteLaw;

export interface RoundLaw {
  /** The strain of the most compressed fibre for a neutral axis `c` deep in a section `depth` deep. */
  top: (c: number, depth: number) => number;
  /** MPa, + in compression. */
  steel: (eps: number) => number;
  concrete: RoundConcrete;
}

/** kN and kN·m about the centre; `epsT` the largest tensile strain of a bar. */
export interface RoundState { c: number; n: number; m: number; epsT: number }

/** Area of the segment `a` deep of a disc of radius R, and its first moment about the centre. */
export function segment(R: number, a: number): { area: number; moment: number } {
  if (a <= 0) return { area: 0, moment: 0 };
  if (a >= 2 * R) return { area: Math.PI * R * R, moment: 0 };
  const alpha = Math.acos((R - a) / R), sin = Math.sin(alpha);
  return { area: R * R * (alpha - sin * Math.cos(alpha)), moment: (2 / 3) * (R * sin) ** 3 };
}

function lawResultant(R: number, c: number, top: number, law: ConcreteLaw): { n: number; m: number } {
  const flat = Math.min(2 * R, c * Math.max(0, 1 - law.ec2 / top)), full = segment(R, flat);
  let n = law.peak * full.area, m = law.peak * full.moment;
  const end = Math.min(c, 2 * R);
  if (end - flat > 1e-12 * R) {
    const from = Math.acos(1 - flat / R), half = (Math.acos(Math.max(-1, 1 - end / R)) - from) / 2, mid = from + half;
    for (let i = 0; i < NODES.length; i++) for (const side of [-1, 1]) {
      const angle = mid + side * half * NODES[i]!, y = R * Math.cos(angle), sin = Math.sin(angle);
      const f = lawStress(law, (top * (c - R + y)) / c) * 2 * R * R * sin * sin * half * WEIGHTS[i]!;
      n += f; m += f * y;
    }
  }
  return { n, m };
}

/** The forces with the compressed side towards the angle `theta` and the neutral axis `c` from its extreme fibre. */
export function roundState(D: number, bars: readonly RingBar[], law: RoundLaw, theta: number, c: number): RoundState {
  const R = D / 2, top = law.top(c, D), k = law.concrete, ux = Math.cos(theta), uy = Math.sin(theta);
  const block = 'stress' in k ? { depth: k.factor * c, stress: k.stress } : null;
  const seg = block ? segment(R, block.depth) : null;
  const conc = block && seg ? { n: block.stress * seg.area, m: block.stress * seg.moment } : lawResultant(R, c, top, k as ConcreteLaw);
  let n = conc.n, m = conc.m, epsT = -Infinity;
  for (const bar of bars) {
    const y = bar.x * ux + bar.y * uy, depth = R - y, eps = (top * (c - depth)) / c;
    epsT = Math.max(epsT, -eps);
    const displaced = block ? (depth < block.depth ? block.stress : 0) : lawStress(k as ConcreteLaw, eps);
    const sigma = law.steel(eps), f = (sigma > 0 ? sigma - displaced : sigma) * bar.area;
    n += f; m += f * y;
  }
  return { c, n: n * KN, m: m * KN, epsT };
}

/** The neutral axis at which `axial` reaches `n`, kN; null where no depth does. `axial` grows with c. */
export function neutralAxis(D: number, n: number, axial: (c: number) => number): number | null {
  let lo = 1e-6 * D, hi = 400 * D;
  if (axial(hi) < n || axial(lo) > n) return null;
  for (let i = 0; i < 60; i++) {
    const mid = i < 24 ? Math.sqrt(lo * hi) : (lo + hi) / 2;
    if (axial(mid) > n) hi = mid; else lo = mid;
    if (hi - lo < 1e-10 * hi) break;
  }
  return (lo + hi) / 2;
}

/** What a round section takes, design values: the axial forces it runs between, kN, and the moment about any axis at one of them, kN·m. */
export interface RoundCapacity { max: number; min: number; momentAt: (n: number) => number }

/** With a bar on the axis of bending and with the axis midway between two: the two orientations a ring of equal bars is weakest at. */
export const orientations = (count: number): [number, number] => [Math.PI / 2, Math.PI / 2 + Math.PI / Math.max(1, count)];

/** The least of both orientations, and zero past the limits; the last axial force asked is kept. */
export function capacityFrom(limits: { max: number; min: number }, count: number, at: (theta: number, n: number) => number | null): RoundCapacity {
  const known = new Map<number, number>();
  return {
    ...limits,
    momentAt: (n) => {
      if (n > limits.max || n < limits.min) return 0;
      let m = known.get(n);
      if (m === undefined) {
        m = Math.max(0, Math.min(...orientations(count).map((theta) => at(theta, n) ?? 0)));
        known.set(n, m);
      }
      return m;
    },
  };
}

/** The capacity of a law whose stresses are already design ones. */
export const lawCapacity = (D: number, bars: readonly RingBar[], law: RoundLaw, limits: { max: number; min: number }): RoundCapacity =>
  capacityFrom(limits, bars.length, (theta, n) => {
    const c = neutralAxis(D, n, (x) => roundState(D, bars, law, theta, x).n);
    return c === null ? null : roundState(D, bars, law, theta, c).m;
  });

export interface PlaneTuple { pu: number; m: number }

export function utilisationOf(cap: RoundCapacity, q: PlaneTuple): number {
  const axial = q.pu >= 0 ? q.pu / Math.max(cap.max, 1e-9) : q.pu / Math.min(cap.min, -1e-9);
  if (axial > 1) return axial;
  const m = Math.abs(q.m);
  if (m < 1e-6) return axial;
  const most = cap.momentAt(q.pu);
  return Math.max(axial, most > 1e-9 ? m / most : Infinity);
}
