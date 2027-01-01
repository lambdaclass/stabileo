/**
 * The alternatives for a group of cold-formed members on the steel sheet: asked for on
 * the analysis on hand, shown until it changes. Applying one goes through the sheet
 * (`steelSheets.assignProfile`), which solves and checks again: an alternative is a proposal made
 * against one analysis, never shown as verified on another.
 */
import { resultsStore } from './results.svelte';
import { steelSheets } from './steel-sheets.svelte';
import { coldFormedSizingRequest, readOnOwnStiffness } from '../steel-sheets/checkers';
import { COLD_FORMED_SIZING_FAMILIES, runSizingOffThread, type ColdFormedSizingCriteria, type ColdFormedSizingResult } from '../engine/codes/argentina/cirsoc303-sizing';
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
      error = null;
      const req = coldFormedSizingRequest(ids, criteria, steelSheets.code);
      if ('refusal' in req) { error = { key, message: `c303.ui.sizing.${req.refusal}` }; return null; }
      const basis = { key, results: resultsStore.results3D, sheet: steelSheets.sheet, criteria };
      const run = ++runs;
      running = key;
      try {
        const sized = await runSizingOffThread(req);
        if (run !== runs) return null;
        const reading = readOnOwnStiffness(sized, ids, basis.criteria, steelSheets.code);
        let step = reading.next(), since = performance.now();
        while (!step.done) {
          if (performance.now() - since > 12) {
            await new Promise((resolve) => setTimeout(resolve, 0));
            if (run !== runs) return null;
            since = performance.now();
          }
          step = reading.next();
        }
        const result = step.value;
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
