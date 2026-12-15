import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../draw-on-plan';
import { placeSlabOnPlan } from '../slab-on-plan';
import { placeWallOnPlan } from '../wall-on-plan';
import { layoutCirculation } from '../circulation';
import { placeCirculation } from '../circulation-on-plan';
import { adoptDrawnElsewhere } from '../organize-import';
import { physicalGroups } from '../../../store/physical';
import { planPlateMesh, physicalPlates } from '../../../store/physical-plates';
import { beamShape } from '../edit-physical';
import type { Level } from '../../grid';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];
beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });

function building() {
  for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1 });
  for (const [a, b] of [[[0, 0], [6, 0]], [[6, 0], [6, 5]], [[6, 5], [0, 5]], [[0, 5], [0, 0]]] as const) placeBeamOnPlan({ a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
  placeSlabOnPlan({ corners: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 0, y: 5 }], level: levels[1]!, thickness: 0.15, materialId: 1 });
  placeWallOnPlan({ a: { x: 8, y: 0 }, b: { x: 8, y: 4 }, thickness: 0.2, levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, meshSize: 1 });
  const spec = { path: [{ x: 1, y: 1 }, { x: 5, y: 1 }], width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08 };
  placeCirculation(spec, layoutCirculation(spec), { materialId: 1, waist: 0.15 });
}

describe('the two ways of modelling, mixed', () => {
  it('leaves a building drawn in the Building mode as it is, meshed or not', () => {
    building();
    const before = JSON.stringify(physicalGroups().map((g) => [g.id, g.name, g.members]));
    expect(adoptDrawnElsewhere()).toBe(0);
    for (const p of physicalPlates()) planPlateMesh(p.id);
    expect(adoptDrawnElsewhere()).toBe(0);
    expect(JSON.stringify(physicalGroups().map((g) => [g.id, g.name]))).toBe(JSON.stringify(JSON.parse(before).map((x: unknown[]) => [x[0], x[1]])));
  });

  it('takes bars and shells drawn with the other tools into the building, on their levels, with no undo step of their own', () => {
    building();
    const a = modelStore.addNode(3, 2.5, 0), b = modelStore.addNode(3, 2.5, 3);
    modelStore.addElement(a, b);
    const n = [modelStore.addNode(10, 0, 3), modelStore.addNode(14, 0, 3), modelStore.addNode(14, 4, 3), modelStore.addNode(10, 4, 3)];
    modelStore.addQuad([n[0]!, n[1]!, n[2]!, n[3]!], 1, 0.12);
    modelStore.addElement(n[0]!, n[1]!);
    const undo = historyStore.undoCount;
    expect(adoptDrawnElsewhere()).toBe(3);
    expect(historyStore.undoCount).toBe(undo);
    const added = physicalGroups().filter((g) => g.physical.provenance !== 'declared');
    expect(added.map((g) => [g.physical.kind, g.physical.levelFrom, g.physical.levelTo]).sort()).toEqual([['beam', 'N1', 'N1'], ['column', 'N0', 'N1'], ['slab', 'N1', 'N1']]);
    expect(beamShape(added.find((g) => g.physical.kind === 'beam')!), 'the beam is read by the Building lists').not.toBeNull();
    expect(adoptDrawnElsewhere(), 'and read once').toBe(0);
  });
});
