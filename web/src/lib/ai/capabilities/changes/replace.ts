import { distributedGlobalEnds, memberFrame3D, type MemberAxes, trapezoidPieces } from '../../../engine/member-loads';
import { pointGlobal } from '../../../engine/member-point-loads';
import { AiActionError } from '../limits';
import type { Json } from '../snapshot-json';
import { append, along, type Data, dot, entries, idOf, loadsOf, minus, nextIn, nextLoad, nodeMap, type P3, SHELLS, size } from './snap';
import { follow, SNAP_M } from './split';

/** A cluster wider than this share of its length is not one bar. */
const SLENDER = 0.5;
const AXIS_SNAP = Math.cos((5 * Math.PI) / 180);
const SAME_WAY = Math.cos(Math.PI / 180);

export interface How { space: boolean; leftHand: boolean }
interface Cluster { members: Map<number, Data>; nodes: Set<number> }
export interface Replaced { made: number[]; lostLoads: number; fixedBases: number; movedNodes: number }

function clusters(snap: Json, ids: readonly number[]): Cluster[] {
  const wanted = new Set(ids), root = new Map<number, number>();
  const find = (n: number): number => { let r = n; while (root.get(r) !== r) r = root.get(r)!; root.set(n, r); return r; };
  const picked = entries(snap, 'elements').filter(([id]) => wanted.has(id));
  for (const [, e] of picked) {
    const i = idOf(e.nodeI), j = idOf(e.nodeJ);
    for (const n of [i, j]) if (!root.has(n)) root.set(n, n);
    root.set(find(i), find(j));
  }
  const out = new Map<number, Cluster>();
  for (const [id, e] of picked) {
    const r = find(idOf(e.nodeI)), c = out.get(r) ?? { members: new Map(), nodes: new Set() };
    c.members.set(id, e);
    c.nodes.add(idOf(e.nodeI)).add(idOf(e.nodeJ));
    out.set(r, c);
  }
  return [...out.values()];
}

/** The nodes something outside the cluster stands on: a member, a shell, a link or a load. Its supports are not among them. */
function outsideNodes(snap: Json, c: Cluster): Set<number> {
  const out = new Set<number>(), add = (n: number) => { if (c.nodes.has(n)) out.add(n); };
  for (const [id, e] of entries(snap, 'elements')) if (!c.members.has(id)) { add(idOf(e.nodeI)); add(idOf(e.nodeJ)); }
  for (const key of SHELLS) for (const [, s] of entries(snap, key)) for (const n of s.nodes as number[]) add(n);
  for (const [, k] of entries(snap, 'connectors')) { add(idOf(k.nodeI)); add(idOf(k.nodeJ)); }
  for (const k of (snap.constraints as Data[] | undefined) ?? []) for (const n of [k.masterNode, k.slaveNode, ...((k.slaveNodes as number[]) ?? []), ...((k.terms as Data[]) ?? []).map((t) => t.nodeId)]) add(idOf(n));
  for (const l of loadsOf(snap)) if (l.data.nodeId !== undefined) add(idOf(l.data.nodeId));
  return out;
}

const mean = (ps: readonly P3[]): P3 => [0, 1, 2].map((k) => ps.reduce((s, p) => s + p[k]!, 0) / ps.length) as P3;

/** The bar's direction: of those its members run in, the one with the most length and reach, which in a lattice is the chords'; plumb or level when nearly so. */
function direction(pts: readonly P3[], members: ReadonlyArray<readonly [P3, P3]>): P3 {
  const ways: Array<{ u: P3; length: number }> = [];
  for (const [a, b] of members) {
    const d = minus(b, a), L = size(d);
    if (L < 1e-9) continue;
    const u = d.map((x) => x / L) as P3, same = ways.find((w) => Math.abs(dot(w.u, u)) > SAME_WAY);
    if (same) same.length += L;
    else ways.push({ u, length: L });
  }
  const reach = (u: P3) => { const t = pts.map((p) => dot(p, u)); return Math.max(...t) - Math.min(...t); };
  const u = ways.map((w) => ({ u: w.u, score: w.length * reach(w.u) })).reduce((best, w) => (w.score > best.score ? w : best), { u: [0, 0, 1] as P3, score: 0 }).u;
  const axis = u.findIndex((c) => Math.abs(c) >= AXIS_SNAP);
  return axis >= 0 ? ([0, 1, 2].map((i) => (i === axis ? 1 : 0)) as P3) : u;
}

