import { modelStore } from '../../store/model.svelte';
import { crossing, CUT_TOL } from '../edit/cut-members';
import { PHYSICAL_GROUP_KIND } from '../physical/types';
import { plateSurfaceOf } from '../physical/plate';
import { wallStorey } from '../building/wall-on-plan';
import { circulationsOnSlabs } from '../building/review';
import { REACH_M } from '../building/plan-supports';
import { slabOutlines } from '../building/slab-outlines';
import { insidePolygon } from '../building/slab-panels';

export type JointKind = 'nodeOnBar' | 'barsCross' | 'freeEnd' | 'barToWall' | 'stairOnSlab';
export type P3 = { x: number; y: number; z: number };
type End = 'nodeI' | 'nodeJ';

/** What a fix needs, measured on the model as found: ids that a fix before it may change are found again by where they were. */
export type JointFix =
  | { kind: 'nodeOnBar'; bar: number; line: [P3, P3]; nodes: number[] }
  | { kind: 'barsCross'; a: number; b: number; lines: [[P3, P3], [P3, P3]]; point: P3 }
  | { kind: 'freeEnd'; element: number; end: End; node: number; drawn: P3; bar: number; line: [P3, P3]; foot: P3; toEnd?: number }
  | { kind: 'barToWall'; element: number; end: End; node: number; drawn: P3; walls: number[]; point: P3 }
  | { kind: 'stairOnSlab'; group: number };

export interface JointFinding {
  key: string;
  kind: JointKind;
  /** What Stabileo would do: one it is sure of. A crossing of braces, often meant to pass, is not. */
  recommended: boolean;
  /** It stops the analysis as it is. */
  blocking: boolean;
  /** Where the view marks it. */
  at: P3;
  elements: number[];
  nodes: number[];
  shells: string[];
  /** The members, wall, stair or slab it names, in the order its sentence reads them. */
  names: string[];
  /** How far apart, m: an end from the member it reaches, or from the wall's node it was put on. */
  gap?: number;
  /** How many nodes a member passes. */
  count?: number;
  /** Why it cannot be fixed from here, as a message key. */
  blocked?: string;
  fix: JointFix;
}

const END_T = 1e-6;
/** An end this far along a wall from the wall's node it hangs on is not where it was drawn, m. */
const WALL_SLIP = 0.02;
const SIN_5 = Math.sin(Math.PI / 36);

const p3 = (n: { x: number; y: number; z?: number }): P3 => ({ x: n.x, y: n.y, z: n.z ?? 0 });
const sub = (a: P3, b: P3): P3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add = (a: P3, b: P3): P3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const mul = (a: P3, k: number): P3 => ({ x: a.x * k, y: a.y * k, z: a.z * k });
const dot = (a: P3, b: P3) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a: P3) => Math.hypot(a.x, a.y, a.z);
const lerp = (a: P3, b: P3, t: number): P3 => add(a, mul(sub(b, a), t));

/** Segments by the cells of a uniform grid their box covers; one that covers too many is kept apart and always offered. */
class SegmentGrid {
  private cells = new Map<string, number[]>();
  private wide: number[] = [];
  constructor(private h: number) {}
  private k(v: number) { return Math.floor(v / this.h); }
  add(id: number, a: P3, b: P3, pad: number) {
    const lo = [this.k(Math.min(a.x, b.x) - pad), this.k(Math.min(a.y, b.y) - pad), this.k(Math.min(a.z, b.z) - pad)];
    const hi = [this.k(Math.max(a.x, b.x) + pad), this.k(Math.max(a.y, b.y) + pad), this.k(Math.max(a.z, b.z) + pad)];
    if ((hi[0]! - lo[0]! + 1) * (hi[1]! - lo[1]! + 1) * (hi[2]! - lo[2]! + 1) > 512) { this.wide.push(id); return; }
    for (let i = lo[0]!; i <= hi[0]!; i++) for (let j = lo[1]!; j <= hi[1]!; j++) for (let l = lo[2]!; l <= hi[2]!; l++) {
      const key = `${i},${j},${l}`;
      const list = this.cells.get(key);
      if (list) list.push(id); else this.cells.set(key, [id]);
    }
  }
  near(p: P3): number[] {
    return [...(this.cells.get(`${this.k(p.x)},${this.k(p.y)},${this.k(p.z)}`) ?? []), ...this.wide];
  }
}

