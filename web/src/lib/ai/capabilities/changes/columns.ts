import type { Json } from '../snapshot-json';
import { bearings, type Data, entries, idOf, nodeMap, type P3 } from './snap';

const PLUMB = 0.99;
const LEVEL = 0.01;
/** The chords of a latticed column stand closer than any two columns do. */
const LATTICE_WIDTH_M = 2;

/** `all` the members that are columns; of them, the `chords` and the `lacing` of the latticed ones. */
export interface ColumnParts { all: Set<number>; chords: Set<number>; lacing: Set<number>; latticed: number }

/**
 * The members that are columns: the vertical ones that go down to a support or stand on a beam, and
 * the lacing between two of them where at least one piece of it is inclined. A truss's posts are not:
 * they reach no support and meet its diagonals.
 */
export function columnParts(snap: Json, space: boolean): ColumnParts {
  const nodes = nodeMap(snap), up = space ? 2 : 1, members = entries(snap, 'elements');
  const span = (e: Data): { rise: number; plan: number } | null => {
    const a = nodes.get(idOf(e.nodeI)), b = nodes.get(idOf(e.nodeJ));
    if (!a || !b) return null;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, rise = Math.abs(b[up] - a[up]);
    return { rise: rise / L, plan: Math.sqrt(Math.max(0, L * L - rise * rise)) };
  };
  const vertical = new Map<number, Array<[id: number, other: number]>>(), slack = new Set<number>(), braced = new Set<number>();
  const push = (n: number, id: number, other: number) => (vertical.get(n) ?? vertical.set(n, []).get(n)!).push([id, other]);
  for (const [id, e] of members) {
    const s = span(e), i = idOf(e.nodeI), j = idOf(e.nodeJ);
    if (!s) continue;
    if (s.rise > PLUMB) { push(i, id, j); push(j, id, i); if (e.type === 'truss') slack.add(id); }
    else if (s.rise > LEVEL) braced.add(i).add(j);
  }
  const sectionOf = new Map(members.map(([id, e]) => [id, idOf(e.sectionId)]));
  interface Chain { nodes: Set<number>; ids: Set<number> }
  const follow = (foot: number, passes: (id: number) => boolean = () => true): Chain => {
    const chain: Chain = { nodes: new Set([foot]), ids: new Set() }, stack = [foot];
    while (stack.length) {
      for (const [id, other] of vertical.get(stack.pop()!) ?? []) {
        if (!passes(id)) continue;
        chain.ids.add(id);
        if (chain.nodes.has(other)) continue;
        chain.nodes.add(other);
        stack.push(other);
      }
    }
    return chain;
  };
  const ground = bearings(snap, space), feet = [...ground].filter((n) => vertical.has(n));
  const trussFeet = endsOfTrusses(feet, ground, nodes, members, up);
  for (const n of trussFeet) feet.splice(feet.indexOf(n), 1);
  const seen = new Set<number>(), standing: Chain[] = [], posts = new Set<number>();
  for (const foot of feet) if (!seen.has(foot)) for (const n of follow(foot).nodes) seen.add(n);
  for (const foot of [...trussFeet, ...vertical.keys()]) {
    if (seen.has(foot)) continue;
    const c = follow(foot);
    for (const n of c.nodes) seen.add(n);
    if ([...c.nodes].some((n) => braced.has(n) || trussFeet.has(n)) || [...c.ids].some((id) => slack.has(id))) for (const id of c.ids) posts.add(sectionOf.get(id)!);
    else standing.push(c);
  }
  // A truss's end post stands on the column's own line: it is told from the column by the section it shares with the posts inside the span.
  const chainOf = new Map<number, number>(), chains: Set<number>[] = [];
  const keep = (c: Chain) => { for (const n of c.nodes) chainOf.set(n, chains.length); chains.push(c.ids); };
  for (const foot of feet) {
    if (chainOf.has(foot)) continue;
    const own = new Set((vertical.get(foot) ?? []).map(([id]) => sectionOf.get(id)));
    keep(follow(foot, (id) => own.has(sectionOf.get(id)) || (!slack.has(id) && !posts.has(sectionOf.get(id)!))));
  }
  standing.forEach(keep);
  const all = new Set(chains.flatMap((ids) => [...ids])), between = new Map<string, { ids: number[]; pair: [number, number]; inclined: boolean }>();
  for (const [id, e] of members) {
    if (all.has(id)) continue;
    const a = chainOf.get(idOf(e.nodeI)), b = chainOf.get(idOf(e.nodeJ)), s = span(e);
    if (a === undefined || b === undefined || a === b || !s || s.plan > LATTICE_WIDTH_M) continue;
    const pair: [number, number] = a < b ? [a, b] : [b, a], row = between.get(pair.join()) ?? { ids: [], pair, inclined: false };
    row.ids.push(id);
    row.inclined ||= s.rise > LEVEL;
    between.set(pair.join(), row);
  }
  const chords = new Set<number>(), lacing = new Set<number>();
  let latticed = 0;
  for (const { ids, pair, inclined } of between.values()) {
    if (!inclined) continue;
    latticed++;
    for (const id of ids) { all.add(id); lacing.add(id); }
    for (const k of pair) for (const id of chains[k]!) chords.add(id);
  }
  return { all, chords, lacing, latticed };
}

