/**
 * The PRO ribbon at a given width: Move, Selection, View and the stages stay where they are on
 * every stage, nothing scrolls sideways, Model ends with a Solve that lands on Analyse, and what
 * the analysis does first sits under Analyse's Solve (the plate meshing in it: pro-physical-plates).
 */
import { test, expect, loadModel } from './fixtures';

const leftEdges = (page: import('@playwright/test').Page) => page.evaluate(() => {
  const box = (q: string) => { const r = document.querySelector(q)!.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width)]; };
  return { pan: box('[data-testid="pr-pan"]'), view: box('[data-testid="pr-cmd-view"]'), model: box('[data-testid="pr-stage-model"]'), analyse: box('[data-testid="pr-stage-analyse"]') };
});

test.describe('@smoke the PRO ribbon holds still', () => {
  test('the left part is the same on Model and Analyse at every width, and nothing scrolls', async ({ pro: page }) => {
    await loadModel(page, '3d-portal-frame');
    for (const width of [1920, 1440, 1280, 1024, 820, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await page.getByTestId('pr-stage-model').click();
      const onModel = await leftEdges(page);
      const go = (await page.getByTestId('pr-solve-go').boundingBox())!;
      const side = (await page.locator('.pr-side').boundingBox())!;
      expect(go.x + go.width, `${width}: Solve fully shown at the end of Model`).toBeLessThanOrEqual(side.x + 1);
      await page.getByTestId('pr-stage-analyse').click();
      await expect(page.getByTestId('pr-cmd-solve')).toBeVisible();
      expect(await leftEdges(page), `${width}: the left part did not move`).toEqual(onModel);
      const over = await page.getByTestId('pro-ribbon').evaluate((nav) => [nav.scrollWidth - nav.clientWidth, document.documentElement.scrollWidth - innerWidth]);
      expect(over, `${width}: no sideways scroll`).toEqual([0, 0]);
    }
  });

  for (const appLocale of ['es', 'de', 'ru'] as const) {
    test.describe(appLocale, () => {
      test.use({ appLocale });
      test('with results, every name and caption of the ribbon is whole, inside its row and clear of the next', async ({ pro: page }) => {
        await loadModel(page, '3d-portal-frame');
        await page.getByTestId('pr-stage-model').click();
        await page.getByTestId('pr-solve-go').click();
        await expect.poll(() => page.evaluate(() => window.__stabileo.solveCount()), { timeout: 30_000 }).toBeGreaterThan(0);
        for (const width of [1920, 1512, 1440, 1280, 1024, 768]) {
          await page.setViewportSize({ width, height: 860 });
          for (const stage of ['model', 'analyse']) {
            await page.getByTestId(`pr-stage-${stage}`).click();
            await expect.poll(() => page.getByTestId('pro-ribbon').evaluate((nav) => {
              const seen = [...nav.querySelectorAll<HTMLElement>('.pr-stage-label, .pr-groups :is(.pr-cmd-label, .pr-group-label, .pr-cmd-testing), .pr-tail .pr-group-label')].filter((el) => el.offsetWidth > 8 && !el.closest('.pr-more-list'));
              const box = (el: HTMLElement) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
              const row = nav.getBoundingClientRect(), all = seen.map((el) => ({ name: el.textContent!.trim(), r: box(el), cut: el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow === 'hidden' }));
              const groups = nav.querySelector('.pr-groups')!;
              return [
                ...(groups.scrollWidth > groups.clientWidth + 1 ? ['the row is wider than its room'] : []),
                ...all.filter((x) => x.cut || x.r.bottom > row.bottom + 0.5).map((x) => `cut: ${x.name}`),
                ...all.flatMap((x, i) => all.slice(i + 1).filter((y) => Math.min(x.r.right, y.r.right) - Math.max(x.r.left, y.r.left) > 1 && Math.min(x.r.bottom, y.r.bottom) - Math.max(x.r.top, y.r.top) > 3).map((y) => `${x.name} over ${y.name}`)),
              ];
            }), { message: `${width} ${stage}` }).toEqual([]);
          }
        }
      });
    });
  }

  test('Model\'s Solve solves and lands on Analyse', async ({ pro: page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loadModel(page, '3d-portal-frame');
    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-solve-go').click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.solveCount()), { timeout: 30_000 }).toBeGreaterThan(0);
    await expect(page.getByTestId('pr-stage-analyse')).toHaveAttribute('aria-selected', 'true');
  });

  test('the → Analyze under Model\'s Solve opens Analyse without solving, and both Solves wear the accent', async ({ pro: page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loadModel(page, '3d-portal-frame');
    await page.getByTestId('pr-stage-model').click();
    const accent = (id: string) => page.getByTestId(id).locator('.pr-icon').evaluate((el) => getComputedStyle(el).color);
    const red = await accent('pr-solve-go');
    await page.getByTestId('pr-go-analyse').click();
    await expect(page.getByTestId('pr-stage-analyse')).toHaveAttribute('aria-selected', 'true');
    expect(await page.evaluate(() => window.__stabileo.solveCount())).toBe(0);
    expect(await accent('pr-cmd-solve')).toBe(red);
  });

  for (const stage of ['model', 'analyse'] as const) {
    test(`Solve's settings on ${stage}: a model without plates says so`, async ({ pro: page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await loadModel(page, '3d-portal-frame');
      await page.getByTestId(`pr-stage-${stage}`).click();
      await page.getByTestId('pr-solve-settings').click();
      const panel = page.getByTestId('pr-solve-settings-panel');
      await expect(panel.getByTestId('pr-solve-settings-empty')).toHaveText('This model has no plates to mesh.');
      await page.keyboard.press('Escape');
      await expect(panel).toHaveCount(0);
    });
  }
});
