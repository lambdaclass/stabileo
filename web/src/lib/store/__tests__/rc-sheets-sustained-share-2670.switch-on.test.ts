import { describe, it, expect, beforeEach } from 'vitest';
import { historyStore, modelStore, resultsStore } from '..';
import { sustainedShare } from '../rc-sheets-service';

describe('#2670 c61: the live load\'s sustained share the sheets read', () => {
  let D = 0, L = 0;
  beforeEach(() => {
    modelStore.clear(); historyStore.clear(); resultsStore.clear();
    D = modelStore.model.loadCases.find((c) => c.type === 'D')!.id;
    L = modelStore.model.loadCases.find((c) => c.type === 'L')!.id;
  });
  const service = (name: string, psi: number) => {
    const id = modelStore.addCombination(name, [{ caseId: D, factor: 1 }, { caseId: L, factor: psi }]);
    return id;
  };
  const scope = (ids: number[]) => modelStore.setResultScopes({ envelopes: [{ id: 1, name: 'SLS', purpose: 'service', comboIds: ids }] });

  it('is the largest of the service combinations that state one, the side more of the live load creeps on', () => {
    scope([service('D + 0.3L', 0.3), service('D + 0.6L', 0.6)]);
    expect(sustainedShare()).toBe(0.6);
  });

  it('is the one combination\'s where only one states it', () => {
    scope([service('D + 0.3L', 0.3), service('D + L', 1)]);
    expect(sustainedShare()).toBe(0.3);
  });

  it('is none where no service combination states one', () => {
    service('D + 0.3L', 0.3);
    scope([service('D + L', 1)]);
    expect(sustainedShare()).toBeUndefined();
  });
});
