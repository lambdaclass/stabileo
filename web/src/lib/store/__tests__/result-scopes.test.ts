/**
 * The active combination list and named envelopes: what design reads, and what is shown.
 *
 * A cantilever with two load cases and three combinations whose tip demands are known apart:
 * the envelope over an active subset must be that subset's, the governing search must name a
 * combination in it, design readers must see only it, and every combination must still solve.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { historyStore } from '../history.svelte';
import { uiStore } from '../ui.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { activePerCombo3D, activeCombinations, publishCombinations3D } from '../active-results';
import { envelopeOver, pruneScopes, activeComboIds, scopeEdits } from '../../engine/result-scopes';
import { modelToCode, codeToModel } from '../../model/code/format';

let combos: { light: number; heavy: number; lateral: number };

function build() {
  modelStore.clear();
  historyStore.clear();
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 3);
  modelStore.addElement(a, b, 'frame');
  modelStore.addSupport(a, 'fixed3d');
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  const dead = modelStore.addLoadCase('Test dead', 'D');
  const wind = modelStore.addLoadCase('Test wind', 'W');
  modelStore.addNodalLoad3D(b, 0, 0, -10, 0, 0, 0, dead);
  modelStore.addNodalLoad3D(b, 5, 0, 0, 0, 0, 0, wind);
  combos = {
    light: modelStore.addCombination('1.0D', [{ caseId: dead, factor: 1 }]),
    heavy: modelStore.addCombination('1.4D', [{ caseId: dead, factor: 1.4 }]),
    lateral: modelStore.addCombination('1.2D+1.6W', [{ caseId: dead, factor: 1.2 }, { caseId: wind, factor: 1.6 }]),
  };
}

function solve() {
  const r = modelStore.solveCombinations3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  publishCombinations3D(r);
  return r;
}

const tip = (r: { displacements: Array<{ nodeId: number; ux: number; uz: number }> }) => r.displacements.find((d) => d.nodeId === 2)!;

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; build(); });
afterEach(() => { uiStore.analysisMode = '3d'; });

describe('the active list', () => {
  it('unstated, every combination is active and the envelope is over all of them', () => {
    const r = solve();
    expect(activeCombinations().map((c) => c.id)).toEqual([combos.light, combos.heavy, combos.lateral]);
    expect(tip(r.envelope.maxAbsResults3D).ux).toBeCloseTo(Math.abs(tip(r.perCombo.get(combos.lateral)!).ux), 12);
    expect(activePerCombo3D().size).toBe(3);
  });

  it('stated, the envelope, the governing search and design readers see only it — and every combination still solves', () => {
    modelStore.setResultScopes({ active: [combos.light, combos.heavy] });
    const r = solve();
    expect(r.perCombo.size).toBe(3);
    // No lateral combination in the list: the envelope carries no horizontal tip movement.
    expect(Math.abs(tip(r.envelope.maxAbsResults3D).ux)).toBeLessThan(1e-12);
    expect(Math.abs(tip(r.envelope.maxAbsResults3D).uz)).toBeCloseTo(Math.abs(tip(r.perCombo.get(combos.heavy)!).uz), 12);
    expect([...activePerCombo3D().keys()]).toEqual([combos.light, combos.heavy]);
    const gov = resultsStore.governing3D.get(1)!;
    expect(gov.axial!.comboId).toBe(combos.heavy);
    for (const ref of Object.values(gov)) if (ref) expect([combos.light, combos.heavy]).toContain(ref.comboId);
  });

  it('is PRO-only: Basic keeps enveloping every combination', () => {
    modelStore.setResultScopes({ active: [combos.light] });
    uiStore.analysisMode = '3d';
    const r = modelStore.solveCombinations3D(false, false, false);
    if (!r || typeof r === 'string') throw new Error(String(r));
    expect(Math.abs(tip(r.envelope.maxAbsResults3D).ux)).toBeGreaterThan(0);
    expect(activePerCombo3D().size).toBe(0); // nothing published — and nothing narrowed
  });

  it('naming no solved combination is refused, not answered with an empty envelope', () => {
    modelStore.setResultScopes({ active: [] });
    const r = modelStore.solveCombinations3D(false, false, true);
    expect(typeof r).toBe('string');
  });

  it('is an undoable edit that retires the results on hand', () => {
    solve();
    expect(resultsStore.perCombo3D.size).toBe(3);
    const before = historyStore.undoCount;
    modelStore.setResultScopes({ active: [combos.light] });
    expect(resultsStore.perCombo3D.size).toBe(0);
    expect(historyStore.undoCount).toBe(before + 1);
    historyStore.undo();
    expect(modelStore.resultScopes).toBeUndefined();
  });

  it('forgets a removed combination instead of letting its number be reused', () => {
    modelStore.setResultScopes({ active: [combos.light, combos.lateral], envelopes: [{ id: 1, name: 'S', purpose: 'service', comboIds: [combos.lateral] }] });
    modelStore.removeCombination(combos.lateral);
    expect(modelStore.resultScopes).toEqual({ active: [combos.light], envelopes: [{ id: 1, name: 'S', purpose: 'service', comboIds: [] }] });
  });
});

describe('named envelopes', () => {
  it('are shown in place of the design envelope, which design keeps reading', () => {
    solve();
    const designEnv = resultsStore.envelope3D;
    const named = envelopeOver(resultsStore.perCombo3D, [combos.lateral])!;
    resultsStore.viewEnvelope3D(named, 'Wind only');
    resultsStore.activeView = 'envelope';
    expect(resultsStore.viewedEnvelopeName).toBe('Wind only');
    expect(resultsStore.fullEnvelope3D).not.toBe(designEnv);
    expect(resultsStore.envelope3D).toBe(designEnv);
    expect(tip(resultsStore.results3D!).ux).toBeCloseTo(Math.abs(tip(resultsStore.perCombo3D.get(combos.lateral)!).ux), 12);
    resultsStore.viewEnvelope3D(null);
    expect(resultsStore.viewedEnvelopeName).toBeNull();
  });

  it('lapse on the next solve rather than describe a superseded one', () => {
    solve();
    resultsStore.viewEnvelope3D(envelopeOver(resultsStore.perCombo3D, [combos.lateral])!, 'W');
    solve();
    expect(resultsStore.viewedEnvelopeName).toBeNull();
    expect(resultsStore.fullEnvelope3D).toBe(resultsStore.envelope3D);
  });
});

describe('as a project definition', () => {
  it('travels in the model code and in the snapshot', () => {
    const scopes = { active: [combos.heavy], envelopes: [{ id: 3, name: 'Servicio', purpose: 'service' as const, comboIds: [combos.light, combos.lateral] }] };
    modelStore.setResultScopes(scopes);
    const code = modelToCode(modelStore.snapshot());
    expect(code).toContain('resultScopes');
    expect(codeToModel(code).snapshot!.resultScopes).toEqual(scopes);
    const snap = modelStore.snapshot();
    modelStore.clear();
    expect(modelStore.resultScopes).toBeUndefined();
    modelStore.restore(snap);
    expect(modelStore.resultScopes).toEqual(scopes);
  });

  it('pure helpers: an unknown id is ignored, pruning keeps the shape', () => {
    expect(activeComboIds({ active: [9, 2] }, [{ id: 1 }, { id: 2 }])).toEqual([2]);
    expect(activeComboIds(undefined, [{ id: 1 }, { id: 2 }])).toEqual([1, 2]);
    expect(pruneScopes({ envelopes: [] }, new Set([1]))).toEqual({ envelopes: [] });
  });
});

/**
 * "All combinations" for design is every one but the service combinations a code wrote. Only the
 * active ids followed that rule: with no list, the solved combinations design reads (joints,
 * footings, floors, the report, the tables) and the envelope still took the service ones, and the
 * panel's edits started from every combination, so unticking one handed them back to design.
 */
