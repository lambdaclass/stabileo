/**
 * The welcome a new account gets, once, and the PRO walkthroughs, driven to their last card.
 *
 * Every card is checked against the screen it is shown on: its target visible and the card not
 * lying over it. A walkthrough that points at nothing darkens the screen and carries on, which is
 * how the old tour rotted, so that check runs on every card here rather than on the first few.
 */

import { test, expect } from './fixtures';

type Page = import('@playwright/test').Page;

const WELCOME_KEY = 'stabileo-welcome-pending';

async function boot(page: Page, path: string, opts: { welcome?: boolean } = {}) {
  await page.addInitScript(({ key, welcome }) => {
    if (sessionStorage.getItem('onboarding-boot')) return;
    sessionStorage.setItem('onboarding-boot', '1');
    localStorage.setItem('stabileo-lang', 'en');
    localStorage.setItem('stabileo-lang-manual', '1');
    if (welcome) localStorage.setItem(key, '1');
  }, { key: WELCOME_KEY, welcome: !!opts.welcome });
  await page.goto(`${path}?e2e=1`);
  await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 45_000 });
  await expect.poll(() => page.evaluate(() => window.__stabileo?.solverReady() ?? false), { timeout: 45_000 }).toBe(true);
}

const step = (page: Page) => page.evaluate(() => window.__stabileo.tourStep());

/** The card is on screen, its target too, and the card does not cover more than a sliver of it. */
async function checkCard(page: Page, where: string) {
  const info = (await step(page))!;
  const card = (await page.locator('.tour-card').boundingBox())!;
  const vp = page.viewportSize()!;
  expect(card.x >= 0 && card.y >= 0 && card.x + card.width <= vp.width + 1 && card.y + card.height <= vp.height + 1, `${where}/${info.id}: card inside the window`).toBe(true);
  if (info.target === 'none') return info;
  const target = page.locator(info.target).first();
  await expect(target, `${where}/${info.id} → ${info.target}`).toBeVisible();
  const t = (await target.boundingBox())!;
  const ox = Math.max(0, Math.min(card.x + card.width, t.x + t.width) - Math.max(card.x, t.x));
  const oy = Math.max(0, Math.min(card.y + card.height, t.y + t.height) - Math.max(card.y, t.y));
  const covered = (ox * oy) / Math.max(1, t.width * t.height);
  if (t.width * t.height < vp.width * vp.height * 0.5) {
    expect(covered, `${where}/${info.id}: the card covers ${Math.round(covered * 100)} % of what it points at`).toBeLessThan(0.25);
  }
  return info;
}

/** Walk a walkthrough to its end the way a reader does: Next, or the card's own action when it waits. */
async function walk(page: Page, where: string): Promise<string[]> {
  const seen: string[] = [];
  for (let guard = 0; guard < 40; guard++) {
    const info = await step(page);
    if (!info) break;
    if (seen.at(-1) !== info.id) {
      await page.waitForTimeout(700);
      await checkCard(page, where);
      seen.push(info.id);
    }
    const finish = page.locator('.tour-card .tour-finish');
    if (await finish.count()) { await finish.click(); break; }
    const action = page.locator('.tour-card .tour-action:not(.tour-more)');
    const next = page.locator('.tour-card .tour-next');
    if (await action.count() && !(await next.count())) await action.first().click();
    else await next.click();
    await expect.poll(async () => (await step(page))?.id ?? null, { timeout: 30_000, message: `${where}: stuck on ${info.id}` }).not.toBe(info.id);
  }
  return seen;
}

test.describe('@smoke the welcome a new account gets', () => {
  test('shown on the first open after sign-up, and only then', async ({ page }) => {
    await boot(page, '/app/basic', { welcome: true });
    await expect.poll(async () => (await step(page))?.id ?? null, { timeout: 15_000 }).toBe('hello');
    expect(await page.evaluate((k) => localStorage.getItem(k), WELCOME_KEY), 'taken when shown').toBeNull();
    await page.locator('.tour-card .tour-skip').click();
    await page.reload();
    await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 45_000 });
    await page.waitForTimeout(2500);
    expect(await step(page), 'not shown a second time').toBeNull();
  });

  test('no welcome without a new account', async ({ page }) => {
    await boot(page, '/app/basic');
    await page.waitForTimeout(2500);
    expect(await step(page)).toBeNull();
  });
});

