import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withComponent } from './component-browser-fixture.mjs';

const fixture = `
import { mount, unmount, tick } from 'svelte';
import Workspace from '/src/components/pro/rc-sheets/RcSheetsWorkspace.svelte';
import Plans from '/src/components/pro/rc-sheets/RcPlansExport.svelte';
import { initSolver } from '/src/lib/engine/wasm-solver.ts';
import { modelStore, resultsStore } from '/src/lib/store/index.ts';
import { sheetsRun, designSheets } from '/src/lib/store/rc-sheets-view.svelte.ts';
import { rcSheetsData } from '/src/lib/store/rc-sheets.svelte.ts';
import { designData, patchDesignData } from '/src/lib/store/design-data.ts';
import { stairRow } from '/src/lib/rc-sheets/stair-row.ts';
import { slabPlan } from '/src/lib/rc-sheets/slab-plan.ts';
import { rulesFor } from '/src/lib/rc-sheets/codes/index.ts';
import { registerDictionaries, setLocale } from '/src/lib/i18n/store.svelte.ts';
import en from '/src/lib/i18n/locales/en.ts';
registerDictionaries({ en }); setLocale('en');
await initSolver();
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, diameters: [8, 10, 12, 16] };
const fmt = (v, d = 2) => v.toFixed(d);
const code = 'cirsoc201-2025';
const spec = { riser: 0.175, tread: 0.28, steps: 10, waist: 0.18, width: 1.2, landingBottom: 0.6, landingTop: 0.6, ends: 'monolithic', finishes: 1, live: 5 };
const stairDemand = { key: 'stair:s', name: 'S1', level: 'Stair only', source: 'desk', spec, place: { x: 0, y: 0, z: 0, dir: { x: 1, y: 0 } }, quads: [], presumed: [] };
const stairCtx = { ...ctx.mat, cover: ctx.cover, diameters: ctx.diameters };
const stair = stairRow(stairDemand, stairCtx, undefined, fmt, code);
const unsupportedStair = stairRow(stairDemand, stairCtx, undefined, fmt, 'en1992-1-1');
const withheldStair = stairRow({ ...stairDemand, mixedThicknesses: { flight: [0.18, 0.2], landings: [0.18] } }, stairCtx, undefined, fmt, code);
if (!stair.design || unsupportedStair.design || !unsupportedStair.unsupported || withheldStair.design || withheldStair.unsupported) throw new Error('stair fixtures');
const slabs = ['N1', 'N2'].map(level => rulesFor(code).slabRow({
  key: 'slab:' + level, name: level, level, lx: 4, ly: 5, h: 0.15, bounds: { x0: 0, x1: 4, y0: 0, y1: 5, z: 3 },
  m: Object.fromEntries(['topX','topY','bottomX','bottomY'].map(face => [face, { value: 6 }])),
}, ctx, undefined, fmt));
const plan = slabPlan('N1', slabs.slice(0,1), { level: 'N1', beams: [], columns: [] }, { ...ctx, bent: false });
let component;
globalThis.openSheet = async mode => {
  if (component) await unmount(component);
  modelStore.clear();
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(2, 0, 0);
  modelStore.addElement(a, b, 'frame');
  modelStore.addSupport(a, 'fixed3d');
  for (const combo of [...modelStore.combinations]) modelStore.removeCombination(combo.id);
  modelStore.addNodalLoad3D(b, 3, 0, 0, 0, 0, 0, modelStore.model.loadCases[0].id);
  const solved = modelStore.solve3D(false, false, true);
  if (!solved || typeof solved === 'string') throw new Error(String(solved));
  resultsStore.setResults3D(solved);
  await designSheets();
  const rows = { ...sheetsRun.rows, line: [], beam: [], column: [], wall: [], footing: [], levels: ['N0','N1','N2'], stair: mode === 'slab' ? [] : [stair], ...(mode === 'slab' ? { slab: slabs, slabPlan: [plan] } : {}) };
  if (mode === 'unplaced') rows.stair = [{ ...stair, demand: { ...stair.demand, place: null } }];
  if (mode === 'unsupported') rows.stair = [unsupportedStair];
  if (mode === 'withheld') rows.stair = [withheldStair];
  sheetsRun.rows = rows;
  component = mode === 'plans'
    ? mount(Plans, { target: document.body, props: { rows: sheetsRun.rows, onclose() {} } })
    : mount(Workspace, { target: document.body, props: { tab: mode === 'slab' ? 'slab' : 'stair', onclose() {} } });
  await tick();
};
globalThis.editThenAdopt = () => {
  patchDesignData({ covers: { ...designData().covers, slab: 0.08 } });
  document.querySelector('button[title="Adopt the proposals"]')?.click();
};
globalThis.adoptedKeys = () => Object.keys(rcSheetsData().adopted ?? {});
`;