interface Bar { id: number; a: P3; b: P3; A: P3; B: P3; half: number; name: string }

function memberNames(): Map<number, string> {
  const out = new Map<number, string>();
  for (const g of modelStore.model.groups.values()) if (g.kind === PHYSICAL_GROUP_KIND) for (const id of g.members.elements ?? []) out.set(id, g.name);
  return out;
}

function drawnEnd(e: { offset?: { frame: string; i?: P3; j?: P3 } }, end: End, at: P3): P3 | null {
  const o = e.offset;
  const v = end === 'nodeI' ? o?.i : o?.j;
  if (!o || !v) return at;
  if (o.frame !== 'global') return Math.hypot(v.x, v.y, v.z) < 1e-9 ? at : null;
  return add(at, v);
}

/** The nodes a constraint ties, whatever its kind. */
function constrainedNodes(): Set<number> {
  const out = new Set<number>();
  for (const c of modelStore.constraints as unknown as Array<Record<string, unknown>>) {
    for (const k of ['masterNode', 'slaveNode', 'nodeA', 'nodeB', 'node']) if (typeof c[k] === 'number') out.add(c[k] as number);
    for (const id of (c.slaveNodes as number[] | undefined) ?? []) out.add(id);
    for (const t of (c.terms as Array<{ nodeId: number }> | undefined) ?? []) out.add(t.nodeId);
  }
  return out;
}

/**
 * Every joint the model leaves open: members that pass a node or cross without sharing one, free
 * ends that stop at a member or a little past it, members put on a wall's nearest node away from
 * where they reach it, and stairs resting on a slab whose mesh they do not share. It reads the
 * model and changes nothing.
 */
export function findJoints(): JointFinding[] {
  const out: JointFinding[] = [];
  const nodes = modelStore.nodes;
  if (!modelStore.elements.size && !modelStore.model.groups.size) return out;
  const names = memberNames();
  const label = (id: number) => names.get(id) ?? modelStore.elements.get(id)?.name ?? `#${id}`;
  const sections = modelStore.sections;
  const bars: Bar[] = [];
  const degree = new Map<number, number>();
  for (const e of modelStore.elements.values()) {
    degree.set(e.nodeI, (degree.get(e.nodeI) ?? 0) + 1);
    degree.set(e.nodeJ, (degree.get(e.nodeJ) ?? 0) + 1);
    if (e.type !== 'frame') continue;
    const ni = nodes.get(e.nodeI), nj = nodes.get(e.nodeJ);
    if (!ni || !nj) continue;
    const a = p3(ni), b = p3(nj);
    const A = drawnEnd(e as never, 'nodeI', a), B = drawnEnd(e as never, 'nodeJ', b);
    if (!A || !B || len(sub(b, a)) < 1e-9) continue;
    const s = sections.get(e.sectionId);
    bars.push({ id: e.id, a, b, A, B, half: Math.max(s?.b ?? s?.h ?? 0.2, 0) / 2, name: label(e.id) });
  }
  const byId = new Map(bars.map((b) => [b.id, b]));
  const inShell = new Set<number>();
  for (const s of modelStore.quads.values()) for (const n of s.nodes) inShell.add(n);
  for (const s of modelStore.plates.values()) for (const n of s.nodes) inShell.add(n);
  const supported = new Set([...modelStore.supports.values()].map((s) => s.nodeId));
  const tied = constrainedNodes();
  const used = new Set<number>([...degree.keys(), ...inShell, ...supported]);

  const grid = new SegmentGrid(1);
  for (const b of bars) {
    const ps = [b.a, b.b, b.A, b.B];
    grid.add(b.id, { x: Math.min(...ps.map((p) => p.x)), y: Math.min(...ps.map((p) => p.y)), z: Math.min(...ps.map((p) => p.z)) }, { x: Math.max(...ps.map((p) => p.x)), y: Math.max(...ps.map((p) => p.y)), z: Math.max(...ps.map((p) => p.z)) }, REACH_M);
  }

  nodesOnBars(out, bars, byId, grid, used);
  barCrossings(out, bars, used);
  freeEnds(out, byId, grid, { degree, inShell, supported, tied, label });
  barsOnWalls(out, label);
  stairsOnSlabs(out);
  // An end run a little past the member it stops at crosses it: framing the end in is the joint.
  const framed = new Set(out.filter((f) => f.kind === 'freeEnd').map((f) => [...f.elements].sort((x, y) => x - y).join(':')));
  const covered = pendingSlabs();
  return out.flatMap((f) => {
    if (f.kind === 'barsCross' && framed.has([...f.elements].sort((x, y) => x - y).join(':'))) return [];
    if (f.kind === 'barsCross' && covered(f.at)) return [];
    if (f.fix.kind === 'nodeOnBar') {
      const left = f.fix.nodes.filter((n) => !covered(p3(modelStore.nodes.get(n)!)));
      if (!left.length) return [];
      if (left.length < f.fix.nodes.length) return [{ ...f, nodes: left, count: left.length, at: p3(modelStore.nodes.get(left[0]!)!), key: `nodeOnBar:${f.fix.bar}:${[...left].sort((x, y) => x - y).join(',')}`, fix: { ...f.fix, nodes: left } }];
    }
    return [f];
  });
}

