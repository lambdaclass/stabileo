import { AiActionError } from '../limits';
import type { Json } from '../snapshot-json';
import { forcesOf, loadMeta, dropLoads, nodalForce, NodeForces } from './member-forces';
import type { Replaced } from './replace';
import { append, bearings, type Data, entries, idOf, type LoadEntry, loadsOf, minus, nextIn, nodeMap, type P3, size } from './snap';
import { cutMember, SNAP_M } from './split';

const PLUMB = 0.99;
const TIE = (e: Data) => e.type === 'truss' || e.behaviour !== undefined;

interface Beam { sectionId: number; materialId: number }
export interface Whole { made: number[]; ties: number }

/** What only the section a member had could say of it. */
const OF_ITS_SECTION = ['variableSection', 'tensionConnection', 'angleCompression', 'steelLoadHeight', 'steelSlenderness', 'coldFormed', 'composite', 'bracing', 'unbracedLength', 'kStrong', 'kWeak', 'releaseI', 'releaseJ', 'jointI', 'jointJ', 'semiRigid', 'stiffness', 'behaviour'] as const;
export function makeBeam(row: Data, { sectionId, materialId }: Beam): void {
  for (const k of OF_ITS_SECTION) delete row[k];
  Object.assign(row, { type: 'frame', sectionId, materialId });
}

/**
 * One solid-web beam in the place of a whole truss: the chord the roof or the floor bears on stays, member by member and
 * load by load, as the beam, and the rest goes. The columns under the truss reach up to it, and what hung from the nodes
 * taken out hangs from the beam above.
 */
export function replaceTruss(snap: Json, ids: readonly number[], beam: Beam, how: { space: boolean; leftHand: boolean }, out: Replaced & { ties: number }): number[] {
  const up = how.space ? 2 : 1, at = nodeMap(snap), own = new Set(ids), rows = new Map(entries(snap, 'elements'));
  const rise = (e: Data) => { const d = minus(at.get(idOf(e.nodeJ))!, at.get(idOf(e.nodeI))!); return Math.abs(d[up]!) / (size(d) || 1); };
  const along = planAxis(ids.flatMap((id) => [at.get(idOf(rows.get(id)!.nodeI))!, at.get(idOf(rows.get(id)!.nodeJ))!]), how.space);
  const outside = new Map<number, Array<[number, Data]>>();
  for (const [id, e] of rows) if (!own.has(id)) for (const n of [idOf(e.nodeI), idOf(e.nodeJ)]) (outside.get(n) ?? outside.set(n, []).get(n)!).push([id, e]);

  const chord = bearingChord(ids, rows, at, outside, along, up, rise);
  const kept = new Set(chord), nodesOf = (list: Iterable<number>) => new Set([...list].flatMap((id) => [idOf(rows.get(id)!.nodeI), idOf(rows.get(id)!.nodeJ)]));
  const onBeam = nodesOf(chord), taken = [...nodesOf(ids)].filter((n) => !onBeam.has(n)), rests = bearings(snap, how.space);
  /** The beam's node over or under a point, cut there when it has none. */
  const over = (p: P3): number => {
    const now = nodeMap(snap), s = along(p), members = new Map(entries(snap, 'elements'));
    let best: { n: number; d: number } | null = null;
    for (const n of onBeam) { const d = Math.abs(along(now.get(n)!) - s); if (d <= SNAP_M && (!best || d < best.d)) best = { n, d }; }
    if (best) return best.n;
    for (const id of kept) {
      const e = members.get(id)!, a = along(now.get(idOf(e.nodeI))!), b = along(now.get(idOf(e.nodeJ))!);
      if ((s - a) * (s - b) >= 0) continue;
      const { node, piece } = cutMember(snap, id, (s - a) / (b - a), how.space);
      kept.add(piece);
      onBeam.add(node);
      return node;
    }
    return [...onBeam].reduce((x, n) => (Math.abs(along(now.get(n)!) - s) < Math.abs(along(now.get(x)!) - s) ? n : x));
  };

  const stays = new Set<number>(), moved = new Map<number, number>(), posts = new Set<number>(), ties = new Set<number>();
  for (const n of taken) {
    const here = outside.get(n) ?? [], p = at.get(n)!;
    const column = here.find(([, e]) => !TIE(e) && rise(e) > PLUMB && other(e, n, at)[up]! < p[up]!);
    if (column) {
      const climb = postsUp(n, ids, rows, at, onBeam, up, rise), as = { sectionId: idOf(column[1].sectionId), materialId: idOf(column[1].materialId) };
      stays.add(n);
      if (climb) for (const id of climb) { posts.add(id); makeBeam(rows.get(id)!, as); for (const k of nodesOf([id])) stays.add(k); }
      else { const id = nextIn(snap, 'elements'), head = over(p); append(snap, 'elements', [id, { id, type: 'frame', nodeI: n, nodeJ: head, ...as }]); }
      continue;
    }
    const hung = here.filter(([, e]) => !TIE(e));
    if (hung.length) throw new AiActionError(`member${hung.length > 1 ? 's' : ''} ${hung.map(([id]) => id).join(', ')} hang${hung.length > 1 ? '' : 's'} from the truss at node ${n}, which a solid-web beam does not have; first take ${hung.length > 1 ? 'them' : 'it'} out or join ${hung.length > 1 ? 'them' : 'it'} to the other chord, in the same edit`);
    for (const [id] of here) ties.add(id);
    moved.set(n, -1);
  }
  for (const n of moved.keys()) if (rests.has(n) || loadsOf(snap).some((l) => idOf(l.data.nodeId) === n)) moved.set(n, over(at.get(n)!));

  carry(snap, new Set(ids.filter((id) => !kept.has(id) && !posts.has(id))), rows, at, moved, over, how, out);
  supportsUp(snap, moved, rests, out);
  const gone = new Set([...ids.filter((id) => !kept.has(id) && !posts.has(id)), ...ties]);
  snap.elements = entries(snap, 'elements').filter(([id]) => !gone.has(id));
  const now = new Map(entries(snap, 'elements'));
  for (const id of kept) makeBeam(now.get(id)!, beam);
  out.ties += ties.size;
  return [...kept];
}

