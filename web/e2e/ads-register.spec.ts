import { BUILD_FEATURES, ACCOUNTS_SKIP_REASON } from './build-features';
import { test, expect } from './fixtures';
import type { Page, Route } from '@playwright/test';
import { createHash } from 'node:crypto';

test.skip(!BUILD_FEATURES.accounts, ACCOUNTS_SKIP_REASON);

const ACCOUNT = {
  id: '6f1c2c0e-0000-4000-8000-0000000000ad',
  email: 'ada@gmail.test',
  name: 'Ada Lovelace',
  company: null,
  job_title: null,
  country: null,
  locale: 'es',
  email_verified_at: '2026-11-02T12:00:00Z',
  inserted_at: '2026-11-02T12:00:00Z',
  consents: { terms: { version: '2026-10-27', accepted_at: '2026-11-02T12:00:00Z' }, terms_current: true, usage_analytics: true, model_research: true },
};

const SESSION = { access_token: 'access-1', refresh_token: 'refresh-1', expires_in: 900, account: ACCOUNT };

interface Backend {
  attempts: string[];
  register: Record<string, unknown>[];
  trackers: string[];
}

const META_AND_GOOGLE = { meta_pixel_id: '123456789', gtm_container_id: 'GTM-ABC123' };

async function boot(page: Page, query: string, ids: Record<string, string | null> = META_AND_GOOGLE): Promise<Backend> {
  const backend: Backend = { attempts: [], register: [], trackers: [] };
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    try {
      if (sessionStorage.getItem('booted')) return;
      sessionStorage.setItem('booted', '1');
      localStorage.clear(); localStorage.setItem('stabileo-start-card', 'off'); localStorage.setItem('stabileo-panel-side', 'right'); localStorage.setItem('stabileo-panel-open', 'closed');
      localStorage.setItem('stabileo-lang', 'es');
      localStorage.setItem('stabileo-lang-manual', '1');
      localStorage.setItem('stabileo-feature-accounts', '1');
    } catch {
      /* storage blocked */
    }
  });
  const body = (r: Route) => (r.request().postData() ? JSON.parse(r.request().postData()!) : undefined);
  const json = (r: Route, status: number, data: unknown) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

  await page.context().route(/connect\.facebook\.net|googletagmanager\.com|analytics\.tiktok\.com|static\.ads-twitter\.com/, (r) => {
    backend.trackers.push(r.request().url());
    return r.abort();
  });
  await page.route('**/api/v1/marketing/tracking', (r) => json(r, 200, { data: ids }));
  await page.route('**/api/v1/marketing/activity', (r) => json(r, 200, { data: { recorded: [] } }));
  await page.route('**/api/v1/auth/config', (r) =>
    json(r, 200, { user_login_enabled: true, terms_version: '2026-10-27', usage_telemetry_enabled: false, cloud_projects_enabled: true, save_requires_account: true, google_login: true }),
  );
  await page.context().route(/\/api\/v1\/auth\/google(\?|$)/, (r) => {
    const attempt = new URL(r.request().url()).searchParams.get('attempt') ?? '';
    backend.attempts.push(attempt);
    return r.fulfill({ status: 302, headers: { location: `/oauth-callback.html?code=code-1&attempt=${attempt}` } });
  });
  await page.route('**/api/v1/auth/google/exchange', (r) => {
    const b = body(r);
    const attempt = createHash('sha256').update(b.verifier ?? '').digest('base64url');
    if (!backend.attempts.includes(attempt)) return json(r, 401, { error: 'invalid_or_expired_code', message: 'expired' });
    return json(r, 200, { signup_required: true, signup_token: 'signup-1', email: 'ada@gmail.test', name: 'Ada Lovelace' });
  });
  await page.route('**/api/v1/auth/google/register', (r) => {
    backend.register.push(body(r));
    return json(r, 201, SESSION);
  });
  await page.route('**/api/v1/auth/refresh', (r) => json(r, 200, SESSION));
  await page.route('**/api/v1/insights/events', (r) => json(r, 202, { accepted: 0, rejected: 0, enabled: false }));
  await page.goto(`/es/register/${query}`);
  return backend;
}

