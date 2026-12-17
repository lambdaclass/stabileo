import { test, expect, loadModel } from './fixtures';
import type { Page } from '@playwright/test';

async function openLoads(page: Page) {
  await page.getByTestId('pr-stage-model').click();
  await page.getByTestId('pr-cmd-loads').click();
}

test.describe('@smoke explanations behind the info mark', () => {
  test('on a desktop: hover shows it, a click keeps it, Escape and a click elsewhere put it away', async ({ pro: page }) => {
    await loadModel(page, 'rc-qa-diagnostic');
    await openLoads(page);
    const mark = page.locator('.pro-autogen-bar [data-info-tip]');
    await expect(mark).toBeVisible();
    await expect(page.getByRole('tooltip')).toHaveCount(0);

    await mark.hover();
    await expect(page.getByRole('tooltip')).toContainText(/generate|code/i);
    await page.mouse.move(5, 5);
    await expect(page.getByRole('tooltip')).toHaveCount(0);

    await mark.click();
    await page.mouse.move(5, 5);
    await expect(page.getByRole('tooltip')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('tooltip')).toHaveCount(0);

    await mark.click();
    await page.getByTestId('lc-show-all').click();
    await expect(page.getByRole('tooltip')).toHaveCount(0);
  });

  test('over a dialog, the first Escape closes the tip and the second the dialog', async ({ pro: page }) => {
    await openLoads(page);
    await page.getByTestId('pro-auto-loads-btn').click();
    const dialog = page.getByRole('dialog').filter({ has: page.getByTestId('al-preview-btn') });
    await expect(dialog).toBeVisible();
    await dialog.getByText('Regulations', { exact: true }).click();
    await dialog.locator('[data-info-tip]').first().click();
    await expect(page.getByRole('tooltip')).toBeVisible();
    await dialog.locator('select').first().focus();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('tooltip')).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  test('on a phone: a tap opens it inside the screen, one at a time, and a tap elsewhere closes it', async ({ pro: page }) => {
    await page.setViewportSize({ width: 360, height: 760 });
    await page.evaluate(() => window.__stabileoActions.openProTab('nodes'));
    await loadModel(page, 'rc-qa-diagnostic');
    await page.getByTestId('pmt-stage-model').click();
    await page.evaluate(() => window.__stabileoActions.openProTab('loads'));
    const back = page.locator('.pm-return');
    if (await back.count()) await back.click();

    const marks = page.locator('[data-info-tip]');
    await marks.first().click();
    const tip = page.getByRole('tooltip');
    await expect(tip).toBeVisible();
    const box = (await tip.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(360);

    await marks.nth(1).click();
    await expect(tip).toHaveCount(1);

    await page.mouse.click(20, 200);
    await expect(tip).toHaveCount(0);
  });
});
