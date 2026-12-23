/**
 * Edits that name members by what they are, not by id, so a model too large to send whole can still
 * be changed: members chosen by section, orientation and a box of coordinates, and new members given
 * by their end points, which land on the nodes there or cut the member they fall on.
 * Pure: works on the snapshot JSON.
 */
import { isPlainObject } from './actions';
import { AiActionError } from './limits';
import { type Json, asU64, at } from './snapshot-json';

type Entry = [number, Record<string, unknown>];
type P3 = [number, number, number];

export interface MemberFilter {
  ids?: number[];
  section?: string | number;
  orientation?: 'vertical' | 'horizontal' | 'inclined';
  type?: 'frame' | 'truss';
  x?: [number, number];
  y?: [number, number];
  z?: [number, number];
}

export interface MembersWhere { where: MemberFilter; section?: string | number; type?: 'frame' | 'truss'; remove?: boolean }
export interface AddMember { from: number[]; to: number[]; section?: string | number; type?: 'frame' | 'truss' }

/** How close a given point must be to a node to be that node, and to a member to cut it, m. */
const SNAP_M = 0.05;
const ON_MEMBER_M = 0.02;
const RANGE_TOL = 1e-3;

const entries = (snap: Json, key: string): Entry[] => (Array.isArray(snap[key]) ? (snap[key] as Entry[]) : ((snap[key] = []) as Entry[]));
const xyz = (d: Record<string, unknown>): P3 => [Number(d.x ?? 0), Number(d.y ?? 0), Number(d.z ?? 0)];
const norm = (s: string) => s.trim().toUpperCase().replace(/\s+/g, ' ');

function point(v: unknown, what: string): P3 {
  if (!Array.isArray(v) || v.length < 2 || v.length > 3 || v.some((c) => typeof c !== 'number' || !Number.isFinite(c))) {
    throw new AiActionError(`${what} must be [x, y] or [x, y, z] in metres`);
  }
  return [v[0], v[1], v[2] ?? 0];
}

/** The model's section with that name or id; a catalogue name not in the model is added, and its geometry filled from the catalogue. */
function sectionId(snap: Json, ref: string | number): number {
  const sections = entries(snap, 'sections');
  if (typeof ref === 'string' && /^\d+$/.test(ref.trim()) && sections.some(([id]) => id === Number(ref))) ref = Number(ref);
  if (typeof ref === 'number') {
    if (!sections.some(([id]) => id === ref)) throw new AiActionError(`section ${ref} not found`);
    return ref;
  }
  const hit = sections.find(([, d]) => typeof d.name === 'string' && norm(d.name) === norm(ref));
  if (hit) return hit[0];
  const id = Math.max(0, ...sections.map(([i]) => i)) + 1;
  sections.push([id, { id, name: ref.trim() }]);
  return id;
}

function orientation(a: P3, b: P3): MemberFilter['orientation'] {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
  const rise = Math.abs(b[2] - a[2]) / L;
  return rise > 0.99 ? 'vertical' : rise < 0.01 ? 'horizontal' : 'inclined';
}

export function matchMembers(snap: Json, where: MemberFilter): number[] {
  if (!isPlainObject(where)) throw new AiActionError('where must be an object');
  const f: MemberFilter = where;
  const nodes = new Map(entries(snap, 'nodes').map(([id, d]) => [id, xyz(d)]));
  const byId = typeof f.section === 'string' && /^\d+$/.test(f.section.trim()) ? Number(f.section) : f.section;
  const sid = byId === undefined ? undefined : typeof byId === 'number' ? byId
    : entries(snap, 'sections').find(([, d]) => typeof d.name === 'string' && norm(d.name) === norm(String(f.section)))?.[0] ?? -1;
  const inRange = (v: number, r?: [number, number]) => !r || (v >= Math.min(r[0], r[1]) - RANGE_TOL && v <= Math.max(r[0], r[1]) + RANGE_TOL);
  const ids = f.ids ? new Set(f.ids) : null;
  const out: number[] = [];
  for (const [id, e] of entries(snap, 'elements')) {
    if (ids && !ids.has(id)) continue;
    if (sid !== undefined && asU64(e.sectionId) !== sid) continue;
    if (f.type && e.type !== f.type) continue;
    const a = nodes.get(asU64(e.nodeI) ?? -1), b = nodes.get(asU64(e.nodeJ) ?? -1);
    if (!a || !b) continue;
    if (f.orientation && orientation(a, b) !== f.orientation) continue;
    if (![a, b].every((p) => inRange(p[0], f.x) && inRange(p[1], f.y) && inRange(p[2], f.z))) continue;
    out.push(id);
  }
  return out;
}

export function applyMembersWhere(snap: Json, ops: readonly MembersWhere[]): void {
  for (const op of ops) {
    if (!isPlainObject(op)) throw new AiActionError('members_where entries must be objects');
    const hit = matchMembers(snap, op.where);
    if (hit.length === 0) throw new AiActionError(`members_where matched no member: ${JSON.stringify(op.where)}; widen the filter or check the section name and coordinates against the model summary`);
    if (op.remove) {
      const gone = new Set(hit);
      snap.elements = entries(snap, 'elements').filter(([id]) => !gone.has(id));
      snap.loads = (Array.isArray(snap.loads) ? snap.loads : []).filter((l) => !gone.has(asU64(at(at(l, 'data'), 'elementId')) ?? -1));
      continue;
    }
    const sid = op.section === undefined ? undefined : sectionId(snap, op.section);
    const set = new Set(hit);
    snap.elements = entries(snap, 'elements').map(([id, e]) => (set.has(id) ? [id, { ...e, ...(sid !== undefined ? { sectionId: sid } : {}), ...(op.type ? { type: op.type } : {}) }] : [id, e]));
  }
}

