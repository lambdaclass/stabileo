import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { LANDING_NAV } from './public-navigation-contract';

for (const lang of BUILD_PUBLIC_LOCALES) {
  for (const width of [1081, 1280, 1440]) {
    test(`@smoke site nav in ${lang} at ${width}px shows every link without overlap`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`/${lang}/blog/`);
      await expect(page.locator('#prerender')).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      const header = page.locator('nav.site-header');
      await expect(header.locator('.nav-links')).toBeVisible();
      await expect(header.locator('.nav-menu-cta')).toBeHidden();
      const actions = (await header.locator('.nav-actions').boundingBox())!;
      for (const [id] of LANDING_NAV) {
        const link = header.locator(`[data-nav="${id}"]`);
        await expect(link).toBeVisible();
        const box = (await link.boundingBox())!;
        expect(box.x + box.width, `${id} ends before the actions`).toBeLessThanOrEqual(actions.x);
      }
      const last = (await header.locator('.nav-actions > :visible').last().boundingBox())!;
      const inner = (await header.locator('.nav-inner').boundingBox())!;
      expect(last.x + last.width).toBeLessThanOrEqual(Math.min(width, inner.x + inner.width));
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  }
  test(`@smoke site nav in ${lang} at 1080px collapses into its menu`, async ({ page }) => {
    await page.setViewportSize({ width: 1080, height: 800 });
    await page.goto(`/${lang}/blog/`);
    await expect(page.locator('#prerender')).toHaveCount(0);
    const header = page.locator('nav.site-header');
    await expect(header.locator('.nav-toggle')).toBeVisible();
    await expect(header.locator('.nav-links')).toBeHidden();
    const actions = (await header.locator('.nav-actions').boundingBox())!;
    expect(actions.x + actions.width).toBeLessThanOrEqual(1080);
    await header.locator('.nav-toggle').click();
    for (const [id] of LANDING_NAV) {
      const box = (await header.locator(`[data-nav="${id}"]`).boundingBox())!;
      expect(box, id).not.toBeNull();
      expect(box.x + box.width).toBeLessThanOrEqual(1080);
    }
    await expect(header.locator('[data-nav="autoresearch"]')).toHaveAttribute('href', /\/research\/codes\/$/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

for (const path of ['/en/', '/en/blog/', '/nl/blog/']) {
  test(`@smoke ${path} never shows its site header twice while the page loads`, async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __maxSiteHeaders: number };
      w.__maxSiteHeaders = 0;
      new MutationObserver(() => {
        w.__maxSiteHeaders = Math.max(w.__maxSiteHeaders, document.querySelectorAll('nav.site-header').length);
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto(path);
    await expect(page.locator('#prerender')).toHaveCount(0);
    await expect(page.locator('nav.site-header')).toHaveCount(1);
    expect(await page.evaluate(() => (window as unknown as { __maxSiteHeaders: number }).__maxSiteHeaders)).toBe(1);
  });
}
