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

async function boot(page: Page, path: string, opts: { welcome?: boolean; done?: string[] } = {}) {
  await page.addInitScript(({ key, welcome, done }) => {
    if (sessionStorage.getItem('onboarding-boot')) return;
    sessionStorage.setItem('onboarding-boot', '1');
    localStorage.setItem('stabileo-lang', 'en');
    localStorage.setItem('stabileo-lang-manual', '1');
    if (welcome) localStorage.setItem(key, '1');
    if (done.length) localStorage.setItem('stabileo-tutorials-done', JSON.stringify(done));
  }, { key: WELCOME_KEY, welcome: !!opts.welcome, done: opts.done ?? [] });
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

async function openTutorials(page: Page) {
  await page.getByTestId('tb-file').click();
  await page.getByTestId('tb-tutorials').click();
  return page.getByTestId('tutorials-dialog');
}

const listed = (dialog: import('@playwright/test').Locator) =>
  dialog.locator('[data-testid^="demo-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.slice(5)));

test.describe('@smoke the tutorials menu', () => {
  test('opens on the tab of the mode in use, with Basic and PRO apart and in the order to take them', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await boot(page, '/app/pro');
    const dialog = await openTutorials(page);
    await expect(dialog.getByTestId('tutorials-tab-pro')).toHaveAttribute('aria-selected', 'true');
    expect(await listed(dialog)).toEqual(['welcome', 'pro-tour', 'pro-building', 'pro-loads', 'pro-analysis']);
    await dialog.getByTestId('tutorials-tab-basic').click();
    expect(await listed(dialog)).toEqual(['welcome', 'basics-2d', 'modelling-2d', 'navigation', 'results', 'basics-3d', 'settings', 'kinematics', 'section-analysis']);
    await expect(dialog.getByTestId('tutorials-tab-basic')).toContainText('0 of 8');
    await expect(dialog.getByTestId('tutorials-recommended')).toHaveCount(1);
    await expect(dialog.getByTestId('demo-basics-2d').getByTestId('tutorials-recommended')).toBeVisible();
  });

  test('search reaches into every walkthrough\'s cards, across both tabs, and Enter starts the first', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await boot(page, '/app/basic');
    const dialog = await openTutorials(page);
    const search = dialog.getByTestId('tutorials-search');
    await expect(search).toBeFocused();
    await search.fill('slab');
    expect(await listed(dialog)).toContain('pro-building');
    await search.fill('zzqx');
    await expect(dialog.getByTestId('tutorials-empty')).toBeVisible();
    await search.press('Escape');
    await expect(search).toHaveValue('');
    await expect(dialog).toBeVisible();
    await search.fill('kinematic');
    expect((await listed(dialog))[0]).toBe('kinematics');
    await search.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect.poll(async () => (await step(page))?.id ?? null, { timeout: 20_000 }).toBe('welcome');
  });

  test('marks what was done and recommends what comes next', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await boot(page, '/app/basic', { done: ['basics-2d', 'modelling-2d'] });
    const dialog = await openTutorials(page);
    await expect(dialog.getByTestId('demo-basics-2d')).toHaveAttribute('data-done', 'true');
    await expect(dialog.getByTestId('demo-navigation')).toHaveAttribute('data-done', 'false');
    await expect(dialog.getByTestId('demo-navigation').getByTestId('tutorials-recommended')).toBeVisible();
    await expect(dialog.getByTestId('tutorials-tab-basic')).toContainText('2 of 8');
  });

  test('on a phone the PRO walkthroughs say they need a computer', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await boot(page, '/app/basic');
    await page.getByTestId('hdr-project').click();
    await page.getByTestId('tb-tutorials').click();
    await expect(page.getByTestId('demo-welcome')).toBeEnabled();
    await page.getByTestId('tutorials-tab-pro').click();
    await expect(page.getByTestId('demo-pro-building')).toBeDisabled();
    await expect(page.getByTestId('demo-pro-building')).toContainText('On a computer');
  });
});

