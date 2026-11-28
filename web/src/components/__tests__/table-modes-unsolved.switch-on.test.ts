import { afterEach, describe, expect, it } from 'vitest';
import { fmtQ } from '../../lib/store/display-units.svelte';
import { render } from 'svelte/server';

const { default: ProResultTableModes } = await import('../pro/ProResultTableModes.svelte');
const { modelStore, resultsStore, uiStore } = await import('../../lib/store');

describe('the maximum-by-type table with combinations defined and none solved', () => {
  afterEach(() => { resultsStore.clear3D(); modelStore.clear(); uiStore.analysisMode = '2d'; });

  it.skip('known wrong result: #2670 — keeps a recognizable case force out of the unsolved combination table', () => {
    uiStore.analysisMode = 'pro';
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0);
    modelStore.addElement(a, b, 'frame');
    modelStore.addSupport(a, 'fixed3d');
    const caseId = modelStore.model.loadCases[0]!.id;
    modelStore.addNodalLoad3D(b, 137, 0, 0, 0, 0, 0, caseId);
    const combo = modelStore.addCombination('1.4D', [{ caseId, factor: 1.4 }]);
    const solve = () => {
      const single = modelStore.solve3D(false, false, true);
      if (!single || typeof single === 'string') throw new Error(String(single));
      resultsStore.setResults3D(single);
      return render(ProResultTableModes, { props: { kind: 'forces', mode: 'maxType' } }).body;
    };
    const withheld = solve();
    expect(withheld).toContain('data-testid="tm-maxtype-unsolved"');
    expect(withheld).not.toContain('data-testid="tm-maxtype"');
    expect(withheld).not.toContain('>' + fmtQ(137, 'force') + '</td>');
    modelStore.removeCombination(combo);
    const single = solve();
    expect(single).toContain('data-testid="tm-maxtype"');
    expect(single).toContain('>' + fmtQ(137, 'force') + '</td>');
  });

  it('says the combinations are not solved instead of reading the unfactored cases', () => {
    uiStore.analysisMode = 'pro';
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0);
    modelStore.addElement(a, b, 'frame');
    const caseId = modelStore.model.loadCases[0]!.id;
    modelStore.addCombination('1.4D', [{ caseId, factor: 1.4 }]);
    resultsStore.setResults3D({ displacements: [], reactions: [], elementForces: [] } as never);
    const html = render(ProResultTableModes, { props: { kind: 'forces', mode: 'maxType' } }).body;
    expect(html).toContain('data-testid="tm-maxtype-unsolved"');
  });
});
