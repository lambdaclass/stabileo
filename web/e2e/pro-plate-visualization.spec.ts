/**
 * Plate results beyond the stresses at the mid-surface: a membrane force per unit width, a stress
 * on a face, averaged per physical plate, principal moments with their directions and the extremes
 * written on the model, and the value read under the pointer.
 */
import { test, expect, loadModel, solveModel, resultCmd } from './fixtures';

test.use({ viewport: { width: 1440, height: 900 } });

test('@smoke a raft read as forces, faces, principal directions and extremes', async ({ pro: page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await loadModel(page, 'mat-foundation', { meshBeforeAnalysis: false });
  const shells = await page.evaluate(() => window.__stabileo.quadIds());
  await solveModel(page);
  expect(await page.evaluate(() => window.__stabileo.quadIds()), 'the raft uses its original shells').toEqual(shells);
  await page.getByTestId('pr-stage-analyse').click();
  await (await resultCmd(page, 'stress')).click();
  await page.getByTestId('pro-stress-shells').check();
  await page.getByTestId('contour-more').locator(':scope > summary').click();
  const options = page.getByTestId('shell-contour-options');
  await expect(options).toBeVisible();

  await page.getByTestId('shell-family-membrane').click();
  await page.getByTestId('shell-comp-nx').click();
  await expect(page.getByTestId('contour-face')).toHaveCount(0);
  await page.getByTestId('shell-comp-sigmaXx').click();
  await page.getByTestId('contour-face').selectOption('top');
  await page.getByTestId('contour-within').selectOption('physical');

  await page.getByTestId('shell-family-bending').click();
  await page.getByTestId('shell-comp-mmax').click();
  await expect(page.getByTestId('shell-component')).toHaveAttribute('data-value', 'mmax');
  await page.getByTestId('contour-directions').check();
  await page.getByTestId('contour-values').check();
  await expect(options).toBeVisible();
  for (const style of ['lines', 'both', 'fill'] as const) {
    await page.getByTestId(`contour-style-${style}`).click();
    await expect(page.getByTestId(`contour-style-${style}`)).toHaveClass(/on/);
  }
  expect(errors).toEqual([]);
});
