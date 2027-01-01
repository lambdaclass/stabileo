/** With the axes a project has always had, turning the choice of axes on changes nothing it computes, writes or says. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import { featuresForMode } from '../../../../config/public-features.mjs';
import { modelStore, resultsStore, uiStore } from '../../store';
import { deserializeProject, exportResultsCSV, serializeProject } from '../../store/file';
import { currentWorkbookSheets } from '../../store/project-workbook';
import { initSolver } from '../../engine/wasm-solver';
import { buildProReportData } from '../../engine/pro-report-inputs';
import { generateReportHtml, type ReportConfig } from '../../engine/pro-report';
import { withPresentation } from '../../pro/report-export';
import { activeTranslator } from '../../i18n/engine-text';
import { modelToCode } from '../../model/code/format';
import { buildTemplateWorkbook } from '../../excel-import/template';
import { DXF_CONTENTS, writeDxf, type DxfContents } from '../../dxf/writer';
import { t } from '../../i18n';
import { PRO_EXAMPLES } from '../../data/pro-examples';
import { isStepSentence, readsInProjectAxes } from '../../i18n/text-axes';
import { axesStore } from '../axes.svelte';
import { DEFAULT_AXES } from '../frame';
import { TEXTS } from './helpers/texts';

const ON = { ...featuresForMode('production'), globalAxes: true }, OFF = { ...ON, globalAxes: false };
const EXAMPLES: Array<[string, '2d' | '3d' | 'pro']> = [
  ['simply-supported', '2d'], ['portal-frame', '2d'], ['truss', '2d'], ['3d-portal-frame', '3d'], ['3d-space-truss', '3d'], ['3d-building', '3d'], ['pro-simple-shed', 'pro'], ['pro-edificio-7p', 'pro'],
];

beforeAll(async () => { await initSolver(); });
afterEach(() => { vi.unstubAllGlobals(); axesStore.reset(); modelStore.clear(); resultsStore.clear(); });

const undated = (s: string) => s.replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z?/g, 'T').replace(/\d{1,2}[/.:-]\d{1,2}[/.:-]\d{2,4}(,? \d{1,2}:\d{2}(:\d{2})?( [ap]\.?\s?m\.?)?)?/gi, 'D');
const config: ReportConfig = {
  companyName: '', companyLogo: null,
  sections: { modelData: true, results: true, advancedAnalysis: false, storyDrift: false, diagnostics: true, quantities: true, loads: true, envelope: false, statics: true },
};
const contents = Object.fromEntries(DXF_CONTENTS.map((k) => [k, true])) as unknown as DxfContents;

/** All a project gives, computed from the same file. */
function given(file: string, mode: '2d' | '3d' | 'pro'): Record<string, string> {
  modelStore.clear(); resultsStore.clear();
  expect(deserializeProject(file)).toBe(true);
  uiStore.analysisMode = mode;
  const out: Record<string, string> = { file: undated(serializeProject()), code: modelToCode(modelStore.snapshot(), axesStore.frame.identity ? undefined : axesStore.choice) };
  if (mode === '2d') {
    const r = modelStore.solve(true);
    if (!r || typeof r === 'string') throw new Error(String(r));
    resultsStore.setResults(r);
    out.results = JSON.stringify([r.displacements, r.reactions, r.elementForces]);
  } else {
    const r = modelStore.solve3D(true, false, mode === 'pro');
    if (!r || typeof r === 'string') throw new Error(String(r));
    resultsStore.setResults3D(r);
    out.results = JSON.stringify([r.displacements, r.reactions, r.elementForces]);
    const m = modelStore.model;
    for (const projection of ['space', 'top', 'front', 'side'] as const) {
      out[`dxf ${projection}`] = undated(writeDxf({ nodes: m.nodes, elements: m.elements, supports: m.supports, plates: m.plates, quads: m.quads, sections: m.sections, materials: m.materials, loads: m.loads, loadCases: m.loadCases, flat: false } as never,
        { projection, contents, units: 'm', results: r, axes: axesStore.choice } as never, t));
    }
  }
  out.csv = undated(exportResultsCSV());
  if (mode === 'pro') {
    out.workbook = undated(JSON.stringify(currentWorkbookSheets(2, { design: false }).filter((s) => s.name !== 'Conventions')));
    out.report = undated(generateReportHtml(buildProReportData({ config: withPresentation(config), t: activeTranslator })!));
  }
  return out;
}

describe('the axes a project has always had', () => {
  it.each(EXAMPLES)('%s gives the same with the choice of axes on or off', async (name, mode) => {
    vi.stubGlobal('__PUBLIC_FEATURES__', OFF);
    uiStore.analysisMode = mode;
    if (mode === 'pro') await PRO_EXAMPLES.find((e) => e.id === name)!.load(); else await modelStore.loadExample(name as never);
    const file = serializeProject();
    const before = given(file, mode);
    vi.stubGlobal('__PUBLIC_FEATURES__', ON);
    expect(axesStore.choice).toEqual(DEFAULT_AXES);
    const after = given(file, mode);
    expect(axesStore.choice).toEqual(DEFAULT_AXES);
    expect(Object.keys(after)).toEqual(Object.keys(before));
    for (const k of Object.keys(before)) expect(after[k] === before[k] ? 'same' : `${k}: ${firstDifference(before[k]!, after[k]!)}`).toBe('same');
    expect(before.results!.length).toBeGreaterThan(200);
  }, 120_000);

  it('the workbook template is the same, and one filled with it off is read the same', () => {
    const sheets = () => { const wb = buildTemplateWorkbook(XLSX as never, axesStore.choice); return JSON.stringify(wb.SheetNames.map((n) => [n, XLSX.utils.sheet_to_json(wb.Sheets[n] as never, { header: 1 })])); };
    vi.stubGlobal('__PUBLIC_FEATURES__', OFF);
    const before = sheets();
    vi.stubGlobal('__PUBLIC_FEATURES__', ON);
    expect(sheets()).toBe(before);
  });

  it('no text of the application changes', () => {
    vi.stubGlobal('__PUBLIC_FEATURES__', OFF);
    const keys = [...TEXTS.keys()].filter((k) => readsInProjectAxes(k) || isStepSentence(k)), before = keys.map((k) => t(k));
    vi.stubGlobal('__PUBLIC_FEATURES__', ON);
    expect(keys.length).toBeGreaterThan(200);
    expect(keys.map((k) => t(k))).toEqual(before);
    axesStore.choice = { up: '+Y', right: '+X', hand: 'right' };
    expect(keys.map((k) => t(k))).not.toEqual(before);
  });
});

function firstDifference(a: string, b: string): string {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return `«${a.slice(Math.max(0, i - 60), i + 80)}» / «${b.slice(Math.max(0, i - 60), i + 80)}»`;
}
