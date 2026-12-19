/**
 * The PRO example library: shelves, search, variants, and the loads chosen on the card before the
 * example opens; the generators' curved shells as cards of their own.
 */
import { test, expect, ribbonCmd } from './fixtures';

async function openLibrary(page: import('@playwright/test').Page) {
  await page.getByTestId('pr-project').click();
  await page.getByTestId('tb-file').click();
  await page.getByTestId('tb-open-example').click();
  await expect(page.getByTestId('pro-library')).toBeVisible();
}

test.describe('@smoke PRO example library', () => {
  test('opens on the featured, finds by any word, and files a card on every shelf it belongs to', async ({ pro: page }) => {
    await openLibrary(page);
    const gallery = page.getByTestId('pp-gallery');
    await expect(gallery.locator('[data-example="pro-simple-shed"]')).toBeVisible();
    await expect(gallery.locator('[data-example="pipe-rack"]')).toHaveCount(0);

    await page.getByTestId('pl-search').fill('Janssen');
    await expect(gallery.locator('.pg-card')).toHaveCount(1);
    await expect(gallery.locator('[data-example="pro-steel-silo"]')).toBeVisible();
    await page.getByTestId('pl-search').fill('zzzz');
    await expect(page.getByTestId('pl-none')).toBeVisible();

    await page.getByTestId('pl-shelf-tq').click();
    await expect(gallery.locator('[data-card="silo"]')).toBeVisible();
    await page.getByTestId('pl-shelf-ind').click();
    await expect(gallery.locator('[data-card="silo"]'), 'a silo is storage too').toBeVisible();

    await page.getByTestId('pl-shelf-tq').click();
    const tank = gallery.locator('[data-card="elevated-tank"]');
    await expect(tank).toHaveAttribute('data-example', 'pro-elevated-tank');
    await page.getByTestId('pl-var-pro-intze-tower').click();
    await expect(tank).toHaveAttribute('data-example', 'pro-intze-tower');
  });

  test('a tank opens with its contents as a case of its own, or empty when the box is cleared', async ({ pro: page }) => {
    await openLibrary(page);
    await page.getByTestId('pl-shelf-tq').click();
    await page.getByTestId('pl-gen-pro-tank-rc').uncheck();
    await page.locator('[data-example="pro-tank-rc"] .pp-ex').click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.quadIds().length), { timeout: 60_000 }).toBeGreaterThan(400);
    expect(await page.evaluate(() => window.__stabileo.loadCases().map((c) => c.type))).not.toContain('F');

    await openLibrary(page);
    await page.getByTestId('pl-shelf-tq').click();
    await page.locator('[data-example="pro-tank-rc"] .pp-ex').click();
    await page.getByTestId('pp-example-confirm').getByRole('button', { name: 'Load' }).click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.loadCases().map((c) => c.type)), { timeout: 60_000 }).toContain('F');
  });

  test('the generators list the curved shells, each with its drawing and its form', async ({ pro: page }) => {
    await page.getByTestId('pr-stage-model').click();
    await ribbonCmd(page, 'generators');
    await page.getByTestId('gen-card-elevatedTank').click();
    await expect(page.getByTestId('gen-current')).toHaveText('Elevated tank');
    await expect(page.getByTestId('sf-summary')).toContainText('supports');
    await page.getByTestId('gen-back').click();
    await page.getByTestId('gen-card-umbrella').click();
    await expect(page.getByTestId('sf-summary')).toContainText('members');
  });
});
