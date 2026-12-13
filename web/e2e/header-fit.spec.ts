import { test, expect, type Page } from './fixtures';

const ACCOUNT = {
  id: '6f1c2c0e-0000-4000-8000-000000000001', email: 'b@example.com', name: 'Bautista Chesta', company: null, job_title: null,
  country: null, locale: 'es', email_verified_at: null, inserted_at: '2026-10-27T12:00:00Z',
  consents: { terms: { version: '2026-10-27', accepted_at: '2026-10-27T12:00:00Z' }, terms_current: true, usage_analytics: false, model_research: false },
};

async function signedIn(page: Page) {
  const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route('**/api/v1/auth/config', (r) => r.fulfill(json({ user_login_enabled: true, terms_version: '2026-10-27', usage_telemetry_enabled: false, cloud_projects_enabled: true, save_requires_account: false, google_login: true })));
  await page.route('**/api/v1/auth/refresh', (r) => r.fulfill(json({ access_token: 'a', refresh_token: 'r', expires_in: 900, account: ACCOUNT })));
  await page.addInitScript(() => {
    localStorage.setItem('stabileo-refresh-token', 'refresh-0');
    localStorage.setItem('stabileo-lang', 'es');
    localStorage.setItem('stabileo-lang-manual', '1');
  });
}

/** Every control of the header inside it, none overlapping another, and the tab's name readable in the switcher. */
async function layout(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const header = document.querySelector('header.app-header') as HTMLElement;
    const hb = header.getBoundingClientRect();
    const shown = [...header.querySelectorAll<HTMLElement>('button, a, select')]
      .filter((e) => e.offsetParent !== null && e.getBoundingClientRect().width > 0)
      .filter((e, _, all) => !all.some((o) => o !== e && o.contains(e)));
    const name = (e: HTMLElement) => e.dataset.testid || e.className.toString().split(' ')[0];
    const out: string[] = [];
    for (const e of shown) {
      const r = e.getBoundingClientRect();
      if (r.left < hb.left - 1 || r.right > hb.right + 1) out.push(`${name(e)} outside`);
    }
    for (let i = 0; i < shown.length; i++) for (let j = i + 1; j < shown.length; j++) {
      const a = shown[i].getBoundingClientRect(), b = shown[j].getBoundingClientRect();
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(`${name(shown[i])} over ${name(shown[j])}`);
    }
    const tabName = header.querySelector<HTMLElement>('[data-testid="tab-switcher"] .mts-name');
    if (!tabName || tabName.getBoundingClientRect().width < 40) out.push('tab name hidden');
    return out;
  });
}

test.describe('@smoke the editor header at every desktop width', () => {
  for (const mode of ['basic', 'pro']) {
    test(`${mode}: signed in, nothing leaves the header and the tab keeps its name`, async ({ page }) => {
      await signedIn(page);
      await page.goto(`/app/${mode}?e2e=1`);
      await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 60_000 });
      await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
      await expect(page.getByTestId('account-button')).toContainText('Bautista Chesta');
      for (const width of [800, 900, 1024, 1100, 1180, 1246, 1280, 1366, 1440, 1920]) {
        await page.setViewportSize({ width, height: 800 });
        await expect.poll(() => layout(page), { message: `${width} px` }).toEqual([]);
        for (const id of ['theme-toggle', 'ai-open', 'contact-open', mode === 'pro' ? 'pro-settings' : 'rb-settings']) {
          await expect(page.locator('header').getByTestId(id), `${id} at ${width} px`).toBeVisible();
        }
      }
    });
  }

  test('the title bar says Contactanos, small, and opens the comment form the contact menu opens', async ({ page }) => {
    await signedIn(page);
    await page.setViewportSize({ width: 1920, height: 900 });
    await page.goto('/app/basic?e2e=1');
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 60_000 });
    const button = page.getByTestId('tb-feedback');
    await expect(button).toHaveText('Contactanos');
    expect((await button.boundingBox())!.height).toBeLessThanOrEqual(26);
    await button.click();
    await expect(page.getByTestId('feedback-dialog')).toBeVisible();
    await page.getByTestId('feedback-dialog').getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(page.getByTestId('feedback-dialog')).toHaveCount(0);
    await page.getByTestId('contact-open').click();
    await expect(page.getByTestId('contact-feedback')).toHaveText('Enviar un comentario');
    await page.getByTestId('contact-feedback').click();
    await expect(page.getByTestId('feedback-dialog')).toBeVisible();
  });
});