const other = (e: Data, n: number, at: ReadonlyMap<number, P3>): P3 => at.get(idOf(e.nodeI) === n ? idOf(e.nodeJ) : idOf(e.nodeI))!;

/** The distance along a truss in plan. */
function planAxis(points: readonly P3[], space: boolean): (p: P3) => number {
  if (!space) return (p) => p[0];
  let best: [P3, P3, number] = [points[0]!, points[0]!, 0];
  for (const p of points) { const d = Math.hypot(p[0] - points[0]![0], p[1] - points[0]![1]); if (d > best[2]) best = [points[0]!, p, d]; }
  const [o, q, L] = best, u = [(q[0] - o[0]) / L, (q[1] - o[1]) / L] as const;
  return (p) => (p[0] - o[0]) * u[0] + (p[1] - o[1]) * u[1];
}

/** The chord something bears on, the top one unless a floor hangs on the bottom: the members with none of the truss beyond them. */
function bearingChord(ids: readonly number[], rows: ReadonlyMap<number, Data>, at: ReadonlyMap<number, P3>, outside: ReadonlyMap<number, ReadonlyArray<[number, Data]>>, along: (p: P3) => number, up: number, rise: (e: Data) => number): number[] {
  const bars = ids.filter((id) => rise(rows.get(id)!) <= PLUMB).map((id) => {
    const e = rows.get(id)!, a = at.get(idOf(e.nodeI))!, b = at.get(idOf(e.nodeJ))!, [p, q] = along(a) <= along(b) ? [a, b] : [b, a];
    return { id, e, s0: along(p), s1: along(q), z0: p[up]!, z1: q[up]! };
  });
  const height = (b: (typeof bars)[number], s: number) => b.z0 + (b.z1 - b.z0) * ((s - b.s0) / (b.s1 - b.s0));
  const outermost = (sense: 1 | -1) => bars.filter((b) => {
    const s = (b.s0 + b.s1) / 2, z = height(b, s);
    return !bars.some((o) => o !== b && o.s0 < s - 1e-6 && o.s1 > s + 1e-6 && sense * (height(o, s) - z) > 1e-6);
  });
  const borne = (list: typeof bars) => new Set(list.flatMap(({ e }) => [idOf(e.nodeI), idOf(e.nodeJ)]).flatMap((n) => (outside.get(n) ?? []).filter(([, e]) => !TIE(e) && rise(e) <= PLUMB).map(([id]) => id))).size;
  const top = outermost(1), bottom = outermost(-1);
  return (borne(bottom) > borne(top) ? bottom : top).map((b) => b.id);
}

