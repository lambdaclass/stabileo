import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../index';
import { verificationStore } from '../verification.svelte';
import { deflectionChecks } from '../serviceability';
import { serviceSets, serviceDeflections, memberSpans } from '../service-deflection';
import { gravityTerms } from '../gravity-sum';
import { caseSumRefusalText } from '../case-sum';
import { deflectionCell, deflectionCsvRow, deflectionTableRows } from '../deflection-table';
import { buildProReportData } from '../../engine/pro-report-inputs';
import type { ReportConfig } from '../../engine/pro-report';
import { t } from '../../i18n';
import { translatorAt } from '../../i18n/engine-text';
import * as wasmSolver from '../../engine/wasm-solver';
import type { AnalysisResults3D } from '../../engine/types-3d';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});
afterEach(() => vi.restoreAllMocks());

const REPORT: ReportConfig = { companyName: '', companyLogo: null, sections: { modelData: false, results: true, advancedAnalysis: false, storyDrift: false, diagnostics: false, quantities: false, loads: false, envelope: false, statics: false, deflections: true } } as never;

function reset(): void {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear(); uiStore.analysisMode = 'pro';
}

function frame(steel: boolean, split = false): number[] {
  const mat = steel
    ? modelStore.addMaterial({ name: 'F-24', e: 200000, nu: 0.3, rho: 0, fy: 235, fu: 360 } as never)
    : modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 0, fy: 25, fc: 25 } as never);
  const sec = steel
    ? modelStore.addSection({ name: 'IPE 300', fabrication: 'rolled', a: 0.00538, iy: 8.356e-5, iz: 6.04e-6, j: 2.01e-7, b: 0.15, h: 0.3, tw: 0.0071, tf: 0.0107, shape: 'I', profileFamily: 'IPE' } as never)
    : modelStore.addSection({ name: '30×60', a: 0.18, iy: 0.0054, iz: 0.00135, j: 0.0037, b: 0.3, h: 0.6, shape: 'rect' } as never);
  const xs = split ? [0, 3, 6] : [0, 6];
  const nodes = xs.map((x) => modelStore.addNode(x, 0, 3));
  modelStore.addSupport(nodes[0]!, 'fixed3d' as never); modelStore.addSupport(nodes[nodes.length - 1]!, 'pinned3d' as never);
  const els: number[] = [];
  for (let i = 0; i + 1 < nodes.length; i++) {
    const e = modelStore.addElement(nodes[i]!, nodes[i + 1]!, 'frame');
    modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
    if (steel) modelStore.updateElement(e, { steelLoadHeight: 'web' });
    els.push(e);
  }
  return els;
}

function load(els: number[], caseId: number, q: number): void {
  for (const e of els) modelStore.addDistributedLoad3D(e, 0, 0, q, q, undefined, undefined, caseId);
}

function deadNotSolved(): void {
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  modelStore.addCombination('U', [{ caseId: 2, factor: 1 }]);
  modelStore.updateLoadCaseFields(1, { solve: false });
}

function rule(n: number): void {
  modelStore.setDeflectionLimits({ rules: [{ id: 1, scope: { kind: 'memberKind', value: 'beam' }, n, direction: 'resultant' }] });
}

function solve(): void {
  const combo = modelStore.solveCombinations3D(false, false, true);
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
}

const caseName = (id: number) => modelStore.loadCases.find((c) => c.id === id)!.name;
const serviceEnvelope = (scopes: unknown) => vi.spyOn(modelStore, 'resultScopes', 'get').mockImplementation(() => scopes as never);
function without(store: 'perCase3D' | 'perCombo3D', id: number): void {
  const m = new Map(resultsStore[store]); m.delete(id);
  vi.spyOn(resultsStore, store, 'get').mockImplementation(() => m);
}

