import type * as Solver from '../../../../lib/engine/wasm-solver';
import { holdPrerender } from '../../../../lib/prerender-hold';

export type Engine = typeof Solver;

let engine = $state.raw<Engine | null>(null);
let failed = $state(false);
let loading: Promise<void> | null = null;

/** Starts the engine once for the page. A failed start can be asked for again. */
export function startEngine(): Promise<void> {
  loading ??= holdPrerender(import('../../../../lib/engine/wasm-solver')
    .then(async (solver) => { await solver.initSolver(); engine = solver; failed = false; })
    .catch((error) => { failed = true; loading = null; console.error('The engine did not start', error); }));
  return loading;
}

export const engineState = {
  get solver() { return engine; },
  get failed() { return failed; },
};