test.describe('the ads sign-up page', () => {
  test('from a Meta ad: one click to Google, the terms, an account that carries its ad, and the editor on the portal frame', async ({ page }) => {
    const backend = await boot(page, '?utm_source=ig&utm_medium=paid&utm_campaign=120210&utm_term=120220&utm_content=120230&fbclid=IwAR123');
    await expect(page.getByTestId('register-page')).toBeVisible();
    // The prerendered page carries the tag and the component adds its own once mounted: every one must say noindex.
    const robots = await page.locator('meta[name="robots"]').evaluateAll((tags) => tags.map((m) => m.getAttribute('content')));
    expect(robots.length).toBeGreaterThan(0);
    expect(robots.every((c) => /noindex/.test(c ?? ''))).toBe(true);
    expect(backend.trackers).toEqual([]);
    await page.getByTestId('ad-consent-accept').click();
    await expect(page.getByTestId('ad-consent')).toHaveCount(0);

    await page.getByTestId('register-cta-hero').click();
    await expect(page.getByTestId('register-terms-email')).toContainText('ada@gmail.test');
    await expect(page.getByTestId('register-terms-submit')).toBeDisabled();
    await page.getByTestId('register-accept-terms').check();
    await page.getByTestId('register-terms-submit').click();

    await expect(page).toHaveURL(/\/app\/basic\?example=portal-frame/);
    expect(backend.register).toHaveLength(1);
    const sent = backend.register[0] as { source: Record<string, string>; attribution: Record<string, unknown>; accept_terms: boolean };
    expect(sent.accept_terms).toBe(true);
    expect(sent.source).toMatchObject({ utm_source: 'ig', utm_medium: 'paid', utm_campaign: '120210', utm_term: '120220', utm_content: '120230', fbclid: 'IwAR123', landing: '/es/register/', trigger: 'register.hero' });
    expect(sent.attribution.consent).toBe(true);
    expect(sent.attribution.fbc).toMatch(/^fb\.1\.\d+\.IwAR123$/);

    const queue = await page.evaluate(() => (window as unknown as { fbq?: { queue: unknown[] } }).fbq?.queue ?? []);
    expect(queue).toEqual(expect.arrayContaining([
      ['set', 'autoConfig', false, '123456789'],
      ['trackCustom', 'SignUpClick', { placement: 'hero' }],
      ['track', 'CompleteRegistration', {}, { eventID: createHash('sha256').update(ACCOUNT.id).digest('hex') }],
    ]));
    const layer = await page.evaluate(() => (window as unknown as { dataLayer?: Record<string, unknown>[] }).dataLayer ?? []);
    expect(layer).toEqual(expect.arrayContaining([expect.objectContaining({ event: 'sign_up', event_id: createHash('sha256').update(ACCOUNT.id).digest('hex'), utm_campaign: '120210' })]));
    expect(backend.trackers.some((u) => u.includes('fbevents.js'))).toBe(true);
  });

  test('from a TikTok ad, with the TikTok and X pixels set: the account carries its click id and both pixels get the sign-up', async ({ page }) => {
    const backend = await boot(page, '?utm_source=tiktok&utm_medium=paid&utm_campaign=c9&ttclid=E.C.P.abc123', {
      meta_pixel_id: null,
      gtm_container_id: null,
      tiktok_pixel_id: 'CTESTPIXEL0123456789',
      x_pixel_id: 'oka17',
      x_sign_up_event_id: 'tw-oka17-ol288',
      x_first_save_event_id: null,
    });
    await expect(page.getByTestId('register-page')).toBeVisible();
    expect(backend.trackers).toEqual([]);
    expect(await page.evaluate(() => 'ttq' in window || 'twq' in window)).toBe(false);
    await page.getByTestId('ad-consent-accept').click();
    await expect(page.getByTestId('ad-consent')).toHaveCount(0);

    await page.getByTestId('register-cta-hero').click();
    await page.getByTestId('register-accept-terms').check();
    await page.getByTestId('register-terms-submit').click();
    await expect(page).toHaveURL(/\/app\/basic\?example=portal-frame/);

    const sent = backend.register[0] as { source: Record<string, string>; attribution: Record<string, unknown> };
    expect(sent.source).toMatchObject({ utm_source: 'tiktok', utm_medium: 'paid', utm_campaign: 'c9', ttclid: 'E.C.P.abc123', trigger: 'register.hero' });
    expect(sent.attribution).toMatchObject({ consent: true, ttclid: 'E.C.P.abc123' });

    const eventId = createHash('sha256').update(ACCOUNT.id).digest('hex');
    const tiktok = await page.evaluate(() => Array.from((window as unknown as { ttq?: unknown[] }).ttq ?? []));
    expect(tiktok).toEqual(expect.arrayContaining([
      ['page'],
      ['track', 'SignUpClick', { placement: 'hero' }],
      ['track', 'CompleteRegistration', {}, { event_id: eventId }],
    ]));
    const x = await page.evaluate(() => (window as unknown as { twq?: { queue: unknown[] } }).twq?.queue ?? []);
    expect(x).toEqual(expect.arrayContaining([
      ['set', 'autoConfig', 'false', 'oka17'],
      ['config', 'oka17'],
      ['event', 'tw-oka17-ol288', { conversion_id: eventId }],
    ]));
    expect(backend.trackers.some((u) => u.includes('analytics.tiktok.com/i18n/pixel/events.js?sdkid=CTESTPIXEL0123456789'))).toBe(true);
    expect(backend.trackers.some((u) => u.includes('static.ads-twitter.com/uwt.js'))).toBe(true);
    expect(backend.trackers.some((u) => u.includes('facebook') || u.includes('googletagmanager'))).toBe(false);
  });

  test('from a Meta ad to the first result: usage starts off and is shared when ticked, and the first solve is one Activation, with the id the server sends', async ({ page }) => {
    const backend = await boot(page, '?utm_source=fb&utm_medium=paid&utm_campaign=120210&fbclid=IwAR123');
    const activity: { milestones?: string[] }[] = [];
    const seen = new Set<string>();
    await page.route('**/api/v1/marketing/activity', (r) => {
      const sent = JSON.parse(r.request().postData() ?? '{}') as { milestones?: string[] };
      activity.push(sent);
      const fresh = (sent.milestones ?? []).filter((m) => !seen.has(m));
      fresh.forEach((m) => seen.add(m));
      const activates = fresh.includes('first_analysis') && !seen.has('activation');
      if (activates) seen.add('activation');
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { recorded: activates ? [...fresh, 'activation'] : fresh } }) });
    });
    await page.getByTestId('ad-consent-accept').click();
    await page.evaluate(() => localStorage.setItem('stabileo-tutorials-done', '["welcome"]'));

    await page.getByTestId('register-cta-hero').click();
    await expect(page.getByTestId('register-share-usage')).not.toBeChecked();
    await page.getByTestId('register-share-usage').check();
    await page.getByTestId('register-accept-terms').check();
    await page.getByTestId('register-terms-submit').click();
    await expect(page).toHaveURL(/\/app\/basic\?example=portal-frame/);
    expect((backend.register[0] as { usage_analytics: boolean }).usage_analytics).toBe(true);

    const solve = page.getByTestId('rb-cmd-solve');
    await expect(solve).toBeVisible({ timeout: 45_000 });
    await expect.poll(async () => {
      if (!activity.some((a) => a.milestones?.includes('first_analysis'))) await solve.click();
      return activity.some((a) => a.milestones?.includes('first_analysis'));
    }, { timeout: 60_000, intervals: [3000] }).toBe(true);

    const eventID = `activation-${createHash('sha256').update(ACCOUNT.id).digest('hex')}`;
    await expect.poll(() => page.evaluate(() => (window as unknown as { fbq?: { queue: unknown[] } }).fbq?.queue ?? [])).toEqual(
      expect.arrayContaining([['trackCustom', 'Activation', { via: 'solve' }, { eventID }]]),
    );
    await solve.click();
    await page.waitForTimeout(1500);
    const queue = await page.evaluate(() => (window as unknown as { fbq?: { queue: unknown[][] } }).fbq?.queue ?? []);
    expect(queue.filter((call) => call[1] === 'Activation')).toHaveLength(1);
  });

  test('declining advertising cookies: no tracker, no cookie, and the account keeps only what in the page asked for it', async ({ page }) => {
    const backend = await boot(page, '?utm_source=ig&utm_medium=paid&utm_campaign=120210&fbclid=IwAR123');
    await page.getByTestId('ad-consent-decline').click();
    await expect(page.getByTestId('ad-consent')).toHaveCount(0);

    await page.getByTestId('register-cta-hero').click();
    await page.getByTestId('register-accept-terms').check();
    await page.getByTestId('register-terms-submit').click();
    await expect(page).toHaveURL(/\/app\/basic\?example=portal-frame/);

    const sent = backend.register[0] as { source: Record<string, string>; attribution: Record<string, unknown> };
    expect(sent.source).toEqual({ trigger: 'register.hero' });
    expect(sent.attribution).toEqual({});
    expect(backend.trackers).toEqual([]);
    const cookies = await page.context().cookies();
    expect(cookies.map((c) => c.name)).not.toContain('stb_visit');
    expect(await page.evaluate(() => 'fbq' in window)).toBe(false);
  });

  test('the hero shows the landing\'s rotating figures, and the brand leads to the landing', async ({ page }) => {
    await boot(page, '');
    await expect(page.locator('[data-testid="register-page"] .hero-fig-switch button')).toHaveCount(7);
    await expect(page.locator('[data-testid="register-page"] .rg-features li')).toHaveCount(2);
    await page.locator('.nav-brand').click();
    await expect(page).toHaveURL(/\/es\/$/);
    await expect(page.locator('[data-section="hero"] #hero-title')).toBeVisible();
  });

  test('the wheel scrolls down to the editor, which loads only when asked, on the portal frame', async ({ page }) => {
    await boot(page, '');
    await expect(page.getByTestId('register-editor')).toHaveCount(0);
    await page.mouse.move(640, 400);
    await page.mouse.wheel(0, 1600);
    await expect(page.getByTestId('register-open-editor')).toBeInViewport();
    await page.getByTestId('register-open-editor').click();
    await expect(page.getByTestId('register-editor')).toHaveAttribute('src', /\/app\/basic\?(embed&)?example=portal-frame/);
  });

  test('closing the Google window leaves the page as it was, with nothing sent', async ({ page }) => {
    const backend = await boot(page, '');
    await page.context().unroute(/\/api\/v1\/auth\/google(\?|$)/);
    await page.context().route(/\/api\/v1\/auth\/google(\?|$)/, (r) => r.fulfill({ status: 302, headers: { location: '/oauth-callback.html?error=provider_error' } }));
    await page.getByTestId('register-cta-final').click();
    await expect(page.getByTestId('register-error')).toBeVisible();
    await expect(page.getByTestId('register-terms')).toHaveCount(0);
    expect(backend.register).toEqual([]);
    await expect(page).toHaveURL(/\/es\/register\//);
  });
});
