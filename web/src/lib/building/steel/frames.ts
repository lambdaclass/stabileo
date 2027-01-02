import type { XY } from '../../engine/physical/physical-frame';
import { add, cross, dot, sub, type Vec3 } from '../solids';
import type { Layout } from './design';
import { clipped, acrossOf, along, flip, k3, plate, rect, stopAt, type FabBar } from './fab';
import { bisector, faceOf, onFace, profileHere, upOf, type Face } from './face';
import type { Here } from './meet';
import { depthOf, widthOf, type Profile } from './profile';
import type { Bolt, JointKind, JointWhy, Part, PartKind, SteelJoint, Weld } from './types';

export interface Made { kind: JointKind; parts: Part[]; bolts: Bolt[]; welds: Weld[]; why?: JointWhy; layout?: Layout }
export type Bars = ReadonlyMap<string, FabBar>;
export const mm = (v: number) => v / 1000;
export const holeFor = (d: number) => d + (d <= 0.022 ? 0.002 : 0.003);
export const part = (kind: PartKind, o: Vec3, u: Vec3, v: Vec3, t: number, outline: XY[], of?: string): Part => ({ kind, ...plate(o, u, v, t, outline), ...(of ? { of } : {}) });
/** Bolts through the plates they hold, with the hole of each in every one. */
export function bolt(into: Made, at: Vec3, n: Vec3, d: number, grip: number, through: readonly FabBar[], plates: readonly Part[]): void {
  into.bolts.push({ at, n, d, grip });
  for (const b of through) b.bores.push({ at, n, d: holeFor(d) });
  for (const p of plates) { const q = sub(at, p.o); p.bores.push({ at: [dot(q, p.u), dot(q, p.v)], d: holeFor(d) }); }
}
const GAP = 0.01;

/** The fillets of a profile welded square to a plate at `o`, which looks along `n`. */
function around(p: Profile, o: Vec3, y: Vec3, z: Vec3, n: Vec3, leg: number): Weld[] {
  const out: Weld[] = [], side = (c: XY, along: 'y' | 'z', w: number, s: number): void => { const u = along === 'y' ? y : z, v = k3(along === 'y' ? z : y, s), m = add(o, add(k3(y, c[0]), k3(z, c[1]))); out.push({ a: add(m, k3(u, -w / 2)), b: add(m, k3(u, w / 2)), leg, p: n, q: v }); };
  for (const w of p.walls) for (const s of [-1, 1]) side(w.along === 'y' ? [w.c[0], w.c[1] + (s * w.t) / 2] : [w.c[0] + (s * w.t) / 2, w.c[1]], w.along, w.role === 'web' ? w.w - 0.02 : w.w, s);
  return out;
}

/** A plate across the end of a beam, welded to it and bolted to the face it comes against. */
export function endPlate(h: Here, on: Here, node: Vec3, l: Layout, bars: Bars, kind: 'endPlate' | 'knee'): Made {
  const f = faceOf(on, h.out), b = bars.get(h.bar.id)!, c = bars.get(on.bar.id)!, t = mm(l.t), p0 = onFace(h, node, f), v = acrossOf(upOf(h.bar), f.n), u = cross(v, f.n), k = 1 / Math.max(0.5, Math.abs(dot(v, upOf(h.bar))));
  const out: Made = { kind, parts: [], bolts: [], welds: [], layout: l }, body = part('plate', along(p0, [f.n, t / 2]), u, v, t, rect(-mm(l.w) / 2, mm(l.w) / 2, (-mm(l.h) / 2) * k, (mm(l.h) / 2) * k), h.bar.id);
  out.parts.push(body);
  stopAt(b, h.end!, along(p0, [f.n, t]), f.n);
  for (const [x, y] of l.bolts) bolt(out, along(p0, [u, mm(x)], [v, mm(y) * k], [f.n, (t - f.t) / 2]), f.n, mm(l.d), t + f.t, [c], [body]);
  const p = profileHere(h);
  out.welds.push(...around(p, along(p0, [f.n, t]), h.bar.y, acrossOf(h.bar.z, f.n), f.n, mm(l.leg)));
  if (l.stiffeners && f.kind === 'flange') out.parts.push(...stiffeners(on, node, f, v, depthOf(p) * k, p.tf));
  return out;
}
/** Plates between the flanges of the bar that goes on, facing the flanges of the one that comes. */
function stiffeners(on: Here, node: Vec3, f: Face, up: Vec3, depth: number, tf: number): Part[] {
  const p = profileHere(on), x = on.bar.x, half = (widthOf(p) - p.tw) / 2;
  return [1, -1].flatMap((e) => [1, -1].map((s) => part('stiffener', along(node, [x, (Math.sign(dot(up, x)) || 1) * e * (depth / 2 - tf / 2)], [on.bar.y, s * (p.tw / 2 + half / 2)]), on.bar.y, f.n, Math.max(tf, 0.006), rect(-half / 2, half / 2, -depthOf(p), depthOf(p)), on.bar.id))).map((q) => ({ ...q, outline: [1, -1].reduce((ring, s) => { const g = faceOf(on, k3(f.n, s)); return clipped(q, ring, { p: along(node, [g.n, g.d - g.t]), n: k3(g.n, -1) }); }, q.outline) }));
}

