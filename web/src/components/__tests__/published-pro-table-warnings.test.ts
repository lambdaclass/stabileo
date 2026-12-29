import { afterEach, expect, it } from 'vitest';
import { unifiedPlates } from '../../lib/features';
import { render } from 'svelte/server';
import ProResultTableModes from '../pro/ProResultTableModes.svelte';
import { modelStore, resultsStore, uiStore } from '../../lib/store';

afterEach(() => { resultsStore.clear(); modelStore.clear(); uiStore.analysisMode = '2d'; });

it.skipIf(unifiedPlates()).each(['reactions', 'forces', 'displacements'] as const)('known wrong result: #1928 published PRO %s tables retain the warning in every view', kind => {
  uiStore.analysisMode = 'pro';
  modelStore.clear();
  for (const item of [...modelStore.combinations]) modelStore.removeCombination(item.id);
  const clean = { displacements: [], reactions: [], elementForces: [], structuredDiagnostics: [] };
  const diagnostic = { code: 'known_issue', phase: 'NUM-INVARIANCE', severity: 'warning', value: 762, message: 'ENGINE' };
  const cautioned = { ...clean, structuredDiagnostics: [diagnostic] };
  const views = ['current', 'all', 'summary', 'envelope'] as const;
  for (const combination of [false, true]) {
    resultsStore.setResults3D((combination ? clean : cautioned) as never);
    if (combination) {
      const id = modelStore.addCombination('Case combination', [{ caseId: modelStore.model.loadCases[0]!.id, factor: 1 }]);
      resultsStore.setCombinationResults3D(new Map(), new Map([[id, cautioned]]) as never, null as never);
    }
    const notice = resultsStore.knownIssues3D;
    expect(notice.refused).toBe(false);
    expect(notice.messages).toHaveLength(1);
    for (const mode of kind === 'forces' ? [...views, 'maxType'] as const : views) {
      const html = render(ProResultTableModes, { props: { kind, mode } }).body;
      expect(html).toContain(notice.messages[0]);
      expect(html).toContain('role="alert"');
    }
    resultsStore.clear();
  }
  resultsStore.setResults3D(clean as never);
  expect(render(ProResultTableModes, { props: { kind } }).body).not.toContain('role="alert"');
});
