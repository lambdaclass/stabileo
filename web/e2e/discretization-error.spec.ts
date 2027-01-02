/**
 * The discretization-error estimate in the real app (testing/docs/DISCRETIZATION.md): a
 * frame-and-shell model solved in PRO shows "discretization error: estimated ~Y% (… not
 * certified)" next to the certificate, folded under a calm flag, and the convergence check re-solves
 * and fills its table.
 *
 * Both run through the worker pool in a real browser: the estimate exports once failed there
 * ("Worker certificate … not available") while every unit test, which runs on the main thread,
 * passed. The model has load combinations, so the base result on screen is the "all loads" sum
 * of its cases, which no single solve returned: the estimate once stayed idle on it.
 */
import { test, expect, loadModel, solveModel } from './fixtures';

test('@smoke a frame-and-shell model shows its estimated discretization error and runs the convergence check', async ({ pro: page }) => {
  await loadModel(page, 'rc-qa-diagnostic-shells');
  await solveModel(page);
  await expect.poll(() => page.evaluate(() => window.__stabileo.discretizationState().estimate), { timeout: 30_000 })
    .toBe('done');
  const state = await page.evaluate(() => window.__stabileo.discretizationState());
  expect(state.reason, 'the estimate must not fail in the worker').toBeNull();
  expect(state.applies).toBe(true);

  await page.evaluate(() => window.__stabileoActions.openProTab('results'));
  await expect(page.getByTestId('result-checks')).not.toHaveAttribute('open', '');
  await expect(page.getByTestId('result-checks')).toHaveAttribute('data-flagged', 'true');
  await expect(page.getByTestId('result-checks-toggle')).toContainText(/mesh may be too coarse/i);
  await page.getByTestId('result-checks-toggle').click();
  const status = page.getByTestId('discretization-status').first();
  await expect(status).toBeVisible({ timeout: 30_000 });
  const estimate = page.getByTestId('discretization-estimate').first();
  await expect(estimate).toContainText('%');
  await expect(estimate).toContainText(/not certified/i);
  await expect(status).not.toContainText(/not available/i);

  const warning = status.getByTestId('discretization-warning');
  await expect(warning).toBeVisible();
  await warning.getByTestId('notice-hide-kind').click();
  await expect(status.getByTestId('discretization-warning')).toHaveCount(0);
  await expect(page.getByTestId('result-checks')).toHaveAttribute('data-flagged', 'false');
  await expect(estimate).toContainText('%');

  await page.getByTestId('discretization-run-study').first().click();
  await expect.poll(() => page.evaluate(() => window.__stabileo.discretizationState().study), { timeout: 30_000 })
    .not.toBe('running');
  expect((await page.evaluate(() => window.__stabileo.discretizationState())).reason).toBeNull();
  const table = page.getByTestId('discretization-study').first();
  await expect(table).toBeVisible();
  await expect(table.locator('tbody tr').first()).toBeVisible();
});

test('@smoke the adaptive refinement is folded away until asked for, runs in the worker and reports its passes', async ({ pro: page }) => {
  await loadModel(page, 'rc-qa-diagnostic-shells');
  await solveModel(page);
  await expect.poll(() => page.evaluate(() => window.__stabileo.discretizationState().estimate), { timeout: 30_000 })
    .toBe('done');
  await page.evaluate(() => window.__stabileoActions.openProTab('results'));
  await page.getByTestId('result-checks-toggle').click();
  const section = page.getByTestId('discretization-adaptive').first();
  await expect(section).toBeVisible({ timeout: 30_000 });
  const run = page.getByTestId('discretization-run-adaptive').first();
  await expect(section).not.toHaveAttribute('open', '');
  await expect(run).toBeHidden();
  expect((await page.evaluate(() => window.__stabileo.discretizationState())).adaptive).toBe('idle');

  await section.locator('summary').click();
  await page.getByTestId('discretization-adaptive-target').first().fill('1000');
  await expect(run).toBeDisabled();
  await page.getByTestId('discretization-adaptive-target').first().fill('20');
  await run.click();
  await expect.poll(() => page.evaluate(() => window.__stabileo.discretizationState().adaptive), { timeout: 30_000 })
    .toBe('done');
  expect((await page.evaluate(() => window.__stabileo.discretizationState())).reason).toBeNull();
  await expect(page.getByTestId('discretization-adaptive-status').first()).toContainText('%');
  const passes = page.getByTestId('discretization-adaptive-passes').first();
  await expect(passes.locator('tbody tr').first()).toContainText(/model/i);
  expect(await passes.locator('tbody tr').count()).toBeGreaterThanOrEqual(1);
  await expect(page.getByTestId('discretization-estimate').first()).toContainText(/not certified/i);
});
