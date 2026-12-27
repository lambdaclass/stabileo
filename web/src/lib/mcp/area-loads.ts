/** Loads per area carried to members: by the app's panel tributaries when the members bound panels, by half the distance to each neighbour when they are all parallel (purlins, joists, girts). */
import { modelStore } from '../store/model.svelte';
import { floorLoad, type FloorBeam } from '../engine/loads/floor-loads';
import { ToolRefusal } from './workspace';
import { sig } from './tool';

type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scale = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const add = (a: V, b: V, k = 1): V => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const len = (a: V) => Math.hypot(...a);
const unit = (a: V): V => scale(a, 1 / len(a));

export const AREA_DIRECTIONS = ['down', 'up', '+x', '-x', '+y', '-y'] as const;
export type AreaDirection = (typeof AREA_DIRECTIONS)[number];
const DIRECTION: Record<AreaDirection, V> = { down: [0, 0, -1], up: [0, 0, 1], '+x': [1, 0, 0], '-x': [-1, 0, 0], '+y': [0, 1, 0], '-y': [0, -1, 0] };
const TOL = 1e-3;

export interface AreaLoad {
  q: number;
  direction: AreaDirection;
  /** The load acts square to the surface, toward the side `direction` points to. */
  normal: boolean;
  /** q is per m² of the surface's projection square to `direction` (snow per m² of plan), not of the surface. */
  projected: boolean;
  distribution: 'twoWay' | 'oneWay';
  /** One way over panels: the span runs level in the surface, or up its slope. */
  span: 'level' | 'slope';
}

interface Bar { id: number; i: V; j: V; nodeI: number; nodeJ: number; type: 'frame' | 'truss'; sectionId: number }
export interface MemberShare { element: number; gI: V; gJ: V; a?: number; b?: number }
export interface AreaResult { method: 'parallel' | 'panels'; area: number; total: V; loads: MemberShare[]; nodal: Array<{ node: number; f: V }>; unloaded: number }

function bars(ids: number[]): Bar[] {
  const at = (id: number): V => { const n = modelStore.nodes.get(id)!; return [n.x, n.y, n.z ?? 0]; };
  return ids.map((id) => {
    const e = modelStore.elements.get(id)!;
    return { id, i: at(e.nodeI), j: at(e.nodeJ), nodeI: e.nodeI, nodeJ: e.nodeJ, type: e.type, sectionId: e.sectionId };
  });
}

/** The force per m² of a surface whose unit normal is `n`. */
function pressure(n: V, l: AreaLoad): V {
  const d = DIRECTION[l.direction];
  const facing = dot(n, d);
  if (l.normal) {
    if (Math.abs(facing) < 1e-6) throw new ToolRefusal(`add_area_loads: the surface is edge-on to ${l.direction}, so which of its sides the pressure pushes from is not said.`, `Give direction one of ${AREA_DIRECTIONS.join(', ')} that is not in the surface.`);
    return scale(n, l.q * Math.sign(facing));
  }
  return scale(d, l.projected ? l.q * Math.abs(facing) : l.q);
}

