import { BUILD_FEATURES, ACCOUNTS_SKIP_REASON } from './build-features';
import { test, expect } from './fixtures';
import type { Page, Route } from '@playwright/test';

test.skip(!BUILD_FEATURES.accounts, ACCOUNTS_SKIP_REASON);

const IDS = { meta_pixel_id: '123456789', gtm_container_id: 'GTM-ABC123', tiktok_pixel_id: 'CTESTPIXEL0123456789', x_pixel_id: 'oka17' };
const TRACKERS = /connect\.facebook\.net|googletagmanager\.com|analytics\.tiktok\.com|static\.ads-twitter\.com/;
const json = (r: Route, status: number, data: unknown) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

async function consented(page: Page, { gpc = false } = {}) {
  const trackers: string[] = [];
  await page.addInitScript((gpcOn) => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    if (gpcOn) Object.defineProperty(navigator, 'globalPrivacyControl', { get: () => true });
    localStorage.setItem('stabileo-feature-accounts', '1');
    localStorage.setItem('stabileo-start-card', 'off');
    localStorage.setItem('stb_ad_consent', JSON.stringify({ v: 'granted', at: Date.now() }));
  }, gpc);
  await page.context().route(TRACKERS, (r) => {
    trackers.push(new URL(r.request().url()).hostname);
    return r.abort();
  });
  await page.route('**/api/v1/marketing/tracking', (r) => json(r, 200, { data: IDS }));
  await page.route('**/api/v1/auth/config', (r) => json(r, 200, { user_login_enabled: true, google_login: true }));
  return trackers;
}

const state = (page: Page) =>
  page.evaluate(() => ({
    fbq: typeof (window as unknown as { fbq?: unknown }).fbq,
    dataLayer: Array.isArray((window as unknown as { dataLayer?: unknown[] }).dataLayer),
    cookie: document.cookie,
  }));

test.describe('@smoke trackers never start on an address they may not see', () => {
  test('a shared model: no SDK, no script, no stored visit; moving to an ordinary address loads them', async ({ page }) => {
    const trackers = await consented(page);
    await page.goto('/app/basic?utm_campaign=shared-model#data=N4IgdghgtgpiBcIDKA');
    await page.waitForFunction(() => document.readyState === 'complete');
    await page.waitForTimeout(1500);

    expect(trackers).toEqual([]);
    expect(await state(page)).toEqual({ fbq: 'undefined', dataLayer: false, cookie: expect.not.stringContaining('stb_visit') });

    await page.evaluate(() => history.replaceState(null, '', '/app/basic'));
    await expect.poll(() => trackers.slice().sort(), { timeout: 10_000 }).toEqual(expect.arrayContaining(['connect.facebook.net', 'www.googletagmanager.com']));
    expect((await state(page)).fbq).toBe('function');
  });

  test('an exam room: nothing starts, and its access code never lands in the stored visit', async ({ page }) => {
    const trackers = await consented(page);
    await page.goto('/app/exam/ABCD2345?utm_campaign=exam-link');
    await page.waitForFunction(() => document.readyState === 'complete');
    await page.waitForTimeout(1500);

    expect(trackers).toEqual([]);
    expect((await state(page)).fbq).toBe('undefined');

    await page.goto('/es/?utm_campaign=ordinary');
    await expect.poll(() => trackers.length, { timeout: 10_000 }).toBeGreaterThan(0);
    const cookie = decodeURIComponent((await state(page)).cookie);
    expect(cookie).toContain('ordinary');
    expect(cookie).not.toContain('ABCD2345');
  });

  test('Global Privacy Control holds over an earlier acceptance, on an ordinary page', async ({ page }) => {
    const trackers = await consented(page, { gpc: true });
    await page.goto('/es/');
    await page.waitForFunction(() => document.readyState === 'complete');
    await page.waitForTimeout(1500);
    expect(trackers).toEqual([]);
    expect((await state(page)).fbq).toBe('undefined');
  });
});
