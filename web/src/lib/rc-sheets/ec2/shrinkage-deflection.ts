import { creepShrinkage } from '../../bridge/ec2';
import type { DeflectionInput, DeflectionSection, SpanEnds, sectionStiffness } from '../deflection';

/** The deflection of a span under a uniform curvature 1/r, over L²/r: ∫∫ of the span's own ends, the supports' steel curving it back. */
export const SPAN_CURVATURE: Record<SpanEnds, number> = { cantilever: 0.5, simple: 0.125, oneEnd: 0.086, both: 0.063 };
/** The indoor humidity DEFAULT_CREEP stands for, %. */
export const INDOOR_HUMIDITY = 50;

/** EN 1992-1-1 (7.21): the shrinkage deflection, `n` = Es/Ec,eff and `zeta` the share of the cracked section. A panel measured from its corners sags both ways. */
export function shrinkageDeflection(x: Pick<DeflectionInput, 'member' | 'fc' | 'L' | 'ends' | 'service' | 'twoWay'>, sec: DeflectionSection, props: ReturnType<typeof sectionStiffness>, n: number, zeta: number) {
  const h0 = (x.member === 'slab' ? sec.h : sec.b * sec.h / (sec.b + sec.h)) * 1000;
  const eps = creepShrinkage(x.fc, INDOOR_HUMIDITY, h0, 28).eps;
  const about = (axis: number, inertia: number) => Math.max(0, props.As * (props.d - axis) - props.Ac * (axis - props.dc)) / inertia;
  const curvature = eps * n * (zeta * about(props.x, props.Icr) + (1 - zeta) * about(props.centroid, props.Ig));
  const across = x.service?.strip?.reference === 'corners' && x.twoWay ? 1 + (x.twoWay.lnShort / x.twoWay.lnLong) ** 2 : 1;
  return { eps, h0, curvature, delta: SPAN_CURVATURE[x.ends] * curvature * x.L ** 2 * across };
}
