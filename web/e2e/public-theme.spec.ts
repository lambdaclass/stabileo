import { test, expect, type Page } from '@playwright/test';

const html = (page: Page) => page.locator('html');
const siteToggle = (page: Page) => page.locator('#app .site-header').getByTestId('theme-toggle');
const stored = (page: Page) => page.evaluate(() => localStorage.getItem('stabileo-theme'));

test.describe('@smoke one theme for the site and the editor', () => {
  test.describe('with a light system', () => {
    test.use({ colorScheme: 'light' });

    test('follows the system until the user picks, from the first paint', async ({ page }) => {
      await page.goto('/en/');
      await expect(html(page)).toHaveAttribute('data-theme', 'light');
      expect(await stored(page)).toBeNull();
      await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#f4f7fa');

      const bare = await page.context().newPage();
      await bare.route(/\.js(\?|$)/, (route) => route.abort());
      await bare.goto('/en/blog/');
      await expect(html(bare), 'the boot script picks the theme before any module runs').toHaveAttribute('data-theme', 'light');
      await bare.close();

      await siteToggle(page).click();
      await expect(html(page)).not.toHaveAttribute('data-theme');
      expect(await stored(page)).toBe('dark');
      await page.reload();
      await expect(html(page)).not.toHaveAttribute('data-theme');
    });
  });

  test.describe('with a dark system', () => {
    test.use({ colorScheme: 'dark' });

    test('the site header switches the site, and the editor opens in the same theme; the editor switches it back for the site', async ({ page }) => {
      await page.goto('/en/');
      await expect(html(page)).not.toHaveAttribute('data-theme');
      const toggle = siteToggle(page);
      await expect(toggle).toHaveAttribute('aria-pressed', 'false');
      await toggle.click();
      await expect(html(page)).toHaveAttribute('data-theme', 'light');
      await expect(toggle).toHaveAttribute('aria-pressed', 'true');
      expect(await page.locator('.landing').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(246, 248, 250)');

      await page.goto('/app/basic?e2e=1');
      await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 45_000 });
      await expect(html(page)).toHaveAttribute('data-theme', 'light');
      await page.getByTestId('theme-toggle').click();
      await expect(html(page)).toHaveAttribute('data-theme', 'dark');

      await page.getByTestId('tb-home').click();
      const header = page.locator('#app .site-header');
      await expect(header).toBeVisible();
      await expect(html(page)).not.toHaveAttribute('data-theme');
      await expect(header.getByTestId('theme-toggle')).toHaveAttribute('aria-pressed', 'false');
    });

    test('the prerendered pages carry the site dark default, so the boot script only has to switch to light', async ({ request }) => {
      for (const path of ['/en/', '/es/blog/', '/en/research/']) {
        const html = await (await request.get(path)).text();
        expect(html, path).toMatch(/<html lang="\w+">/);
        expect(html, path).toContain('name="theme-color" content="#0c1620"');
      }
    });

    test('a choice made in one tab reaches the others', async ({ page, context }) => {
      await page.goto('/en/blog/');
      const other = await context.newPage();
      await other.goto('/en/research/');
      await expect(html(other)).not.toHaveAttribute('data-theme');
      await siteToggle(page).click();
      await expect(html(other)).toHaveAttribute('data-theme', 'light');
      await siteToggle(other).click();
      await expect(html(page)).not.toHaveAttribute('data-theme');
    });

    test('a 3D viewer on a public page follows the theme while it is open', async ({ page }) => {
      await page.goto('/en/research/benchmarks/macneal-harder-1985/');
      const canvas = page.locator('.sfv-canvas canvas').first();
      await expect(canvas).toBeVisible({ timeout: 30_000 });
      const corner = async () => {
        const png = (await canvas.screenshot()).toString('base64');
        return page.evaluate(async (b64) => {
          const img = new Image();
          img.src = `data:image/png;base64,${b64}`;
          await img.decode();
          const c = document.createElement('canvas');
          [c.width, c.height] = [img.width, img.height];
          const ctx = c.getContext('2d')!;
          ctx.drawImage(img, 0, 0);
          const [r, g, b] = ctx.getImageData(img.width - 6, 6, 1, 1).data;
          return (r + g + b) / 3;
        }, png);
      };
      await expect.poll(corner).toBeLessThan(60);
      await siteToggle(page).click();
      await expect.poll(corner).toBeGreaterThan(200);
      await siteToggle(page).click();
      await expect.poll(corner).toBeLessThan(60);
    });

    test('on a phone the toggle stays in the site header', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/en/tools/');
      const toggle = siteToggle(page);
      await expect(toggle).toBeVisible();
      await toggle.click();
      await expect(html(page)).toHaveAttribute('data-theme', 'light');
      expect(await page.evaluate(() => document.body.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    });
  });
});
