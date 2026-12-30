import { BUILD_FEATURES, ACCOUNTS_SKIP_REASON } from './build-features';
import { test, expect } from './fixtures';
import type { Page, Route } from '@playwright/test';
import { readFileSync } from 'node:fs';

test.skip(!BUILD_FEATURES.accounts, ACCOUNTS_SKIP_REASON);

const ACCOUNT = {
  id: '6f1c2c0e-0000-4000-8000-000000000009',
  email: 'ada@example.invalid',
  name: 'Ada Example',
  company: null,
  job_title: null,
  country: null,
  locale: 'es',
  email_verified_at: null,
  inserted_at: '2026-10-27T12:00:00Z',
  sign_in_method: 'google',
  consents: { terms: { version: '2026-12-22', accepted_at: '2026-12-22T12:00:00Z' }, terms_current: true, usage_analytics: true, usage_analytics_decided: true, model_research: false },
};

const IMPACT = {
  account: { exists: true, active: true, admin: false, google: true },
  categories: [
    { key: 'profile', count: 1, action: 'delete' },
    { key: 'projects_active', count: 2, action: 'delete' },
    { key: 'sessions', count: 1, action: 'delete' },
  ],
  blockers: [], reviews: [], external: [], warnings: [], self_service: true,
};

const json = (route: Route, status: number, data: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
const body = (route: Route) => (route.request().postData() ? JSON.parse(route.request().postData()!) : undefined);

async function signedInEditor(page: Page, impact: Record<string, unknown> = {}, receipt: Record<string, unknown> = {}) {
  const calls = { reauthUrls: [] as string[], erasures: [] as Record<string, unknown>[], auth: [] as (string | undefined)[] };
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    if (sessionStorage.getItem('booted')) return;
    sessionStorage.setItem('booted', '1');
    localStorage.clear();
    localStorage.setItem('stabileo-start-card', 'off');
    localStorage.setItem('stabileo-lang', 'es');
    localStorage.setItem('stabileo-lang-manual', '1');
    localStorage.setItem('stabileo-feature-accounts', '1');
    localStorage.setItem('stabileo-refresh-token', 'refresh-0');
    localStorage.setItem('stabileo-autosave-marker', 'kept');
    localStorage.setItem('stabileo-install-id', 'install-e2e-0001');
    localStorage.setItem('stabileo-usage-consent', JSON.stringify({ choice: 'granted', version: '2026-12-22', at: '2026-12-22T00:00:00Z' }));
  });
  await page.route('**/api/v1/auth/config', (r) => json(r, 200, { user_login_enabled: true, terms_version: '2026-12-22', usage_telemetry_enabled: false, cloud_projects_enabled: true, google_login: true }));
  await page.route('**/api/v1/auth/refresh', (r) => json(r, 200, { access_token: 'access-1', refresh_token: 'refresh-1', expires_in: 900, account: ACCOUNT }));
  await page.route('**/api/v1/projects**', (r) => json(r, 200, { data: [], meta: { total: 0, used: 0, limit: 100, offset: 0, max_projects: 3, max_bytes: 1 } }));
  await page.route('**/api/v1/privacy/erasure/impact**', (r) => json(r, 200, { data: { ...IMPACT, ...impact } }));
  await page.context().route(/\/api\/v1\/auth\/google(\?|$)/, (r) => {
    const url = new URL(r.request().url());
    calls.reauthUrls.push(url.search);
    const attempt = url.searchParams.get('attempt') ?? '';
    return r.fulfill({ status: 302, headers: { location: `/oauth-callback.html?code=reauth-code-1&attempt=${attempt}` } });
  });
  await page.route('**/api/v1/privacy/erasure', (r) => {
    calls.erasures.push(body(r));
    calls.auth.push(r.request().headers().authorization);
    return json(r, 200, { data: { reference: 'K7QM-2XWP-A9RT', kind: 'erasure', status: 'executed', received_at: '2026-12-22T15:00:00Z', executed_at: '2026-12-22T15:00:01Z', confirmed: true, results: {}, review_reasons: [], pending: ['backups', 'mailbox', 'server_logs'], ...receipt } });
  });
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileo && window.__stabileo.solverReady(), null, { timeout: 45_000 });
  return calls;
}

