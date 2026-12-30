import { test, expect, type Page } from '@playwright/test';
import { answerWith, ask, chat, openAi, tool, words } from './ai-chat';

const ORIGIN = 'https://stabileo.com';

async function openAsProduction(page: Page, baseURL: string, path: string): Promise<void> {
  await page.context().route(`${ORIGIN}/**`, async (route) => {
    const response = await route.fetch({ url: route.request().url().replace(ORIGIN, baseURL), maxRetries: 3 });
    await route.fulfill({ response });
  });
  await page.addInitScript(() => {
    localStorage.setItem('stabileo-design-in-pro', '1');
    localStorage.setItem('stabileo-start-card', 'off');
  });
  await page.goto(`${ORIGIN}${path}`);
  await expect(page.getByTestId('pr-stage-model')).toBeVisible({ timeout: 45_000 });
}

test('@smoke on stabileo.com PRO offers no Design stage and no setting for it, even to a browser that had it on', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await ctx.newPage();
  await openAsProduction(page, baseURL!, '/app/pro');
  await expect(page.getByTestId('pr-stage-design')).toHaveCount(0);
  await page.getByTestId('pro-settings').click();
  await expect(page.getByTestId('cfg-live-calc')).toBeVisible();
  await expect(page.getByTestId('cfg-design-in-pro')).toHaveCount(0);
  await expect(page.getByTestId('cfg-design-limits')).toHaveCount(0);

  await page.goto(`${ORIGIN}/app/pro?example=rc-beam-flexure&proTab=design`);
  await expect(page.getByTestId('rc-sheets-panel')).toBeVisible({ timeout: 45_000 });
  await expect(page.getByTestId('toast-enable-design-link')).toHaveCount(0);
  await ctx.close();
});

test('@smoke on stabileo.com the assistant designs concrete, joints and the other sheets without the Design stage', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await ctx.newPage();
  await openAsProduction(page, baseURL!, '/app/pro?example=rc-beam-flexure');
  await expect(page.getByText(/model: [1-9]\d* nodes/i)).toBeVisible({ timeout: 45_000 });
  const sent = await answerWith(page, [
    tool('use_app', { interpretation: 'Diseño las armaduras.', steps: [{ command: 'use_codes', settings: { country: 'BR' } }, { command: 'design_concrete' }, { command: 'check_sheet', settings: { sheet: 'elements' } }, { command: 'design_joints' }], then: 'tell how many verify' }),
    words('Listo, están en las planillas.'),
  ]);
  await openAi(page);
  await ask(page, 'Diseñá las armaduras con la norma de Brasil');
  await expect(chat(page)).toContainText('Listo, están en las planillas.', { timeout: 45_000 });
  const said = sent.at(-1)!.last;
  expect(said).toContain('- use_codes: done');
  expect(said).toMatch(/- design_concrete: done .*6118/);
  await expect(page.getByTestId('pr-stage-design')).toHaveCount(0);

  await page.goto(`${ORIGIN}/app/pro?example=rc-beam-flexure&proTab=otherSheets`);
  await page.getByTestId('other-open-elements').click();
  await expect(page.getByTestId('other-page-elements')).toBeVisible();
  await page.goto(`${ORIGIN}/app/pro?example=rc-beam-flexure&proTab=connections`);
  await expect(page.getByTestId('steel-sheets-panel')).toBeVisible({ timeout: 45_000 });
  await ctx.close();
});
