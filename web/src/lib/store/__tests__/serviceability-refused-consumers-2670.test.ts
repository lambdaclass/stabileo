import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../index';
import { verificationStore } from '../verification.svelte';
import { deflectionChecks } from '../serviceability';
import { serviceSets } from '../service-deflection';
import { deflectionCheckRows } from '../memoria-inputs';
import { buildListing } from '../listings';
import { steelOptimise } from '../steel-optimise.svelte';
import { buildProReportData } from '../../engine/pro-report-inputs';
import { generateReportHtml, type ReportConfig } from '../../engine/pro-report';
import { i18n, t } from '../../i18n';
import { tAt } from '../../i18n/store.svelte';
import { activeTranslator, translatorAt } from '../../i18n/engine-text';
import { caseSumRefusalText } from '../case-sum';
import * as wasmSolver from '../../engine/wasm-solver';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { stateSuiteCovers } from './suite-covers';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});
afterEach(() => vi.restoreAllMocks());

const WITHHELD = { code: 'known_issue', severity: 'error', phase: 'BU-BOUND', value: 741, message: 'ENGINE WITHHELD THIS CASE' };
const flagged = (r: AnalysisResults3D) => ({ ...r, structuredDiagnostics: [...(r.structuredDiagnostics ?? []), WITHHELD] }) as AnalysisResults3D;

function beam(steel: boolean): number {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  stateSuiteCovers();
  const mat = steel
    ? modelStore.addMaterial({ name: 'S275', e: 200000, nu: 0.3, rho: 0, fy: 275 })
    : modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 0, fy: 25, fc: 25 });
  const sec = steel
    ? modelStore.addSection({ name: 'IPE 300', a: 0.00538, iy: 8.356e-5, iz: 6.04e-6, j: 2.01e-7, b: 0.15, h: 0.3, shape: 'I' } as never)
    : modelStore.addSection({ name: '30×60', a: 0.18, iy: 0.0054, iz: 0.00135, j: 0.0037, b: 0.3, h: 0.6, shape: 'rect' } as never);
  const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(6, 0, 3);
  modelStore.addSupport(a, 'fixed3d' as never); modelStore.addSupport(b, 'pinned3d' as never);
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
  modelStore.updateElement(e, { releaseI: { my: true, mz: false, t: false } } as never);
  modelStore.addDistributedLoad3D(e, 0, 0, -15, -15, undefined, undefined, 1);
  modelStore.addDistributedLoad3D(e, 0, 0, -10, -10, undefined, undefined, 2);
  modelStore.setDeflectionLimits({ rules: [{ id: 1, scope: { kind: 'memberKind', value: 'beam' }, n: 360, direction: 'resultant' }] });
  const combo = modelStore.solveCombinations3D(false, false, true);
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
  return e;
}

const caseName = (id: number) => modelStore.loadCases.find((c) => c.id === id)!.name;

function withPerCase(edit: (m: Map<number, AnalysisResults3D>) => void) {
  const m = new Map(resultsStore.perCase3D);
  edit(m);
  vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => m);
}

const scenarios = {
  'the engine refuses the gravity sum': () => withPerCase((m) => m.set(2, flagged(m.get(2)!))),
  'a loaded live case has no result': () => withPerCase((m) => m.delete(2)),
} as const;

