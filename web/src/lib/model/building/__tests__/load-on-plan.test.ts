import { describe, it, expect, beforeEach } from 'vitest';
import { unifiedPlates } from '../../../features';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../draw-on-plan';
import { placeSlabOnPlan } from '../slab-on-plan';
import { panelAround } from '../slab-panels';
import { deletePlanLoad, editPlanLoad, planLoadPatch, planLoads, placePlanLoad } from '../load-on-plan';
import { slabOutlines } from '../slab-outlines';
import { meshDeferredSlabs } from '../deferred-slabs';
import { RIB_GROUP_KIND } from '../slab-ribs';
import { placeSlabs } from '../build-on-grid';
import { buildingIssues } from '../review';
import { seatSlabSystem, DEFAULT_RIBS } from '../slab-systems';
import { expandDefinitions } from '../../../store/defined-loads';
import { preparePlatesForAnalysis, setPlateHoles } from '../../../store/physical-plates';
import type { Level } from '../../grid';
import { shellLoadForces } from '../../../engine/shell-load-integration';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];

function bay() {
  for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1 });
  for (const [a, b] of [[[0, 0], [6, 0]], [[6, 0], [6, 5]], [[6, 5], [0, 5]], [[0, 5], [0, 0]]] as const) placeBeamOnPlan({ a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
  placeSlabOnPlan({ corners: panelAround({ x: 3, y: 2.5 }, 3)!, level: levels[1]!, thickness: 0.15, materialId: 1 });
}
const live = () => modelStore.model.loadCases.find((c) => c.type === 'L')?.id ?? modelStore.model.loadCases[0]!.id;

beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });

