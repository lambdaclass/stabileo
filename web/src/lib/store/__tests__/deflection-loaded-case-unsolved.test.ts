import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../index';
import { verificationStore } from '../verification.svelte';
import { deflectionChecks } from '../serviceability';
import { serviceSets } from '../service-deflection';
import { deflectionCheckRows } from '../memoria-inputs';
import { buildListing } from '../listings';
import { steelOptimise } from '../steel-optimise.svelte';
import { runSteelCheck } from '../steel-check';
import { deflectionCell, deflectionCsvRow, deflectionTableRows } from '../deflection-table';
import { designRunStore } from '../design-run.svelte';
import { memberSpans, serviceDeflections } from '../service-deflection';
import { buildProReportData } from '../../engine/pro-report-inputs';
import { generateReportHtml, type ReportConfig } from '../../engine/pro-report';
import { t } from '../../i18n';
import { activeTranslator } from '../../i18n/engine-text';
import * as wasmSolver from '../../engine/wasm-solver';
import type { AnalysisResults3D } from '../../engine/types-3d';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});
afterEach(() => vi.restoreAllMocks());

const REPORT: ReportConfig = { companyName: '', companyLogo: null, sections: { modelData: false, results: true, advancedAnalysis: false, storyDrift: false, diagnostics: false, quantities: false, loads: false, envelope: false, statics: false, deflections: true } } as never;

function beam(steel: boolean, n = 360): number {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear(); uiStore.analysisMode = 'pro';
  const mat = steel
    ? modelStore.addMaterial({ name: 'F-24', e: 200000, nu: 0.3, rho: 0, fy: 235, fu: 360 } as never)
    : modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 0, fy: 25, fc: 25 } as never);
  const sec = steel
    ? modelStore.addSection({ name: 'IPE 300', fabrication: 'rolled', a: 0.00538, iy: 8.356e-5, iz: 6.04e-6, j: 2.01e-7, b: 0.15, h: 0.3, tw: 0.0071, tf: 0.0107, shape: 'I', profileFamily: 'IPE' } as never)
    : modelStore.addSection({ name: '30×60', a: 0.18, iy: 0.0054, iz: 0.00135, j: 0.0037, b: 0.3, h: 0.6, shape: 'rect' } as never);
  const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(6, 0, 3);
  modelStore.addSupport(a, 'fixed3d' as never); modelStore.addSupport(b, 'pinned3d' as never);
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
  if (steel) modelStore.updateElement(e, { steelLoadHeight: 'web' });
  modelStore.addDistributedLoad3D(e, 0, 0, -3, -3, undefined, undefined, 1);
  modelStore.addDistributedLoad3D(e, 0, 0, -2, -2, undefined, undefined, 2);
  modelStore.setDeflectionLimits({ rules: [{ id: 1, scope: { kind: 'memberKind', value: 'beam' }, n, direction: 'resultant' }] });
  solve();
  return e;
}

function solve(): void {
  const combo = modelStore.solveCombinations3D(false, false, true);
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
}

const caseName = (id: number) => modelStore.loadCases.find((c) => c.id === id)!.name;

function withPerCase(edit: (m: Map<number, AnalysisResults3D>) => void) {
  const m = new Map(resultsStore.perCase3D);
  edit(m);
  vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => m);
}

const dropLive = () => withPerCase((m) => m.delete(2));
const serviceEnvelope = (scopes: unknown) => vi.spyOn(modelStore, 'resultScopes', 'get').mockImplementation(() => scopes as never);

