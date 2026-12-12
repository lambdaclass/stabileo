import { describe, it, expect, beforeAll } from 'vitest';
import { parseShed } from '../capabilities/parametric';
import { placeGenerated } from '../generated-place';
import { selectionContext, selectionSection } from '../selection-context';
import { buildPromptParts } from '../capabilities/build-model';
import { buildModelContext } from '../client';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { runGlobalSolve } from '../../engine/live-calc';

beforeAll(async () => { await initSolver(); });

describe('what the AI reads of the selection', () => {
  it('each selected member as it is and as it works, with its CIRSOC 301 check, in the request\'s context', { timeout: 120_000 }, async () => {
    uiStore.analysisMode = 'pro';
    modelStore.clear(); historyStore.clear();
    const { spec, topology } = parseShed({ span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 } });
    placeGenerated(spec, '2026-12-08T10:00:00Z');
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    uiStore.setSelection(new Set(), new Set());
    expect(selectionContext()).toBeNull();
    const ids = [...modelStore.elements.keys()].sort((a, b) => a - b);
    const column = ids[topology.members.findIndex((m) => m.role === 'column')]!;
    const purlin = ids[topology.members.findIndex((m) => m.role === 'purlin')]!;
    uiStore.setSelection(new Set(), new Set([column, purlin]));
    const s = selectionContext()!;
    expect(s.members.map((m) => m.id).sort((a, b) => a - b)).toEqual([column, purlin].sort((a, b) => a - b));
    const col = s.members.find((m) => m.id === column)!;
    expect(col.length).toBeCloseTo(6, 6);
    expect(col.forces!.nMin).toBeLessThan(0);
    expect(col.steel!.ratio).toBeGreaterThan(0);
    const text = selectionSection(s);
    expect(text).toContain(`member ${column}:`);
    expect(text).toContain('CIRSOC 301: ratio');
    const { system, context } = buildPromptParts('es', '3d', { ...buildModelContext(modelStore as never), selection: s });
    expect(context).toContain('SELECTED');
    expect(system).not.toContain('SELECTED');
  });
});
