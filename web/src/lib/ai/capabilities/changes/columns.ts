import type { Json } from '../snapshot-json';
import { bearings, type Data, entries, idOf, nodeMap } from './snap';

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
  const vertical = new Map<number, Array<[id: number, other: number]>>(), slack = new Set<number>(), braced = new Set<number>(), level = new Set<number>();
  const push = (n: number, id: number, other: number) => (vertical.get(n) ?? vertical.set(n, []).get(n)!).push([id, other]);
  for (const [id, e] of members) {
    const s = span(e), i = idOf(e.nodeI), j = idOf(e.nodeJ);
    if (!s) continue;
    if (s.rise > PLUMB) { push(i, id, j); push(j, id, i); if (e.type === 'truss') slack.add(id); }
    else (s.rise > LEVEL ? braced : level).add(i).add(j);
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
  const feet = [...bearings(snap, space)]
    // A truss that rests on its own support meets it with a pinned post, its chord and its web: nothing there is a column.
    .filter((n) => vertical.has(n) && !(vertical.get(n)!.every(([id]) => slack.has(id)) && level.has(n)));
  const seen = new Set<number>(), standing: Chain[] = [], posts = new Set<number>();
  for (const foot of feet) if (!seen.has(foot)) for (const n of follow(foot).nodes) seen.add(n);
  for (const foot of vertical.keys()) {
    if (seen.has(foot)) continue;
    const c = follow(foot);
    for (const n of c.nodes) seen.add(n);
    if ([...c.nodes].some((n) => braced.has(n)) || [...c.ids].some((id) => slack.has(id))) for (const id of c.ids) posts.add(sectionOf.get(id)!);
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
