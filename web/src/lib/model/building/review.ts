/**
 * The building's incidences before solving, storey by storey, as CYPECAD lists them: what is drawn
 * but does not hold together (a beam end on nothing, a column standing on nothing), what is left
 * to define (a slab side with no support, a panel with no slab, a storey with nothing to draw
 * over), beams that overlap or nearly meet, columns short of a level, stairs that land on nothing,
 * raised slabs with a free edge and elements off their storey's template, each with the elements
 * it is about so the list can take the reader there.
 */
import { circulationJoined } from './stair-join';
import { asLoadsEnds, circulationParts, endsCarried, storedCirculations } from './circulation-on-plan';
import { endTransfers, transferHolds } from './stair-transfer';
import { onPlatesOnSlabs } from '../../store/physical-plates';
import { modelStore } from '../../store/model.svelte';
import { PHYSICAL_GROUP_KIND, type PhysicalData } from '../physical/types';
import { sortedLevels, type Level } from '../grid';
import { physicalGroups } from '../../store/physical';
import { laidExtent } from '../underlay';
import { panelsAt, insidePolygon } from './slab-panels';
import { framesLevel } from './draw-on-plan';
import { beamShape } from './edit-physical';
import { slabOutlines } from './slab-outlines';
import { slopePlateIds } from './plate-types';
import { slabSupportsAt, type SlabRest, type SlabSupport } from './slab-support';

export type IssueKind =
  | 'beamFreeEnd' | 'columnOnNothing' | 'slabFreeEdge' | 'storeyBare' | 'beamOverlap' | 'beamNearlyMeets'
  | 'panelWithoutSlab' | 'columnShort' | 'circulationLoose' | 'riseWithoutEdgeBeam' | 'outsideTemplate' | 'slabPending' | 'stairOnSlab'
  | 'slabOnNothing' | 'slabJoistsLoose' | 'slabCantilever' | 'slabOnColumns' | 'stairFootLost' | 'stairHeadLost'
  | 'stairFootChanged' | 'stairHeadChanged' | 'stairLoadsUntraced' | 'stairLoadsMoved';
export interface BuildingIssue {
  kind: IssueKind;
  /** Whether it stops a sound model (`error`), is worth a look (`warn`), or only says how something was read (`info`). */
  severity: 'error' | 'warn' | 'info';
  level?: Level;
  name?: string;
  elements: number[];
  /** The physical element it is about, picked whole from the list. */
  group?: number;
  /** The slab it meets. */
  slab?: string;
  /** How many: a slab's free sides; the percentage of a stair's end whose reaction rests on nothing, or that its loads carry. */
  n?: number;
  /** A stair's live load as it keeps it, kN/m²: what laying it out again would use. */
  live?: number;
  at?: { x: number; y: number; z: number };
}

const levelOf = (levels: readonly Level[], z: number) => levels.find((l) => Math.abs(l.z - z) < 0.05);

/** The members, shells and supports at each node. */
function incidence() {
  const n = new Map<number, number>();
  const bump = (id: number) => n.set(id, (n.get(id) ?? 0) + 1);
  for (const e of modelStore.elements.values()) if (framesLevel(e)) { bump(e.nodeI); bump(e.nodeJ); }
  for (const q of modelStore.quads.values()) for (const id of q.nodes) bump(id);
  for (const p of modelStore.plates.values()) for (const id of p.nodes) bump(id);
  for (const s of modelStore.supports.values()) bump(s.nodeId);
  for (const c of modelStore.constraints) if (c.type !== 'diaphragm') for (const id of [(c as { masterNode?: number }).masterNode, ...((c as { slaveNodes?: number[] }).slaveNodes ?? [])]) if (id !== undefined) bump(id);
  return n;
}

