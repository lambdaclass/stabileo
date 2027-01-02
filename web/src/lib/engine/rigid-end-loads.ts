/**
 * A load given by its distances between nodes, on a member with rigid ends.
 *
 * A member load is measured on the member's flexible part, from the end of its rigid offset at I
 * (`model/loads/load-stretch.ts`), and is drawn there. What is worked out between nodes (a floor's
 * share, an axle on its path, a load read from SAP2000) is longer by the rigid ends: a share over the
 * whole of a 6 m beam with 0.5 m at each end was one from 0 to 6 on 5 m, and the analysis was refused.
 *
 * What lies on the flexible part stays a member load, measured from its start. What lies on a rigid
 * end reaches the node, with its moment about it. Nothing entered is lost, and a member set off only
 * across its axis keeps its loads untouched.
 */
import { distributedGlobalEnds, memberFrame3D, type DistributedLoad3DLike, type Vec3 } from './member-loads';
import { pointGlobal, type PointLoad3DLike } from './member-point-loads';
import type { MemberOffset } from '../model/element-3d-metadata';
import type { Load } from '../store/model.svelte';

interface Ends { nodes: ReadonlyMap<number, { x: number; y: number; z?: number }>; sections: ReadonlyMap<number, { rotation?: number }> }
type Member = Parameters<typeof memberFrame3D>[1] & { offset?: MemberOffset };
export interface NodeAction { f: Vec3; m: Vec3 }
/** One part of a line load: its stretch on the flexible part, m from its start, and the shares of the load's own stretch it runs between. */
export interface LinePart { a: number; b: number; t0: number; t1: number }

const NEAR = 1e-6;
/** A load this close to where the member begins to bend begins there, m: other programs write their distances rounded. */
const SNAP = 1e-5;
const plus = (p: Vec3, q: Vec3, k = 1): Vec3 => [p[0] + k * q[0], p[1] + k * q[1], p[2] + k * q[2]];
const dot = (p: Vec3, q: Vec3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const cross = (p: Vec3, q: Vec3): Vec3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];

/** The axis of a member with rigid ends: where its flexible part begins and ends, m from node I along it. */
export interface RigidEnds { from: number; to: number; between: number; ex: Vec3; armI: Vec3; armJ: Vec3 }

export function rigidEndsOf(model: Ends, member: Member): RigidEnds | null {
  if (!member.offset) return null;
  const i = model.nodes.get(member.nodeI), j = model.nodes.get(member.nodeJ), frame = memberFrame3D(model as never, member);
  if (!i || !j || !frame?.armI || !frame.armJ) return null;
  const chord: Vec3 = [j.x - i.x, j.y - i.y, (j.z ?? 0) - (i.z ?? 0)], between = Math.hypot(...chord);
  if (!(between > 0)) return null;
  const start = dot(frame.armI, chord) / between, end = dot(frame.armJ, chord) / between;
  if (Math.abs(start) < NEAR && Math.abs(end) < NEAR) return null;
  return { from: start, to: start + frame.ax.L, between, ex: frame.ax.ex, armI: frame.armI, armJ: frame.armJ };
}

const pointFrom = (r: RigidEnds, side: 'i' | 'j') => (s: number): Vec3 =>
  side === 'i' ? plus(r.armI, r.ex, s - r.from) : plus(r.armJ, r.ex, s - r.to);

const snapped = (r: RigidEnds, s: number): number => (Math.abs(s - r.from) < SNAP ? r.from : Math.abs(s - r.to) < SNAP ? r.to : s);

/** A line load of `gI` at `from` to `gJ` at `to`, m from node I: its part on the member and what its nodes take. */
export function splitLine(r: RigidEnds, from: number, to: number, gI: Vec3, gJ: Vec3): { part: LinePart | null; i: NodeAction | null; j: NodeAction | null } {
  const a = snapped(r, from), b = snapped(r, to);
  const at = (s: number) => (b > a ? (s - a) / (b - a) : 0);
  const inside = Math.min(b, r.to) - Math.max(a, r.from) > NEAR;
  const [lo, hi] = inside ? [Math.max(a, r.from), Math.min(b, r.to)] : a < r.from ? [b, b] : [a, a];
  const action = (s0: number, s1: number, side: 'i' | 'j'): NodeAction | null => {
    if (s1 - s0 <= 0) return null;
    const g = (s: number) => plus(gI, plus(gJ, gI, -1), at(s)), mid = (s0 + s1) / 2, h = s1 - s0, from = pointFrom(r, side);
    const moment = (s: number) => cross(from(s), g(s));
    return {
      f: plus([0, 0, 0], plus(g(s0), g(s1)), h / 2),
      m: plus([0, 0, 0], plus(plus(moment(s0), moment(mid), 4), moment(s1)), h / 6),
    };
  };
  return {
    part: inside ? { a: lo - r.from, b: hi - r.from, t0: at(lo), t1: at(hi) } : null,
    i: action(a, lo, 'i'), j: action(hi, b, 'j'),
  };
}

