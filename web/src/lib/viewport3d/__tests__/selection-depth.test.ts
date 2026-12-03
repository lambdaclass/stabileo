import { beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { historyStore, modelStore, uiStore } from '../../store';
import { applyPlateMeshes, createPlate, planPlateMesh } from '../../store/physical-plates';
import { plateElements, setPlateType } from '../../model/building/plate-types';
import { layoutCirculation, type CirculationSpec } from '../../model/building/circulation';
import { placeCirculation } from '../../model/building/circulation-on-plan';
import { buildingView } from '../../store/building-view.svelte';
import { buildingDetailSpecs } from '../building-detail';
import { COLORS, liftSelected } from '../../three/selection-helpers';

function slab(type: string): number {
  const ns = [[0, 0], [4, 0], [4, 4], [0, 4]].map(([x, y]) => modelStore.addNode(x!, y!, 3));
  const { id } = createPlate({ outline: ns, materialId: 1, thickness: 0.2 }) as { id: number };
  applyPlateMeshes([planPlateMesh(id)!]);
  expect(setPlateType(plateElements([id], [])[0]!, type)).toBeNull();
  return id;
}
const quadsOf = (id: number) => (modelStore.model.groups.get(id)!.members.quads ?? []).map((q) => `q${q}`);

describe('what is selected is drawn in the selection colour, as built', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); uiStore.clearSelection(); });

  it('a hollow-core slab picked by its shells is drawn red as built, and in its own colour when not', () => {
    const id = slab('hollowCore');
    expect(buildingDetailSpecs(true).slabs[0]!.color).not.toBe(COLORS.elementSelected);
    uiStore.setSelection(new Set(), new Set(), true, new Set(quadsOf(id).slice(0, 1)));
    expect(buildingDetailSpecs(true).slabs[0]!.color).toBe(COLORS.elementSelected);
    uiStore.clearSelection();
    uiStore.selectPlates([id], true);
    expect(buildingDetailSpecs(true).slabs[0]!.color).toBe(COLORS.elementSelected);
  });

  it('a stair drawn with its steps is drawn red when picked', () => {
    const spec: CirculationSpec = { path: [{ x: 0, y: 0 }, { x: 4, y: 0 }], width: 1.2, zFrom: 0, zTo: 2.5, riserTarget: 0.175, maxSlope: 0.08 };
    const r = placeCirculation(spec, layoutCirculation(spec), { materialId: 1, waist: 0.15 });
    const was = buildingView.stairs;
    buildingView.stairs = 'steps';
    try {
      expect(buildingDetailSpecs(true).stairs[0]!.color).not.toBe(COLORS.elementSelected);
      uiStore.selectPlates([r.groupId!], true);
      expect(buildingDetailSpecs(true).stairs[0]!.color).toBe(COLORS.elementSelected);
    } finally { buildingView.stairs = was; }
  });
});

describe('a selected solid wins the faces it shares', () => {
  it('pulls its own material forward and puts back what it had', () => {
    const shared = new THREE.MeshStandardMaterial({ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    shared.userData.shared = true;
    const a = new THREE.Mesh(new THREE.BoxGeometry(), shared), b = new THREE.Mesh(new THREE.BoxGeometry(), shared);
    const group = new THREE.Group().add(a);
    liftSelected(group, true);
    const m = a.material as THREE.Material;
    expect([m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits]).toEqual([true, -1, -4]);
    expect(b.material, 'the neighbour sharing the material keeps it').toBe(shared);
    expect(shared.polygonOffsetFactor).toBe(1);
    liftSelected(group, true);
    liftSelected(group, false);
    expect([m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits]).toEqual([true, 1, 1]);
  });
});
