import type { XY } from '../../engine/physical/physical-frame';
import { add, cross, dot, length, sub, unit, type Vec3 } from '../solids';
import { nodePoint, reachTo, type Bar } from './bars';
import { contextAt, layoutFor, netTension, solved, type Layout } from './design';
import { acrossOf, along, clipped, fromPlate, flip, inSteel, k3, stopAt, without, type FabBar, type Plate } from './fab';
import { axisAt, byGusset, faceOf, normalOf, profileHere } from './face';
import { bolt, made, mm, part, type Bars, type Made } from './frames';
import type { Here } from './meet';
import { depthOf, flatsOf, widthOf, type Flat } from './profile';
import type { Part, SteelJoint } from './types';

/** The bars that one plate holds at a node, and the one it is welded to. */
interface Group { node: number; /** Heavy members whose moment does not go through the plate: the bar goes on past the node, or another joint there holds its end. */ elsewhere: readonly number[]; p: Vec3; /** Towards its own half, where the bar it is on meets another end to end. */ own?: Vec3; n: Vec3; on: Here | null; members: Here[]; edges: Here[]; /** The members at the node that hold it up. */ heavy: readonly Here[]; /** The middle of the plate from the node, and the side the bars lie on. */ o: number; side: number; placed: boolean; /** A bar that lies flat at its other end does not here. */ twisted?: boolean; t: number; layouts: Map<string, Layout> }
interface Spot { n: Vec3; off: number; flat: Flat | null }
const CLEAR = 0.015;
const key = (h: Here) => `${h.bar.id}|${h.end}`;

/** Each pair of light bars that pass one another, and where. */
export function crossingsOf(bars: readonly Bar[]): Array<{ a: Bar; b: Bar; at: Vec3; ends: boolean }> {
  const out: Array<{ a: Bar; b: Bar; at: Vec3; ends: boolean }> = [], list = bars.filter(byGusset).map((b) => ({ b, lo: b.a.map((v, i) => Math.min(v, b.b[i]!) - 0.05) as Vec3, hi: b.a.map((v, i) => Math.max(v, b.b[i]!) + 0.05) as Vec3 })).sort((p, q) => p.lo[0] - q.lo[0]);
  list.forEach((p, i) => {
    for (let j = i + 1; j < list.length; j++) {
      const q = list[j]!;
      if (q.lo[0] > p.hi[0]) break;
      if (q.lo[1] > p.hi[1] || p.lo[1] > q.hi[1] || q.lo[2] > p.hi[2] || p.lo[2] > q.hi[2]) continue;
      const a = p.b, b = q.b, k = dot(a.x, b.x), den = 1 - k * k;
      if (den < 0.01) continue;
      const w = sub(a.a, b.a), d = dot(a.x, w), e = dot(b.x, w), s = (k * e - d) / den, r = (e - k * d) / den, at = along(a.a, [a.x, s]);
      if (length(sub(at, along(b.a, [b.x, r]))) > 0.05) continue;
      const inA = s > 0.1 && s < a.length - 0.1, inB = r > 0.1 && r < b.length - 0.1;
      if (inA && inB) out.push({ a, b, at, ends: false });
    }
  });
  return out;
}

