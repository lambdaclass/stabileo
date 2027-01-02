import { modelStore } from './model.svelte';
import { inConcrete } from './rc-sheets.svelte';
import { isRectangle } from '../rc-sheets/section-shape';

/** Whether a member is a concrete one whose section is not known to be a solid rectangle: of another shape, or without a width or a depth. */
export function notRectangular(elementId: number): boolean {
  const e = modelStore.elements.get(elementId), s = e && modelStore.sections.get(e.sectionId);
  return !!e && inConcrete(e.materialId) && !isRectangle(s);
}
