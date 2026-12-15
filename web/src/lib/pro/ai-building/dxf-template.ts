import { coreBBox, suggestUnitFromExtent, typicalEntitySize } from '../../cad/parse';
import { CAD_UNIT_SCALE, type CadDocument, type CadUnit } from '../../cad/types';
import { addUnderlays, underlayFromDrawing } from '../../store/underlays';
import type { Underlay } from '../../model/underlay';

/** The unit a drawing is read in: its header's, unless the drawing's size says otherwise. */
export function drawingUnit(doc: CadDocument): CadUnit {
  const declared = doc.suggestedUnit ?? 'm';
  return suggestUnitFromExtent(coreBBox(doc), declared, typicalEntitySize(doc))?.suggested ?? declared;
}

/**
 * A drawing laid as a template at `z`, its core's lower-left corner on the origin, so the plan's
 * coordinates read in metres from there; every layer with something on it, in the unit it was drawn in.
 */
export function layDxfTemplate(doc: CadDocument, name: string, o: { z?: number; levelId?: string; layers?: readonly string[] } = {}): { underlay: Underlay; unit: CadUnit; truncated: boolean } | null {
  const unit = drawingUnit(doc);
  const k = CAD_UNIT_SCALE[unit];
  const core = coreBBox(doc);
  const layers = o.layers ?? doc.layers.filter((l) => !l.hidden && l.total > 0).map((l) => l.name);
  const laid = underlayFromDrawing(doc, {
    name, unit, layers, z: o.z ?? 0, ...(o.levelId ? { levelId: o.levelId } : {}),
    ref: core ? { x: core.minX * k, y: core.minY * k } : { x: 0, y: 0 }, target: { x: 0, y: 0 }, source: name,
  });
  if (!laid) return null;
  addUnderlays([laid.underlay]);
  return { underlay: laid.underlay, unit, truncated: laid.truncated };
}
