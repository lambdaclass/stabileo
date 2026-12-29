import { describe, it, expect, beforeAll } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store';
import { initSolver } from '../../engine/wasm-solver';
import { PRO_EXAMPLES } from '../../data/pro-examples';
import { solveForDesign } from '../../store/design-resize';
import { buildSheet } from '../sheet';
import { checkerFor } from '../checkers';
import { designData, patchOwnDesignData } from '../../store/design-data';

describe('a refused check never proves a failure', () => {
  beforeAll(async () => {
    await initSolver();
    uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear();
    await PRO_EXAMPLES.find((e) => e.id === 'pro-simple-shed')!.load();
    patchOwnDesignData({ steelSheets: { ...designData().steelSheets, connections: undefined } });
    expect(solveForDesign()).toBe(true);
  }, 60_000);

  it('a column the wind pulls, with no end connection described, is incomplete, not failing on an H.1 it could not evaluate', () => {
    const columns = buildSheet('cirsoc301-2018').groups.find((g) => g.role === 'column')!;
    expect(columns.sectionName).toBe('IPE 220');
    const h1 = columns.governing!.rows.find((r) => r.title === 'Axial and flexure')!;
    expect(h1.status).not.toBe('fail');
    expect(columns.verdict).toBe('incomplete');
    expect(columns.governing!.reasonKeys).toContain('c301.refuse.endsMissing');
    expect(columns.governing!.reasons.find((r) => r.key === 'c301.refuse.endsMissing')?.params).toHaveProperty('ends');
  });

  it('and the lightest profile under which no column fails is found for that group', () => {
    const columns = buildSheet('cirsoc301-2018').groups.find((g) => g.role === 'column')!;
    const pick = checkerFor('cirsoc301-2018').lightest(columns.elementIds, 'IPE');
    expect(pick).not.toBeNull();
    expect(pick!.weight).toBeLessThanOrEqual(columns.profile!.weight);
  });
});
