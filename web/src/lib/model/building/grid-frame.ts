/**
 * A frame placed between the grid's axes in one call: columns at every crossing, beams along every
 * axis, slabs in every bay. The Building mode draws over templates instead; this stays for the
 * tests that need a building quickly, and for code that builds one from its axes.
 */
import { modelStore } from '../../store/model.svelte';
import { axesOf, sortedLevels } from '../grid';
import { placeFrame, placeSlabs, type PlaceResult } from './build-on-grid';
import { fittingChoice } from './typology-defaults';

export function frameOnGrid(o: { columns?: boolean; beams?: boolean; slabs?: boolean; levelTo?: string } = {}): PlaceResult[] {
  const g = modelStore.grid;
  if (!g) return [];
  const xs = axesOf(g, 'x'), ys = axesOf(g, 'y'), lv = sortedLevels(g);
  if (xs.length < 1 || ys.length < 1 || lv.length < 2) return [];
  const to = lv.find((l) => l.name === o.levelTo || l.id === o.levelTo) ?? lv[lv.length - 1]!;
  const mats = [...modelStore.materials.values()], secs = [...modelStore.sections.values()];
  const pick = (kind: 'column' | 'beam') => fittingChoice('concrete', kind, mats, secs, { materialId: 0, sectionId: 0 });
  const range = { x: [xs[0]!.id, xs[xs.length - 1]!.id] as [string, string], y: [ys[0]!.id, ys[ys.length - 1]!.id] as [string, string], levels: [lv[0]!.id, to.id] as [string, string] };
  const out: PlaceResult[] = [];
  const col = pick('column'), beam = pick('beam');
  if (o.columns !== false && col.sectionId !== null && col.materialId !== null) {
    out.push(placeFrame(g, { ...range, columns: { sectionId: col.sectionId, materialId: col.materialId }, beamsX: null, beamsY: null }, { columnTypology: 'concrete', fixBase: true }));
  }
  if (o.beams !== false && beam.sectionId !== null && beam.materialId !== null) {
    const b = { sectionId: beam.sectionId, materialId: beam.materialId };
    out.push(placeFrame(g, { ...range, columns: null, beamsX: b, beamsY: b }, { beamTypology: 'dropped' }));
  }
  if (o.slabs) {
    const m = mats.find((x) => (x as { fc?: number }).fc !== undefined)?.id ?? col.materialId ?? mats[0]?.id ?? 0;
    out.push(placeSlabs(g, { levels: lv.slice(1).map((l) => l.id), thickness: 0.15, materialId: m, meshSize: 1, typology: 'solid', meshAtSolve: true }));
  }
  return out;
}
