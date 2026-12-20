/**
 * The galleries as curated: fifteen plane examples with the three-storey building last, PRO's
 * simple shed in Basic 3D in place of the industrial building, and the PRO cards set aside for now
 * kept loadable but out of the list.
 */
import { test, expect } from './fixtures';
import { BUILD_FEATURES } from './build-features';

test.use({ viewport: { width: 1440, height: 900 } });

const HIDDEN_PRO = ['pro-edificio-7p', 'pro-rc-frame-area-loads', 'rc-design-frame', 'torre-irregular-con-retiros', 'cad-arch-only-dxf',
  'cad-arch-structure-dxf', '3d-nave-industrial', 'cable-stayed-bridge', 'geodesic-dome', 'full-stadium', 'suspension-bridge',
  'pro-plane-frame-seismic', 'pro-rc-four-storey', 'pro-rc-steel-columns', 'pro-rc-lift-core', 'xl-diagrid-tower', 'offshore-platform'];

test('@smoke the galleries list what is offered, in order, and the shed opens in Basic 3D', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
  await page.getByTestId('tb-file').click();
  await page.getByTestId('tb-open-example').click();
  const dialog = page.getByTestId('examples-dialog');

  await page.getByTestId('ex-group-2d').click();
  const plane = await dialog.locator('[data-testid^="example-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.replace('example-', '')));
  expect(plane).toHaveLength(15);
  for (const id of ['cantilever-point', 'bridge-moving-load', 'frame-cirsoc-dl', 'two-story-frame']) expect(plane).not.toContain(id);
  expect(plane.slice(-2)).toEqual(['frame-seismic', 'building-3story-dlw']);

  await page.getByTestId('ex-group-3d').click();
  const space = await dialog.locator('[data-testid^="example-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.replace('example-', '')));
  expect(space).toContain('pro-simple-shed');
  expect(space).not.toContain('3d-nave-industrial');

  await page.getByTestId('ex-group-pro').click();
  await page.getByTestId('pl-shelf-all').click();
  const pro = await dialog.locator('[data-example]').evaluateAll((els) => els.map((e) => e.getAttribute('data-example')!));
  for (const id of HIDDEN_PRO) expect(pro).not.toContain(id);
  if (BUILD_FEATURES.proPlatesUnified) expect(pro.slice(0, 5)).toEqual(['pro-rc-party-wall', 'pro-rc-house', 'pro-steel-building-slabs', 'pro-simple-shed', 'pro-concrete-wall-storehouse']);

  await page.getByTestId('ex-group-3d').click();
  await page.getByTestId('example-pro-simple-shed').click();
  await expect(page).toHaveURL(/\/app\/basic/);
  await expect.poll(() => page.evaluate(() => window.__stabileo.elementIds().length)).toBeGreaterThan(150);
  await expect(page.getByTestId('tab-switcher')).toHaveAttribute('data-mode', '3D');

  expect(await page.evaluate(() => window.__stabileoActions.loadExample('3d-nave-industrial').then(() => window.__stabileo.elementIds().length)), 'a hidden example still loads by id').toBeGreaterThan(0);
});