/** The bars of a node that plates hold, sorted into the planes they come in and the corners between the heavy ones. */
export function groupsAt(node: number, here: readonly Here[], carrier: Here | undefined, lying: readonly Here[], supported: boolean): Group[] {
  const p = nodePoint(node)!, held = here.filter((h) => h.end !== null && byGusset(h.bar) && h !== carrier), heavy = here.filter((h) => !byGusset(h.bar)), groups: Group[] = [];
  if (!carrier) return [];
  const hub = byGusset(carrier.bar) && carrier.end !== null, all = hub ? [carrier, ...held] : held;
  const elsewhere = heavy.filter((h) => h.end === null || heavy.length > 1 || supported).map((h) => h.element);
  const inPlane = (h: Here, n: Vec3) => Math.abs(dot(h.out, n)) < 0.03;
  const pair = carrier.end === null ? undefined : heavy.find((h) => h !== carrier && h.end !== null && dot(h.out, carrier.out) < -0.94), inLine = (h: Here): Here => (pair && dot(h.out, pair.out) > dot(h.out, carrier.out) ? pair : carrier);
  const fits = (c: Here, h: Here): number => { const n = normalOf(c.bar.x, h.out); return n ? [...here, ...lying].filter((o) => o !== c && o !== h && o !== pair && Math.abs(dot(o.out, n)) < 0.03).length : -1; };
  const hostOf = (h: Here): Here => { const base = inLine(h); if (hub || h === carrier) return base; let best = base, score = fits(base, h); for (const c of heavy) if (c !== base && c !== pair) { const s = fits(c, h); if (s > score) { best = c; score = s; } } return best; };
  let left = all;
  while (left.length) {
    const first = left[0]!, host = hostOf(first), n = normalOf(carrier === first ? (left.find((o) => normalOf(first.out, o.out)) ?? first).out : host.bar.x, first.out) ?? ownNormal(first);
    const same = left.filter((h) => inPlane(h, n) && hostOf(h) === host), edges = heavy.filter((h) => inPlane(h, n)), parts = new Map<string, Here[]>();
    for (const h of same.length ? same : [first]) { const k = edges.map((e) => (dot(h.out, cross(n, e.bar.x)) > 0 ? '+' : '-')).join(''); parts.set(k, [...(parts.get(k) ?? []), h]); }
    for (const members of parts.values()) groups.push({ node, elsewhere, p, n, on: hub ? null : host, ...(!hub && pair && (host === pair || host === carrier) ? { own: unit(sub(host.out, (host === pair ? carrier : pair).out)) } : {}), members, edges, heavy, o: 0, side: 1, placed: false, t: 0, layouts: new Map() });
    left = left.filter((h) => !same.includes(h) && h !== first);
  }
  return groups.filter((g) => g.on !== null || g.members.length > 1);
}
function ownNormal(h: Here): Vec3 { const f = flatsOf(profileHere(h))[0]; return f ? add(k3(h.bar.y, f.n[0]), k3(h.bar.z, f.n[1])) : h.bar.y; }

const flatWorld = (b: Pick<Bar, 'y' | 'z'>, f: Flat): Vec3 => add(k3(b.y, f.n[0]), k3(b.z, f.n[1]));
/** Turns a bar on its axis so that the flat side nearest to it looks that way. */
function turnTo(b: FabBar, to: Vec3): Flat | null {
  const want = acrossOf(to, b.x), flats = flatsOf(b.profile);
  if (!flats.length) { b.y = want; b.z = cross(b.x, want); return null; }
  const f = flats.reduce((m, q) => (dot(flatWorld(b, q), want) > dot(flatWorld(b, m), want) + 1e-6 ? q : m)), now = flatWorld(b, f), c = dot(now, want), s = dot(cross(now, want), b.x), turn = (v: Vec3): Vec3 => add(k3(v, c), k3(cross(b.x, v), s));
  b.y = unit(turn(b.y)); b.z = unit(turn(b.z));
  return f;
}
const lean = (f: Flat | null, t: number): number => (f ? f.d + t / 2 : t);

