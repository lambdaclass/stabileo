import { modelStore } from '../../store/model.svelte';
import { dot, type Vec3 } from '../solids';
import { light, nodePoint, steelBars, type Bar } from './bars';
import { contextAt, layoutFor, type Layout } from './design';
import { along, fabOf, k3, stopAt, type FabBar } from './fab';
import { byGusset, faceOf, profileHere, upOf } from './face';
import { apex, base, butt, cap, endPlate, finPlate, headOf, made, mm, splice, type Made } from './frames';
import { crossed, crossingsOf, groupsAt, gusset, settle } from './gussets';
import { carrierOf, meetingsOf, partAll, reachAt, seatsOf, type Here } from './meet';
import { lay, seat } from './seats';
import { depthOf, widthOf } from './profile';
import type { JointWhy, Part, SteelJoint, SteelModel } from './types';

const none = (why: JointWhy): Made => ({ kind: 'open', parts: [], bolts: [], welds: [], why });
const alike = (a: Here, b: Here) => { const p = profileHere(a), q = profileHere(b); return Math.abs(depthOf(p) - depthOf(q)) < 2e-3 && Math.abs(widthOf(p) - widthOf(q)) < 2e-3 && p.shape === q.shape; };

/** How a bar that stops at another one is held by it. */
function joint(h: Here, on: Here, node: Vec3, all: readonly Here[], bars: ReadonlyMap<string, FabBar>): Made {
  const ctx = (of: readonly Here[]) => contextAt(h.node, [...new Set(of.flatMap((o) => (o.end === null ? o.bar.elements.filter((_, i) => o.bar.nodes[i] === h.node || o.bar.nodes[i + 1] === h.node) : [o.element])))]), size = (k: Parameters<typeof layoutFor>[0], of = all): Layout => layoutFor(k, ctx(of), h.element), line = dot(h.out, on.out);
  if (on.end !== null && line < -0.94 && h.bar.role !== 'column') {
    const tilt = Math.acos(Math.min(1, -line));
    if (!alike(h, on)) return none('noDetail');
    if (h.bar.released[h.end!] || on.released) return none('noDetail');
    return tilt < 0.035 ? (profileHere(h) === h.bar.profile && h.bar.profile === h.bar.end && on.bar.profile === on.bar.end ? splice(h, on, node, size('splice'), bars) : butt(h, on, node, bars)) : apex(h, on, node, size('apex'), bars);
  }
  if (Math.abs(line) > 0.94) return h.bar.role === 'column' && alike(h, on) ? splice(h, on, node, size('splice'), bars) : none('noDetail');
  if (light(on.bar.profile)) return none('noDetail');
  if (h.bar.role === 'column' && on.bar.role !== 'column' && h.out[2] < 0) return cap(h, on, node, bars);
  const f = faceOf(on, h.out), skew = dot(h.out, f.n);
  if (skew < 0.5) return none('skew');
  if (f.kind === 'round' || profileHere(h).walls.length === 0) return none('noDetail');
  const rigid = !h.released;
  if (rigid && f.kind !== 'web') { const top = on.end !== null && on.bar.role === 'column'; return endPlate(h, on, node, size(top ? 'knee' : 'endPlate'), bars, top ? 'knee' : 'endPlate'); }
  const m = finPlate(h, on, node, size('shearTab', all.filter((o) => o === h || o === on || o.end === null || o.released || o.bar.role === 'column')), bars);
  return rigid ? { ...m, why: 'rigidAsPinned' } : m;
}

