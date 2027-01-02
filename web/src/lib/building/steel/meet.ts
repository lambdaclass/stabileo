import { cross, dot, sub, unit, type Vec3 } from '../solids';
import { light, nodePoint, pointOn, reachTo, type Bar } from './bars';
import { acrossOf, flip } from './fab';
import { depthOf } from './profile';

/** A bar at a node: `end` is which of its ends is there, none where it goes on through; `out` points along it away from the node. */
export interface Here { bar: Bar; node: number; end: 0 | 1 | null; out: Vec3; element: number; released: boolean }

export function meetingsOf(bars: Iterable<Bar>): Map<number, Here[]> {
  const out = new Map<number, Here[]>();
  for (const bar of bars) bar.nodes.forEach((node, i) => {
    const end = i === 0 ? 0 : i === bar.nodes.length - 1 ? 1 : null;
    out.set(node, [...(out.get(node) ?? []), { bar, node, end, out: end === 1 ? flip(bar.x) : bar.x, element: bar.elements[Math.min(i, bar.elements.length - 1)]!, released: end === null ? false : bar.released[end] }]);
  });
  return out;
}

const heavyColumn = (h: Here) => h.bar.role === 'column' && !light(h.bar.profile);
/** A post between chords: it stops at a heavier bar that goes on. */
const post = (h: Here, list: readonly Here[]) => h.end !== null && list.some((o) => o.end === null && o.bar.role !== 'column' && !light(o.bar.profile) && o.bar.profile.area > 1.25 * h.bar.profile.area);
const size = (b: Bar) => depthOf(b.profile) + b.profile.area;
/** The bar that carries the others at a node: a column first, then what goes on through, then the heavier. */
export function carrierOf(list: readonly Here[]): Here | undefined {
  const over = (h: Here) => heavyColumn(h) && h.end !== null && h.out[2] < 0 && h.released && !list.some((o) => o !== h && heavyColumn(o) && o.out[2] > 0) && list.some((o) => o.bar.role === 'beam' && o.end === null && !light(o.bar.profile));
  const rank = (h: Here) => [heavyColumn(h) && !over(h) && !post(h, list) ? 1 : 0, h.end === null && h.bar.role !== 'brace' ? 1 : 0, light(h.bar.profile) ? 0 : 1, h.bar.role === 'column' && h.out[2] < 0 ? 1 : 0, size(h.bar)];
  return [...list].sort((a, b) => { const p = rank(a), q = rank(b), i = p.findIndex((v, k) => Math.abs(v - q[k]!) > 1e-9); return i < 0 ? a.bar.elements[0]! - b.bar.elements[0]! : q[i]! - p[i]!; })[0];
}

const UP: Vec3 = [0, 0, 1];
export interface Seat { bar: string; node: number; hosts: string[]; n: Vec3; /** Whether `n` is up over a roof, or away from the middle of the building on a wall. */ out: boolean; /** From the node to where the bar lies on them, m. */ rise: number }
const cold = (b: Bar) => b.profile.shape === 'channel' || b.profile.shape === 'zed';
const level = (b: Bar) => Math.abs(b.x[2]) < 0.05;

/**
 * Bars that lie on others instead of ending at them: purlins on the roof and girts on the outside of
 * the columns. All along the bar the same is true, or it is none of them.
 */
export function seatsOf(meet: ReadonlyMap<number, Here[]>, bars: Iterable<Bar>, middle: Vec3): Map<string, Seat[]> {
  const out = new Map<string, Seat[]>();
  for (const b of bars) {
    if (b.role !== 'beam' || b.pinned || light(b.profile) || !level(b)) continue;
    const seats: Seat[] = [];
    let all = true;
    for (const node of b.nodes) {
      const others = meet.get(node)!.filter((h) => h.bar !== b && Math.abs(dot(h.bar.x, b.x)) < 0.5);
      if (!others.length) continue;
      const sloped = others.filter((h) => h.bar.role !== 'column' && Math.abs(h.bar.x[2]) > 0.02 && Math.abs(h.bar.x[2]) < 0.7 && !isWeb(h, others)), flat = others.filter((h) => h.bar.role === 'beam' && level(h.bar) && !isWeb(h, others));
      const columns = others.filter((h) => h.bar.role === 'column' && !isWeb(h, others));
      const roof = cold(b) ? (sloped.length ? sloped : flat) : columns.length ? [] : sloped;
      if (roof.length) {
        const ups = roof.map((h) => { const n = acrossOf(unit(cross(h.bar.x, b.x)), h.bar.x); return dot(n, b.toward ?? UP) < 0 ? flip(n) : n; }), sum = unit(ups.reduce((t, n): Vec3 => [t[0] + n[0], t[1] + n[1], t[2] + n[2]], [0, 0, 0]));
        const webs = others.filter((h) => !roof.includes(h) && h.bar.role !== 'column'), above = webs.some((h) => h.end !== null && dot(h.out, sum) > 0.2), under = webs.some((h) => h.end !== null && dot(h.out, sum) < -0.2);
        if (above && under) { all = false; break; }
        const n = above ? flip(sum) : sum, half = Math.abs(reachTo(b, b.y)) / 2;
        seats.push({ bar: b.id, node, hosts: roof.map((h) => h.bar.id), n, out: n[2] > 0, rise: Math.max(...roof.map((h, i) => { const c = Math.abs(dot(ups[i]!, n)); return (reachAt(h, above ? flip(ups[i]!) : ups[i]!) + half * Math.sqrt(Math.max(0, 1 - c * c))) / c; })) });
      } else if (cold(b) && columns.length) {
        const c = columns[0]!.bar, side = acrossOf(cross(c.x, b.x), c.x), n = dot(b.toward ?? sub(nodePoint(node)!, middle), side) < 0 ? flip(side) : side;
        seats.push({ bar: b.id, node, hosts: [c.id], n, out: dot(sub(nodePoint(node)!, middle), n) >= 0, rise: reachAt(columns[0]!, n) });
      } else { all = false; break; }
    }
    if (all && seats.length && seats.every((s) => dot(s.n, seats[0]!.n) > 0.9)) out.set(b.id, seats);
  }
  return out;
}
/** How far a bar reaches towards a direction where it passes by its node, m. */
export const reachAt = (h: Here, n: Vec3): number => reachTo({ ...h.bar, profile: profileAt(h.bar, h.node) }, n);
/** A bar that stops at one that goes on is no chord of it. */
const isWeb = (h: Here, list: readonly Here[]): boolean => h.end !== null && light(h.bar.profile) && list.some((o) => o !== h && o.end === null && Math.abs(dot(o.bar.x, h.bar.x)) < 0.99);