/** Sizes the plates, turns the bars so that they lie flat on them, and settles which side each one goes. */
export function settle(groups: readonly Group[], bars: Bars, crossings: ReturnType<typeof crossingsOf>): Map<string, Spot> {
  const spots = new Map<string, Spot>(), chords = new Set(groups.flatMap((g) => (g.on && byGusset(g.on.bar) ? [g.on.bar.id] : []))), turned = new Map<string, Flat | null>(), side = new Map<string, number>();
  const other = new Map<string, string[]>();
  for (const c of crossings) for (const [a, b] of [[c.a.id, c.b.id], [c.b.id, c.a.id]] as const) other.set(a, [...(other.get(a) ?? []), b]);
  for (const id of other.keys()) { if (side.has(id)) continue; const queue = [id]; side.set(id, 1); while (queue.length) { const q = queue.pop()!; for (const o of other.get(q)!) if (!side.has(o)) { side.set(o, -side.get(q)!); queue.push(o); } } }
  for (const g of groups) {
    const whole = contextAt(g.node, [...new Set([...(g.on ? [g.on.element] : []), ...g.members.map((h) => h.element), ...g.edges.map((h) => h.element)])]), others = new Set(g.elsewhere), ctx = { ...whole, members: whole.members.map((m) => (others.has(m.id) ? { ...m, Mw: 0 } : m)) };
    const size = (least?: { plateT: number }) => { for (const h of g.members) g.layouts.set(key(h), layoutFor('gusset', ctx, h.element, least)); return Math.max(...[...g.layouts.values()].map((l) => l.t)); };
    const first = size();
    g.t = mm([...g.layouts.values()].some((l) => l.t !== first) ? size({ plateT: first }) : first);
    const fixed = [...(g.on && byGusset(g.on.bar) ? [g.on] : []), ...g.members.filter((h) => chords.has(h.bar.id))];
    for (const h of fixed) {
      const b = bars.get(h.bar.id)!;
      if (!turned.has(b.id)) { const up = flatsOf(b.profile).map((f) => flatWorld(b, f)).sort((p, q) => Math.abs(dot(q, g.n)) - Math.abs(dot(p, g.n)))[0]; turned.set(b.id, turnTo(b, up && dot(up, g.n) < 0 ? flip(g.n) : g.n)); }
      if (g.placed) continue;
      const near = flatsOf(b.profile).map((f) => ({ f, c: dot(flatWorld(b, f), g.n) })).sort((p, q) => Math.abs(q.c) - Math.abs(p.c))[0], axis = dot(sub(axisAt(h), g.p), g.n);
      if (near && Math.abs(near.c) > 0.94) { g.side = near.c > 0 ? -1 : 1; g.o = axis - g.side * (near.f.d + g.t / 2); g.placed = true; }
      else if (!near) { g.placed = true; g.o = axis; }
    }
  }
  for (const g of groups) for (const h of g.members) {
    if (chords.has(h.bar.id)) { spots.set(key(h), { n: g.n, off: 0, flat: turned.get(h.bar.id) ?? null }); continue; }
    const b = bars.get(h.bar.id)!, s = g.placed ? g.side : (side.get(b.id) ?? 1) * (Math.abs(g.n[2]) > 0.5 ? -1 : 1);
    if (!turned.has(b.id)) turned.set(b.id, turnTo(b, k3(g.n, -s)));
    const f = turned.get(b.id)!;
    if (f && Math.abs(dot(flatWorld(b, f), g.n)) < 0.97) g.twisted = true;
    spots.set(key(h), { n: g.n, off: g.o + s * lean(f, g.t), flat: f });
  }
  for (const b of bars.values()) {
    const at = [0, 1].map((e) => spots.get(`${b.id}|${e}`)), used = at[0] ?? at[1];
    if (!used || chords.has(b.id)) continue;
    const off = (s: Spot | undefined) => k3((s ?? used).n, (s ?? used).off), a = add(b.a, off(at[0])), z = add(b.b, off(at[1]));
    b.a = a; b.b = z; b.x = unit(sub(z, a)); b.length = length(sub(z, a)); b.y = acrossOf(b.y, b.x); b.z = cross(b.x, b.y);
  }
  return spots;
}

const hull = (pts: XY[]): XY[] => {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o: XY, a: XY, b: XY) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (l: XY[]) => { const h: XY[] = []; for (const q of l) { while (h.length > 1 && turn(h[h.length - 2]!, h[h.length - 1]!, q) <= 1e-9) h.pop(); h.push(q); } return h.slice(0, -1); };
  return [...half(p), ...half(p.reverse())];
};