test.describe('@smoke nothing starts by itself for someone who has seen it', () => {
  // /demo rewrites the address on arrival, which drops ?e2e=1 and with it the test hooks: these two read the screen.
  for (const [label, done, shown] of [['plays First steps to a browser that has not been through it', [], 1], ['does not replay it to one that has', ['basics-2d'], 0]] as const) {
    test(`/demo ${label}`, async ({ page }) => {
      await page.addInitScript((list) => {
        if (sessionStorage.getItem('demo-boot')) return;
        sessionStorage.setItem('demo-boot', '1');
        localStorage.setItem('stabileo-lang', 'en');
        localStorage.setItem('stabileo-lang-manual', '1');
        if (list.length) localStorage.setItem('stabileo-tutorials-done', JSON.stringify(list));
      }, [...done]);
      await page.goto('/demo');
      await expect(page.getByTestId('tb-file')).toBeVisible({ timeout: 45_000 });
      if (shown) await expect(page.locator('.tour-card')).toBeVisible({ timeout: 20_000 });
      else {
        await page.waitForTimeout(4000);
        await expect(page.locator('.tour-card')).toHaveCount(0);
      }
    });
  }

  test('the welcome is not shown again to a browser that has been through it', async ({ page }) => {
    await boot(page, '/app/basic', { welcome: true, done: ['welcome'] });
    await page.waitForTimeout(3000);
    expect(await step(page)).toBeNull();
  });
});

test.describe('@smoke a walkthrough never takes the reader\'s model', () => {
  test('one started over a model of their own opens in a new tab, and the next reuses that tab', async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await boot(page, '/app/basic');
    await page.evaluate(() => window.__stabileoActions.loadExample('cantilever'));
    const own = await page.evaluate(() => window.__stabileo.nodeCount());
    const tabs = page.getByTestId('tab-switcher');
    await expect(tabs).toHaveAttribute('data-count', '1');

    for (const id of ['results', 'settings']) {
      const dialog = await openTutorials(page);
      await dialog.getByTestId(`demo-${id}`).click();
      await expect.poll(async () => (await step(page))?.id ?? null, { timeout: 20_000 }).toBe('welcome');
      await expect(tabs).toHaveAttribute('data-count', '2');
      await expect.poll(() => page.evaluate(() => window.__stabileo.nodeCount()), { timeout: 15_000 }).not.toBe(own);
      await page.locator('.tour-card .tour-skip').click();
    }

    await tabs.click();
    await page.getByTestId('tab-switcher-tab').first().click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.nodeCount())).toBe(own);
  });
});

test.describe('@slow a finished walkthrough hands on to the next', () => {
  test('Settings ends offering Kinematic analysis, and is marked done in the menu', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await boot(page, '/app/basic');
    let dialog = await openTutorials(page);
    await dialog.getByTestId('demo-settings').click();
    await expect.poll(async () => (await step(page))?.id ?? null, { timeout: 20_000 }).toBe('welcome');
    for (let i = 0; i < 12 && (await step(page))?.id !== 'done'; i++) {
      const id = (await step(page))?.id;
      await page.waitForTimeout(700);
      await page.locator('.tour-card .tour-next').click();
      await expect.poll(async () => (await step(page))?.id ?? null, { timeout: 15_000 }).not.toBe(id);
    }
    await page.locator('.tour-card .tour-more').filter({ hasText: 'Kinematic analysis' }).click();
    await expect.poll(async () => (await step(page))?.id ?? null, { timeout: 20_000 }).toBe('welcome');
    await page.locator('.tour-card .tour-skip').click();
    dialog = await openTutorials(page);
    await expect(dialog.getByTestId('demo-settings')).toHaveAttribute('data-done', 'true');
    await expect(dialog.getByTestId('demo-kinematics')).toHaveAttribute('data-done', 'false');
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
      await page.getByTestId('tutorials-tab-pro').click();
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
      await page.getByTestId('tutorials-tab-pro').click();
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