test.describe('@smoke deleting the account from the profile', () => {
  test('shows what goes, asks for an explicit confirmation and a fresh Google confirmation, then forgets the account here', async ({ page }) => {
    const calls = await signedInEditor(page);
    await page.getByTestId('account-button').click();
    await page.getByTestId('profile-delete-account').click();

    const dialog = page.getByTestId('delete-account-dialog');
    await expect(dialog.getByTestId('delete-account-counts')).toContainText('2');
    await expect(dialog.getByTestId('delete-account-confirm')).toBeDisabled();

    await dialog.getByTestId('delete-account-cancel').click();
    await expect(dialog).toHaveCount(0);
    expect(calls.erasures).toEqual([]);

    await page.getByTestId('profile-delete-account').click();
    await dialog.getByTestId('delete-account-understood').check();
    await dialog.getByTestId('delete-account-confirm').click();

    await expect(dialog.getByTestId('delete-account-result')).toHaveAttribute('data-status', 'executed');
    await expect(dialog.getByTestId('delete-account-reference')).toHaveText('K7QM-2XWP-A9RT');
    expect(calls.reauthUrls[0]).toContain('purpose=reauth');
    expect(calls.erasures).toEqual([{ reauth_code: 'reauth-code-1', verifier: expect.any(String), confirm: true }]);
    expect(calls.auth[0]).toBe('Bearer access-1');

    const stored = await page.evaluate(() => ({
      token: localStorage.getItem('stabileo-refresh-token'),
      install: localStorage.getItem('stabileo-install-id'),
      consent: localStorage.getItem('stabileo-usage-consent'),
      kept: localStorage.getItem('stabileo-autosave-marker'),
    }));
    expect(stored).toEqual({ token: null, install: null, consent: null, kept: 'kept' });

    const download = page.waitForEvent('download');
    await dialog.getByTestId('delete-account-receipt').click();
    expect((await download).suggestedFilename()).toBe('stabileo-K7QM-2XWP-A9RT.txt');
  });

  for (const [what, receipt] of Object.entries({
    'waits for the record outside the server': { status: 'restricted', executed_at: null, confirmed: false },
    'is not yet in the record outside the server': { status: 'executed', confirmed: false },
  })) {
    test(`an erasure that ${what} is not told as finished`, async ({ page }) => {
      await signedInEditor(page, {}, receipt);
      await page.getByTestId('account-button').click();
      await page.getByTestId('profile-delete-account').click();
      const dialog = page.getByTestId('delete-account-dialog');
      await dialog.getByTestId('delete-account-understood').check();
      await dialog.getByTestId('delete-account-confirm').click();
      await expect(dialog.getByTestId('delete-account-result')).toContainText('La eliminación todavía no terminó');
      await expect(dialog.getByRole('heading')).toHaveText('Cerramos tu cuenta y una parte de la solicitud sigue en curso');
      const download = page.waitForEvent('download');
      await dialog.getByTestId('delete-account-receipt').click();
      const file = await (await download).path();
      expect(readFileSync(file, 'utf8')).toContain('En curso: cuenta cerrada');
    });
  }

  test('while erasures are only taken by mail, the profile says how and offers no button', async ({ page }) => {
    const calls = await signedInEditor(page, { self_service: false });
    await page.getByTestId('account-button').click();
    await page.getByTestId('profile-delete-account').click();
    const dialog = page.getByTestId('delete-account-dialog');
    await expect(dialog.getByTestId('delete-account-by-mail')).toContainText('contact@stabileo.com');
    await expect(dialog.getByTestId('delete-account-counts')).toContainText('2');
    await expect(dialog.getByTestId('delete-account-confirm')).toHaveCount(0);
    expect(calls.erasures).toEqual([]);
  });
});

async function landing(page: Page, path: string, open = true) {
  const posted: { body: Record<string, unknown>; auth: string | undefined }[] = [];
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    localStorage.setItem('stabileo-feature-accounts', '1');
  });
  await page.route('**/api/v1/auth/config', (r) => json(r, 200, { user_login_enabled: open, google_login: open }));
  await page.route('**/api/v1/privacy/requests', (r) => {
    posted.push({ body: body(r), auth: r.request().headers().authorization });
    return json(r, 201, { data: { reference: 'BAJA-2026-XYZ9', kind: body(r).kind, received_at: '2026-12-22T15:00:00Z' } });
  });
  await page.goto(path);
  return posted;
}

