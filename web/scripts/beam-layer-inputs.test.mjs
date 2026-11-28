import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withComponent } from './component-browser-fixture.mjs';

const fixture = `
import { mount } from 'svelte';
import Editor from '/src/components/pro/rc-sheets/RcRowEditor.svelte';
import { rcSheetsData } from '/src/lib/store/rc-sheets.svelte.ts';
const key = 'beam:1:0';
const proposed = { top: [{ count: 2, dia: 16 }], bottom: [{ count: 3, dia: 12 }], stirrups: { dia: 8, legs: 2, spacing: 0.15 } };
globalThis.savedLayer = () => rcSheetsData().adopted?.[key] ?? null;
mount(Editor, { target: document.body, props: {
  get row() {
    const saved = globalThis.savedLayer();
    return { family: 'beam', key, proposed, adopted: saved ?? proposed, isAdopted: !!saved };
  }
} });
`;

test('second longitudinal layers accept a diameter only when bars exist', { skip: 'known wrong result: #2670' }, async t => {
  await withComponent('test', fixture, async (page, url) => {
    for (const [i, face, first] of [[0, 'bottom', { count: 3, dia: 12 }], [1, 'top', { count: 2, dia: 16 }]]) {
      await t.test(face, async () => {
        await page.goto(url);
        const group = page.getByTestId('rc-editor').locator('fieldset').nth(i);
        const diameter = group.locator('select').nth(1);
        const count = group.locator('input').nth(1);
        const saved = () => page.evaluate(() => globalThis.savedLayer());
        await diameter.waitFor();
        assert.equal(await group.locator('select').first().isEnabled(), true);
        assert.equal(await diameter.isDisabled(), true);
        await diameter.evaluate(el => { el.value = '20'; el.dispatchEvent(new Event('change', { bubbles: true })); });
        assert.equal(await saved(), null);
        await count.fill('2');
        await count.dispatchEvent('change');
        assert.equal(await diameter.isEnabled(), true);
        await diameter.selectOption('20');
        assert.deepEqual((await saved())[face], [first, { count: 2, dia: 20 }]);
        await count.fill('0');
        await count.dispatchEvent('change');
        assert.deepEqual((await saved())[face], [first]);
        assert.equal(await diameter.isDisabled(), true);
      });
    }
  });
});
