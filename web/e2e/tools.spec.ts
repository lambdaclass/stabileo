import { BUILD_FEATURES, TOOLS_SKIP_REASON } from './build-features';
import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from './live-page/fixtures';
import { TOOLS, TOPICS } from '../src/components/tools/registry';

test.skip(!BUILD_FEATURES.tools, TOOLS_SKIP_REASON);

const FIGURES: Record<string, string[]> = {
  'beam-frame': ['structure', 'moment', 'shear', 'deflection'],
  'slab-on-columns': ['deflection'],
  'earthquake-frame': ['deformed', 'roof', 'ground'],
  outrigger: ['outrigger', 'driftSweep'],
  tower: ['mode1', 'mode2', 'mode3', 'buckling'],
};

for (const { id } of TOOLS.filter(tool => tool.kind !== 'page')) test(`@smoke tools ${id} draws every result diagram at once, each with its title, unit and largest value, and no tabs`, async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`/en/tools/${id}/?e2e=1`);
  await expect(page.locator('#prerender')).toHaveCount(0, { timeout: 30000 });
  const board = page.locator('#app').getByTestId('figures');
  await expect(board.locator('figure')).toHaveCount(FIGURES[id].length, { timeout: 30000 });
  await expect.poll(() => board.locator('figure').evaluateAll(els => els.map(el => el.getAttribute('data-testid'))), { timeout: 30000 }).toEqual(FIGURES[id].map(key => `figure-${key}`));
  await expect(page.locator('main [role=tablist], main [role=tab], main [role=tabpanel]')).toHaveCount(0);
  for (const key of FIGURES[id]) {
    const figure = page.getByTestId(`figure-${key}`);
    await figure.scrollIntoViewIfNeeded();
    await expect(figure).toBeVisible();
    await expect(figure.locator('figcaption .fig-title')).not.toHaveText('');
    await expect(figure.locator('svg').first()).toBeVisible();
    const box = (await figure.locator('svg').first().boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(80);
    if (key === 'structure') continue;
    const peak = page.getByTestId(`peak-${key}`);
    await expect(peak).toBeVisible();
    expect(Number.isFinite(Number(await peak.getAttribute('data-value')))).toBe(true);
    const dot = figure.locator('[data-testid=chart-point], [data-testid=sketch-peak]');
    await expect(dot).toHaveCount(1);
    const [cx, cy] = (await dot.evaluate(el => [Number(el.getAttribute('cx')), Number(el.getAttribute('cy'))]));
    const svg = (await dot.evaluate(el => { const r = el.ownerSVGElement!.viewBox.baseVal; return [r.x, r.y, r.width, r.height]; }));
    expect(cx >= svg[0] && cx <= svg[0] + svg[2] && cy >= svg[1] && cy <= svg[1] + svg[3], `${key} dot at ${cx},${cy} in ${svg}`).toBe(true);
  }
});

