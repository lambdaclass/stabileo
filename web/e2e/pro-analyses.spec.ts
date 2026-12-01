/**
 * PRO's analyses beyond the linear solve: three menus in the Analyse stage, one panel per
 * analysis, the loads it runs on chosen from the cases and combinations, results that stay while
 * another panel is shown and go when the model changes.
 */
import { test, expect, loadModel } from './fixtures';
import { openProAnalysis } from './pro-analysis';

test.use({ viewport: { width: 1280, height: 800 } });

test.describe('@smoke PRO analyses', () => {
  test('the Analyse stage runs, checks and studies, each study in its group', async ({ pro: page }) => {
    await loadModel(page, '3d-portal-frame');
    await page.getByTestId('pr-stage-analyse').click();
    await expect(page.getByTestId('pr-cmd-advanced')).toHaveCount(0);
    await expect(page.getByTestId('pr-cmd-solve')).toBeVisible();
    await expect(page.getByTestId('pr-cmd-diagnostics')).toBeVisible();
    await page.getByTestId('pr-more-stability').click();
    await expect(page.getByTestId('pr-more-list-stability').getByRole('menuitem')).toHaveCount(3);
    await page.getByTestId('pr-cmd-buckling').click();
    await expect(page.getByTestId('pro-panel-title')).toHaveText('Stability');
    await expect(page.locator('[data-testid^="adv-tab-"]')).toHaveCount(3);
    await expect(page.getByTestId('diag-notify')).toHaveCount(0);
  });

  test('buckling and second order on a combination, kept while away and retired by an edit', async ({ pro: page }) => {
    await loadModel(page, '3d-portal-frame');
    await page.evaluate(() => window.__stabileoActions.combineCases('all'));
    await openProAnalysis(page, 'buckling');
    const source = page.getByTestId('adv-load-source');
    const combo = await source.locator('option[value^="combo:"]').first().getAttribute('value');
    expect(combo).toBeTruthy();
    await source.selectOption(combo!);
    await page.getByTestId('adv-run-buckling').click();
    await expect(page.getByTestId('adv-buckling-row-0')).toBeVisible({ timeout: 30_000 });

    await page.getByTestId('adv-tab-secondOrder').click();
    await expect(page.getByTestId('adv-load-source')).toHaveValue(combo!);
    await expect(page.getByTestId('so-solve-rule')).toBeVisible();
    await page.getByTestId('adv-run-second-order').click();
    await expect(page.getByTestId('pdelta-summary')).toBeVisible({ timeout: 30_000 });

    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-cmd-loads').click();
    await openProAnalysis(page, 'buckling');
    await expect(page.getByTestId('adv-buckling-row-0')).toBeVisible();

    await page.evaluate(() => {
      const s = window.__stabileo;
      const id = s.nodeIds().find((n) => s.nodePos(n)!.z > 0)!;
      const p = s.nodePos(id)!;
      window.__stabileoActions.moveNode(id, p.x + 0.1, p.y, p.z);
    });
    await expect(page.getByTestId('adv-buckling-row-0')).toHaveCount(0);
    await page.getByTestId('adv-tab-secondOrder').click();
    await expect(page.getByTestId('pdelta-summary')).toHaveCount(0);
  });

  test('the modal analysis sends its mass to Loads, where the mass source and the spectra are kept', async ({ pro: page }) => {
    await loadModel(page, '3d-portal-frame');
    await openProAnalysis(page, 'modal');
    await expect(page.getByTestId('adv-diaphragms'), 'a model without diaphragms is not told about them').toHaveCount(0);
    await page.getByTestId('adv-open-mass').click();
    await expect(page.getByTestId('pro-panel-title')).toHaveText('Loads');
    await expect(page.getByTestId('load-tab-dynamics')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('loads-dynamics').getByTestId('us-add')).toBeVisible();
  });

  test('the harmonic sweep runs off the main thread and reports its peak', async ({ pro: page }) => {
    await loadModel(page, '3d-portal-frame');
    await openProAnalysis(page, 'harmonic');
    await page.getByTestId('adv-run-harmonic').click();
    await expect(page.getByTestId('harmonic-summary')).toContainText('Hz', { timeout: 30_000 });
  });
});
