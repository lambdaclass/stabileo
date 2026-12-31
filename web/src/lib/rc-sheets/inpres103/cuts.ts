import { OVERSTRENGTH_103 } from '../../codes/inpres103/basis';
import { cutReach103, hingesInSpan } from '../../codes/inpres103/beam';
import type { BeamContext, BeamDemand } from '../beam-row';
import type { BarGroup } from '../types';
import { clearSpan, hingeEnds, nominal103, slabPull } from './beam';

interface Side { top: BarGroup[]; bottom: BarGroup[] }
export type SpanEnd = 'start' | 'end';

export interface TopCut {
  end: SpanEnd;
  /** The bars at its two faces, and those that run on. */
  faces: Record<SpanEnd, Side>;
  run: BarGroup;
  sd: number; ld: number; depth: number;
}

const other = (e: SpanEnd): SpanEnd => (e === 'start' ? 'end' : 'start');
const settingsOf = (c: BeamContext) => c.seismic!.inpres!;

/** How far past its face a span's extra top bars run for what its hinges bring, m; 0 at an end the earthquake does not hinge. */
export function topReach103(d: BeamDemand, c: BeamContext, o: TopCut): number {
  if (!hingeEnds(d)[o.end]) return 0;
  const slab = slabPull(d, settingsOf(c).edition, c.slabSteel?.[d.key]), near = o.faces[o.end];
  const mn = (top: BarGroup[]) => nominal103(d, c, { top, bottom: near.bottom }, o.sd, slab).neg, rest = mn([o.run]);
  const far = hingeEnds(d)[other(o.end)] ? nominal103(d, c, o.faces[other(o.end)], o.sd).pos : 0;
  return cutReach103({ near: OVERSTRENGTH_103 * mn(near.top), far, ln: clearSpan(d), vg: Math.max(0, d.inpres?.gravity.min ?? 0) }, { rest: { mo: OVERSTRENGTH_103 * rest, mn: rest }, ld: o.ld, d: o.depth });
}

/** Whether a span's extra bottom bars run its whole length: its load outweighs the shear of its hinges on the run alone. */
export function bottomThrough103(d: BeamDemand, c: BeamContext, faces: Record<SpanEnd, Side>, run: BarGroup, sd: number): boolean {
  const can = hingeEnds(d), vg = d.inpres?.gravity.max ?? 0;
  return (['start', 'end'] as const).some((k) => can[k] && hingesInSpan({
    near: OVERSTRENGTH_103 * nominal103(d, c, { top: faces[k].top, bottom: [run] }, sd).pos,
    far: can[other(k)] ? nominal103(d, c, faces[other(k)], sd).neg : 0, ln: clearSpan(d), vg,
  }));
}
