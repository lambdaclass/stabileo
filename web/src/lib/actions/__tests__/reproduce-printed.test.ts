import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore, resultsStore } from '../../store';
import { currentScopeRef } from '../../store/result-provenance';
import { solvedPortal } from '../../pro/__tests__/solved-report-portal';
import { initSolver, solvePDelta3D } from '../../engine/wasm-solver';
import { buildProReportData } from '../../engine/pro-report-inputs';
import { generateReportHtml, type ReportConfig } from '../../engine/pro-report';
import { comparePrintedReport, reproduceStatus } from '../reproduce';
import { printedTables } from '../../engine/report/printed-values';
import { i18n, setLocale, ensureLocale } from '../../i18n';
import { activeTranslator } from '../../i18n/engine-text';

beforeAll(async () => { await initSolver(); });

const config = (resultSetKey: string): ReportConfig => ({
  companyName: '', companyLogo: null, resultSetKey,
  sections: { modelData: true, results: true, advancedAnalysis: false, storyDrift: false, diagnostics: false, quantities: false, loads: true, envelope: true, statics: true },
});

describe('checking a report value by value', () => {
  beforeEach(solvedPortal);

  it('marks its result tables and finds every printed value again', () => {
    const combo = modelStore.combinations.find((c) => c.name === '1.2 D + 1.6 W')!;
    const html = generateReportHtml(buildProReportData({ config: config(`combo:${combo.id}`), t: activeTranslator })!);
    expect(printedTables(html).map((p) => p.key)).toEqual(expect.arrayContaining(['reactions', 'forces', 'displacements', 'statics']));
    const v = comparePrintedReport(html, { kind: 'combo', id: combo.id })!;
    expect(v.compared).toBeGreaterThan(30);
    expect(v.differences).toEqual([]);
    expect(v.structural).toEqual([]);
  });

  it('finds a number changed by hand, and says where', () => {
    const combo = modelStore.combinations.find((c) => c.name === '1.2 D + 1.6 W')!;
    const html = generateReportHtml(buildProReportData({ config: config(`combo:${combo.id}`), t: activeTranslator })!);
    const reactions = printedTables(html).find((p) => p.key === 'reactions')!;
    const first = reactions.rows[0]!;
    const original = first.cells[2]!;
    const forged = html.replace(`<td class="num">${original}</td>`, '<td class="num">10.10</td>');
    expect(forged).not.toBe(html);
    const v = comparePrintedReport(forged, { kind: 'combo', id: combo.id })!;
    expect(v.differences).toHaveLength(1);
    expect(v.differences[0]).toMatchObject({ table: 'reactions', row: first.label, printed: '10.10', recomputed: original });
  });

  it('finds a row label or a column header changed by hand', () => {
    const combo = modelStore.combinations.find((c) => c.name === '1.2 D + 1.6 W')!;
    const html = generateReportHtml(buildProReportData({ config: config(`combo:${combo.id}`), t: activeTranslator })!);
    const at = html.indexOf('data-printed="reactions"');
    const reactions = printedTables(html).find((p) => p.key === 'reactions')!;
    const editAfter = (from: string, to: string) => {
      const i = html.indexOf(from, at);
      return html.slice(0, i) + to + html.slice(i + from.length);
    };
    const label = reactions.rows[0]!.label.split(' · ')[0]!;
    const relabelled = editAfter(`>${label}</td>`, '>N99</td>');
    expect(relabelled).not.toBe(html);
    const v = comparePrintedReport(relabelled, { kind: 'combo', id: combo.id })!;
    expect(v.differences.some((d) => d.table === 'reactions' && d.printed.startsWith('N99'))).toBe(true);
    const header = reactions.headers.at(-1)!;
    const reheaded = editAfter(`>${header}</th>`, '>Other</th>');
    expect(reheaded).not.toBe(html);
    expect(comparePrintedReport(reheaded, { kind: 'combo', id: combo.id })!.structural).toContain('reactions');
  });

  it('finds a printed table removed from the document, and every table removed', () => {
    const combo = modelStore.combinations.find((c) => c.name === '1.2 D + 1.6 W')!;
    const html = generateReportHtml(buildProReportData({ config: config(`combo:${combo.id}`), t: activeTranslator })!);
    const without = html.replace(/<table[^>]*data-printed="reactions"[\s\S]*?<\/table>/, '');
    expect(comparePrintedReport(without, { kind: 'combo', id: combo.id })!.structural).toContain('reactions');
    const none = html.replace(/<table[^>]*data-printed="[^"]+"[\s\S]*?<\/table>/g, '');
    const v = comparePrintedReport(none, { kind: 'combo', id: combo.id })!;
    expect(v.structural).toEqual(expect.arrayContaining(['reactions', 'forces', 'displacements']));
  });

  it('in another language compares the numbers only, and says the labels were not compared', async () => {
    const combo = modelStore.combinations.find((c) => c.name === '1.2 D + 1.6 W')!;
    const was = i18n.locale;
    const html = generateReportHtml(buildProReportData({ config: config(`combo:${combo.id}`), t: activeTranslator })!);
    expect(comparePrintedReport(html, { kind: 'combo', id: combo.id })!.labels).toBe(true);
    await ensureLocale(was === 'es' ? 'en' : 'es');
    setLocale(was === 'es' ? 'en' : 'es');
    try {
      const v = comparePrintedReport(html, { kind: 'combo', id: combo.id })!;
      expect(v.labels).toBe(false);
      expect(v.compared).toBeGreaterThan(30);
      expect(v.differences).toEqual([]);
      expect(v.structural).toEqual([]);
    } finally {
      setLocale(was);
    }
  });

  it('says nothing about a file without marked tables', () => {
    expect(comparePrintedReport('<html><body><table><tr><td class="num">1.00</td></tr></table></body></html>', { kind: 'single' })).toBeNull();
  });

  it('binds the reprint to the scope the fingerprint records, not to the key in the editable script', () => {
    const [a, b] = modelStore.combinations.map((c) => c.id);
    const otherSet = generateReportHtml(buildProReportData({ config: config(`combo:${b}`), t: activeTranslator })!);
    const v = comparePrintedReport(otherSet, { kind: 'combo', id: a! });
    expect(v).not.toBeNull();
    expect(v!.structural).toContain('result-set');
    const own = comparePrintedReport(otherSet, { kind: 'combo', id: b! })!;
    expect(own.structural).toEqual([]);
    expect(own.differences).toEqual([]);
  });

  it('prints the actual all-loads reactions and records the arithmetic used for reproduction', async () => {
    const weight = [...modelStore.elements.values()].reduce((sum, member) => {
      const a = modelStore.nodes.get(member.nodeI)!, b = modelStore.nodes.get(member.nodeJ)!;
      return sum + Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)) *
        modelStore.sections.get(member.sectionId)!.a * modelStore.materials.get(member.materialId)!.rho!;
    }, 0);
    const { currentResultProvenance } = await import('../../store/result-provenance');
    resultsStore.activeView = 'single';
    resultsStore.activeCaseId = null;
    const data = buildProReportData({ config: config('screen'), t: activeTranslator });
    expect(data?.results.reactions.reduce((sum, r) => sum + r.fx, 0)).toBeCloseTo(-10, 6);
    expect(data?.results.reactions.reduce((sum, r) => sum + r.fz, 0)).toBeCloseTo(20 + weight, 6);
    expect(currentResultProvenance().baseSolveMethod).toBe('case-superposition');
    const screen = generateReportHtml(data!);
    expect(comparePrintedReport(screen, currentScopeRef())).toMatchObject({ differences: [], structural: [] });
    expect(comparePrintedReport(screen, { kind: 'combo', id: modelStore.combinations[0]!.id })).toBeNull();
    const reactions = printedTables(screen).find(table => table.key === 'reactions')!.rows;
    for (const [column, reference] of [[0, -10], [2, 20 + weight]] as const) {
      const total = reactions.reduce((sum, row) => sum + Number(row.cells[column]), 0);
      const rounding = reactions.reduce((sum, row) => sum + 0.5 * 10 ** -(row.cells[column]!.split('.')[1]?.length ?? 0), 0);
      expect(Math.abs(total - reference)).toBeLessThanOrEqual(rounding);
    }
    const first = reactions[0]!;
    const original = first.cells[2]!;
    const start = screen.indexOf('data-printed="reactions"');
    const forged = screen.slice(0, start) + screen.slice(start).replace(`<td class="num">${original}</td>`, '<td class="num">10.10</td>');
    expect(comparePrintedReport(forged, currentScopeRef())!.differences).toEqual([
      expect.objectContaining({ table: 'reactions', row: first.label, printed: '10.10', recomputed: original }),
    ]);
    expect(comparePrintedReport(screen, currentScopeRef())!.compared).toBeGreaterThan(10);
    resultsStore.activeCaseId = 1;
    expect(comparePrintedReport(screen, { kind: 'single' })).toBeNull();
    resultsStore.activeCaseId = null;
    const restored = buildProReportData({ config: config('screen'), t: activeTranslator });
    expect(restored?.results.reactions.reduce((sum, r) => sum + r.fx, 0)).toBeCloseTo(-10, 6);
    expect(restored?.results.reactions.reduce((sum, r) => sum + r.fz, 0)).toBeCloseTo(20 + weight, 6);
    expect(comparePrintedReport(screen, currentScopeRef())).toMatchObject({ differences: [], structural: [] });
    expect(comparePrintedReport(screen, currentScopeRef())!.compared).toBeGreaterThan(10);
  });

  it('a report of the displayed second-order solution is compared only while that solution is shown', () => {
    modelStore.addNodalLoad3D(2, 0, 0, -400, 0, 0, 0, 1);
    resultsStore.activeView = 'single';
    resultsStore.activeCaseId = null;
    const input = modelStore.buildSolverInput3D(false, false)!;
    const secondOrder = solvePDelta3D(input);
    expect(secondOrder.converged).toBe(true);
    resultsStore.setResults3D(secondOrder.linearResults);
    const linear = generateReportHtml(buildProReportData({ config: config('screen'), t: activeTranslator })!);
    const tipX = (html: string) => printedTables(html).find(table => table.key === 'displacements')!.rows.find(row => row.label === '2')!.cells[0];
    resultsStore.setPDeltaResult3D(secondOrder);
    const screen = generateReportHtml(buildProReportData({ config: config('screen'), t: activeTranslator })!);
    expect(comparePrintedReport(screen, { kind: 'combo', id: modelStore.combinations[0]!.id })).toBeNull();
    const ux = secondOrder.results.displacements.find((d: { nodeId: number }) => d.nodeId === 2)!.ux;
    expect(tipX(screen)).toBe(Math.abs(ux) < 0.001 ? ux.toExponential(2) : ux.toFixed(6));
    expect(tipX(screen)).not.toBe(tipX(linear));
    expect(resultsStore.singleResults3D).not.toBe(resultsStore.results3D);
    expect(comparePrintedReport(screen, { kind: 'single' })).toBeNull();
    const scope = currentScopeRef();
    expect(scope.kind).toBe('other');
    const own = comparePrintedReport(screen, scope)!;
    expect(own.compared).toBeGreaterThan(10);
    expect(own.differences).toEqual([]);
    expect(own.structural).toEqual([]);
    const reactions = printedTables(screen).find((p) => p.key === 'reactions')!;
    const forged = screen.replace(`<td class="num">${reactions.rows[0]!.cells[2]!}</td>`, '<td class="num">10.10</td>');
    expect(forged).not.toBe(screen);
    expect(comparePrintedReport(forged, scope)!.differences.length).toBeGreaterThan(0);
    expect(comparePrintedReport(screen, { kind: 'other', label: 'another view' })).toBeNull();
    resultsStore.clearPDelta3D();
    resultsStore.activeView = 'single';
    expect(comparePrintedReport(screen, scope)).toBeNull();
  });

  it('a report printed from the screen while a combination, a case or the envelope is shown is compared against that scope', () => {
    const combo = modelStore.combinations[1]!.id;
    const views: Array<() => void> = [
      () => { resultsStore.activeView = 'combo'; resultsStore.activeComboId = combo; },
      () => { resultsStore.activeView = 'single'; resultsStore.activeComboId = null; resultsStore.activeCaseId = 1; },
      () => { resultsStore.activeView = 'envelope'; resultsStore.activeCaseId = null; },
    ];
    for (const show of views) {
      show();
      const scope = currentScopeRef();
      expect(scope.kind).not.toBe('other');
      expect(scope.kind).not.toBe('single');
      const screen = generateReportHtml(buildProReportData({ config: config('screen'), t: activeTranslator })!);
      const v = comparePrintedReport(screen, scope)!;
      expect(v.structural).toEqual([]);
      expect(v.differences).toEqual([]);
      expect(v.compared).toBeGreaterThan(10);
      expect(comparePrintedReport(screen, { kind: 'single' })).toBeNull();
    }
  });

  it('a report of the single solve on screen is compared against the single scope', () => {
    const r = modelStore.solve3D(false, false, true);
    if (!r || typeof r === 'string') throw new Error(String(r));
    resultsStore.setResults3D(r as never);
    resultsStore.activeView = 'single';
    resultsStore.activeCaseId = null;
    expect(resultsStore.results3D).toBe(resultsStore.singleResults3D);
    const screen = generateReportHtml(buildProReportData({ config: config('screen'), t: activeTranslator })!);
    const v = comparePrintedReport(screen, { kind: 'single' })!;
    expect(v.compared).toBeGreaterThan(10);
    expect(v.differences).toEqual([]);
    expect(v.structural).toEqual([]);
  });

  it('refuses to compare tables against a fingerprint with no recorded scope', () => {
    const combo = modelStore.combinations[0]!;
    const html = generateReportHtml(buildProReportData({ config: config(`combo:${combo.id}`), t: activeTranslator })!);
    expect(comparePrintedReport(html, undefined)).toBeNull();
  });
});