/** A member's id and the share along it a point falls at, when the point is on it between its ends. */
function memberThrough(snap: Json, p: P3): { id: number; t: number } | null {
  const nodes = new Map(entries(snap, 'nodes').map(([id, d]) => [id, xyz(d)]));
  for (const [id, e] of entries(snap, 'elements')) {
    const a = nodes.get(asU64(e.nodeI) ?? -1), b = nodes.get(asU64(e.nodeJ) ?? -1);
    if (!a || !b) continue;
    const d: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const L2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
    if (L2 < 1e-12) continue;
    const t = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / L2;
    if (t <= 1e-3 || t >= 1 - 1e-3) continue;
    const q: P3 = [a[0] + t * d[0], a[1] + t * d[1], a[2] + t * d[2]];
    if (Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) <= ON_MEMBER_M) return { id, t };
  }
  return null;
}

/** A load along a whole member as its two pieces carry it, cut at `t`: each end value (`qI`/`qJ`, `qYI`/`qYJ`…) meets at the cut. */
function cutLoad(data: Record<string, unknown>, t: number): [Record<string, unknown>, Record<string, unknown>] {
  const near = { ...data }, far = { ...data };
  for (const key of Object.keys(data)) {
    if (!/^q.*I$/.test(key)) continue;
    const end = `${key.slice(0, -1)}J`, i = Number(data[key]), j = Number(data[end] ?? data[key]);
    near[end] = far[key] = i + (j - i) * t;
    far[end] = j;
  }
  return [near, far];
}

/** The node at a point: one already there, or a new one, cutting the member it falls on into two. */
function nodeAt(snap: Json, p: P3, space: boolean): number {
  const nodes = entries(snap, 'nodes');
  const near = nodes.find(([, d]) => { const q = xyz(d); return Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) <= SNAP_M; });
  if (near) return near[0];
  const id = Math.max(0, ...nodes.map(([i]) => i)) + 1;
  const through = memberThrough(snap, p);
  nodes.push([id, { id, x: p[0], y: p[1], ...(space ? { z: p[2] } : {}) }]);
  if (through) {
    const elements = entries(snap, 'elements');
    const k = elements.findIndex(([eid]) => eid === through.id);
    const [eid, e] = elements[k]!;
    const loads = (Array.isArray(snap.loads) ? snap.loads : []).filter((l) => asU64(at(at(l, 'data'), 'elementId')) === eid);
    const uniform = loads.every((l) => {
      const d = at(l, 'data') as Record<string, unknown>;
      return d.a === undefined && d.b === undefined && d.t === undefined && l && (l as { type?: string }).type?.startsWith('distributed');
    });
    if (!uniform) throw new AiActionError(`a new member's end falls on member ${eid}, which carries a point or partial load; end it at one of that member's nodes instead`);
    const nid = Math.max(0, ...elements.map(([i]) => i)) + 1;
    const { releaseI, releaseJ, ...rest } = e as Record<string, unknown>;
    elements[k] = [eid, { ...rest, ...(releaseI !== undefined ? { releaseI } : {}), nodeJ: id }];
    elements.push([nid, { ...rest, id: nid, nodeI: id, ...(releaseJ !== undefined ? { releaseJ } : {}) }]);
    const all = snap.loads as unknown[];
    let nextLoad = Math.max(0, ...all.map((l) => asU64(at(at(l, 'data'), 'id')) ?? 0)) + 1;
    for (const l of loads) {
      const [near, far] = cutLoad(at(l, 'data') as Record<string, unknown>, through.t);
      all[all.indexOf(l)] = { ...(l as object), data: near };
      all.push({ ...(l as object), data: { ...far, id: nextLoad++, elementId: nid } });
    }
  }
  return id;
}

export function applyAddMembers(snap: Json, ops: readonly AddMember[], space: boolean): number {
  const materials = entries(snap, 'materials');
  const material = materials[0]?.[0];
  let added = 0;
  for (const op of ops) {
    if (!isPlainObject(op)) throw new AiActionError('add_members entries must be objects');
    if (op.section === undefined) throw new AiActionError('add_members needs a section for each member: a catalogue name or a section of the model');
    if (material === undefined) throw new AiActionError('the model has no material to give the new members');
    const a = nodeAt(snap, point(op.from, 'add_members.from'), space);
    const b = nodeAt(snap, point(op.to, 'add_members.to'), space);
    if (a === b) throw new AiActionError('a new member starts and ends at the same node');
    const elements = entries(snap, 'elements');
    if (elements.some(([, e]) => (asU64(e.nodeI) === a && asU64(e.nodeJ) === b) || (asU64(e.nodeI) === b && asU64(e.nodeJ) === a))) continue;
    const id = Math.max(0, ...elements.map(([i]) => i)) + 1;
    elements.push([id, { id, type: op.type ?? 'frame', nodeI: a, nodeJ: b, sectionId: sectionId(snap, op.section), materialId: material }]);
    added++;
  }
  return added;
}