for (const locale of BUILD_PUBLIC_LOCALES) test(`@smoke tools localized index ${locale}`, async ({ page }) => {
  await page.goto(`/${locale}/tools/`);
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('section.topic')).toHaveCount(TOPICS.length);
  await expect(page.locator('.tool-card h3 a')).toHaveCount(TOOLS.length);
  await expect(page.locator('.tool-card')).toHaveCount(TOOLS.length);
  for (const topic of TOPICS) await expect(page.locator(`section.topic[data-topic="${topic}"] .tool-card`)).toHaveCount(TOOLS.filter(tool => tool.topic === topic).length);
  await expect(page.locator('.tool-card .badge')).toHaveCount(0);
  for (const link of await page.locator('.tool-card h3 a').all()) {
    const box = (await link.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
  await expect(page.locator('nav [data-nav="tools"]')).toBeVisible();
  await expect(page.locator('nav [data-nav="examples"]')).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://stabileo.com/${locale}/tools/`);
  for (const lang of BUILD_PUBLIC_LOCALES) await expect(page.locator(`link[hreflang="${lang}"]`)).toHaveAttribute('href', `https://stabileo.com/${lang}/tools/`);
  const alternates = await page.locator('link[hreflang]').evaluateAll(links => links.map(link => link.getAttribute('hreflang')));
  expect(alternates.sort()).toEqual([...BUILD_PUBLIC_LOCALES, 'x-default'].sort());
});

for (const id of ['influence-line', 'simply-supported-beam']) {
  test(`@smoke tools ${id} only offers an editor handoff for the current model (Tools off)`, async ({ page }) => {
    const encoderRequested = Promise.withResolvers<void>();
    const releaseEncoder = Promise.withResolvers<void>();
    await page.route('**/assets/share-*.js', async route => {
      encoderRequested.resolve();
      await releaseEncoder.promise;
      await route.continue();
    });
    await page.addInitScript(() => localStorage.setItem('stabileo-feature-tools', '0'));
    const link = page.locator('#app').getByRole('link', { name: /^Open in Stabileo/ });
    const editorUrl = /\/app\/basic\?e2e=1#data=2\./;
    try {
      await page.goto(`/en/tools/${id}/?e2e=1`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('#app').getByTestId('agreement')).toBeVisible();
      await encoderRequested.promise;
      await expect(link).toHaveCount(0);
      releaseEncoder.resolve();
      await expect(link).toHaveAttribute('href', editorUrl);
      const initialHref = await link.getAttribute('href');

      const modulus = page.getByTestId('e');
      await modulus.fill('100000');
      await expect(link).not.toHaveAttribute('href', initialHref!);
      await expect(link).toHaveAttribute('href', editorUrl);

      await modulus.fill('0');
      await expect(page.locator('#app').getByRole('alert')).toBeVisible();
      await expect(link).toHaveCount(0);
      await modulus.fill('100000');
      await link.click();
      await expect(page).toHaveURL(editorUrl);
      await expect.poll(() => page.evaluate(() => (window as any).__stabileo?.entityData('setting', 'materials')?.[0]?.[1]?.e)).toBe(100000);
    } finally {
      releaseEncoder.resolve();
    }
  });
}

// Exercise Root's in-place lazy mount separately from the ordinary full-document links.
test('@smoke tools shared model survives a client-side editor transition', async ({ page }) => {
  await page.goto('/en/tools/continuous-beam/?e2e=1');
  const link = page.getByTestId('studio-editor');
  await expect(link).toHaveAttribute('href', /#data=2\./);
  const origin = await page.evaluate(() => performance.timeOrigin);
  await page.evaluate(href => {
    history.pushState(null, '', href);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, (await link.getAttribute('href'))!);
  await expect.poll(() => page.evaluate(() => (window as any).__stabileo?.memberAxialForces()?.length ?? 0)).toBeGreaterThan(0);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin);
  await expect(page.locator('canvas').first()).toBeVisible();
});

test('@smoke a calculator and its research benchmarks link to each other, each in its published language', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/es/tools/truss-2d/?e2e=1');
  const related = page.locator('nav.rs-related');
  await expect(related).toBeVisible();
  await expect(related.locator('a[href="/es/research/metamaterials/grossman-2026/"]')).toHaveCount(1);
  await expect(related.locator('a[href="/es/research/benchmarks/riks-crisfield/"]')).toHaveCount(1);
  await expect(related.locator('a[href="/es/tools/"]').first()).toBeVisible();
  await expect(related.locator('a[href="/es/research/"]')).toHaveCount(1);
  await expect(related.locator('a[href="/es/examples/"]')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await related.locator('a[href="/es/research/metamaterials/grossman-2026/"]').click();
  await expect(page).toHaveURL(/\/es\/research\/metamaterials\/grossman-2026\/$/);
  const back = page.locator('nav.rs-related a[href="/es/tools/truss-2d/"]');
  await expect(back).toHaveCount(1);
  await back.click();
  await expect(page).toHaveURL(/\/es\/tools\/truss-2d\/$/);
});
