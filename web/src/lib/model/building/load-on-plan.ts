/**
 * Loads drawn on the plan, on the slab of a storey's ceiling: an area load over the outline drawn,
 * a line load (a partition, a facade) as a strip as wide as the wall it stands for, and a point load
 * as a square patch, the footprint of what bears there. Each is a load zone with an area load on it
 * for a load case, so it follows the slab through every mesh, as the floor loads of the storeys do.
 */
import { modelStore } from '../../store/model.svelte';
import { addFloorLoadDef, removeFloorLoadDef, removeLoadZone } from '../../store/defined-loads';
import { patchGroupData } from './declare';
import { createUseZone } from '../../store/use-zones';
import { insidePolygon } from './slab-panels';
import { slabOutlines } from './slab-outlines';
import type { P2 } from './draw-on-plan';
import type { FloorLoadDef } from '../loads/floor-definitions';
import { caseNameShown } from '../../axes/case-names';

export type PlanLoadKind = 'point' | 'line' | 'area';

export interface PlanLoad {
  kind: PlanLoadKind;
  /** The outline for an area, the two ends for a line, the point for a point. */
  points: P2[];
  /** kN for a point, kN/m for a line, kN/m² for an area; downward. */
  value: number;
  caseId: number;
  z: number;
  /** A line load's strip width, m. */
  width: number;
  /** A point load's patch side, m. */
  size: number;
}

export interface PlanLoadPlaced { zoneId?: number; defId?: number; q: number; refused?: 'shape' | 'noSlab' | 'value' }

/** The outline a load is spread over, and the area load that carries its value. */
export function planLoadPatch(l: Pick<PlanLoad, 'kind' | 'points' | 'value' | 'width' | 'size'>): { outline: P2[]; q: number } | null {
  if (l.kind === 'area') {
    if (l.points.length < 3) return null;
    return { outline: l.points, q: l.value };
  }
  if (l.kind === 'line') {
    const [a, b] = l.points;
    if (!a || !b || l.width <= 0) return null;
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L < 0.05) return null;
    const n = { x: -(b.y - a.y) / L * l.width / 2, y: (b.x - a.x) / L * l.width / 2 };
    return { outline: [{ x: a.x - n.x, y: a.y - n.y }, { x: b.x - n.x, y: b.y - n.y }, { x: b.x + n.x, y: b.y + n.y }, { x: a.x + n.x, y: a.y + n.y }], q: l.value / l.width };
  }
  const p = l.points[0];
  if (!p || l.size <= 0) return null;
  const h = l.size / 2;
  return { outline: [{ x: p.x - h, y: p.y - h }, { x: p.x + h, y: p.y - h }, { x: p.x + h, y: p.y + h }, { x: p.x - h, y: p.y + h }], q: l.value / (l.size * l.size) };
}

/** Whether a slab at `z` lies under the point, not one of its holes. */
function slabUnder(p: P2, z: number): boolean {
  return slabOutlines().some((s) => Math.abs(s.z - z) < 1e-6 && insidePolygon(p, s.pts) && !(s.holes ?? []).some((h) => insidePolygon(p, h)));
}

const ccw = (ps: P2[]): P2[] => (ps.reduce((s, p, i) => { const q = ps[(i + 1) % ps.length]!; return s + p.x * q.y - q.x * p.y; }, 0) < 0 ? [...ps].reverse() : ps);

