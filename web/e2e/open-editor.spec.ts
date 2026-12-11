import { test, expect } from '@playwright/test';

for (const activation of ['click', 'keyboard'] as const) {
  test(`@smoke Open the editor gives immediate feedback on ${activation}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const ready = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    await page.route(/\/assets\/App-[^/]+\.js$/, async (route) => {
      ready.resolve();
      await release.promise;
      await route.continue();
    });

    const locale = activation === 'click' ? 'en' : 'es';
    const openLabel = activation === 'click' ? 'Open the editor' : 'Abrir el editor';
    const statusLabel = activation === 'click' ? 'Opening the editor…' : 'Abriendo el editor…';
    await page.goto(`/${locale}/`);
    const open = page.locator('#app .hero-ctas').getByRole('button', { name: openLabel, exact: true });
    await expect(open).toBeVisible();
    expect(await page.evaluate(() => performance.getEntriesByType('resource').some(entry =>
      /\/assets\/(?:load-app-|App-)|\.wasm$/.test(entry.name),
    ))).toBe(false);

    await page.evaluate(() => document.fonts.ready);
    if (activation === 'keyboard') await open.focus();
    await open.evaluate((button) => {
      const initial = button.getBoundingClientRect().toJSON();
      button.addEventListener('click', () => {
        requestAnimationFrame(() => {
          document.documentElement.dataset.editorFirstFrame = JSON.stringify({
            busy: button.getAttribute('aria-busy'),
            rect: button.getBoundingClientRect().toJSON(),
            initial,
          });
        });
      }, { capture: true, once: true });
    });

    try {
      if (activation === 'click') await open.click();
      else await page.keyboard.press('Enter');
      await expect(page.locator('html')).toHaveAttribute('data-editor-first-frame', /.+/);
      const frame = JSON.parse((await page.locator('html').getAttribute('data-editor-first-frame'))!);
      expect(frame.busy).toBe('true');
      expect(frame.rect).toEqual(frame.initial);
      await expect(page).toHaveURL(/\/app\/basic$/);
      await expect(page.getByRole('status').filter({ hasText: statusLabel })).toBeVisible();
      await ready.promise;
      await expect(page.getByTestId('ribbon')).toHaveCount(0);
    } finally {
      release.resolve();
    }

    await expect(page.getByRole('status').filter({ hasText: statusLabel })).toHaveCount(0);
    const member = page.getByTestId('rb-cmd-element');
    await member.click();
    await expect(member).toHaveClass(/\bactive\b/);
  });
}

test('@smoke editor prefetch waits for intent and Back cancels opening', async ({ page }) => {
  const requested = Promise.withResolvers<string>();
  const release = Promise.withResolvers<void>();
  await page.route(/\/assets\/App-[^/]+\.js$/, async (route) => {
    requested.resolve(route.request().url());
    await release.promise;
    await route.continue();
  });

  await page.goto('/en/');
  const open = page.locator('#app .hero-ctas button');
  await expect(open).toBeVisible();
  const status = page.getByRole('status').filter({ hasText: 'Opening the editor…' });

  try {
    await open.hover();
    await requested.promise;
    await expect(page).toHaveURL(/\/en\/$/);
    await expect(open).not.toHaveAttribute('aria-busy');
    await expect(status).toHaveCount(0);

    await open.click();
    await expect(status).toBeVisible();
    await page.goBack();
    await expect(open).toBeVisible();
    await expect(open).not.toHaveAttribute('aria-busy');
  } finally {
    release.resolve();
  }

  await page.evaluate(async url => { await import(url); }, await requested.promise);
  await expect(page.getByTestId('ribbon')).toHaveCount(0);
  await page.goForward();
  await expect(page.getByTestId('ribbon')).toBeVisible();
});

test('@smoke an editor chunk failure offers a retry', async ({ page }) => {
  await page.route(/\/assets\/App-[^/]+\.js$/, route => route.abort());
  await page.goto('/en/');
  await page.locator('#app .hero-ctas button').click();
  await expect(page.getByRole('alert').filter({ hasText: 'This page could not be loaded.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again', exact: true })).toBeVisible();

  await page.unroute(/\/assets\/App-[^/]+\.js$/);
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.getByTestId('ribbon')).toBeVisible();
});

test('@smoke while the editor downloads, the screen says how much of it is in', async ({ page }) => {
  const release = Promise.withResolvers<void>();
  const held = Promise.withResolvers<void>();
  await page.route(/\/assets\/App-[^/]+\.js$/, async (route) => {
    held.resolve();
    await release.promise;
    await route.continue();
  });
  await page.goto('/app/basic');
  await expect(page.getByRole('status').filter({ hasText: 'Opening the editor…' })).toBeVisible();
  await held.promise;
  const bar = page.getByTestId('editor-loading-bar');
  const now = async () => Number(await bar.getAttribute('aria-valuenow'));
  const listed = await page.evaluate(async () => (await (await fetch('/editor-chunks.json')).json()) as Array<[string, number]>);
  const total = listed.reduce((sum, [, bytes]) => sum + bytes, 0);
  const app = listed.filter(([path]) => /\/App-[^/]+\.js$/.test(path)).reduce((sum, [, bytes]) => sum + bytes, 0);
  const percent = Math.round(((total - app) / total) * 100);
  expect(percent).toBeGreaterThan(0);
  expect(percent, 'the held application chunk is not in').toBeLessThan(100);
  await expect.poll(now, { message: 'every listed file but the held one counts' }).toBe(percent);
  await expect(page.getByTestId('editor-loading-detail')).toHaveText(`Downloaded: ${percent} %`);
  release.resolve();
  await expect(page.getByTestId('ribbon')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-editor-loading]')).toHaveCount(0);
});

test('@smoke an editor that takes long to download says the connection is slow and that it is still loading', async ({ page }) => {
  await page.clock.install();
  const release = Promise.withResolvers<void>();
  const held = Promise.withResolvers<void>();
  await page.route(/\/assets\/App-[^/]+\.js$/, async (route) => {
    held.resolve();
    await release.promise;
    await route.continue();
  });
  await page.goto('/app/basic');
  await held.promise;
  await expect(page.getByTestId('editor-loading-slow')).toHaveCount(0);
  await page.clock.fastForward(9000);
  await expect(page.getByTestId('editor-loading-slow')).toHaveText('The connection is slow. The editor is still loading; there is no need to reload.');
  release.resolve();
  await expect(page.getByTestId('ribbon')).toBeVisible({ timeout: 30_000 });
});
