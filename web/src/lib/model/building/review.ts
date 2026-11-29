/**
 * The building's incidences before solving, storey by storey, as CYPECAD lists them: what is drawn
 * but does not hold together (a beam end on nothing, a column standing on nothing), what is left
 * to define (a slab side with no support, a storey with nothing to draw over), each with the
 * elements it is about so the list can take the reader there.
 */
import { modelStore } from '../../store/model.svelte';
import { PHYSICAL_GROUP_KIND, type PhysicalData } from '../physical/types';
import { sortedLevels, type Level } from '../grid';

export type IssueKind = 'beamFreeEnd' | 'columnOnNothing' | 'slabFreeEdge' | 'storeyBare' | 'beamOverlap';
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
  const hasAxes = (modelStore.grid?.axes.length ?? 0) > 0;
  if (!hasAxes) {
    for (const l of levels.slice(0, -1)) {
      if (!modelStore.underlays.some((u) => u.levelId === l.id || Math.abs(u.z - l.z) < 1e-6) && !modelStore.underlays.some((u) => u.z < l.z)) {
        out.push({ kind: 'storeyBare', severity: 'warn', level: l, elements: [] });
      }
    }
  }
  return out;
}
