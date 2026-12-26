import type { Json } from '../snapshot-json';
import { columnParts } from './columns';
import { bearings, type Data, entries, idOf, nodeMap, type P3 } from './snap';

const PLUMB = 0.99;
const LEVEL = 0.01;
/** A lattice shorter than this many times its depth is a braced panel, not a truss. */
const SPAN_TO_DEPTH = 3;

interface Member { id: number; e: Data; i: number; j: number; a: P3; b: P3; rise: number }
/** A lattice in one upright plane: its members, its nodes, and how close its web is. */
interface Lattice { ids: Set<number>; nodes: Set<number>; web: number }

/** `trusses` the roof trusses and lattice girders, member by member; `rafters` the sloped solid-web roof beams. */
export interface RoofParts { trusses: number[][]; rafters: Set<number> }

const round = (v: number) => Math.round(v * 100) / 100 + 0;

/** The upright planes of a model, each by the members that lie in it: an upright member is in every one through it. */
function planes(members: readonly Member[], space: boolean): Member[][] {
  if (!space) return [[...members]];
  const out = new Map<string, { list: Member[]; feet: Set<string> }>(), foot = (p: P3) => `${round(p[0])},${round(p[1])}`;
  for (const m of members) {
    if (m.rise > PLUMB) continue;
    let [dx, dy] = [m.b[0] - m.a[0], m.b[1] - m.a[1]];
    const L = Math.hypot(dx, dy);
    if (dx < -1e-9 * L || (Math.abs(dx) <= 1e-9 * L && dy < 0)) [dx, dy] = [-dx, -dy];
    const u = [dx / L, dy / L] as const, off = m.a[0] * -u[1] + m.a[1] * u[0], key = `${Math.round(Math.atan2(u[1], u[0]) * 1000)}|${round(off)}`;
    const p = out.get(key) ?? { list: [], feet: new Set<string>() };
    p.list.push(m);
    p.feet.add(foot(m.a)).add(foot(m.b));
    out.set(key, p);
  }
  const posts = members.filter((m) => m.rise > PLUMB);
  return [...out.values()].map(({ list, feet }) => [...list, ...posts.filter((m) => feet.has(foot(m.a)))]);
}

/** Members in a row with nothing else of the plane at the nodes between them: one side of a triangle. */
interface Side { p: number; q: number; of: Member[]; between: number[] }

function sides(plane: readonly Member[], through: (a: Member, b: Member, n: number) => boolean): Side[] {
  const at = new Map<number, Member[]>(), seen = new Set<number>(), out: Side[] = [];
  for (const m of plane) for (const n of [m.i, m.j]) (at.get(n) ?? at.set(n, []).get(n)!).push(m);
  const walk = (m: Member, n: number): { of: Member[]; between: number[]; end: number } => {
    const of: Member[] = [], between: number[] = [];
    for (let cur = m, node = n; ;) {
      const [x, y] = at.get(node)!, two = at.get(node)!.length === 2, o = two ? (x === cur ? y! : x!) : null;
      if (!o || seen.has(o.id) || !through(cur, o, node)) return { of, between, end: node };
      seen.add(o.id);
      of.push(o);
      between.push(node);
      node = o.i === node ? o.j : o.i;
      cur = o;
    }
  };
  for (const m of plane) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    const f = walk(m, m.j), b = walk(m, m.i);
    if (f.end !== b.end) out.push({ p: b.end, q: f.end, of: [m, ...f.of, ...b.of], between: [...f.between, ...b.between] });
  }
  return out;
}

const straight = (a: Member, b: Member): boolean => {
  const u = [0, 1, 2].map((k) => a.b[k]! - a.a[k]!), v = [0, 1, 2].map((k) => b.b[k]! - b.a[k]!);
  return Math.abs(u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!) >= 0.9998 * Math.hypot(...u) * Math.hypot(...v);
};
/** Where a point is in plan. */
const station = (up: number) => (p: P3): string => (up === 2 ? `${round(p[0])},${round(p[1])}` : `${round(p[0])}`);
/** Two bars that meet on their way across, as those of a cross do. */
const crossing = (here: readonly Member[]): boolean => here.length === 4 && here.every((m) => inclined(m) && here.some((o) => o !== m && straight(m, o)));
const inclined = (m: Member) => m.rise > LEVEL && m.rise <= PLUMB;

