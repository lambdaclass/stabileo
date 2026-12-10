import { test, expect } from './fixtures';
for (const ex of ['pro-rc-four-storey', 'pro-rc-party-wall', 'pro-rc-lift-core', 'pro-rc-steel-columns', 'pro-steel-building-slabs']) test(`@smoke probe ${ex}`, async ({ pro: page }) => {
  test.setTimeout(900_000);
  await page.getByTestId('pr-project').click();
  await page.getByTestId('tb-file').click();
  await page.getByTestId('tb-open-example').click();
  let t0 = Date.now();
  await page.getByTestId('pp-gallery').locator(`[data-example="${ex}"] .pp-ex`).click();
  await expect(page.getByTestId('example-progress')).toHaveCount(0, { timeout: 300_000 });
  console.log('PROBE', ex, 'load', Date.now() - t0);
  t0 = Date.now();
  const out = await page.evaluate(() => window.__stabileoActions.solve());
  console.log('PROBE', ex, 'solve', Date.now() - t0, JSON.stringify(out).slice(0, 100));
});
