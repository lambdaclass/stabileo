import { afterAll, beforeAll, expect, it } from 'vitest';
import { render } from 'svelte/server';
import * as wasmSolver from '../../../../lib/engine/wasm-solver';
import { historyStore, modelStore, resultsStore, uiStore } from '../../../../lib/store';
import { runGlobalSolve } from '../../../../lib/engine/live-calc';
import { combinationGaps } from '../../../../lib/store/combination-gaps.svelte';
import { useCodeCombinations } from '../../../../lib/store/code-combinations';
import { patchMasonrySheet, readMasonry } from '../../../../lib/store/masonry-sheets.svelte';
import { galleryExample } from '../../../../lib/data/__tests__/gallery-examples';
import { setLocale, t } from '../../../../lib/i18n';
import MasonrySheetsWorkspace from '../MasonrySheetsWorkspace.svelte';
import MasonryPlan from '../MasonryPlan.svelte';
import ProMasonrySheetsTab from '../ProMasonrySheetsTab.svelte';

beforeAll(async () => {
  await wasmSolver.initSolver();
  setLocale('en');
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  await galleryExample('pro-confined-masonry-house').load();
}, 120_000);
afterAll(() => { modelStore.clear(); resultsStore.clear(); uiStore.analysisMode = '3d'; });

async function solve(): Promise<void> {
  expect(await runGlobalSolve({ force: true })).toMatchObject({ ok: true });
  patchMasonrySheet({ code: 'tms402', kind: 'reinforced', unit: 'hollowConcrete' });
}
const sheet = () => render(MasonrySheetsWorkspace, { props: { state: readMasonry(), onclose: () => {} } }).body;
const states = (html: string) => [...html.matchAll(/data-testid="masonry-row-status"[^>]*>([^<]*)</g)].map((m) => m[1]);
const plan = () => { const r = readMasonry(); return render(MasonryPlan, { props: { designs: r.kind === 'read' ? r.sheet.designs : [], selected: null, onpick: () => {} } }).body; };
const drawn = (html: string) => [...html.matchAll(/data-testid="masonry-plan-wall"[^>]*data-status="(\w+)"/g)].map((m) => m[1]);
const notice = 'data-testid="code-combinations"';

it('no wall verifies while the combinations are not confirmed, and they do once they are', async () => {
  useCodeCombinations();
  await solve();
  expect(combinationGaps()).toEqual([]);
  const confirmed = states(sheet());
  expect(confirmed.length).toBeGreaterThan(0);
  expect(new Set(confirmed)).toEqual(new Set([t('rcSheets.status.ok')]));
  expect(sheet()).not.toContain(notice);
  expect(drawn(plan())).toEqual(confirmed.map(() => 'ok'));

  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  await solve();
  expect(combinationGaps().map((g) => g.kind)).toContain('none');
  const html = sheet(), said = states(html);
  expect(said).toHaveLength(confirmed.length);
  expect(said).toContain(t('rcSheets.status.held'));
  expect(said).not.toContain(t('rcSheets.status.ok'));
  expect(html).toContain(notice);
  expect(drawn(plan())).toEqual(confirmed.map(() => 'held'));
  expect(plan()).not.toContain(`· ${t('rcSheets.status.ok')}"`);
  expect(render(ProMasonrySheetsTab).body).toContain(notice);
}, 120_000);
