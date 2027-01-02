import { test, expect, loadModel, ribbonCmd } from './fixtures';
import type { Page } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 800 } });

interface Vec { x: number; y: number; z: number }
interface Member { nodeI: number; nodeJ: number; sectionId: number; place?: { level?: string; face?: number[] }; offset?: { frame: string; i?: Vec; j?: Vec } }
const entity = <T>(page: Page, kind: string, id: number) => page.evaluate(([k, i]) => window.__stabileo.entityData(k as never, i as never), [kind, id] as const) as Promise<unknown> as Promise<T>;
const undos = (page: Page) => page.evaluate(() => (window as never as { __stabileo: { undoCount(): number } }).__stabileo.undoCount());

test('@smoke a beam is placed by its slab and its columns, and its offset can be different at each end', async ({ pro: page }) => {
  await loadModel(page, '3d-portal-frame');
  const count = (await page.evaluate(() => window.__stabileo.modelCensus())).elements;
  let beam = 0;
  for (let id = 1; id <= count && !beam; id++) {
    const m = await entity<Member>(page, 'element', id), a = await entity<Vec>(page, 'node', m.nodeI), b = await entity<Vec>(page, 'node', m.nodeJ);
    if (Math.abs(a.z - b.z) < 1e-6) beam = id;
  }
  expect(beam).toBeGreaterThan(0);
  const at = () => entity<Member>(page, 'element', beam);
  await page.getByTestId('pr-stage-model').click();
  await ribbonCmd(page, 'specifications');
  await page.evaluate((id) => window.__stabileoActions.selectElements([id]), beam);

  const before = await undos(page), position = page.getByTestId('member-seat-side');
  await position.selectOption('placed');
  const level = page.getByTestId('member-place-level'), face = page.getByTestId('member-place-face');
  await expect(level).toHaveValue('flush');
  await expect.poll(async () => (await at()).offset?.i?.z ?? 0).toBeLessThan(-0.05);
  await expect(page.getByTestId('member-place-no-slab')).toBeVisible();

  const side = (await face.locator('option').evaluateAll((all) => all.map((o) => (o as HTMLOptionElement).value))).find(Boolean)!;
  await face.selectOption(side);
  await expect.poll(async () => (await at()).place?.face?.length).toBe(3);
  await expect(page.getByTestId('member-place-at')).toBeVisible();
  expect(await undos(page)).toBe(before + 2);
  expect(await page.evaluate(() => window.__stabileoActions.solve())).toMatchObject({ ok: true });

  await page.getByTestId('pr-stage-model').click();
  await ribbonCmd(page, 'specifications');
  await page.evaluate((id) => window.__stabileoActions.selectElements([id]), beam);
  await position.selectOption('values');
  const editor = page.locator('.mo');
  await editor.locator('select').first().selectOption('global');
  await page.getByTestId('member-offset-apart').check();
  const far = page.getByTestId('member-offset-far').locator('input').nth(2);
  await far.fill('-0.4');
  await far.blur();
  await editor.getByRole('button').first().click();
  await expect.poll(async () => (await at()).offset?.j?.z).toBeCloseTo(-0.4, 6);
  expect((await at()).offset!.i!.z).not.toBeCloseTo(-0.4, 3);
  expect((await at()).place).toBeUndefined();
});
