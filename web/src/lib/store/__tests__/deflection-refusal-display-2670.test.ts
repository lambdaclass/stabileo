import { activeTranslator } from '../../i18n/engine-text';
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../index';
import { verificationStore } from '../verification.svelte';
import { deflectionChecks } from '../serviceability';
import { serviceSets, serviceDeflections, memberSpans } from '../service-deflection';
import { deflectionCell, deflectionCsvCells, deflectionCsvRow, deflectionTableRows } from '../deflection-table';
import { caseSumRefusalText, sumCases } from '../case-sum';
import { serviceGroups } from '../rc-sheets-service';
import { buildListing } from '../listings';
import { setLocale, t } from '../../i18n';
import es from '../../i18n/locales/es';
import en from '../../i18n/locales/en';
import * as wasmSolver from '../../engine/wasm-solver';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { stateSuiteCovers } from './suite-covers';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});
afterEach(() => { vi.restoreAllMocks(); setLocale('es'); });

const trOf = (dict: Record<string, string>, locale: 'es' | 'en') => Object.assign((k: string) => dict[k] ?? k, { locale });

function beam(n: number): number {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  stateSuiteCovers();
  const mat = modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 0, fy: 25, fc: 25 });
  const sec = modelStore.addSection({ name: '30×60', a: 0.18, iy: 0.0054, iz: 0.00135, j: 0.0037, b: 0.3, h: 0.6, shape: 'rect' } as never);
  const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(6, 0, 3);
  modelStore.addSupport(a, 'fixed3d' as never); modelStore.addSupport(b, 'pinned3d' as never);
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
  modelStore.addDistributedLoad3D(e, 0, 0, -15, -15, undefined, undefined, 1);
  modelStore.addDistributedLoad3D(e, 0, 0, -10, -10, undefined, undefined, 2);
  modelStore.setDeflectionLimits({ rules: [{ id: 1, scope: { kind: 'memberKind', value: 'beam' }, n, direction: 'resultant' }] });
  const combo = modelStore.solveCombinations3D(false, false, true);
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
  return e;
}
const liveName = () => modelStore.loadCases.find((c) => c.id === 2)!.name;
function liveUnsolvedUnderServiceEnvelope() {
  vi.spyOn(modelStore, 'resultScopes', 'get').mockImplementation(() => ({ envelopes: [{ id: 1, name: 'SLS', purpose: 'service', comboIds: [], caseIds: [1] }] }) as never);
  const m = new Map(resultsStore.perCase3D); m.delete(2);
  vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => m as Map<number, AnalysisResults3D>);
}

describe('#2670 the Deflections table shows a member-level "not verified" under a service envelope', () => {
  it('ℓ/360 with the live case unsolved: the cell and the CSV say not verified with the reason', () => {
    const e = beam(360);
    liveUnsolvedUnderServiceEnvelope();
    expect(serviceSets().basis).toBe('service');
    const run = deflectionChecks();
    const cell = deflectionCell(run, [e], false, activeTranslator);
    expect(cell).toEqual({ kind: 'unverified', reason: caseSumRefusalText(run.unverified.get(e)!) });
    expect(cell.kind === 'unverified' && cell.reason).toContain(liveName());
    const csv = deflectionCsvCells(cell, activeTranslator);
    expect(csv.slice(0, 2)).toEqual(['', '']);
    expect(String(csv[2])).toContain(t('defl.unverified'));
    expect(String(csv[2])).toContain(liveName());
  });

  it('every case solved: the cell is the check with its ratio', () => {
    const e = beam(360);
    vi.spyOn(modelStore, 'resultScopes', 'get').mockImplementation(() => ({ envelopes: [{ id: 1, name: 'SLS', purpose: 'service', comboIds: [], caseIds: [1] }] }) as never);
    const run = deflectionChecks();
    const cell = deflectionCell(run, [e], false, activeTranslator);
    expect(cell.kind).toBe('check');
    if (cell.kind !== 'check') throw new Error('check');
    expect(cell.ratio).toBe(run.rows.get(e)!.check.ratio);
    expect(deflectionCsvCells(cell, activeTranslator)[2]).toBe(run.rows.get(e)!.check.ratio);
  });
});

