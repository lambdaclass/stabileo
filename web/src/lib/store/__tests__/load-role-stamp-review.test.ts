import { expect, it } from 'vitest';
import { assessProject } from '../../provenance/applicability';
import { RESULTS_VERSION } from '../../provenance/registry';
import { stampSolve } from '../../provenance/solve-stamp';
import { createRecheckStore } from '../recheck.svelte';

it.skip.each(['2d', '3d', 'pro'])('known wrong result: #2670 — a current %s stamp cannot reconcile an applied load regulation', async mode => {
  const id = 'pending-load-regulation-review';
  for (const analysis of ['linear', 'pdelta', 'plastic'] as const) {
    const solvedWith = stampSolve(analysis, null);
    const store = createRecheckStore();
    for (const regulationConfig of [1, 2, 3]) {
      const snapshot = {
        solvedWith, revisions: { regulationConfig }, designData: { loadBasis: { resultsVersion: RESULTS_VERSION } },
        regulations: { roles: { seismic: { state: 'applied', appliedAtRevision: 2 } } },
      };
      expect.soft(assessProject(snapshot, solvedWith, mode).changes.some(c => c.id === id)).toBe(regulationConfig < 2);
      store.openProject(snapshot, mode);
      await store.retry();
      expect(store.assessment?.changes.some(c => c.id === id && c.requiresLoadRegeneration)).toBe(regulationConfig < 2);
    }
  }
});