/** The members' lines across which the surface runs, in order, each with the strip on each side of it. */
function parallelShares(list: Bar[], l: AreaLoad): AreaResult {
  const ex = unit(sub(list[0]!.j, list[0]!.i));
  const lines: Array<{ p: V; bars: Bar[]; s0: number; s1: number }> = [];
  for (const b of list) {
    const p = add(b.i, ex, -dot(b.i, ex));
    const [s0, s1] = [dot(b.i, ex), dot(b.j, ex)].sort((x, y) => x - y) as [number, number];
    const same = lines.find((x) => len(sub(x.p, p)) < TOL);
    if (same) { same.bars.push(b); same.s0 = Math.min(same.s0, s0); same.s1 = Math.max(same.s1, s1); } else lines.push({ p, bars: [b], s0, s1 });
  }
  if (lines.length < 2) throw new ToolRefusal('add_area_loads: the members lie on one line, which bounds no surface.', 'Give every member that carries the surface, or a load per metre with add_member_loads.');
  for (const x of lines) {
    const sum = x.bars.reduce((n, b) => n + len(sub(b.j, b.i)), 0);
    if (Math.abs(sum - (x.s1 - x.s0)) > TOL * 10) throw new ToolRefusal(`add_area_loads: members ${x.bars.map((b) => b.id).slice(0, 12).join(', ')} lie on one line with gaps or overlaps between them.`, 'Give them in separate loads, one for each stretch of the surface.');
  }
  const off = lines.find((x) => Math.abs(x.s0 - lines[0]!.s0) > TOL * 10 || Math.abs(x.s1 - lines[0]!.s1) > TOL * 10);
  if (off) throw new ToolRefusal(`add_area_loads: the parallel members do not all start and end together (members ${lines[0]!.bars[0]!.id} and ${off.bars[0]!.id}), so how far each strip reaches is not known.`, 'Give the ones that cover one rectangle at a time, or include the members that close the panels between them.');
  const level = Math.abs(ex[2]) < 1 - 1e-6 ? unit(cross([0, 0, 1], ex)) : ([1, 0, 0] as V);
  const u = lines.map((x) => dot(x.p, level));
  const wall = Math.max(...u) - Math.min(...u) < TOL;
  const key = (x: { p: V }) => (wall ? (Math.abs(ex[2]) < 1 - 1e-6 ? x.p[2] : x.p[1]) : dot(x.p, level));
  lines.sort((a, b) => key(a) - key(b));
  const span = lines[0]!.s1 - lines[0]!.s0;
  const per = lines.map((): V => [0, 0, 0]);
  let area = 0;
  for (let k = 0; k + 1 < lines.length; k++) {
    const gap = sub(lines[k + 1]!.p, lines[k]!.p);
    const w = len(gap);
    if (Math.abs(key(lines[k + 1]!) - key(lines[k]!)) < TOL) throw new ToolRefusal(`add_area_loads: members ${lines[k]!.bars[0]!.id} and ${lines[k + 1]!.bars[0]!.id} are one above the other, so they are not in one surface with the rest.`, 'Give the members of one surface at a time.');
    const p = pressure(unit(cross(ex, gap)), l);
    per[k] = add(per[k]!, p, w / 2);
    per[k + 1] = add(per[k + 1]!, p, w / 2);
    area += w * span;
  }
  const loads = lines.flatMap((x, k) => x.bars.map((b): MemberShare => ({ element: b.id, gI: per[k]!, gJ: per[k]! })));
  return { method: 'parallel', area, total: per.reduce<V>((t, p) => add(t, p, span), [0, 0, 0]), loads, nodal: [], unloaded: 0 };
}

function planeOf(list: Bar[]): { o: V; n: V } {
  const o = list[0]!.i;
  let n: V = [0, 0, 0];
  const e0 = sub(list[0]!.j, list[0]!.i);
  for (const b of list) for (const p of [b.i, b.j]) {
    const c = cross(e0, sub(p, o));
    if (len(c) > len(n)) n = c;
  }
  if (len(n) < 1e-9) throw new ToolRefusal('add_area_loads: the members lie on one line, which bounds no surface.');
  n = unit(n);
  const off = list.find((b) => [b.i, b.j].some((p) => Math.abs(dot(sub(p, o), n)) > 0.01));
  if (off) throw new ToolRefusal(`add_area_loads: member ${off.id} is not in the plane of the others.`, 'Give the members of one flat surface at a time (each slope of a roof on its own), or only the parallel members that carry it (purlins, joists).');
  return { o, n: n[2] < -1e-9 || (Math.abs(n[2]) <= 1e-9 && (n[0] < -1e-9 || (Math.abs(n[0]) <= 1e-9 && n[1] < 0))) ? scale(n, -1) : n };
}

/** Two shares meeting at one point of a member meet at the same number: stations a rounding apart are ones the diagrams refuse. */
const station = (v: number) => Math.round(v * 1e8) / 1e8;