/** A load at `a`, m from node I: its place on the member, or what its node takes. */
export function splitPoint(r: RigidEnds, at: number, F: Vec3, M: Vec3): { a: number } | { side: 'i' | 'j'; action: NodeAction } {
  const a = snapped(r, at);
  if (a >= r.from && a <= r.to) return { a: a - r.from };
  const side = a < r.from ? 'i' : 'j';
  return { side, action: { f: F, m: plus(M, cross(pointFrom(r, side)(a), F)) } };
}

/** A force at a member's end, seen from its node: the member may run beside it, and the force comes with its moment about the node. */
export function forceAtEnd(model: Ends, member: Member, end: 'i' | 'j', F: Vec3): NodeAction {
  const frame = member.offset ? memberFrame3D(model as never, member) : null, arm = end === 'i' ? frame?.armI : frame?.armJ;
  const i = model.nodes.get(member.nodeI), j = model.nodes.get(member.nodeJ);
  if (!arm || !i || !j) return { f: F, m: [0, 0, 0] };
  const chord: Vec3 = [j.x - i.x, j.y - i.y, (j.z ?? 0) - (i.z ?? 0)], along = dot(arm, chord) / dot(chord, chord);
  return { f: F, m: cross(plus(arm, chord, -along), F) };
}

/** The loads a model takes for one given by its distances between nodes: itself on any member without rigid ends. */
export function loadsFromNodes(model: Ends & { elements: ReadonlyMap<number, unknown> }, load: Load, leftHand: boolean): Load[] {
  if (load.type !== 'distributed3d' && load.type !== 'pointOnElement3d') return [load];
  const member = model.elements.get(load.data.elementId) as Member | undefined, r = member && rigidEndsOf(model, member);
  if (!member || !r) return [load];
  const axes = memberFrame3D(model as never, member)!.ax, { caseId, fromDef, generatedBy } = load.data as { caseId?: number; fromDef?: number; generatedBy?: string };
  const atNode = (side: 'i' | 'j', q: NodeAction | null): Load[] => (!q || [...q.f, ...q.m].every((v) => Math.abs(v) < 1e-12) ? [] : [{
    type: 'nodal3d', data: {
      id: 0, nodeId: side === 'i' ? member.nodeI : member.nodeJ, fx: q.f[0], fy: q.f[1], fz: q.f[2], mx: q.m[0], my: q.m[1], mz: q.m[2], carrier: load.data.elementId,
      ...(caseId !== undefined ? { caseId } : {}), ...(fromDef !== undefined ? { fromDef } : {}), ...(generatedBy !== undefined ? { generatedBy } : {}),
    },
  } as Load]);
  if (load.type === 'pointOnElement3d') {
    const { F, M } = pointGlobal(load.data as PointLoad3DLike, axes, leftHand), at = splitPoint(r, load.data.a, F, M);
    return 'a' in at ? [{ ...load, data: { ...load.data, a: at.a } }] : atNode(at.side, at.action);
  }
  const d = load.data, a = d.a ?? 0, b = d.b ?? r.between;
  const { gI, gJ } = distributedGlobalEnds(d as DistributedLoad3DLike, axes, leftHand), { part, i, j } = splitLine(r, a, b, gI, gJ);
  const on: Load[] = [];
  if (part) {
    const q = (p: number | undefined, e: number | undefined, t: number) => (p ?? 0) + ((e ?? 0) - (p ?? 0)) * t, { a: _a, b: _b, ...rest } = d;
    on.push({ ...load, data: {
      ...rest, ...(d.qXI !== undefined || d.qXJ !== undefined ? { qXI: q(d.qXI, d.qXJ, part.t0), qXJ: q(d.qXI, d.qXJ, part.t1) } : {}),
      qYI: q(d.qYI, d.qYJ, part.t0), qYJ: q(d.qYI, d.qYJ, part.t1), qZI: q(d.qZI, d.qZJ, part.t0), qZJ: q(d.qZI, d.qZJ, part.t1),
      ...(part.a > NEAR ? { a: part.a } : {}), ...(part.b < r.to - r.from - NEAR ? { b: part.b } : {}),
    } });
  }
  return [...on, ...atNode('i', i), ...atNode('j', j)];
}