/** The lattices of one plane: triangles joined at their nodes, with what else runs between two of those nodes. */
function lattices(plane: readonly Member[], column: ReadonlySet<number>, up: number): Lattice[] {
  const over = new Set(plane.filter((m) => column.has(m.id)).flatMap((m) => [m.a, m.b]).map(station(up)));
  const steel = (s: Side) => !s.of.some((m) => column.has(m.id)), edges = sides(plane, (a, b) => column.has(a.id) === column.has(b.id) && straight(a, b));
  const near = new Map<number, Map<number, Side>>();
  const link = (p: number, q: number, s: Side) => (near.get(p) ?? near.set(p, new Map()).get(p)!).set(q, s);
  for (const s of edges) { link(s.p, s.q, s); link(s.q, s.p, s); }
  const root = new Map<number, number>();
  const find = (n: number): number => { let r = n; while (root.get(r) !== r) r = root.get(r)!; root.set(n, r); return r; };
  const join = (nodes: readonly number[]) => { for (const n of nodes) if (!root.has(n)) root.set(n, n); for (const n of nodes) root.set(find(n), find(nodes[0]!)); };
  for (const s of edges) {
    if (!steel(s)) continue;
    for (const [n, leg] of near.get(s.p)!) {
      const other = near.get(s.q)?.get(n);
      if (!other || ![s, leg, other].some((x) => x.of.some(inclined))) continue;
      for (const x of [s, leg, other]) if (steel(x)) join([x.p, x.q, ...x.between]);
      if (steel(leg) || steel(other)) join([s.p, s.q, n]);
    }
  }
  const within = (s: Side) => root.has(s.p) && root.has(s.q) && find(s.p) === find(s.q);
  for (const s of sides(plane.filter((m) => !column.has(m.id)), () => true)) if (within(s)) join([s.p, ...s.between]);

  const out = new Map<number, { list: Member[]; nodes: Set<number> }>();
  for (const m of plane) {
    if (column.has(m.id) || !root.has(m.i) || !root.has(m.j) || find(m.i) !== find(m.j)) continue;
    const l = out.get(find(m.i)) ?? { list: [], nodes: new Set<number>() };
    l.list.push(m);
    l.nodes.add(m.i).add(m.j);
    out.set(find(m.i), l);
  }
  return [...out.values()].flatMap(({ list, nodes }) => {
    const at = list.flatMap((m) => [m.a, m.b]), key = station(up);
    // Bracing between columns has all its panel points on them, and a truss has its own between them.
    if (![...nodes].some((n) => { const here = list.filter((m) => m.i === n || m.j === n); return !over.has(key(here[0]!.i === n ? here[0]!.a : here[0]!.b)) && !crossing(here); })) return [];
    const plan = 2 * Math.max(...at.map((p) => Math.hypot(p[0] - mid(at, 0), up === 2 ? p[1] - mid(at, 1) : 0)));
    const heights = new Map<string, number[]>();
    for (const p of at) (heights.get(key(p)) ?? heights.set(key(p), []).get(key(p))!).push(p[up]!);
    const deep = Math.max(...[...heights.values()].map((h) => Math.max(...h) - Math.min(...h)));
    return list.length >= 5 && plan >= SPAN_TO_DEPTH * deep ? [{ ids: new Set(list.map((m) => m.id)), nodes, web: list.filter(inclined).length / plan }] : [];
  });
}
const mid = (at: readonly P3[], k: number): number => { const v = at.map((p) => p[k]!); return (Math.max(...v) + Math.min(...v)) / 2; };

/**
 * The roof trusses of a model and its solid-web rafters, by their shape alone: a truss is a lattice in an upright plane,
 * and of two that cross at a post the one with the closer web, which the bracing between trusses is not.
 */
export function roofParts(snap: Json, space: boolean): RoofParts {
  const nodes = nodeMap(snap), up = space ? 2 : 1, column = columnParts(snap, space);
  const members = entries(snap, 'elements').flatMap(([id, e]): Member[] => {
    const i = idOf(e.nodeI), j = idOf(e.nodeJ), a = nodes.get(i), b = nodes.get(j);
    if (!a || !b || column.lacing.has(id)) return [];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    return L > 1e-9 ? [{ id, e, i, j, a, b, rise: Math.abs(b[up]! - a[up]!) / L }] : [];
  });
  const ground = bearings(snap, space), feet = new Set(members.filter((m) => column.all.has(m.id)).flatMap((m) => [m.i, m.j]).filter((n) => ground.has(n)));
  // The crosses of a braced wall make a lattice too, one that goes down to the feet of its columns.
  const found = planes(members, space).flatMap((p) => lattices(p, column.all, up)).filter((l) => ![...l.nodes].some((n) => feet.has(n)));
  const by = new Map<number, Lattice[]>();
  for (const l of found) for (const n of l.nodes) (by.get(n) ?? by.set(n, []).get(n)!).push(l);
  const beaten = (l: Lattice) => [...l.nodes].some((n) => by.get(n)!.some((o) => o !== l && o.web > l.web * 1.001));
  const trusses = found.filter((l) => !beaten(l)).map((l) => [...l.ids].sort((a, b) => a - b));
  const inTruss = new Set(trusses.flat());
  const rafters = new Set(members.filter((m) => !column.all.has(m.id) && !inTruss.has(m.id) && m.e.type !== 'truss' && !m.e.behaviour && m.rise > LEVEL && m.rise < 0.8).map((m) => m.id));
  return { trusses, rafters };
}
