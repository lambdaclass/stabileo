import { describe, it, expect, beforeAll } from 'vitest';
import { parseCompare, COMPARE_TOOL } from '../../ai/capabilities/compare';
import { outcomeFromToolCall } from '../../ai/capabilities/build-model';
import { runComparison, lightestSound, takeOption } from '../compare-run';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { toolDefinitions } from '../../ai/capabilities/registry';

const BASE = { span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 } };

beforeAll(async () => { await initSolver(); });

describe('shed options to compare', () => {
  it('reads each option as the base with its own changes, nested as the base is', () => {
    const c = parseCompare({ base: BASE, options: [{ label: 'Pratt', changes: {} }, { label: 'Warren', changes: { truss: { web: 'warren' } } }] });
    expect(c.options.map((o) => o.label)).toEqual(['Pratt', 'Warren']);
    expect(c.options.map((o) => (o.spec.params as { truss: { webPattern: string; riseM: number } }).truss)).toMatchObject([{ webPattern: 'pratt', riseM: 1.2 }, { webPattern: 'warren', riseM: 1.2 }]);
    expect(() => parseCompare({ base: BASE, options: [{ label: 'one', changes: {} }] })).toThrow(/2 to 4/);
    expect(outcomeFromToolCall(COMPARE_TOOL, { base: BASE, options: [{ label: 'a', changes: {} }, { label: 'b', changes: { bay_m: 6 } }], interpretation: 'x' })).toMatchObject({ kind: 'compare' });
  });

  it('is offered in a space model, with the shed\'s own parameters as its base', () => {
    const tools = toolDefinitions('3d', false, true) as unknown as Array<{ name: string; input_schema: { properties: Record<string, { properties?: Record<string, unknown> }> } }>;
    const compare = tools.find((t) => t.name === COMPARE_TOOL)!;
    expect(Object.keys(compare.input_schema.properties.base!.properties!)).toEqual(expect.arrayContaining(['span_m', 'site', 'truss']));
    // And a model written by hand is in the workspace's own dimension: a plane one is refused in space.
    const create = tools.find((t) => t.name === 'create_model')!;
    expect((create.input_schema.properties.analysisMode as unknown as { enum: string[] }).enum).toEqual(['3d']);
  });

  it('builds, sizes and weighs each option, puts the canvas and its undo back, and takes the chosen one in one step', { timeout: 600_000 }, async () => {
    uiStore.analysisMode = 'pro';
    modelStore.clear(); historyStore.clear();
    modelStore.addNode(0, 0, 0);
    const undoBefore = historyStore.undoCount;
    uiStore.visibleLoadCases3D = null;
    const spec = parseCompare({ base: BASE, options: [{ label: 'Pratt', changes: {} }, { label: 'Warren', changes: { truss: { web: 'warren' } } }] });
    const seen: string[] = [];
    const rows = await runComparison(spec, (p) => { seen.push(p.label); });
    expect(seen).toEqual(expect.arrayContaining(['Pratt', 'Warren']));
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      expect(r.kg).toBeGreaterThan(500);
      expect(r.perM2).toBeGreaterThan(5);
      expect(r.converged).toBe(true);
      expect(r.worst).toBeLessThanOrEqual(1);
    }
    expect(modelStore.elements.size).toBe(0);
    expect(modelStore.nodes.size).toBe(1);
    expect(historyStore.undoCount).toBe(undoBefore);
    expect(uiStore.visibleLoadCases3D).toBeNull();
    const k = lightestSound(rows);
    expect(rows[k]!.kg).toBe(Math.min(...rows.map((r) => r.kg)));
    await takeOption(rows[k]!);
    expect(modelStore.elements.size).toBeGreaterThan(50);
    historyStore.undo();
    expect(modelStore.nodes.size).toBe(1);
  });
});
