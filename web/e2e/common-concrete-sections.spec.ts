import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const names = (page: Page) => page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { sections: Array<[number, { name: string; b?: number; h?: number }]> } }).snapshot.sections.map(([, s]) => s));
const size = (page: Page, label: string) => page.getByTestId('common-sizes').getByRole('button', { name: label, exact: true });

test('@smoke PRO: a concrete section is taken ready-made, or typed at any other size', async ({ pro: page }) => {
  await page.getByTestId('pr-stage-model').click();
  await page.getByTestId('pr-cmd-sections').click();
  await page.getByTestId('pro-open-section-modal').click();
  await page.getByTestId('section-division-build').click();
  await expect(page.getByTestId('common-sizes')).toHaveCount(0);
  await page.getByTestId('section-cat-solid').click();
  await page.getByTestId('section-template').selectOption('concrete-rect');
  await size(page, '30×50').click();
  await expect(size(page, '30×50')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('section-param-h')).toHaveValue('500');
  await page.getByTestId('section-apply').click();
  expect((await names(page)).at(-1)).toMatchObject({ name: 'H.A. Rect 30x50 cm', b: 0.3, h: 0.5 });
});

for (const [where, use] of [['a computer', {}], ['a phone', PHONE]] as const) {
  test.describe(`@smoke Basic, on ${where}`, () => {
    test.use(use);
    test('a member\'s section becomes a ready-made concrete one', async ({ page }) => {
      await page.goto('/app/basic?e2e=1');
      await page.getByTestId(where === 'a phone' ? 'rb-cmd-model' : 'rb-cmd-sections').click();
      await page.getByTestId('dt-tab-sections').click();
      await page.getByTitle('Change section').first().click();
      await page.getByRole('button', { name: 'Build section', exact: true }).click();
      await page.getByRole('button', { name: 'Solid', exact: true }).click();
      await size(page, '40×40').click();
      await page.getByRole('button', { name: 'Apply section', exact: true }).click();
      expect((await names(page))[0]).toMatchObject({ name: 'H.A. Cuad 40 cm', b: 0.4, h: 0.4 });
    });
  });
}
