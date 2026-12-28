import { test, expect, type Page } from '@playwright/test';

const ORIGIN = 'https://stabileo.com';

async function openAsProduction(page: Page, baseURL: string, path: string): Promise<void> {
  await page.context().route(`${ORIGIN}/**`, async (route) => {
    const response = await route.fetch({ url: route.request().url().replace(ORIGIN, baseURL) });
    await route.fulfill({ response });
  });
  await page.addInitScript(() => {
    localStorage.setItem('stabileo-design-in-pro', '1');
    localStorage.setItem('stabileo-start-card', 'off');
  });
  await page.goto(`${ORIGIN}${path}`);
  await expect(page.getByTestId('pr-stage-model')).toBeVisible({ timeout: 45_000 });
}

test('@smoke on stabileo.com PRO offers no Design stage and no setting for it, even to a browser that had it on', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await ctx.newPage();
  await openAsProduction(page, baseURL!, '/app/pro');
  await expect(page.getByTestId('pr-stage-design')).toHaveCount(0);
  await page.getByTestId('pro-settings').click();
  await expect(page.getByTestId('cfg-live-calc')).toBeVisible();
  await expect(page.getByTestId('cfg-design-in-pro')).toHaveCount(0);
  await expect(page.getByTestId('cfg-design-limits')).toHaveCount(0);

  await page.goto(`${ORIGIN}/app/pro?example=rc-beam-flexure&proTab=design`);
  await expect(page.getByTestId('rc-sheets-panel')).toBeVisible({ timeout: 45_000 });
  await expect(page.getByTestId('toast-enable-design-link')).toHaveCount(0);
  await ctx.close();
});