/** A plate welded to the face, beside the web of the beam that it is bolted to, which is notched where the flanges would meet. */
export function finPlate(h: Here, on: Here, node: Vec3, l: Layout, bars: Bars): Made {
  const f = faceOf(on, h.out), b = bars.get(h.bar.id)!, t = mm(l.t), p0 = onFace(h, node, f), p = profileHere(h), q = profileHere(on), v = upOf(h.bar), side = cross(v, h.out), out: Made = { kind: 'finPlate', parts: [], bolts: [], welds: [], layout: l };
  const web = p.walls.find((w) => w.role === 'web' || w.role === 'left'), wy = web ? web.c[0] * dot(h.bar.y, side) : 0, off = wy + p.tw / 2 + t / 2, past = f.kind === 'web' ? Math.max(0, f.reach - f.d) / Math.max(0.3, dot(h.out, f.n)) : 0;
  const level = Math.abs(dot(on.bar.z, v)), lift = level > 0.98 && f.kind === 'web' ? dot(sub(onFace(h, node, f), node), v) : null, sign = dot(on.bar.z, v) < 0 ? -1 : 1, z = dot(h.bar.z, v) < 0 ? -1 : 1;
  const notch = { top: 0, low: 0 }, clear = 0.012;
  if (lift !== null) {
    const top = (sign > 0 ? q.z1 : -q.z0) - q.tf - 0.004, low = -(sign > 0 ? -q.z0 : q.z1) + q.tf + 0.004, hi = (z > 0 ? p.z1 : -p.z0) + lift, lo = -(z > 0 ? -p.z0 : p.z1) + lift;
    if (hi > top) notch.top = hi - top + clear;
    if (lo < low) notch.low = low - lo + clear;
  }
  const blocked = f.kind === 'web' && lift === null && widthOf(p) + 0.01 > f.w, reach = blocked ? past : 0;
  const L = reach + mm(l.w), hp = mm(l.h), upper = depthOf(p) / 2 - Math.max(notch.top, p.tf) - 0.008, lower = -depthOf(p) / 2 + Math.max(notch.low, p.tf) + 0.008, dz = Math.min(0, upper - hp / 2) + Math.max(0, lower + hp / 2);
  const body = part('plate', along(p0, [side, off]), h.out, v, t, rect(0, L, dz - hp / 2, dz + hp / 2), on.bar.id);
  out.parts.push(body);
  stopAt(b, h.end!, along(p0, [h.out, reach + GAP]), f.n);
  if (notch.top || notch.low) {
    const s = Math.abs(dot(sub(p0, h.bar.a), h.bar.x)), len = past + 0.015, far = 0.05, range: [number, number] = h.end ? [s - len, s + far] : [s - far, s + len];
    const cut = (top: boolean, k: number) => { const zz = (z > 0) === top ? [p.z1 - k, p.z1 + 0.01] : [p.z0 - 0.01, p.z0 + k]; b.notches.push({ s: range, z: zz as [number, number] }); };
    if (notch.top) cut(true, notch.top);
    if (notch.low) cut(false, notch.low);
  }
  for (const [x, y] of l.bolts) bolt(out, along(p0, [h.out, reach + mm(l.w) / 2 + mm(x)], [v, dz + mm(y)], [side, wy + t / 2]), side, mm(l.d), t + p.tw, [b], [body]);
  for (const s of [1, -1]) out.welds.push({ a: along(p0, [side, off + (s * t) / 2], [v, dz - hp / 2]), b: along(p0, [side, off + (s * t) / 2], [v, dz + hp / 2]), leg: mm(l.leg), p: f.n, q: k3(side, s) });
  return out;
}