describe('a composite case carries the loads of the cases it takes', () => {
  function composite(factorL = 1): { e: number; C: number } {
    reset();
    const [e] = frame(true);
    load([e!], 1, -3); load([e!], 2, -2);
    const C = modelStore.addLoadCase('Cc', 'D');
    modelStore.updateLoadCaseFields(C, { includes: [{ caseId: 1, factor: 1 }, { caseId: 2, factor: factorL }] });
    rule(360);
    solve();
    expect(resultsStore.perCase3D.has(C)).toBe(true);
    return { e: e!, C };
  }

  it.fails('known wrong result: a service envelope naming the composite, its result missing: not verified, naming it', () => {
    const { e, C } = composite();
    serviceEnvelope({ envelopes: [{ id: 1, name: 'SLS', purpose: 'service', comboIds: [], caseIds: [C] }] });
    expect(deflectionChecks().rows.has(e)).toBe(true);
    without('perCase3D', C);
    const run = deflectionChecks();
    expect(run.rows.has(e)).toBe(false);
    expect(run.unverified.get(e)).toEqual({ kind: 'unsolved', cases: ['Cc'] });
  });

  it.fails('known wrong result: a service envelope naming a combination of the composite, its result missing: not verified, naming it', () => {
    const { e, C } = composite();
    const sls = modelStore.addCombination('SLS C', [{ caseId: C, factor: 1 }]);
    solve();
    serviceEnvelope({ envelopes: [{ id: 1, name: 'SLS', purpose: 'service', comboIds: [sls], caseIds: [] }] });
    expect(deflectionChecks().rows.has(e)).toBe(true);
    without('perCombo3D', sls);
    const run = deflectionChecks();
    expect(run.rows.has(e)).toBe(false);
    expect(run.unverified.get(e)).toEqual({ kind: 'unsolved', cases: ['SLS C'] });
  });

  it.fails('known wrong result: without an envelope, the composite read on its own with its result missing: not verified, naming it', () => {
    const { e, C } = composite(1.5);
    expect(deflectionChecks().rows.get(e)!.deflection.setName).toBe('Cc');
    without('perCase3D', C);
    const run = deflectionChecks();
    expect(run.rows.has(e)).toBe(false);
    expect(run.unverified.get(e)).toEqual({ kind: 'unsolved', cases: ['Cc'] });
  });

  it.fails('known wrong result: a composite of loaded cases that are not solved on their own, its result missing under a service envelope: the Tabla 24.2.2 sum is not verified', () => {
    reset();
    const [e] = frame(false);
    load([e!], 1, -3); load([e!], 2, -2);
    deadNotSolved();
    const C = modelStore.addLoadCase('Cd', 'D');
    modelStore.updateLoadCaseFields(C, { includes: [{ caseId: 1, factor: 1 }] });
    rule(360);
    solve();
    serviceEnvelope({ envelopes: [{ id: 1, name: 'SLS', purpose: 'service', comboIds: [], caseIds: [2] }] });
    expect(deflectionChecks().rows.get(e)!.reading).toBe('immediateLive');
    without('perCase3D', C);
    const run = deflectionChecks();
    expect(run.rows.has(e)).toBe(false);
    expect(run.unverified.get(e)).toEqual({ kind: 'unsolved', cases: ['Cd'] });
  });

  it('a composite of unloaded cases without a result stays out', () => {
    reset();
    const [e] = frame(true);
    load([e!], 1, -3); load([e!], 2, -2);
    const empty = modelStore.addLoadCase('E0', 'L');
    const C = modelStore.addLoadCase('Ce', 'L');
    modelStore.updateLoadCaseFields(C, { includes: [{ caseId: empty, factor: 1 }] });
    rule(360);
    solve();
    const before = deflectionChecks().rows.get(e)!.check.deltaTotal;
    without('perCase3D', C);
    const run = deflectionChecks();
    expect(run.unverified.size).toBe(0);
    expect(run.rows.get(e)!.check.deltaTotal).toBe(before);
  });
});

describe('a solve by cases with a refused case: what is shown is never read for the cases it leaves out', () => {
  function refusedLive(steel: boolean): number {
    reset();
    const [e] = frame(steel);
    load([e!], 1, -3); load([e!], 2, -2);
    rule(360);
    const combo = modelStore.solveCombinations3D(false, false, true);
    if (!combo || typeof combo === 'string') throw new Error(String(combo));
    const pc = new Map(combo.perCase); pc.delete(2);
    resultsStore.clear3D();
    resultsStore.setCombinationResults3D(pc, new Map(), null, [], new Map([[2, `${caseName(2)}: refused`]]));
    return e!;
  }

  for (const steel of [false, true]) {
    it.fails(`known wrong result: ${steel ? 'steel' : 'concrete'}: the run, the verdict and the Deflections table read "not verified", naming the live case`, () => {
      const e = refusedLive(steel);
      expect(resultsStore.results3D, 'the dead case is on screen').not.toBeNull();
      const svc = serviceSets();
      expect(svc.basis).toBe('refused');
      expect(svc.refusal).toEqual({ kind: 'unsolved', cases: [caseName(2)] });
      const run = deflectionChecks();
      expect(run.rows.has(e)).toBe(false);
      expect(run.unverified.get(e)).toEqual({ kind: 'unsolved', cases: [caseName(2)] });
      expect(verificationStore.serviceabilityFails(e)).toBe(true);
      const cell = deflectionCell(run, [e], false, t);
      expect(cell.kind).toBe('unverified');
    });
  }

  it('with the single solve of every load published, that solve is read: the row stays', () => {
    reset();
    const [e] = frame(true);
    load([e!], 1, -3); load([e!], 2, -2);
    rule(360);
    const single = modelStore.solve3D(false, false, true);
    if (!single || typeof single === 'string') throw new Error(String(single));
    resultsStore.setResults3D(single);
    const combo = modelStore.solveCombinations3D(false, false, true);
    if (!combo || typeof combo === 'string') throw new Error(String(combo));
    const pc = new Map(combo.perCase); pc.delete(2);
    resultsStore.setCombinationResults3D(pc, new Map(), null, [], new Map([[2, 'refused']]));
    expect(serviceSets().basis).toBe('unfactored');
    const run = deflectionChecks();
    expect(run.unverified.size).toBe(0);
    expect(run.rows.has(e)).toBe(true);
  });
});

