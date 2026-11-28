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
