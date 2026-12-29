import type { Page } from '@playwright/test';
import { answerWith, apply, ask, openAi, tool } from './ai-chat';
import { BUILD_FEATURES } from './build-features';
import { test, expect } from './fixtures';

const COLUMNS = [[0, 0], [0, 1], [1, 0], [1, 1]];
const BEAMS = [{ from: [0, 0], to: [1, 0] }, { from: [0, 1], to: [1, 1] }, { from: [0, 0], to: [0, 1] }, { from: [1, 0], to: [1, 1] }];
const OFFICE = {
  axes_x: [0, 5], axes_y: [0, 5],
  levels: [{ name: 'PB', elevation: 0 }, ...[3, 6].map((elevation, k) => ({ name: `P${k + 1}`, elevation, columns: COLUMNS, beams: BEAMS, slabs: [[0, 0]] }))],
  column_section: { b: 0.3, h: 0.3 }, beam_section: { b: 0.2, h: 0.45 }, slab_thickness: 0.15, dead_load: 1.5, live_load: 2.5, interpretation: 'A two-storey office.',
};

/** The office on the canvas, calculated and reviewed, with its reinforcement sheets open. */
async function reviewed(page: Page) {
  await answerWith(page, [tool('create_building', OFFICE)]);
  await openAi(page);
  await ask(page, 'A two-storey concrete office on a 5 m bay');
  await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 40_000 });
  await apply(page);
  await page.getByTestId('ai-review-now').click();
  await expect(page.getByTestId('ai-senior-review')).toHaveCount(1, { timeout: 45_000 });
  await expect(page.getByTestId('ai-flow-run')).toHaveCount(0, { timeout: 45_000 });
  await expect(page.getByTestId('ai-senior-review')).toContainText('CIRSOC 201-2025');
  await expect(page.getByTestId('senior-outdated')).toHaveCount(0);
  await sheets(page);
}

const sheets = async (page: Page) => {
  await page.evaluate(() => window.__stabileoActions.openProTab('rcSheets'));
  await expect(page.getByTestId('rc-open-vertical')).toBeVisible();
};
/** Changes the code in the sheets and goes back to the assistant. */
const underCode = async (page: Page, code: string) => {
  await sheets(page);
  await page.getByTestId('rc-code-select').selectOption(code);
  await expect(page.getByTestId('rc-open-vertical')).toBeEnabled();
  await page.getByTestId('ai-open').click();
  await expect(page.getByTestId('ai-senior-review')).toBeVisible();
};

const factorsOf = (page: Page) => page.evaluate(() => JSON.stringify((JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { combinations: unknown } }).snapshot.combinations));
/** Changes the first factor of the first combination in Loads. */
async function raisedFactor(page: Page) {
  const factors = () => factorsOf(page), before = await factors();
  await page.evaluate(() => window.__stabileoActions.openProTab('loads'));
  await page.getByTestId('load-tab-combos').click();
  const row = page.getByTestId('combo-row').first();
  await row.getByTestId('combo-toggle').click();
  const factor = row.locator('[data-testid^="combo-factor-"]').first();
  await factor.fill('1.9');
  await factor.press('Tab');
  await expect.poll(factors).not.toBe(before);
  return { factors, before };
}

