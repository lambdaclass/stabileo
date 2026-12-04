/**
 * The moment-diagram factors of an EN 1993-1-1 member check, read from one combination's diagram
 * along the element: Cmy, Cmz and CmLT of Table B.3, and C1 and C2 of the elastic critical moment.
 *
 * Each factor stands for the segment between the restraints its length is measured over, so it is
 * read off the element's diagram only when that length is the element's own. A factor left out
 * keeps the checker's conservative default (Cm = 1,0; C1 = 1,0 with the load on the top flange).
 *
 * C1 for end moments is 1,88 − 1,40ψ + 0,52ψ² ≤ 2,70 (ENV 1993-1-1 Annex F, as the JRC worked
 * examples use it), with C2 = 0: no transverse load in the segment, so the load height does not
 * enter Mcr. A diagram with a transverse load keeps C1 = 1,0 and the top-flange load.
 */
import type { StationTuple } from './types';
import { MOMENT_NOISE_FLOOR } from '../design-axes';

export interface Ec3MomentFactors {
  cmy?: number;
  cmz?: number;
  cmLt?: number;
  c1?: number;
  c2?: number;
}

type Sample = { x: number; m: number };

/** Table B.3 for a diagram sampled along a segment, the larger of the uniform and point-load rows. */
export function tableB3(samples: readonly Sample[]): number | undefined {
  const d = shape(samples);
  if (!d) return undefined;
  if (d.linear) return Math.max(0.6 + 0.4 * d.psi, 0.4);
  const { mh, ms, psi } = d;
  const floor = (v: number) => Math.max(v, 0.4);
  if (Math.abs(ms) <= Math.abs(mh)) {
    const as = ms / mh;
    if (as >= 0) return floor(0.2 + 0.8 * as);
    return psi >= 0
      ? Math.max(floor(0.1 - 0.8 * as), floor(-0.8 * as))
      : Math.max(floor(0.1 * (1 - psi) - 0.8 * as), floor(0.2 * -psi - 0.8 * as));
  }
  const ah = mh / ms;
  const g = ah >= 0 || psi >= 0 ? ah : ah * (1 + 2 * psi);
  return Math.max(0.95 + 0.05 * g, 0.9 + 0.1 * g);
}

/** C1 and C2 for a diagram of end moments only; undefined when the segment carries transverse load. */
export function c1EndMoments(samples: readonly Sample[]): { c1: number; c2: number } | undefined {
  const d = shape(samples);
  if (!d?.linear) return undefined;
  return { c1: Math.min(1.88 - 1.4 * d.psi + 0.52 * d.psi * d.psi, 2.7), c2: 0 };
}

/**
 * Mh the larger end moment and ψ the other end over it; Ms the moment where the diagram departs
 * most from the chord between the ends (the span moment of Table B.3); linear when it does not.
 */
function shape(samples: readonly Sample[]): { linear: boolean; mh: number; ms: number; psi: number } | undefined {
  if (samples.length < 2) return undefined;
  const s = [...samples].sort((a, b) => a.x - b.x);
  const a = s[0]!, b = s[s.length - 1]!;
  const span = b.x - a.x;
  const peak = Math.max(...s.map((p) => Math.abs(p.m)));
  if (!(span > 0) || !(peak > MOMENT_NOISE_FLOOR)) return undefined;
  const [mh, other] = Math.abs(a.m) >= Math.abs(b.m) ? [a.m, b.m] : [b.m, a.m];
  const psi = mh === 0 ? 0 : other / mh;
  let ms = mh, off = 0;
  for (const p of s) {
    const chord = a.m + ((b.m - a.m) * (p.x - a.x)) / span;
    if (Math.abs(p.m - chord) > off) { off = Math.abs(p.m - chord); ms = p.m; }
  }
  return { linear: off <= Math.max(1e-3 * peak, MOMENT_NOISE_FLOOR), mh, ms, psi };
}

const same = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(a, b) + 1e-9;

/**
 * The factors of one combination on one element, read from its stations end to end. `L` and `Lb` are the
 * lengths the member checks measure buckling and lateral-torsional buckling over; a stated
 * effective-length factor above 1 is a sway mode, which Table B.3 sets to Cm = 0,9.
 */
export function ec3MomentFactors(
  tuples: readonly StationTuple[],
  comboId: number,
  lengths: { L: number; Lweak?: number; Lb: number; kStrong?: number; kWeak?: number },
): Ec3MomentFactors {
  const own = tuples.filter((t) => t.comboId === comboId);
  const ts = own.map((t) => t.stationT);
  if (own.length < 2 || !same(Math.min(...ts), 0) || !same(Math.max(...ts), 1)) return {};
  const length = Math.max(...own.map((t) => t.stationX));
  const my = own.map((t) => ({ x: t.stationX, m: t.forces.my }));
  const mz = own.map((t) => ({ x: t.stationX, m: t.forces.mz }));
  const out: Ec3MomentFactors = {};
  const sway = (k: number | undefined) => k !== undefined && k > 1;
  const put = (key: 'cmy' | 'cmz' | 'cmLt', v: number | undefined) => { if (v !== undefined) out[key] = v; };
  if (same(lengths.L, length)) put('cmy', sway(lengths.kStrong) ? 0.9 : tableB3(my));
  if (same(lengths.Lweak ?? lengths.L, length)) put('cmz', sway(lengths.kWeak) ? 0.9 : tableB3(mz));
  if (same(lengths.Lb, length)) {
    put('cmLt', tableB3(my));
    const c = c1EndMoments(my);
    if (c) Object.assign(out, c);
  }
  return out;
}