/** The room another plate takes in the plane of this one, with the play a weld needs; none where it does not reach it. */
function cutBy(other: Plate, body: Plate): XY[] | null {
  const play = 0.004, near = (q: Vec3) => dot(sub(q, body.o), body.n), pts = [-1, 1].flatMap((s) => other.outline.map((q) => fromPlate(other, q, (s * other.t) / 2))), at = pts.map(near), half = body.t / 2, flat = Math.abs(dot(other.n, body.n)) > 0.9;
  if (flat || Math.max(...at) < -half || Math.min(...at) > half) return null;
  const n = other.outline.length, edges: Array<[number, number]> = other.outline.flatMap((_, i) => [[i, (i + 1) % n], [n + i, n + ((i + 1) % n)], [i, n + i]] as Array<[number, number]>), hits: Vec3[] = pts.filter((_, i) => Math.abs(at[i]!) <= half);
  for (const level of [-half, half]) for (const [i, j] of edges) { const a = at[i]! - level, b = at[j]! - level; if (a > 0 !== b > 0) hits.push(add(pts[i]!, k3(sub(pts[j]!, pts[i]!), a / (a - b)))); }
  const ring = hull(hits.map((q): XY => { const d = sub(q, body.o); return [dot(d, body.u), dot(d, body.v)]; }));
  if (ring.length < 3) return null;
  return hull(ring.flatMap((q) => [[-play, -play], [play, -play], [play, play], [-play, play]].map(([x, y]): XY => [q[0] + x!, q[1] + y!])));
}

/** Where a plate goes into the corner of two members: the corner, and as far along each of them as the bar it holds asks for. */
function cornerOf(g: Group, q: { h: Here; l: Layout; start: number; way: Vec3 }, on: Here, e: Here, hw: number): Vec3[] {
  const a = acrossOf(q.h.out, on.bar.x), b = faceOf(e, q.h.out), da = faceOf(on, q.h.out).d, db = b.kind === 'web' ? b.d : b.reach, u = on.bar.x, v = cross(g.n, u), [au, av, bu, bv] = [dot(a, u), dot(a, v), dot(b.n, u), dot(b.n, v)], den = au * bv - av * bu;
  if (Math.abs(den) < 0.3 || dot(q.h.out, b.n) < 0.05) return [];
  const c = along(g.p, [u, (da * bv - db * av) / den], [v, (au * db - bu * da) / den]), up = k3(u, Math.sign(dot(u, b.n))), side = unit(sub(a, k3(b.n, dot(a, b.n)))), stays = (h: Here, way: Vec3) => h.end === null || dot(h.out, way) > 0.3;
  if (!stays(on, up) || !stays(e, side)) return [];
  const ends = [-1, 1].map((k) => along(g.p, [q.h.out, q.start], [q.way, k * Math.max(hw, mm(q.l.h) / 2)])), near = (n: Vec3) => ends.reduce((m, p) => (dot(sub(p, c), n) < dot(sub(m, c), n) ? p : m));
  return [c, along(c, [up, Math.max(mm(q.l.h), dot(sub(near(a), c), up))]), along(c, [side, Math.max(0.06, dot(sub(near(b.n), c), side))])];
}