/** The app's floor tributaries, in the surface's own plane turned level. */
function panelShares(list: Bar[], l: AreaLoad): AreaResult {
  const { o, n } = planeOf(list);
  const level = Math.abs(n[2]) > 1 - 1e-9 ? ([1, 0, 0] as V) : unit(cross([0, 0, 1], n));
  const up = cross(n, level);
  const nodes = new Map<number, { x: number; y: number; z: number }>();
  for (const b of list) for (const [id, p] of [[b.nodeI, b.i], [b.nodeJ, b.j]] as const) nodes.set(id, { x: dot(sub(p, o), level), y: dot(sub(p, o), up), z: 0 });
  const beams: FloorBeam[] = list.map((b) => ({ id: b.id, nodeI: b.nodeI, nodeJ: b.nodeJ, type: b.type, sectionId: b.sectionId }));
  const r = floorLoad({ nodes, beams, q: 1, distribution: l.distribution, ...(l.distribution === 'oneWay' ? { spanAxis: l.span === 'slope' ? 'y' as const : 'x' as const } : {}) });
  const loaded = r.panels.filter((p) => p.loaded);
  if (!loaded.length) throw new ToolRefusal('add_area_loads: the members close no panel that can be loaded.', 'Include the members around the surface, or give only the parallel ones that carry it.');
  const p = pressure(n, l);
  const loads = r.loads.map((x): MemberShare => {
    const b = list.find((y) => y.id === x.elementId)!;
    const L = len(sub(b.j, b.i));
    const a = x.a === undefined ? 0 : Math.min(L, Math.max(0, station(x.a))), e = x.b === undefined ? L : Math.min(L, Math.max(a, station(x.b)));
    return { element: x.elementId, gI: scale(p, x.qI), gJ: scale(p, x.qJ), ...(a > 1e-9 ? { a } : {}), ...(e < L - 1e-9 ? { b: e } : {}) };
  }).filter((x) => (x.b ?? Infinity) - (x.a ?? 0) > 1e-9);
  const nodal = r.nodal.map((x) => ({ node: x.nodeId, f: scale(p, -x.fz) }));
  const area = loaded.reduce((s, x) => s + x.area, 0);
  return { method: 'panels', area, total: scale(p, area), loads, nodal, unloaded: r.panels.length - loaded.length };
}

export function shareAreaLoad(ids: number[], l: AreaLoad): AreaResult {
  const list = bars([...new Set(ids)]);
  if (!list.length) throw new ToolRefusal('add_area_loads: no member was given.');
  const ex = unit(sub(list[0]!.j, list[0]!.i));
  const parallel = list.every((b) => len(cross(ex, unit(sub(b.j, b.i)))) < 1e-4);
  const r = parallel ? parallelShares(list, l) : panelShares(list, l);
  const placed = r.nodal.reduce((t, x) => add(t, x.f), r.loads.reduce<V>((t, x) => {
    const b = list.find((y) => y.id === x.element)!;
    return add(t, add(x.gI, x.gJ), ((x.b ?? len(sub(b.j, b.i))) - (x.a ?? 0)) / 2);
  }, [0, 0, 0]));
  if (len(sub(placed, r.total)) > 1e-6 * Math.max(1, len(r.total))) throw new ToolRefusal(`add_area_loads: the shares of the members add up to ${sig(len(placed))} kN and the load on the surface is ${sig(len(r.total))} kN, so nothing was placed.`, 'Give the surface in smaller parts.');
  return r;
}

export function placeAreaLoad(ids: number[], l: AreaLoad, caseId: number): { loads: number; text: string } {
  const r = shareAreaLoad(ids, l);
  for (const x of r.loads) modelStore.addDistributedLoad3D(x.element, x.gI[1], x.gJ[1], x.gI[2], x.gJ[2], x.a, x.b, caseId, { frame: 'global', qXI: x.gI[0], qXJ: x.gJ[0] });
  for (const x of r.nodal) modelStore.addNodalLoad3D(x.node, x.f[0], x.f[1], x.f[2], 0, 0, 0, caseId);
  const [fx, fy, fz] = r.total.map((v) => sig(Math.abs(v) < 1e-9 ? 0 : v));
  const how = r.method === 'parallel' ? 'to each parallel member half the distance to its neighbours, the outer ones to their inner side only' : `${l.distribution === 'twoWay' ? 'two way' : 'one way'} by tributary area`;
  return { loads: r.loads.length + r.nodal.length, text: `${sig(l.q)} kN/m² over ${sig(r.area)} m² to ${new Set(r.loads.map((x) => x.element)).size} member(s), ${how}: total fx ${fx}, fy ${fy}, fz ${fz} kN${r.unloaded ? `; ${r.unloaded} panel(s) left unloaded` : ''}` };
}
