/**
 * Loads of members with rigid ends, between the two ways programs place them. SAP2000 and ETABS
 * measure a frame's loads from its joint; Stabileo, as STAAD.Pro, from where its flexible part
 * begins (`model/loads/load-stretch.ts`). Read as they come, every load moved by the rigid end, and
 * one over the whole frame lost what lies on them.
 */
import { distributedGlobalEnds } from '../engine/member-loads';
import { pointGlobal } from '../engine/member-point-loads';
import { splitLine, splitPoint, type NodeAction, type RigidEnds } from '../engine/rigid-end-loads';
import { dot, norm, scale, stabileoAxes, sub } from './axes';
import type { Vec3, XLoad, XMember } from './exchange';

type OnMember = Extract<XLoad, { kind: 'memberLine' | 'memberPoint' }>;
export interface RigidSpan { member: XMember; ends: RigidEnds; axes: { ex: Vec3; ey: Vec3; ez: Vec3; L: number } }

/** Where the flexible part of a member lies between its joints; null where it is the whole of it. */
export function rigidSpan(member: XMember, from: Vec3, to: Vec3): RigidSpan | null {
  const chord = sub(to, from), between = norm(chord);
  if (!member.offset || !(between > 0)) return null;
  const ex = scale(chord, 1 / between), { ey, ez } = stabileoAxes(ex, member.roll ?? 0);
  const arm = (v: Vec3 = [0, 0, 0]): Vec3 => (member.offset!.frame === 'global' ? v : [0, 1, 2].map((c) => v[0] * ex[c]! + v[1] * ey[c]! + v[2] * ez[c]!) as Vec3);
  const armI = arm(member.offset.i), armJ = arm(member.offset.j), start = dot(armI, ex), end = between + dot(armJ, ex);
  if (Math.abs(start) < 1e-9 && Math.abs(end - between) < 1e-9) return null;
  return { member, ends: { from: start, to: end, between, ex, armI, armJ }, axes: { ex, ey, ez, L: between } };
}

/** A load placed from joint I, as Stabileo takes it: on the flexible part, and at the joints with its moment for what lies on the rigid ends. */
export function fromJoint(l: OnMember, span: RigidSpan | null | undefined): XLoad[] {
  if (!span) return [l];
  const { member, ends, axes } = span;
  const atJoint = (side: 'i' | 'j', q: NodeAction | null): XLoad[] => (!q || [...q.f, ...q.m].every((v) => Math.abs(v) < 1e-12) ? [] : [{ kind: 'nodal', case: l.case, node: member[side], f: q.f, m: q.m }]);
  if (l.kind === 'memberPoint') {
    const { F, M } = pointGlobal({ elementId: 0, a: l.a, frame: l.frame, px: l.p[0], py: l.p[1], pz: l.p[2], ...(l.m ? { mx: l.m[0], my: l.m[1], mz: l.m[2] } : {}) }, axes);
    const at = splitPoint(ends, l.a, F, M);
    return 'a' in at ? [{ ...l, a: at.a }] : atJoint(at.side, at.action);
  }
  const { a: from, b: to, ...rest } = l, a = from ?? 0, b = to ?? ends.between;
  const { gI, gJ } = distributedGlobalEnds({ elementId: 0, frame: l.frame, qXI: l.q1[0], qYI: l.q1[1], qZI: l.q1[2], qXJ: l.q2[0], qYJ: l.q2[1], qZJ: l.q2[2] }, axes);
  const { part, i, j } = splitLine(ends, a, b, gI, gJ);
  const q = (t: number) => [0, 1, 2].map((c) => l.q1[c]! + (l.q2[c]! - l.q1[c]!) * t) as Vec3, whole = part && part.a < 1e-9 && part.b > ends.to - ends.from - 1e-9;
  return [...(part ? [{ ...rest, q1: q(part.t0), q2: q(part.t1), ...(whole ? {} : { a: part.a, b: part.b }) }] : []), ...atJoint('i', i), ...atJoint('j', j)];
}

/** A Stabileo load with its distances from joint I, for a program that places it there. */
export function toJoint<T extends XLoad>(l: T, span: RigidSpan | null | undefined): T {
  if (!span || (l.kind !== 'memberLine' && l.kind !== 'memberPoint')) return l;
  const { from, to, between } = span.ends, at = (s: number) => Math.min(between, Math.max(0, from + s));
  return l.kind === 'memberPoint' ? { ...l, a: at(l.a) } : { ...l, a: at(l.a ?? 0), b: at(l.b ?? to - from) };
}
