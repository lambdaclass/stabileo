import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initSolver } from '../../../engine/wasm-solver';
import { t } from '../../../i18n';
import { historyStore, modelStore, resultsStore, uiStore } from '../../../store';
import { offerStudy } from '../../../store/study-runs';
import { viewCategories } from '../../../store/view-categories.svelte';
import { parseAppCall } from '../../capabilities/app-tool';
import { appFollowUp, type ChatHost, commandDocs, runApp } from '..';

const host = (over: Partial<ChatHost> = {}): ChatHost => ({ draft: false, apply: vi.fn(async () => ({ ok: true })), discard: vi.fn(), ...over });
const run = (steps: unknown[], then?: string, h = host(), still = () => true) => runApp(parseAppCall({ steps, then }, commandDocs()), h, still);

beforeAll(async () => { await initSolver(); });
beforeEach(async () => {
  uiStore.analysisMode = 'pro';
  modelStore.clear();
  expect(await modelStore.loadExample('3d-portal-frame')).toBe(true);
  uiStore.proActiveTab = 'ai';
});
afterEach(() => { viewCategories.reset(); uiStore.analysisMode = '3d'; modelStore.clear(); });

describe('the assistant uses the app', () => {
  it('solves, draws a result, and comes back to the chat only when it has more to say', async () => {
    const asked = await run(['solve', { command: 'show_results', settings: { diagram: 'My', loads: 'envelope' } }], 'say the largest moment');
    expect(asked.done.map((d) => [d.command, d.ok, d.error])).toEqual([['solve', true, undefined], ['show_results', true, undefined]]);
    expect(resultsStore.results3D).not.toBeNull();
    expect(resultsStore.diagramType).toBe('momentY');
    expect(uiStore.proActiveTab).toBe('ai');
    const opened = await run(['nodes']);
    expect(opened).toMatchObject({ stays: true, done: [{ command: 'nodes', ok: true }] });
    expect(uiStore.proActiveTab).toBe('nodes');
  });

  it('stops at the first step that fails, says why, and tells the assistant what was left', async () => {
    const call = parseAppCall({ steps: [{ command: 'show_results', settings: { diagram: 'My' } }, 'solve'] }, commandDocs());
    const report = await runApp(call, host(), () => true);
    expect(report.done).toEqual([{ command: 'show_results', label: t('ribbon.results'), ok: false, error: t('ai.app.needsResults') }]);
    expect(appFollowUp(call, report)).toMatch(/show_results: FAILED.*\n1 more not run/);
  });

  it('selects what where picks, and undoes', async () => {
    const all = modelStore.elements.size;
    const picked = await run([{ command: 'select', settings: { where: { orientation: 'vertical' } } }]);
    expect(picked.done[0]!.data!.members).toBe(uiStore.selectedElements.size);
    expect(uiStore.selectedElements.size).toBeGreaterThan(0);
    expect(uiStore.selectedElements.size).toBeLessThan(all);
    historyStore.pushState();
    modelStore.addNode(50, 50, 0);
    const nodes = modelStore.nodes.size;
    expect((await run(['undo'])).done[0]).toMatchObject({ ok: true, data: { undone: 1 } });
    expect(modelStore.nodes.size).toBe(nodes - 1);
    expect((await run([{ command: 'select', settings: { where: { section: 'no such section' } } }])).done[0]).toMatchObject({ ok: false });
  });

  it('changes what the view shows and gives the names there are when one is wrong', async () => {
    await run([{ command: 'view_layer', settings: { what: 'loads', as: 'hidden' } }, { command: 'show_on_canvas', settings: { what: 'nodeLabels', on: true } }]);
    expect(viewCategories.isHidden('loads')).toBe(true);
    expect(uiStore.showNodeLabels3D).toBe(true);
    const wrong = await run(['solve', { command: 'show_results', settings: { loads: 'Combo 999' } }]);
    expect(wrong.done[1]).toMatchObject({ ok: false, error: expect.stringContaining('envelope') });
  });

  it('takes a load case by its name, its id or its type, as edit_model does, in the results and in a stage', async () => {
    const kase = modelStore.loadCases[0]!;
    const asked: Array<Record<string, any>> = [];
    const gone = offerStudy('staged', (s) => { asked.push(s); return { ok: true }; });
    for (const cases of [[kase.name], [String(kase.id)], [kase.type]]) {
      const report = await run([{ command: 'staged', settings: { stages: [{ name: 'All', where: {}, cases }] } }]);
      expect(report.done[0]).toMatchObject({ ok: true });
    }
    gone();
    expect(asked.map((s) => s.stages[0].cases)).toEqual([[kase.id], [kase.id], [kase.id]]);
    expect((await run([{ command: 'staged', settings: { stages: [{ name: 'All', where: {}, cases: ['Nope'] }] } }])).done[0])
      .toMatchObject({ ok: false, error: expect.stringContaining(kase.name) });
  });

  it('runs an analysis in its panel with the loads named, and hands back its numbers', async () => {
    const asked: unknown[] = [];
    const gone = offerStudy('buckling', (s) => { asked.push(s); return { ok: true, data: { criticalLoadFactors: [4.2] } }; });
    const kase = modelStore.loadCases[0]!;
    const report = await run([{ command: 'buckling', settings: { loads: kase.name, modes: 3 } }], 'say it');
    gone();
    expect(asked).toEqual([{ loads: `case:${kase.id}`, modes: 3 }]);
    expect(report.done[0]).toMatchObject({ ok: true, data: { criticalLoadFactors: [4.2] } });
    expect((await run([{ command: 'buckling', settings: { loads: 'nothing of this name' } }])).done[0]).toMatchObject({ ok: false, error: expect.stringContaining(kase.name) });
  });

  it('applies the draft that is waiting before calculating on it, and undoing drops it', async () => {
    const waiting = host({ draft: true });
    await run(['solve'], undefined, waiting);
    expect(waiting.apply).toHaveBeenCalledOnce();
    await run(['undo'], undefined, waiting);
    expect(waiting.discard).toHaveBeenCalledOnce();
    expect((await run(['apply_draft'])).done[0]).toMatchObject({ ok: false, error: t('ai.app.noDraft') });
  });

  it('undoing several drops the draft first and takes back the rest', async () => {
    const nodes = modelStore.nodes.size, waiting = host({ draft: true });
    for (const x of [50, 60]) modelStore.addNode(x, 50, 0);
    expect((await run([{ command: 'undo', settings: { times: 3 } }], undefined, waiting)).done[0]).toMatchObject({ ok: true, data: { undone: 2 } });
    expect(waiting.discard).toHaveBeenCalledOnce();
    expect(modelStore.nodes.size).toBe(nodes);
  });

  it('stopped while the draft is applied, starts no analysis on it', async () => {
    const stop = new AbortController(), runner = vi.fn(() => ({ ok: true })), gone = offerStudy('modal', runner);
    let applied = () => {};
    const waiting = host({ draft: true, apply: () => new Promise((r) => { applied = () => r({ ok: true }); }) });
    const report = runApp(parseAppCall({ steps: ['modal'] }, commandDocs()), waiting, () => true, stop.signal);
    stop.abort();
    expect((await report).done).toEqual([]);
    applied();
    await new Promise((r) => setTimeout(r, 0));
    gone();
    expect(runner).not.toHaveBeenCalled();
  });

  it('goes from the envelope to a case and back', async () => {
    const show = (settings: Record<string, unknown>) => ({ command: 'show_results', settings }), kase = modelStore.loadCases[0]!;
    await run(['solve', show({ loads: 'envelope' }), show({ loads: kase.name })]);
    expect([resultsStore.activeView, resultsStore.activeCaseId]).toEqual(['single', kase.id]);
    await run([show({ loads: 'envelope' })]);
    expect([resultsStore.activeView, resultsStore.activeCaseId]).toEqual(['envelope', null]);
  });

  it('refuses a time step the panel does not take', () => {
    expect(() => parseAppCall({ steps: [{ command: 'timeHistory', settings: { dt: 1e-8, durationS: 10 } }] }, commandDocs())).toThrow(/at least 0\.001/);
  });

  it('stops when the person goes to another project meanwhile', async () => {
    const report = await run(['fit_view', 'nodes'], 'go on', host(), () => false);
    expect(report.done).toHaveLength(1);
    expect(uiStore.proActiveTab).toBe('ai');
  });
});