function nodesOnBars(out: JointFinding[], bars: readonly Bar[], byId: Map<number, Bar>, grid: SegmentGrid, used: ReadonlySet<number>) {
  const hits = new Map<number, number[]>();
  for (const id of used) {
    const n = modelStore.nodes.get(id);
    if (!n) continue;
    const p = p3(n);
    for (const bid of grid.near(p)) {
      const b = byId.get(bid)!;
      const e = modelStore.elements.get(bid)!;
      if (id === e.nodeI || id === e.nodeJ) continue;
      const ab = sub(b.b, b.a), L2 = dot(ab, ab);
      const t = dot(sub(p, b.a), ab) / L2;
      if (t <= END_T || t >= 1 - END_T || len(sub(p, lerp(b.a, b.b, t))) > CUT_TOL) continue;
      const list = hits.get(bid);
      if (list) { if (!list.includes(id)) list.push(id); } else hits.set(bid, [id]);
    }
  }
  for (const b of bars) {
    const on = hits.get(b.id);
    if (!on) continue;
    const at = p3(modelStore.nodes.get(on[0]!)!);
    out.push({
      key: `nodeOnBar:${b.id}:${[...on].sort((x, y) => x - y).join(',')}`, kind: 'nodeOnBar', recommended: true, blocking: false, at,
      elements: [b.id], nodes: on, shells: [], names: [b.name], count: on.length,
      fix: { kind: 'nodeOnBar', bar: b.id, line: [b.a, b.b], nodes: on },
    });
  }
}

