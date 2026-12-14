/**
 * The containment notice on a desktop: folded to one line over the model like on a phone, the
 * plain line for each kind one click on its button away, and closed until it says something else.
 */
import { test, expect } from './fixtures';
import { BUILD_FEATURES } from './build-features';

test.use({ viewport: { width: 1440, height: 900 } });

const title = BUILD_FEATURES.proPlatesUnified
  ? '@smoke on a desktop the second-order notice is one line and opens on a click'
  : '@smoke the production desktop shows the second-order notice as one line that closes';

test(title, async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
  await page.evaluate(() => window.__stabileoActions.loadExample('portal-second-order'));
  await expect.poll(() => page.evaluate(() => window.__stabileo?.solverReady() ?? false), { timeout: 30_000 }).toBe(true);
  await page.getByTestId('rb-cmd-solve').click();
  const notice = page.getByTestId('containment-notice');
  await expect(notice).toContainText('#1551', { timeout: 30_000 });
  const toggle = page.getByTestId('containment-toggle');
  if (!BUILD_FEATURES.proPlatesUnified) {
    await expect(notice).toBeVisible();
    await expect(notice.locator('p').filter({ hasText: '#1551' })).toBeVisible();
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect((await notice.boundingBox())!.height).toBeLessThan(40);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(notice.locator('p').filter({ hasText: '#1551' })).toBeVisible();
    await page.getByTestId('containment-dismiss').click();
    await expect(notice).toHaveCount(0);
    return;
  }
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect((await notice.boundingBox())!.height).toBeLessThan(40);
  await expect(notice).toHaveCSS('pointer-events', 'none');

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(notice).toHaveCSS('pointer-events', 'auto');
  await expect(notice.getByTestId('containment-row').first()).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('open.png') });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect((await notice.boundingBox())!.height).toBeLessThan(40);

  await page.getByTestId('containment-dismiss').click();
  await expect(notice).toHaveCount(0);
  const panel = page.locator('[data-testid="basic-panel"]');
  await page.getByTestId('rb-cmd-deformed').first().click();
  await panel.getByRole('button', { name: /^Diagnostics \(\d+\)$/ }).click();
  const diagRow = panel.locator('.results-content table [data-testid="results-diag-message"]').filter({ hasText: /second-order/i }).first();
  await expect(diagRow).toBeVisible();
  await expect(diagRow).not.toContainText('#1551');
  await expect(diagRow).toHaveAttribute('title', /#1551/);
  const solveStamp = () => page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()).snapshot.solvedWith?.id as string | undefined);
  const firstSolve = await solveStamp();
  expect(firstSolve).toBeTruthy();
  await page.getByTestId('rb-cmd-solve').click();
  await expect.poll(solveStamp, { timeout: 30_000 }).not.toBe(firstSolve);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await expect(diagRow).toBeVisible();
  await expect(notice).toHaveCount(0);
});

test('@smoke a notice the reader may close closes itself after five seconds, and stays while pointed at', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
  await page.evaluate(() => window.__stabileoActions.loadExample('portal-second-order'));
  await expect.poll(() => page.evaluate(() => window.__stabileo?.solverReady() ?? false), { timeout: 30_000 }).toBe(true);
  await page.getByTestId('rb-cmd-solve').click();
  const notice = page.getByTestId('containment-notice');
  await expect(notice).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('containment-toggle').hover();
  await page.waitForTimeout(5_500);
  await expect(notice, 'held while the pointer is on it').toBeVisible();
  await page.mouse.move(2, 2);
  await expect(notice).toHaveCount(0, { timeout: 7_000 });
});

test('@smoke a notice closed with its × leaves the next one to close itself', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
  await page.evaluate(() => window.__stabileoActions.loadExample('portal-second-order'));
  await expect.poll(() => page.evaluate(() => window.__stabileo?.solverReady() ?? false), { timeout: 30_000 }).toBe(true);
  await page.getByTestId('rb-cmd-solve').click();
  const notice = page.getByTestId('containment-notice');
  await expect(notice).toBeVisible({ timeout: 30_000 });
  const first = await notice.textContent();
  await page.getByTestId('containment-dismiss').click();
  await expect(notice).toHaveCount(0);
  const loaded = await page.evaluate(() => {
    const file = JSON.parse(window.__stabileo.serializeProject());
    for (const entry of file.snapshot.materials as Array<[number, { e: number }]>) entry[1].e /= 2000;
    return window.__stabileoActions.loadProject(file);
  });
  expect(loaded).toBe(true);
  await page.getByTestId('rb-cmd-solve').click();
  await expect(notice).toBeVisible({ timeout: 30_000 });
  expect(await notice.textContent(), 'a different notice').not.toBe(first);
  await page.mouse.move(2, 2);
  await expect(notice).toHaveCount(0, { timeout: 7_000 });
});