const UP: Vec3 = [0, 0, 1];
/** A column on its plate, over the grout, held by the anchors. */
export function base(h: Here, node: Vec3, l: Layout, bars: Bars): Made {
  const b = bars.get(h.bar.id)!, t = mm(l.t), u = acrossOf(h.bar.z, UP), v = cross(UP, u), out: Made = { kind: 'base', parts: [], bolts: [], welds: [], layout: l }, half: [number, number] = [mm(l.w) / 2, mm(l.h) / 2], grout = 0.03;
  const body = part('plate', along(node, [UP, -t / 2]), u, v, t, rect(-half[0], half[0], -half[1], half[1]), h.bar.id);
  out.parts.push(body, part('grout', along(node, [UP, -t - grout / 2]), u, v, grout, rect(-half[0] - 0.02, half[0] + 0.02, -half[1] - 0.02, half[1] + 0.02)));
  stopAt(b, h.end!, node, UP);
  for (const [x, y] of l.bolts) { const at = along(node, [u, mm(x)], [v, mm(y)], [UP, -t / 2]); out.bolts.push({ at, n: UP, d: mm(l.d), grip: t, anchor: Math.max(0.3, mm(l.d) * 16) }); body.bores.push({ at: [mm(x), mm(y)], d: mm(l.d) + 0.006 }); }
  out.welds.push(...around(profileHere(h), node, acrossOf(h.bar.y, UP), acrossOf(h.bar.z, UP), UP, mm(l.leg)));
  return out;
}

/** Two rafters that meet at the top, each with its plate, bolted to one another. */
export function apex(a: Here, c: Here, node: Vec3, l: Layout, bars: Bars): Made {
  const n = bisector(a.out, c.out), v = acrossOf(upOf(a.bar), n), u = cross(v, n), t = mm(l.t), k = 1 / Math.max(0.5, Math.abs(dot(v, upOf(a.bar)))), out: Made = { kind: 'apex', parts: [], bolts: [], welds: [], layout: l }, ring = rect(-mm(l.w) / 2, mm(l.w) / 2, (-mm(l.h) / 2) * k, (mm(l.h) / 2) * k);
  const plates = ([[a, 1], [c, -1]] as const).map(([h, s]) => { const p = part('plate', along(node, [n, (s * t) / 2]), u, v, t, ring, h.bar.id), m = k3(n, s); stopAt(bars.get(h.bar.id)!, h.end!, along(node, [n, s * t]), m); out.welds.push(...around(profileHere(h), along(node, [n, s * t]), h.bar.y, acrossOf(h.bar.z, n), m, mm(l.leg))); return p; });
  out.parts.push(...plates);
  for (const [x, y] of l.bolts) bolt(out, along(node, [u, mm(x)], [v, mm(y) * k]), n, mm(l.d), 2 * t, [], plates);
  return out;
}

/** Cover plates on the flanges and on both sides of the web of two bars in line. */
export function splice(a: Here, c: Here, node: Vec3, l: Layout, bars: Bars): Made {
  const x = a.out, p = profileHere(a), v = acrossOf(upOf(a.bar), x), u = cross(v, x), t = mm(l.t), d = mm(l.d), out: Made = { kind: 'splice', parts: [], bolts: [], welds: [], layout: l }, two = [bars.get(a.bar.id)!, bars.get(c.bar.id)!], L = mm(l.w), pitch = 3 * d, le = Math.max(1.5 * d, 0.035), D = depthOf(p), B = widthOf(p);
  stopAt(two[0]!, a.end!, along(node, [x, 0.005]), x);
  stopAt(two[1]!, c.end!, along(node, [x, -0.005]), flip(x));
  const rows = [-1, 1].flatMap((s) => Array.from({ length: l.rows }, (_, i) => s * (0.005 + le + i * pitch)));
  for (const s of [1, -1]) {
    const cover = part('plate', along(node, [v, s * (D / 2 + t / 2)]), x, u, t, rect(-L / 2, L / 2, -B / 2, B / 2));
    out.parts.push(cover);
    for (const r of rows) for (const g of [-B / 4, B / 4]) bolt(out, along(node, [x, r], [u, g], [v, s * (D / 2 + (t - p.tf) / 2)]), v, d, t + p.tf, two, [cover]);
  }
  const hw = D / 2 - p.tf - 0.01, sides = [1, -1].map((s) => part('plate', along(node, [u, s * (p.tw / 2 + t / 2)]), x, v, t, rect(-L / 2, L / 2, -hw, hw)));
  out.parts.push(...sides);
  for (const r of rows) for (const g of [-hw / 2, hw / 2]) bolt(out, along(node, [x, r], [v, g]), u, d, p.tw + 2 * t, two, sides);
  return out;
}
/** Two bars of one profile welded end to end, where the slope or the taper changes. */
export function butt(a: Here, c: Here, node: Vec3, bars: Bars): Made {
  const n = bisector(a.out, c.out);
  stopAt(bars.get(a.bar.id)!, a.end!, node, n);
  stopAt(bars.get(c.bar.id)!, c.end!, node, flip(n));
  return { kind: 'butt', parts: [], bolts: [], welds: around(profileHere(a), node, a.bar.y, acrossOf(a.bar.z, n), n, 0.005) };
}

