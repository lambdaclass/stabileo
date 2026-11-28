import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withComponent } from './component-browser-fixture.mjs';

const fixture = `
import { mount } from 'svelte';
import Lines from '/src/components/pro/rc-sheets/RcPropertyLines.svelte';
import { historyStore, modelStore } from '/src/lib/store/index.ts';
import { designData, patchDesignData } from '/src/lib/store/design-data.ts';
const rows = [{ key: 'footing:1', name: 'C1', demand: { key: '1', name: 'C1', at: { x: 0, y: 0 } } }];
mount(Lines, { target: document.body, props: { rows } });
globalThis.actions = {
  external() { patchDesignData({ propertyLines: { maxY: true } }); },
  unrelated() { patchDesignData({ frameToleranceMm: 2 }); },
  undo() { historyStore.undo(); },
  reload() { modelStore.restore(modelStore.snapshot()); },
  saved() { return designData().propertyLines ?? {}; },
};
`;

test('unapplied property-line picks belong to their original project and saved sides', { skip: 'known wrong result: #2670' }, async t => {
  await withComponent('test', fixture, async (page, url) => {
    const action = name => page.evaluate(name => globalThis.actions[name](), name);
    const chip = page.getByTestId('rc-property-chip-minX');
    const apply = page.getByTestId('rc-property-apply');
    async function pick() {
      await page.goto(url);
      await chip.click();
      assert.equal(await apply.isVisible(), true);
    }
    await t.test('undoing an independent property-line edit discards the draft', async () => {
      await pick();
      await action('external');
      assert.equal(await apply.count(), 0);
      await action('undo');
      assert.deepEqual(await action('saved'), {});
      assert.equal(await chip.getAttribute('aria-pressed'), 'false');
      assert.equal(await apply.count(), 0);
    });
    await t.test('reopening a project with identical saved sides discards the draft', async () => {
      await pick();
      await action('reload');
      assert.equal(await chip.getAttribute('aria-pressed'), 'false');
      assert.equal(await apply.count(), 0);
    });
    await t.test('unrelated design edits preserve a pick until it is applied', async () => {
      await pick();
      await action('unrelated');
      await apply.click();
      assert.deepEqual(await action('saved'), { minX: true });
      assert.equal(await apply.count(), 0);
    });
  });
});
