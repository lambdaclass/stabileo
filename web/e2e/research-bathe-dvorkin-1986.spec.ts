import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';

const PATH = 'research/benchmarks/bathe-dvorkin-1986';

for (const locale of BUILD_PUBLIC_LOCALES) {
  test(`@smoke Bathe-Dvorkin general shell page in ${locale}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${locale}/${PATH}?e2e=1`);
    await expect(page.locator('.rs-viewer-host canvas').first()).toBeVisible();
    await expect(page.getByTestId('rows').locator('tbody tr')).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('the curved shell solves every hemisphere mesh the engine withholds for the flat element, and the roof opens in PRO solved under its whole weight', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/en/${PATH}?e2e=1`);
  const curved = page.getByTestId('rows').locator('tbody tr td:nth-child(2)');
  const flat = page.getByTestId('rows').locator('tbody tr td:nth-child(3)');
  await expect(curved).toHaveText(['−12.67 %', '−4.11 %', '−1.42 %', '−0.64 %'], { timeout: 60_000 }); // slow-ok: eight shell solves, up to 1089 nodes each.
  await page.locator('.bd86').getByRole('radio', { name: 'Pinched hemisphere' }).click();
  await expect(curved).toHaveText(['−61.26 %', '−4.09 %', '−1.35 %', '−0.78 %'], { timeout: 60_000 }); // slow-ok: eight shell solves.
  await expect(flat).toHaveText(['Withheld (#798)', 'Withheld (#798)', 'Withheld (#798)', '−0.64 %']);
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open in Stabileo', exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/\/app\?e2e=1#data=2\./);
  const shared = JSON.parse(inflateRawSync(Buffer.from(popup.url().split('#data=2.')[1], 'base64url')).toString());
  expect(shared.m).toBe('pro');
  expect(shared.qu).toHaveLength(64);
  type Hooks = { hasAnalysisResults(): boolean; verticalReaction3D(): number | null };
  await expect.poll(() => popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.hasAnalysisResults()), { timeout: 60_000 }).toBe(true); // slow-ok: PRO loads its WASM before solving the roof.
  const at = new Map<number, number[]>(shared.n.map((n: number[]) => [n[0], n.slice(1)]));
  const triangle = (a: number[], b: number[], c: number[]) => {
    const u = [0, 1, 2].map((k) => b[k] - a[k]);
    const v = [0, 1, 2].map((k) => c[k] - a[k]);
    return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
  };
  const facets = shared.qu.reduce((sum: number, q: [number, number[]]) => {
    const [a, b, c, d] = q[1].map((id) => at.get(id)!);
    return sum + triangle(a, b, c) + triangle(a, c, d);
  }, 0);
  const reaction = await popup.evaluate(() => (window as unknown as { __stabileo?: Hooks }).__stabileo?.verticalReaction3D());
  expect(Math.abs(reaction!) / (90 * facets)).toBeCloseTo(1, 4);
  await popup.close();
});
