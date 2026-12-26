import type { Json } from '../snapshot-json';
import { bearings, type Data, dot, entries, idOf, minus, nodeMap, type P3, size } from './snap';

/** Two members go on as one piece while they turn less than this at the node they meet at. */
const TURN = Math.cos((20 * Math.PI) / 180);
const LEVEL = 0.005;
const PLUMB = 0.99;

export interface RunMember { id: number; e: Data; /** Its end J comes first along the run. */ flipped: boolean; from: number; to: number }
/** Members joined end to end that make one beam or one column, in order from its start; `crown` when both its ends are the high ends of others. */
export interface Run { members: RunMember[]; nodes: number[]; length: number; crown: boolean }

interface Bar { id: number; e: Data; i: number; j: number; L: number; u: P3; rise: number }

const plumb = (b: Bar) => Math.abs(b.rise) > PLUMB;
const level = (b: Bar) => Math.abs(b.rise) < LEVEL;
const outward = (b: Bar, n: number): P3 => (b.i === n ? b.u : (b.u.map((x) => -x) as P3));
const climbs = (b: Bar, n: number) => (level(b) ? 0 : Math.sign(b.i === n ? b.rise : -b.rise));

/**
 * The beams and columns the given members make. One ends where it turns, at a ridge or a valley, where nothing
 * goes on, and, unless it is upright, over whatever holds it up. It starts at the end that holds it when the other
 * is free, else at its lower end, else at the one of least x, then y; or at the end nearest `from`.
 */
export function memberRuns(snap: Json, ids: Iterable<number>, space: boolean, from?: P3): Run[] {
  const at = nodeMap(snap), up = space ? 2 : 1, wanted = new Set(ids);
  const bars = new Map<number, Bar>(), incident = new Map<number, Bar[]>();
  const held = new Set(entries(snap, 'supports').map(([, s]) => idOf(s.nodeId))), rests = bearings(snap, space);
  for (const [id, e] of entries(snap, 'elements')) {
    const i = idOf(e.nodeI), j = idOf(e.nodeJ), a = at.get(i), b = at.get(j);
    if (!a || !b) continue;
    const d = minus(b, a), L = size(d);
    if (L < 1e-9) continue;
    const bar: Bar = { id, e, i, j, L, u: d.map((x) => x / L) as P3, rise: d[up]! / L };
    bars.set(id, bar);
    for (const n of [i, j]) (incident.get(n) ?? incident.set(n, []).get(n)!).push(bar);
  }
  const borne = (n: number) => rests.has(n) || (incident.get(n) ?? []).some((b) => plumb(b) && climbs(b, n) < 0);

  /** The member each goes on into at a node: the straightest, when it is so for both. */
  const next = (b: Bar, n: number): Bar | null => {
    if (!plumb(b) && borne(n)) return null;
    const straightest = (one: Bar) => (incident.get(n) ?? [])
      .filter((o) => o.id !== one.id && wanted.has(o.id) && plumb(o) === plumb(one) && climbs(o, n) * climbs(one, n) <= 0 && level(o) === level(one))
      .map((o) => ({ o, c: -dot(outward(o, n), outward(one, n)) }))
      .filter(({ c }) => c >= TURN)
      .sort((p, q) => q.c - p.c || p.o.id - q.o.id)[0]?.o;
    const o = straightest(b);
    return o && straightest(o)?.id === b.id ? o : null;
  };

  const seen = new Set<number>(), out: Run[] = [];
  for (const id of wanted) {
    const first = bars.get(id);
    if (!first || seen.has(id)) continue;
    seen.add(id);
    const walk = (n: number): Array<{ b: Bar; far: number }> => {
      const got: Array<{ b: Bar; far: number }> = [];
      for (let b: Bar | null = next(first, n), node = n; b && !seen.has(b.id);) {
        seen.add(b.id);
        node = b.i === node ? b.j : b.i;
        got.push({ b, far: node });
        b = next(b, node);
      }
      return got;
    };
    const ahead = walk(first.j), back = walk(first.i);
    let line = [...back.map((x) => x.b).reverse(), first, ...ahead.map((x) => x.b)];
    let nodes = [...back.map((x) => x.far).reverse(), first.i, first.j, ...ahead.map((x) => x.far)];
    if (startsAtEnd(nodes, at, up, incident, held, from)) { line = line.reverse(); nodes = nodes.reverse(); }
    let s = 0;
    const members = line.map((b, k) => { const was = s; s += b.L; return { id: b.id, e: b.e, flipped: b.i !== nodes[k], from: was, to: s }; });
    const far = (n: number) => (incident.get(n) ?? []).some((o) => wanted.has(o.id) && !line.includes(o) && !level(o) && !plumb(o) && climbs(o, n) < 0);
    out.push({ members, nodes, length: s, crown: line.every(level) && far(nodes[0]!) && far(nodes.at(-1)!) && !borne(nodes[0]!) && !borne(nodes.at(-1)!) });
  }
  return out;
}

/** Whether a line of members starts at its last node rather than its first. */
function startsAtEnd(nodes: readonly number[], at: ReadonlyMap<number, P3>, up: number, incident: ReadonlyMap<number, readonly Bar[]>, held: ReadonlySet<number>, from?: P3): boolean {
  const n0 = nodes[0]!, n1 = nodes.at(-1)!, a = at.get(n0)!, b = at.get(n1)!;
  if (from) return size(minus(b, from)) < size(minus(a, from));
  const free = (n: number) => !held.has(n) && (incident.get(n)?.length ?? 0) < 2;
  if (free(n0) !== free(n1)) return free(n0);
  const rise = b[up]! - a[up]!;
  if (Math.abs(rise) > LEVEL * size(minus(b, a))) return rise < 0;
  const k = [0, 1, 2].find((i) => Math.abs(b[i]! - a[i]!) > 1e-6);
  return k !== undefined && b[k]! < a[k]!;
}
