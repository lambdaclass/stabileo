import { computeLocalAxes3D, memberRoll } from '../engine/local-axes-3d';
import { memberOffsetAt } from '../engine/member-offsets';
import { drawingGeometry } from '../section/drawing';
import { memberSectionAt, type VariableMemberLike } from '../section/variable';
import type { Section } from '../store/model.svelte';
import type { MemberOffset, MemberSeat } from './element-3d-metadata';

type V3 = [number, number, number];
type Point = { x: number; y: number; z?: number };

export interface SeatMember extends VariableMemberLike {
  id: number; nodeI: number; nodeJ: number; rollAngle?: number;
  localYx?: number; localYy?: number; localYz?: number;
  offset?: MemberOffset; seat?: MemberSeat;
}

export interface SeatModel {
  nodes: ReadonlyMap<number, Point>;
  elements: ReadonlyMap<number, SeatMember>;
  sections: ReadonlyMap<number, Section>;
}

/** A member crosses another when the angle between them is over this; closer than that it runs on along it. */
const CROSSES = Math.sin(15 * Math.PI / 180);
/** A member carries the seated one when their common plane looks within 60° of the side it sits on. */
const FACES = 0.5;

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const plus = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** How far a section goes from its centroid along (y, z), a unit vector in its own axes, m. Null when nothing says its size. */
export function sectionReach(sec: Section | undefined, y: number, z: number): number | null {
  if (!sec) return null;
  if (sec.canonical?.kind === 'geometry-backed') {
    let reach = -Infinity;
    for (const ring of drawingGeometry(sec.canonical).solids) for (const [vy, vz] of ring) reach = Math.max(reach, vy * y + vz * z);
    if (Number.isFinite(reach)) return reach;
  }
  return sec.b && sec.h ? (sec.b * Math.abs(y) + sec.h * Math.abs(z)) / 2 : null;
}

function axesOf(m: SeatMember, model: SeatModel) {
  const a = model.nodes.get(m.nodeI), b = model.nodes.get(m.nodeJ);
  if (!a || !b || Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)) < 1e-9) return null;
  const y = m.localYx !== undefined && m.localYy !== undefined && m.localYz !== undefined ? { x: m.localYx, y: m.localYy, z: m.localYz } : undefined;
  return computeLocalAxes3D({ id: 0, x: a.x, y: a.y, z: a.z ?? 0 }, { id: 0, x: b.x, y: b.y, z: b.z ?? 0 }, y, memberRoll(m, model.sections));
}

const reachAlong = (m: SeatMember, at: number, n: V3, model: SeatModel): number | null => {
  const axes = axesOf(m, model);
  return axes && sectionReach(memberSectionAt(model.sections, m, m.nodeI === at ? 0 : 1), dot(n, axes.ey), dot(n, axes.ez));
};

/** The shortest step that clears every plane `n·o ≥ d`, all of them along one line: from one plane, or from where two meet. */
function clearing(planes: ReadonlyArray<{ n: V3; d: number }>): V3 | null {
  let best: V3 | null = null;
  const offer = (o: V3) => {
    if (planes.every((p) => dot(p.n, o) >= p.d - 1e-9) && (!best || dot(o, o) < dot(best, best) - 1e-15)) best = o;
  };
  planes.forEach((a, i) => {
    offer(scale(a.n, a.d));
    for (const b of planes.slice(i + 1)) {
      const c = dot(a.n, b.n), det = 1 - c * c;
      if (det > 1e-6) offer(plus(scale(a.n, (a.d - c * b.d) / det), scale(b.n, (b.d - c * a.d) / det)));
    }
  });
  return best;
}

/** The members that carry `m` at a node: what it crosses there, in a plane that looks to the side it sits on. */
export function seatSupports(m: SeatMember, at: number, model: SeatModel, atNode: readonly SeatMember[]): Array<{ member: SeatMember; n: V3 }> {
  const own = axesOf(m, model);
  if (!own || !m.seat) return [];
  const size = Math.hypot(...m.seat.toward);
  if (!(size > 0)) return [];
  const toward = scale(m.seat.toward, 1 / size);
  return atNode.flatMap((other) => {
    if (other.id === m.id || other.seat || (other.nodeI !== at && other.nodeJ !== at) || (other.type && other.type !== 'frame')) return [];
    const axes = axesOf(other, model);
    if (!axes) return [];
    const normal = cross(own.ex, axes.ex), sine = Math.hypot(...normal);
    if (sine < CROSSES) return [];
    const facing = dot(normal, toward) / sine;
    return Math.abs(facing) < FACES ? [] : [{ member: other, n: scale(normal, Math.sign(facing) / sine) }];
  });
}