test('concrete workspace scope follows the selected storey, drawable rows and current visible proposals', async t => {
  await withComponent('test', fixture, async (page, url) => {
    await Promise.race([
      page.waitForEvent('pageerror').then(error => { throw error; }),
      page.goto(url).then(() => page.waitForFunction(() => typeof globalThis.openSheet === 'function')),
    ]);
    const open = mode => page.evaluate(mode => globalThis.openSheet(mode), mode);
    const adopt = page.locator('button[title="Adopt the proposals"]');

    await t.test('stair-only workspace enables exports and the project-wide 3D view', async () => {
      await open('stair');
      assert.equal(await page.getByTestId('rc-plans-export').isEnabled(), true);
      assert.equal(await page.getByTestId('rc-view-3d-all').isEnabled(), true);
      await page.getByTestId('rc-plans-export').click();
      assert.equal(await page.getByTestId('rc-plans-level').getAttribute('data-level'), 'Stair only');
      await open('unplaced');
      assert.equal(await page.getByTestId('rc-plans-export').isEnabled(), true);
      assert.equal(await page.getByTestId('rc-view-3d-all').isDisabled(), true);
      await open('unsupported');
      assert.equal(await page.getByTestId('rc-plans-export').isDisabled(), true);
      assert.equal(await page.getByTestId('rc-view-3d-all').isDisabled(), true);
      await open('withheld');
      assert.equal(await page.getByTestId('rc-plans-export').isDisabled(), true);
      assert.equal(await page.getByTestId('rc-view-3d-all').isDisabled(), true);
    });

    await t.test('stair-only plan export offers its level and enables the selected export', async () => {
      await open('plans');
      assert.equal(await page.getByTestId('rc-plans-family-stair').isEnabled(), true);
      assert.deepEqual(await page.getByTestId('rc-plans-level').evaluateAll(nodes => nodes.map(n => n.dataset.level)), ['Stair only']);
      assert.equal(await page.getByTestId('rc-plans-download').isEnabled(), true);
    });

    await t.test('a selected storey without a slab drawing shows an empty state', async () => {
      await open('slab');
      await page.getByTestId('rc-slab-view-plan').click();
      assert.equal(await page.getByTestId('rc-slab-plan-level').getAttribute('data-level'), 'N1');
      await page.getByTestId('rc-level-filter').locator('select').selectOption('N1');
      assert.equal(await page.getByTestId('rc-slab-plan-level').count(), 0);
      assert.equal(await page.getByTestId('rc-slab-plan-missing').isVisible(), true);
      await page.getByTestId('rc-level-filter').locator('select').selectOption('N0');
      assert.equal(await page.getByTestId('rc-slab-plan-level').getAttribute('data-level'), 'N1');
    });

    await t.test('the project-wide schedule cannot adopt the hidden member list', async () => {
      await open('stair');
      assert.equal(await adopt.isEnabled(), true);
      await page.getByTestId('rc-tab-schedule').click();
      assert.equal(await adopt.count(), 0);
    });

    await t.test('a stale proposal cannot be adopted even before the button redraws', async () => {
      await open('stair');
      await page.evaluate(() => globalThis.editThenAdopt());
      assert.deepEqual(await page.evaluate(() => globalThis.adoptedKeys()), []);
      assert.equal(await adopt.isDisabled(), true);
      await open('stair');
      await adopt.click();
      assert.deepEqual(await page.evaluate(() => globalThis.adoptedKeys()), ['stair:s']);
    });
  });
});
