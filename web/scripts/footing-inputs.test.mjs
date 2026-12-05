import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withComponent } from './component-browser-fixture.mjs';

const piles = `
import { mount, tick } from 'svelte';
import Layouts from '/src/components/pro/rc-sheets/RcFootingLayouts.svelte';
import { patchDesignData, designData } from '/src/lib/store/design-data.ts';
import { pileSpecs } from '/src/lib/store/rc-sheets-footings.ts';
import { footingPreview } from '/src/lib/store/rc-sheets-footing-preview.svelte.ts';
globalThis.resetPiles = async (diameter, depth) => {
  patchDesignData({ presumedPile: { diameter, length: 12, capacity: 800, layers: depth ? [{ to: depth, shaft: 40, tip: 0 }] : [] } });
  footingPreview.pilesOpen = true;
  await tick();
};
globalThis.pileState = () => ({ specs: pileSpecs().map(p => [p.diameter, p.capacity]), layers: designData().presumedPile.layers ?? [] });
mount(Layouts, { target: document.body, props: { layouts: [], adopted: null, preview: 'piles' } });
`;

test('pile catalogue changes require a resistance for the new diameter and bounded strata', async t => {
  await withComponent('test', piles, async (page, url) => {
    await page.goto(url);
    await page.waitForFunction(() => typeof globalThis.resetPiles === 'function');
    const get = id => page.getByTestId('rc-foundation-pile-' + id);
    const reset = (d, z) => page.evaluate(([diameter, depth]) => globalThis.resetPiles(diameter, depth), [d, z]);
    const state = () => page.evaluate(() => globalThis.pileState());
    await reset(0.4, 0);
    for (const diameter of [0.4, 1.5]) {
      await t.test('explicit resistance when adding to diameter ' + diameter, async () => {
        await reset(diameter, 0);
        await get('add').click();
        assert.deepEqual((await state()).specs, [[diameter, 800]]);
        const pending = get('pending-diameter');
        assert.equal(await pending.count(), 1);
        const chosen = Number(await pending.inputValue()) / 100;
        assert.ok(chosen >= 0.3 && chosen <= 1.5 && chosen !== diameter);
        assert.equal(await get('confirm').isDisabled(), true);
        await get('pending-capacity').fill('99');
        assert.equal(await get('confirm').isDisabled(), true);
        await get('pending-capacity').fill('100');
        await get('confirm').click();
        assert.deepEqual((await state()).specs, [[diameter, 800], [chosen, 100]]);
      });
    }
    await t.test('changing the original diameter preserves its spec until the new resistance is entered', async () => {
      await reset(0.4, 0);
      await get('diameter').fill('50');
      await get('diameter').dispatchEvent('change');
      assert.deepEqual((await state()).specs, [[0.4, 800]]);
      await get('pending-capacity').fill('10001');
      assert.equal(await get('confirm').isDisabled(), true);
      await get('pending-capacity').fill('10000');
      await get('confirm').click();
      assert.deepEqual((await state()).specs, [[0.5, 10000]]);
    });
    await t.test('the last layer can reach the limit and cannot cross it', async () => {
      await reset(0.4, 198);
      await get('add-layer').click();
      assert.deepEqual((await state()).layers.map(l => l.to), [198, 200]);
      assert.equal(await get('add-layer').isDisabled(), true);
      await reset(0.4, 200);
      assert.equal(await get('add-layer').isDisabled(), true);
    });
  });
});

const detailInputs = `
import { mount } from 'svelte';
import Footing from '/src/components/pro/rc-sheets/RcFootingDetail.svelte';
import Stair from '/src/components/pro/rc-sheets/RcStairDetail.svelte';
import { rulesFor } from '/src/lib/rc-sheets/codes/index.ts';
import { stairRow } from '/src/lib/rc-sheets/stair-row.ts';
import { initSolver } from '/src/lib/engine/wasm-solver.ts';
import { rcSheetsData } from '/src/lib/store/rc-sheets.svelte.ts';
const ctx = { fc: 25, fy: 420, cover: 0.055, sizing: 'full', diameters: [10, 12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
const action = { Mx: 0, My: 0, Vx: 0, Vy: 0 };
await initSolver();
const footing = rulesFor('cirsoc201-2025').footingRow({
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 },
  service: { ...action, combo: 'D + L', N: 800 }, lateralLeftOut: 0, combos: [{ ...action, combo: 'U', N: 1100 }], soil: { name: 'S', allowable: 200 },
}, ctx, { B: 2, L: 2, h: 0.5, ex: 0, ey: 0.15, x: { dia: 12, spacing: 0.15 }, y: { dia: 12, spacing: 0.15 }, dowels: { count: 8, dia: 16 } }, (v, d = 2) => v.toFixed(d));
const mesh = { dia: 12, spacing: 0.2 };
const spec = { riser: 0.175, tread: 0.28, steps: 10, waist: 0.18, width: 1.2, landingBottom: 0.6, landingTop: 0.6, ends: 'monolithic', finishes: 1, live: 5 };
const stair = stairRow({ key: 'stair:1', name: 'S1', source: 'desk', spec, place: null, quads: [], presumed: [] }, ctx, { main: mesh, top: mesh, dist: mesh }, (v, d = 2) => v.toFixed(d), 'cirsoc201-2025');
if (!stair.design) throw new Error('the stair fixture must be designed');
const current = row => ({ ...row, adopted: rcSheetsData().adopted?.[row.key] ?? row.adopted });
mount(Footing, { target: document.body, props: { get row() { return current(footing); }, code: 'cirsoc201-2025' } });
mount(Stair, { target: document.body, props: { get row() { return current(stair); } } });
globalThis.designEdits = () => ({ footing: current(footing).adopted, stair: current(stair).adopted, keys: Object.keys(rcSheetsData().adopted ?? {}) });
`;

