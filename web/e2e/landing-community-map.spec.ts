import { test, expect, type Page } from '@playwright/test';
import { BUILD_FEATURES, ACCOUNTS_SKIP_REASON } from './build-features';

const community = {
  data: {
    accounts: 1234,
    located: 1200,
    geo: 'ready',
    countries: [{ country: 'AR', count: 900 }, { country: 'BR', count: 250 }, { country: 'DE', count: 50 }],
    cities: [{ country: 'AR', city: 'La Plata', lat: -34.92, lon: -57.95, count: 40 }],
    growth: [
      { date: '2026-10-15', total: 120 },
      { date: '2026-11-03', total: 430 },
      { date: '2026-11-20', total: 820 },
      { date: '2026-12-03', total: 1234 },
    ],
    updated_at: '2026-12-03T22:32:36Z',
  },
};

async function serveCommunity(page: Page, status = 200, json: object = community) {
  await page.route('**/api/v1/community', (route) =>
    status === 200 ? route.fulfill({ json }) : route.fulfill({ status, json: { error: 'unavailable' } }));
}

test.describe('@smoke landing community counter and map', () => {
  test.skip(!BUILD_FEATURES.accounts, ACCOUNTS_SKIP_REASON);

  test('the hero counts the registered accounts and links to the map', async ({ page }) => {
    await serveCommunity(page);
    await page.goto('/en/');
    const counter = page.locator('#app [data-testid="landing-community"]');
    await expect(counter.getByTestId('landing-community-count')).toHaveText('1,234');
    await expect(counter).toContainText('registered users in 3 countries');
    await expect(counter.getByTestId('landing-community-growth')).toBeVisible();
    await expect(counter.getByTestId('landing-growth-delta')).toContainText('+804 in the last 30 days');
    await counter.getByRole('link').click();
    await expect(page).toHaveURL(/\/en\/map\/$/);
    await expect(page.locator('#app h1')).toHaveText('Stabileo users around the world');
    await expect(page.getByTestId('community-lead')).toHaveText('1,234 registered users in 3 countries.');
    await expect(page.getByTestId('community-growth')).toBeVisible();
    await expect(page.getByTestId('community-growth-delta')).toContainText('+804 in the last 30 days');
    await expect(page.locator('[data-testid="community-map"] path[data-country="AR"]')).toBeVisible();
    await expect(page.locator('[data-testid="community-map"] circle')).toHaveCount(1);
    await expect(page.getByTestId('community-countries').locator('li')).toHaveText([/Argentina\s*900/, /Brazil\s*250/, /Germany\s*50/]);
  });

  test('the map zooms in and back to the whole world, and remembers the city dots turned off', async ({ page }) => {
    await serveCommunity(page);
    await page.goto('/en/map/');
    const map = page.getByTestId('community-map');
    const svg = map.locator('svg');
    await expect(map.locator('path[data-country="AR"]')).toBeVisible();
    const whole = await svg.getAttribute('viewBox');
    const width = (box: string | null) => Number(box?.split(' ')[2]);

    await map.getByRole('button', { name: 'Zoom in' }).click();
    await expect.poll(async () => width(await svg.getAttribute('viewBox'))).toBeCloseTo(width(whole) / 2, 3);
    await map.getByRole('button', { name: 'Show the whole world' }).click();
    await expect(svg).toHaveAttribute('viewBox', whole!);
    await expect(map.getByRole('button', { name: 'Show the whole world' })).toHaveCount(0);

    await map.getByTestId('community-map-cities').uncheck();
    await expect(map.locator('circle')).toHaveCount(0);
    await page.reload();
    await expect(map.locator('path[data-country="AR"]')).toBeVisible();
    await expect(map.getByTestId('community-map-cities')).not.toBeChecked();
    await expect(map.locator('circle')).toHaveCount(0);
    await map.getByTestId('community-map-cities').check();
    await expect(map.locator('circle')).toHaveCount(1);
  });

  test('without the backend the hero hides the counter and the map page says so', async ({ page }) => {
    await serveCommunity(page, 503);
    await page.goto('/es/');
    await expect(page.locator('#app h1').first()).toBeVisible();
    await expect(page.locator('#app [data-testid="landing-community"]')).toHaveCount(0);
    await page.goto('/es/map/');
    await expect(page.getByTestId('community-unavailable')).toHaveText('El mapa no está disponible en este momento. Probá de nuevo en unos minutos.');
  });

  test('while places are still loading the map page counts the accounts without a map', async ({ page }) => {
    await serveCommunity(page, 200, { data: { ...community.data, located: 0, geo: 'loading', countries: [], cities: [] } });
    await page.goto('/en/map/');
    await expect(page.getByTestId('community-lead')).toHaveText('1,234 registered users.');
    await expect(page.getByTestId('community-no-places')).toBeVisible();
    await expect(page.getByTestId('community-map')).toHaveCount(0);
  });
});