/** The plate of a group, its bars cut back to clear one another, bolted to it, and it welded to the bar that goes on. */
export function gusset(g: Group, bars: Bars, there: readonly Part[], floor: boolean): SteelJoint {
  const heavyOn = g.on !== null && !byGusset(g.on.bar), on = g.on, u = on ? on.bar.x : g.members[0]!.out, v = cross(g.n, u), o = along(g.p, [g.n, g.o]), flat2 = (q: Vec3): XY => { const d = sub(q, o); return [dot(d, u), dot(d, v)]; };
  const out: Made = { kind: 'gusset', parts: [], bolts: [], welds: [] }, pts: XY[] = [], half = (h: Here) => { const p = profileHere(h), q = acrossOf(cross(g.n, h.out), h.bar.x), b = bars.get(h.bar.id)!; return (Math.abs(dot(b.y, q)) * widthOf(p) + Math.abs(dot(b.z, q)) * depthOf(p)) / 2; };
  const plates: Array<{ h: Here; l: Layout; start: number; end: number; way: Vec3; line: number; /** Length of weld its design counts on, m. */ edge: number }> = [];
  const firm = [...(on ? [on] : []), ...g.edges.filter((e) => e !== on)];
  for (const h of g.members) {
    const l = g.layouts.get(key(h))!, b = bars.get(h.bar.id)!, hw = half(h), d = mm(l.d), le = Math.max(1.5 * d, 0.035), run = (l.rows - 1) * 3 * d, way = cross(g.n, h.out);
    let start = 0.03;
    const clear = (n: Vec3, reach: number) => { const sin = Math.max(0.17, dot(h.out, n)); start = Math.max(start, (reach + CLEAR + reachTo(b, flip(n)) - dot(sub(h.end ? b.b : b.a, g.p), n)) / sin); };
    for (const e of firm) { const n = acrossOf(h.out, e.bar.x), c = bars.get(e.bar.id)!; clear(n, byGusset(e.bar) ? reachTo(c, n) : faceOf(e, h.out).reach); }
    if (floor && h.out[2] > 0.05) clear([0, 0, 1], 0);
    if (g.own && dot(h.out, g.own) > 0.05) clear(g.own, 0);
    for (const m of g.members) if (m !== h) { const c = Math.max(-1, Math.min(1, dot(m.out, h.out))), a = Math.acos(c); if (a < 3) start = Math.max(start, (Math.max(hw, half(m)) + CLEAR / 2) / Math.tan(Math.max(0.15, a / 2))); }
    start = Math.min(start, h.bar.length * 0.3);
    const flat = flatsOf(b.profile)[0] ? flatsOf(b.profile).reduce((m, f) => (Math.abs(dot(flatWorld(b, f), g.n)) > Math.abs(dot(flatWorld(b, m), g.n)) ? f : m)) : null, line = flat ? dot(add(k3(b.y, flat.mid[0]), k3(b.z, flat.mid[1])), way) : 0, end = start + 2 * le + run, lap = along(o, [h.out, start]);
    plates.push({ h, l, start, end, way, line, edge: Math.max(mm(l.h), run + 2 * le) });
    const w = Math.max(mm(l.h) / 2, le);
    for (const [s, k] of [[end, w], [end, -w], [start + le, le], [start + le, -le]] as const) pts.push(flat2(along(o, [h.out, s], [way, k + line])));
    if (flat) {
      stopAt(b, h.end!, lap, h.out);
      const s = Math.sign(dot(sub(h.end ? b.b : b.a, o), g.n)) || 1;
      for (let i = 0; i < l.rows; i++) bolt(out, along(o, [h.out, start + le + i * 3 * d], [way, line], [g.n, (s * flat.t) / 2]), g.n, d, g.t + flat.t, [b], []);
    } else {
      const s = Math.sign(dot(sub(h.end ? b.b : b.a, o), g.n)) || 1, tip = end + 0.015, size = Math.max(hw + 0.015, le), slot = Math.max(0.08, 2 * hw), mid = along(o, [g.n, s * g.t]);
      const tongue = part('tongue', mid, h.out, way, g.t, [[start, -size], [tip + slot, -size], [tip + slot, size], [start, size]], h.bar.id);
      out.parts.push(tongue);
      stopAt(b, h.end!, along(o, [h.out, tip]), h.out);
      for (let i = 0; i < l.rows; i++) bolt(out, along(o, [h.out, start + le + i * 3 * d], [g.n, (s * g.t) / 2]), g.n, d, 2 * g.t, [], [tongue]);
      for (const k of [-1, 1]) out.welds.push({ a: along(mid, [h.out, tip], [way, k * hw]), b: along(mid, [h.out, tip + slot], [way, k * hw]), leg: mm(l.leg), p: g.n, q: k3(way, k) });
    }
  }
  if (g.twisted) out.why = 'skew';
  const body = part('plate', o, u, v, g.t, [], on?.bar.id);
  if (on) {
    const spans = plates.map(({ h, l }) => { const n = acrossOf(h.out, u), d = heavyOn ? faceOf(on, h.out).d : 0, k = dot(h.out, u) / Math.max(0.2, dot(h.out, n)); return { x: d * k, e: Math.max(mm(l.h), 0.08) / 2, n, d }; }), lo = Math.min(...spans.map((s) => s.x - s.e)), hi = Math.max(...spans.map((s) => s.x + s.e)), s0 = spans[0]!, b = bars.get(on.bar.id)!, back = heavyOn ? s0.d : -half(on) * 0.5, toe = along(o, [s0.n, back]);
    pts.push(flat2(along(toe, [u, lo])), flat2(along(toe, [u, hi])));
    if (heavyOn) for (const q of plates) for (const e of g.edges) if (e !== on) pts.push(...cornerOf(g, q, on, e, half(q.h)).map(flat2));
    body.outline = hull(pts);
    if (heavyOn) { body.outline = clipped(body, body.outline, { p: along(g.p, [s0.n, s0.d]), n: s0.n }); }
    else { const s = g.side, face = along(o, [g.n, (s * g.t) / 2]); for (const edge of [back, half(on) * 0.5]) out.welds.push({ a: along(face, [s0.n, edge], [u, lo]), b: along(face, [s0.n, edge], [u, hi]), leg: 0.004, p: k3(g.n, s), q: flip(s0.n) }); if (!flatsOf(b.profile).length) out.why = 'skew'; }
    for (const e of g.edges) if (e !== on) { const n = acrossOf(plates[0]!.h.out, e.bar.x), f = faceOf(e, n); body.outline = clipped(body, body.outline, { p: along(g.p, [f.n, f.kind === 'web' ? f.d : f.reach]), n: f.n }); }
  } else body.outline = hull(pts);
  if (floor) body.outline = clipped(body, body.outline, { p: g.p, n: [0, 0, 1] });
  if (g.own) body.outline = clipped(body, body.outline, { p: g.p, n: g.own });
  body.outline = without(body.outline, there.flatMap((p) => { const c = cutBy(p, body); return c ? [c] : []; }));
  const ups = new Map<string, number>();
  if (on && heavyOn) {
    for (const e of [on, ...g.edges.filter((q) => q !== on)]) {
      const dir = acrossOf(plates[0]!.h.out, e.bar.x), f = faceOf(e, dir), [n, d] = e === on ? [dir, f.d] : [f.n, f.kind === 'web' ? f.d : f.reach], face = along(g.p, [n, d]);
      body.outline.forEach((q, i) => {
        const a = fromPlate(body, q), b = fromPlate(body, body.outline[(i + 1) % body.outline.length]!), L = length(sub(b, a)), mid = along(k3(add(a, b), 0.5), [n, -0.003]);
        if (L < 0.02 || [a, b].some((w) => Math.abs(dot(sub(w, face), n)) > 1.5e-3)) return;
        const held = [e, ...g.heavy.filter((h) => h !== e)].find((h) => inSteel(bars.get(h.bar.id)!, mid));
        if (!held) return;
        ups.set(held.bar.id, (ups.get(held.bar.id) ?? 0) + L);
        for (const k of [-1, 1]) out.welds.push({ a: add(a, k3(g.n, (k * g.t) / 2)), b: add(b, k3(g.n, (k * g.t) / 2)), leg: mm(plates[0]!.l.leg), p: n, q: k3(g.n, k) });
      });
    }
    const most = [...ups].sort((a, b) => b[1] - a[1])[0];
    if (most) body.of = ups.has(on.bar.id) ? on.bar.id : most[0]; else { delete body.of; out.why = 'noDetail'; }
  }
  for (const b of out.bolts) { const q = sub(b.at, o); body.bores.push({ at: [dot(q, u), dot(q, v)], d: b.d + 0.002 }); }
  out.parts.unshift(body);
  const worst = plates.map((p) => p.l).sort((p, q) => rank(q) - rank(p))[0]!;
  const has = [...ups.values()].reduce((s, v) => s + v, 0), asks = plates.reduce((s, p) => s + p.edge, 0);
  out.layout = has > 0 && has < asks ? shorter(worst, asks / has) : worst;
  return made(`j${g.node}g${g.members[0]!.bar.id}`, g.node, g.p, on?.bar.id ?? null, g.members.map((h) => h.bar.id), out);
}
/** A design with less weld than it counts on, by how many times. */
function shorter(l: Layout, k: number): Layout {
  const checks = l.design.checks.map((c) => (c.labelKey === 'joint.typ.check.weld' ? { ...c, capacity: c.capacity / k, ratio: c.ratio * k } : c));
  return { ...l, design: { ...l.design, checks, state: l.design.state === 'designed' && checks.some((c) => c.ratio > 1 + 1e-9) ? 'exceeded' : l.design.state } };
}
const rank = (l: Layout) => (l.design.state === 'unresolved' ? 1e6 : 0) + Math.max(0, ...l.design.checks.map((c) => c.ratio));

