/**
 * Loads drawn on the plan, on the slab of a storey's ceiling: an area load over the outline drawn,
 * a line load (a partition, a facade) as a strip as wide as the wall it stands for, and a point load
 * as a square patch, the footprint of what bears there. Each is a load zone with an area load on it
 * for a load case, so it follows the slab through every mesh, as the floor loads of the storeys do.
 */
import { modelStore } from '../../store/model.svelte';
import { addFloorLoadDef } from '../../store/defined-loads';
import { createUseZone } from '../../store/use-zones';
import { physicalPlates } from '../../store/physical-plates';
import { insidePolygon } from './slab-panels';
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

/** Whether a slab at `z` lies under the point. */
function slabUnder(p: P2, z: number): boolean {
  return physicalPlates().some((e) => {
    if (e.physical.kind !== 'slab') return false;
    const ns = (e.group.members.nodes ?? []).slice(0, e.surface.loops[0] ?? 0).map((n) => modelStore.nodes.get(n)).filter((n): n is NonNullable<typeof n> => !!n);
    return ns.length >= 3 && Math.abs((ns[0]!.z ?? 0) - z) < 1e-6 && insidePolygon(p, ns.map((n) => ({ x: n.x, y: n.y })));
  });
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

const UNIT: Record<PlanLoadKind, string> = { point: 'kN', line: 'kN/m', area: 'kN/m²' };

/** The loads drawn on the plan at `z`, for their symbol: the outline they are spread over and what was drawn. */
export function planLoadSymbols(z: number): Array<{ outline: P2[]; label: string }> {
  const out: Array<{ outline: P2[]; label: string }> = [];
  for (const g of modelStore.model.groups.values()) {
    if (g.kind !== 'floorLoad') continue;
    const d = g.data as unknown as FloorLoadDef & { drawn?: { kind: PlanLoadKind; value: number } };
    if (!d.drawn || d.target.by !== 'zone') continue;
    const zone = modelStore.model.groups.get(d.target.zoneId);
    const ns = (zone?.members.nodes ?? []).map((n) => modelStore.nodes.get(n)).filter((n): n is NonNullable<typeof n> => !!n);
    if (ns.length < 3 || ns.some((n) => Math.abs((n.z ?? 0) - z) > 1e-6)) continue;
    const lc = modelStore.model.loadCases.find((c) => c.id === d.caseId);
    out.push({ outline: ns.map((n) => ({ x: n.x, y: n.y })), label: `${g.name} · ${d.drawn.value} ${UNIT[d.drawn.kind]}${lc ? ` · ${caseNameShown(lc)}` : ''}` });
  }
  return out;
}
