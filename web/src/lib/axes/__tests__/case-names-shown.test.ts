/** Everything a project says names a load by the axes chosen: the name kept for the model never comes out. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { modelStore, resultsStore, uiStore } from '../../store';
import { exportResultsCSV } from '../../store/file';
import { currentWorkbookSheets } from '../../store/project-workbook';
import { designSheets, physicalForceRows } from '../../store/design-exchange';
import { LISTING_IDS, buildListing } from '../../store/listings';
import { staticsRows } from '../../store/statics-rows';
import { memoriaInput } from '../../store/memoria-inputs';
import { serviceSets } from '../../store/service-deflection';
import { combinationGaps, gapText } from '../../store/combination-gaps.svelte';
import { caseDeletionScope } from '../../store/load-ops';
import { activeWorkbookSource } from '../../store/active-workbook-source';
import { stationDemandBasis } from '../../store/active-results';
import { scopeLabel } from '../../store/result-provenance';
import { seniorReviewWithSheet } from '../../review/senior-review';
import { checkModel } from '../../engine/model-diagnostics';
import { initSolver } from '../../engine/wasm-solver';
import { buildProReportData } from '../../engine/pro-report-inputs';
import { generateReportHtml, type ReportConfig } from '../../engine/pro-report';
import { withPresentation } from '../../pro/report-export';
import { buildSheetRows } from '../../store/rc-sheets.svelte';
import { sheetsWorkbook } from '../../store/rc-sheets-workbook';
import { buildSheet } from '../../steel-sheets/sheet';
import { steelSheetsWorkbook } from '../../steel-sheets/export';
import { cutList } from '../../steel-sheets/cut-list';
import { cutSettings, steelSheetCode } from '../../store/steel-sheets.svelte';
import { resultSetChoices } from '../../pro/export-results';
import { t } from '../../i18n';
import { activeTranslator } from '../../i18n/engine-text';
import { runGlobalSolve } from '../../engine/live-calc';
import { PRO_EXAMPLES } from '../../data/pro-examples';
import { axesStore } from '../axes.svelte';
import type { AxesChoice } from '../frame';

const config: ReportConfig = {
  companyName: '', companyLogo: null,
  sections: { modelData: true, results: true, advancedAnalysis: false, storyDrift: false, diagnostics: true, quantities: true, loads: true, envelope: true, statics: true },
};
/** The model's X is the user's Z in one and its −X in the other. */
const AXES: Array<[AxesChoice, RegExp]> = [[{ up: '+Y', right: '+Z', hand: 'right' }, /Kase\d+ Z/], [{ up: '+Z', right: '-X', hand: 'right' }, /Kase\d+ −X/]];

const NAMED = ['report', 'workbook', 'forces', 'statics', 'memoria', 'demands', 'sets', 'scope', 'listing combinations'];

beforeAll(async () => { await initSolver(); });
afterEach(() => { axesStore.reset(); modelStore.clear(); resultsStore.clear(); });

function sheets() {
  const rows = buildSheetRows(), { pieces } = buildSheet(steelSheetCode());
  return { concrete: rows, steel: pieces, concreteFile: sheetsWorkbook(rows, activeTranslator as never), steelFile: steelSheetsWorkbook(pieces, new Map(), cutList([], cutSettings()), cutSettings() as never, t, (v) => v) };
}

/** Without the column a workbook keeps the model's names in, to read them back (`names-apart.test.ts`). */
const withoutKept = (sheets: ReturnType<typeof currentWorkbookSheets>) => sheets.map((s) => {
  const rows = [...s.rows], at = rows[0]?.indexOf('modelName') ?? -1;
  return { ...s, rows: at < 0 ? rows : rows.map((r) => r.filter((_, i) => i !== at)) };
});

async function said(): Promise<Record<string, string>> {
  const out: Record<string, unknown> = {
    report: generateReportHtml(buildProReportData({ config: withPresentation(config), t: activeTranslator })!),
    workbook: withoutKept(currentWorkbookSheets(2, { design: true })), csv: exportResultsCSV(), design: designSheets(activeTranslator as never, 'en'), forces: physicalForceRows(),
    statics: [...(staticsRows()?.cases ?? []), ...(staticsRows()?.combos ?? [])], memoria: memoriaInput(activeTranslator as never, 'en'),
    service: serviceSets().names, gaps: combinationGaps().map((g) => gapText(g)), review: await seniorReviewWithSheet(), diagnostics: checkModel(modelStore.model as never),
    deletion: modelStore.loadCases.map((c) => caseDeletionScope(c.id)), source: activeWorkbookSource()?.name, demands: stationDemandBasis().combinations.map((c) => c.name),
    ...sheets(),
    sets: resultSetChoices(), scope: modelStore.combinations.map((c) => scopeLabel({ kind: 'combo', id: c.id } as never)),
  };
  for (const id of LISTING_IDS) out[`listing ${id}`] = buildListing(id, 'en');
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, JSON.stringify(v, (_, x) => (x instanceof Map ? [...x] : x instanceof Set ? [...x] : x)) ?? '']));
}

describe.each<[string, string[], typeof AXES]>([['pro-simple-shed', ['review', 'steel'], AXES], ['pro-rc-house', ['concrete'], AXES.slice(0, 1)]])('%s', (example, own, axes) => {
  it('names every load by the axes chosen', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    uiStore.analysisMode = 'pro';
    await PRO_EXAMPLES.find((e) => e.id === example)!.load();
    for (const c of modelStore.model.loadCases) { c.name = `Kase${c.id} X`; c.axisNamed = true; }
    modelStore.model.combinations = modelStore.model.combinations.slice(0, 4);
    for (const c of modelStore.model.combinations) {
      const one = c.factors.find((f) => f.factor !== 0)!;
      c.name = `${one.factor}·Kase${one.caseId} X`; c.origin ??= { purpose: 'strength' } as never;
    }
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    for (const [choice, shown] of axes) {
      axesStore.choice = choice;
      const all = await said();
      const kept = Object.entries(all).flatMap(([k, v]) => { const i = v.search(/Kase\d+ X/); return i < 0 ? [] : [`${k}: ${v.slice(Math.max(0, i - 80), i + 40)}`]; });
      expect(kept).toEqual([]);
      expect(Object.entries(all).filter(([, v]) => shown.test(v)).map(([k]) => k)).toEqual(expect.arrayContaining([...NAMED, ...own]));
    }
  }, 240_000);
});