interface Station { t: number; node: number; from: number[] }

/** One bar in the place of each cluster of members, its nodes where something outside meets it. */
export function replaceMembers(snap: Json, ids: readonly number[], fields: { sectionId: number; materialId: number }, how: How): Replaced {
  const out: Replaced = { made: [], lostLoads: 0, fixedBases: 0, movedNodes: 0 };
  for (const c of clusters(snap, ids)) replaceCluster(snap, c, fields, how, out);
  return out;
}

function replaceCluster(snap: Json, c: Cluster, fields: { sectionId: number; materialId: number }, how: How, out: Replaced): void {
  const at = nodeMap(snap), ids = [...c.nodes].sort((a, b) => a - b), pts = ids.map((n) => at.get(n)!);
  const lines = [...c.members.values()].map((e) => [at.get(idOf(e.nodeI))!, at.get(idOf(e.nodeJ))!] as const);
  const u = direction(pts, lines);
  const outside = outsideNodes(snap, c);
  // The axis passes through what the rest of the structure holds on to, so nothing of it moves.
  const held = [...outside].map((n) => at.get(n)!);
  const o = mean(held.length ? held : pts);
  const t = (p: P3) => dot(minus(p, o), u);
  const off = (p: P3) => size(minus(p, along(o, u, t(p))));
  const ts = pts.map(t), t0 = Math.min(...ts), t1 = Math.max(...ts);
  const first = Math.min(...c.members.keys());
  if (t1 - t0 < SNAP_M || Math.max(...pts.map(off)) > SLENDER * (t1 - t0)) {
    throw new AiActionError(`the members to replace around member ${first} do not make one bar (${(t1 - t0).toFixed(2)} m long and ${(2 * Math.max(...pts.map(off))).toFixed(2)} m wide); pick the ones of one bar at a time`);
  }

  const supports = entries(snap, 'supports').filter(([, s]) => c.nodes.has(idOf(s.nodeId)));
  const marks = ids.filter((n) => outside.has(n) || supports.some(([, s]) => s.nodeId === n)).map((n) => ({ n, t: t(at.get(n)!), off: off(at.get(n)!) }));
  const stations: Station[] = [];
  const nearest = (x: number) => ids.reduce((best, n) => (Math.abs(t(at.get(n)!) - x) + off(at.get(n)!) < Math.abs(t(at.get(best)!) - x) + off(at.get(best)!) ? n : best));
  for (const x of [t0, t1]) if (!marks.some((m) => Math.abs(m.t - x) <= SNAP_M)) marks.push({ n: nearest(x), t: x, off: 0 });
  for (const m of marks.sort((a, b) => a.t - b.t || a.off - b.off)) {
    const last = stations.at(-1);
    if (last && m.t - last.t <= SNAP_M) {
      if (off(at.get(m.n)!) < off(at.get(last.node)!)) last.node = m.n;
      last.from.push(m.n);
    } else stations.push({ t: m.t, node: m.n, from: [m.n] });
  }
  if (stations.length < 2) throw new AiActionError(`the members to replace around member ${first} make a bar with one end only`);

  const now = new Map<number, number>();
  const rows = new Map(entries(snap, 'nodes'));
  for (const s of stations) {
    const p = along(o, u, s.t), d = rows.get(s.node)!;
    if (size(minus(at.get(s.node)!, p)) > 1e-6) { if (outside.has(s.node)) out.movedNodes++; Object.assign(d, { x: p[0], y: p[1], ...(how.space ? { z: p[2] } : {}) }); }
    for (const n of s.from) now.set(n, s.node);
  }
  const to = (n: unknown) => now.get(idOf(n)) ?? idOf(n);

  snap.elements = entries(snap, 'elements').filter(([id]) => !c.members.has(id));
  const made: Array<{ id: number; from: number; to: number }> = [];
  let next = nextIn(snap, 'elements');
  next = Math.max(next, Math.max(...c.members.keys()) + 1);
  for (let k = 0; k + 1 < stations.length; k++) {
    const id = next++;
    made.push({ id, from: stations[k]!.t, to: stations[k + 1]!.t });
    append(snap, 'elements', [id, { id, type: 'frame', nodeI: stations[k]!.node, nodeJ: stations[k + 1]!.node, ...fields }]);
    out.made.push(id);
  }
  out.lostLoads += redirect(snap, to);
  mergeSupports(snap, supports.map(([id]) => id), to, how.space, out);
  carryLoads(snap, c, { t, made }, at, how, out);
  for (const id of c.members.keys()) follow(snap, id, made.map((m) => m.id));
}