/** Where the axis of a run of seated members goes at a node, from it, m. Null where nothing carries them or a size is missing. */
function seatedAt(run: readonly SeatMember[], at: number, model: SeatModel, atNode: readonly SeatMember[]): V3 | null {
  const planes = run.flatMap((m) => seatSupports(m, at, model, atNode).flatMap(({ member, n }) => {
    const below = reachAlong(member, at, n, model), above = reachAlong(m, at, scale(n, -1), model);
    const axis = memberOffsetAt(member, at, model.nodes, model.sections);
    return below === null || above === null ? [] : [{ n, d: dot(n, [axis.x, axis.y, axis.z]) + below + above }];
  }));
  return planes.length ? clearing(planes) : null;
}

const byNode = (elements: Iterable<SeatMember>): Map<number, SeatMember[]> => {
  const at = new Map<number, SeatMember[]>();
  for (const e of elements) for (const n of new Set([e.nodeI, e.nodeJ])) at.set(n, [...(at.get(n) ?? []), e]);
  return at;
};

/** A seated member and the ones that carry on along it from its ends, as the nodes it passes in order. */
function runOf(start: SeatMember, at: ReadonlyMap<number, SeatMember[]>, model: SeatModel): { nodes: number[]; members: SeatMember[] } {
  const members = [start], nodes = [start.nodeI, start.nodeJ], taken = new Set([start.id]);
  for (const end of ['last', 'first'] as const) for (;;) {
    const node = end === 'last' ? nodes[nodes.length - 1]! : nodes[0]!, from = end === 'last' ? members[members.length - 1]! : members[0]!;
    const ax = axesOf(from, model);
    const next = ax && (at.get(node) ?? []).find((m) => {
      if (!m.seat || taken.has(m.id)) return false;
      const other = axesOf(m, model), runs = other && Math.hypot(...cross(ax.ex, other.ex)) < CROSSES;
      return !!runs && dot(ax.ex, other.ex) * ((m.nodeI === node) === (from.nodeJ === node) ? 1 : -1) > 0;
    });
    if (!next) break;
    taken.add(next.id);
    const far = next.nodeI === node ? next.nodeJ : next.nodeI;
    if (nodes.includes(far)) break;
    if (end === 'last') { members.push(next); nodes.push(far); } else { members.unshift(next); nodes.unshift(far); }
  }
  return { nodes, members };
}

/**
 * The offset every seated member takes from the sections it touches. A node where nothing carries it
 * lies on the line between the seats at either side, or on with the last one past them.
 */
export function seatOffsets(model: SeatModel): Map<number, MemberOffset | null> {
  const out = new Map<number, MemberOffset | null>(), at = byNode(model.elements.values());
  for (const start of model.elements.values()) {
    if (!start.seat || out.has(start.id)) continue;
    const { nodes, members } = runOf(start, at, model);
    const along = [0];
    nodes.slice(1).forEach((n, i) => {
      const a = model.nodes.get(nodes[i]!), b = model.nodes.get(n);
      along.push(along[i]! + (a && b ? Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)) : 0));
    });
    const seats = nodes.map((n) => seatedAt(members.filter((m) => m.nodeI === n || m.nodeJ === n), n, model, at.get(n) ?? []));
    const offset = (k: number): V3 | null => {
      if (seats[k]) return seats[k]!;
      let a = k, b = k;
      while (a >= 0 && !seats[a]) a--;
      while (b < seats.length && !seats[b]) b++;
      const before = seats[a], after = seats[b];
      if (!before || !after) return before ?? after ?? null;
      const t = (along[k]! - along[a]!) / (along[b]! - along[a]!);
      return plus(scale(before, 1 - t), scale(after, t));
    };
    for (const m of members) {
      const i = offset(nodes.indexOf(m.nodeI)), j = offset(nodes.indexOf(m.nodeJ));
      const vec = (v: V3) => ({ x: v[0], y: v[1], z: v[2] });
      out.set(m.id, i && j ? { frame: 'global', i: vec(i), j: vec(j) } : null);
    }
  }
  return out;
}