describe('loads drawn on the plan', () => {
  it('spreads a line load over a strip as wide as its wall, and a point load over its patch, keeping the total', () => {
    const line = planLoadPatch({ kind: 'line', points: [{ x: 0, y: 0 }, { x: 4, y: 0 }], value: 6, width: 0.15, size: 0.2 })!;
    expect(line.q * 4 * 0.15).toBeCloseTo(24, 9);
    const pt = planLoadPatch({ kind: 'point', points: [{ x: 1, y: 1 }], value: 10, width: 0.15, size: 0.2 })!;
    expect(pt.q * 0.2 * 0.2).toBeCloseTo(10, 9);
  });

  it('puts an area load on the slab under it, for its case, its whole value reaching the slab, in one undo step', () => {
    bay();
    const r = placePlanLoad({ kind: 'area', points: [{ x: 1, y: 1 }, { x: 3, y: 1 }, { x: 3, y: 3 }, { x: 1, y: 3 }], value: 3, caseId: live(), z: 3, width: 0.15, size: 0.2 }, 'Q1');
    expect(r.refused).toBeUndefined();
    preparePlatesForAnalysis();
    const e = expandDefinitions().find((x) => x.defId === r.defId)!;
    expect(e.problem).toBeUndefined();
    const total = e.loads.reduce((sum, l) => {
      const d = l.data as unknown as { quadId: number; on?: 'plate'; q: number; region: { normal: [number, number, number]; points: Array<[number, number, number]> } };
      const shell = d.on === 'plate' ? modelStore.plates.get(d.quadId)! : modelStore.quads.get(d.quadId)!;
      const pts = shell.nodes.map((n) => modelStore.nodes.get(n)!);
      return sum + d.q * (shellLoadForces(d.on === 'plate' ? 'plate' : 'quad', pts, { q: 1, region: d.region })?.loadedArea ?? 0);
    }, 0);
    expect(total).toBeCloseTo(12, 6);
    historyStore.undo();
    historyStore.undo();
    expect(modelStore.model.groups.has(r.zoneId!)).toBe(false);
  });

  it('lists the loads drawn, and edits one\'s value and case with the area load it spreads as, or deletes it with its zone', () => {
    bay();
    const r = placePlanLoad({ kind: 'line', points: [{ x: 1, y: 2 }, { x: 5, y: 2 }], value: 6, caseId: live(), z: 3, width: 0.15, size: 0.2 }, 'F1');
    expect(planLoads().map((l) => [l.name, l.kind, l.value, l.z])).toEqual([['F1', 'line', 6, 3]]);
    const q0 = (modelStore.model.groups.get(r.defId!)!.data as { q: number }).q;
    expect(editPlanLoad(r.defId!, { value: 0 })).toBe(false);
    const dead = modelStore.model.loadCases.find((c) => c.type === 'D')!.id;
    expect(editPlanLoad(r.defId!, { value: 9, caseId: dead })).toBe(true);
    const d = modelStore.model.groups.get(r.defId!)!.data as { q: number; caseId: number; drawn: { value: number } };
    expect(d.q).toBeCloseTo(q0 * 1.5, 9);
    expect(d.caseId).toBe(dead);
    expect(d.drawn.value).toBe(9);
    deletePlanLoad(r.defId!);
    expect(modelStore.model.groups.has(r.defId!)).toBe(false);
    expect(modelStore.model.groups.has(r.zoneId!)).toBe(false);
    historyStore.undo();
    expect(planLoads()).toHaveLength(1);
  });

  it('refuses a load with no slab under it', () => {
    bay();
    const r = placePlanLoad({ kind: 'point', points: [{ x: 20, y: 20 }], value: 10, caseId: live(), z: 3, width: 0.15, size: 0.2 }, 'Q1');
    expect(r.refused).toBe('noSlab');
  });

  it('refuses a load over a hole of the slab, a stairwell, which no shell would carry', () => {
    bay();
    const slab = slabOutlines()[0]!.id;
    const hole = [[2, 2], [2, 3], [3, 3], [3, 2]].map(([x, y]) => modelStore.addNode(x!, y!, 3));
    expect(setPlateHoles(slab, [hole])).toBeNull();
    expect(placePlanLoad({ kind: 'point', points: [{ x: 2.5, y: 2.5 }], value: 10, caseId: live(), z: 3, width: 0.15, size: 0.2 }, 'Q1').refused).toBe('noSlab');
    expect(placePlanLoad({ kind: 'point', points: [{ x: 4.5, y: 2.5 }], value: 10, caseId: live(), z: 3, width: 0.15, size: 0.2 }, 'Q2').refused).toBeUndefined();
  });

  it('finds a slab placed one shell per panel, to be meshed at the solve, as well as a drawn one', () => {
    const grid = { axes: [{ id: 'A', name: 'A', axis: 'x' as const, at: 0 }, { id: 'B', name: 'B', axis: 'x' as const, at: 6 }, { id: '1', name: '1', axis: 'y' as const, at: 0 }, { id: '2', name: '2', axis: 'y' as const, at: 5 }], levels };
    modelStore.setGrid(grid);
    for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1 });
    for (const [a, b] of [[[0, 0], [6, 0]], [[6, 0], [6, 5]], [[6, 5], [0, 5]], [[0, 5], [0, 0]]] as const) placeBeamOnPlan({ a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    placeSlabs(modelStore.grid!, { levels: ['N1'], thickness: 0.15, materialId: 1, meshSize: 1, meshAtSolve: true });
    expect(slabOutlines(), 'the panel\'s corners give its outline').toHaveLength(1);
    const r = placePlanLoad({ kind: 'point', points: [{ x: 3, y: 2.5 }], value: 10, caseId: live(), z: 3, width: 0.15, size: 0.2 }, 'Q1');
    expect(r.refused).toBeUndefined();
    expect(buildingIssues().map((i) => i.kind)).not.toContain('panelWithoutSlab');
  });

  it.runIf(!unifiedPlates())('a slab placed one shell per panel takes a ribbed type: its shells the topping, its joists members on the mesh it gets at the solve', () => {
    const grid = { axes: [{ id: 'A', name: 'A', axis: 'x' as const, at: 0 }, { id: 'B', name: 'B', axis: 'x' as const, at: 6 }, { id: '1', name: '1', axis: 'y' as const, at: 0 }, { id: '2', name: '2', axis: 'y' as const, at: 5 }], levels };
    modelStore.setGrid(grid);
    for (const [a, b] of [[[0, 0], [6, 0]], [[6, 0], [6, 5]], [[6, 5], [0, 5]], [[0, 5], [0, 0]]] as const) placeBeamOnPlan({ a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    placeSlabs(modelStore.grid!, { levels: ['N1'], thickness: 0.15, materialId: 1, meshSize: 1, meshAtSolve: true });
    const id = slabOutlines()[0]!.id;
    const loads = () => [...modelStore.model.groups.values()].filter((g) => g.kind === 'floorLoad').length;
    const n = loads();
    const g = modelStore.model.groups.get(id)!;
    modelStore.setGroupData(id, { ...(g.data ?? {}), typology: 'joist' });
    const m = seatSlabSystem(id, 'joist', DEFAULT_RIBS, 'x')!;
    const q = modelStore.quads.get(modelStore.model.groups.get(id)!.members.quads![0]!)!;
    expect(q.thickness).toBeCloseTo(DEFAULT_RIBS.c, 9);
    expect(m.thickness).toBeCloseTo(DEFAULT_RIBS.c, 9);
    expect(loads(), 'rectangular joists weigh as their members do: nothing to make up').toBe(n);
    expect(meshDeferredSlabs().slabs).toBe(1);
    const ribs = [...modelStore.model.groups.values()].find((x) => x.kind === RIB_GROUP_KIND && (x.data as { slab?: number }).slab === id)!;
    const shellNodes = new Set([...modelStore.quads.values()].flatMap((x) => x.nodes));
    const ends = (ribs.members.elements ?? []).flatMap((e) => [modelStore.elements.get(e)!.nodeI, modelStore.elements.get(e)!.nodeJ]);
    expect(ends.length).toBeGreaterThan(0);
    expect(ends.filter((n2) => !shellNodes.has(n2)), 'every joist node is a node of the slab mesh').toEqual([]);
    const ys = new Set((ribs.members.elements ?? []).map((e) => modelStore.nodes.get(modelStore.elements.get(e)!.nodeI)!.y.toFixed(3)));
    expect(ys.size, 'joists along X, one line every 0.6 m across the 5 m').toBe(8);
  });
});
