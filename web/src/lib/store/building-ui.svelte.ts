/**
 * The Building mode's own state: the step on screen, and the materials each kind of element is
 * drawn in. The materials are the project's (`designData.buildingMaterials`), stated once in the
 * first step; a kind with none takes the model's first material of its family.
 */
import { modelStore } from './model.svelte';
import { designData, patchDesignData } from './design-data';
import { familyOfMaterial, type TypologyFamily } from '../model/building/typology-defaults';
import type { BuildingMaterialKind } from '../model/design-data';
import type { PlanDrawKind } from './plan-draw.svelte';

export type BuildingTool = 'site' | 'storeys' | 'columns' | 'beams' | 'slabs' | 'stairs' | 'review';
export const BUILDING_TOOLS: readonly BuildingTool[] = ['site', 'storeys', 'columns', 'beams', 'slabs', 'stairs', 'review'];
/** What each step draws on the plan, its own first. */
export const STEP_DRAWS: Record<BuildingTool, readonly PlanDrawKind[]> = {
  site: [], storeys: [], columns: ['column'], beams: ['beam'], slabs: ['slab', 'load'], stairs: ['stair'], review: ['load'],
};

let tool = $state<BuildingTool>('columns');
/** Whether the loads are drawn while the building is modelled: off, so they do not cover what is drawn; turned on from «Review and loads». */
let showLoads = $state(false);

const FAMILY: Record<BuildingMaterialKind, TypologyFamily> = {
  column: 'concrete', wall: 'concrete', beam: 'concrete', slab: 'concrete', foundation: 'concrete', steel: 'steel', timber: 'timber',
};
const ofFamily = (fam: TypologyFamily) => [...modelStore.materials.values()].filter((m) => familyOfMaterial(m) === fam);

/** The material stated for a kind, while it is still in the model and of its family; else the model's first of that family. */
function stated(kind: BuildingMaterialKind): number {
  void modelStore.designData;
  const id = designData().buildingMaterials?.[kind];
  const m = id !== undefined ? modelStore.materials.get(id) : undefined;
  if (m && familyOfMaterial(m) === FAMILY[kind]) return m.id;
  return ofFamily(FAMILY[kind])[0]?.id ?? 0;
}

export const buildingUi = {
  get tool() { return tool; },
  set tool(v: BuildingTool) { tool = v; },
  get showLoads() { return showLoads; },
  set showLoads(v: boolean) { showLoads = v; },
  /** The material a kind is drawn in; with none of its family in the model, the model's first, so nothing is drawn in a material that is not there. */
  material(kind: BuildingMaterialKind): number { return stated(kind) || [...modelStore.materials.keys()][0] || 0; },
  setMaterial(kind: BuildingMaterialKind, id: number) {
    patchDesignData({ buildingMaterials: { ...(designData().buildingMaterials ?? {}), [kind]: id } });
  },
  /** The concrete of a kind of element, or of the beams when none is said. */
  get concreteId() { return stated('beam'); },
  get steelId() { return stated('steel'); },
  /** The material an element of `kind` is drawn in, for a typology of family `fam`. */
  materialFor(fam: TypologyFamily | null, kind: 'column' | 'wall' | 'beam' | 'slab' | 'foundation' = 'beam'): number {
    if (fam === 'steel') return stated('steel') || stated(kind);
    if (fam === 'timber') return stated('timber') || stated(kind);
    return stated(kind) || [...modelStore.materials.keys()][0] || 0;
  },
};
