import { test, expect, type Page } from '@playwright/test';

type FitLog = { clickedAt: number | null; fits: { at: number; nodes: number }[] };

declare global {
  interface Window { __fitLog?: FitLog }
}

async function openBasic(page: Page) {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 45_000 });
}

test.describe('@smoke Basic example zoom-to-fit', () => {
  test('loading a basic example frames it exactly once, after the load', async ({ page }) => {
    await openBasic(page);
    await page.getByTestId('tb-file').click();
    await page.getByTestId('tb-open-example').click();
    await page.getByTestId('ex-group-2d').click();
    const example = page.getByTestId('example-simply-supported');
    await expect(example).toBeVisible();

    await page.evaluate(() => {
      const log: FitLog = { clickedAt: null, fits: [] };
      window.__fitLog = log;
      document.addEventListener('click', (e) => {
        if ((e.target as Element | null)?.closest('[data-testid="example-simply-supported"]')) log.clickedAt = performance.now();
      }, { capture: true });
      window.addEventListener('stabileo-zoom-to-fit', () => {
        log.fits.push({ at: performance.now(), nodes: window.__stabileo.nodeCount() });
      });
    });

    await example.click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.nodeCount())).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => window.__fitLog!.fits.length)).toBeGreaterThan(0);
    await page.waitForTimeout(1000);

    const log = await page.evaluate(() => window.__fitLog!);
    expect(log.clickedAt).not.toBeNull();
    expect(log.fits).toHaveLength(1);
    expect(log.fits[0].nodes).toBeGreaterThan(0);
    expect(log.fits[0].at).toBeGreaterThan(log.clickedAt!);
  });
});
