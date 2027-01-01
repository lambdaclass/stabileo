import { modelStore } from './model.svelte';
import { inConcrete } from './rc-sheets.svelte';
import { isRectangle } from '../rc-sheets/section-shape';

/** Whether a member is a concrete one whose section has a width and a depth it does not fill. */
export function notRectangular(elementId: number): boolean {
  const e = modelStore.elements.get(elementId), s = e && modelStore.sections.get(e.sectionId);
  return !!e && !!s?.b && !!s.h && inConcrete(e.materialId) && !isRectangle(s);
}
