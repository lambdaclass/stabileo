import { segmentFields, splitElementLoads } from '../../../model/edit/member-split';
import type { Element, Load } from '../../../store/model.svelte';
import { AiActionError } from '../limits';
import type { Json } from '../snapshot-json';
import { append, type Data, entries, idOf, type LoadEntry, loadsOf, minus, dot, nextIn, nextLoad, nodeMap, type P3, size } from './snap';

/** How close a point must be to a node to be that node, and to a member to be on it, m. */
export const SNAP_M = 0.05;
const ON_MEMBER_M = 0.02;

/** What names a removed member names the ones in its place. */
export function follow(snap: Json, id: number, now: readonly number[]): void {
  const swap = (ids: unknown): unknown => (Array.isArray(ids) && ids.includes(id) ? [...new Set(ids.flatMap((x) => (x === id ? now : [x])))] : ids);
  for (const [, g] of entries(snap, 'groups')) {
    const members = g.members as Data | undefined;
    if (members?.elements) members.elements = swap(members.elements);
  }
  for (const r of (snap.deflectionLimits as { rules?: Array<{ scope: Data }> } | undefined)?.rules ?? []) if (r.scope.kind === 'members') r.scope.ids = swap(r.scope.ids);
  for (const r of (snap.analysis as { selfWeight?: Data[] } | undefined)?.selfWeight ?? []) if (r.elements) r.elements = swap(r.elements);
  for (const [, s] of entries(snap, 'supports')) if (s.dofLocalElementId === id && now[0] !== undefined) s.dofLocalElementId = now[0];
}

function memberThrough(snap: Json, nodes: ReadonlyMap<number, P3>, p: P3): { id: number; e: Data; t: number } | null {
  for (const [id, e] of entries(snap, 'elements')) {
    const a = nodes.get(idOf(e.nodeI)), b = nodes.get(idOf(e.nodeJ));
    if (!a || !b) continue;
    const d = minus(b, a), L2 = dot(d, d);
    if (L2 < 1e-12) continue;
    const t = dot(minus(p, a), d) / L2;
    if (t <= 1e-3 || t >= 1 - 1e-3) continue;
    if (size(minus([a[0] + t * d[0], a[1] + t * d[1], a[2] + t * d[2]], p)) <= ON_MEMBER_M) return { id, e, t };
  }
  return null;
}

/** A member cut in two at a node, each piece with its own end's releases and its share of the loads. */
function cut(snap: Json, id: number, e: Data, t: number, at: number): void {
  if (e.variableSection) throw new AiActionError(`the point falls on member ${id}, whose section varies along it; use one of its end nodes`);
  const nodes = nodeMap(snap), a = nodes.get(idOf(e.nodeI))!, b = nodes.get(idOf(e.nodeJ))!, m = nodes.get(at)!;
  const L = size(minus(b, a)), lengths = [size(minus(m, a)), size(minus(b, m))], next = nextIn(snap, 'elements');
  const elem = e as unknown as Element, rows = entries(snap, 'elements');
  const first = { ...segmentFields(elem, 0, 2, 0, t, L), id, nodeI: elem.nodeI, nodeJ: at } as unknown as Data;
  const second = { ...segmentFields(elem, 1, 2, t, 1, L), id: next, nodeI: at, nodeJ: elem.nodeJ } as unknown as Data;
  if (e.releaseI === undefined && e.releaseJ === undefined) for (const s of [first, second]) { delete s.releaseI; delete s.releaseJ; }
  let load = nextLoad(snap);
  const own = loadsOf(snap).some((l) => idOf(l.data.elementId) === id);
  if (own) {
    const { kept, added } = splitElementLoads(loadsOf(snap) as unknown as Load[], id, [0, lengths[0]!, L], [id, next], () => load++, lengths, [a, b]);
    snap.loads = [...kept, ...added] as unknown as LoadEntry[];
  }
  snap.elements = [...rows.map(([k, d]) => [k, k === id ? first : d]), [next, second]];
  follow(snap, id, [id, next]);
}

/** The node at a point: one there already, or a new one, which cuts the member it falls on. */
export function nodeAt(snap: Json, p: P3, space: boolean): number {
  const nodes = nodeMap(snap);
  let best: { id: number; d: number } | null = null;
  for (const [id, q] of nodes) { const d = size(minus(q, p)); if (d <= SNAP_M && (!best || d < best.d)) best = { id, d }; }
  if (best) return best.id;
  const through = memberThrough(snap, nodes, p), id = nextIn(snap, 'nodes');
  append(snap, 'nodes', [id, { id, x: p[0], y: p[1], ...(space ? { z: p[2] } : {}) }]);
  if (through) cut(snap, through.id, through.e, through.t, id);
  return id;
}

export function readPoint(v: unknown, at: string): P3 {
  if (!Array.isArray(v) || v.length < 2 || v.length > 3 || v.some((c) => typeof c !== 'number' || !Number.isFinite(c))) throw new AiActionError(`${at} must be [x, y] or [x, y, z] in metres`);
  return [v[0], v[1], v[2] ?? 0];
}

