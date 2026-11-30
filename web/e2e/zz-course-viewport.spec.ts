import { test, expect, type Page } from './fixtures';
import { openAdvancedFunction, openStepsCatalog, expandStepsCatalog } from './advanced-panel';

const MODULES = (process.env.COURSE_MODULES ?? 'statics,influence,second,plastic,dynamics').split(',');

async function boot(page: Page, width: number, example: string) {
  await page.setViewportSize({ width, height: width < 600 ? 844 : 1180 });
  await page.addInitScript(() => localStorage.setItem('liveCalc', 'false'));
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 60_000 });
  await page.evaluate((n) => window.__stabileoActions.loadExample(n), example);
  await page.getByTestId('rb-cmd-advanced').click();
}

async function noOverflow(page: Page, testId: string, shot: string) {
  const panel = page.getByTestId(testId).first();
  await expect(panel).toBeVisible();
  await panel.scrollIntoViewIfNeeded();
  const m = await page.evaluate((id) => {
    const el = document.querySelector(`[data-testid="${id}"]`) as HTMLElement;
    const wide = [...el.querySelectorAll<HTMLElement>('*')].filter((c) => {
      const r = c.getBoundingClientRect();
      return r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1) && getComputedStyle(c).position !== 'fixed' && !c.closest('[style*="overflow"], .katex-display, svg');
    }).slice(0, 5).map((c) => `${c.tagName}.${c.className}:${Math.round(c.getBoundingClientRect().right)}`);
    return { doc: document.documentElement.scrollWidth, vw: window.innerWidth, wide };
  }, testId);
  await page.screenshot({ path: `test-results/vp-${shot}.png` });
  expect(m.doc, `${shot}: page wider than the viewport`).toBeLessThanOrEqual(m.vw + 1);
  expect(m.wide, `${shot}: elements past the viewport`).toEqual([]);
}

