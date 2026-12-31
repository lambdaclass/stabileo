import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { access, atRisk, authorizedRaise, card, limitChange, status } from '../src/admin/__tests__/provider-fixtures';
import { adminWorld, overflow } from './admin-world';

const M = 1_000_000;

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

test('changes the limit in two steps and shows what OpenRouter confirmed', async ({ page }) => {
  const world = await adminWorld(page, status(), {
    'POST /limit': () => {
      const own = card({ limit: { ...card().limit!, limit_micros: 300 * M, remaining_micros: 207.5 * M, used_percent: 30.8 }, key_limit: { limit_micros: 300 * M, remaining_micros: 207.5 * M, reset: 'monthly' } });
      world.status = { ...world.status, own, limits: { ...world.status.limits, changes: [limitChange({ previous_micros: 250 * M, requested_micros: 300 * M })] } };
      return { body: { data: world.status, change: { status: 'confirmed' } } };
    },
  });
  await page.goto('/openrouter');
  await page.getByTestId('admin-limit-edit').click();
  await expect(page.getByTestId('admin-limit-current')).toHaveText('$250.00');
  const amount = page.getByTestId('admin-limit-amount');
  await expect(amount).toBeFocused();
  await amount.fill('100');
  await expect(page.getByTestId('admin-limit-says')).toContainText('puede cortar el servicio');
  await page.getByTestId('admin-limit-next').click();
  await expect(page.getByTestId('admin-limit-review')).toHaveCount(0);
  await amount.fill('300');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('admin-limit-review')).toContainText('$250.00 → $300.00');
  await expect(page.getByTestId('admin-limit-editor')).toContainText('Producción');
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  expect(world.calls).toEqual([]);
  await page.getByTestId('admin-limit-confirm').click();
  await expect(page.getByTestId('admin-toasts')).toContainText('OpenRouter confirmó el límite nuevo: $300.00.');
  await expect(page.getByTestId('admin-provider-production').getByTestId('admin-provider-left')).toHaveText('$207.50');
  await expect(page.getByTestId('admin-limit-editor')).toHaveCount(0);
  expect(world.calls).toEqual([{ route: 'POST /limit', body: { environment: 'production', currency: 'usd', expected_limit_micros: 250 * M, limit_micros: 300 * M } }]);
});

test('says that somebody else changed the limit, and shows the one there is now', async ({ page }) => {
  const world = await adminWorld(page, status(), {
    'POST /limit': () => {
      world.status = { ...world.status, own: card({ key_limit: { limit_micros: 400 * M, remaining_micros: 307.5 * M, reset: 'monthly' } }) };
      return { status: 409, body: { error: 'ai_limit_changed', message: 'x' } };
    },
  });
  await page.goto('/openrouter');
  await page.getByTestId('admin-limit-edit').click();
  await page.getByTestId('admin-limit-amount').fill('300');
  await page.getByTestId('admin-limit-next').click();
  await page.getByTestId('admin-limit-confirm').click();
  await expect(page.getByTestId('admin-limit-says')).toContainText('Alguien cambió el límite mientras tanto. No se mandó nada.');
  await expect(page.getByTestId('admin-limit-current')).toHaveText('$400.00');
});

test('asks for a new sign-in before the limit, and comes back to this page', async ({ page }) => {
  const world = await adminWorld(page, status({ limits: { ...status().limits, access: access({ recent: false }) } }));
  await page.goto('/openrouter');
  await page.getByTestId('admin-limit-edit').click();
  await expect(page.getByTestId('admin-limit-editor')).toContainText('en los últimos 15 minutos');
  await expect(page.getByTestId('admin-limit-amount')).toHaveCount(0);
  await page.getByTestId('admin-limit-editor').getByTestId('admin-limit-sign-in').click();
  await expect(page.getByTestId('admin-login')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/openrouter');
  expect(world.calls).toEqual([]);
});

test('without a credential the limit is only read', async ({ page }) => {
  await adminWorld(page, atRisk());
  await page.goto('/openrouter');
  await expect(page.getByTestId('admin-limit-read-only')).toBeVisible();
  await expect(page.getByTestId('admin-limit-edit')).toHaveCount(0);
});

test('authorises the automatic raise after saying how far it may go, and turns it off', async ({ page }) => {
  const world = await adminWorld(page, status(), {
    'PUT /limit/raise': () => {
      world.status = { ...world.status, limits: { ...world.status.limits, raise: authorizedRaise() } };
      return { body: { data: world.status } };
    },
    'DELETE /limit/raise': () => {
      world.status = status();
      return { body: { data: world.status } };
    },
  });
  await page.goto('/openrouter');
  const fold = page.getByTestId('admin-provider-raise');
  await expect(fold.getByTestId('admin-raise-form')).toBeHidden();
  await fold.locator('summary').click({ position: { x: 12, y: 12 } });
  await page.getByTestId('admin-raise-trigger').fill('40');
  await page.getByTestId('admin-raise-step').fill('50');
  await page.getByTestId('admin-raise-cap').fill('30');
  await page.getByTestId('admin-raise-expires').fill('2027-01-20');
  await page.getByTestId('admin-raise-next').click();
  await expect(fold).toContainText('un tope que alcance para una ampliación');
  await page.getByTestId('admin-raise-cap').fill('100');
  await page.getByTestId('admin-raise-next').click();
  await expect(page.getByTestId('admin-raise-review')).toContainText('En este período llegaría como máximo a $350.00.');
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await page.getByTestId('admin-raise-authorize').click();
  await expect(page.getByTestId('admin-raise-state')).toContainText('Van $0.00 de $100.00 en este período.');
  await page.getByTestId('admin-raise-stop').click();
  await expect(page.getByTestId('admin-raise-state')).toHaveCount(0);
  expect(world.calls).toEqual([
    { route: 'PUT /limit/raise', body: { environment: 'production', trigger_micros: 40 * M, step_micros: 50 * M, period_cap_micros: 100 * M, expires_at: expect.stringMatching(/^2027-01-2[01]T/) } },
    { route: 'DELETE /limit/raise', body: null },
  ]);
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
