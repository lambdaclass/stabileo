import { describe, it, expect, beforeAll, vi } from 'vitest';
import { parseCompare, COMPARE_TOOL } from '../../ai/capabilities/compare';
import { outcomeFromToolCall } from '../../ai/capabilities/build-model';
import { runComparison, lightestSound, takeOption, type OptionResult } from '../compare-run';
import { modelStore } from '../../store/model.svelte';
import { historyStore, type ModelSnapshot } from '../../store/history.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { toolDefinitions } from '../../ai/capabilities/registry';
import { placeGenerated } from '../../ai/generated-place';
import { proposalCriteria, solveAsCalculate, steelSheetCode, steelSheets } from '../../store/steel-sheets.svelte';
import { adoptEvery } from '../../steel-sheets/fix';
import { plainDeepCopy } from '../../utils/plain-deep-copy';

const searched = vi.hoisted(() => ({ n: 0 }));
vi.mock('../../engine/steel/profile-optimise', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../engine/steel/profile-optimise')>();
  return {
    ...real,
    lightestPassing: (...a: Parameters<typeof real.lightestPassing>) => { searched.n++; return real.lightestPassing(...a); },
    verdictFor: (...a: Parameters<typeof real.verdictFor>) => { searched.n++; return real.verdictFor(...a); },
  };
});

const BASE = { span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 } };
const PRATT = { label: 'Pratt', changes: {} };
const WARREN = { label: 'Warren', changes: { truss: { web: 'warren' } } };

beforeAll(async () => { await initSolver(); });

function profilesOf(s: ModelSnapshot): Record<number, string> {
  const sections = new Map((s.sections as unknown as Array<[number, { name: string }]>).map(([id, x]) => [id, x.name]));
  return Object.fromEntries((s.elements as unknown as Array<[number, { sectionId: number }]>).map(([id, e]) => [id, sections.get(e.sectionId)!]));
}

const row = ({ snapshot: _, ...r }: OptionResult) => r;

function canvas() {
  uiStore.analysisMode = 'pro';
  modelStore.clear(); historyStore.clear(); steelSheets.clear();
  modelStore.addNode(0, 0, 0);
  uiStore.visibleLoadCases3D = null;
}

