import { test, expect, loadModel, ribbonCmd } from './fixtures';
import { openProAnalysis } from './pro-analysis';
import type { Page } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 800 } });

interface Member { nodeI: number; nodeJ: number; offset?: { i?: { z: number } } }
const entity = <T>(page: Page, kind: string, id: number | string) => page.evaluate(([k, i]) => window.__stabileo.entityData(k as never, i as never), [kind, id] as const) as Promise<unknown> as Promise<T>;

const factor = async (page: Page) => {
  await page.getByTestId('adv-run-buckling').click();
  await expect(page.getByTestId('adv-buckling-row-0')).toBeVisible({ timeout: 30_000 });
  return Number(await page.getByTestId('adv-buckling-row-0').locator('td').nth(1).innerText());
};

test('@smoke a frame whose beams hang below their nodes runs buckling, second order and modal, and large displacements says which analyses take it', async ({ pro: page }) => {
  await loadModel(page, '3d-portal-frame');
  const count = (await page.evaluate(() => window.__stabileo.modelCensus())).elements, beams: number[] = [];
  const nodes = new Map(await entity<[number, { z: number }][]>(page, 'setting', 'nodes'));
  for (let id = 1; id <= count; id++) {
    const m = await entity<Member>(page, 'element', id);
    if (Math.abs(nodes.get(m.nodeI)!.z - nodes.get(m.nodeJ)!.z) < 1e-6) beams.push(id);
  }
  expect(beams.length).toBeGreaterThan(0);
  await page.getByTestId('pr-stage-model').click();
  await ribbonCmd(page, 'specifications');
  await page.evaluate((ids) => window.__stabileoActions.selectElements(ids), beams);
  const editor = page.locator('.mo');
  await editor.locator('select', { has: page.locator('option[value="global"]') }).selectOption('global');
  await editor.locator('input.mo-num').nth(2).fill('-0.3');
  await editor.locator('input.mo-num').nth(2).blur();
  await editor.locator('.mo-actions button').first().click();
  await expect.poll(async () => (await entity<Member>(page, 'element', beams[0]!)).offset?.i?.z).toBeCloseTo(-0.3, 6);

  await openProAnalysis(page, 'buckling');
  expect(await factor(page)).toBeGreaterThan(0);

  await openProAnalysis(page, 'secondOrder');
  await page.getByTestId('adv-run-second-order').click();
  await expect(page.getByTestId('pdelta-summary')).toContainText('Converged', { timeout: 30_000 });
  await openProAnalysis(page, 'modal');
  await page.getByTestId('adv-run-modal').click();
  await expect(page.getByTestId('adv-panel')).toContainText('Hz', { timeout: 30_000 });
  await expect(page.getByTestId('modal-taut-members')).toHaveCount(0);

  await openProAnalysis(page, 'pushover');
  await expect(page.getByTestId('adv-panel')).toContainText('declares eccentricities');
});

test('@smoke the modes of a guyed tower say in one line that its tensioned cables are read unloaded, and why behind the tip', async ({ pro: page }) => {
  await loadModel(page, 'pro-guyed-tower');
  await openProAnalysis(page, 'modal');
  await page.getByTestId('adv-run-modal').click();
  const note = page.getByTestId('modal-taut-members');
  await expect(note).toHaveCount(1, { timeout: 40_000 });
  await expect(note).toContainText('9');
  await note.getByRole('button').click();
  await expect(page.getByRole('tooltip')).toBeVisible();
});
