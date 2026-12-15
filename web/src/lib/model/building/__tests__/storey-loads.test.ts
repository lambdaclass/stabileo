import { describe, it, expect, beforeEach } from 'vitest';
import { historyStore, modelStore } from '../../../store';
import type { Level } from '../../grid';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../draw-on-plan';
import { placeSlabOnPlan } from '../slab-on-plan';
import { setStoreyLoad, storeyLoad } from '../storey-loads';
import { syncDefinedLoadsForAnalysis } from '../../../store/defined-loads';
import { preparePlatesForAnalysis } from '../../../store/physical-plates';
import { prepareAnalysisModel } from '../../../store/prepare-analysis-model';
import { addFloorLoadDef } from '../../../store/defined-loads';
import { addSlabLoads } from '../../../pro/ai-building/draft';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];
const corners: Array<[number, number]> = [[0, 0], [6, 0], [6, 4], [0, 4]];

function frame() {
  modelStore.setGrid({ axes: [], levels });
  for (const [x, y] of corners) placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, fixBase: true });
  corners.forEach(([x, y], i) => { const [x2, y2] = corners[(i + 1) % 4]!; placeBeamOnPlan({ a: { x, y }, b: { x: x2, y: y2 }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 }); });
}

const fromStorey = (kind: 'surface3d' | 'distributed3d') => modelStore.model.loads.filter((l) => l.type === kind && (l.data as { fromDef?: number }).fromDef !== undefined);

describe('a storey\'s load', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('stated before its slabs are drawn goes onto the beams, and onto the slab once there is one', () => {
    frame();
    expect(setStoreyLoad(levels[1]!, 'live', 3)).toBe(true);
    expect(storeyLoad(levels[1]!, 'live')).toBe(3);
    syncDefinedLoadsForAnalysis();
    expect(fromStorey('distributed3d').length, 'no slab yet: two-way onto the four beams').toBeGreaterThan(0);
    expect(fromStorey('surface3d')).toHaveLength(0);
    placeSlabOnPlan({ corners: corners.map(([x, y]) => ({ x, y })), level: levels[1]!, thickness: 0.15, materialId: 1 });
    expect(preparePlatesForAnalysis().ok).toBe(true);
    syncDefinedLoadsForAnalysis();
    expect(fromStorey('surface3d').length, 'the slab carries it').toBeGreaterThan(0);
    expect(fromStorey('distributed3d'), 'and the beams no longer take it straight').toHaveLength(0);
  });

  it('with its slab drawn and not meshed yet, waits for it instead of loading the beams; meshed, the slab carries q times its area once', () => {
    frame();
    placeSlabOnPlan({ corners: corners.map(([x, y]) => ({ x, y })), level: levels[1]!, thickness: 0.15, materialId: 1 });
    expect(setStoreyLoad(levels[1]!, 'dead', 2)).toBe(true);
    syncDefinedLoadsForAnalysis();
    expect(fromStorey('distributed3d'), 'the beams wait for the slab').toHaveLength(0);
    expect(prepareAnalysisModel().plates.ok).toBe(true);
    syncDefinedLoadsForAnalysis();
    const area = (q: number) => { const p = modelStore.quads.get(q)?.nodes.map((n) => modelStore.nodes.get(n)!) ?? []; return p.length === 4 ? Math.abs((p[2]!.x - p[0]!.x) * (p[3]!.y - p[1]!.y) - (p[2]!.y - p[0]!.y) * (p[3]!.x - p[1]!.x)) / 2 : 0; };
    const total = fromStorey('surface3d').reduce((s, l) => s + (l.data as { q: number; quadId: number }).q * area((l.data as { quadId: number }).quadId), 0);
    expect(total).toBeCloseTo(2 * 6 * 4, 6);
    expect(fromStorey('distributed3d')).toHaveLength(0);
  });

  it('Stabileo AI\'s loads are the storeys\' own, and a level\'s plain slab load from before is taken as the storey\'s: stating it again replaces it, never adds a second', () => {
    frame();
    modelStore.setGrid({ axes: [], levels });
    addSlabLoads([{ name: 'P1', z: 3 }], 2, 3);
    expect(storeyLoad(levels[1]!, 'dead')).toBe(2);
    expect(storeyLoad(levels[1]!, 'live')).toBe(3);
    modelStore.clear(); historyStore.clear(); frame();
    const dead = modelStore.model.loadCases.find((c) => c.type === 'D')!.id;
    addFloorLoadDef('Dead load · P1', { caseId: dead, q: 1.5, target: { by: 'level', z: 3 }, distribution: 'slab' });
    expect(storeyLoad(levels[1]!, 'dead')).toBe(1.5);
    setStoreyLoad(levels[1]!, 'dead', 2.5);
    const defs = [...modelStore.model.groups.values()].filter((g) => g.kind === 'floorLoad');
    expect(defs).toHaveLength(1);
    expect((defs[0]!.data as { q: number }).q).toBe(2.5);
  });
});


describe('a building\'s self-weight', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('is seated in the dead-load case when a building begins with nothing drawn and no rule, and only then', async () => {
    const { buildingSelfWeight, seatBuildingSelfWeight } = await import('../storey-loads');
    const dead = modelStore.model.loadCases.find((c) => c.type === 'D')!.id;
    modelStore.model.analysis = undefined;
    expect(seatBuildingSelfWeight()).toBe(true);
    expect(modelStore.analysis?.selfWeight).toEqual([{ caseId: dead, direction: 'Z', factor: -1 }]);
    expect(buildingSelfWeight()).toBe(true);
    expect(seatBuildingSelfWeight(), 'once').toBe(false);
    modelStore.clear();
    modelStore.adoptAnalysis({ selfWeight: [] });
    expect(seatBuildingSelfWeight(), 'an empty rule the user chose stays').toBe(false);
    modelStore.clear();
    modelStore.model.analysis = undefined;
    frame();
    expect(seatBuildingSelfWeight(), 'a model already drawn keeps what the PRO rules gave it').toBe(false);
  });

  it('is put in and taken out of the dead load from the loads step, one undo step each, leaving other rules be', async () => {
    const { buildingSelfWeight, setBuildingSelfWeight } = await import('../storey-loads');
    frame();
    const dead = modelStore.model.loadCases.find((c) => c.type === 'D')!.id;
    modelStore.adoptAnalysis({ selfWeight: [{ caseId: dead, direction: 'X', factor: 0.1 }] });
    expect(buildingSelfWeight()).toBe(false);
    expect(setBuildingSelfWeight(true)).toBe(true);
    expect(buildingSelfWeight()).toBe(true);
    expect(modelStore.analysis?.selfWeight).toHaveLength(2);
    expect(setBuildingSelfWeight(false)).toBe(true);
    expect(modelStore.analysis?.selfWeight).toEqual([{ caseId: dead, direction: 'X', factor: 0.1 }]);
    historyStore.undo();
    expect(buildingSelfWeight()).toBe(true);
  });
});