function barCrossings(out: JointFinding[], bars: readonly Bar[], used: ReadonlySet<number>) {
  const order = bars.map((b) => ({ b, lo: Math.min(b.a.x, b.b.x), hi: Math.max(b.a.x, b.b.x) })).sort((p, q) => p.lo - q.lo);
  const atNode = new Set<string>();
  const key = (p: P3) => `${Math.round(p.x / CUT_TOL)},${Math.round(p.y / CUT_TOL)},${Math.round(p.z / CUT_TOL)}`;
  for (const id of used) { const n = modelStore.nodes.get(id); if (n) atNode.add(key(p3(n))); }
  for (let i = 0; i < order.length; i++) {
    const P = order[i]!.b, eP = modelStore.elements.get(P.id)!;
    for (let j = i + 1; j < order.length && order[j]!.lo <= order[i]!.hi + CUT_TOL; j++) {
      const Q = order[j]!.b, eQ = modelStore.elements.get(Q.id)!;
      if ([eP.nodeI, eP.nodeJ].some((n) => n === eQ.nodeI || n === eQ.nodeJ)) continue;
      if (Math.max(P.a.y, P.b.y) < Math.min(Q.a.y, Q.b.y) - CUT_TOL || Math.max(Q.a.y, Q.b.y) < Math.min(P.a.y, P.b.y) - CUT_TOL) continue;
      if (Math.max(P.a.z, P.b.z) < Math.min(Q.a.z, Q.b.z) - CUT_TOL || Math.max(Q.a.z, Q.b.z) < Math.min(P.a.z, P.b.z) - CUT_TOL) continue;
      const c = crossing([P.a.x, P.a.y, P.a.z], [P.b.x, P.b.y, P.b.z], [Q.a.x, Q.a.y, Q.a.z], [Q.b.x, Q.b.y, Q.b.z]);
      if (!c || c.s <= END_T || c.s >= 1 - END_T || c.t <= END_T || c.t >= 1 - END_T) continue;
      const point = lerp(P.a, P.b, c.s);
      // Where a node is already there, the members passing it are named by `nodeOnBar`.
      if (atNode.has(key(point))) continue;
      const level = (b: Bar) => Math.abs(b.a.z - b.b.z) < 1e-3;
      const [x, y] = P.id < Q.id ? [P, Q] : [Q, P];
      out.push({
        key: `barsCross:${x.id}:${y.id}`, kind: 'barsCross', recommended: level(P) && level(Q), blocking: false, at: point,
        elements: [x.id, y.id], nodes: [], shells: [], names: [x.name, y.name],
        fix: { kind: 'barsCross', a: x.id, b: y.id, lines: [[x.a, x.b], [y.a, y.b]], point },
      });
    }
  }
}

function freeEnds(out: JointFinding[], byId: Map<number, Bar>, grid: SegmentGrid, ctx: { degree: Map<number, number>; inShell: Set<number>; supported: Set<number>; tied: Set<number>; label: (id: number) => string }) {
  for (const e of modelStore.elements.values()) {
    if (e.type !== 'frame') continue;
    for (const end of ['nodeI', 'nodeJ'] as const) {
      const node = e[end];
      if (ctx.degree.get(node) !== 1 || ctx.inShell.has(node) || ctx.supported.has(node) || ctx.tied.has(node)) continue;
      const n = modelStore.nodes.get(node), o = modelStore.nodes.get(end === 'nodeI' ? e.nodeJ : e.nodeI);
      if (!n || !o) continue;
      const drawn = drawnEnd(e as never, end, p3(n));
      const other = drawnEnd(e as never, end === 'nodeI' ? 'nodeJ' : 'nodeI', p3(o));
      if (!drawn || !other) continue;
      const dir = sub(drawn, other), dl = len(dir);
      if (dl < 1e-9) continue;
      let best: { bar: Bar; t: number; d: number } | null = null;
      for (const bid of grid.near(drawn)) {
        if (bid === e.id) continue;
        const b = byId.get(bid)!;
        const AB = sub(b.B, b.A), L2 = dot(AB, AB);
        const t = dot(sub(drawn, b.A), AB) / L2;
        if (t < -1e-9 || t > 1 + 1e-9) continue;
        const d = len(sub(drawn, lerp(b.A, b.B, t)));
        const reach = Math.min(REACH_M, b.half + 0.05);
        if (d <= CUT_TOL || d > reach) continue;
        const s = len(crossV(dir, AB)) / (dl * Math.sqrt(L2));
        if (s < SIN_5) continue;
        const farOther = len(sub(other, lerp(b.A, b.B, Math.max(0, Math.min(1, dot(sub(other, b.A), AB) / L2)))));
        if (farOther <= d) continue;
        if (!best || d < best.d) best = { bar: b, t, d };
      }
      if (!best) continue;
      const b = best.bar, eb = modelStore.elements.get(b.id)!;
      const Lb = len(sub(b.B, b.A));
      const reach = Math.min(REACH_M, b.half + 0.05);
      const toEnd = best.t * Lb <= reach ? eb.nodeI : (1 - best.t) * Lb <= reach ? eb.nodeJ : undefined;
      const foot = toEnd !== undefined ? p3(modelStore.nodes.get(toEnd)!) : lerp(b.a, b.b, best.t);
      out.push({
        key: `freeEnd:${e.id}:${end}:${b.id}`, kind: 'freeEnd', recommended: true, blocking: false, at: drawn,
        elements: [e.id, b.id], nodes: [node], shells: [], names: [ctx.label(e.id), b.name], gap: best.d,
        fix: { kind: 'freeEnd', element: e.id, end, node, drawn, bar: b.id, line: [b.a, b.b], foot, ...(toEnd !== undefined ? { toEnd } : {}) },
      });
    }
  }
}

