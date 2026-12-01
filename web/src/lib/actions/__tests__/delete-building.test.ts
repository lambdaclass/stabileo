/**
 * The Delete key on what the Building mode drew: the element goes whole, as its list and its edit
 * card delete it, and nothing of it is left behind.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { historyStore, modelStore, uiStore } from '../../store';
import { deleteSelection, hasDeletableSelection } from '../delete-selection';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../../model/building/draw-on-plan';
import { placeSlabOnPlan } from '../../model/building/slab-on-plan';
import { layoutCirculation, type CirculationSpec } from '../../model/building/circulation';
import { placeCirculation, placeCirculationAsLoads, storedCirculations } from '../../model/building/circulation-on-plan';
import { selectPhysical } from '../../model/building/edit-physical';
import { physicalGroups } from '../../store/physical';
import type { Level } from '../../model/grid';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];
const stair: CirculationSpec = { path: [{ x: 1, y: 1 }, { x: 5.5, y: 1 }], width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08 };

beforeEach(() => {
  historyStore.clear(); modelStore.clear(); uiStore.analysisMode = 'pro'; uiStore.clearSelection();
  modelStore.setGrid({ axes: [], levels });
});

describe('the Delete key on the building', () => {
  it('deletes a slab picked whole, which has no shells of its own until it is meshed', () => {
    const slab = placeSlabOnPlan({ corners: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 0, y: 5 }], level: levels[1]!, thickness: 0.15, materialId: 1 });
    selectPhysical([slab.groupId!]);
    expect(hasDeletableSelection()).toBe(true);
    expect(deleteSelection()).toBe(true);
    expect(modelStore.model.groups.has(slab.groupId!)).toBe(false);
  });

  it('deletes a stair with its plates and leaves no layout to draw', () => {
    const r = placeCirculation(stair, layoutCirculation(stair), { materialId: 1, waist: 0.15 });
    selectPhysical([r.groupId!]);
    deleteSelection();
    expect(storedCirculations()).toEqual([]);
    expect(modelStore.quads.size).toBe(0);
  });

  it('deletes a stair put on its supports as loads, its loads with it', () => {
    placeBeamOnPlan({ a: { x: 5.5, y: -1 }, b: { x: 5.5, y: 3 }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    const r = placeCirculationAsLoads(stair, layoutCirculation(stair), { materialId: 1, waist: 0.15, live: 3 });
    expect(r.loads).toBeGreaterThan(0);
    selectPhysical([r.groupId!]);
    expect(hasDeletableSelection()).toBe(true);
    deleteSelection();
    expect(modelStore.model.groups.has(r.groupId!)).toBe(false);
    expect(modelStore.model.loads.filter((l) => l.type === 'distributed3d')).toHaveLength(0);
  });

  it('deletes a beam and a column whole, leaving no empty element behind, in one undo step', () => {
    const c = placeColumnOnPlan({ footprint: footprintAt({ x: 0, y: 0 }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1 });
    const b = placeBeamOnPlan({ a: { x: 0, y: 0 }, b: { x: 5, y: 0 }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    const before = physicalGroups().length;
    selectPhysical([c.groupId!, b.groupId!]);
    const undo = historyStore.undoCount;
    deleteSelection();
    expect(physicalGroups()).toHaveLength(before - 2);
    expect(modelStore.elements.size).toBe(0);
    expect(historyStore.undoCount - undo).toBe(1);
  });

  it('deletes only the bar picked of a beam over several spans, keeping the rest of the beam', () => {
    placeColumnOnPlan({ footprint: footprintAt({ x: 3, y: 0 }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1 });
    const b = placeBeamOnPlan({ a: { x: 0, y: 0 }, b: { x: 6, y: 0 }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    const bars = modelStore.model.groups.get(b.groupId!)!.members.elements!;
    expect(bars.length).toBeGreaterThan(1);
    uiStore.selectElement(bars[0]!, false);
    deleteSelection();
    expect(modelStore.model.groups.get(b.groupId!)?.members.elements?.length).toBe(bars.length - 1);
  });
});
