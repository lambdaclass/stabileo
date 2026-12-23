import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import SolveProgressCard from '../../../components/SolveProgressCard.svelte';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { solveProgress } from '../../store/solve-progress.svelte';
import * as cost from '../analysis-cost';
import { runGlobalSolve } from '../live-calc';
import { t } from '../../i18n';

beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); });
afterEach(() => { vi.restoreAllMocks(); solveProgress.dismiss(); });

function portal() {
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 3), c = modelStore.addNode(4, 0, 3), d = modelStore.addNode(4, 0, 0);
  modelStore.addElement(a, b); modelStore.addElement(b, c); modelStore.addElement(c, d);
}

describe('a solve refused before it begins', () => {
  it('past the memory a tab gets: the card says why and offers no diagnostics', async () => {
    portal();
    const real = cost.analysisCost(modelStore.model);
    vi.spyOn(cost, 'analysisCost').mockReturnValue({ ...real, bytes: real.budget * cost.REFUSE_ABOVE_BUDGET * 2 });
    const outcome = await runGlobalSolve();
    expect(outcome).toMatchObject({ ok: false });
    expect(solveProgress.now).toMatchObject({ phase: 'failed', notStarted: true });
    const html = render(SolveProgressCard).body;
    expect(html).toContain('data-testid="solve-progress-error"');
    expect(html).not.toContain('data-testid="solve-progress-diagnostics"');
  });

  it('with a crane combination not accepted: the same, and a solve that ran and failed still offers them', async () => {
    portal();
    modelStore.addLoadCase('crane at frame 1', 'L', { alternatives: 'crane' });
    expect(await runGlobalSolve()).toMatchObject({ ok: false, error: t('solve.craneExperimental') });
    expect(solveProgress.now).toMatchObject({ phase: 'failed', notStarted: true });
    expect(render(SolveProgressCard).body).not.toContain('data-testid="solve-progress-diagnostics"');
    solveProgress.begin();
    solveProgress.finish({ ok: false, error: 'the structure is a mechanism', warnings: 0 });
    expect(render(SolveProgressCard).body).toContain('data-testid="solve-progress-diagnostics"');
  });
});
