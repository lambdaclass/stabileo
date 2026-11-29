/**
 * The building's incidences before solving, storey by storey, as CYPECAD lists them: what is drawn
 * but does not hold together (a beam end on nothing, a column standing on nothing), what is left
 * to define (a slab side with no support, a panel with no slab, a storey with nothing to draw
 * over), beams that overlap or nearly meet, columns short of a level, stairs that land on nothing,
 * raised slabs with a free edge and elements off their storey's template, each with the elements
 * it is about so the list can take the reader there.
 */
import { modelStore } from '../../store/model.svelte';
import { PHYSICAL_GROUP_KIND, type PhysicalData } from '../physical/types';
import { sortedLevels, type Level } from '../grid';
import { physicalGroups } from '../../store/physical';
import { physicalPlates } from '../../store/physical-plates';
import { laidExtent } from '../underlay';
import { panelsAt, insidePolygon } from './slab-panels';
import { beamShape } from './edit-physical';

export type IssueKind =
  | 'beamFreeEnd' | 'columnOnNothing' | 'slabFreeEdge' | 'storeyBare' | 'beamOverlap' | 'beamNearlyMeets'
  | 'panelWithoutSlab' | 'columnShort' | 'circulationLoose' | 'riseWithoutEdgeBeam' | 'outsideTemplate' | 'slabPending';
export interface BuildingIssue {
  kind: IssueKind;
  /** Whether it stops a sound model (`error`) or is worth a look (`warn`). */
  severity: 'error' | 'warn';
  level?: Level;
  name?: string;
  elements: number[];
  at?: { x: number; y: number; z: number };
}

const levelOf = (levels: readonly Level[], z: number) => levels.find((l) => Math.abs(l.z - z) < 0.05);

/** The members, shells and supports at each node. */
function incidence() {
  const n = new Map<number, number>();
  const bump = (id: number) => n.set(id, (n.get(id) ?? 0) + 1);
  for (const e of modelStore.elements.values()) { bump(e.nodeI); bump(e.nodeJ); }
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
    if (d?.kind === 'slab' && d.edges?.includes('free')) {
      const ids = [...(g.members.plates ?? []), ...(g.members.quads ?? [])];
      const first = ids.length ? (modelStore.plates.get(ids[0]!)?.nodes ?? modelStore.quads.get(ids[0]!)?.nodes ?? [])[0] : undefined;
      const at = first !== undefined ? nodeAt(first) : undefined;
      out.push({ kind: 'slabFreeEdge', severity: 'warn', name: g.name, elements: [], ...(at ? { at, level: levelOf(levels, at.z) } : {}) });
    }
  }
  beamsTogether(levels, out);
  panelsAndSlabs(levels, out);
  columnsAndStairs(levels, deg, out);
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

/** A slab's outline in plan, with the elevation of its nodes. */
function slabOutlines(): Array<{ name: string; pts: Array<{ x: number; y: number }>; z: number; rise: number; edges: string[]; typology?: string }> {
  return physicalPlates().filter((e) => e.physical.kind === 'slab').flatMap((e) => {
    const ns = (e.group.members.nodes ?? []).slice(0, e.surface.loops[0] ?? 0).map((n) => modelStore.nodes.get(n)).filter((n): n is NonNullable<typeof n> => !!n);
    return ns.length >= 3 ? [{ name: e.name, pts: ns.map((n) => ({ x: n.x, y: n.y })), z: ns[0]!.z ?? 0, rise: e.surface.rise ?? 0, edges: e.physical.edges ?? [], ...(e.physical.typology ? { typology: e.physical.typology } : {}) }] : [];
  });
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

/** Panels closed by beams and walls with no slab in them, and raised slabs with a side no beam carries. */
function panelsAndSlabs(levels: readonly Level[], out: BuildingIssue[]) {
  for (const l of levels) for (const p of panelsWithoutSlab(l.z)) out.push({ kind: 'panelWithoutSlab', severity: 'warn', level: l, elements: [], at: { ...p.center, z: l.z } });
  for (const s of slabOutlines()) if (s.typology === 'pending') out.push({ kind: 'slabPending', severity: 'error', name: s.name, elements: [], ...(levelOf(levels, s.z) ? { level: levelOf(levels, s.z)! } : {}) });
  for (const s of slabOutlines()) if (Math.abs(s.rise) > 1e-6 && s.edges.includes('free')) out.push({ kind: 'riseWithoutEdgeBeam', severity: 'warn', name: s.name, elements: [], ...(levelOf(levels, s.z) ? { level: levelOf(levels, s.z)! } : {}) });
}

/** Columns whose top is on no level, and stairs or ramps that land on nothing at their head. */
function columnsAndStairs(levels: readonly Level[], deg: Map<number, number>, out: BuildingIssue[]) {
  for (const g of physicalGroups()) {
    if (g.physical.kind === 'column') {
      const zs = (g.members.elements ?? []).flatMap((id) => { const e = modelStore.elements.get(id); return e ? [e.nodeI, e.nodeJ] : []; }).map((n) => modelStore.nodes.get(n)?.z ?? 0);
      const top = Math.max(...zs);
      if (zs.length && !levels.some((l) => Math.abs(l.z - top) < 0.05)) out.push({ kind: 'columnShort', severity: 'warn', name: g.name, elements: g.members.elements ?? [], ...(levelOf(levels, Math.min(...zs)) ? { level: levelOf(levels, Math.min(...zs))! } : {}) });
    }
    const kind = (g.data as { kind?: string } | undefined)?.kind;
    if ((kind === 'stair' || kind === 'ramp') && g.members.quads?.length) {
      const own = new Map<number, number>();
      for (const q of g.members.quads) for (const n of modelStore.quads.get(q)?.nodes ?? []) own.set(n, (own.get(n) ?? 0) + 1);
      const top = Math.max(...[...own.keys()].map((n) => modelStore.nodes.get(n)?.z ?? 0));
      const head = [...own.keys()].filter((n) => Math.abs((modelStore.nodes.get(n)?.z ?? 0) - top) < 1e-6);
      if (!head.some((n) => (deg.get(n) ?? 0) > (own.get(n) ?? 0))) out.push({ kind: 'circulationLoose', severity: 'warn', name: g.name, elements: [], ...(levelOf(levels, top) ? { level: levelOf(levels, top)! } : {}) });
    }
  }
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