/** A bar parted at a node that another goes through. */
export function partBar(b: Bar, node: number): [Bar, Bar] {
  const i = b.nodes.indexOf(node), s = b.at[i]!, p = pointOn(b, s), k = s / b.length, mid = between(b, k);
  const make = (elements: number[], nodes: number[], at: number[], rest: Partial<Bar>): Bar => ({ ...b, id: `s${Math.min(...elements)}`, elements, nodes, at, ...rest });
  return [
    make(b.elements.slice(0, i), b.nodes.slice(0, i + 1), b.at.slice(0, i + 1), { b: p, length: s, end: mid, released: [b.released[0], b.pinned] }),
    make(b.elements.slice(i), b.nodes.slice(i), b.at.slice(i).map((v) => v - s), { a: p, length: b.length - s, profile: mid, released: [b.pinned, b.released[1]] }),
  ];
}
/** The profile of a bar of variable section part of the way along. */
export function between(b: Bar, k: number): Bar['profile'] {
  const { profile: p, end: q } = b;
  if (p === q) return p;
  const m = (u: number, v: number) => u + (v - u) * k;
  return {
    ...p, y0: m(p.y0, q.y0), y1: m(p.y1, q.y1), z0: m(p.z0, q.z0), z1: m(p.z1, q.z1), tw: m(p.tw, q.tw), tf: m(p.tf, q.tf), area: m(p.area, q.area),
    walls: p.walls.map((w, i) => { const e = q.walls[i] ?? w; return { ...w, c: [m(w.c[0], e.c[0]), m(w.c[1], e.c[1])], w: m(w.w, e.w), t: m(w.t, e.t) }; }),
    rings: p.rings.map((r, i) => { const e = q.rings[i] ?? r; return { outer: r.outer.map((a, j) => { const c = e.outer[j] ?? a; return [m(a[0], c[0]), m(a[1], c[1])]; }), holes: r.holes.map((h, n) => h.map((a, j) => { const c = e.holes[n]?.[j] ?? a; return [m(a[0], c[0]), m(a[1], c[1])]; })) }; }),
  };
}
export const profileAt = (b: Bar, node: number): Bar['profile'] => between(b, Math.max(0, Math.min(1, b.at[b.nodes.indexOf(node)]! / b.length)));

/** Parts every bar that another one stops, so that each is one piece. Two light ones that cross are left whole. */
export function partAll(bars: readonly Bar[], lying: ReadonlySet<string>): Bar[] {
  const list = new Map(bars.map((b) => [b.id, b]));
  for (const [node, here] of meetingsOf(bars)) {
    const framing = here.filter((h) => !lying.has(h.bar.id));
    const through = framing.filter((h) => h.end === null);
    if (through.length + (through.length ? framing.length - through.length : 0) < 2) continue;
    if (framing.length === through.length && through.every((h) => light(h.bar.profile)) && through.length === 2) continue;
    const c = carrierOf(framing);
    for (const h of through) {
      if (h === c) continue;
      const now = [...list.values()].find((b) => b.elements.includes(h.element) && b.nodes.includes(node));
      if (!now) continue;
      const i = now.nodes.indexOf(node);
      if (i <= 0 || i === now.nodes.length - 1) continue;
      list.delete(now.id);
      for (const p of partBar(now, node)) list.set(p.id, p);
    }
  }
  return [...list.values()];
}