/** A beam that goes on over the head of a column, on a plate bolted to it. */
export function cap(h: Here, on: Here, node: Vec3, bars: Bars): Made {
  const f = faceOf(on, h.out), b = bars.get(h.bar.id)!, c = bars.get(on.bar.id)!, t = 0.016, d = 0.02, p = profileHere(h), p0 = onFace(h, node, f), u = acrossOf(on.bar.x, f.n), v = cross(f.n, u), out: Made = { kind: 'cap', parts: [], bolts: [], welds: [] };
  const wide = Math.max(Math.abs(dot(h.bar.y, v)) * widthOf(p) + Math.abs(dot(h.bar.z, v)) * depthOf(p), Math.min(f.w, 0.3)) + 0.02, longways = Math.abs(dot(h.bar.y, u)) * widthOf(p) + Math.abs(dot(h.bar.z, u)) * depthOf(p) + 0.14;
  const body = part('cap', along(p0, [f.n, t / 2]), u, v, t, rect(-longways / 2, longways / 2, -wide / 2, wide / 2), h.bar.id), g = Math.min(f.w, wide) / 2 - 0.035;
  out.parts.push(body);
  stopAt(b, h.end!, along(p0, [f.n, t]), f.n);
  for (const x of [-1, 1]) for (const y of [-1, 1]) bolt(out, along(p0, [u, x * (longways / 2 - 0.035)], [v, y * Math.max(0.03, g)], [f.n, (t - f.t) / 2]), f.n, d, t + f.t, [c], [body]);
  out.welds.push(...around(p, along(p0, [f.n, t]), acrossOf(h.bar.y, f.n), acrossOf(h.bar.z, f.n), f.n, 0.006));
  return out;
}
/** A column that ends at the eaves is cut to the slope of the rafter, `over` above it, and closed with a plate. */
export function headOf(c: Here, rafter: Here, node: Vec3, over: number, bars: Bars): Part {
  const b = bars.get(c.bar.id)!, p = profileHere(rafter), up = upOf(rafter.bar), t = 0.008, top = along(node, [up, (dot(rafter.bar.z, up) > 0 ? p.z1 : -p.z0) + over + t]), q = profileHere(c), u = acrossOf(rafter.out, up), v = cross(up, u), k = 1 / Math.max(0.3, Math.abs(dot(c.bar.x, up)));
  stopAt(b, c.end!, along(top, [up, -t]), flip(up));
  const reach = Math.abs(dot(c.bar.z, u)) > Math.abs(dot(c.bar.y, u)) ? [depthOf(q) * k, widthOf(q)] : [widthOf(q) * k, depthOf(q)], shift = dot(sub(along(node, [c.bar.x, dot(sub(top, node), up) / dot(c.bar.x, up)]), top), u);
  return part('cap', along(top, [up, -t / 2], [u, shift]), u, v, t, rect(-reach[0]! / 2, reach[0]! / 2, -reach[1]! / 2, reach[1]! / 2), c.bar.id);
}
export const made = (id: string, node: number | null, at: Vec3, on: string | null, bars: string[], m: Made): SteelJoint => {
  const d = m.layout?.design, strength = d?.checks.filter((c) => c.unit !== 'mm') ?? [], worst = strength.length ? Math.max(...strength.map((c) => c.ratio)) : undefined;
  return {
    id, node, at, kind: m.kind, on, bars, parts: m.parts, bolts: m.bolts, welds: m.welds, ...(m.why ? { why: m.why } : {}), ...(d ? { typology: d.kind, main: d.mainId, ...(d.kind.startsWith('base') ? {} : { grade: d.params.boltGrade }) } : {}), ...(worst !== undefined && m.layout!.checked && d!.state !== 'unresolved' ? { ratio: worst } : {}), ...(d?.unresolvedKey && m.layout!.checked ? { reason: d.unresolvedKey } : {}),
    state: m.kind === 'open' ? 'open' : !m.layout ? 'unchecked' : !m.layout.checked ? 'unread' : m.why || d!.state === 'unresolved' ? 'unresolved' : d!.state === 'exceeded' ? 'over' : 'holds',
  };
};