/** The steel of the model as it is built: what goes on, what is cut, and what holds each meeting together. */
export function buildSteel(): SteelModel {
  const { bars: whole, left } = steelBars();
  if (!whole.length) return { bars: new Map(), joints: [], left };
  const pts = [...modelStore.nodes.values()], middle: Vec3 = [pts.reduce((t, { x }) => t + x, 0) / pts.length, pts.reduce((t, { y }) => t + y, 0) / pts.length, 0];
  const lying = seatsOf(meetingsOf(whole), whole, middle), parted = partAll(whole, new Set(lying.keys())), meet = meetingsOf(parted), bars = new Map(parted.map((b) => [b.id, fabOf(b)])), joints: SteelJoint[] = [], head = new Map<number, { over: number; /** The bar whose end plate it lies on. */ land: string | null }>();
  const supported = new Set([...modelStore.supports.values()].map((s) => s.nodeId)), frames = new Map<number, { here: Here[]; on: Here | undefined }>();
  for (const [node, list] of meet) { const here = list.filter((h) => !lying.has(h.bar.id)); frames.set(node, { here, on: carrierOf(here) }); }
  const crossings = crossingsOf(parted.filter((b) => !lying.has(b.id))), groups = [...frames].flatMap(([node, { here, on }]) => groupsAt(node, here, on, meet.get(node)!.filter((h) => lying.has(h.bar.id)), supported.has(node)));
  settle(groups, bars, crossings);
  for (const [node, { here, on }] of frames) {
    if (!on) continue;
    const p = nodePoint(node)!, heavy = here.filter((h) => !byGusset(h.bar));
    if (supported.has(node)) {
      const col = heavy.find((h) => h.bar.role === 'column' && h.end !== null && h.out[2] > 0);
      if (col) { const ctx = contextAt(node, [...new Set(here.map((h) => h.element))]); joints.push(made(`j${node}b`, node, p, null, [col.bar.id], base(col, p, layoutFor(ctx.support === 'fixed' ? 'baseFixed' : 'basePinned', ctx, col.element), bars))); }
      else joints.push(made(`j${node}b`, node, p, null, here.map((h) => h.bar.id), none('bearing')));
    }
    const done = new Set<string>();
    for (const h of heavy) {
      if (h === on || h.end === null || done.has(h.bar.id)) continue;
      done.add(h.bar.id);
      const m = byGusset(on.bar) ? none('noDetail') : joint(h, on, p, here, bars);
      if (m.kind === 'knee') {
        const up = upOf(h.bar), over = Math.max(0, (mm(m.layout!.h) - depthOf(profileHere(h))) / 2);
        if (dot(on.out, up) < 0 && !head.has(node)) { head.set(node, { over: over + 0.008, land: on.bar.id }); m.parts.push(headOf(on, h, p, over, bars)); }
      }
      if (m.kind === 'apex') head.set(node, { over: Math.max(0, (mm(m.layout!.h) - depthOf(profileHere(h))) / 2), land: null });
      joints.push(made(`j${node}${h.bar.id}`, node, p, on.bar.id, [h.bar.id], m));
    }
    for (const h of here) if (h.end === null && h !== on && !byGusset(h.bar)) joints.push(made(`j${node}${h.bar.id}`, node, p, on.bar.id, [h.bar.id], none('passes')));
  }
  const at = new Map<number, Part[]>(), standing = (node: number, parts: readonly Part[]) => at.set(node, [...(at.get(node) ?? []), ...parts]);
  for (const j of joints) if (j.node !== null) standing(j.node, j.parts);
  for (const g of groups) { const j = gusset(g, bars, at.get(g.node) ?? [], supported.has(g.node)); standing(g.node, j.parts); joints.push(j); }
  for (const c of crossings) joints.push(crossed(c, bars));
  for (const [id, seats] of lying) {
    const b = bars.get(id);
    if (!b) continue;
    for (const end of [0, 1] as const) { const s = seats.find((q) => q.node === b.nodes[end ? b.nodes.length - 1 : 0]); if (s && !goesPast(parted, b, end)) { const host = meet.get(s.node)!.find((h) => s.hosts.includes(h.bar.id) || s.hosts.some((q) => sameSteel(whole, q, h.bar)))!, way = end ? b.x : k3(b.x, -1); stopAt(b, end, along(nodePoint(s.node)!, [way, reachAt(host, way) + 0.06]), way); } }
    const rise = lay(b, seats, (s) => head.get(s.node)?.over ?? 0);
    for (const s of seats) { const host = meet.get(s.node)!.find((h) => s.hosts.some((q) => h.bar.id === q || sameSteel(whole, q, h.bar))); if (host) joints.push(seat(b, s, host, rise, s.rise + (head.get(s.node)?.land ? head.get(s.node)!.over : 0), bars, head.get(s.node)?.land ?? undefined, meet.get(s.node)!.flatMap((h) => (s.hosts.some((q) => h.bar.id === q || sameSteel(whole, q, h.bar)) ? [bars.get(h.bar.id)!] : [])), endFrom(b, s.node, host))); }
  }
  return { bars, joints, left };
}
/** How far past a node a bar that stops there reaches, m; null where it runs on. */
const endFrom = (b: Bar, node: number, host: Here): number | null => { const i = b.nodes.indexOf(node); return i > 0 && i < b.nodes.length - 1 ? null : reachAt(host, i ? b.x : k3(b.x, -1)) + 0.06; };
/** Whether another bar goes on from where one ends, in the same line. */
const goesPast = (all: readonly Bar[], b: Bar, end: 0 | 1): boolean => { const n = b.nodes[end ? b.nodes.length - 1 : 0]!; return all.some((o) => o.id !== b.id && (o.nodes[0] === n || o.nodes[o.nodes.length - 1] === n) && Math.abs(dot(o.x, b.x)) > 0.99); };
const sameSteel = (whole: readonly Bar[], id: string, b: Bar): boolean => whole.some((w) => w.id === id && w.elements.includes(b.elements[0]!));
