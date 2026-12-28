import { test, expect, type Page } from '@playwright/test';
import { BUILD_FEATURES } from './build-features';

const WIDTHS = [1440, 1081, 1000, 760, 390];

function auth(page: Page, login: boolean) {
  return page.route('**/api/v1/auth/config', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user_login_enabled: login, terms_version: '2026-10-27', usage_telemetry_enabled: false }) }));
}

function clashes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const header = document.querySelector('nav.site-header')!;
    const shown = [...header.querySelectorAll<HTMLElement>('a, button')].filter((e) => e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden');
    const name = (e: HTMLElement) => e.dataset.testid ?? e.dataset.nav ?? e.className.split(' ')[0];
    const out = shown.filter((e) => e.getBoundingClientRect().left < 0 || e.getBoundingClientRect().right > window.innerWidth).map((e) => `${name(e)} outside`);
    shown.forEach((e, i) => shown.slice(i + 1).forEach((o) => {
      const a = e.getBoundingClientRect(), b = o.getBoundingClientRect();
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(`${name(e)} over ${name(o)}`);
    }));
    if (document.documentElement.scrollWidth > window.innerWidth) out.push('the page scrolls sideways');
    return out;
  });
}

const CASES: [string, boolean][] = ['/es/', '/en/', '/de/blog/'].flatMap((path): [string, boolean][] => [[path, false], [path, true]]);
if (BUILD_FEATURES.accounts) CASES.push(['/es/register/', true], ['/de/register/', true]);

for (const [path, login] of CASES) {
  test(`@smoke ${path} with sign-in ${login ? 'open' : 'closed'}: the star fits the header at every width and asks GitHub nothing`, async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (r) => { if (r.url().includes('api.github.com')) asked.push(r.url()); });
    await auth(page, login);
    await page.setViewportSize({ width: WIDTHS[0], height: 800 });
    await page.goto(path);
    await expect(page.locator('#prerender')).toHaveCount(0);
    await expect(page.locator('nav.site-header')).toHaveCount(1);
    await page.evaluate(() => document.fonts.ready);
    const star = page.getByTestId('nav-github-star');
    await expect(star).toHaveAttribute('href', 'https://github.com/lambdaclass/stabileo');
    await expect(star).toHaveText('★ GitHub');
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await expect.poll(() => clashes(page), { message: `${width} px` }).toEqual([]);
      if (width > 760) await expect(star, `${width} px`).toBeVisible();
    }
    expect(asked).toEqual([]);
  });
}