describe('"all" leaves out the service combinations a code wrote, everywhere', () => {
  const service = { code: 'cirsoc101-2025-basis', family: 'cirsoc', edition: '2025', rule: 'S1', purpose: 'service' as const };
  let sls: number;
  beforeEach(() => {
    // 2,0 D for service: the largest vertical demand of all, so an envelope that took it would show.
    sls = modelStore.addCombination('2.0D (service)', [{ caseId: modelStore.combinations[0]!.factors[0]!.caseId, factor: 2 }], service);
  });

  it('design reads and the envelope leave it out with no list stated', () => {
    const r = solve();
    expect([...activePerCombo3D().keys()]).toEqual([combos.light, combos.heavy, combos.lateral]);
    expect(activeCombinations().map((c) => c.id)).not.toContain(sls);
    // Still solved, and still shown on its own.
    expect(r.perCombo.has(sls)).toBe(true);
    const strength = envelopeOver(r.perCombo, [combos.light, combos.heavy, combos.lateral])!;
    expect(Math.abs(tip(r.envelope.maxAbsResults3D).uz)).toBeCloseTo(Math.abs(tip(strength.maxAbsResults3D).uz), 12);
    expect(Math.abs(tip(r.envelope.maxAbsResults3D).uz)).toBeLessThan(Math.abs(tip(r.perCombo.get(sls)!).uz));
  });

  it("the panel's edits start from what design reads, and a service combination goes in only when ticked", () => {
    const cs = modelStore.combinations;
    expect(scopeEdits.current(undefined, cs)).toEqual([combos.light, combos.heavy, combos.lateral]);
    expect(scopeEdits.toggle(undefined, cs, combos.light)).toEqual([combos.heavy, combos.lateral]);
    expect(scopeEdits.mark(cs, true)).toEqual([combos.light, combos.heavy, combos.lateral]);
    expect(scopeEdits.mark(cs, false)).toEqual([]);
    expect(scopeEdits.toggle({ active: [combos.heavy] }, cs, sls)).toEqual([combos.heavy, sls]);
  });
});

