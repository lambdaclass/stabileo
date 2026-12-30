/**
 * Deflection limits as rules: the most specific one applies, a column is checked only when a rule
 * says so, the direction a rule reads is the one checked, and a cantilever's limit is over 2L.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { uiStore } from '../ui.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { deflectionChecks, ruleContext } from '../serviceability';
import { regulationsStore } from '../regulations.svelte';
import { ruleFor, DEFAULT_BEAM_RULE, type DeflectionLimits } from '../../engine/deflection-limits';
import { modelToCode, codeToModel } from '../../model/code/format';
import { deflectionCheckRows, memoriaInput } from '../memoria-inputs';

describe('which rule', () => {
  const ctx = { kindOf: (id: number) => (id < 10 ? 'beam' as const : 'column' as const), groupsOf: (id: number) => (id === 2 ? [7] : []) };
  const limits: DeflectionLimits = { rules: [
    { id: 1, scope: { kind: 'memberKind', value: 'beam' }, n: 240, direction: 'resultant' },
    { id: 2, scope: { kind: 'group', groupId: 7 }, n: 480, direction: 'localZ' },
    { id: 3, scope: { kind: 'members', ids: [2, 3] }, n: 500, direction: 'resultant' },
  ] };
  it('members over a group over a kind; a column only when a rule names it', () => {
    expect(ruleFor(1, limits, ctx)!.n).toBe(240);
    expect(ruleFor(2, limits, ctx)!.n).toBe(500);
    expect(ruleFor(3, limits, ctx)!.n).toBe(500);
    expect(ruleFor(11, limits, ctx)).toBeNull();
    expect(ruleFor(1, undefined, ctx)).toBe(DEFAULT_BEAM_RULE);
    expect(ruleFor(2, { rules: [limits.rules[1]!] }, ctx)!.direction).toBe('localZ');
  });
});

describe('the limit a beam takes without a rule', () => {
  it('is its own code’s, and a rule still wins over it', () => {
    const ctx = { kindOf: () => 'beam' as const, groupsOf: () => [], beamLimitOf: (id: number) => (id === 1 ? 350 : 360) };
    expect(ruleFor(1, undefined, ctx)).toEqual({ ...DEFAULT_BEAM_RULE, n: 350 });
    expect(ruleFor(2, undefined, ctx)).toBe(DEFAULT_BEAM_RULE);
    expect(ruleFor(1, { rules: [{ id: 1, scope: { kind: 'memberKind', value: 'beam' }, n: 250, direction: 'resultant' }] }, ctx)!.n).toBe(250);
  });

  it('is L/350 for a steel beam under NBR 8800, L/360 under CIRSOC 301', () => {
    modelStore.clear();
    const beam = modelStore.addElement(modelStore.addNode(0, 0, 3), modelStore.addNode(6, 0, 3), 'frame');
    expect(ruleFor(beam, undefined, ruleContext())!.n).toBe(360);
    regulationsStore.requestChange('steel', 'nbr8800-2024');
    regulationsStore.applyPending('designRegulation');
    expect(ruleFor(beam, undefined, ruleContext())!.n).toBe(350);
    modelStore.clear();
  });
});

describe('checked against the rule', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('a cantilever beam at L/360 is allowed 2L/360; a column gets the rule written for it', () => {
    modelStore.clear();
    const base = modelStore.addNode(0, 0, 0), top = modelStore.addNode(0, 0, 3), tip = modelStore.addNode(2, 0, 3);
    const col = modelStore.addElement(base, top, 'frame');
    const cant = modelStore.addElement(top, tip, 'frame');
    modelStore.addSupport(base, 'fixed3d');
    for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
    modelStore.addNodalLoad3D(tip, 0, 0, -5, 0, 0, 0);
    modelStore.addNodalLoad3D(top, 3, 0, 0, 0, 0, 0);
    const single = modelStore.solve3D(false, false, true);
    if (!single || typeof single === 'string') throw new Error(String(single));
    resultsStore.setResults3D(single);

    let run = deflectionChecks();
    expect([...run.rows.keys()]).toEqual([cant]);
    const c = run.rows.get(cant)!;
    expect(c.deflection.cantilever).toBe(true);
    expect(c.check.limit).toBeCloseTo((2 * 2) / 360, 12);

    modelStore.setDeflectionLimits({ rules: [{ id: 1, scope: { kind: 'members', ids: [col] }, n: 300, direction: 'localY' }] });
    run = deflectionChecks();
    const k = run.rows.get(col)!;
    expect(k.rule.n).toBe(300);
    expect(k.measured).toBe(k.deflection.maxV);
    // The column's top is held by the cantilever only; it is a cantilever too, measured from its base.
    expect(k.check.limit).toBeCloseTo(((k.deflection.cantilever ? 2 : 1) * 3) / 300, 12);
  });

  it('the memoria states a cantilever over 2L, and a column as a column', () => {
    modelStore.clear();
    const base = modelStore.addNode(0, 0, 0), top = modelStore.addNode(0, 0, 3), tip = modelStore.addNode(2, 0, 3);
    const col = modelStore.addElement(base, top, 'frame');
    const cant = modelStore.addElement(top, tip, 'frame');
    modelStore.addSupport(base, 'fixed3d');
    for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
    modelStore.addNodalLoad3D(tip, 0, 0, -5, 0, 0, 0);
    modelStore.addNodalLoad3D(top, 3, 0, 0, 0, 0, 0);
    const single = modelStore.solve3D(false, false, true);
    if (!single || typeof single === 'string') throw new Error(String(single));
    resultsStore.setResults3D(single);
    modelStore.setDeflectionLimits({ rules: [
      { id: 1, scope: { kind: 'memberKind', value: 'beam' }, n: 360, direction: 'resultant' },
      { id: 2, scope: { kind: 'members', ids: [col] }, n: 300, direction: 'localY' },
    ] });
    const check = deflectionChecks().rows.get(cant)!.check;
    const rows = deflectionCheckRows();
    const row = rows.get(cant)!;
    // Both sides over the length the check used: 2L/δ against 2L/360, not L/δ against L/360.
    expect(row.location).toBe('2L');
    expect(row.formula).toBe('δ ≤ 2L/360');
    expect(row.inputs.find((i) => i.symbol === '2L/δ')!.value).toBe(Math.round((2 * 2) / check.deltaTotal));
    // The column is listed as a column, with its own rule.
    expect(rows.get(col)!.formula).toContain('/300');
    const el = memoriaInput((k) => k, 'en').elements.find((e) => e.id === `e${col}` || e.id === `s${col}`)!;
    expect(el.name).toContain('memo.kind.column');
  });

  it('the rules travel with the project and in the model code', () => {
    modelStore.clear();
    modelStore.setDeflectionLimits({ rules: [{ id: 1, scope: { kind: 'group', groupId: 4 }, n: 250, direction: 'localZ' }] });
    const back = codeToModel(modelToCode(modelStore.snapshot() as never));
    expect(back.errors).toEqual([]);
    expect((back.snapshot as { deflectionLimits?: DeflectionLimits }).deflectionLimits).toEqual(modelStore.deflectionLimits);
  });
});