export function buildingIssues(): BuildingIssue[] {
  const levels = sortedLevels(modelStore.grid);
  const lowest = levels[0]?.z ?? 0;
  const deg = incidence();
  const out: BuildingIssue[] = [];
  const nodeAt = (id: number) => { const p = modelStore.nodes.get(id); return p ? { x: p.x, y: p.y, z: p.z ?? 0 } : undefined; };
  for (const g of modelStore.model.groups.values()) {
    if (g.kind !== PHYSICAL_GROUP_KIND) continue;
    const d = g.data as PhysicalData | undefined;
    const els = g.members.elements ?? [];
    if (d?.kind === 'beam' && els.length) {
      const own = new Map<number, number>();
      for (const id of els) { const e = modelStore.elements.get(id); if (e) for (const n of [e.nodeI, e.nodeJ]) own.set(n, (own.get(n) ?? 0) + 1); }
      for (const [n, k] of own) {
        if (k !== 1 || (deg.get(n) ?? 0) > 1) continue;
        const at = nodeAt(n);
        out.push({ kind: 'beamFreeEnd', severity: 'warn', name: g.name, elements: els, ...(at ? { at, level: levelOf(levels, at.z) } : {}) });
      }
    }
    if (d?.kind === 'column' && els.length) {
      const zs = els.flatMap((id) => { const e = modelStore.elements.get(id); return e ? [e.nodeI, e.nodeJ] : []; });
      const base = zs.reduce((m, n) => ((nodeAt(n)?.z ?? Infinity) < (nodeAt(m)?.z ?? Infinity) ? n : m), zs[0]!);
      const at = nodeAt(base);
      if (at && at.z > lowest + 0.05 && (deg.get(base) ?? 0) <= 1) out.push({ kind: 'columnOnNothing', severity: 'error', name: g.name, elements: els, at, level: levelOf(levels, at.z) });
    }
  }
  beamsTogether(levels, out);
  panelsAndSlabs(levels, out);
  columnsAndStairs(levels, deg, out);
  stairsAsLoads(levels, out);
  offTemplate(levels, out);
  const hasAxes = (modelStore.grid?.axes.length ?? 0) > 0;
  if (!hasAxes) {
    const drawnOn = new Set<string>();
    for (const g of physicalGroups()) { if (g.physical.levelFrom) drawnOn.add(g.physical.levelFrom); }
    for (const l of levels.slice(0, -1)) {
      if (l.foundation || drawnOn.has(l.id)) continue;
      if (!modelStore.underlays.some((u) => u.levelId === l.id || Math.abs(u.z - l.z) < 1e-6) && !modelStore.underlays.some((u) => u.z < l.z)) {
        out.push({ kind: 'storeyBare', severity: 'warn', level: l, elements: [] });
      }
    }
  }
  return out;
}

/** Beams on one level in line that overlap, or whose ends nearly meet without joining. */
function beamsTogether(levels: readonly Level[], out: BuildingIssue[]) {
  const beams = physicalGroups().filter((g) => g.physical.kind === 'beam').map((g) => ({ g, s: beamShape(g) })).filter((b) => b.s);
  for (let i = 0; i < beams.length; i++) {
    for (let j = i + 1; j < beams.length; j++) {
      const A = beams[i]!.s!, B = beams[j]!.s!;
      if (Math.abs(A.z - B.z) > 1e-6) continue;
      const L = Math.hypot(A.b.x - A.a.x, A.b.y - A.a.y);
      if (L < 1e-9) continue;
      const u = { x: (A.b.x - A.a.x) / L, y: (A.b.y - A.a.y) / L };
      const off = (p: { x: number; y: number }) => Math.abs((p.x - A.a.x) * -u.y + (p.y - A.a.y) * u.x);
      if (off(B.a) > 0.05 || off(B.b) > 0.05) continue;
      const t = (p: { x: number; y: number }) => (p.x - A.a.x) * u.x + (p.y - A.a.y) * u.y;
      const [b0, b1] = [t(B.a), t(B.b)].sort((x, y) => x - y) as [number, number];
      const overlap = Math.min(L, b1) - Math.max(0, b0);
      const level = levelOf(levels, A.z);
      const els = [...(beams[i]!.g.members.elements ?? []), ...(beams[j]!.g.members.elements ?? [])];
      const name = `${beams[i]!.g.name} · ${beams[j]!.g.name}`;
      if (overlap > 0.05) out.push({ kind: 'beamOverlap', severity: 'error', name, elements: els, ...(level ? { level } : {}) });
      else if (-overlap > 1e-3 && -overlap < 0.3) out.push({ kind: 'beamNearlyMeets', severity: 'warn', name, elements: els, ...(level ? { level } : {}) });
    }
  }
}

/** The panels closed by beams and walls at `z` that no slab covers: their outline and a point inside. */
export function panelsWithoutSlab(z: number, loops: readonly number[][] = panelsAt(z)): Array<{ outline: Array<{ x: number; y: number }>; center: { x: number; y: number } }> {
  const slabs = slabOutlines().filter((s) => Math.abs(s.z - z) < 1e-6);
  const out: Array<{ outline: Array<{ x: number; y: number }>; center: { x: number; y: number } }> = [];
  for (const loop of loops) {
    const pts = loop.map((id) => modelStore.nodes.get(id)).filter((n): n is NonNullable<typeof n> => !!n).map((n) => ({ x: n.x, y: n.y }));
    if (pts.length < 3) continue;
    const center = { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length };
    if (!slabs.some((s) => insidePolygon(center, s.pts))) out.push({ outline: pts, center });
  }
  return out;
}

