/**
 * The app against the real Stabileo Connect server (`connect/`, `make connect.demo`), not a fake:
 * the handshake, origin check, pairing and the demo session over a real socket. Runs only when
 * STABILEO_CONNECT_DEMO=1 says the server is up with pairing code 123456.
 */

import { test, expect, bootPro } from './fixtures';
import { pressLink } from './interop-links';

test.skip(process.env.STABILEO_CONNECT_DEMO !== '1', 'needs `make connect.demo` running');

test('@smoke the app pairs with the real Stabileo Connect, brings its demo model and sends a section back', async ({ page }) => {
  test.setTimeout(120_000);
  await bootPro(page);
  await page.getByTestId('pr-project').click();
  await pressLink(page, 'pp-interop-connect');
  await page.getByTestId('connect-code').fill('123456');
  await page.getByTestId('connect-pair-go').click();
  await expect(page.getByTestId('connect-session-demo:portal')).toContainText('Demo portal');

  await page.getByTestId('connect-bring-demo:portal').click();
  await page.getByTestId('connect-open').click();
  await expect.poll(() => page.evaluate(() => window.__stabileo.modelCensus()), { timeout: 30_000 }).toMatchObject({ elements: 3, supports: 2 });

  await page.getByTestId('connect-bring-demo:portal').click();
  await expect(page.getByTestId('connect-diff-none')).toBeVisible();
  await page.getByTestId('connect-back').click();
  await page.getByTestId('connect-send-demo:portal').click();
  await expect(page.getByTestId('connect-send-count')).toBeVisible();
});