for (const width of [390, 820]) {
  test.describe(`course panels at ${width} px`, () => {
    test('force method wizard and the explained catalog', async ({ page }) => {
      test.skip(!MODULES.includes('statics'));
      test.setTimeout(120_000);
      await boot(page, width, 'continuous-beam');
      await openStepsCatalog(page);
      await expandStepsCatalog(page);
      await page.getByTestId('steps-open-fm').click();
      await noOverflow(page, 'fm-wizard', `${width}-fm`);
    });
    test('influence line panel and load states', async ({ page }) => {
      test.skip(!MODULES.includes('influence'));
      test.setTimeout(120_000);
      await boot(page, width, 'continuous-beam');
      await openAdvancedFunction(page, 'influenceLine');
      await noOverflow(page, 'il-panel', `${width}-il`);
      await openAdvancedFunction(page, 'loadStates');
      await noOverflow(page, 'load-states-il', `${width}-states`);
    });
    test('second-order options', async ({ page }) => {
      test.skip(!MODULES.includes('second'));
      test.setTimeout(120_000);
      await boot(page, width, 'portal-second-order');
      await openAdvancedFunction(page, 'pdelta');
      await page.getByTestId('so-options-toggle').click();
      await noOverflow(page, 'so-method', `${width}-so`);
    });
    test('plastic collapse panel, released', async ({ page }) => {
      test.skip(!MODULES.includes('plastic'));
      test.setTimeout(120_000);
      await boot(page, width, 'portal-frame');
      await openAdvancedFunction(page, 'plastic');
      await expect(page.getByTestId('plastic-verdict')).toBeVisible();
      await expect(page.getByTestId('plastic-withheld')).toHaveCount(0);
      await page.getByTestId('plastic-curve').locator('summary').click();
      await noOverflow(page, 'plastic-curve', `${width}-plastic`);
    });
    test('plastic collapse panel', async ({ page }) => {
      test.skip(!MODULES.includes('plastic'));
      test.setTimeout(120_000);
      await boot(page, width, 'three-hinge-arch');
      await openAdvancedFunction(page, 'plastic');
      const withheld = page.getByTestId('plastic-withheld');
      await expect(withheld).toContainText(/plastic collapse factor/i);
      await expect(withheld).toContainText(/4[.,]6 times with numbering, member direction or units/i);
      await expect(withheld.locator('a')).toHaveCount(0);
      const help = page.getByTestId('adv-related-steps');
      await help.locator('summary').click();
      const evidence = help.getByRole('link', { name: /SA-2026-044/ });
      await expect(evidence).toBeVisible();
      await expect(evidence).toHaveAttribute('href', /\/blog\/safety-advisories/);
      expect((await evidence.boundingBox())!.height).toBeGreaterThanOrEqual(width <= 600 ? 44 : 24);
      const [article] = await Promise.all([page.waitForEvent('popup'), evidence.click()]);
      const advisory = article.getByRole('row').filter({ hasText: 'SA-2026-044' });
      await expect(advisory).toContainText(/4[.,]6 times/);
      await expect(advisory.getByRole('link', { name: '#758', exact: true })).toHaveAttribute('href', 'https://github.com/lambdaclass/stabileo/issues/758');
      await article.close();
      await help.locator('summary').click();
      await expect(page.getByTestId('plastic-verdict')).toHaveCount(0);
      const box = (await withheld.boundingBox())!;
      expect(box.height, `${width}: the refusal is an empty panel`).toBeGreaterThan(40);
      const close = (await page.getByTestId('plastic-withheld-close').boundingBox())!;
      expect(close.height, `${width}: the note's close is too small to tap`).toBeGreaterThanOrEqual(width <= 600 ? 44 : 24);
      await noOverflow(page, 'plastic-withheld', `${width}-plastic`);
    });
    test('plastic collapse refusal', async ({ page }) => {
      test.setTimeout(120_000);
      await boot(page, width, 'cantilever-point');
      await page.evaluate(() => window.__stabileoActions.tieNodes(1, 2, [0]));
      await openAdvancedFunction(page, 'plastic');
      const withheld = page.getByTestId('plastic-withheld');
      await expect(withheld).toContainText(/plastic collapse factor/i);
      await expect(withheld).toContainText(/4[.,]6 times with numbering, member direction or units/i);
      await expect(withheld.locator('a')).toHaveCount(0);
      const help = page.getByTestId('adv-related-steps');
      await help.locator('summary').click();
      const evidence = help.getByRole('link', { name: /SA-2026-044/ });
      await expect(evidence).toBeVisible();
      await expect(evidence).toHaveAttribute('href', /\/blog\/safety-advisories/);
      expect((await evidence.boundingBox())!.height).toBeGreaterThanOrEqual(width <= 600 ? 44 : 24);
      const [article] = await Promise.all([page.waitForEvent('popup'), evidence.click()]);
      const advisory = article.getByRole('row').filter({ hasText: 'SA-2026-044' });
      await expect(advisory).toContainText(/4[.,]6 times/);
      await expect(advisory.getByRole('link', { name: '#758', exact: true })).toHaveAttribute('href', 'https://github.com/lambdaclass/stabileo/issues/758');
      await article.close();
      await help.locator('summary').click();
      await expect(page.getByTestId('plastic-verdict')).toHaveCount(0);
      const box = (await withheld.boundingBox())!;
      expect(box.height, `${width}: the refusal is an empty panel`).toBeGreaterThan(40);
      const close = (await page.getByTestId('plastic-withheld-close').boundingBox())!;
      expect(close.height, `${width}: the note's close is too small to tap`).toBeGreaterThanOrEqual(width <= 600 ? 44 : 24);
      await noOverflow(page, 'plastic-withheld', `${width}-plastic`);
    });
    test('dynamics course panel', async ({ page }) => {
      test.skip(!MODULES.includes('dynamics'));
      test.setTimeout(120_000);
      await boot(page, width, 'dynamics-column-mass');
      await openAdvancedFunction(page, 'modal');
      await page.getByTestId('dyn-sdof-toggle').click();
      await noOverflow(page, 'dynamics-course', `${width}-dyn`);
    });
  });
}