test.describe('@slow the welcome, card by card', () => {
  for (const [label, path, size] of [
    ['Basic, desktop', '/app/basic', { width: 1440, height: 900 }],
    ['PRO, desktop', '/app/pro', { width: 1440, height: 900 }],
    ['Basic, phone', '/app/basic', { width: 390, height: 844 }],
  ] as const) {
    test(`${label}: shown once after sign-up, every card on something that is there`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize(size);
      await boot(page, path, { welcome: true });
      await expect.poll(async () => (await step(page))?.id ?? null, { timeout: 15_000 }).toBe('hello');
      expect(await page.evaluate((k) => localStorage.getItem(k), WELCOME_KEY), 'taken when shown').toBeNull();

      const seen = await walk(page, label);
      expect(seen[0]).toBe('hello');
      expect(seen).toContain('modes');
      expect(seen).toContain('file');
      expect(seen.at(-1)).toBe('done');

      await page.reload();
      await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 45_000 });
      await page.waitForTimeout(2500);
      expect(await step(page), 'not shown a second time').toBeNull();
    });
  }

  test('its last card starts the PRO tour in a PRO tab of its own', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await boot(page, '/app/basic', { welcome: true });
    await expect.poll(async () => (await step(page))?.id ?? null, { timeout: 15_000 }).toBe('hello');
    for (let i = 0; i < 10 && (await step(page))?.id !== 'done'; i++) {
      await page.locator('.tour-card .tour-next').click();
      await page.waitForTimeout(500);
    }
    await page.locator('.tour-card .tour-more').filter({ hasText: /PRO/ }).click();
    await expect.poll(async () => (await step(page))?.id ?? null, { timeout: 20_000 }).toBe('welcome');
    await expect(page).toHaveURL(/\/app\/pro/);
  });
});

test.describe('@smoke the tutorials menu', () => {
  test('lists the welcome and the PRO walkthroughs, PRO first while in PRO', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await boot(page, '/app/pro');
    await page.getByTestId('tb-file').click();
    await page.getByTestId('tb-tutorials').click();
    const dialog = page.getByTestId('tutorials-dialog');
    for (const id of ['welcome', 'pro-tour', 'pro-building', 'pro-loads', 'pro-analysis']) {
      await expect(dialog.getByTestId(`demo-${id}`)).toBeEnabled();
    }
    const order = await dialog.locator('[data-testid^="demo-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
    expect(order.indexOf('demo-pro-tour')).toBeLessThan(order.indexOf('demo-basics-2d'));
  });

  test('on a phone the PRO walkthroughs say they need a computer', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await boot(page, '/app/basic');
    await page.getByTestId('hdr-project').click();
    await page.getByTestId('tb-tutorials').click();
    await expect(page.getByTestId('demo-pro-building')).toBeDisabled();
    await expect(page.getByTestId('demo-welcome')).toBeEnabled();
  });
});

test.describe('@slow the PRO walkthroughs, card by card', () => {
  for (const id of ['pro-tour', 'pro-building', 'pro-loads', 'pro-analysis']) {
    test(`${id}: reaches its last card with every target on screen`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width: 1440, height: 900 });
      await boot(page, '/app/basic');
      await page.getByTestId('tb-file').click();
      await page.getByTestId('tb-tutorials').click();
      await page.getByTestId(`demo-${id}`).click();
      await expect.poll(async () => (await step(page))?.id ?? null, { timeout: 20_000 }).toBe('welcome');
      await expect(page).toHaveURL(/\/app\/pro/);

      const seen = await walk(page, id);
      expect(seen.at(-1)).toBe('done');
      if (id === 'pro-building') {
        expect(seen).toEqual(expect.arrayContaining(['storeys', 'axes', 'columns', 'beams', 'slabs', 'review']));
      }
      if (id === 'pro-tour' || id === 'pro-analysis') expect(seen).toContain('solve');
    });
  }

  test('pro-loads: leaving it half-way closes the generator it opened', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await boot(page, '/app/basic');
    for (const leave of ['Escape', 'skip'] as const) {
      await page.getByTestId('tb-file').click();
      await page.getByTestId('tb-tutorials').click();
      await page.getByTestId('demo-pro-loads').click();
      await expect.poll(async () => (await step(page))?.id ?? null, { timeout: 20_000 }).toBe('welcome');
      for (let i = 0; i < 10 && (await step(page))?.id !== 'dead'; i++) {
        const id = (await step(page))?.id;
        await page.waitForTimeout(700);
        const action = page.locator('.tour-card .tour-action:not(.tour-more)');
        if (await action.count() && !(await page.locator('.tour-card .tour-next').count())) await action.first().click();
        else await page.locator('.tour-card .tour-next').click();
        await expect.poll(async () => (await step(page))?.id ?? null, { timeout: 30_000 }).not.toBe(id);
      }
      await expect(page.getByTestId('al-cancel')).toBeVisible();
      if (leave === 'Escape') await page.keyboard.press('Escape');
      else await page.locator('.tour-card .tour-skip').click();
      await expect.poll(() => step(page)).toBeNull();
      await expect(page.getByTestId('al-cancel'), `left with ${leave}`).toHaveCount(0);
    }
  });
});
