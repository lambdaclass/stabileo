/** Stabileo AI in the phone's sheet: room to read, a composer inside it, and nothing under the keyboard. */
import { test, expect } from './fixtures';

test('@smoke PRO phone: the AI has room for the conversation, and its composer stays inside the sheet', async ({ pro: page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.evaluate(() => window.__stabileoActions.openProTab('nodes'));
  await page.getByTestId('ai-open').click();
  await page.getByTestId('ai-key-input').fill('sk-ant-e2e-phone-0000');
  await page.getByTestId('ai-key-save').click();
  const chat = page.locator('.chat-messages');
  await expect.poll(async () => (await chat.boundingBox())?.height ?? 0).toBeGreaterThan(180);
  await expect(page.locator('.chat-empty-title')).toBeInViewport();
  const inside = async () => { const b = (await page.getByTestId('ai-composer').boundingBox())!; return b.x >= 0 && b.x + b.width <= 375 && b.y + b.height <= 667; };
  expect(await inside()).toBe(true);
  await page.getByTestId('ai-mode').click();
  for (const mode of ['auto', 'build', 'modify', 'review', 'ask']) await expect(page.getByTestId(`ai-mode-${mode}`)).toBeInViewport({ ratio: 1 });
  await page.getByTestId('ai-mode-ask').click();
  await page.locator('.chat-input').fill('Two storeys more, wind in both directions, and beams of 25 by 60 centimetres on every floor');
  expect(await inside()).toBe(true);
  await expect(page.getByTestId('ai-send')).toBeInViewport({ ratio: 1 });

  await page.getByTestId('pmt-stage-model').click();
  await expect.poll(async () => (await page.locator('.drawer-right').boundingBox())!.height, 'the commands go back to their own height').toBeLessThan(360);
});

test('@smoke PRO phone: the on-screen keyboard lifts the sheet instead of covering it', async ({ pro: page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.evaluate(() => window.__stabileoActions.openProTab('nodes'));
  await page.getByTestId('ai-open').click();
  const sheet = page.locator('.drawer-right');
  await expect(sheet).toBeVisible();
  const covered = (px: number) => page.evaluate((h) => {
    Object.defineProperty(window.visualViewport!, 'height', { configurable: true, get: () => window.innerHeight - h });
    window.visualViewport!.dispatchEvent(new Event('resize'));
  }, px);
  await covered(280);
  await expect.poll(async () => { const b = (await sheet.boundingBox())!; return [Math.round(b.y + b.height), b.y >= 0]; }).toEqual([387, true]);
  await covered(0);
  await expect.poll(async () => { const b = (await sheet.boundingBox())!; return Math.round(b.y + b.height); }, 'back on the bar').toBe(Math.round((await page.getByTestId('phone-bar').boundingBox())!.y));
});