test('footing and stair fields commit only explicit valid design values', async t => {
  await withComponent('test', detailInputs, async (page, url) => {
    await Promise.race([
      page.waitForEvent('pageerror').then(error => { throw error; }),
      page.goto(url).then(() => page.waitForFunction(() => typeof globalThis.designEdits === 'function')),
    ]);
    const state = () => page.evaluate(() => globalThis.designEdits());
    const edit = async (field, text) => { await field.fill(text); await field.dispatchEvent('change'); };
    const foot = page.getByTestId('rc-footing-editor');
    const coords = foot.locator('input[min="-500"]');
    for (const [index, axis] of ['ex', 'ey'].entries()) {
      await t.test('signed offset ' + axis, async () => {
        const field = coords.nth(index);
        const { footing, keys } = await state();
        const prior = footing[axis];
        for (const invalid of ['', '-501', '501']) {
          await edit(field, invalid);
          assert.deepEqual((await state()).keys, keys);
          assert.equal((await state()).footing[axis], prior);
          assert.equal(Number(await field.inputValue()), prior * 100);
          assert.notEqual(await field.inputValue(), '');
        }
        for (const n of [-500, 500, 0]) {
          await edit(field, String(n));
          assert.equal((await state()).footing[axis], n / 100);
        }
      });
    }
    await t.test('whole dowels within the permitted range', async () => {
      const field = foot.locator('input[min="4"][max="40"]');
      for (const invalid of ['4.5', '3', '41', '']) {
        await edit(field, invalid);
        assert.equal((await state()).footing.dowels.count, 8);
        assert.equal(await field.inputValue(), '8');
      }
      for (const count of [4, 40]) {
        await edit(field, String(count));
        assert.equal((await state()).footing.dowels.count, count);
      }
    });
    for (const group of ['main', 'top', 'dist']) {
      await t.test('stair ' + group + ' spacing', async () => {
        const field = page.getByTestId('rc-stair-edit-' + group).locator('input');
        for (const invalid of ['', '7.4', '45.1']) {
          await edit(field, invalid);
          assert.equal((await state()).stair[group].spacing, 0.2);
          assert.equal(await field.inputValue(), '20');
        }
        for (const n of [7.5, 45]) {
          await edit(field, String(n));
          assert.equal((await state()).stair[group].spacing, n / 100);
        }
      });
    }
  });
});

test('only explicit controls switch or adopt layouts and every layout accepts a founding depth', async t => {
  const script = `
import { mount } from 'svelte';
import Layouts from '/src/components/pro/rc-sheets/RcFootingLayouts.svelte';
import { rcSheetsData } from '/src/lib/store/rc-sheets.svelte.ts';
import { footingPreview } from '/src/lib/store/rc-sheets-footing-preview.svelte.ts';
footingPreview.compare = true;
const systems = ['auto','footings','strips','mat','piles'];
const layouts = systems.map(system => ({ system, rows: [], summary: { share: 0.3, concrete: 10, steel: 500, count: { footing: 4, strip: 0, mat: 0, cap: 0 }, failing: 0, needs: null } }));
globalThis.adoptedSystem = () => rcSheetsData().foundationSystem ?? null;
mount(Layouts, { target: document.body, props: { layouts, preview: 'auto', get adopted() { return globalThis.adoptedSystem(); } } });
`;
  await withComponent('test', script, async (page, url) => {
    const get = name => page.getByTestId('rc-foundation-' + name);
    const saved = () => page.evaluate(() => globalThis.adoptedSystem());
    await page.goto(url);
    await t.test('clicking non-control cells leaves the preview and adopted layout unchanged', async () => {
      for (const system of ['footings','strips','mat','piles']) {
        await get('layout-' + system).locator('td').nth(2).click();
        assert.equal(await get('view-auto').getAttribute('aria-pressed'), 'true');
        assert.equal(await saved(), null);
      }
    });
    await t.test('every chosen layout has depth, and only piles offer pile settings', async () => {
      for (const system of ['auto','footings','strips','mat','piles']) {
        await get('view-' + system).click();
        assert.equal(await get('view-' + system).getAttribute('aria-pressed'), 'true');
        assert.equal(await get('depth').count(), 1, system);
        assert.equal(await get('depth').isEnabled(), true);
        for (const field of ['piles', 'pile-diameter', 'pile-length', 'pile-layers'])
          assert.equal(await get(field).count(), system === 'piles' ? 1 : 0);
        assert.equal(await saved(), null);
      }
      await get('adopt-mat').click();
      assert.equal(await saved(), 'mat');
    });
  });
});
