/**
 * The CIRSOC 303 alternatives for a group of cold-formed members on the steel sheet: asked for on
 * the analysis on hand, shown until it changes. Applying one goes through the sheet
 * (`steelSheets.assignProfile`), which solves and checks again: an alternative is a proposal made
 * against one analysis, never shown as verified on another.
 */
import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { membersFor } from './steel-optimise.svelte';
import { steelSheets } from './steel-sheets.svelte';
import { amplifiedNow } from '../steel-sheets/checkers';
import { sheetDeflections } from '../steel-sheets/deflection';
import { coldFormedGeometryOf } from '../engine/codes/argentina/cirsoc303';
import { COLD_FORMED_SIZING_FAMILIES, runSizing, sizingRequest, type ColdFormedSizingCriteria, type ColdFormedSizingResult, type SizingMemberInput } from '../engine/codes/argentina/cirsoc303-sizing';
import { isEngineError, isEngineUnavailable, engineFailureText } from '../engine/engine-unavailable';

function createColdFormedSizing() {
  let criteria = $state<ColdFormedSizingCriteria>({ families: [...COLD_FORMED_SIZING_FAMILIES], rankBy: 'weight', deflection: true });
  let last = $state.raw<{ key: string; results: unknown; sheet: unknown; criteria: ColdFormedSizingCriteria; result: ColdFormedSizingResult } | null>(null);
  let error = $state<{ key: string; message: string; detail?: string } | null>(null);

  return {
    get criteria(): ColdFormedSizingCriteria { return criteria; },
    setCriteria(patch: Partial<ColdFormedSizingCriteria>): void { criteria = { ...criteria, ...patch }; },

    /** The alternatives read for `key` on the analysis, the sheet and the criteria on hand, or null: a declaration changed since checks the sheet again. */
    resultFor(key: string): ColdFormedSizingResult | null {
      return last && last.key === key && last.results === resultsStore.results3D && last.sheet === steelSheets.sheet && last.criteria === criteria ? last.result : null;
    },
    errorFor(key: string): { message: string; detail?: string } | null {
      return error && error.key === key ? error : null;
    },

    /** Rank the candidates of the chosen families for the members `ids`, which share one section. */
    run(key: string, ids: readonly number[]): ColdFormedSizingResult | null {
      error = null;
      const live = ids.filter((id) => modelStore.elements.has(id));
      const own = modelStore.sections.get(modelStore.elements.get(live[0] ?? -1)?.sectionId ?? -1);
      const geometry = coldFormedGeometryOf(own);
      if (!geometry || !resultsStore.results3D) { error = { key, message: 'c303.ui.sizing.notReadable' }; return null; }
      const { members, materialOf } = membersFor(live);
      if (members.length !== live.length || !members.every((m) => materialOf.has(m.elementId))) { error = { key, message: 'c303.ui.sizing.memberData' }; return null; }
      const deflections = sheetDeflections(live);
      const secondOrder = amplifiedNow();
      const inputs: SizingMemberInput[] = members.map((m) => {
        const sec = modelStore.sections.get(modelStore.elements.get(m.elementId)?.sectionId ?? -1);
        const declarations = modelStore.elements.get(m.elementId)?.coldFormed;
        const deflection = deflections.get(m.elementId);
        return {
          elementId: m.elementId, material: materialOf.get(m.elementId)!, lengths: m.lengths as SizingMemberInput['lengths'], demand: m.demand, secondOrder,
          section: { iy: sec?.iy, iz: sec?.iz },
          ...(declarations ? { declarations } : {}),
          ...(deflection ? { deflection } : {}),
        };
      });
      const req = sizingRequest(inputs, criteria, geometry);
      if ('refusal' in req) { error = { key, message: `c303.ui.sizing.${req.refusal}` }; return null; }
      try {
        const result = runSizing(req);
        last = { key, results: resultsStore.results3D, sheet: steelSheets.sheet, criteria, result };
        return result;
      } catch (e) {
        if (!isEngineError(e)) throw e;
        error = isEngineUnavailable(e) ? { key, message: 'engine.unavailable' } : { key, message: 'engine.failed', detail: engineFailureText(e) };
        return null;
      }
    },

    clear(): void { last = null; error = null; },
  };
}

export const coldFormedSizing = createColdFormedSizing();
