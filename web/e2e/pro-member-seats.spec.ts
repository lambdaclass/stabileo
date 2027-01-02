import { test, expect, ribbonCmd } from './fixtures';
import { insertGenerated, pickGenerator } from './generator-helpers';
import type { Page } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 800 } });

interface Member { id: number; nodeI: number; nodeJ: number; seat?: { toward: number[] }; offset?: { i?: { x: number; y: number; z: number } } }
const member = (page: Page, id: number) => page.evaluate((i) => window.__stabileo.entityData('element' as never, i as never), id) as Promise<unknown> as Promise<Member>;
const undos = (page: Page) => page.evaluate(() => (window as never as { __stabileo: { undoCount(): number } }).__stabileo.undoCount());

test('@smoke a shed generated with its purlins on the rafters solves, and one can be put back on its nodes', async ({ pro: page }) => {
  await page.getByTestId('pr-stage-model').click();
  await ribbonCmd(page, 'generators');
  await pickGenerator(page, 'shed');
  await page.getByTestId('gen-purlins-seated').check();
  await insertGenerated(page);
  const count = (await page.evaluate(() => window.__stabileo.modelCensus())).elements;
  const seated: Member[] = [];
  for (let id = 1; id <= count; id++) { const m = await member(page, id); if (m?.seat) seated.push(m); }
  expect(seated.length).toBeGreaterThan(5);

  const one = seated[0]!;
  await expect.poll(async () => (await member(page, one.id)).offset?.i?.z ?? 0).toBeGreaterThan(0.05);
  expect(await page.evaluate(() => window.__stabileoActions.solve())).toMatchObject({ ok: true });

  await page.getByTestId('pr-stage-model').click();
  await ribbonCmd(page, 'specifications');
  await page.evaluate((id) => window.__stabileoActions.selectElements([id]), one.id);
  const position = page.getByTestId('member-seat-side');
  await expect(position).toHaveValue('over');
  await expect(page.getByTestId('member-seat-distance')).toBeVisible();

  const before = await undos(page);
  await position.selectOption('nodes');
  expect((await member(page, one.id)).seat).toBeUndefined();
  expect((await member(page, one.id)).offset).toBeUndefined();
  await position.selectOption('under');
  expect((await member(page, one.id)).offset!.i!.z).toBeLessThan(-0.05);
  expect(await undos(page)).toBe(before + 2);
});