describe('a Tabla 24.2.2 sum that exists but gives no deflection for the beam is not read as zero', () => {
  function concrete(n: number): number {
    reset();
    const [e] = frame(false);
    load([e!], 1, -3); load([e!], 2, -2);
    rule(n);
    solve();
    return e!;
  }
  function blind(e: number, when: (factors: Array<{ caseId: number; factor: number }>) => boolean): void {
    const real = wasmSolver.combineResults3D;
    vi.spyOn(wasmSolver, 'combineResults3D').mockImplementation((factors, perCase, plates) => {
      const r = real(factors, perCase, plates) as AnalysisResults3D | null;
      return r && when(factors as never) ? { ...r, elementForces: r.elementForces.filter((f) => f.elementId !== e) } : r;
    });
  }
  const takesLive = (f: Array<{ caseId: number; factor: number }>) => f.some((x) => x.caseId === 2 && x.factor !== 0);
  const deadOnly = (f: Array<{ caseId: number; factor: number }>) => f.length === 1 && f[0]!.caseId === 1;

  it.fails('known wrong result: ℓ/360, the D + L sum unreadable: not verified, never a zero live deflection', () => {
    const e = concrete(360);
    expect(deflectionChecks().rows.get(e)!.check.deltaTotal).toBeGreaterThan(0);
    blind(e, takesLive);
    const run = deflectionChecks();
    expect(run.rows.has(e)).toBe(false);
    expect(run.unverified.get(e)).toEqual({ kind: 'unread', cases: [caseName(1), caseName(2)] });
  });

  it.fails('known wrong result: ℓ/480, the sum of every load unreadable: not verified, never the dead-load deflection', () => {
    const e = concrete(480);
    expect(deflectionChecks().rows.get(e)!.reading).toBe('afterAttachment');
    blind(e, takesLive);
    const run = deflectionChecks();
    expect(run.rows.has(e)).toBe(false);
    expect(run.unverified.get(e)).toEqual({ kind: 'unread', cases: [caseName(1), caseName(2)] });
  });

  it.fails('known wrong result: ℓ/360, the dead-load result unreadable: not verified', () => {
    const e = concrete(360);
    blind(e, deadOnly);
    const run = deflectionChecks();
    expect(run.rows.has(e)).toBe(false);
    expect(run.unverified.get(e)).toEqual({ kind: 'unread', cases: [caseName(1)] });
  });
});

describe('a span is read under the strictest rule of its elements', () => {
  function split(): { a: number; b: number; ratio360: number } {
    reset();
    const [a, b] = frame(true, true);
    load([a!, b!], 1, -3); load([a!, b!], 2, -2);
    rule(360);
    solve();
    const run = deflectionChecks();
    expect(memberSpans([a!])).toEqual([[a, b]]);
    const ratio360 = run.rows.get(a!)!.check.ratio;
    expect(ratio360).toBeGreaterThan(0);
    expect(ratio360).toBeLessThan(0.5);
    return { a: a!, b: b!, ratio360 };
  }

  it.fails('known wrong result: a stricter rule on the second element fails the span in the table cell, the CSV and the report', () => {
    const { a, b, ratio360 } = split();
    const n = Math.ceil((360 * 2) / ratio360);
    modelStore.setDeflectionLimits({ rules: [
      { id: 1, scope: { kind: 'memberKind', value: 'beam' }, n: 360, direction: 'resultant' },
      { id: 2, scope: { kind: 'members', ids: [b] }, n, direction: 'resultant' },
    ] });
    const run = deflectionChecks();
    expect(run.rows.get(b)!.check.status).toBe('fail');
    const cell = deflectionCell(run, [a, b], false, t);
    expect(cell.kind).toBe('check');
    expect(cell.kind === 'check' && cell.status).toBe('fail');
    expect(cell.kind === 'check' && cell.rule).toBe(`L/${n}`);
    const rows = deflectionTableRows(serviceDeflections([a, b], serviceSets().sets).values(), run, memberSpans);
    expect(rows).toHaveLength(1);
    expect(deflectionCsvRow(rows[0]!, cell, t).slice(-3)).toEqual([`L/${n}`, 'resultant', run.rows.get(b)!.check.ratio]);
    const report = buildProReportData({ config: REPORT, t })!.deflections!;
    expect(report).toHaveLength(1);
    expect(report[0]).toMatchObject({ span: `${a}–${b}`, status: 'fail', limit: `L/${n}` });
  });

  it('a laxer rule on the second element leaves the first element\'s check governing', () => {
    const { a, b } = split();
    modelStore.setDeflectionLimits({ rules: [
      { id: 1, scope: { kind: 'memberKind', value: 'beam' }, n: 360, direction: 'resultant' },
      { id: 2, scope: { kind: 'members', ids: [b] }, n: 100, direction: 'resultant' },
    ] });
    const cell = deflectionCell(deflectionChecks(), [a, b], false, t);
    expect(cell.kind === 'check' && cell.rule).toBe('L/360');
  });
});