describe('#2670 a gravity sum that cannot be formed reads as "not verified" in every consumer, never as "no deflection check"', () => {
  for (const [what, setUp] of Object.entries(scenarios)) {
    for (const steel of [false, true]) {
      describe(`${what}, ${steel ? 'steel' : 'concrete'} beam`, () => {
        it('the run lists the beam as not verified with the cases, and no passing row', () => {
          const e = beam(steel);
          setUp();
          const run = deflectionChecks();
          expect(run.rows.has(e)).toBe(false);
          const r = run.unverified.get(e)!;
          expect(r).toBeDefined();
          expect(r.cases).toContain(caseName(2));
          expect(serviceSets().basis).toBe('refused');
        });

        it('the verification verdict holds the beam with the reason', () => {
          const e = beam(steel);
          setUp();
          expect(verificationStore.serviceabilityFails(e)).toBe(true);
          verificationStore.setDemandData(new Map([[e, { elementType: 'beam' } as never]]));
          const hold = verificationStore.memberHolds(e).find((h) => h.kind === 'deflectionUnverified');
          expect(hold?.key).toBe('verdict.hold.deflectionUnverified');
          expect(String(hold?.params?.reason)).toContain(caseName(2));
        });

        it('the memoria prints a not-verified deflection row naming the cases', () => {
          const e = beam(steel);
          setUp();
          const row = deflectionCheckRows().get(e)!;
          expect(row.status).toBe('notVerified');
          expect(row.ratio).toBeNull();
          expect(row.derivation!.join(' ')).toContain(caseName(2));
        });

        it('the report prints the beam as not verified with the reason', () => {
          const e = beam(steel);
          setUp();
          const config: ReportConfig = { companyName: '', companyLogo: null, sections: { modelData: false, results: true, advancedAnalysis: false, storyDrift: false, diagnostics: false, quantities: false, loads: false, envelope: false, statics: false, deflections: true } } as never;
          const data = buildProReportData({ config, t: activeTranslator })!;
          const row = data.deflections!.find((d) => d.span === String(e))!;
          expect(row.status).toBe('unverified');
          expect('reason' in row && row.reason).toContain(caseName(2));
          const html = generateReportHtml(data);
          expect(html).toContain('data-unverified="1"');
        });

        it('the beam listing prints "not verified" with the reason in the deflection column', () => {
          const e = beam(steel);
          setUp();
          verificationStore.setDemandData(new Map([[e, { elementType: 'beam' } as never]]));
          const rows = buildListing('beams', 'en').rows;
          expect(rows.length).toBeGreaterThan(0);
          for (const r of rows) {
            expect(String(r.deflection)).toContain(t('list.deflectionUnverified'));
            expect(String(r.deflection)).toContain(caseName(2));
          }
        });
      });
    }
  }

  for (const [what, setUp] of Object.entries(scenarios)) {
    it(`the steel optimiser refuses its deflection criterion when ${what}`, () => {
      const e = beam(true);
      setUp();
      steelOptimise.runWithEngine('member', [e], { deflection: true });
      expect(steelOptimise.error).toBe('opt.deflectionUnverified');
      expect(steelOptimise.errorDetail).toContain(caseName(2));
      expect(steelOptimise.rows).toEqual([]);
    });
  }

  for (const steel of [false, true]) {
    it(`a ${steel ? 'steel' : 'concrete'} beam with every gravity case solved still gets its deflection row`, () => {
      const e = beam(steel);
      const run = deflectionChecks();
      expect(run.unverified.size).toBe(0);
      expect(run.rows.get(e)!.check.deltaTotal).toBeGreaterThan(0);
      expect(verificationStore.serviceabilityFails(e)).toBe(run.rows.get(e)!.check.status === 'fail');
      expect(deflectionCheckRows().get(e)!.status).not.toBe('notVerified');
    });
  }
});

describe('#2670 a Tabla 24.2.2 reading whose load sum cannot be formed is not verified, never a zero live deflection', () => {
  const serviceEnvelope = () => vi.spyOn(modelStore, 'resultScopes', 'get').mockImplementation(() => ({ envelopes: [{ id: 1, name: 'SLS', purpose: 'service', comboIds: [], caseIds: [1] }] }) as never);

  it('ℓ/360 under a service envelope with the loaded live case unsolved: not verified, naming the live case', () => {
    const e = beam(false);
    serviceEnvelope();
    withPerCase((m) => m.delete(2));
    expect(serviceSets().basis).toBe('service');
    const run = deflectionChecks();
    expect(run.rows.has(e)).toBe(false);
    expect(run.unverified.get(e)).toEqual({ kind: 'unsolved', cases: [caseName(2)] });
    expect(deflectionCheckRows().get(e)!.status).toBe('notVerified');
  });

  it('ℓ/360 under a service envelope with every case solved still reads δ(D + L) − δ(D)', () => {
    const e = beam(false);
    serviceEnvelope();
    const run = deflectionChecks();
    expect(run.unverified.size).toBe(0);
    expect(run.rows.get(e)!.reading).toBe('immediateLive');
    expect(run.rows.get(e)!.check.deltaTotal).toBeGreaterThan(0);
  });
});