const SLAB_REST: Partial<Record<SlabRest, { kind: IssueKind; severity: BuildingIssue['severity'] }>> = {
  onNothing: { kind: 'slabOnNothing', severity: 'error' },
  joistsLoose: { kind: 'slabJoistsLoose', severity: 'error' },
  cantilever: { kind: 'slabCantilever', severity: 'warn' },
  onColumns: { kind: 'slabOnColumns', severity: 'info' },
  freeEdges: { kind: 'slabFreeEdge', severity: 'info' },
};

/** Panels closed by beams and walls with no slab in them, how each slab rests, and raised slabs with a side no beam carries. */
function panelsAndSlabs(levels: readonly Level[], out: BuildingIssue[]) {
  for (const l of levels) for (const p of panelsWithoutSlab(l.z)) out.push({ kind: 'panelWithoutSlab', severity: 'warn', level: l, elements: [], at: { ...p.center, z: l.z } });
  const slopes = slopePlateIds();
  const slabs = slabOutlines().filter((s) => !slopes.has(s.id)).map((s) => ({ ...s, data: modelStore.model.groups.get(s.id)?.data }));
  const rest = new Map<number, SlabSupport>();
  for (const z of new Set(slabs.map((s) => s.z))) for (const [id, r] of slabSupportsAt(z, slabs)) rest.set(id, r);
  for (const s of slabs) {
    const level = levelOf(levels, s.z);
    const on = { name: s.name, elements: [], group: s.id, ...(level ? { level } : {}) };
    if (s.typology === 'pending') out.push({ kind: 'slabPending', severity: 'error', ...on });
    const r = rest.get(s.id);
    const said = r ? SLAB_REST[r.rest] : undefined;
    if (r && said) out.push({ ...said, ...on, n: r.free });
    if (r && Math.abs(s.rise) > 1e-6 && r.sides.some((e) => e.support === 'free')) out.push({ kind: 'riseWithoutEdgeBeam', severity: 'warn', ...on });
  }
}

/** Columns whose top is on no level, and stairs or ramps that land on nothing at their head. */
function columnsAndStairs(levels: readonly Level[], deg: Map<number, number>, out: BuildingIssue[]) {
  const told = new Set<string>();
  for (const g of physicalGroups()) {
    if (g.physical.kind === 'column') {
      const zs = (g.members.elements ?? []).flatMap((id) => { const e = modelStore.elements.get(id); return e ? [e.nodeI, e.nodeJ] : []; }).map((n) => modelStore.nodes.get(n)?.z ?? 0);
      const top = Math.max(...zs);
      if (zs.length && levels.length && !levels.some((l) => Math.abs(l.z - top) < 0.05)) out.push({ kind: 'columnShort', severity: 'warn', name: g.name, elements: g.members.elements ?? [], ...(levelOf(levels, Math.min(...zs)) ? { level: levelOf(levels, Math.min(...zs))! } : {}) });
    }
    const rest = circulationRest(g, deg);
    if (rest === null) continue;
    // A stair PRO made several plates of is said once, by its own name, for each thing wrong with it.
    const parts = circulationParts(g.id), stair = parts[0] ?? g.id, name = modelStore.model.groups.get(stair)?.name ?? g.name;
    const said = `${stair}:${rest.on}`;
    if (rest.on !== 'carried' && told.has(said)) continue;
    told.add(said);
    if (rest.on === 'slab') out.push({ kind: 'stairOnSlab', severity: 'error', name, slab: rest.slab.name, group: stair, elements: [], ...(levelOf(levels, rest.slab.z) ? { level: levelOf(levels, rest.slab.z)! } : {}) });
    else if (rest.on === 'nothing') out.push({ kind: 'circulationLoose', severity: 'error', name, group: stair, elements: [], ...(levelOf(levels, rest.top) ? { level: levelOf(levels, rest.top)! } : {}) });
  }
}

/**
 * Stairs and ramps put as loads an end of which has its reaction, or a share of it, on nothing:
 * the model the analysis solves lacks that load. Read from what placing them found (`ends`), or in
 * older projects from the model as it is.
 */