describe('the gravity sum and its texts', () => {
  it.fails('known wrong result: two solved composites each taking the same loaded dead case at factor 1 give the sum, not a refusal', () => {
    reset();
    const [e] = frame(true);
    load([e!], 1, -3); load([e!], 2, -2);
    deadNotSolved();
    const C1 = modelStore.addLoadCase('C1', 'D'), C2 = modelStore.addLoadCase('C2', 'D');
    modelStore.updateLoadCaseFields(C1, { includes: [{ caseId: 1, factor: 1 }] });
    modelStore.updateLoadCaseFields(C2, { includes: [{ caseId: 1, factor: 1 }] });
    rule(360);
    solve();
    const g = gravityTerms(['D', 'L', 'LR', 'S', 'R']);
    expect(g.refusal).toBeUndefined();
    expect(g.names).toEqual([caseName(2), 'C1']);
    expect(serviceSets().basis).toBe('gravity');
  });

  it('two solved composites taking the same dead case at different factors still refuse', () => {
    reset();
    const [e] = frame(true);
    load([e!], 1, -3); load([e!], 2, -2);
    deadNotSolved();
    const C1 = modelStore.addLoadCase('C1', 'D'), C2 = modelStore.addLoadCase('C2', 'D');
    modelStore.updateLoadCaseFields(C1, { includes: [{ caseId: 1, factor: 1 }] });
    modelStore.updateLoadCaseFields(C2, { includes: [{ caseId: 1, factor: 1.2 }] });
    rule(360);
    solve();
    expect(gravityTerms(['D', 'L', 'LR', 'S', 'R']).refusal).toEqual({ kind: 'composite', cases: [caseName(1)] });
  });

  it.fails('known wrong result: a composite with loads of its own names its own remedy: move the loads into a case of their own', () => {
    reset();
    const [e] = frame(true);
    load([e!], 1, -3); load([e!], 2, -2);
    const C = modelStore.addLoadCase('Cc', 'D');
    modelStore.updateLoadCaseFields(C, { includes: [{ caseId: 1, factor: 1 }, { caseId: 2, factor: 1 }] });
    load([e!], C, -5);
    rule(360);
    solve();
    const s = serviceSets();
    expect(s.refusal).toEqual({ kind: 'compositeLoads', cases: ['Cc'] });
    expect(caseSumRefusalText(s.refusal!, t)).toBe(t('caseSum.compositeLoads').replace('{cases}', 'Cc'));
    expect(t('caseSum.compositeLoads')).not.toBe('caseSum.compositeLoads');
  });

  it.fails('known wrong result: the engine detail of a refused sum is translated in the locale asked for, not the active one', () => {
    const detail = 'Singular stiffness matrix';
    const es = translatorAt('es'), en = translatorAt('en');
    expect(es('svc.engine.singular')).not.toBe(en('svc.engine.singular'));
    const r = { kind: 'engine' as const, cases: ['D', 'L'], detail };
    expect(caseSumRefusalText(r, es)).toContain(es('svc.engine.singular'));
    expect(caseSumRefusalText(r, en)).toContain(en('svc.engine.singular'));
  });

  it.fails('known wrong result: the refused basis line in the Deflections table names the sum in every locale', async () => {
    for (const code of ['de', 'en', 'es', 'fr', 'hu', 'it', 'pt', 'tr', 'zh']) {
      const dict = (await import(`../../i18n/locales/${code}.ts`)).default as Record<string, string>;
      const s = dict['pro.deflBasisRefused']!;
      expect(s, code).toContain('{names}');
      expect(s, code).toContain('{reason}');
    }
  });
});
