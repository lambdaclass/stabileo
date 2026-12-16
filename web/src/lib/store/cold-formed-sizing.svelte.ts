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
import { COLD_FORMED_SIZING_FAMILIES, runSizingOffThread, sizingRequest, type ColdFormedSizingCriteria, type ColdFormedSizingResult, type SizingMemberInput } from '../engine/codes/argentina/cirsoc303-sizing';
import { isEngineError, isEngineUnavailable, engineFailureText } from '../engine/engine-unavailable';

function createColdFormedSizing() {
  let criteria = $state<ColdFormedSizingCriteria>({ families: [...COLD_FORMED_SIZING_FAMILIES], rankBy: 'weight', deflection: true });
  let last = $state.raw<{ key: string; results: unknown; sheet: unknown; criteria: ColdFormedSizingCriteria; result: ColdFormedSizingResult } | null>(null);
  let error = $state<{ key: string; message: string; detail?: string } | null>(null);
  let running = $state<string | null>(null);
  let runs = 0;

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
    /** Whether the search for `key` is running. */
    runningFor(key: string): boolean { return running === key; },

    /**
     * Rank the candidates of the chosen families for the members `ids`, which share one section, in
     * a worker. A later run supersedes this one; its answer then resolves null and is not kept.
     */
    async run(key: string, ids: readonly number[]): Promise<ColdFormedSizingResult | null> {
      const run = ++runs;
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
      const basis = { key, results: resultsStore.results3D, sheet: steelSheets.sheet, criteria };
      running = key;
      try {
        const result = await runSizingOffThread(req);
        if (run !== runs) return null;
        last = { ...basis, result };
        return result;
      } catch (e) {
        if (!isEngineError(e)) throw e;
        if (run === runs) error = isEngineUnavailable(e) ? { key, message: 'engine.unavailable' } : { key, message: 'engine.failed', detail: engineFailureText(e) };
        return null;
      } finally {
        if (run === runs) running = null;
      }
    },

    clear(): void { runs++; running = null; last = null; error = null; },
  };
}

export const coldFormedSizing = createColdFormedSizing();