describe('#2670 the report lists a not-verified deflection once per span, as it lists a checked one', () => {
  it('a beam cut in two at midspan: one not-verified row named by its first and last element', () => {
    beam(false);
    const [first] = [...modelStore.elements.keys()];
    expect(modelStore.splitElementAtPoint(first!, 0.5)).not.toBeNull();
    const combo = modelStore.solveCombinations3D(false, false, true);
    if (!combo || typeof combo === 'string') throw new Error(String(combo));
    resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
    withPerCase((m) => m.delete(2));
    const frames = [...modelStore.elements.values()].filter((x) => x.type === 'frame').map((x) => x.id);
    expect(frames.length).toBe(2);
    expect(deflectionChecks().unverified.size).toBe(2);
    const config: ReportConfig = { companyName: '', companyLogo: null, sections: { modelData: false, results: true, advancedAnalysis: false, storyDrift: false, diagnostics: false, quantities: false, loads: false, envelope: false, statics: false, deflections: true } } as never;
    const rows = buildProReportData({ config, t: activeTranslator })!.deflections!;
    expect(rows.length).toBe(1);
    expect(rows[0]!.status).toBe('unverified');
    expect(rows[0]!.span).toBe(`${Math.min(...frames)}–${Math.max(...frames)}`);
  });

  it('a span whose concrete half is not verified and whose steel half has a value: one row, not verified', () => {
    beam(false);
    const [first] = [...modelStore.elements.keys()];
    expect(modelStore.splitElementAtPoint(first!, 0.5)).not.toBeNull();
    const frames = [...modelStore.elements.values()].filter((x) => x.type === 'frame').map((x) => x.id).sort((a, b) => a - b);
    const steel = modelStore.addMaterial({ name: 'S235', e: 200000, nu: 0.3, rho: 0, fy: 235, fu: 360 } as never);
    modelStore.updateElementMaterial(frames[1]!, steel);
    const refs = [['D ref', 'D', 6], ['L ref', 'L', 4]].map(([name, type, q]) => {
      const id = modelStore.addLoadCase(name as string, type as string);
      for (const el of frames) modelStore.addDistributedLoad3D(el, 0, 0, -(q as number), -(q as number), undefined, undefined, id);
      modelStore.updateLoadCaseFields(id, { reference: true });
      return id;
    });
    const comp = modelStore.addLoadCase('D+L comp', 'D');
    modelStore.updateLoadCaseFields(comp, { includes: refs.map((caseId) => ({ caseId, factor: 1 })) });
    const combo = modelStore.solveCombinations3D(false, false, true);
    if (!combo || typeof combo === 'string') throw new Error(String(combo));
    resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
    const run = deflectionChecks();
    expect(run.unverified.get(frames[0]!)).toEqual({ kind: 'composite', cases: ['D ref'] });
    expect(run.rows.get(frames[1]!)!.family).toBe('steel');
    expect(run.rows.get(frames[1]!)!.deflection.span).toEqual(frames);
    const config: ReportConfig = { companyName: '', companyLogo: null, sections: { modelData: false, results: true, advancedAnalysis: false, storyDrift: false, diagnostics: false, quantities: false, loads: false, envelope: false, statics: false, deflections: true } } as never;
    const rows = buildProReportData({ config, t: activeTranslator })!.deflections!;
    expect(rows.map((r) => [r.span, r.status])).toEqual([[`${frames[0]}–${frames[1]}`, 'unverified']]);
  });
});

describe('#2670 round 130: the report words a deflection refusal in its own language', () => {
  it.each([['es', 'en'], ['en', 'es']] as const)('interface in %s, report translator in %s: the reason and the report locale follow the report', (ui, report) => {
    const before = i18n.locale;
    try {
      i18n.locale = ui;
      const e = beam(false);
      withPerCase((m) => m.delete(2));
      const r = deflectionChecks().unverified.get(e)!;
      const config: ReportConfig = { companyName: '', companyLogo: null, sections: { modelData: false, results: true, advancedAnalysis: false, storyDrift: false, diagnostics: false, quantities: false, loads: false, envelope: false, statics: false, deflections: true } } as never;
      const data = buildProReportData({ config, t: translatorAt(report) })!;
      const row = data.deflections!.find((d) => d.span === String(e))!;
      expect(caseSumRefusalText(r, translatorAt(report))).not.toBe(caseSumRefusalText(r, translatorAt(ui)));
      expect('reason' in row && row.reason).toBe(caseSumRefusalText(r, translatorAt(report)));
      expect(data.locale).toBe(report);
      expect(data.date).toBe(new Date().toLocaleDateString(report, { year: 'numeric', month: 'long', day: 'numeric' }));
      const plain = (key: string) => tAt(key, report);
      // @ts-expect-error
      void (() => buildProReportData({ config, t: plain }));
    } finally {
      i18n.locale = before;
    }
  });
});