/** The posts of the truss from a node up to its beam, or null when none stands there. */
function postsUp(n: number, ids: readonly number[], rows: ReadonlyMap<number, Data>, at: ReadonlyMap<number, P3>, beam: ReadonlySet<number>, up: number, rise: (e: Data) => number): number[] | null {
  const got: number[] = [];
  for (let node = n; !beam.has(node);) {
    const next = ids.find((id) => { const e = rows.get(id)!; return !got.includes(id) && (idOf(e.nodeI) === node || idOf(e.nodeJ) === node) && rise(e) > PLUMB && other(e, node, at)[up]! > at.get(node)![up]!; });
    if (next === undefined) return null;
    got.push(next);
    const e = rows.get(next)!;
    node = idOf(e.nodeI) === node ? idOf(e.nodeJ) : idOf(e.nodeI);
  }
  return got;
}

/** The loads on what goes, on the beam at the same place along it: a member's by its two ends, as a truss takes them. */
function carry(snap: Json, gone: ReadonlySet<number>, rows: ReadonlyMap<number, Data>, at: ReadonlyMap<number, P3>, moved: ReadonlyMap<number, number>, over: (p: P3) => number, how: { space: boolean; leftHand: boolean }, out: Replaced): void {
  const forces = new NodeForces(), dropped = new Set<LoadEntry>();
  const put = (n: number, meta: Data, F: [number, number, number], M: [number, number, number], share = 1) => forces.add(moved.has(n) ? (moved.get(n)! >= 0 ? moved.get(n)! : over(at.get(n)!)) : n, meta, F, M, share);
  for (const l of loadsOf(snap)) {
    const { data } = l;
    if (data.nodeId !== undefined && moved.has(idOf(data.nodeId))) {
      dropped.add(l);
      const { F, M } = nodalForce(l);
      put(idOf(data.nodeId), loadMeta(data), F, M);
      continue;
    }
    if (data.elementId === undefined || !gone.has(idOf(data.elementId))) continue;
    dropped.add(l);
    const e = rows.get(idOf(data.elementId))!, list = forcesOf(l, e, at, snap, how.leftHand);
    if (!list) { out.lostLoads++; continue; }
    const [i, j] = [idOf(e.nodeI), idOf(e.nodeJ)], L = size(minus(at.get(j)!, at.get(i)!));
    for (const { s, F, M } of list) { put(i, loadMeta(data), F, M, 1 - s / L); put(j, loadMeta(data), F, M, s / L); }
  }
  dropLoads(snap, dropped);
  forces.write(snap, how.space);
}

/** The supports the truss rested on, under the beam that takes its place. */
function supportsUp(snap: Json, moved: ReadonlyMap<number, number>, rests: ReadonlySet<number>, out: Replaced): void {
  const to = new Map([...moved].filter(([n]) => rests.has(n)));
  if (!to.size) return;
  const heads = new Set(to.values());
  snap.supports = entries(snap, 'supports').filter(([, s]) => {
    const n = idOf(s.nodeId);
    if (to.has(n)) { s.nodeId = to.get(n)!; return true; }
    return !heads.has(n);
  });
  out.movedNodes += to.size;
}