/** Everything that named a node of the cluster names the one that stands for it now; answers with the loads of the members that closed up. */
function redirect(snap: Json, to: (n: unknown) => number): number {
  const gone = new Set<number>(), seen = new Set<string>();
  snap.elements = entries(snap, 'elements').filter(([id, e]) => {
    const i = to(e.nodeI), j = to(e.nodeJ), was = i === e.nodeI && j === e.nodeJ;
    if (was) { seen.add(`${Math.min(i, j)}:${Math.max(i, j)}`); return true; }
    e.nodeI = i;
    e.nodeJ = j;
    const key = `${Math.min(i, j)}:${Math.max(i, j)}`;
    if (i === j || seen.has(key)) { gone.add(id); return false; }
    seen.add(key);
    return true;
  });
  for (const key of SHELLS) for (const [, s] of entries(snap, key)) s.nodes = (s.nodes as number[]).map(to);
  for (const [, k] of entries(snap, 'connectors')) { k.nodeI = to(k.nodeI); k.nodeJ = to(k.nodeJ); }
  for (const k of (snap.constraints as Data[] | undefined) ?? []) {
    for (const f of ['masterNode', 'slaveNode'] as const) if (k[f] !== undefined) k[f] = to(k[f]);
    if (Array.isArray(k.slaveNodes)) k.slaveNodes = [...new Set(k.slaveNodes.map(to))];
    if (Array.isArray(k.terms)) for (const x of k.terms as Data[]) x.nodeId = to(x.nodeId);
  }
  if (snap.loads !== undefined) snap.loads = loadsOf(snap).map((l) => (l.data.nodeId === undefined ? l : { ...l, data: { ...l.data, nodeId: to(l.data.nodeId) } }));
  for (const [, g] of entries(snap, 'groups')) { const m = g.members as Data | undefined; if (Array.isArray(m?.nodes)) m.nodes = [...new Set(m.nodes.map(to))]; }
  if (!gone.size) return 0;
  const all = loadsOf(snap), kept = all.filter((l) => !gone.has(idOf(l.data.elementId)));
  snap.loads = kept;
  return all.length - kept.length;
}

/** Supports side by side held the cluster against turning as a pair; the one bar in their place is fixed. */
function mergeSupports(snap: Json, ids: readonly number[], to: (n: unknown) => number, space: boolean, out: Replaced): void {
  const groups = new Map<number, Array<[number, Data]>>();
  for (const row of entries(snap, 'supports')) if (ids.includes(row[0])) { const n = to(row[1].nodeId); (groups.get(n) ?? groups.set(n, []).get(n)!).push(row); }
  const drop = new Set<number>();
  for (const [node, rows] of groups) {
    const [[keptId, kept], ...rest] = rows as [[number, Data], ...Array<[number, Data]>];
    kept.nodeId = node;
    for (const [id] of rest) drop.add(id);
    const fixed = space ? 'fixed3d' : 'fixed';
    if (!rest.length || kept.type === fixed) continue;
    for (const k of Object.keys(kept)) delete kept[k];
    Object.assign(kept, { id: keptId, nodeId: node, type: fixed });
    out.fixedBases++;
  }
  if (drop.size) snap.supports = entries(snap, 'supports').filter(([id]) => !drop.has(id));
}

interface Bar { t: (p: P3) => number; made: Array<{ id: number; from: number; to: number }> }

