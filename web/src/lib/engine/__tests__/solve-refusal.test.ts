import { beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { analysisCost, refusedOutright, REFUSE_ABOVE_BUDGET } from '../analysis-cost';
import { solveRefusal } from '../live-calc';
import { t } from '../../i18n';

beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); });

function portal() {
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 3), c = modelStore.addNode(4, 0, 3), d = modelStore.addNode(4, 0, 0);
  modelStore.addElement(a, b); modelStore.addElement(b, c); modelStore.addElement(c, d);
}

describe('the guards every whole-model solve asks first', () => {
  it('lets a small model through', () => {
    portal();
    expect(solveRefusal()).toBeNull();
  });

  it('refuses a model whose results would hold more than twice the memory budget, forced or not', () => {
    portal();
    const cost = analysisCost(modelStore.model);
    const huge = { ...cost, bytes: cost.budget * REFUSE_ABOVE_BUDGET * 1.01 };
    expect(refusedOutright(huge)).toBe(true);
    expect(refusedOutright({ ...cost, bytes: cost.budget * 1.5 })).toBe(false);
  });

  it('holds a model with crane alternatives until its experimental combination is accepted', () => {
    portal();
    modelStore.addLoadCase('crane at frame 1', 'L', { alternatives: 'crane' });
    const r = solveRefusal();
    expect(r).toMatchObject({ ok: false, experimental: true, error: t('solve.craneExperimental') });
  });
});
