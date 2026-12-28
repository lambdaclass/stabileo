import type { Page } from '@playwright/test';
import { expect } from './live-page/fixtures';

export async function settled(page: Page) {
  await expect(page.locator('#app').getByTestId('studio')).toHaveAttribute('aria-busy', 'false', { timeout: 30000 });
}
export async function open(page: Page, id: string, query = '', locale = 'en') {
  await page.goto(`/${locale}/tools/${id}/?e2e=1${query}`);
  await settled(page);
}
export const read = async (page: Page, testId: string) => Number((await page.locator('#app').getByTestId(testId).textContent())!.replace(/[^\d.-]/g, ''));
export const param = (page: Page, key: string) => new URL(page.url()).searchParams.get(key);

export async function drag(page: Page, handle: string, dx: number, dy: number, watch: string, steps = 24) {
  await page.locator(`[data-testid="${handle}"]`).scrollIntoViewIfNeeded();
  await page.evaluate(id => {
    const seen = new Set<string>(), node = document.querySelector(`#app [data-testid="${id}"]`)!;
    (window as unknown as { __seen: Set<string> }).__seen = seen;
    new MutationObserver(() => seen.add(node.textContent!)).observe(node, { characterData: true, subtree: true, childList: true });
  }, watch);
  const box = (await page.locator(`[data-testid="${handle}"] circle`).first().boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let k = 1; k <= steps; k++) { await page.mouse.move(x + dx * k / steps, y + dy * k / steps); await page.evaluate(() => new Promise(requestAnimationFrame)); }
  const during = await page.evaluate(() => (window as unknown as { __seen: Set<string> }).__seen.size);
  await page.mouse.up();
  await settled(page);
  return during;
}