if (BUILD_FEATURES.proRcSheets) {
  test.describe('@smoke What was made before a change says so', () => {
    test.use({ appLocale: 'es' });

    test('the review of a building is out of date under another concrete code, and holds again under its own', async ({ pro: page }) => {
      await reviewed(page);
      await underCode(page, 'aci318-19');
      await expect(page.getByTestId('senior-outdated')).toBeVisible();
      await expect(page.getByTestId('ai-review-now')).toBeVisible();
      await underCode(page, 'cirsoc201-2025');
      await expect(page.getByTestId('senior-outdated')).toHaveCount(0);
    });

    test('a workbook exported before the factors of a combination changed no longer matches the model, and matches it again once that is undone', async ({ pro: page }) => {
      await reviewed(page);
      const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('rc-export-workbook').click()]);
      expect(file.suggestedFilename()).toMatch(/\.xlsx$/);
      await expect(page.getByTestId('rc-exports-outdated')).toHaveCount(0);

      const { factors, before } = await raisedFactor(page);
      await page.evaluate(() => window.__stabileoActions.openProTab('rcSheets'));
      await expect(page.getByTestId('rc-exports-outdated')).toBeVisible();

      await page.keyboard.press('ControlOrMeta+z');
      await expect.poll(factors).toBe(before);
      await expect(page.getByTestId('rc-exports-outdated')).toHaveCount(0);
    });
  });

  test.describe('@slow What was made before a change says so, wherever the project goes', () => {
    test.use({ appLocale: 'es' });

    test('through an undo, another project and a reload', async ({ pro: page }) => {
      test.setTimeout(180_000);
      await reviewed(page);
      const exported = page.waitForEvent('download');
      await page.getByTestId('rc-export-workbook').click();
      await exported;
      const outdated = page.getByTestId('rc-exports-outdated');
      const assistant = async () => { await page.getByTestId('ai-open').click(); await expect(page.getByTestId('ai-build')).toBeVisible(); };

      const { factors, before } = await raisedFactor(page);
      await assistant();
      await expect(page.getByTestId('senior-outdated')).toBeVisible();
      await page.locator('body').press('ControlOrMeta+z');
      await expect.poll(factors).toBe(before);
      await expect(page.getByTestId('senior-outdated')).toHaveCount(0);
      await page.evaluate(() => window.__stabileoActions.openProTab('rcSheets'));
      await expect(outdated).toHaveCount(0);
      await assistant();
      await expect(page.getByTestId('senior-outdated')).toHaveCount(0);

      const tab = async (n: number) => { await page.getByTestId('tab-switcher').click(); await page.getByTestId('tab-switcher-tab').nth(n).click(); };
      await page.getByTestId('tab-switcher').click();
      await page.getByTestId('tab-switcher-new').click();
      await expect.poll(() => page.evaluate(() => window.__stabileo.nodeCount())).toBe(0);
      await expect(page.getByTestId('ai-senior-review')).toHaveCount(0);
      await page.evaluate(() => window.__stabileoActions.openProTab('rcSheets'));
      await expect(page.getByTestId('rc-sheets-panel')).toBeVisible();
      await expect(outdated).toHaveCount(0);
      await tab(0);
      await expect.poll(() => page.evaluate(() => window.__stabileo.nodeCount())).toBeGreaterThan(0);
      await expect(outdated).toHaveCount(0);
      await assistant();
      await expect(page.getByTestId('ai-senior-review')).toBeVisible();
      await expect(page.getByTestId('senior-outdated')).toHaveCount(0);

      const reload = async () => {
        await page.evaluate(() => window.__stabileoActions.autosaveNow());
        await page.reload();
        await page.waitForFunction(() => !!(window as { __stabileoActions?: unknown }).__stabileoActions, null, { timeout: 40_000 });
        const banner = page.getByTestId('autosave-prompt');
        if (await banner.isVisible({ timeout: 10_000 }).catch(() => false)) await banner.locator('button.restore').click();
        await expect.poll(() => page.evaluate(() => window.__stabileo.nodeCount()), { timeout: 15_000 }).toBeGreaterThan(0);
        await page.evaluate(() => window.__stabileoActions.openProTab('rcSheets'));
        await expect(page.getByTestId('rc-sheets-panel')).toBeVisible();
      };
      await reload();
      await expect(outdated).toHaveCount(0);
      await page.getByTestId('rc-code-select').selectOption('aci318-19');
      await expect(outdated).toBeVisible();
      await reload();
      await expect(outdated).toBeVisible();
      await assistant();
      await expect(page.getByTestId('ai-senior-review')).toHaveCount(0);
    });
  });
}