describe('#2670 a sum refusal carries no language: it is translated where it is shown', () => {
  it('the same refusal reads in each translator, and the engine reason is kept raw', () => {
    beam(360);
    const pc = new Map(resultsStore.perCase3D); pc.delete(2);
    const r = sumCases([{ caseId: 1, factor: 1 }, { caseId: 2, factor: 1 }], pc).refusal!;
    expect(r).toEqual({ kind: 'unsolved', cases: [liveName()] });
    expect(caseSumRefusalText(r, trOf(es, 'es'))).toBe(es['caseSum.unsolved'].replace('{cases}', liveName()));
    expect(caseSumRefusalText(r, trOf(en, 'en'))).toBe(en['caseSum.unsolved'].replace('{cases}', liveName()));
    const nul = { kind: 'engine' as const, cases: ['A', 'B'], detail: '' };
    expect(caseSumRefusalText(nul, trOf(en, 'en'))).toBe(en['caseSum.notSummed'].replace('{cases}', 'A + B').replace('{reason}', en['caseSum.noResult']));
    expect(caseSumRefusalText(nul, trOf(es, 'es'))).toBe(es['caseSum.notSummed'].replace('{cases}', 'A + B').replace('{reason}', es['caseSum.noResult']));
  });

  it('the verdict hold follows a language change after the run', () => {
    const e = beam(360);
    liveUnsolvedUnderServiceEnvelope();
    verificationStore.setDemandData(new Map([[e, { elementType: 'beam' } as never]]));
    setLocale('es');
    const before = verificationStore.memberHolds(e).find((h) => h.key === 'verdict.hold.deflectionUnverified')!;
    expect(String(before.params!.reason)).toContain(es['caseSum.unsolved'].split('{cases}')[0]!);
    setLocale('en');
    const after = verificationStore.memberHolds(e).find((h) => h.key === 'verdict.hold.deflectionUnverified')!;
    expect(String(after.params!.reason)).toContain(en['caseSum.unsolved'].split('{cases}')[0]!);
  });

  it('the beam listing gives the reason in the listing locale, not the UI one', () => {
    const e = beam(360);
    liveUnsolvedUnderServiceEnvelope();
    verificationStore.setDemandData(new Map([[e, { elementType: 'beam' } as never]]));
    setLocale('es');
    const rows = buildListing('beams', 'en').rows;
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(String(row.deflection)).toContain(en['caseSum.unsolved'].split('{cases}')[0]!);
  });
});

describe('#2670 the RC sheets service groups do not wait for a reference case', () => {
  it('a reference live case taken by a composite: the groups are read', () => {
    beam(360);
    const pc = new Map(resultsStore.perCase3D);
    vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => pc);
    for (const c of [...modelStore.loadCases]) if (['LR', 'S', 'R'].includes((c.type || '').toUpperCase())) modelStore.removeLoadCase(c.id);
    expect(serviceGroups()).not.toBeNull();
    const ref = modelStore.addLoadCase('L ref', 'L');
    modelStore.updateLoadCaseFields(ref, { reference: true });
    expect(pc.has(ref)).toBe(false);
    const s = serviceGroups();
    expect(s).not.toBeNull();
    expect(s!.names.live).toBe(liveName());
  });
});

describe('#2670 the Deflections table lists a not-verified member with no deflection row', () => {
  const tableOf = (run: ReturnType<typeof deflectionChecks>) => {
    const ids = [...modelStore.elements.values()].filter((x) => x.type === 'frame').map((x) => x.id);
    return deflectionTableRows(serviceDeflections(ids, serviceSets().sets).values(), run, memberSpans);
  };

  it('the gravity sum refused with no service envelope: one row per member, blank numbers, the reason in the check column and the CSV', () => {
    const e = beam(360);
    const m = new Map(resultsStore.perCase3D); m.delete(2);
    vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => m as Map<number, AnalysisResults3D>);
    expect(serviceSets().basis).toBe('refused');
    const run = deflectionChecks();
    expect(run.unverified.has(e)).toBe(true);
    const rows = tableOf(run);
    expect(rows).toEqual([{ id: e, span: [e] }]);
    const cell = deflectionCell(run, rows[0]!.span, undefined, activeTranslator);
    expect(cell).toEqual({ kind: 'unverified', reason: caseSumRefusalText(run.unverified.get(e)!) });
    expect(deflectionCsvRow(rows[0]!, cell, activeTranslator)).toEqual([String(e), '', '', '', '', '', '', '', '', '', '', `${t('defl.unverified')}: ${caseSumRefusalText(run.unverified.get(e)!)}`]);
  });

  it('a member cut in two is one not-verified row naming both elements', () => {
    const e = beam(360);
    const [first] = [...modelStore.elements.keys()];
    expect(modelStore.splitElementAtPoint(first!, 0.5)).not.toBeNull();
    const combo = modelStore.solveCombinations3D(false, false, true);
    if (!combo || typeof combo === 'string') throw new Error(String(combo));
    resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
    const m = new Map(resultsStore.perCase3D); m.delete(2);
    vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => m as Map<number, AnalysisResults3D>);
    const run = deflectionChecks();
    const frames = [...modelStore.elements.values()].filter((x) => x.type === 'frame').map((x) => x.id);
    expect(frames.length).toBe(2);
    expect(e).toBeGreaterThan(0);
    const rows = tableOf(run);
    expect(rows.length).toBe(1);
    expect([...rows[0]!.span].sort()).toEqual([...frames].sort());
    expect(rows[0]!.d).toBeUndefined();
  });

  it('negative: every case solved, the row carries its deflection and no extra row is added', () => {
    const e = beam(360);
    const run = deflectionChecks();
    const rows = tableOf(run);
    expect(rows.length).toBe(1);
    expect(rows[0]!.d!.max).toBeGreaterThan(0);
    expect(deflectionCsvRow(rows[0]!, deflectionCell(run, rows[0]!.span, undefined, activeTranslator), activeTranslator)[11]).toBe(run.rows.get(e)!.check.ratio);
  });
});
