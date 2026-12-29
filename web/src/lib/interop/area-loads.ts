import type { FloorLoadDef } from '../model/loads/floor-definitions';
import type { ModelGroup } from '../store/model.svelte';
import type { XLoad, Vec3 } from './exchange';

export type AreaLoad = Extract<XLoad, { kind: 'area' }>;

/** A floor's outline and its members' ends are the same plane and line within this (m). */
export const AREA_TOLERANCE = 1e-3;

/** What an area load read from a program keeps in its floor load definition, to be read back as such. */
export interface AreaSource { program: string; document: string; outline: Vec3[]; f: Vec3; distribution?: 'twoWay' | 'oneWay' }

export function isHorizontal(outline: readonly Vec3[]): boolean {
  const zs = outline.map((p) => p[2]);
  return outline.length >= 3 && Math.max(...zs) - Math.min(...zs) <= AREA_TOLERANCE;
}

/** Inside a polygon in plan, or on its edge within `tol`. */
export function insideOrOn(p: [number, number], poly: ReadonlyArray<readonly [number, number] | Vec3>, tol = AREA_TOLERANCE): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!, [xj, yj] = poly[j]!;
    const dx = xj - xi, dy = yj - yi, len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((p[0] - xi) * dx + (p[1] - yi) * dy) / len2)) : 0;
    if (Math.hypot(p[0] - (xi + t * dx), p[1] - (yi + t * dy)) <= tol) return true;
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The members of a horizontal floor whose two ends lie within its outline (edges included), at its level. */
export function membersUnder(outline: readonly Vec3[], nodes: ReadonlyMap<number, { x: number; y: number; z?: number }>, elements: Iterable<{ id: number; nodeI: number; nodeJ: number }>): number[] {
  if (!isHorizontal(outline)) return [];
  const level = outline.reduce((s, p) => s + p[2], 0) / outline.length;
  const ok = (id: number) => {
    const n = nodes.get(id);
    return !!n && Math.abs((n.z ?? 0) - level) <= AREA_TOLERANCE && insideOrOn([n.x, n.y], outline);
  };
  const out: number[] = [];
  for (const e of elements) if (ok(e.nodeI) && ok(e.nodeJ)) out.push(e.id);
  return out;
}

/** The floor load definition of an area load: two way unless stated, downward pressure from the load's vertical component. */
export function areaDefinition(l: AreaLoad, caseId: number, source: { program: string; document: string }): FloorLoadDef & { interop: AreaSource } {
  return {
    caseId, q: -l.f[2], target: { by: 'own' }, distribution: l.distribution ?? 'twoWay',
    interop: { ...source, outline: l.outline.map((p) => [...p] as Vec3), f: [...l.f] as Vec3, ...(l.distribution ? { distribution: l.distribution } : {}) },
  };
}

/** The area loads a program sent that the model keeps as floor load definitions, and those definitions' ids. */
export function areaLoadsIn(groups: ReadonlyMap<number, ModelGroup>, cases: ReadonlySet<number>): { loads: AreaLoad[]; defs: Set<number> } {
  const loads: AreaLoad[] = [], defs = new Set<number>();
  for (const g of groups.values()) {
    const d = g.data as (Partial<FloorLoadDef> & { interop?: AreaSource }) | undefined;
    if (g.kind !== 'floorLoad' || !d?.interop || typeof d.caseId !== 'number' || !cases.has(d.caseId)) continue;
    defs.add(g.id);
    loads.push({ kind: 'area', case: String(d.caseId), outline: d.interop.outline, f: d.interop.f, ...(d.interop.distribution ? { distribution: d.interop.distribution } : {}) });
  }
  return { loads, defs };
}
