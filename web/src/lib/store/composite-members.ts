import { modelStore } from './model.svelte';
import { materialFamilyOf } from '../engine/steel/material-family';
import { catalogueGradeFamily } from '../engine/steel/grade-family';

/** The members that can be made composite: those of a steel. */
export const steelMembers = () => [...modelStore.elements.values()].filter((e) => {
  const m = modelStore.materials.get(e.materialId);
  return !!m && materialFamilyOf(m as never, catalogueGradeFamily).family === 'steel';
});