/** The loads of the members taken out, on the bar in their place at the same height, in global axes. */
function carryLoads(snap: Json, c: Cluster, bar: Bar, at: ReadonlyMap<number, P3>, how: How, out: Replaced): void {
  const own = loadsOf(snap).filter((l) => c.members.has(idOf(l.data.elementId)));
  if (!own.length) return;
  snap.loads = loadsOf(snap).filter((l) => !c.members.has(idOf(l.data.elementId)));
  const model = {
    nodes: new Map([...at].map(([id, p]) => [id, { id, x: p[0], y: p[1], z: p[2] }])),
    sections: new Map(entries(snap, 'sections')),
  } as never;
  let id = nextLoad(snap);
  const put = (type: string, elementId: number, data: Data) => { append(snap, 'loads', { type, data: { ...data, id: id++, elementId } }); };
  const point = (x: number, F: P3, M: P3 | null, meta: Data) => {
    const m = [...bar.made].reverse().find((k) => x >= k.from - 1e-6) ?? bar.made[0]!;
    put('pointOnElement3d', m.id, {
      ...meta, frame: 'global', a: Math.min(Math.max(0, x - m.from), m.to - m.from), px: F[0], py: F[1], pz: F[2], ...(M?.some((v) => v !== 0) ? { mx: M[0], my: M[1], mz: M[2] } : {}),
    });
  };
  for (const { type, data } of own) {
    const e = c.members.get(idOf(data.elementId))!;
    if (!how.space && (type === 'distributed' || type === 'pointOnElement')) { if (!inPlane(type, data, e, bar, at, put)) out.lostLoads++; continue; }
    const f = how.space ? memberFrame3D(model, e as never) : null;
    if (!f || (type !== 'distributed3d' && type !== 'pointOnElement3d')) { out.lostLoads++; continue; }
    const axes = { ex: f.ax.ex, ey: f.ax.ey, ez: f.ax.ez, L: f.ax.L } as MemberAxes;
    const ends = [bar.t(f.ni), bar.t(f.nj)] as const, pos = (x: number) => ends[0] + (ends[1] - ends[0]) * (x / axes.L);
    const { caseId, generatedBy } = data, meta: Data = { ...(caseId !== undefined ? { caseId } : {}), ...(generatedBy !== undefined ? { generatedBy } : {}) };
    if (type === 'pointOnElement3d') {
      const { F, M } = pointGlobal(data as never, axes, how.leftHand);
      point(pos(Number(data.a)), F, M, meta);
      continue;
    }
    const { gI, gJ, a, b } = distributedGlobalEnds(data as never, axes, how.leftHand);
    if (Math.abs(ends[1] - ends[0]) < AXIS_SNAP * axes.L) { for (const { force, s } of trapezoidPieces(gI, gJ, a, b)) point(pos(s), force, null, meta); continue; }
    const from = pos(a), to = pos(b), scale = axes.L / Math.abs(ends[1] - ends[0]);
    const value = (x: number): P3 => { const r = (x - from) / (to - from); return [0, 1, 2].map((k) => (gI[k]! + (gJ[k]! - gI[k]!) * r) * scale) as P3; };
    for (const m of bar.made) {
      const lo = Math.max(m.from, Math.min(from, to)), hi = Math.min(m.to, Math.max(from, to));
      if (hi - lo < 1e-6) continue;
      const i = value(lo), j = value(hi), whole = lo - m.from < 1e-6 && m.to - hi < 1e-6;
      put('distributed3d', m.id, {
        ...meta, frame: 'global', qYI: i[1], qYJ: j[1], qZI: i[2], qZJ: j[2], ...(i[0] || j[0] ? { qXI: i[0], qXJ: j[0] } : {}), ...(whole ? {} : { a: lo - m.from, b: hi - m.from }),
      });
    }
  }
}

/** A plane member's load, stated on its own axis, stands as it is on a bar that runs the same way. */
function inPlane(type: 'distributed' | 'pointOnElement', data: Data, e: Data, bar: Bar, at: ReadonlyMap<number, P3>, put: (type: string, elementId: number, data: Data) => void): boolean {
  const a = at.get(idOf(e.nodeI))!, b = at.get(idOf(e.nodeJ))!, L = size(minus(b, a)), start = bar.t(a);
  if (bar.t(b) - start < AXIS_SNAP * L) return false;
  const { id: _id, elementId: _on, ...own } = data;
  if (type === 'pointOnElement') {
    const x = start + Number(data.a), m = [...bar.made].reverse().find((k) => x >= k.from - 1e-6) ?? bar.made[0]!;
    put(type, m.id, { ...own, a: Math.min(Math.max(0, x - m.from), m.to - m.from) });
    return true;
  }
  const from = start + Number(data.a ?? 0), to = start + Number(data.b ?? L), qI = Number(data.qI), qJ = Number(data.qJ ?? data.qI);
  const q = (x: number) => qI + (qJ - qI) * ((x - from) / (to - from));
  for (const m of bar.made) {
    const lo = Math.max(m.from, from), hi = Math.min(m.to, to);
    if (hi - lo < 1e-6) continue;
    const { a: _a, b: _b, ...rest } = own, whole = lo - m.from < 1e-6 && m.to - hi < 1e-6;
    put(type, m.id, { ...rest, qI: q(lo), qJ: q(hi), ...(whole ? {} : { a: lo - m.from, b: hi - m.from }) });
  }
  return true;
}
