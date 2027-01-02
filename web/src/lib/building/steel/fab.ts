import { planDifference, polygonArea, type XY } from '../../engine/physical/physical-frame';
import { add, cross, dot, sub, unit, type Solid, type Vec3 } from '../solids';
import type { Bar } from './bars';
import type { Wall, WallRole } from './profile';

/** A flat cut: what is kept lies where `n` points. */
export interface Plane { p: Vec3; n: Vec3 }
/** A piece of plate: its outline in its own axes at mid thickness, and the holes drilled in it. */
export interface Plate { o: Vec3; u: Vec3; v: Vec3; n: Vec3; t: number; outline: XY[]; bores: Array<{ at: XY; d: number }> }
/** What is taken out of a bar near one end: along it, and in height and across in the axes of its profile. */
export interface Notch { s: [number, number]; z: [number, number] }
/** A bar as it is made: moved and turned to where it stands, cut at its ends, notched and drilled. */
export interface FabBar extends Bar {
  cuts: Plane[]; notches: Notch[];
  /** How far past each end of its axis it may reach before the cuts, m. */
  beyond: [number, number];
  /** From its axis in the model to where it stands, m. */
  move: Vec3;
  bores: Array<{ at: Vec3; n: Vec3; d: number }>;
}

export const k3 = (v: Vec3, k: number): Vec3 => [v[0] * k, v[1] * k, v[2] * k];
export const along = (p: Vec3, ...steps: Array<[Vec3, number]>): Vec3 => steps.reduce((q, [v, k]) => add(q, k3(v, k)), p);
export const flip = (v: Vec3): Vec3 => k3(v, -1);
/** What is left of `v` across `x`. */
export const acrossOf = (v: Vec3, x: Vec3): Vec3 => unit(sub(v, k3(x, dot(v, x))));
export const fabOf = (b: Bar): FabBar => ({ ...b, cuts: [], notches: [], beyond: [0, 0], move: [0, 0, 0], bores: [] });
export const plate = (o: Vec3, u: Vec3, v: Vec3, t: number, outline: XY[]): Plate => ({ o, u, v, n: cross(u, v), t, outline, bores: [] });
export const rect = (x0: number, x1: number, y0: number, y1: number): XY[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export const onPlate = (p: Plate, q: Vec3): XY => { const d = sub(q, p.o); return [dot(d, p.u), dot(d, p.v)]; };
export const fromPlate = (p: Plate, [a, b]: XY, h = 0): Vec3 => along(p.o, [p.u, a], [p.v, b], [p.n, h]);

/** An outline without what falls behind a plane, over the plate's whole thickness. */
export function clipped(p: Pick<Plate, 'o' | 'u' | 'v' | 'n' | 't'>, ring: readonly XY[], cut: Plane): XY[] {
  const c = dot(sub(p.o, cut.p), cut.n) - (Math.abs(dot(p.n, cut.n)) * p.t) / 2, cu = dot(p.u, cut.n), cv = dot(p.v, cut.n), d = (q: XY) => c + q[0] * cu + q[1] * cv, out: XY[] = [];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!, da = d(a), db = d(b);
    if (da >= -1e-9) out.push(a);
    if ((da > 1e-9 && db < -1e-9) || (da < -1e-9 && db > 1e-9)) { const k = da / (da - db); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); }
  });
  return out.filter((q, i) => { const r = out[(i + 1) % out.length]!; return Math.hypot(q[0] - r[0], q[1] - r[1]) > 1e-6; });
}
/** An outline without the others, the largest piece that is left. */
export function without(ring: XY[], others: readonly XY[][]): XY[] {
  if (!others.length) return ring;
  const left = planDifference([{ outer: ring, holes: [] }], others.map((o) => ({ outer: o, holes: [] }))).sort((a, b) => polygonArea(b) - polygonArea(a))[0];
  return left?.outer ?? ring;
}

/** Cuts a bar at one end by a plane, letting it run on up to it. */
export function stopAt(b: FabBar, end: 0 | 1, p: Vec3, n: Vec3): void { b.beyond[end] = 1e-3; b.cuts.push({ p, n: dot(n, b.x) * (end ? -1 : 1) < 0 ? flip(n) : n }); }
/** How far the steel may run on before the cuts trim it, m. */
const SPARE = 2;
export const standsAt = (b: FabBar): Vec3 => add(b.a, b.move);
const wallAt = (b: FabBar, w: Wall, end: Wall): { o: Vec3; u: Vec3; v: Vec3; w0: number; w1: number; t: number; L: number } => {
  const a = standsAt(b), p = along(a, [b.y, w.c[0]], [b.z, w.c[1]]), q = along(a, [b.x, b.length], [b.y, end.c[0]], [b.z, end.c[1]]), d = sub(q, p);
  return { o: p, u: unit(d), v: w.along === 'z' ? b.z : b.y, w0: w.w, w1: end.w, t: w.t, L: Math.hypot(...d) };
};