describe('a loaded case without a result makes the deflection "not verified", naming the case, in every consumer', () => {
  for (const steel of [false, true]) {
    describe(`${steel ? 'steel' : 'concrete'} beam, the loaded live case has no result`, () => {
      it('the run: no passing row, the beam not verified with the case named, the basis refused', () => {
        const e = beam(steel);
        dropLive();
        const run = deflectionChecks();
        expect(run.rows.has(e)).toBe(false);
        expect(run.unverified?.get(e)).toEqual({ kind: 'unsolved', cases: [caseName(2)] });
        expect(serviceSets().basis).toBe('refused');
      });

      it('the verdict holds the beam as not verified with the case in the reason; the deflection gate fails', () => {
        const e = beam(steel);
        if (steel) expect(runSteelCheck()).toEqual({ checked: 1 });
        dropLive();
        expect(verificationStore.serviceabilityFails(e)).toBe(true);
        if (!steel) verificationStore.setDemandData(new Map([[e, { elementType: 'beam' } as never]]));
        const hold = (steel ? verificationStore.memberVerdict(e).holds : verificationStore.memberHolds(e)).find((h) => h.kind === 'deflectionUnverified');
        expect(hold?.key).toBe('verdict.hold.deflectionUnverified');
        expect(String(hold?.params?.reason)).toContain(caseName(2));
        if (steel) {
          const v = verificationStore.memberVerdict(e);
          expect(['ok', 'warn']).toContain(v.local);
          expect(v.status).toBe('unavailable');
        }
      });

      it('the memoria prints a not-verified deflection row naming the case', () => {
        const e = beam(steel);
        dropLive();
        const row = deflectionCheckRows().get(e)!;
        expect(row.status).toBe('notVerified');
        expect(row.ratio).toBeNull();
        expect(row.derivation!.join(' ')).toContain(caseName(2));
      });

      it('the report prints the beam as not verified with the reason', () => {
        const e = beam(steel);
        dropLive();
        const data = buildProReportData({ config: REPORT, t: activeTranslator })!;
        const row = data.deflections!.find((d) => d.span === String(e))!;
        expect(row.status).toBe('unverified');
        expect('reason' in row && row.reason).toContain(caseName(2));
        expect(generateReportHtml(data)).toContain('data-unverified="1"');
      });

      it('the Deflections table cell reads "not verified" with the case', () => {
        const e = beam(steel);
        dropLive();
        const cell = deflectionCell(deflectionChecks(), [e], false, activeTranslator);
        expect(cell.kind).toBe('unverified');
        expect(cell.kind === 'unverified' && cell.reason).toContain(caseName(2));
      });

      it('the Deflections table lists the span as not verified even with no service reading to show', () => {
        const e = beam(steel);
        dropLive();
        const run = deflectionChecks();
        const svc = serviceSets();
        expect(svc.sets).toEqual([]);
        const rows = deflectionTableRows(serviceDeflections([e], svc.sets).values(), run, memberSpans);
        expect(rows.map((r) => r.span)).toEqual([[e]]);
        expect(rows[0]!.d).toBeUndefined();
        const cell = deflectionCell(run, rows[0]!.span, undefined, activeTranslator);
        expect(cell.kind).toBe('unverified');
        const csv = deflectionCsvRow(rows[0]!, cell, activeTranslator);
        expect(String(csv[csv.length - 1])).toContain(t('defl.unverified'));
        expect(String(csv[csv.length - 1])).toContain(caseName(2));
      });
    });
  }

  it('the beam listing prints "not verified" with the case in the deflection column', () => {
    const e = beam(false);
    expect(designRunStore.computeDemands().ok).toBe(true);
    expect(designRunStore.autoDesign([e]).ok).toBe(true);
    dropLive();
    const rows = buildListing('beams', 'en').rows;
    expect(rows.length, 'the beam has rows in the listing').toBeGreaterThan(0);
    for (const r of rows) {
      expect(String(r.deflection)).toContain(t('list.deflectionUnverified'));
      expect(String(r.deflection)).toContain(caseName(2));
    }
  });

  it('the steel optimiser refuses its deflection criterion, naming the case', () => {
    const e = beam(true);
    dropLive();
    steelOptimise.runWithEngine('member', [e], { deflection: true });
    expect(steelOptimise.error).toBe('opt.deflectionUnverified');
    expect(steelOptimise.errorDetail).toContain(caseName(2));
    expect(steelOptimise.rows).toEqual([]);
  });

  it('a loaded wind case without a result is not left out of the per-case readings either', () => {
    const e = beam(true);
    const w = modelStore.addLoadCase('W1', 'W');
    modelStore.addDistributedLoad3D(e, 0, 1, 0, 0, undefined, undefined, w);
    solve();
    expect(deflectionChecks().rows.has(e)).toBe(true);
    withPerCase((m) => m.delete(w));
    expect(deflectionChecks().unverified?.get(e)).toEqual({ kind: 'unsolved', cases: ['W1'] });
  });

  it('a service envelope naming a loaded case without a result: not verified, never the rest of the envelope', () => {
    const e = beam(true);
    serviceEnvelope({ envelopes: [{ id: 1, name: 'SLS', purpose: 'service', comboIds: [], caseIds: [1, 2] }] });
    expect(serviceSets().basis).toBe('service');
    expect(deflectionChecks().rows.has(e)).toBe(true);
    dropLive();
    expect(deflectionChecks().unverified?.get(e)).toEqual({ kind: 'unsolved', cases: [caseName(2)] });
  });

  it('a service envelope naming a combination of loaded cases without a result: not verified, naming it', () => {
    const e = beam(true);
    const c = modelStore.addCombination('SLS D+L', [{ caseId: 1, factor: 1 }, { caseId: 2, factor: 1 }]);
    solve();
    serviceEnvelope({ envelopes: [{ id: 1, name: 'SLS', purpose: 'service', comboIds: [c], caseIds: [] }] });
    expect(deflectionChecks().rows.has(e)).toBe(true);
    const m = new Map(resultsStore.perCombo3D); m.delete(c);
    vi.spyOn(resultsStore, 'perCombo3D', 'get').mockImplementation(() => m);
    expect(deflectionChecks().unverified?.get(e)).toEqual({ kind: 'unsolved', cases: ['SLS D+L'] });
  });

  it('ℓ/360 on a concrete beam under a service envelope of the dead case alone, the live case unsolved: not verified, never a zero live deflection', () => {
    const e = beam(false);
    serviceEnvelope({ envelopes: [{ id: 1, name: 'SLS', purpose: 'service', comboIds: [], caseIds: [1] }] });
    expect(deflectionChecks().rows.get(e)!.reading).toBe('immediateLive');
    dropLive();
    expect(serviceSets().basis).toBe('service');
    const run = deflectionChecks();
    expect(run.rows.has(e)).toBe(false);
    expect(run.unverified?.get(e)).toEqual({ kind: 'unsolved', cases: [caseName(2)] });
  });
});