describe('the verdict of a check', () => {
  const verdict = (reproduced: boolean) => ({ status: reproduced ? 'reproduced' : 'mismatch', reproduced, hashes: [], model: 'same', sameBuild: true, buildDifferences: [] }) as never;
  const clean = { compared: 10, differences: [], structural: [], labels: true, manifest: true };

  it('an HTML report whose embedded choices were removed is incomplete, never reproduced', () => {
    expect(reproduceStatus({ ok: true, verdict: verdict(true), fresh: {} as never, printed: null })).toEqual({ status: 'incomplete', reproduced: false });
  });

  it('an HTML report whose printed tables compared nothing is incomplete, never reproduced', () => {
    expect(reproduceStatus({ ok: true, verdict: verdict(true), fresh: {} as never, printed: { ...clean, compared: 0 } })).toEqual({ status: 'incomplete', reproduced: false });
    expect(reproduceStatus({ ok: true, verdict: verdict(false), fresh: {} as never, printed: { ...clean, compared: 0 } })).toEqual({ status: 'mismatch', reproduced: false });
  });

  it('a fingerprint pasted on its own is judged by its hashes', () => {
    expect(reproduceStatus({ ok: true, verdict: verdict(true), fresh: {} as never })).toEqual({ status: 'reproduced', reproduced: true });
  });

  it('printed tables that match keep the hash verdict; any difference fails it', () => {
    expect(reproduceStatus({ ok: true, verdict: verdict(true), fresh: {} as never, printed: clean })).toEqual({ status: 'reproduced', reproduced: true });
    expect(reproduceStatus({ ok: true, verdict: verdict(true), fresh: {} as never, printed: { ...clean, structural: ['result-set'] } })).toEqual({ status: 'printed-differs', reproduced: false });
    expect(reproduceStatus({ ok: true, verdict: verdict(true), fresh: {} as never, printed: { ...clean, labels: false } })).toEqual({ status: 'incomplete', reproduced: false });
  });

  it('printed tables that match but were not checked against a fingerprint\'s table list are incomplete, never reproduced', () => {
    expect(reproduceStatus({ ok: true, verdict: verdict(true), fresh: {} as never, printed: { ...clean, manifest: false } })).toEqual({ status: 'incomplete', reproduced: false });
    expect(reproduceStatus({ ok: true, verdict: verdict(false), fresh: {} as never, printed: { ...clean, manifest: false } })).toEqual({ status: 'mismatch', reproduced: false });
  });
});