it('known wrong result: #2491 distinguishes empty and unavailable named envelopes from a displayed envelope', async () => {
  const { render } = await import('svelte/server');
  const { default: Scopes } = await import('../../../components/pro/ProResultScopes.svelte');
  const { t, tp } = await import('../../i18n');
  const empty = { id: 8, name: 'Empty', purpose: 'service' as const, comboIds: [] };
  modelStore.setResultScopes({ envelopes: [empty] });
  solve();
  resultsStore.viewEnvelope3D(null, empty.name, empty);
  resultsStore.activeView = 'envelope';
  const html = render(Scopes).body;
  expect(html).not.toContain(tp('scopes.onScreen', { name: empty.name }));
  expect(html).toContain(t('pro.noResults'));
  expect(html).toContain(t('scopes.chooseSources'));
  expect(html).not.toContain('title="' + t('scopes.solveFirst') + '"');
});

it('review #2491 a named envelope with one unavailable contributor stays off screen', async () => {
  const { render } = await import('svelte/server');
  const { default: Scopes } = await import('../../../components/pro/ProResultScopes.svelte');
  const { tp } = await import('../../i18n');
  const env = { id: 8, name: 'Two cases', purpose: 'service' as const, comboIds: [combos.light, combos.heavy] };
  modelStore.setResultScopes({ envelopes: [env] });
  const solved = solve();
  resultsStore.viewEnvelope3D(envelopeOver(solved.perCombo, env.comboIds), env.name, env);
  resultsStore.activeView = 'envelope';
  expect(render(Scopes).body).toContain(tp('scopes.onScreen', { name: env.name }));
  resultsStore.clear({ keepScreen: true });
  const subset = new Map(solved.perCombo);
  subset.delete(combos.heavy);
  resultsStore.setCombinationResults3D(solved.perCase, subset, null);
  resultsStore.restoreView(true);
  expect(resultsStore.displaySets3D.combos.has(combos.light)).toBe(true);
  expect(render(Scopes).body).not.toContain(tp('scopes.onScreen', { name: env.name }));
  expect(resultsStore.fullEnvelope3D).toBeNull();
  expect(resultsStore.screen.results3D).toBeNull();
});

it.each(['abs', 'srss'] as const)('known wrong result: #2491 withholds a named envelope after a contributor changes to %s', method => {
  const env = { id: 7, name: 'Both', comboIds: [combos.light, combos.lateral] };
  solve();
  resultsStore.viewEnvelope3D(envelopeOver(resultsStore.perCombo3D, env.comboIds), env.name, env);
  resultsStore.activeView = 'envelope';
  expect(resultsStore.screen.results3D).not.toBeNull();
  modelStore.updateCombination(combos.lateral, { method });
  solve();
  resultsStore.restoreView(true);
  expect(resultsStore.displaySets3D.combos.get(combos.lateral)?.magnitude?.method).toBe(method);
  expect.soft(resultsStore.fullEnvelope3D).toBeNull();
  resultsStore.viewEnvelope3D(envelopeOver(resultsStore.perCombo3D, env.comboIds), env.name, env);
  expect(resultsStore.fullEnvelope3D).toBeNull();
  expect(resultsStore.screen.results3D).toBeNull();
});

it.each(['','Dead only'])('known wrong result: #2491 restores the same contributor subset with label %j', name => {
  solve();
  const subset = envelopeOver(resultsStore.perCombo3D, [combos.light])!;
  resultsStore.viewEnvelope3D(subset, name);
  resultsStore.activeView = 'envelope';
  resultsStore.clear({ keepScreen: true });
  solve();
  resultsStore.restoreView(true);
  const selected = resultsStore.fullEnvelope3D;
  expect(selected).not.toBeNull();
  expect(tip(selected!.maxAbsResults3D)).toEqual(tip(subset.maxAbsResults3D));
  expect(selected).not.toBe(resultsStore.envelope3D);
});