describe('a dead case loaded only by the self-weight switch carries load', () => {
  function selfWeightBeam(): number {
    modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear(); uiStore.analysisMode = 'pro';
    const mat = modelStore.addMaterial({ name: 'F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 235, fu: 360 } as never);
    const sec = modelStore.addSection({ name: 'IPE 300', fabrication: 'rolled', a: 0.00538, iy: 8.356e-5, iz: 6.04e-6, j: 2.01e-7, b: 0.15, h: 0.3, tw: 0.0071, tf: 0.0107, shape: 'I', profileFamily: 'IPE' } as never);
    const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(6, 0, 3);
    modelStore.addSupport(a, 'fixed3d' as never); modelStore.addSupport(b, 'pinned3d' as never);
    const e = modelStore.addElement(a, b, 'frame');
    modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
    modelStore.addDistributedLoad3D(e, 0, 0, -2, -2, undefined, undefined, 2);
    modelStore.setDeflectionLimits({ rules: [{ id: 1, scope: { kind: 'memberKind', value: 'beam' }, n: 360, direction: 'resultant' }] });
    uiStore.includeSelfWeight = true;
    const combo = modelStore.solveCombinations3D(true, false, true);
    if (!combo || typeof combo === 'string') throw new Error(String(combo));
    resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
    return e;
  }
  afterEach(() => { uiStore.includeSelfWeight = false; });

  it('the gravity sum takes it with the live case, and the check reads more than either alone', () => {
    const e = selfWeightBeam();
    expect(modelStore.loadCases.find((c) => c.id === 1)!.type).toBe('D');
    const svc = serviceSets();
    const sum = svc.sets.find((s) => s.name.includes(caseName(1)) && s.name.includes(caseName(2)));
    expect(sum, 'the D + L sum among the sets').toBeDefined();
    const row = deflectionChecks().rows.get(e)!;
    expect(row.deflection.setName).toBe(sum!.name);
    const alone = (id: number) => serviceDeflections([e], [svc.sets.find((s) => s.id === -id)!]).get(e)!.max;
    const dead = alone(1), live = alone(2);
    expect(dead).toBeGreaterThan(0);
    expect(live).toBeGreaterThan(0);
    expect(row.measured).toBeCloseTo(dead + live, 12);
  });

  it('with its result missing it makes the beam not verified, naming it', () => {
    const e = selfWeightBeam();
    withPerCase((m) => m.delete(1));
    expect(deflectionChecks().unverified?.get(e)).toEqual({ kind: 'unsolved', cases: [caseName(1)] });
  });
});

describe('what stays as it was', () => {
  for (const steel of [false, true]) {
    it(`a ${steel ? 'steel' : 'concrete'} beam with every loaded case solved keeps its deflection row`, () => {
      const e = beam(steel);
      const run = deflectionChecks();
      expect(run.unverified?.size ?? 0).toBe(0);
      expect(run.rows.get(e)!.check.deltaTotal).toBeGreaterThan(0);
      expect(serviceSets().basis).toBe('gravity');
      expect(verificationStore.serviceabilityFails(e)).toBe(run.rows.get(e)!.check.status === 'fail');
      expect(deflectionCheckRows().get(e)!.status).not.toBe('notVerified');
    });
  }

  it('a case with no load and no result stays out: the beam keeps its row, under the same deflection', () => {
    const e = beam(true);
    const before = deflectionChecks().rows.get(e)!.check.deltaTotal;
    const empty = modelStore.addLoadCase('L2', 'L');
    solve();
    withPerCase((m) => m.delete(empty));
    const run = deflectionChecks();
    expect(run.unverified?.size ?? 0).toBe(0);
    expect(run.rows.get(e)!.check.deltaTotal).toBe(before);
  });
});
