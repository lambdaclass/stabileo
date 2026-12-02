/**
 * The model as an analysis reads it, made ready: the slabs placed to be meshed at the analysis
 * meshed (with their columns' sections, `deferred-slabs.ts`), the physical plates with no mesh or
 * an out-of-date one meshed (`physical-plates.ts`). The solve does it before reading its input; the
 * building's loads step does it too, so every load (the storeys', the slabs' systems', a
 * partition's) stands on its shells before anything is solved, not only those put on shells at once.
 */
import { meshDeferredSlabs, representFootprints } from '../model/building/deferred-slabs';
import { preparePlatesForAnalysis, type PlatePreparation } from './physical-plates';

export interface PreparedModel { footprintSlabs: number; deferred: { slabs: number; shells: number }; plates: PlatePreparation }

export function prepareAnalysisModel(): PreparedModel {
  const footprintSlabs = representFootprints().slabs;
  const deferred = meshDeferredSlabs();
  return { footprintSlabs, deferred: { slabs: deferred.slabs, shells: deferred.shells }, plates: preparePlatesForAnalysis() };
}
