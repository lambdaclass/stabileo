import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { LANDING_NAV } from './public-navigation-contract';

// The site nav shows its links whenever they fit (from 1081px), and never overlaps or overflows.
for (const lang of BUILD_PUBLIC_LOCALES) {
  for (const width of [1081, 1280, 1440]) {
    test(`@smoke site nav in ${lang} at ${width}px shows every link without overlap`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`/${lang}/blog/`);
      await expect(page.locator('#prerender')).toHaveCount(0);
      const links = page.locator('nav.site-header .nav-links');
      const actions = page.locator('nav.site-header .nav-actions');
      await expect(links).toBeVisible();
      for (const [id] of LANDING_NAV) await expect(page.locator(`nav.site-header [data-nav="${id}"]`)).toBeVisible();
      await expect(page.locator('nav.site-header .nav-menu-cta')).toBeHidden();
      const [l, a] = [await links.boundingBox(), await actions.boundingBox()];
      expect(l && a && l.x + l.width <= a.x).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  }
  test(`@smoke site nav in ${lang} at 1080px collapses into its menu`, async ({ page }) => {
    await page.setViewportSize({ width: 1080, height: 800 });
    await page.goto(`/${lang}/blog/`);
    await expect(page.locator('#prerender')).toHaveCount(0);
    await expect(page.locator('nav.site-header .nav-toggle')).toBeVisible();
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