/**
 * The supports a truss stands on by itself: its bottom chord goes from one to another through panel points that nothing
 * holds, its web on them, and no post of it is as tall as a column would be for that length.
 */
function endsOfTrusses(feet: readonly number[], ground: ReadonlySet<number>, nodes: ReadonlyMap<number, P3>, members: ReadonlyArray<[number, Data]>, up: number): Set<number> {
  const out = new Set<number>(), near = new Map<number, number[]>();
  for (const [, e] of members) { const i = idOf(e.nodeI), j = idOf(e.nodeJ); (near.get(i) ?? near.set(i, []).get(i)!).push(j); (near.get(j) ?? near.set(j, []).get(j)!).push(i); }
  const step = (a: number, b: number) => { const p = nodes.get(a)!, q = nodes.get(b)!, d = [q[0] - p[0], up === 2 ? q[1] - p[1] : 0] as const, plan = Math.hypot(...d); return { u: [d[0] / (plan || 1), d[1] / (plan || 1)] as const, plan, z: q[up]! - p[up]! }; };
  const tall = (n: number): number => { let top = 0; for (let at = n, next: number | undefined = n; next !== undefined;) { next = near.get(at)!.find((m) => { const s = step(at, m); return s.plan < 1e-3 && s.z > 0; }); if (next !== undefined) { top += step(at, next).z; at = next; } } return top; };
  for (const foot of feet) {
    for (const first of near.get(foot)!) {
      const { u, plan, z } = step(foot, first);
      if (plan < 1e-3 || Math.abs(z) > plan || ground.has(first)) continue;
      const ahead = (n: number) => near.get(n)!.map((m) => ({ m, ...step(n, m) })).filter((s) => s.plan > 1e-3 && s.u[0] * u[0] + s.u[1] * u[1] > 0.9999);
      let at = first, length = plan, points = 0, web = 0;
      const below = (n: number) => near.get(n)!.some((m) => { const s = step(n, m); return s.plan < 1e-3 && s.z < 0; });
      while (!below(at)) {
        points++;
        const on = ahead(at);
        if (on.length > 1 || near.get(at)!.length > 3) web++;
        const next = on.sort((a, b) => a.z / a.plan - b.z / b.plan)[0];
        if (!next || Math.abs(next.z) > next.plan) break;
        length += next.plan;
        at = next.m;
        if (ground.has(at)) break;
      }
      if (ground.has(at) && points >= 2 && web > 0 && length >= 3 * tall(foot)) { out.add(foot); break; }
    }
  }
  return out;
}
