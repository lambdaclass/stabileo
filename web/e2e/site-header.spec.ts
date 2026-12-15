import { test, expect } from '@playwright/test';
import { BUILD_FEATURES, TOOLS_SKIP_REASON } from './build-features';
import { LANDING_NAV } from './public-navigation-contract';
import { EXPERIMENTS } from '../src/components/research/experiments';

/**
 * Every public page carries the same header (components/site/SiteHeader.svelte): the same items
 * in the same order, with the page's own section marked current.
 *
 *   npx playwright test --grep "@smoke site header"
 */
const ITEMS = LANDING_NAV.map(([id]) => id);
const PAGES: Array<[string, string | null]> = [
  ['/en/', 'basic'],
  ['/en/prices/', 'pricing'],
  ['/en/blog/', 'blog'],
  ['/en/blog/the-determinism-boundary/', 'blog'],
  ['/en/cirsoc/', null],
  ['/en/changelog/', 'blog'],
  ['/en/paper/', 'research'],
  ['/en/research/', 'research'],
  ['/en/autoresearch/', 'autoresearch'],
  ['/es/autoresearch/', 'autoresearch'],
  ['/en/tools/', 'tools'],
  ...(BUILD_FEATURES.tools ? [] : [['/en/examples/', 'examples'] as [string, string]]),
  ['/en/tools/beam-frame/', 'tools'],
  ...EXPERIMENTS.map(({ path }): [string, string] => [`/en${path}/`, 'research']),
];

test.describe('@smoke site header', () => {
  for (const [path, current] of PAGES) {
    test(`${path} has the shared header${current ? `, ${current} current` : ''}`, async ({ page }) => {
      test.skip(path === '/en/tools/beam-frame/' && !BUILD_FEATURES.tools, TOOLS_SKIP_REASON);
      await page.goto(path);
      const header = page.locator('nav.site-header');
      await expect(header).toHaveCount(1);
      const items = await header.locator('[data-nav]').evaluateAll((els) => els.map((e) => e.getAttribute('data-nav')));
      expect(items).toEqual(ITEMS);
      const marked = await header.locator('[aria-current="page"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-nav')));
      expect(marked).toEqual(current ? [current] : []);
      await expect(page.locator('nav.nav')).toHaveCount(1);
    });
  }
});

// At 1080px and below the nav collapses into its menu; from 1081px the links show (site-nav-width.spec.ts).
for (const locale of ['en', 'es', 'pt']) {
  for (const width of [1000, 1080]) {
    test(`@smoke site header bounds ${locale} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/${locale}/research/`);
      const header = page.locator('.site-header');
      const toggle = header.locator('.nav-toggle');
      await expect(toggle).toBeVisible();
      await expect(header.locator('.nav-links')).toBeHidden();
      const brand = (await header.locator('.nav-brand').boundingBox())!;
      const actions = (await header.locator('.nav-actions').boundingBox())!;
      expect(brand.x + brand.width).toBeLessThanOrEqual(actions.x);
      expect(actions.x + actions.width).toBeLessThanOrEqual(width);
      await toggle.click();
      const links = header.locator('[data-nav]');
      let bottom = actions.y + actions.height;
      for (const link of await links.all()) {
        await expect(link).toBeVisible();
        const box = (await link.boundingBox())!;
        expect(box.y).toBeGreaterThanOrEqual(bottom);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        await link.click({ trial: true });
        bottom = box.y + box.height;
      }
      await header.locator('[data-nav="blog"]').click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/blog/`));
    });
  }
}