function stairsAsLoads(levels: readonly Level[], out: BuildingIssue[]) {
  const m = { loads: modelStore.loads, elements: modelStore.elements, nodes: modelStore.nodes, groups: modelStore.model.groups };
  for (const c of storedCirculations()) {
    const a = c.circulation.asLoads;
    if (!a) continue;
    const ends = a.ends ?? asLoadsEnds({ ...c.circulation, kinds: c.circulation.kinds ?? [], riserTarget: c.circulation.riserTarget ?? 0.175, maxSlope: c.circulation.maxSlope ?? 0.08 }, c.layout);
    if (!ends) continue;
    const name = modelStore.model.groups.get(c.id)?.name ?? '';
    const at = (k: number) => { const l = levelOf(levels, k ? c.circulation.zTo : c.circulation.zFrom); return l ? { level: l } : {}; };
    ends.forEach((e, k) => {
      if (endsCarried([e])) return;
      const lost = Math.round(100 * (1 - ('covered' in e ? e.covered : 0)));
      out.push({ kind: k ? 'stairHeadLost' : 'stairFootLost', severity: 'error', name, group: c.id, elements: [], n: lost, ...at(k) });
    });
    // Where it should rest is not that it does: the loads at each end are read from the model as it is.
    const transfers = endTransfers(a, m);
    if (transfers) {
      for (const t of transfers) {
        if (ends[t.end]?.on === 'nothing' || transferHolds(t)) continue;
        out.push({ kind: t.end ? 'stairHeadChanged' : 'stairFootChanged', severity: 'error', name, group: c.id, elements: [], n: Math.round(100 * t.share), live: a.live, ...at(t.end) });
      }
      continue;
    }
    // A stair of an older project: no mark on its loads, no reactions kept. Its loads are gone, or never were.
    const listed = a.loads.filter((id) => modelStore.loads.some((l) => l.data.id === id)).length;
    const wanted = ends.some((e) => e.on === 'beam' || e.on === 'slab' || ('covered' in e && e.covered > 0));
    // None ever placed can be placed now; placed and since cut or changed, they cannot be told from others, so placing more would double them.
    if (!a.loads.length && wanted && !(a.zones?.length)) out.push({ kind: 'stairLoadsUntraced', severity: 'error', name, group: c.id, elements: [], live: a.live, ...at(1) });
    else if (a.loads.length && listed < a.loads.length) out.push({ kind: 'stairLoadsMoved', severity: 'error', name, group: c.id, elements: [], ...at(1) });
  }
}

type CirculationRest = { on: 'carried' } | { on: 'slab'; slab: { name: string; z: number } } | { on: 'nothing'; top: number };

function circulationRest(g: { data?: unknown; members: { quads?: number[] } }, deg: Map<number, number>): CirculationRest | null {
  const kind = (g.data as { kind?: string } | undefined)?.kind;
  if ((kind !== 'stair' && kind !== 'ramp') || !g.members.quads?.length) return null;
  if (circulationJoined(g)) return { on: 'carried' };
  const own = new Map<number, number>();
  for (const q of g.members.quads) for (const n of modelStore.quads.get(q)?.nodes ?? []) own.set(n, (own.get(n) ?? 0) + 1);
  const top = Math.max(...[...own.keys()].map((n) => modelStore.nodes.get(n)?.z ?? 0));
  const head = [...own.keys()].filter((n) => Math.abs((modelStore.nodes.get(n)?.z ?? 0) - top) < 1e-6);
  // A node on a slab's plane with nothing but the stair at it rests on a mesh it does not share; one a beam or a wall takes is carried.
  const slab = slabUnder(g.members.quads, (n) => (deg.get(n) ?? 0) <= (own.get(n) ?? 0));
  // Resting on a slab whose mesh it does not share, it is that which is said, not that it lands on nothing.
  if (slab) return { on: 'slab', slab };
  return head.some((n) => (deg.get(n) ?? 0) > (own.get(n) ?? 0)) ? { on: 'carried' } : { on: 'nothing', top };
}