/** Place a load drawn on the plan, as a zone and its area load; one undo step. */
export function placePlanLoad(l: PlanLoad, name: string): PlanLoadPlaced {
  if (!Number.isFinite(l.value) || l.value === 0) return { q: 0, refused: 'value' };
  const patch = planLoadPatch(l);
  if (!patch) return { q: 0, refused: 'shape' };
  const c = { x: patch.outline.reduce((s, p) => s + p.x, 0) / patch.outline.length, y: patch.outline.reduce((s, p) => s + p.y, 0) / patch.outline.length };
  if (!slabUnder(c, l.z)) return { q: patch.q, refused: 'noSlab' };
  const out: PlanLoadPlaced = { q: patch.q };
  modelStore.batch(() => {
    const zoneId = createUseZone(ccw(patch.outline), l.z, name);
    if (zoneId < 0) { out.refused = 'shape'; return; }
    out.zoneId = zoneId;
    const zg = modelStore.model.groups.get(zoneId);
    if (zg) modelStore.setGroupData(zoneId, { ...(zg.data ?? {}), internal: true });
    out.defId = addFloorLoadDef(name, { caseId: l.caseId, q: patch.q, target: { by: 'zone', zoneId }, distribution: 'slab', drawn: { kind: l.kind, value: l.value } } as FloorLoadDef);
  });
  return out;
}

export const UNIT: Record<PlanLoadKind, string> = { point: 'kN', line: 'kN/m', area: 'kN/m²' };

/** The loads drawn on the plan at `z`, for their symbol: the outline they are spread over and what was drawn. */
/** Every load drawn on the plan: its definition, what was drawn, its case and the level and outline it is spread over. */
export function planLoads(): Array<{ id: number; name: string; kind: PlanLoadKind; value: number; caseId: number; z: number; outline: P2[] }> {
  const out: ReturnType<typeof planLoads> = [];
  for (const g of modelStore.model.groups.values()) {
    if (g.kind !== 'floorLoad') continue;
    const d = g.data as unknown as FloorLoadDef & { drawn?: { kind: PlanLoadKind; value: number } };
    if (!d.drawn || d.target.by !== 'zone') continue;
    const ns = (modelStore.model.groups.get(d.target.zoneId)?.members.nodes ?? []).map((n) => modelStore.nodes.get(n)).filter((n): n is NonNullable<typeof n> => !!n);
    if (ns.length < 3) continue;
    out.push({ id: g.id, name: g.name, kind: d.drawn.kind, value: d.drawn.value, caseId: d.caseId, z: ns[0]!.z ?? 0, outline: ns.map((n) => ({ x: n.x, y: n.y })) });
  }
  return out;
}

/** A drawn load's value (in what it was drawn in) or case changed; the area load it spreads as follows. False for a zero value. */
export function editPlanLoad(id: number, c: { value?: number; caseId?: number }): boolean {
  const d = modelStore.model.groups.get(id)?.data as (FloorLoadDef & { drawn?: { kind: PlanLoadKind; value: number } }) | undefined;
  if (!d?.drawn || (c.value !== undefined && (!Number.isFinite(c.value) || c.value === 0))) return false;
  const value = c.value ?? d.drawn.value;
  patchGroupData(id, { q: d.q * value / d.drawn.value, drawn: { ...d.drawn, value }, ...(c.caseId !== undefined ? { caseId: c.caseId } : {}) });
  return true;
}

/** Delete a drawn load with the zone it was spread over; one undo step. */
export function deletePlanLoad(id: number): void {
  const d = modelStore.model.groups.get(id)?.data as FloorLoadDef | undefined;
  modelStore.batch(() => {
    removeFloorLoadDef(id);
    if (d?.target.by === 'zone' && modelStore.model.groups.has(d.target.zoneId)) removeLoadZone(d.target.zoneId);
  });
}

/** The loads drawn on the plan at `z`, for their symbol: the outline they are spread over and what was drawn. */
export function planLoadSymbols(z: number): Array<{ outline: P2[]; label: string }> {
  return planLoads().filter((l) => Math.abs(l.z - z) < 1e-6).map((l) => {
    const lc = modelStore.model.loadCases.find((c) => c.id === l.caseId);
    return { outline: l.outline, label: `${l.name} · ${l.value} ${UNIT[l.kind]}${lc ? ` · ${caseNameShown(lc)}` : ''}` };
  });
}