const crossV = (a: P3, b: P3): P3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

/** Loads put by hand on these shells, which a new mesh would drop. */
function handLoaded(): Set<string> {
  const out = new Set<string>();
  for (const l of modelStore.loads) {
    const d = l.data as { quadId?: number; on?: string; fromDef?: number };
    if (d.quadId !== undefined && d.fromDef === undefined) out.add(`${d.on === 'plate' ? 'p' : 'q'}${d.quadId}`);
  }
  return out;
}

function barsOnWalls(out: JointFinding[], label: (id: number) => string) {
  const walls = [...modelStore.model.groups.values()].filter((g) => g.kind === PHYSICAL_GROUP_KIND && (g.data as { kind?: string } | undefined)?.kind === 'wall' && !plateSurfaceOf(g) && ((g.members.quads?.length ?? 0) + (g.members.plates?.length ?? 0)) > 0);
  if (!walls.length) return;
  const byHand = handLoaded();
  const ends = new Map<number, Array<{ id: number; end: End }>>();
  for (const e of modelStore.elements.values()) {
    if (e.type !== 'frame') continue;
    for (const end of ['nodeI', 'nodeJ'] as const) { const list = ends.get(e[end]); if (list) list.push({ id: e.id, end }); else ends.set(e[end], [{ id: e.id, end }]); }
  }
  const found = new Map<string, JointFinding>();
  for (const g of walls) {
    const w = wallStorey(g.id);
    if (!w || w.length < 1e-6) continue;
    const own = new Set<number>();
    for (const q of g.members.quads ?? []) for (const n of modelStore.quads.get(q)?.nodes ?? []) own.add(n);
    for (const q of g.members.plates ?? []) for (const n of modelStore.plates.get(q)?.nodes ?? []) own.add(n);
    const u = { x: (w.b.x - w.a.x) / w.length, y: (w.b.y - w.a.y) / w.length, z: 0 };
    const shells = [...(g.members.quads ?? []).map((q) => `q${q}`), ...(g.members.plates ?? []).map((q) => `p${q}`)];
    const blocked = shells.some((k) => byHand.has(k)) ? 'joints.blocked.wallLoads' : undefined;
    const along = (p: P3) => (p.x - w.a.x) * u.x + (p.y - w.a.y) * u.y;
    const across = (p: P3) => Math.abs((p.x - w.a.x) * u.y - (p.y - w.a.y) * u.x);
    const inside = (s: number, z: number) => s > 0.01 && s < w.length - 0.01 && z >= w.z0 - 1e-6 && z <= w.z1 + 1e-6;
    // An end where two storeys of a wall meet is one joint: both storeys are meshed again through it.
    const push = (id: number, end: End, node: number, drawn: P3, point: P3, gap: number) => {
      const k = `barToWall:${id}:${end}`;
      const had = found.get(k);
      if (had && had.fix.kind === 'barToWall') {
        if (had.fix.walls.includes(g.id)) return;
        had.fix.walls.push(g.id);
        had.shells.push(...shells);
        had.names[1] = `${had.names[1]}/${g.name}`;
        if (blocked) had.blocked = blocked;
        return;
      }
      found.set(k, {
        key: k, kind: 'barToWall', recommended: true, blocking: false, at: point,
        elements: [id], nodes: [node], shells: [...shells], names: [label(id), g.name], gap, ...(blocked ? { blocked } : {}),
        fix: { kind: 'barToWall', element: id, end, node, drawn, walls: [g.id], point },
      });
    };
    for (const [node, list] of ends) {
      const n = modelStore.nodes.get(node);
      if (!n) continue;
      const at = p3(n);
      const mine = own.has(node);
      if (!mine && (across(at) > 1e-4 || !inside(along(at), at.z))) continue;
      for (const { id, end } of list) {
        const e = modelStore.elements.get(id)!;
        const other = modelStore.nodes.get(end === 'nodeI' ? e.nodeJ : e.nodeI);
        if (!other) continue;
        const dir = sub(at, p3(other)), dl = len(dir);
        // A member along the wall, or one of its own edges, is not framing into it.
        if (dl < 1e-9 || Math.abs(dot(dir, u)) / dl > Math.cos(Math.PI / 36) || (own.has(e.nodeI) && own.has(e.nodeJ))) continue;
        if (!mine) { push(id, end, node, at, at, 0); continue; }
        const drawn = drawnEnd(e as never, end, at);
        if (!drawn) continue;
        const sd = along(drawn), slip = Math.abs(sd - along(at));
        if (slip <= WALL_SLIP || !inside(sd, at.z)) continue;
        push(id, end, node, drawn, { x: w.a.x + u.x * sd, y: w.a.y + u.y * sd, z: at.z }, slip);
      }
    }
  }
  out.push(...found.values());
}

