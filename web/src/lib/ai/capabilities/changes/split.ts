import { pieceSegments } from '../../../engine/variable-members';
import { segmentFields, splitElementLoads } from '../../../model/edit/member-split';
import type { MemberShape } from '../../../section/built-shape';
import { sectionBetween } from '../../../section/taper';
import type { Element, Load } from '../../../store/model.svelte';
import { AiActionError } from '../limits';
import type { Json } from '../snapshot-json';
import { along, append, type Data, entries, idOf, type LoadEntry, loadsOf, minus, dot, nextIn, nextLoad, nodeMap, type P3, placeRow, SECTION_IS, size } from './snap';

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

/** The section of a member that varies where it is cut, which each piece then takes at that end; null for one the solve takes prismatic. */
function sectionAtCut(snap: Json, id: number, e: Data, t: number): { at: number; to: number } | null {
  const far = (e.variableSection as { sectionJ?: number } | undefined)?.sectionJ;
  if (far === undefined || e.type === 'truss' || e.behaviour) return null;
  const shape = (k: number) => { const { id: _id, canonical: _c, ...own } = entries(snap, 'sections').find(([i]) => i === k)?.[1] ?? {}; return own as unknown as MemberShape; };
  const between = sectionBetween(shape(idOf(e.sectionId)), shape(far), t);
  if (!between) throw new AiActionError(`the point falls on member ${id}, which varies between two rolled profiles and has no section there; give it plates first, with {"do": "set", "what": "member", "where": {"ids": [${id}]}, "data": {"taper": …}}`);
  return { at: placeRow(snap, 'sections', between as unknown as Data, SECTION_IS), to: far };
}

/** A member cut in two at a node, each piece with its own end's releases and its share of the loads; answers with the new piece, at its end J. */
function cut(snap: Json, id: number, e: Data, t: number, at: number): number {
  const varies = sectionAtCut(snap, id, e, t);
  const nodes = nodeMap(snap), a = nodes.get(idOf(e.nodeI))!, b = nodes.get(idOf(e.nodeJ))!, m = nodes.get(at)!;
  const L = size(minus(b, a)), lengths = [size(minus(m, a)), size(minus(b, m))], next = nextIn(snap, 'elements');
  const elem = e as unknown as Element, rows = entries(snap, 'elements');
  const first = { ...segmentFields(elem, 0, 2, 0, t, L), id, nodeI: elem.nodeI, nodeJ: at } as unknown as Data;
  const second = { ...segmentFields(elem, 1, 2, t, 1, L), id: next, nodeI: at, nodeJ: elem.nodeJ } as unknown as Data;
  if (e.releaseI === undefined && e.releaseJ === undefined) for (const s of [first, second]) { delete s.releaseI; delete s.releaseJ; }
  if (varies) {
    const whole = (e.variableSection as { segments?: number }).segments;
    const segments = (share: number) => ({ segments: whole === undefined ? pieceSegments(share) : Math.max(2, Math.ceil(whole * share - 1e-9)) });
    first.variableSection = { sectionJ: varies.at, ...segments(t) };
    Object.assign(second, { sectionId: varies.at, variableSection: { sectionJ: varies.to, ...segments(1 - t) } });
  }
  let load = nextLoad(snap);
  const own = loadsOf(snap).some((l) => idOf(l.data.elementId) === id);
  if (own) {
    const { kept, added } = splitElementLoads(loadsOf(snap) as unknown as Load[], id, [0, lengths[0]!, L], [id, next], () => load++, lengths, [a, b]);
    snap.loads = [...kept, ...added] as unknown as LoadEntry[];
  }
  snap.elements = [...rows.map(([k, d]) => [k, k === id ? first : d]), [next, second]];
  follow(snap, id, [id, next]);
  return next;
}

/** A member cut at `t` along it, from its end I: the node made there and the piece past it. */
export function cutMember(snap: Json, id: number, t: number, space: boolean): { node: number; piece: number } {
  const e = entries(snap, 'elements').find(([k]) => k === id)![1], nodes = nodeMap(snap);
  const a = nodes.get(idOf(e.nodeI))!, b = nodes.get(idOf(e.nodeJ))!, node = nextIn(snap, 'nodes');
  const p = along(a, minus(b, a), t);
  append(snap, 'nodes', [node, { id: node, x: p[0], y: p[1], ...(space ? { z: p[2] } : {}) }]);
  return { node, piece: cut(snap, id, e, t, node) };
}

/** A new member joined to the nodes it passes over, which a beam laid across columns bears on; answers with its pieces, in order. */
export function joinOver(snap: Json, id: number): number[] {
  const nodes = nodeMap(snap), e = entries(snap, 'elements').find(([k]) => k === id)![1];
  const a = nodes.get(idOf(e.nodeI))!, d = minus(nodes.get(idOf(e.nodeJ))!, a), L2 = dot(d, d), L = Math.sqrt(L2);
  const used = new Set(entries(snap, 'elements').flatMap(([, m]) => [idOf(m.nodeI), idOf(m.nodeJ)]));
  const over = [...nodes].filter(([n]) => n !== e.nodeI && n !== e.nodeJ && used.has(n))
    .map(([n, p]) => { const t = dot(minus(p, a), d) / L2; return { n, t, off: size(minus(p, along(a, d, t))) }; })
    .filter((x) => x.off <= ON_MEMBER_M && x.t * L > SNAP_M && (1 - x.t) * L > SNAP_M).sort((x, y) => x.t - y.t);
  const pieces = [id];
  let from = 0;
  for (const { n, t } of over) {
    const last = pieces.at(-1)!;
    pieces.push(cut(snap, last, entries(snap, 'elements').find(([k]) => k === last)![1], (t - from) / (1 - from), n));
    from = t;
  }
  return pieces;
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

