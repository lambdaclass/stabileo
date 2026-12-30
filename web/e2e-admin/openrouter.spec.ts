import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { atRisk, status } from '../src/admin/__tests__/provider-fixtures';
import { adminWorld, overflow } from './admin-world';

test('shows what each environment has left, with nothing cut at this size', async ({ page }) => {
  const world = await adminWorld(page, status());
  await page.goto('/openrouter');
  const production = page.getByTestId('admin-provider-production');
  await expect(production.getByTestId('admin-provider-left')).toHaveText('$157.50');
  await expect(production.getByTestId('admin-provider-used')).toHaveText('37 % usado');
  await expect(page.getByTestId('admin-provider-staging').getByTestId('admin-provider-left')).toHaveText('$5.10');
  await expect(page.getByTestId('admin-provider-balance')).toHaveText('$612.40');
  await expect(page.getByTestId('admin-provider-quiet')).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  for (const fold of ['coverage', 'settings', 'history']) await page.getByTestId(`admin-provider-${fold}`).locator('summary').click();
  await expect(page.getByTestId('admin-provider-thresholds')).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  expect(world.problems).toEqual([]);
  expect(world.outside).toEqual([]);
});

test('marks an alert as seen and leaves the others waiting', async ({ page }) => {
  const world = await adminWorld(page, atRisk(), {
    'POST /alerts/a1/acknowledge': () => {
      world.status = { ...world.status, alerts: world.status.alerts.map((a) => (a.id === 'a1' ? { ...a, acknowledged_at: world.status.now } : a)) };
      return { body: { data: world.status } };
    },
  });
  await page.goto('/openrouter');
  const alert = page.getByTestId('admin-provider-alert-usage');
  await expect(alert).toContainText('Se usó el 96,1 % del límite de $250.00. Quedan $9.80.');
  await alert.getByTestId('admin-provider-ack').click();
  await expect(alert.getByTestId('admin-provider-ack')).toHaveCount(0);
  await expect(page.getByTestId('admin-provider-ack')).toHaveCount(2);
  expect(world.calls).toEqual([{ route: 'POST /alerts/a1/acknowledge', body: null }]);
});

test('changes a threshold, and says so when the server does not take it', async ({ page }) => {
  let refuse = false;
  const world = await adminWorld(page, status(), {
    'PUT /settings': () => (refuse ? { status: 422, body: { error: 'validation_error', message: 'x', details: { reserve_micros: ['must be a whole number'] } } } : { body: { data: world.status } }),
  });
  await page.goto('/openrouter');
  await page.getByTestId('admin-provider-settings').locator('summary').click();
  await page.getByTestId('admin-provider-reserve').fill('35.5');
  await page.getByTestId('admin-provider-save').click();
  await expect.poll(() => world.calls.length).toBe(1);
  expect(world.calls[0]).toMatchObject({ route: 'PUT /settings', body: { reserve_micros: 35_500_000, levels: [70, 85, 95] } });
  await page.getByTestId('admin-provider-level-0').fill('90');
  await expect(page.getByTestId('admin-provider-save')).toBeDisabled();
  await page.getByTestId('admin-provider-level-0').fill('60');
  refuse = true;
  await page.getByTestId('admin-provider-save').click();
  await expect(page.getByTestId('admin-toasts')).toContainText(/\S/);
});

test('reads a day of the chart with the pointer and with the keyboard', async ({ page }) => {
  await adminWorld(page, status());
  await page.goto('/openrouter');
  const production = page.getByTestId('admin-provider-production');
  const readout = production.getByTestId('admin-provider-day');
  const chart = production.getByTestId('admin-provider-chart');
  await expect(readout).toHaveText('18 dic 2026: $12.76');
  const box = (await chart.boundingBox())!;
  await chart.hover({ position: { x: (box.width * 3.5) / 30, y: 20 } });
  await expect(readout).toContainText('4 dic 2026');
  await chart.focus();
  await page.keyboard.press('End');
  await expect(readout).toContainText('30 dic 2026');
});

test('a monitor that does not answer says so and leaves the rest of the admin working', async ({ page }) => {
  const world = await adminWorld(page, status(), { 'GET /': () => ({ status: 500, body: {} }) });
  await page.goto('/openrouter');
  await expect(page.getByTestId('admin-provider-error')).toBeVisible();
  await page.goto('/audit-log');
  await expect(page.locator('h1').first()).toBeVisible();
  expect(world.problems).toEqual([]);
});

test('the site that is deployed carries no credential', () => {
  const root = resolve(import.meta.dirname, '../dist-admin');
  const files = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
  const text = files(root).filter((f) => /\.(js|css|html|json|map|txt)$/.test(f));
  expect(text.length).toBeGreaterThan(3);
  for (const file of text) {
    const found = /sk-or-\w|ntfy\.sh\/\w|hc-ping\.com|openrouter\.ai\/api/.exec(readFileSync(file, 'utf8'));
    expect(found?.[0], file).toBeUndefined();
  }
});
