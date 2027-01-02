/** Who meets whom at a joint: the girder that passes under it, what the others are joined to, and the members one detail has to serve. */
import { dot, endMoment } from './shared';
import type { JointActions, JointMember, JointSection, Typology, TypologyContext } from './types';

/** Whether two sections have the same depth, width and thicknesses. */
export const sameSize = (a: JointSection | null, b: JointSection | null) => !!a && !!b && (['d', 'bf', 'tf', 'tw'] as const).every((k) => Math.abs(a[k] - b[k]) <= 1e-6 * a[k]);

/**
 * The two halves of the beam that runs on through a joint of beams: opposed, of one section, neither
 * released there. Only one line can pass; of two, the one with the larger moment.
 */
export function passing(ctx: TypologyContext, main: JointMember): JointMember[] {
  if (ctx.members.some((m) => m.kind === 'column')) return [];
  const beams = ctx.members.filter((m) => m !== main && m.kind === 'beam' && !m.released);
  const lines = beams.flatMap((a, i) => beams.slice(i + 1).filter((b) => dot(a.dir, b.dir) < -0.99 && sameSize(a.section, b.section)).map((b) => [a, b]));
  const moment = (l: JointMember[]) => Math.max(...l.map(endMoment));
  return lines.reduce<JointMember[]>((best, l) => (!best.length || moment(l) > moment(best) ? l : best), []);
}

/** What the beams are joined to: the column, the girder that passes, or the deepest of the rest. */
export function carrier(ctx: TypologyContext, main: JointMember): JointMember | null {
  const column = ctx.members.find((m) => m.kind === 'column' && m !== main);
  if (column) return column;
  return passing(ctx, main)[0] ?? ctx.members.filter((m) => m !== main && m.section).reduce<JointMember | null>((a, b) => (a && a.section!.d >= b.section!.d ? a : b), null);
}

/** The members one detail is given to, the main one first: every beam that arrives, or every brace of a gusset. */
export function arriving(kind: Typology, ctx: TypologyContext, main: JointMember): JointMember[] {
  if (kind === 'gusset') return [main, ...ctx.members.filter((m) => m !== main && m.kind === 'brace')];
  if (kind !== 'shearTab' && kind !== 'endPlate' && kind !== 'knee' && kind !== 'apex') return [main];
  const to = kind === 'apex' ? null : carrier(ctx, main), through = passing(ctx, main);
  return [main, ...ctx.members.filter((m) => m !== main && m !== to && m.kind === 'beam' && !through.includes(m))];
}

/** What a member brings in each combination; its envelope as one where they were not read apart. */
export const actionsOf = (m: JointMember): readonly JointActions[] => (m.actions?.length ? m.actions : [{ N: m.N, V: m.V, M: { x: 0, y: 0, z: 0 } }]);