test.describe('@smoke cancelling the service and withdrawing', () => {
  test('both buttons are on the first screen, need no account, and answer at once with a code to keep', async ({ page }) => {
    const posted = await landing(page, '/es/');
    const top = page.getByTestId('consumer-links-top');
    const cancel = top.getByTestId('consumer-cancel-service');
    await expect(cancel).toBeInViewport();
    await expect(cancel).toHaveText('BOTÓN DE BAJA DE SERVICIO');
    await expect(top.getByTestId('consumer-withdraw')).toHaveText('BOTÓN DE ARREPENTIMIENTO');
    await expect(page.locator('.site-header').getByTestId('consumer-cancel-service')).toHaveCount(0);
    const footer = page.getByTestId('consumer-links-footer');
    await expect(footer.getByTestId('consumer-cancel-service')).toHaveText('BOTÓN DE BAJA DE SERVICIO');
    await expect(footer.getByTestId('consumer-withdraw')).toHaveText('BOTÓN DE ARREPENTIMIENTO');

    await cancel.click();
    const dialog = page.getByTestId('service-request-dialog');
    await expect(dialog).toHaveAttribute('data-kind', 'cancellation');
    await dialog.getByTestId('service-request-email').fill('client@example.invalid');
    await dialog.getByTestId('service-request-submit').click();

    await expect(dialog.getByTestId('service-request-reference')).toHaveText('BAJA-2026-XYZ9');
    expect(posted).toEqual([{ body: { kind: 'cancellation', email: 'client@example.invalid', locale: 'es' }, auth: undefined }]);
    const download = page.waitForEvent('download');
    await dialog.getByTestId('service-request-download').click();
    expect((await download).suggestedFilename()).toBe('stabileo-BAJA-2026-XYZ9.txt');
  });

  test('on a phone too, and the Italian withdrawal function reads as the law names it', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 780 });
    const posted = await landing(page, '/it/');
    const withdraw = page.getByTestId('consumer-links-top').getByTestId('consumer-withdraw');
    await expect(withdraw).toBeInViewport();
    await expect(withdraw).toHaveText('Recedere dal contratto qui');

    await withdraw.press('Enter');
    const dialog = page.getByTestId('service-request-dialog');
    await expect(dialog.getByTestId('service-request-email')).toBeFocused();
    await dialog.getByTestId('service-request-email').fill('cliente@example.invalid');
    await dialog.getByTestId('service-request-name').fill('Cliente');
    await dialog.getByTestId('service-request-contract').fill('Abbonamento PRO');
    await dialog.getByTestId('service-request-details').fill('Recesso entro i quattordici giorni');
    await expect(dialog.getByTestId('service-request-submit')).toHaveText('Conferma recesso');
    await dialog.getByTestId('service-request-submit').click();
    await expect(dialog.getByTestId('service-request-done')).toBeVisible();
    expect(posted[0].body).toEqual({
      kind: 'withdrawal',
      email: 'cliente@example.invalid',
      name: 'Cliente',
      contract: 'Abbonamento PRO',
      details: 'Recesso entro i quattordici giorni',
      locale: 'it',
    });

    const download = page.waitForEvent('download');
    await dialog.getByTestId('service-request-download').click();
    const receipt = await (await download).createReadStream().then(async (stream) => {
      let text = '';
      for await (const chunk of stream) text += chunk.toString('utf8');
      return text;
    });
    for (const sent of ['BAJA-2026-XYZ9', 'cliente@example.invalid', 'Cliente', 'Abbonamento PRO', 'Recesso entro i quattordici giorni', '12:00', 'Stabileo SAS']) expect(receipt).toContain(sent);
    expect(receipt).toContain('Ti inviamo anche questa conferma');
  });
});

test.describe('@smoke where cancelling and withdrawing can be asked for', () => {
  const SCREENS = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 780 } };

  async function asksFrom(page: Page, links: ReturnType<Page['getByTestId']>, posted: { body: Record<string, unknown> }[]) {
    for (const [button, kind] of [['consumer-cancel-service', 'cancellation'], ['consumer-withdraw', 'withdrawal']] as const) {
      await expect(links.getByTestId(button)).toBeInViewport({ ratio: 1 });
      await links.getByTestId(button).click();
      const dialog = page.getByTestId('service-request-dialog');
      await expect(dialog).toHaveAttribute('data-kind', kind);
      await dialog.getByTestId('service-request-email').fill('client@example.invalid');
      await dialog.getByTestId('service-request-submit').click();
      await expect(dialog.getByTestId('service-request-reference')).toHaveText('BAJA-2026-XYZ9');
      expect(posted.at(-1)?.body.kind).toBe(kind);
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(links).toBeVisible();
    }
  }

  for (const [screen, size] of Object.entries(SCREENS)) {
    for (const open of [true, false]) {
      const signUps = open ? 'sign-ups open' : 'sign-ups closed';

      for (const path of ['/es/', '/register']) {
        test(`${path} on ${screen}, ${signUps}: on the first screen, outside the header, without widening the page`, async ({ page }) => {
          await page.setViewportSize(size);
          const posted = await landing(page, path, open);
          const links = page.getByTestId('consumer-links-top');
          await asksFrom(page, links, posted);
          const header = await page.locator('.site-header').boundingBox();
          const top = await links.boundingBox();
          expect(top!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
          expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
        });
      }

      test(`the editor opened directly on ${screen}, ${signUps}: in the contact menu`, async ({ page }) => {
        await page.setViewportSize(size);
        await page.addInitScript(() => localStorage.setItem('stabileo-start-card', 'off'));
        const posted = await landing(page, '/app/basic?e2e=1', open);
        await page.getByTestId('contact-open').click();
        await asksFrom(page, page.getByTestId('consumer-links-menu'), posted);
      });
    }

    test(`the editor's sign-up dialog on ${screen}: next to what is being accepted`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.addInitScript(() => localStorage.setItem('stabileo-start-card', 'off'));
      const posted = await landing(page, '/app/basic?e2e=1');
      await page.getByTestId('account-button').click();
      const dialog = page.getByTestId('auth-dialog');
      await asksFrom(page, dialog.getByTestId('consumer-links-menu'), posted);
      await expect(dialog).toBeVisible();
    });
  }
});