/** Two bars of a cross that pass back to back, with a washer plate between them and a bolt through both. */
export function crossed(c: ReturnType<typeof crossingsOf>[number], bars: Bars): SteelJoint {
  const a = bars.get(c.a.id)!, b = bars.get(c.b.id)!, n = normalOf(a.x, b.x)!, da = dot(sub(closest(a, c.at), c.at), n), db = dot(sub(closest(b, c.at), c.at), n), way = db > da ? 1 : -1, facing = (m: FabBar, k: number) => flatsOf(m.profile).find((f) => dot(flatWorld(m, f), n) * k > 0.9), fa = facing(a, way), fb = facing(b, -way);
  const id = `x${c.a.id}${c.b.id}`, ids = [c.a.id, c.b.id];
  if (!fa || !fb) return { id, node: null, at: c.at, kind: 'open', on: null, bars: ids, parts: [], bolts: [], welds: [], state: 'open', why: 'tubesCross' };
  const ya = da + way * fa.d, yb = db - way * fb.d, t = (yb - ya) * way, out: Made = { kind: 'crossing', parts: [], bolts: [], welds: [] };
  if (t < 0.002 || t > 0.06) out.why = 'passes';
  else {
    // The bolt goes where the middles of the two flats cross, which in an angle is well off its axis.
    const offA = dot(middleOf(a, fa), cross(n, a.x)), offB = dot(middleOf(b, fb), cross(n, b.x)), mid = along(c.at, [n, (ya + yb) / 2], [b.x, offA / dot(b.x, cross(n, a.x))], [a.x, offB / dot(a.x, cross(n, b.x))]), u = a.x, v = cross(n, u), s = 0.03;
    if (Math.min(fa.w, fb.w) / 2 < EDGE) out.why = 'noDetail';
    out.parts.push(part('filler', mid, u, v, t, [[-s, -s], [s, -s], [s, s], [-s, s]])); bolt(out, mid, n, 0.016, t + fa.t + fb.t, [a, b], out.parts);
  }
  const joint = made(id, null, c.at, null, ids, out);
  if (!out.bolts.length || out.why) return joint;
  const pulls = [netTension(c.a, fa.t, 16), netTension(c.b, fb.t, 16)];
  if (pulls.some((p) => p === null)) return joint;
  const ratio = Math.max(...(pulls as number[]));
  return solved() ? { ...joint, ratio, state: ratio > 1 ? 'over' : 'holds' } : { ...joint, state: 'unread' };
}
/** From the centre of an M16 to a rolled edge, m: Table J.3.4. */
const EDGE = 0.022;
const middleOf = (b: FabBar, f: Flat): Vec3 => add(k3(b.y, f.mid[0]), k3(b.z, f.mid[1]));
const closest = (b: FabBar, p: Vec3): Vec3 => along(b.a, [b.x, dot(sub(p, b.a), b.x)]);
