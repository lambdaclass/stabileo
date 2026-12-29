import { test, expect } from './fixtures';

test.use({ viewport: { width: 390, height: 844 } });

test.describe('@smoke The AI on a phone, with the design desk open', () => {
  test('the desk starts under the header, so the AI opens from it and its panel shows above the desk', async ({ pro: page }) => {
    await expect(page.getByTestId('design-desk')).toBeVisible();
    const button = page.getByTestId('ai-open');
    const box = (await button.boundingBox())!;
    const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('[data-testid]')?.getAttribute('data-testid'), { x: box.x + box.width / 2, y: box.y + box.height / 2 });
    expect(hit).toBe('ai-open');
    await button.click();
    const key = page.getByTestId('ai-key-input');
    await expect(key).toBeVisible();
    // The sheet slides up: what is under the field's middle is read once it has settled.
    await expect.poll(async () => {
      const k = (await key.boundingBox())!;
      return page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('[data-testid]')?.getAttribute('data-testid'), { x: k.x + k.width / 2, y: k.y + k.height / 2 });
    }, { timeout: 10_000 }).toBe('ai-key-input');
  });
});
