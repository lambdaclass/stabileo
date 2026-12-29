import { expect, test, type Page } from '@playwright/test';
import { offerCopy } from '../src/lib/offer/i18n';
import { BUILD_FEATURES } from './build-features';
import { BUILD_PUBLIC_LOCALES } from './build-locales';

const heading = (page: Page, id: string) => page.locator(`#app #${id}`);

async function expectArrived(page: Page, id: string) {
  await expect(heading(page, id)).toBeInViewport({ ratio: 0.9 });
  await expect(heading(page, id)).toBeFocused();
  const covered = await heading(page, id).evaluate((el) => {
    const { left, top, height } = el.getBoundingClientRect();
    return document.elementFromPoint(left + 5, top + height - 5)?.closest(`#${el.id}`) === null;
  });
  expect(covered).toBe(false);
}

async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('#prerender')).toHaveCount(0);
  await expect(page.locator('#app [data-testid="offer"]')).toBeVisible();
}

test.describe('@smoke the prices page', () => {
  for (const width of [320, 390, 768, 1440]) {
    test(`the paid cells lead to the prices and back at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      const requests: string[] = [];
      page.on('request', (request) => requests.push(request.url()));
      await open(page, '/es/prices/');
      for (const link of await page.locator('#app .model-table td.is-paid a').all()) {
        await link.click();
        await expect(page).toHaveURL(/\/es\/prices\/#offer-title$/);
        await expectArrived(page, 'offer-title');
        await page.locator('#app a[href="#pricing-title"]').click();
        await expectArrived(page, 'pricing-title');
      }
      await page.locator('#app [data-testid="see-offer"]').press('Enter');
      await expectArrived(page, 'offer-title');
      expect(await page.locator('#app .landing').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      expect(requests.filter((url) => /paddle|openrouter/i.test(url))).toEqual([]);
      const asked = requests.filter((url) => url.includes('/api/v1/billing')).map((url) => new URL(url).pathname);
      expect(asked).toEqual(BUILD_FEATURES.billing ? ['/api/v1/billing/config'] : []);
    });
  }

  test('an address with the fragment opens on the prices, also after reloading, going back and changing language', async ({ page }) => {
    await open(page, '/es/prices/#offer-title');
    await expectArrived(page, 'offer-title');
    await page.reload();
    await expect(page.locator('#prerender')).toHaveCount(0);
    await expectArrived(page, 'offer-title');
    await page.locator('#app [data-testid="offer"] a[href="/es/refunds/"]').click();
    await expect(page.locator('#app article.standing')).toBeVisible();
    await page.goBack();
    await expectArrived(page, 'offer-title');
    await open(page, '/en/prices/#offer-title');
    await expectArrived(page, 'offer-title');
  });

  test('every language states the plan by its name, with no scroll sideways at 320px', async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width: 320, height: 800 });
    for (const locale of BUILD_PUBLIC_LOCALES) {
      await open(page, `/${locale}/prices/`);
      const offer = page.locator('#app [data-testid="offer"]');
      await expect(offer.locator('h3').first()).toHaveText('Stabileo+');
      await expect(offer).toContainText(offerCopy[locale].free);
      const help = page.locator('#app [data-testid="help"]');
      await expect(help.locator('a')).toHaveCount(2);
      await expect(help).not.toContainText(/[[\]|]/);
      expect(await page.locator('#app .landing').evaluate((el) => el.scrollWidth - el.clientWidth), locale).toBeLessThanOrEqual(1);
    }
  });

  test('is whole without JavaScript', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto('/en/prices/');
    await expect(page.getByTestId('offer')).toContainText('Stabileo+');
    await expect(page.locator('.model-table td.is-paid a')).toHaveCount(2);
    await context.close();
  });
});
