/** Units, decimals and the project's data are each project's: two tabs in different units, a reload, and a second window that changes what new projects start with. */
import { test, expect, bootPro, chooseUnits, type Page } from './fixtures';

type Load = { type: string; data: Record<string, number> };
const loads = (page: Page) => page.evaluate(() => window.__stabileo.allLoads() as unknown) as Promise<Load[]>;
const setup = (page: Page) => page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()).setup as { units: { system: string; decimals?: Record<string, number> } });

async function boot(page: Page, mode: 'basic' | 'pro') {
  if (mode === 'pro') await bootPro(page);
  else await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 45_000 });
}
async function openUnits(page: Page, mode: 'basic' | 'pro') {
  if (await page.getByTestId('cfg-units').isVisible()) return;
  await page.getByTestId(mode === 'pro' ? 'pro-settings' : 'rb-settings').click();
}
async function newTab(page: Page) {
  await page.getByTestId('tab-switcher').click();
  await page.getByTestId('tab-switcher-new').click();
}
async function toTab(page: Page, k: number) {
  await page.getByTestId('tab-switcher').click();
  await page.getByTestId('tab-switcher-tab').nth(k).click();
}

for (const mode of ['basic', 'pro'] as const) {
  test(`@smoke ${mode}: a project keeps its own units and data beside another, and through a reload`, async ({ page }) => {
    await boot(page, mode);
    await openUnits(page, mode);
    await expect(page.getByTestId('cfg-units-now')).toBeVisible();
    await chooseUnits(page, 'MKS', 'cfg-units');
    await page.getByTestId('cfg-units').click();
    await page.getByTestId('pu-dec-force').fill('3');
    await page.getByTestId('pu-dec-force').blur();
    await page.getByTestId('ps-page-data').click();
    await page.getByTestId('pi-client').fill('Acme');
    await page.getByTestId('pi-client').blur();
    await page.getByTestId('project-settings-close').click();
    await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
    expect(await setup(page)).toEqual({ units: { system: 'MKS', decimals: { force: 3 } } });

    await newTab(page);
    expect(await setup(page)).toEqual({ units: { system: 'SI' } });
    expect(await page.evaluate(() => window.__stabileo.entityData('setting', 'projectInfo'))).toBeFalsy();
    await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));

    await toTab(page, 0);
    expect(await setup(page)).toEqual({ units: { system: 'MKS', decimals: { force: 3 } } });
    expect(await page.evaluate(() => (window.__stabileo.entityData('setting', 'projectInfo') as { client?: string }).client)).toBe('Acme');

    // Choosing is kept at once, with every tab, and not at the next timed save.
    await openUnits(page, mode);
    await page.getByTestId('cfg-units').click();
    await page.getByTestId('pu-dec-force').fill('2');
    await page.getByTestId('pu-dec-force').blur();
    await page.getByTestId('project-settings-close').click();
    await expect.poll(() => page.evaluate(() => (localStorage.getItem('stabileo-workspace') ?? '').includes('"force":2')), { timeout: 5_000 }).toBe(true);
    await page.reload();
    await page.waitForFunction(() => !!window.__stabileoActions && window.__stabileo.nodeCount() > 0, null, { timeout: 45_000 });
    expect(await setup(page)).toEqual({ units: { system: 'MKS', decimals: { force: 2 } } });
    await toTab(page, 1);
    expect(await setup(page)).toEqual({ units: { system: 'SI' } });
  });
}

test('@smoke what new projects start with is changed from another window without touching the one open here', async ({ page, context }) => {
  await boot(page, 'basic');
  await openUnits(page, 'basic');
  await page.getByTestId('cfg-units').click();
  await expect(page.getByTestId('pu-new-same')).toBeVisible();

  const other = await context.newPage();
  await boot(other, 'basic');
  await openUnits(other, 'basic');
  await other.getByTestId('cfg-units').click();
  await other.locator('label', { has: other.getByTestId('pu-system-Imperial') }).click();
  await other.getByTestId('pu-new-use').click();
  await expect(other.getByTestId('pu-new-same')).toBeVisible();

  await expect(page.getByTestId('pu-new-use')).toBeVisible();
  expect((await setup(page)).units.system).toBe('SI');
  await page.getByTestId('project-settings-close').click();
  await newTab(page);
  expect((await setup(page)).units.system).toBe('Imperial');
  await toTab(page, 0);
  expect((await setup(page)).units.system).toBe('SI');
});

test('@smoke a load half typed in one project is not left written in the next one, nor read in its units', async ({ page }) => {
  await boot(page, 'basic');
  await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
  await openUnits(page, 'basic');
  await chooseUnits(page, 'MKS', 'cfg-units');
  const before = await loads(page);
  await page.getByTestId('rb-cmd-load').click();
  await page.getByRole('button', { name: /Distributed/ }).first().click();
  const bar = page.getByTestId('tool-options');
  await expect(bar.locator('.ft-unit').first()).toHaveText('tf/m');
  await bar.locator('input[type=number]').first().fill('-0.25');
  await newTab(page);
  await toTab(page, 0);
  expect(await loads(page)).toEqual(before);
});
