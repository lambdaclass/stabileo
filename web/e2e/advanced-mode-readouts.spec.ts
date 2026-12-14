import { test, expect, loadModel, type Page } from './fixtures';
import { openAdvancedFunction } from './advanced-panel';
import { openProAnalysis } from './pro-analysis';

/**
 * What a browser's page translator does to the DOM (Chrome's, Edge's, Safari's): every text
 * node it translates is taken out and a new one, wrapped in <font>, put in its place. The
 * framework keeps writing to the node it made, which is no longer on the page. Text inside
 * `translate="no"` is left alone, as the browsers do.
 */
async function translateLikeABrowser(page: Page): Promise<void> {
  await page.evaluate(() => {
    const kept = (n: Node) => !!(n.parentElement?.closest('[translate="no"], .notranslate'));
    const swap = (root: Node) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const found: Text[] = [];
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const p = n.parentElement;
        if (!p || p.closest('script, style, font') || !n.nodeValue?.trim() || kept(n)) continue;
        found.push(n as Text);
      }
      for (const n of found) {
        const outer = document.createElement('font');
        const inner = document.createElement('font');
        inner.textContent = n.nodeValue;
        outer.append(inner);
        n.replaceWith(outer);
      }
    };
    swap(document.body);
    new MutationObserver((records) => {
      for (const r of records) for (const added of r.addedNodes) {
        if (added.nodeType === Node.TEXT_NODE ? added.parentElement && !added.parentElement.closest('font') : !(added as Element).closest?.('font')) swap(added.nodeType === Node.TEXT_NODE ? added.parentElement! : added);
      }
    }).observe(document.body, { childList: true, subtree: true });
  });
}

async function boot(page: Page, example: string) {
  await page.addInitScript(() => localStorage.setItem('liveCalc', 'false'));
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
  await page.evaluate((ex) => window.__stabileoActions.loadExample(ex), example);
}

type Modes = { frequencies: number[] | null; periods: number[] | null; loadFactors: number[] | null; modeIndex: number; bucklingIndex: number; diagram: string };
const modes = (page: Page): Promise<Modes> => page.evaluate(() => window.__stabileo.eigenModes());

/** Every mode, forward with ▶ and back with ◀: the counter, the readout and the mode drawn are the same one. */
async function walk(page: Page, kind: 'modal' | 'buckling') {
  const m = await modes(page);
  const count = (kind === 'modal' ? m.frequencies : m.loadFactors)!.length;
  expect(count).toBeGreaterThan(2);
  const counter = page.getByTestId(`${kind}-mode-counter`);
  const readout = page.getByTestId(kind === 'modal' ? 'modal-mode-frequency' : 'buckling-mode-lambda');
  const order = [...Array(count).keys(), ...[...Array(count - 1).keys()].reverse()];
  for (let step = 0; step < order.length; step++) {
    const k = order[step];
    if (step > 0) await page.getByTestId(`${kind}-mode-${k > order[step - 1] ? 'next' : 'prev'}`).click();
    await expect(counter).toHaveText(`${k + 1}/${count}`);
    const now = await modes(page);
    expect(kind === 'modal' ? now.modeIndex : now.bucklingIndex).toBe(k);
    expect(now.diagram).toBe(kind === 'modal' ? 'modeShape' : 'bucklingMode');
    if (kind === 'modal') {
      await expect(readout).toContainText(`f = ${now.frequencies![k].toFixed(2)} Hz`);
      await expect(readout).toContainText(`T = ${now.periods![k].toFixed(3)} s`);
    } else {
      await expect(readout).toHaveText(`λ${k === 0 ? 'cr' : k + 1} = ${now.loadFactors![k].toFixed(3)}`);
    }
  }
}

test.describe('@smoke advanced mode readouts', () => {
  test('the editor is closed to page translators from its first paint, the landing is not', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).not.toHaveAttribute('translate', 'no');
    await page.goto('/app/basic?e2e=1');
    await expect(page.locator('html')).toHaveAttribute('translate', 'no');
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
    await expect(page.locator('html')).toHaveAttribute('translate', 'no');
  });

  for (const example of ['portal-frame', '3d-portal-frame']) {
    for (const kind of ['buckling', 'modal'] as const) {
      test(`${example}: ${kind === 'modal' ? 'Dynamic' : 'Pcr'} under a page translator, every mode`, async ({ page }) => {
        await boot(page, example);
        await openAdvancedFunction(page, kind);
        await expect(page.getByTestId(`${kind}-mode-counter`)).toHaveText(/^1\/\d+$/);
        await translateLikeABrowser(page);
        await walk(page, kind);
      });
    }
  }

  test('Pcr: a row of the factors table is the mode the counter and λ show', async ({ page }) => {
    await boot(page, 'portal-frame');
    await openAdvancedFunction(page, 'buckling');
    await translateLikeABrowser(page);
    const table = page.getByTestId('buckling-factors');
    await table.locator('summary').click();
    const factors = (await modes(page)).loadFactors!;
    await table.getByRole('button', { name: '3', exact: true }).click();
    await expect(page.getByTestId('buckling-mode-counter')).toHaveText(`3/${factors.length}`);
    await expect(page.getByTestId('buckling-mode-lambda')).toHaveText(`λ3 = ${factors[2].toFixed(3)}`);
    await expect(table.getByRole('button', { name: '3', exact: true })).toHaveAttribute('aria-pressed', 'true');
    expect((await modes(page)).bucklingIndex).toBe(2);
  });

  test('PRO: a mode picked in a table another analysis displaced is the mode drawn', async ({ pro: page }) => {
    await loadModel(page, '3d-portal-frame');
    await openProAnalysis(page, 'modal');
    await page.getByTestId('adv-run-modal').click();
    await expect(page.getByTestId('adv-modal-row-2')).toBeVisible({ timeout: 30_000 });
    const shown = await page.locator('[data-testid^="adv-modal-row-"] td:nth-child(2)').allTextContents();
    await openProAnalysis(page, 'buckling');
    await page.getByTestId('adv-run-buckling').click();
    await expect(page.getByTestId('adv-buckling-row-1')).toBeVisible({ timeout: 30_000 });
    expect((await modes(page)).frequencies, 'running Pcr takes the modes out of the view').toBeNull();

    await openProAnalysis(page, 'modal');
    await page.getByTestId('adv-modal-row-2').getByRole('button').click();
    const now = await modes(page);
    expect(now.diagram).toBe('modeShape');
    expect(now.modeIndex).toBe(2);
    expect(now.frequencies!.map((f) => f.toFixed(2))).toEqual(shown.map((t) => Number(t).toFixed(2)));

    await openProAnalysis(page, 'buckling');
    await page.getByTestId('adv-buckling-row-1').click();
    const back = await modes(page);
    expect(back.diagram).toBe('bucklingMode');
    expect(back.bucklingIndex).toBe(1);
    expect(back.loadFactors).not.toBeNull();
  });
});
