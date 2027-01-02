import { add, dot, sub, unit, type Vec3 } from '../solids';
import { nodePoint, pointOn, reachTo } from './bars';
import { acrossOf, along, inSteel, k3, rect, type FabBar } from './fab';
import { bolt, made, part, type Bars, type Made } from './frames';
import { profileAt, reachAt, type Here, type Seat } from './meet';
import { depthOf } from './profile';
import { cleatOf, SEAT_BOLTS, type Cleat } from './seat-check';
import type { SteelJoint } from './types';

/** Lays a bar on the ones that carry it: moved out by what both reach, over the highest of them. One the calculation already has there only goes over the plates it does not know of. */
export function lay(b: FabBar, seats: readonly Seat[], over: (s: Seat) => number): number {
  const n = seats[0]!.n;
  const own = Math.max(...b.profile.rings.flatMap((r) => r.outer.map((q) => -(q[0] * dot(b.y, n) + q[1] * dot(b.z, n))))), rise = Math.max(...seats.map((s) => s.rise + over(s))) + own;
  const at = b.placed ? dot(sub(b.a, nodePoint(b.nodes[0]!)!), n) : 0;
  if (rise - at < 1e-3) return at;
  b.move = k3(n, rise - at);
  return rise;
}

/** What holds a purlin or a girt on the bar under it: a cleat against its web, or bolts through the two flanges. */
export function seat(b: FabBar, s: Seat, host: Here, rise: number, land: number, bars: Bars, cap: string | undefined, under: readonly FabBar[], end: number | null): SteelJoint {
  let held: Cleat | undefined;
  const node = nodePoint(s.node)!, h = bars.get(host.bar.id)!, p = b.profile, q = profileAt(host.bar, s.node), { n } = s, out: Made = { kind: 'seat', parts: [], bolts: [], welds: [] }, axis = add(pointOn(b, b.at[b.nodes.indexOf(s.node)]!), b.move), own = -Math.min(...p.rings.flatMap((r) => r.outer.map((c) => c[0] * dot(b.y, n) + c[1] * dot(b.z, n)))), foot = along(axis, [n, -own]), web = p.walls.find((w) => w.role === 'web'), upright = Math.abs(dot(b.z, n)) > 0.7;
  const wide = Math.min(0.12, Math.max(0.05, reachAt(host, b.x) + reachAt(host, k3(b.x, -1)))), gap = rise - own - land;
  if (!web) out.kind = 'open', out.why = 'noDetail';
  else if (p.shape === 'i' && upright) {
    const way = dot(b.z, n) > 0 ? b.y : k3(b.y, -1);
    for (const k of [-1, 1]) bolt(out, along(foot, [way, k * (p.y1 - p.y0) * 0.28], [n, (p.tf - q.tf) / 2]), n, 0.016, p.tf + q.tf + Math.max(0, gap), [b, h], []);
  } else if (upright) {
    const back = web.c[0] >= 0 && p.shape === 'channel' ? 1 : -1, D = depthOf(p), side = k3(b.y, back), up = k3(b.z, dot(b.z, n) < 0 ? -1 : 1), face = along(axis, [b.y, web.c[0]], [side, p.tw / 2]);
    const planes = cap ? [{ m: n, d: land }] : under.map((h) => { const m = acrossOf(n, h.x); return { m, d: reachTo({ ...h, profile: profileAt(h, s.node) }, m) }; });
    const down = (p: Vec3, t: number) => Math.min(...planes.map(({ m, d }) => (d - dot(sub(p, node), m) + (Math.abs(dot(side, m)) * t) / 2) / dot(up, m)));
    const c = held = cleatOf(b, { node: s.node, host: h, tf: q.tf, width: wide, reach: -down(face, 0), room: D - 2 * p.tf, end, up: n, side: unit(sub(side, k3(n, dot(side, n)))), arm: sub(pointOn(b, b.at[b.nodes.indexOf(s.node)]!), node) });
    const at = along(face, [side, c.t / 2]), low = down(at, c.t), top = Math.min(D / 2 - p.tf, c.pitch / 2 + 1.5 * c.d), cleat = part('cleat', at, b.x, up, c.t, rect(-wide / 2, wide / 2, low, top)), toe = along(at, [up, low], [n, -0.003]), onto = cap ?? under.find((q) => inSteel(q, toe, 4e-3))?.id;
    if (onto) cleat.of = onto; else out.why = 'noDetail';
    out.parts.push(cleat);
    for (const k of [-1, 1]) bolt(out, along(face, [side, (c.t - p.tw) / 2], [up, (k * c.pitch) / 2]), side, c.d, c.t + p.tw, [b], [cleat]);
    for (const k of [-1, 1]) out.welds.push({ a: along(at, [b.x, -wide / 2], [up, low], [side, (k * c.t) / 2]), b: along(at, [b.x, wide / 2], [up, low], [side, (k * c.t) / 2]), leg: c.leg, p: n, q: k3(side, k) });
  } else if (dot(b.y, n) * web.c[0] < 0) for (const k of [-1, 1]) bolt(out, along(foot, [b.z, k * depthOf(p) * 0.25], [n, (p.tw - q.tf) / 2]), n, 0.012, p.tw + q.tf, [b, h], []);
  else out.kind = 'open', out.why = 'noDetail';
  const joint = made(`j${s.node}s${b.id}`, s.node, node, host.bar.id, [b.id], out);
  if (!b.placed && !b.toward && joint.state !== 'open') return { ...joint, off: rise, side: n, out: s.out, state: 'open', why: 'sideNotStated' };
  const { state, ratio, reason } = held && !joint.why ? held : joint;
  const above = b.placed ? dot(b.move, n) : 0;
  return { ...joint, off: rise, side: n, out: s.out, state, ...(above > 0.01 ? { above } : {}), ...(ratio !== undefined ? { ratio } : {}), ...(reason ? { reason } : {}), ...(held ? { grade: SEAT_BOLTS, ...(held.checks ? { checks: held.checks } : {}) } : {}) };
}
