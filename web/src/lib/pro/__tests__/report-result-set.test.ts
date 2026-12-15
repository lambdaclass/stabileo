import { describe, it, expect, beforeEach, vi } from 'vitest';
import { modelStore, resultsStore, uiStore } from '../../store';
import { runGlobalSolve } from '../../engine/live-calc';
import { resultSetName } from '../../export/figure';
import { defaultReportSetKey, resultSet } from '../export-results';
import { buildProReportData } from '../../engine/pro-report-inputs';
import type { ReportConfig } from '../../engine/pro-report';
import { t, i18n, setLocale, ensureLocale } from '../../i18n';

import { solvedPortal } from './solved-report-portal';
import { activeTranslator } from '../../i18n/engine-text';

const config = (resultSetKey?: string): ReportConfig => ({
  companyName: '', companyLogo: null,
  sections: { modelData: false, results: true, advancedAnalysis: false, storyDrift: false, diagnostics: false, quantities: false, loads: false },
  ...(resultSetKey ? { resultSetKey } : {}),
});
const reactionX = (rs: { reactions: Array<{ nodeId: number; fx: number }> }) => rs.reactions.reduce((s, x) => s + x.fx, 0);

describe('what the report is of', () => {
  beforeEach(solvedPortal);

  it('known wrong result: #2491 names the sum of every case at factor 1 for what it is', () => {
    resultsStore.activeCaseId = null;
    resultsStore.activeView = 'single';
    expect(resultSetName()).toBe(t('tables.shownSum'));
    expect(reactionX(resultsStore.results3D!)).toBeCloseTo(-10, 6);
    resultsStore.activeCaseId = 1;
    expect(resultSetName()).toBe(modelStore.loadCases[0]!.name);
    expect(reactionX(resultsStore.results3D!)).toBeCloseTo(0, 6);
    resultsStore.activeCaseId = 9999;
    expect(resultsStore.activeCaseId).toBe(9999);
    expect(resultSetName()).toContain('9999');
    expect(resultsStore.results3D).toBeNull();
    expect(buildProReportData({ config: config('case:9999'), t: activeTranslator })).toBeNull();
    resultsStore.activeCaseId = null;
    expect(resultSetName()).toBe(t('tables.shownSum'));
    expect(reactionX(resultsStore.results3D!)).toBeCloseTo(-10, 6);
  });

  it('known wrong result: #2491 captions a settlement figure in the selected language', async () => {
    const { SETTLEMENT_CASE_ID } = await import('../../engine/settlement-case');
    const cases = new Map(resultsStore.displaySets3D.cases);
    cases.set(SETTLEMENT_CASE_ID, cases.values().next().value!);
    resultsStore.setCombinationResults3D(cases, new Map(), null);
    resultsStore.activeCaseId = SETTLEMENT_CASE_ID;
    const previous = i18n.locale;
    const captions = new Set<string>();
    try {
      for (const locale of ['en', 'es'] as const) {
        await ensureLocale(locale);
        setLocale(locale);
        expect(resultSetName()).toBe(t('svc.settlementCase'));
        captions.add(resultSetName());
      }
      expect(captions.size).toBe(2);
    } finally { setLocale(previous); }
  });

  it('defaults to the envelope when there are combinations', () => {
    expect(defaultReportSetKey()).toBe('envelope');
  });

  it('prints the chosen combination, by name, in place of the screen', () => {
    const combo = modelStore.combinations.find((c) => c.name === '1.2 D + 1.6 W')!;
    const data = buildProReportData({ config: config(`combo:${combo.id}`), t: activeTranslator })!;
    expect(data.resultSetName).toBe('1.2 D + 1.6 W');
    expect(reactionX(data.results)).toBeCloseTo(reactionX(resultSet(`combo:${combo.id}`).results!), 9);
    expect(reactionX(data.results)).toBeCloseTo(-16, 6);
  });

  it('prints the screen, named honestly, when nothing is chosen', () => {
    resultsStore.activeCaseId = null;
    resultsStore.activeView = 'single';
    expect(buildProReportData({ config: config(), t: activeTranslator })!.resultSetName).toBe(t('tables.shownSum'));
  });
});

describe('a chosen result set that is not there', () => {
  beforeEach(solvedPortal);

  it('is refused, never replaced by what is on screen', () => {
    expect(buildProReportData({ config: config('combo:9999'), t: activeTranslator })).toBeNull();
    expect(buildProReportData({ config: config('case:9999'), t: activeTranslator })).toBeNull();
  });
});

it.each(['missing', 'refused'])('known wrong result: #2491 independently solves all loads with a %s wind case', async state => {
  await solvedPortal();
  const wind = modelStore.loadCases.find(c => c.name === 'W')!;
  const earlier = resultsStore.displaySets3D.cases.get(wind.id)!;
  expect(reactionX(earlier)).toBeCloseTo(-10, 6);
  modelStore.addNodalLoad3D(2, 7, 0, 0, 0, 0, 0, wind.id);
  const bundle = modelStore.solveCombinations3D(false, false, true);
  if (!bundle || typeof bundle === 'string') throw Error(String(bundle));
  const refused = { ...earlier, structuredDiagnostics: [
    { code: 'known_issue', severity: 'error', phase: 'BU-BOUND', value: 741, message: 'ENGINE' },
  ] };
  const cases = new Map(bundle.perCase);
  if (state === 'missing') cases.delete(wind.id);
  else cases.set(wind.id, refused as never);
  const previousWeight = uiStore.includeSelfWeight;
  uiStore.includeSelfWeight = false;
  const batch = vi.spyOn(modelStore, 'solveCombinations3DParallel').mockResolvedValue({ ...bundle, perCase: cases });
  const single = vi.spyOn(modelStore, 'solve3DAsync');
  try {
    expect((await runGlobalSolve()).ok).toBe(true);
    expect(batch).toHaveBeenCalled();
    expect.soft(single).toHaveBeenCalled();
    expect(reactionX(resultsStore.singleResults3D!)).toBeCloseTo(-17, 6);
    const dead = bundle.perCase.get(1)!.reactions.reduce((sum, r) => sum + r.fz, 0);
    expect(dead).toBeCloseTo(20, 6);
    expect(resultsStore.singleResults3D!.reactions.reduce((sum, r) => sum + r.fz, 0)).toBeCloseTo(dead, 6);
    const { currentResultProvenance } = await import('../../store/result-provenance');
    expect(currentResultProvenance().baseSolveMethod).toBe('direct');
  } finally {
    uiStore.includeSelfWeight = previousWeight;
    batch.mockRestore();
    single.mockRestore();
  }
});
