import type { BeamDemand } from './beam-row';
import { beamEnds, type SpanEnds } from './deflection';

/** How wide a flange a code lets a beam count on: the length between the moment's zeros over the span, and each side's reach from it, the slab, half the clear distance to the next web and the beam's depth, m. */
export interface FlangeRule { zeros: Record<SpanEnds, number>; /** The zeros of a single span held by a column at both ends, where the code names frames. */ framed?: number; side(l0: number, hf: number, half: number, h: number): number; clause: string }

/** TS 500 6.3.6: (6.11) to (6.13), six times the slab. */
export const TS500_FLANGE: FlangeRule = { zeros: { simple: 1, oneEnd: 0.8, both: 0.6, cantilever: 1.5 }, side: (l0, hf, half) => Math.min(0.1 * l0, 6 * hf, half), clause: '6.3.6' };

/** NBR 6118 14.6.2.2. */
export const NBR6118_FLANGE: FlangeRule = { zeros: { simple: 1, oneEnd: 0.75, both: 0.6, cantilever: 2 }, side: (l0, _hf, half) => Math.min(0.1 * l0, half), clause: '14.6.2.2' };

/** IS 456 23.1.2, lo of a continuous beam or a frame's 0.7 times its span. */
export const IS456_FLANGE: FlangeRule = { zeros: { simple: 1, oneEnd: 0.7, both: 0.7, cantilever: 1 }, framed: 0.7, side: (l0, hf, half) => Math.min(l0 / 12 + 3 * hf, half), clause: '23.1.2' };

/** TCVN 5574, by the SP 63.13330 it is drawn from: a sixth of the span, and six times a slab under a tenth of the depth, which only closer cross beams would lift. */
export const TCVN5574_FLANGE: FlangeRule = { zeros: { simple: 1, oneEnd: 1, both: 1, cantilever: 1 }, side: (l0, hf, half, h) => Math.min(l0 / 6, hf < 0.1 * h - 1e-9 ? 6 * hf : Infinity, half), clause: 'SP 63.13330 8.1.11' };

/** The beam with its flange cut to what the code allows; never wider than the one it is given. */
export function codeFlange(rule: FlangeRule, d: BeamDemand): BeamDemand {
  const g = d.flange;
  if (!g) return d;
  const ends = beamEnds(d), framed = ends === 'simple' && d.ends?.start.kind === 'column' && d.ends.end.kind === 'column';
  const l0 = ((framed ? rule.framed : undefined) ?? rule.zeros[ends]) * d.length;
  const sides = g.sides?.filter((s) => s.hf > 0 && s.clear > 0).slice(0, 2) ?? [];
  const count = sides.length || (g.kind === 'L' ? 1 : 2);
  const reach = Array.from({ length: count }, (_, i) => rule.side(l0, g.hf, (sides[i]?.clear ?? Infinity) / 2, d.h));
  const bf = d.b + reach.reduce((a, x) => a + x, 0);
  return bf >= g.bf - 1e-9 ? d : { ...d, flange: { ...g, bf } };
}

export const withCodeFlange = <C, A, F, R>(rule: FlangeRule, row: (d: BeamDemand, c: C, a: A, f: F) => R) => (d: BeamDemand, c: C, a: A, f: F): R => row(codeFlange(rule, d), c, a, f);
