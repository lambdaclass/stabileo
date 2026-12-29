import { test, expect, loadModel } from './fixtures';
import type { Page } from '@playwright/test';

const loads = (page: Page) => page.evaluate(() => window.__stabileo.allLoads() as Array<{ type: string; data: Record<string, unknown> }>);

async function openLoads(page: Page) {
  await page.getByTestId('pr-stage-model').click();
  await page.getByTestId('pr-cmd-loads').click();
  await page.getByTestId('write-load').click();
  await expect(page.getByTestId('quick-load-form')).toBeVisible();
}

test.describe('@smoke PRO simple load card', () => {
  test('members picked, one value: a gravity load per metre on each, in the active case', async ({ pro: page }) => {
    const ids = await loadModel(page, 'rc-design-qa-8');
    await page.evaluate((e) => window.__stabileoActions.selectElements(e), ids.slice(0, 2));
    await openLoads(page);
    await expect(page.getByTestId('ql-kind-uniform')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('ql-dir-gravity')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('load-target-count')).toContainText('2');

    const before = (await loads(page)).length;
    await page.getByTestId('ql-value').fill('12,5');
    await page.getByTestId('ql-add').click();
    await expect(page.getByTestId('wl-done')).toBeVisible();
    const added = (await loads(page)).slice(before);
    expect(added).toHaveLength(2);
    for (const [k, l] of added.entries()) {
      expect(l.type).toBe('distributed3d');
      expect(l.data).toMatchObject({ elementId: ids[k], frame: 'global', qZI: -12.5, qZJ: -12.5 });
    }
  });

  test('a point load at a distance, and every other kind one press away', async ({ pro: page }) => {
    const ids = await loadModel(page, 'rc-design-qa-8');
    await page.evaluate((e) => window.__stabileoActions.selectElements(e), [ids[0]!]);
    await openLoads(page);
    await page.getByTestId('ql-kind-point').click();
    await page.getByTestId('ql-dir-X').click();
    await page.getByTestId('ql-value').fill('4');
    await page.getByTestId('ql-at').fill('1');
    const before = (await loads(page)).length;
    await page.getByTestId('ql-add').click();
    const [added] = (await loads(page)).slice(before);
    expect(added).toMatchObject({ type: 'pointOnElement3d', data: { elementId: ids[0], a: 1, px: 4, frame: 'global' } });

    await page.getByTestId('ql-detailed').click();
    await expect(page.getByTestId('wl-kind'), 'More options keeps the kind that was picked').toHaveValue('point');
    await page.getByTestId('wl-simple').click();
    await expect(page.getByTestId('quick-load-form')).toBeVisible();

    const more = page.getByTestId('ql-more-kinds');
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await more.click();
    await expect(page.getByTestId('ql-others').getByRole('button')).toHaveCount(10);
    await page.getByTestId('ql-open-thermal').click();
    await expect(page.getByTestId('wl-kind')).toHaveValue('thermal');

    await page.getByTestId('write-load').click();
    await expect(page.getByTestId('write-load-card')).toHaveCount(0);
    await page.getByTestId('write-load').click();
    await expect(page.getByTestId('quick-load-form'), 'it starts simple again').toBeVisible();
  });
});