describe('shed options to compare', () => {
  it('reads each option as the base with its own changes, nested as the base is', () => {
    const c = parseCompare({ base: BASE, options: [PRATT, WARREN] });
    expect(c.options.map((o) => o.label)).toEqual(['Pratt', 'Warren']);
    expect(c.options.map((o) => (o.spec.params as { truss: { webPattern: string; riseM: number } }).truss)).toMatchObject([{ webPattern: 'pratt', riseM: 1.2 }, { webPattern: 'warren', riseM: 1.2 }]);
    expect(() => parseCompare({ base: BASE, options: [{ label: 'one', changes: {} }] })).toThrow(/2 to 4/);
    expect(outcomeFromToolCall(COMPARE_TOOL, { base: BASE, options: [{ label: 'a', changes: {} }, { label: 'b', changes: { bay_m: 6 } }], interpretation: 'x' })).toMatchObject({ kind: 'compare' });
  });

  it('is offered in a space model, with the shed\'s own parameters as its base', () => {
    const tools = toolDefinitions('3d', false, true) as unknown as Array<{ name: string; description: string; input_schema: { properties: Record<string, { properties?: Record<string, unknown> }> } }>;
    const compare = tools.find((t) => t.name === COMPARE_TOOL)!;
    expect(Object.keys(compare.input_schema.properties.base!.properties!)).toEqual(expect.arrayContaining(['span_m', 'site', 'truss']));
    expect(compare.description).toContain('steel sheet');
    expect(compare.description).not.toContain('CIRSOC 301');
    const create = tools.find((t) => t.name === 'create_model')!;
    expect((create.input_schema.properties.analysisMode as unknown as { enum: string[] }).enum).toEqual(['3d']);
  });

  it('sizes each option with the steel sheet, as the sheet sizes that option alone, carrying nothing from one to the next; the canvas, its undo and the sheet come back', { timeout: 900_000 }, async () => {
    canvas();
    const undoBefore = historyStore.undoCount;
    const seen: string[] = [];
    const rows = await runComparison(parseCompare({ base: BASE, options: [PRATT, WARREN] }), (p) => { seen.push(p.label); });
    expect(searched.n).toBe(0);
    expect(seen).toEqual(expect.arrayContaining(['Pratt', 'Warren']));
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      expect(r.code).toBe('cirsoc301-2018');
      expect(r.unsized).toBeUndefined();
      expect(r.kg).toBeGreaterThan(500);
      if (r.converged) { expect(r.pending).toBe(0); expect(r.unresolved).toEqual([]); expect(r.worst).toBeLessThanOrEqual(1); }
      else expect(r.worst).toBeNull();
    }
    expect(modelStore.elements.size).toBe(0);
    expect(modelStore.nodes.size).toBe(1);
    expect(historyStore.undoCount).toBe(undoBefore);
    expect(uiStore.visibleLoadCases3D).toBeNull();
    expect(steelSheets.sheet).toBeNull();
    expect(steelSheets.fix).toBeNull();

    canvas();
    const back = await runComparison(parseCompare({ base: BASE, options: [WARREN, PRATT] }), () => {});
    expect(row(back[1]!)).toEqual(row(rows[0]!));
    expect(row(back[0]!)).toEqual(row(rows[1]!));
    expect(profilesOf(back[1]!.snapshot)).toEqual(profilesOf(rows[0]!.snapshot));

    canvas();
    placeGenerated(parseCompare({ base: BASE, options: [PRATT, WARREN] }).options[0]!.spec, new Date().toISOString());
    expect(await solveAsCalculate()).toBe(true);
    const run = await adoptEvery(steelSheetCode(), solveAsCalculate, undefined, proposalCriteria());
    expect(profilesOf(plainDeepCopy(modelStore.snapshot()) as ModelSnapshot)).toEqual(profilesOf(rows[0]!.snapshot));
    expect(run.sheet.code).toBe(rows[0]!.code);
    expect(searched.n).toBe(0);

    canvas();
    const k = lightestSound(rows);
    if (k >= 0) {
      expect(rows[k]!.converged && rows[k]!.pending === 0).toBe(true);
      const undo = historyStore.undoCount;
      await takeOption(rows[k]!);
      expect(modelStore.elements.size).toBeGreaterThan(50);
      expect(historyStore.undoCount).toBe(undo + 1);
      historyStore.undo();
      expect(modelStore.nodes.size).toBe(1);
    }
  });

  it('an option the sheet does not verify whole is never the one recommended, and a comparison from before the sheet is not read as verified', () => {
    const base = { label: 'a', summary: '', kg: 1000, perM2: 10, code: 'cirsoc301-2018' as const, worst: 0.8, deflection: null, converged: true, unresolved: [], pending: 0, snapshot: {} as ModelSnapshot };
    expect(lightestSound([base, { ...base, kg: 900, pending: 3, converged: false, worst: null }])).toBe(0);
    expect(lightestSound([base, { ...base, kg: 900, unsized: 'solveFailed', converged: false, worst: null, code: null }])).toBe(0);
    expect(lightestSound([{ ...base, converged: false, worst: null }])).toBe(-1);
  });

  it('another project opened while an option is sized stops the comparison and is left as it was', { timeout: 300_000 }, async () => {
    canvas();
    let opened = false;
    const other = (() => { modelStore.clear(); modelStore.addNode(1, 2, 3); modelStore.addNode(4, 5, 6); return plainDeepCopy(modelStore.snapshot()) as ModelSnapshot; })();
    canvas();
    const p = runComparison(parseCompare({ base: BASE, options: [PRATT, WARREN] }), (g) => {
      if (g.sizing && !opened) { opened = true; setTimeout(() => modelStore.restore(other), 0); }
    });
    await expect(p).rejects.toThrow();
    expect(opened).toBe(true);
    expect(modelStore.nodes.size).toBe(2);
    expect(modelStore.elements.size).toBe(0);
  });
});