/** The stairs and ramps modeled with plates that rest on a slab without sharing its mesh: the slab, and where on it. */
export function circulationsOnSlabs(): Array<{ group: number; slab: string; at: { x: number; y: number; z: number } }> {
  const out: ReturnType<typeof circulationsOnSlabs> = [];
  let deg: Map<number, number> | null = null;
  for (const g of modelStore.model.groups.values()) {
    const d = g.data as { kind?: string; circulation?: { asLoads?: unknown } } | undefined;
    if ((d?.kind !== 'stair' && d?.kind !== 'ramp') || d.circulation?.asLoads || !g.members.quads?.length) continue;
    deg ??= incidence();
    const rest = circulationRest(g, deg);
    if (rest?.on !== 'slab') continue;
    const own = new Map<number, number>();
    for (const q of g.members.quads) for (const n of modelStore.quads.get(q)?.nodes ?? []) own.set(n, (own.get(n) ?? 0) + 1);
    const pts = [...own.keys()].filter((n) => (deg!.get(n) ?? 0) <= (own.get(n) ?? 0)).map((n) => modelStore.nodes.get(n)!).filter((n) => n && Math.abs((n.z ?? 0) - rest.slab.z) < 0.5);
    const use = pts.length ? pts : [...own.keys()].map((n) => modelStore.nodes.get(n)!).filter(Boolean);
    const at = use.reduce((s, p) => ({ x: s.x + p.x / use.length, y: s.y + p.y / use.length, z: s.z + (p.z ?? 0) / use.length }), { x: 0, y: 0, z: 0 });
    out.push({ group: g.id, slab: rest.slab.name, at });
  }
  return out;
}

export function circulationCarried(groupId: number): boolean {
  const g = modelStore.model.groups.get(groupId);
  const rest = g ? circulationRest(g, incidence()) : null;
  return rest?.on !== 'slab' && rest?.on !== 'nothing';
}

/**
 * The slab a stair's plates meet: a node of its flights or landings, held by nothing else, on a
 * slab's plane, inside its outline or on it. Its plates are not meshed again to meet the slab's, so
 * the joint cannot be solved; as loads on its supports, it can.
 */
function slabUnder(quads: readonly number[], loose: (node: number) => boolean): { name: string; z: number } | null {
  const pts = [...new Set(quads.flatMap((q) => modelStore.quads.get(q)?.nodes ?? []))].filter(loose).map((n) => modelStore.nodes.get(n)).filter((p): p is NonNullable<typeof p> => !!p);
  const near = (p: { x: number; y: number }, o: readonly { x: number; y: number }[]) => o.some((a, i) => {
    const b = o[(i + 1) % o.length]!, L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const t = L2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L2)) : 0;
    return Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y)) < 0.05;
  });
  const slopes = slopePlateIds();
  for (const s of slabOutlines()) {
    if (slopes.has(s.id)) continue;
    const z = s.z + s.rise;
    if (pts.some((p) => Math.abs((p.z ?? 0) - z) < 1e-3 && (insidePolygon(p, s.pts) || near(p, s.pts)))) return { name: s.name, z: s.z };
  }
  return null;
}

/** Elements drawn off their storey's template: a column off its floor's, a beam off the plan under its ceiling. */
function offTemplate(levels: readonly Level[], out: BuildingIssue[]) {
  const margin = 1;
  const boxOf = (l: Level | undefined) => {
    if (!l) return null;
    const list = modelStore.underlays.filter((u) => u.levelId === l.id || Math.abs(u.z - l.z) < 1e-6);
    return list.length ? laidExtent(list) : null;
  };
  const below = (l: Level) => levels.filter((x) => x.z < l.z - 1e-6).pop();
  for (const g of physicalGroups()) {
    const k = g.physical.kind;
    if (k !== 'column' && k !== 'beam' && k !== 'wall') continue;
    const from = levels.find((l) => l.id === g.physical.levelFrom), to = levels.find((l) => l.id === g.physical.levelTo);
    const storey = k === 'beam' ? (to ? below(to) : undefined) : from;
    const box = boxOf(storey);
    if (!box || !storey) continue;
    const pts = (g.members.elements ?? []).flatMap((id) => { const e = modelStore.elements.get(id); return e ? [e.nodeI, e.nodeJ] : []; }).map((n) => modelStore.nodes.get(n)).filter((n): n is NonNullable<typeof n> => !!n);
    if (pts.some((p) => p.x < box.x0 - margin || p.x > box.x1 + margin || p.y < box.y0 - margin || p.y > box.y1 + margin)) {
      out.push({ kind: 'outsideTemplate', severity: 'warn', name: g.name, elements: g.members.elements ?? [], level: storey });
    }
  }
}

onPlatesOnSlabs(() => new Map(circulationsOnSlabs().map((c) => [c.group, c.slab])));
