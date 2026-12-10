import { describe, it, expect, beforeEach } from 'vitest';
import { unifiedPlates } from '../../../features';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import { uiStore } from '../../../store/ui.svelte';
import '../../../store/index';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../../building/draw-on-plan';
import { placeWallOnPlan } from '../../building/wall-on-plan';
import { placeSlabOnPlan } from '../../building/slab-on-plan';
import { layoutCirculation } from '../../building/circulation';
import { placeCirculation, storedCirculations } from '../../building/circulation-on-plan';
import { prepareAnalysisModel } from '../../../store/prepare-analysis-model';
import { syncDefinedLoadsForAnalysis } from '../../../store/defined-loads';
import { findJoints } from '../find';
import { fixJoints } from '../apply';
import type { Level } from '../../grid';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];
const at = (id: number) => { const n = modelStore.nodes.get(id)!; return { x: n.x, y: n.y, z: n.z ?? 0 }; };
const wallNodes = () => new Set([...modelStore.quads.values()].filter((q) => new Set(q.nodes.map((n) => at(n).y)).size === 1).flatMap((q) => q.nodes));

beforeEach(() => { modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro'; modelStore.setGrid({ axes: [], levels }); });

describe('the joints a model leaves open', () => {
  it('a beam put on a wall\'s nearest node is found by how far it slid, and joined where it reaches the wall', () => {
    placeWallOnPlan({ a: { x: 0, y: 0 }, b: { x: 6, y: 0 }, thickness: 0.2, levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, meshSize: 1, fixBase: true });
    placeColumnOnPlan({ footprint: footprintAt({ x: 2.4, y: 4 }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, fixBase: true });
    const beam = placeBeamOnPlan({ a: { x: 2.4, y: 4 }, b: { x: 2.4, y: 0.3 }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 }).bars[0]!;
    const found = findJoints();
    expect(found.map((f) => f.kind)).toEqual(['barToWall']);
    expect(found[0]!.gap).toBeCloseTo(0.4, 6);
    const r = fixJoints(found);
    expect(r).toEqual({ fixed: [found[0]!.key], failed: [] });
    const e = modelStore.elements.get(beam)!;
    expect(at(e.nodeJ), 'its end is a node of the wall where the beam\'s axis reaches it').toMatchObject({ x: 2.4, y: 0, z: 3 });
    expect(wallNodes().has(e.nodeJ), 'the wall was meshed again through that node').toBe(true);
    expect(e.offset?.j?.x ?? 0, 'nothing left along the wall').toBeCloseTo(0, 9);
    expect(e.offset?.j?.y ?? 0, 'the half thickness to the face stays').toBeCloseTo(0.1, 9);
    expect(findJoints()).toEqual([]);
    historyStore.undo();
    expect(at(modelStore.elements.get(beam)!.nodeJ).x, 'one undo step puts it back on the nearest node').toBe(2);
  });

  it('a free end run a little past a beam is framed into it, its drawn axis kept, and not also called a crossing', () => {
    const n = (x: number, y: number) => modelStore.addNode(x, y, 3);
    modelStore.addElement(n(3, 0), n(3, 5));
    const free = modelStore.addElement(n(0, 2), n(3.08, 2));
    const found = findJoints();
    expect(found.map((f) => f.kind)).toEqual(['freeEnd']);
    expect(found[0]!.gap).toBeCloseTo(0.08, 9);
    fixJoints(found);
    const e = modelStore.elements.get(free)!;
    expect(at(e.nodeJ)).toMatchObject({ x: 3, y: 2, z: 3 });
    expect(e.offset?.j?.x).toBeCloseTo(0.08, 9);
    expect([...modelStore.elements.values()].filter((x) => x.id !== free).every((x) => Math.abs(at(x.nodeI).x - 3) < 1e-9), 'the beam passed is cut where the end meets it').toBe(true);
    expect(modelStore.elements.size).toBe(3);
  });

  it('beams crossing on a level are recommended; braces crossing in a bay are offered, not recommended', () => {
    const n = (x: number, y: number, z: number) => modelStore.addNode(x, y, z);
    modelStore.addElement(n(0, 0, 3), n(4, 0, 3) as number);
    modelStore.addElement(n(2, -2, 3), n(2, 2, 3));
    modelStore.addElement(n(10, 0, 0), n(14, 0, 3));
    modelStore.addElement(n(10, 0, 3), n(14, 0, 0));
    const found = findJoints().filter((f) => f.kind === 'barsCross');
    expect(found.map((f) => f.recommended).sort()).toEqual([false, true]);
    const r = fixJoints(found.filter((f) => f.recommended));
    expect(r.fixed).toHaveLength(1);
    expect(modelStore.elements.size, 'only the beams were cut').toBe(6);
    expect(findJoints().map((f) => f.recommended)).toEqual([false]);
  });

  it('a member passing a node of the model is cut there', () => {
    const bar = modelStore.addElement(modelStore.addNode(0, 0, 0), modelStore.addNode(4, 0, 0));
    const mid = modelStore.addNode(1, 0, 0);
    modelStore.addElement(mid, modelStore.addNode(1, 0, 3));
    const found = findJoints();
    expect(found).toMatchObject([{ kind: 'nodeOnBar', elements: [bar], nodes: [mid], count: 1 }]);
    fixJoints(found);
    expect([...modelStore.elements.values()].filter((e) => e.nodeI === mid || e.nodeJ === mid)).toHaveLength(3);
  });

  it('a frame drawn on a plan, its beams framing into columns and each other, leaves nothing to review', () => {
    for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, fixBase: true });
    for (const [a, b] of [[[0, 0], [6, 0]], [[6, 0], [6, 5]], [[6, 5], [0, 5]], [[0, 5], [0, 0]], [[3, 0], [3, 5]]] as const) placeBeamOnPlan({ a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    placeSlabOnPlan({ corners: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 0, y: 5 }], level: levels[1]!, thickness: 0.15, materialId: 1 });
    expect(findJoints()).toEqual([]);
  });
});

const issue2832 = process.env.RUN_KNOWN_WRONG === '2832' ? it : it.skip;

describe('a stair resting on a slab', () => {
  function stairOverSlab() {
    for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, fixBase: true });
    for (const [a, b] of [[[0, 0], [6, 0]], [[6, 0], [6, 5]], [[6, 5], [0, 5]], [[0, 5], [0, 0]]] as const) placeBeamOnPlan({ a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    placeSlabOnPlan({ corners: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 0, y: 5 }], level: levels[1]!, thickness: 0.15, materialId: 1 });
    const spec = { path: [{ x: 0.8, y: 1.2 }, { x: 5, y: 1.2 }], width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08 };
    placeCirculation(spec, layoutCirculation(spec), { materialId: 1, waist: 0.15, live: 3 });
  }

  const joinsAndSolves = () => {
    stairOverSlab();
    const found = findJoints();
    expect(found).toMatchObject([{ kind: 'stairOnSlab', blocking: true, names: ['E1', 'L1'] }]);
    expect(prepareAnalysisModel().plates.ok, 'not joined, the analysis stops').toBe(false);
    expect(fixJoints(found).fixed).toHaveLength(1);
    expect(storedCirculations()[0]!.circulation.joined).toBe(true);
    expect(findJoints()).toEqual([]);
    expect(prepareAnalysisModel().plates).toMatchObject({ ok: true });
    syncDefinedLoadsForAnalysis();
    const r = modelStore.solve3D(true, false, true) as { equilibrium?: { equilibriumOk: boolean } } | string;
    expect(typeof r === 'string' ? r : r.equilibrium?.equilibriumOk).toBe(true);
  };
  if (unifiedPlates()) issue2832('known wrong result: #2832 is found as stopping the analysis; joined, it is meshed with the slab and the building solves in equilibrium', joinsAndSolves);
  else it('is found as stopping the analysis; joined, it is meshed with the slab and the building solves in equilibrium', joinsAndSolves);

  it('can be put on its supports as loads from the same row instead', () => {
    stairOverSlab();
    const found = findJoints();
    fixJoints(found, new Map([[found[0]!.key, 'asLoads']]));
    expect(storedCirculations()[0]!.circulation.asLoads).toBeTruthy();
    expect(findJoints()).toEqual([]);
  });
});
