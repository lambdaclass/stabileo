import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { structurePlanOf } from './rc-structure-plan';
import { caseNameShown, combinationNameShown } from '../axes/case-names';
import { FOUNDATIONS, floorsOf, levelOfStorey, storeyOf } from '../rc-sheets/storeys';
import { shellTriangles, type MapTriangle } from '../rc-sheets/level-map';
import type { PlanAxisLine, PlanItem } from '../rc-sheets/structure-plan';
import type { PlanBox } from '../rc-sheets/plan-view';
import { footingsOnPlan, type FootingOnPlan } from '../rc-sheets/level-map';
import type { SheetRows } from './rc-sheets.svelte';
import type { SlabRow } from '../rc-sheets/slab-row';

export interface LevelMap {
  storey: string;
  items: PlanItem[];
  slabs: SlabRow[];
  footings: FootingOnPlan[];
  axes: PlanAxisLine[];
  bounds: PlanBox;
}

/** Everything the sheets design on one storey, in the model's plan: its verticals, the floor over them, and the footings where it is the foundations. */
export function levelMapOf(storey: string, rows: SheetRows): LevelMap {
  const order = floorsOf(rows), base = storey === FOUNDATIONS;
  const beamLevel = levelOfStorey('line', storey, order), standing = base ? order[0] : levelOfStorey('column', storey, order);
  const plans = [
    ...(beamLevel !== undefined ? [structurePlanOf('beam', beamLevel, rows)] : []),
    ...(standing !== undefined ? [structurePlanOf('vertical', standing, rows)] : []),
  ];
  const slabs = rows.slab.filter((r) => storeyOf('slab', r.level, order, rows.mid) === storey);
  const footings = base ? footingsOnPlan(rows.footing) : [];
  const items = plans.flatMap((p) => p.items);
  const boxes: PlanBox[] = [
    ...plans.filter((p) => p.items.length).map((p) => p.bounds),
    ...slabs.flatMap((r) => (r.demand.bounds ? [r.demand.bounds] : [])),
    ...footings.map((f) => f.box),
  ];
  const bounds = boxes.length
    ? { x0: Math.min(...boxes.map((b) => b.x0)), y0: Math.min(...boxes.map((b) => b.y0)), x1: Math.max(...boxes.map((b) => b.x1)), y1: Math.max(...boxes.map((b) => b.y1)) }
    : { x0: 0, y0: 0, x1: 1, y1: 1 };
  const axes = (modelStore.grid?.axes ?? []).map((a): PlanAxisLine => (a.axis === 'x'
    ? { name: a.name, a: [a.at, bounds.y0], b: [a.at, bounds.y1] }
    : { name: a.name, a: [bounds.x0, a.at], b: [bounds.x1, a.at] }))
    .filter((a) => (a.a[0] === a.b[0] ? a.a[0] >= bounds.x0 - 1e-6 && a.a[0] <= bounds.x1 + 1e-6 : a.a[1] >= bounds.y0 - 1e-6 && a.a[1] <= bounds.y1 + 1e-6));
  return { storey, items, slabs, footings, axes, bounds };
}

export interface MapResult { id: string; name: string; service: boolean }

/** The solved combinations and cases a deflection may be read in, those written for service first. */
export function mapResults(): MapResult[] {
  const combos = modelStore.combinations.filter((c) => resultsStore.perCombo3D.has(c.id)).map((c) => ({ id: `combo:${c.id}`, name: combinationNameShown(c), service: c.origin?.purpose === 'service' }));
  const cases = modelStore.model.loadCases.filter((c) => resultsStore.perCase3D.has(c.id)).map((c) => ({ id: `case:${c.id}`, name: caseNameShown(c), service: false }));
  return [...combos.filter((c) => c.service), ...combos.filter((c) => !c.service), ...cases];
}

function displacementsOf(id: string) {
  const [kind, n] = id.split(':'), key = Number(n);
  return (kind === 'case' ? resultsStore.perCase3D : resultsStore.perCombo3D).get(key)?.displacements;
}

/** How far the slabs of the rows come down between nodes in one result, mm, positive downwards. */
export function deflectionTriangles(slabs: readonly SlabRow[], result: string): MapTriangle[] {
  const list = displacementsOf(result);
  if (!list) return [];
  const down = new Map(list.map((d) => [d.nodeId, -d.uz * 1000]));
  return slabs.flatMap((r) => (r.demand.memberKeys ?? []).flatMap((key) => {
    const id = Number(key.slice(1)), shell = key[0] === 'q' ? modelStore.quads.get(id) : modelStore.plates.get(id);
    if (!shell) return [];
    return shellTriangles(shell.nodes.map((n) => modelStore.nodes.get(n)), shell.nodes.map((n) => down.get(n)));
  }));
}