function stairsOnSlabs(out: JointFinding[]) {
  for (const on of circulationsOnSlabs()) {
    const g = modelStore.model.groups.get(on.group)!;
    out.push({
      key: `stairOnSlab:${g.id}`, kind: 'stairOnSlab', recommended: true, blocking: true, at: on.at,
      elements: [], nodes: [], shells: (g.members.quads ?? []).map((q) => `q${q}`), names: [g.name, on.slab],
      fix: { kind: 'stairOnSlab', group: g.id },
    });
  }
}

/**
 * Whether a point lies on a slab the analysis will mesh first (not meshed yet, or meshed at the
 * solve): that mesh follows the members in its plane and cuts them where they cross
 * or pass its nodes, so the joint is made there without being asked.
 */
function pendingSlabs(): (p: P3) => boolean {
  const areas: Array<{ z: number; pts: Array<{ x: number; y: number }>; holes: Array<Array<{ x: number; y: number }>> }> = [];
  for (const o of slabOutlines()) {
    if (Math.abs(o.rise) > 1e-9) continue;
    const g = modelStore.model.groups.get(o.id);
    if (!g) continue;
    const pending = plateSurfaceOf(g) ? !(g.members.quads?.length || g.members.plates?.length) : !!(g.data as { meshAtSolve?: unknown } | undefined)?.meshAtSolve;
    if (pending) areas.push({ z: o.z, pts: o.pts, holes: o.holes });
  }
  if (!areas.length) return () => false;
  const onRing = (p: P3, r: ReadonlyArray<{ x: number; y: number }>) => r.some((a, i) => {
    const b = r[(i + 1) % r.length]!, L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const t = L2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L2)) : 0;
    return Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y)) <= 1e-3;
  });
  return (p) => areas.some((a) => Math.abs(p.z - a.z) <= 1e-3 && (onRing(p, a.pts) || (insidePolygon(p, a.pts) && !a.holes.some((h) => insidePolygon(p, h) && !onRing(p, h)))));
}
