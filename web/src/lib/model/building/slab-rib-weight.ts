/**
 * The ribs or planks of a slab are placed at their spacing from its edge, so a panel that is not a
 * whole number of them wide holds more or fewer than its area says. Before each analysis the area
 * load that makes up the slab's weight (`slab-systems.ts`) takes the difference.
 */
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import { onBeforePlateAnalysis, plateLoadDefs } from '../../store/physical-plates';
import { deadCaseId } from '../../store/use-zones';
import { resolveSelfWeightScope, selfWeightFor } from '../../engine/self-weight';
import { patchGroupData } from './declare';
import { firstMaterial, ribSystem, ribWeight } from './slab-ribs';
import { slabOutlines, type SlabOutline } from './slab-outlines';
import { addDropLoads, addSlabLoad, precastModel, ribbedGeometry, ribbedModel, weighsSlab, type Ribs } from './slab-systems';
import { area, areaInConvex } from '../../plan-reading/geometry';
import type { Pt } from '../../plan-reading/types';

interface System { loadId?: number }
type Zone = { outline: Array<[number, number]> };
type Data = {
  typology?: string; ribs?: Ribs & System; precast?: { depth: number; deck?: string; width?: number } & System;
  dropLoads?: number[]; ribBalance?: { loadId: number; q: number }; surface?: { zones?: Zone[] };
};
const SAME = 1e-9, NONE = 1e-6;
const loadOf = (id: number) => modelStore.model.groups.get(id)?.data as { q?: number; caseId?: number } | undefined;

/** The slab's area less its holes and its solid heads, which hold no ribs, m². */
function ribbedArea(o: SlabOutline, zones: readonly Zone[]): number {
  const [outer, ...holes] = [o.pts, ...o.holes].map((loop) => loop.map((p): Pt => [p.x, p.y]));
  const less = (of: (loop: Pt[]) => number) => of(outer!) - holes.reduce((t, h) => t + of(h), 0);
  return less(area) - zones.reduce((t, z) => t + less((loop) => areaInConvex(loop, z.outline)), 0);
}

/** What the analysis multiplies the weight of these members by, downward: in the case given, or in the first that weighs them all. */
function weightFactor(members: readonly number[], caseId: number): number {
  const m = modelStore.model;
  const at = (c: (typeof m.loadCases)[number]) => selfWeightFor(m, c, uiStore.includeSelfWeight).reduce((t, s) => {
    const scope = s.direction === 'Z' ? resolveSelfWeightScope(m, s) : null;
    return scope && 'members' in scope && (scope.members === null || (members.length > 0 && members.every((id) => scope.members!.has(id)))) ? t - s.factor : t;
  }, 0);
  const own = m.loadCases.find((c) => c.id === caseId);
  return (own && at(own)) || (m.loadCases.map(at).find((f) => f !== 0) ?? 0);
}

/** Each slab's made-up weight for the ribs it has in the model; how many slabs it changed. */
export function balanceRibWeights(): number {
  if (![...modelStore.model.groups.values()].some((g) => ribSystem(g.data as Data | undefined, 0))) return 0;
  const ribs = new Map<number, { ids: number[]; m3: number }>();
  for (const e of modelStore.elements.values()) {
    if (e.slabRib === undefined) continue;
    const a = modelStore.nodes.get(e.nodeI), b = modelStore.nodes.get(e.nodeJ), sec = modelStore.sections.get(e.sectionId), r = ribs.get(e.slabRib) ?? { ids: [], m3: 0 };
    if (!a || !b || !sec) continue;
    r.ids.push(e.id); r.m3 += sec.a * Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0));
    ribs.set(e.slabRib, r);
  }
  const due = slabOutlines().flatMap((o) => settlement(o, ribs.get(o.id) ?? { ids: [], m3: 0 }) ?? []);
  if (due.length) modelStore.batch(() => { for (const put of due) put(); });
  return due.length;
}

/** How a slab's made-up weight takes what its ribs owe it, or null when it already does or the load is the engineer's. */
function settlement(o: SlabOutline, ribs: { ids: number[]; m3: number }): (() => void) | null {
  const d = modelStore.model.groups.get(o.id)?.data as Data | undefined, s = ribSystem(d, 0);
  const rho = modelStore.materials.get(firstMaterial(o.id))?.rho, zones = d?.surface?.zones ?? [], m2 = s ? ribbedArea(o, zones) : 0;
  if (!d || !s || rho === undefined || m2 < NONE) return null;
  const geometry = d.ribs ? ribbedGeometry(d.typology, d.ribs) : null;
  const key = geometry ? 'ribs' : 'precast', own = d[key]!;
  const seated = geometry ? ribbedModel(geometry).extraWeight : precastModel(d.typology as 'hollowCore' | 'composite', d.precast!, rho).extraWeight;
  const isOurs = (id: number) => { const q = loadOf(id)?.q; return q !== undefined && (Math.abs(q - seated) < NONE || (d.ribBalance?.loadId === id && Math.abs(q - d.ribBalance.q) < SAME)); };

  let loadId = own.loadId;
  if (loadId !== undefined && loadOf(loadId) && !weighsSlab(o.id, loadId)) {
    const over = plateLoadDefs(o.id).map((g) => g.id);
    loadId = over.find(isOurs);
    if (loadId === undefined && over.some((id) => loadOf(id)!.caseId === deadCaseId())) return null;
  }
  // A load removed or given another value by hand is the engineer's.
  if (loadId !== undefined && !isOurs(loadId)) return null;
  const caseId = loadId !== undefined ? loadOf(loadId)!.caseId! : deadCaseId();
  if (caseId === null) return null;
  const factor = weightFactor(ribs.ids, caseId), q = seated + factor * (ribWeight(s, rho) - rho * ribs.m3 / m2);
  if (loadId === undefined && (factor === 0 || Math.abs(q) < NONE)) return null;
  const from = loadId !== undefined ? loadOf(loadId)!.q! : 0, heads = d.typology === 'waffle' && zones.length > 0 && !d.dropLoads?.length && Math.abs(q) >= NONE;
  if (Math.abs(q - from) < SAME && own.loadId === loadId && !heads) return null;
  return () => {
    const id = loadId ?? addSlabLoad(o.id, caseId, q);
    if (id === null) return;
    if (loadId !== undefined) patchGroupData(id, { q });
    for (const drop of d.dropLoads ?? []) if ([from, seated].some((was) => Math.abs((loadOf(drop)?.q ?? NaN) + was) < NONE)) patchGroupData(drop, { q: -q });
    patchGroupData(o.id, { [key]: { ...own, loadId: id }, ribBalance: { loadId: id, q }, ...(heads ? { dropLoads: addDropLoads(modelStore.model.groups.get(o.id)!.name, o.z, zones, caseId, -q) } : {}) });
  };
}

onBeforePlateAnalysis(() => { balanceRibWeights(); });
