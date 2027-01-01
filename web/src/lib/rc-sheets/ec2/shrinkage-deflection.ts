import { creepShrinkage } from '../../bridge/ec2';
import { ec2CreepCoefficient } from '../../engine/design/eurocode/ec2-params';
import type { DeflectionSettings } from '../design-options';
import type { DeflectionInput, DeflectionSection, SpanEnds, sectionStiffness } from '../deflection';

/** The deflection of a span under a uniform curvature 1/r, over L²/r: ∫∫ of the span's own ends, the supports' steel curving it back. */
export const SPAN_CURVATURE: Record<SpanEnds, number> = { cantilever: 0.5, simple: 0.125, oneEnd: 0.086, both: 0.063 };
/** The indoor humidity creep and shrinkage are taken at, %. */
export const INDOOR_HUMIDITY = 50;

/** 2·Ac/u in mm: a slab dries through its two faces, a beam through the four of its web. */
const notionalSize = (member: 'beam' | 'slab', s: { b: number; h: number }) => (member === 'slab' ? s.h : s.b * s.h / (s.b + s.h)) * 1000;

/** φ(∞, 28 d): the design data's, else Annex B.1's for the member's own concrete and size, as the columns take it. */
export const creepOf = (given: DeflectionSettings | undefined, fck: number, member: 'beam' | 'slab', section: { b: number; h: number }): number =>
  given?.creep ?? ec2CreepCoefficient(fck, notionalSize(member, section));

/** EN 1992-1-1 (7.21): the shrinkage deflection, `n` = Es/Ec,eff and `zeta` the share of the cracked section. A panel measured from its corners sags both ways. */
export function shrinkageDeflection(x: Pick<DeflectionInput, 'member' | 'fc' | 'L' | 'ends' | 'service' | 'twoWay'>, sec: DeflectionSection, props: ReturnType<typeof sectionStiffness>, n: number, zeta: number) {
  const h0 = notionalSize(x.member, sec);
  const eps = creepShrinkage(x.fc, INDOOR_HUMIDITY, h0, 28).eps;
  const about = (axis: number, inertia: number) => Math.max(0, props.As * (props.d - axis) - props.Ac * (axis - props.dc)) / inertia;
  const curvature = eps * n * (zeta * about(props.x, props.Icr) + (1 - zeta) * about(props.centroid, props.Ig));
  const across = x.service?.strip?.reference === 'corners' && x.twoWay ? 1 + (x.twoWay.lnShort / x.twoWay.lnLong) ** 2 : 1;
  return { eps, h0, curvature, delta: SPAN_CURVATURE[x.ends] * curvature * x.L ** 2 * across };
}
