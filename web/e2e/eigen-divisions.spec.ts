import { test, expect, loadModel, type Page } from './fixtures';
import { openAdvancedFunction } from './advanced-panel';
import { openProAnalysis } from './pro-analysis';

/**
 * Elements per member for the analyses that look for modes: 4 recommended, 1 allowed, and every
 * result on screen calculated with the number the picker shows.
 */
test.use({ viewport: { width: 1280, height: 800 } });

type Modes = { frequencies: number[] | null; loadFactors: number[] | null; modeIndex: number; bucklingIndex: number };
const modes = (page: Page): Promise<Modes> => page.evaluate(() => window.__stabileo.eigenModes());

async function boot(page: Page, example: string) {
  await page.addInitScript(() => localStorage.setItem('liveCalc', 'false'));
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
  await page.evaluate((ex) => window.__stabileoActions.loadExample(ex), example);
}

const pressed = (page: Page, n: number) => expect(page.getByTestId(`eigen-divisions-${n}`)).toHaveAttribute('aria-pressed', 'true');
const rows = (page: Page, kind: 'modal' | 'buckling') => page.locator(`[data-testid^="adv-${kind}-row-"]`)
  .evaluateAll((rs) => rs.map((r) => Number(r.querySelectorAll('td')[1]!.textContent)));

test.describe('@smoke elements per member for modes', () => {
  test('Basic Dynamic re-runs on a change, and the readout is the new run\'s', async ({ page }) => {
    await boot(page, 'portal-frame');
    await openAdvancedFunction(page, 'modal');
    await pressed(page, 4);
    await expect(page.getByTestId('modal-mode-counter')).toHaveText(/^1\/\d+$/);
    const four = (await modes(page)).frequencies!;

    await page.getByTestId('eigen-divisions-1').click();
    await pressed(page, 1);
    await expect(page.getByTestId('eigen-divisions-warning')).toBeVisible();
    await expect.poll(async () => (await modes(page)).frequencies?.[2]).not.toBe(four[2]);
    const one = (await modes(page)).frequencies!;
    expect(one[2]! / four[2]! - 1, 'one element per member overestimates the third frequency').toBeGreaterThan(0.4);
    await page.getByTestId('modal-mode-next').click();
    await page.getByTestId('modal-mode-next').click();
    await expect(page.getByTestId('modal-mode-frequency')).toContainText(`f = ${one[2]!.toFixed(2)} Hz`);

    await page.getByTestId('eigen-divisions-4').click();
    await expect.poll(async () => (await modes(page)).frequencies?.[2]).toBeCloseTo(four[2]!, 9);
  });

  test('Basic 3D Pcr shows the picker and re-runs on a change', async ({ page }) => {
    await boot(page, '3d-portal-frame');
    await openAdvancedFunction(page, 'buckling');
    await pressed(page, 4);
    await expect(page.getByTestId('buckling-mode-counter')).toHaveText(/^1\/\d+$/);
    const four = (await modes(page)).loadFactors!;
    await page.getByTestId('eigen-divisions-1').click();
    await expect.poll(async () => (await modes(page)).loadFactors?.[2]).not.toBe(four[2]);
    const one = (await modes(page)).loadFactors!;
    expect(one[2]! / four[2]! - 1).toBeGreaterThan(0.2);
    await expect(page.getByTestId('buckling-mode-lambda')).toHaveText(`λcr = ${one[0]!.toFixed(3)}`);
  });

  test('PRO: one setting for every eigen analysis of the project, and a change retires their results', async ({ pro: page }) => {
    await loadModel(page, '3d-portal-frame');
    await openProAnalysis(page, 'modal');
    await pressed(page, 4);
    await page.getByTestId('adv-run-modal').click();
    await expect(page.getByTestId('adv-modal-row-2')).toBeVisible({ timeout: 30_000 });
    const four = await rows(page, 'modal');

    await page.getByTestId('eigen-divisions-1').click();
    await pressed(page, 1);
    await expect(page.locator('[data-testid^="adv-modal-row-"]'), 'modes of 4 elements are not shown under 1').toHaveCount(0);
    await page.getByTestId('adv-run-modal').click();
    await expect(page.getByTestId('adv-modal-row-2')).toBeVisible({ timeout: 30_000 });
    const one = await rows(page, 'modal');
    expect(one[2]! / four[2]! - 1, 'one element per member overestimates the third frequency').toBeGreaterThan(0.1);

    await openProAnalysis(page, 'buckling');
    await pressed(page, 1);
    await page.getByTestId('adv-run-buckling').click();
    await expect(page.getByTestId('adv-buckling-row-3')).toBeVisible({ timeout: 30_000 });
    const wholeBuckling = await rows(page, 'buckling');
    await page.getByTestId('eigen-divisions-4').click();
    await expect(page.locator('[data-testid^="adv-buckling-row-"]')).toHaveCount(0);
    await page.getByTestId('adv-run-buckling').click();
    await expect(page.getByTestId('adv-buckling-row-3')).toBeVisible({ timeout: 30_000 });
    expect(wholeBuckling[2]! / (await rows(page, 'buckling'))[2]! - 1).toBeGreaterThan(0.2);
  });
});
