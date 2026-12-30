import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { WorkbookSheet } from '../../export/workbook-cells';

const files = vi.hoisted(() => ({ books: [] as Array<{ extraSheets: WorkbookSheet[] }>, texts: [] as string[] }));
vi.mock('../../export/excel', async (real) => ({ ...(await real<object>()), exportToExcel: async (o: never) => { files.books.push(o); return true; } }));
vi.mock('../file', async (real) => ({ ...(await real<object>()), downloadText: (s: string) => { files.texts.push(s); } }));

import { parseShed } from '../../ai/capabilities/parametric';
import { placeGenerated } from '../../ai/generated-place';
import { runGlobalSolve } from '../../engine/live-calc';
import { initSolver } from '../../engine/wasm-solver';
import { i18n, t } from '../../i18n';
import { translatorAt } from '../../i18n/engine-text';
import { draftBuilding } from '../../pro/ai-building/draft';
import { parseBuildingSpec } from '../../pro/ai-building/spec';
import { DEFAULT_PLAN_SCALES } from '../../rc-sheets/plans/sheets';
import { downloadSteelWorkbook } from '../../steel-sheets/download';
import { modelStore, uiStore } from '..';
import { combinationsHold, projectCombinationCode } from '../combination-gaps.svelte';
import { memoriaInput } from '../memoria-inputs';
import { buildPlanExport } from '../rc-plans-export';
import { downloadRcSheets } from '../rc-sheets.svelte';
import { downloadSchedule } from '../rc-sheets-schedule';
import { clearSheets, designSheets, sheetsRun, sheetsStale } from '../rc-sheets-view.svelte';
import { confirmWindByHand, useCodeCombinations } from '../code-combinations';
import { steelSheets } from '../steel-sheets.svelte';
import { setWorkingCountry } from '../working-country';

const cells = () => files.books.flatMap((b) => b.extraSheets).flatMap((s) => s.rows.flat()).map((c) => (typeof c === 'object' && c && 'value' in c ? String((c as { value: unknown }).value) : String(c)));
const removeAll = () => { for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id); };
const solve = async () => expect(await runGlobalSolve({ force: true })).toMatchObject({ ok: true });

beforeAll(async () => { await initSolver(); });
beforeEach(() => { i18n.locale = 'es'; setWorkingCountry('AR'); uiStore.analysisMode = 'pro'; modelStore.clear(); files.books.length = 0; files.texts.length = 0; });
afterEach(() => { clearSheets(); steelSheets.clear(); modelStore.clear(); uiStore.analysisMode = '3d'; });

function building(): void {
  const columns = [0, 1].flatMap((i) => [[i, 0], [i, 1]]);
  const beams = [...[0, 1].map((j) => ({ from: [0, j], to: [1, j] })), ...[0, 1].map((i) => ({ from: [i, 0], to: [i, 1] }))];
  draftBuilding(parseBuildingSpec({ axes_x: [0, 5], axes_y: [0, 5], levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3, columns, beams, slabs: [[0, 0]] }], column_section: { b: 0.4, h: 0.4 }, beam_section: { b: 0.2, h: 0.5 }, slab_thickness: 0.14, dead_load: 2, live_load: 2 }));
}

it('no concrete file says an element verifies while nothing is factored', async () => {
  building();
  removeAll();
  await solve();
  await designSheets();
  const rows = sheetsRun.rows!, tr = translatorAt('es'), why = combinationsHold()!;
  await downloadRcSheets(rows, tr);
  expect(cells()).toContain(t('rcSheets.status.held'));
  expect(cells()).not.toContain(t('rcSheets.status.ok'));
  expect(cells().some((c) => c.includes(why))).toBe(true);
  downloadSchedule(rows, 'csv', tr);
  expect(files.texts[0]).toContain(why);
  const plan = buildPlanExport(rows, { format: 'A3', scales: DEFAULT_PLAN_SCALES, dxf: true, pdf: false, author: '', licence: '', selection: { families: [], levels: null, element: rows.line[0]!.key } }, tr, { name: 'x', author: '', licence: '', date: '2026-12-29' }, 'x');
  const raw = plan.file!.data, drawn = typeof raw === 'string' ? raw : new TextDecoder().decode(raw as Uint8Array);
  expect(drawn).toContain(t('codeCombos.pendingLong'));
}, 120_000);

it('nor does the steel workbook', async () => {
  const { spec } = parseShed({ span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 } });
  placeGenerated(spec, '2026-12-29T10:00:00Z');
  removeAll();
  await solve();
  await steelSheets.verify();
  expect(await downloadSteelWorkbook(t)).toBe(true);
  expect(cells().some((c) => c.includes(combinationsHold()!))).toBe(true);
  for (const key of ['steelSheet.verdict.ok', 'steelSheet.verdict.provisional']) expect(cells()).not.toContain(t(key));
}, 120_000);

it('the memoria and the schedule compare the combinations once, not once a member', async () => {
  setWorkingCountry('IN'); modelStore.clear();
  building();
  await solve();
  await designSheets();
  const strength = vi.spyOn(projectCombinationCode()!, 'strength'), tr = translatorAt('es');
  const held = memoriaInput(tr, 'es').elements.flatMap((e) => (e.heldBy?.length ? [e.heldBy] : []));
  expect(held.length).toBeGreaterThan(3);
  for (const why of held) expect(new Set(why).size, why.join(' · ')).toBe(why.length);
  downloadSchedule(sheetsRun.rows!, 'csv', tr);
  await downloadRcSheets(sheetsRun.rows!, tr);
  expect(files.texts[0]).toContain(combinationsHold()!);
  const all = strength.mock.calls.length;
  modelStore.loadCases[0]!.name += ' ';
  combinationsHold();
  expect(all, 'no more than one comparison').toBeLessThanOrEqual(strength.mock.calls.length - all);
}, 120_000);

it('confirming a hand-typed wind leaves the sheets already designed up to date', async () => {
  building();
  const top = [...modelStore.nodes.values()].find((n) => (n.z ?? 0) > 2)!;
  modelStore.addNodalLoad3D(top.id, 10, 0, 0, 0, 0, 0, modelStore.loadCases.find((c) => c.type === 'W')!.id);
  useCodeCombinations();
  await solve();
  await designSheets();
  expect(combinationsHold()).toContain('1,0');
  expect(sheetsStale()).toBe(false);
  confirmWindByHand();
  expect(combinationsHold()).toBeNull();
  expect(sheetsStale()).toBe(false);
}, 120_000);