/** The flat walls of a bar as they are cut, each a plate; none for a round one. */
export function wallsOfBar(b: FabBar): Array<Plate & { role: WallRole }> {
  return b.profile.walls.flatMap((w, i) => {
    const e = b.end.walls[i] ?? w, { o, u, v, w0, w1, t, L } = wallAt(b, w, e), s0 = -b.beyond[0] - (b.beyond[0] ? SPARE : 0), s1 = L + b.beyond[1] + (b.beyond[1] ? SPARE : 0), at = (s: number) => (w0 + ((w1 - w0) * s) / L) / 2;
    const p = { o, u, v, n: cross(u, v), t };
    let ring: XY[] = [[s0, -at(s0)], [s1, -at(s1)], [s1, at(s1)], [s0, at(s0)]];
    for (const c of b.cuts) ring = clipped(p, ring, c);
    if (ring.length < 3) return [];
    const cut = b.notches.flatMap((n) => (w.along === 'z' ? [rect(n.s[0], n.s[1], n.z[0] - w.c[1], n.z[1] - w.c[1])] : w.c[1] > n.z[0] && w.c[1] < n.z[1] ? [rect(n.s[0], n.s[1], -w0, w0)] : []));
    if (cut.length) ring = without(ring, cut);
    const made = { ...p, outline: ring, bores: [] as Plate['bores'], role: w.role };
    for (const h of b.bores) if (Math.abs(dot(h.n, p.n)) > 0.9 && Math.abs(dot(sub(h.at, o), p.n)) < t / 2 + 0.03) { const q = onPlate(made, h.at); if (q[0] > s0 && q[0] < s1 && Math.abs(q[1]) < Math.max(w0, w1) / 2) made.bores.push({ at: q, d: h.d }); }
    return [made];
  });
}

/** Whether a place is in the steel of a bar, or within `slack` of it. */
export function inSteel(b: FabBar, q: Vec3, slack = 2e-3): boolean {
  const walls = wallsOfBar(b);
  if (!walls.length) { const d = sub(q, standsAt(b)), y = dot(d, b.y), z = dot(d, b.z); return b.cuts.every((c) => dot(sub(q, c.p), c.n) > -slack) && y > b.profile.y0 - slack && y < b.profile.y1 + slack && z > b.profile.z0 - slack && z < b.profile.z1 + slack; }
  return walls.some((w) => Math.abs(dot(sub(q, w.o), w.n)) < w.t / 2 + slack && w.outline.every((a, i) => { const e = w.outline[(i + 1) % w.outline.length]!, p = onPlate(w, q), l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1; return ((e[0] - a[0]) * (p[1] - a[1]) - (e[1] - a[1]) * (p[0] - a[0])) / l > -slack; }));
}

/** Each corner of the profile's outline at both ends of the bar, on the cuts. */
export function sweptRings(b: FabBar): Array<{ near: Vec3[]; far: Vec3[] }> {
  const a = standsAt(b);
  const ends = (p: XY, q: XY): [Vec3, Vec3] => {
    const o = along(a, [b.y, p[0]], [b.z, p[1]]), far = along(a, [b.x, b.length], [b.y, q[0]], [b.z, q[1]]), d = sub(far, o), L = Math.hypot(...d), u = k3(d, 1 / L);
    let s0 = -b.beyond[0] - (b.beyond[0] ? SPARE : 0), s1 = L + b.beyond[1] + (b.beyond[1] ? SPARE : 0);
    for (const c of b.cuts) { const k = dot(u, c.n); if (Math.abs(k) < 1e-6) continue; const s = dot(sub(c.p, o), c.n) / k; if (k > 0) s0 = Math.max(s0, s); else s1 = Math.min(s1, s); }
    return [along(o, [u, s0]), along(o, [u, Math.max(s0, s1)])];
  };
  return b.profile.rings.flatMap((r, i) => { const e = b.end.rings[i] ?? r; return [r.outer, ...r.holes].map((ring, k) => { const other = [e.outer, ...e.holes][k] ?? ring, all = ring.map((p, j) => ends(p, other[j] ?? p)); return { near: all.map((x) => x[0]), far: all.map((x) => x[1]) }; }); });
}
/** Where a bar starts and ends along its axis once it is cut, at its middle, m. */
export function extentOf(b: FabBar): [number, number] {
  const a = standsAt(b);
  let s0 = -b.beyond[0] - (b.beyond[0] ? SPARE : 0), s1 = b.length + b.beyond[1] + (b.beyond[1] ? SPARE : 0);
  for (const c of b.cuts) { const k = dot(b.x, c.n); if (Math.abs(k) < 1e-6) continue; const s = dot(sub(c.p, a), c.n) / k; if (k > 0) s0 = Math.max(s0, s); else s1 = Math.min(s1, s); }
  return [s0, s1];
}

export const solidOf = (p: Plate): Solid => ({ base: p.outline.map((q) => fromPlate(p, q, -p.t / 2)), holes: [], extrude: k3(p.n, p.t) });
export function solidsOfBar(b: FabBar): Solid[] {
  const walls = wallsOfBar(b);
  if (walls.length) return walls.map(solidOf);
  const [s0, s1] = extentOf(b), a = standsAt(b), at = (q: XY): Vec3 => along(a, [b.x, s0], [b.y, q[0]], [b.z, q[1]]);
  return s1 - s0 < 1e-4 ? [] : b.profile.rings.map((r) => ({ base: r.outer.map(at), holes: r.holes.map((h) => h.map(at)), extrude: k3(b.x, s1 - s0) }));
}
/** The area of a plate without its holes, m². */
export const polygonOf = (p: Plate): number => Math.abs(polygonArea({ outer: p.outline, holes: [] }));
