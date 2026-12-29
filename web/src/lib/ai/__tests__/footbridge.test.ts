import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { parseFootbridge, parseParametric, CREATE_FOOTBRIDGE_TOOL } from '../capabilities/parametric';
import { placeGenerated } from '../generated-place';
import { generatedAssumptions } from '../assumptions';
import { aiProvenance } from '../ai-provenance';
import { setLocale } from '../../i18n';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { runGlobalSolve } from '../../engine/live-calc';
import { seniorReview, seniorReviewWithSheet } from '../../review/senior-review';
import { proposalCriteria, solveAsCalculate, steelSheetCode, steelSheets } from '../../store/steel-sheets.svelte';
import { adoptEvery } from '../../steel-sheets/fix';
import { toolDefinitions } from '../capabilities/registry';
import { generateFootbridge, validateFootbridge, defaultFootbridge } from '../../engine/generators/footbridge';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { setLocale('en'); uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); });

const reactionsZ = (caseType: string) => {
  const id = modelStore.model.loadCases.find((c) => c.type === caseType)!.id;
  return resultsStore.perCase3D.get(id)!.reactions.reduce((s, r) => s + r.fz, 0);
};

describe('a footbridge', () => {
  it('puts the deck on top below headroom, refuses a through truss too shallow to walk under, and braces both chord planes', () => {
    expect(defaultFootbridge(20).deck).toBe('top');
    expect(defaultFootbridge(36).deck).toBe('bottom');
    expect(validateFootbridge({ ...defaultFootbridge(20), deck: 'bottom' }).map((p) => p.field)).toEqual(['deck']);
    const through = generateFootbridge({ ...defaultFootbridge(36) })!;
    const top = Math.max(...through.nodes.map((n) => n.z));
    const overhead = through.members.filter((m) => m.role === 'bracing' && through.nodes[m.a]!.z === top && through.nodes[m.b]!.z === top);
    expect(overhead.length).toBeGreaterThan(0);
    const endPosts = through.members.filter((m) => m.role === 'post' && through.nodes[m.a]!.x === through.nodes[m.b]!.x && [0, 36].includes(through.nodes[m.a]!.x));
    expect(endPosts).toHaveLength(4);
    expect(endPosts.every((m) => m.type === 'frame')).toBe(true);
    expect(through.supports.map((s) => s.type).sort()).toEqual(['forkPinned', 'forkPinned', 'forkRollerX', 'forkRollerX']);
  });

  it('is offered to the AI in a space model and parsed from its call', () => {
    const names = (toolDefinitions('3d', false, true) as unknown as Array<{ name: string }>).map((t) => t.name);
    expect(names).toContain(CREATE_FOOTBRIDGE_TOOL);
    const parsed = parseParametric(CREATE_FOOTBRIDGE_TOOL, { span_m: 24, width_m: 3, interpretation: {} })!;
    expect(parsed.spec.generator).toBe('footbridge');
    expect(parsed.spec.liveLoad).toBe(4.3);
    expect(() => parseFootbridge({ span_m: 20, deck: 'bottom', depth_m: 2 })).toThrow(/headroom/);
  });

  it('carries its deck and pedestrian loads in balance, combined by the code, and the review reads its sag and frequency', { timeout: 120_000 }, async () => {
    const { spec } = parseFootbridge({ span_m: 20, width_m: 2.5 });
    placeGenerated(spec, '2026-12-08T10:00:00Z');
    expect(modelStore.model.loadCases.map((c) => c.type).sort()).toEqual(['D', 'L']);
    expect(modelStore.combinations.length).toBeGreaterThan(1);
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    expect(reactionsZ('L')).toBeCloseTo(4.3 * 20 * 2.5, 0);
    expect(reactionsZ('D')).toBeGreaterThan(1 * 20 * 2.5);
    const r = await seniorReview({ startingProfiles: true });
    expect(r.items.some((i) => i.key.startsWith('sanity-equilibrium'))).toBe(false);
    const sag = r.items.find((i) => i.key === 'footbridge-sag')!;
    const hz = r.items.find((i) => i.key === 'footbridge-frequency')!;
    expect(sag.title).toMatch(/L\/\d+/);
    expect(hz.title).toMatch(/Hz/);
    expect(r.planAreaM2).toBeCloseTo(50, 0);
    // Applied from the AI's draft, the provenance keeps the generator's spec as its answer.
    modelStore.model.provenance = aiProvenance({ assistant: 'Stabileo AI', request: 'a footbridge', assumptions: [], params: spec as unknown as Record<string, unknown>, atIso: '2026-12-08T10:00:00Z' });
    const again = await seniorReview();
    expect(again.items.find((i) => i.key === 'footbridge-sag')?.title).toBe(sag.title);
  });

  it('the steel sheet sizes it to sections that all pass', { timeout: 600_000 }, async () => {
    steelSheets.clear();
    const { spec } = parseFootbridge({ span_m: 18, width_m: 2.5 });
    placeGenerated(spec, '2026-12-08T10:00:00Z');
    expect(await solveAsCalculate()).toBe(true);
    const run = await adoptEvery(steelSheetCode(), solveAsCalculate, undefined, proposalCriteria());
    expect(run.stopped).toBe('verified');
    expect(run.sheet.counts.fail).toBe(0);
    const r = await seniorReviewWithSheet();
    expect(r.steelChecked).toBe(true);
    expect(r.items.filter((i) => i.key.startsWith('steel-') && i.status === 'fail')).toEqual([]);
  });

  it('states its deck, bracing, loads and the checks it is reviewed for', () => {
    const { spec } = parseFootbridge({ span_m: 20 });
    const keys = generatedAssumptions(spec, 'a 20 m footbridge', 'F-24').map((a) => a.key);
    expect(keys).toEqual(expect.arrayContaining(['footbridge', 'deck', 'bracing', 'supports', 'dead', 'live', 'lateral', 'checks']));
  });
});
