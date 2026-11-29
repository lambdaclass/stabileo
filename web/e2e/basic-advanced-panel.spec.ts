/**
 * Basic's Advanced panel on a phone: the list in the bottom sheet, its closed groups, the
 * search field and a function opened and left by touch, with nothing
 * wider than the screen and every target large enough to tap.
 */
import { test, expect, type Page } from './fixtures';
import { ADV_GROUPS } from '../src/lib/advanced/catalog';
import { openAdvancedFunction, openAdvancedList, openStepsCatalog, expandStepsCatalog } from './advanced-panel';

async function boot(page: Page) {
  await page.addInitScript(() => localStorage.setItem('liveCalc', 'false'));
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
  await page.evaluate(() => window.__stabileoActions.loadExample('portal-second-order'));
}

/** Elements of the panel that reach past the screen's edges, and the page's own width. */
async function overflow(page: Page) {
  return page.evaluate(() => {
    const panel = document.querySelector('[data-testid="basic-panel"]')!;
    const wide = [...panel.querySelectorAll<HTMLElement>('*')].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1) && !el.closest('svg, .katex-display');
    }).slice(0, 5).map((el) => `${el.tagName}.${el.className}`);
    return { page: document.documentElement.scrollWidth, vw: window.innerWidth, wide };
  });
}

async function expectFits(page: Page) {
  const o = await overflow(page);
  expect(o.page, 'the page scrolls sideways').toBeLessThanOrEqual(o.vw + 1);
  expect(o.wide, 'elements past the screen').toEqual([]);
}

async function tallEnough(page: Page, selector: string) {
  const heights = await page.locator(selector).evaluateAll((els) => els.filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().height));
  expect(heights.length, selector).toBeGreaterThan(0);
  for (const h of heights) expect(h, `${selector} is too small to tap`).toBeGreaterThanOrEqual(44);
}

for (const [label, viewport] of [['390×844', { width: 390, height: 844 }], ['360×740', { width: 360, height: 740 }], ['landscape 844×390', { width: 844, height: 390 }]] as const) {
  test.describe(`@smoke the Advanced panel on a phone, ${label}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('closed groups, a search for phi, and a function opened and left by touch', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await boot(page);
      await page.getByTestId('rb-cmd-advanced').tap();
      await expect(page.getByTestId('adv-launcher')).toBeVisible();
      for (const g of ADV_GROUPS) await expect(page.getByTestId(`adv-group-toggle-${g}`)).toHaveAttribute('aria-expanded', 'false');
      await tallEnough(page, '[data-testid^=adv-group-toggle-]');
      await expectFits(page);

      await page.getByTestId('adv-group-toggle-analysis').tap();
      await expect(page.getByTestId('adv-fn-modal')).toHaveAccessibleName(/Dynamic/);
      await expect(page.getByTestId('adv-fn-buckling')).toBeVisible();
      await expect(page.getByTestId('adv-fn-buckling').locator('svg .sup')).toHaveCount(2);
      await tallEnough(page, 'button[data-testid^=adv-fn-]');
      await expectFits(page);

      const search = page.getByTestId('adv-search');
      await search.tap();
      await page.keyboard.type('phi');
      await expect(page.getByTestId('adv-step-so-buckling-phi')).toBeVisible();
      const box = (await search.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(await search.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)), 'the phone zooms into a small search field').toBeGreaterThanOrEqual(16);
      await tallEnough(page, '[data-testid^=adv-step-]');
      await expectFits(page);

      await search.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
      await expect(search).toBeVisible();
      await expect(search).toHaveValue('phi');
      await expect(page.getByTestId('steps-doc')).toHaveCount(0);
      await expect(page.getByTestId('adv-running')).toHaveCount(0);
      await page.getByTestId('adv-search-clear').tap();
      await page.getByTestId('adv-fn-buckling').tap();
      await expect(page.getByTestId('adv-running')).toHaveAttribute('data-adv', 'buckling');
      await tallEnough(page, '[data-testid=adv-close]');
      await expectFits(page);
      await page.getByTestId('adv-close').tap();
      await expect(page.getByTestId('adv-launcher')).toBeVisible();
      expect(errors).toEqual([]);
    });
  });
}

for (const solved of ['2d', '3d'] as const) {
  test(`@smoke section picking requires results in the active workspace after a ${solved} solve`, async ({ page }) => {
    await boot(page);
    const other = solved === '2d' ? '3d' : '2d';
    await page.evaluate(mode => window.__stabileoActions.loadExample(mode === '2d' ? 'portal-frame' : '3d-portal-frame'), solved);
    await page.evaluate(mode => window.__stabileoActions.showWorkspace(mode), other);
    await openAdvancedList(page);
    await page.evaluate(([source, active]) => {
      window.__stabileoActions.showWorkspace(source);
      window.__stabileoActions.solveOnMainThread();
      window.__stabileoActions.showWorkspace(active);
    }, [solved, other] as const);
    const slots = () => page.evaluate(mode => ({
      active: window.__stabileo.hasDrawnResults(),
      other: mode === '2d' ? window.__stabileo.verticalReaction2D() : window.__stabileo.verticalReaction3D(),
    }), solved);
    await expect.poll(slots).toEqual({ active: false, other: expect.any(Number) });
    const sections = page.getByTestId('adv-group-toggle-sections');
    if (await sections.getAttribute('aria-expanded') === 'false') await sections.click();
    await expect(page.getByTestId('adv-fn-stress')).toBeDisabled();
    await expect(page.getByTestId('adv-reason-stress')).toHaveText('Solve first');
    await expect(page.getByTestId('adv-launcher')).toBeVisible();
    await expect(page.getByTestId('adv-running')).toHaveCount(0);
    expect(await slots()).toEqual({ active: false, other: expect.any(Number) });
    await page.evaluate(mode => window.__stabileoActions.showWorkspace(mode), solved);
    await page.evaluate(() => window.__stabileoActions.solve());
    await expect.poll(() => page.evaluate(() => window.__stabileo.hasDrawnResults())).toBe(true);
    await openAdvancedList(page);
    const group = page.getByTestId('adv-group-toggle-sections');
    if (await group.getAttribute('aria-expanded') === 'false') await group.click();
    await page.getByTestId('adv-launcher').locator('.ac-title').filter({ hasText: /^section analysis$/i }).click();
    await expect(page.getByTestId('adv-running')).toHaveAttribute('data-adv', 'stress');
    expect(await page.evaluate(() => window.__stabileo.viewportPick().selectMode)).toBe('stress');
  });
}

test.describe('@smoke plane-only functions in a 3D workspace', () => {
  test('no list, search hit or step-by-step link starts one', async ({ page }) => {
    await boot(page);
    await page.getByTestId('rb-cmd-dim').click();
    await openAdvancedList(page);
    const restricted = [
      ['analysis', 'kinematic', 'Grübler'], ['analysis', 'plastic', 'Mp'],
      ['moving', 'influenceLine', 'Müller-Breslau'], ['moving', 'trainLoad', 'Wanderlast'],
    ] as const;
    for (const group of ['analysis', 'moving']) await page.getByTestId(`adv-group-toggle-${group}`).click();
    const search = page.getByTestId('adv-search');
    for (const [, id, query] of restricted) {
      const card = page.getByTestId(`adv-fn-${id}`);
      await expect(card).toBeDisabled();
      await search.fill(query);
      await expect(card).toBeDisabled();
      await search.press('Enter');
      await expect(page.getByTestId('adv-running')).toHaveCount(0);
      await expect(search).toHaveValue(query);
      await search.fill('');
    }
    await search.fill('Influence line');
    await expect(page.getByTestId('adv-step-influenceLine')).toBeDisabled();
    await search.press('Enter');
    await expect(search).toHaveValue('Influence line');
    await expect(page.getByTestId('adv-running')).toHaveCount(0);
    await search.fill('influence');
    await expect(page.getByTestId('adv-step-influenceLine')).toBeDisabled();
    const hits = page.getByTestId('adv-search-results').getByRole('button');
    await expect(hits.first()).toBeDisabled();
    const firstAvailable = page.getByTestId('adv-search-results').locator('button:enabled').first();
    const target = await firstAvailable.getAttribute('data-testid');
    await search.press('Enter');
    await expect(page.getByTestId('adv-running')).toHaveAttribute('data-adv', target!.replace('adv-fn-', ''));
    await openAdvancedList(page);
    await search.fill('');
    await openStepsCatalog(page);
    await expandStepsCatalog(page);
    for (const method of ['influenceLine', 'plasticKinematic', 'plasticStatic']) {
      await expect(page.getByTestId(`steps-function-${method}`)).toHaveCount(0);
      await expect(page.locator(`[data-testid="steps-open-${method}"]:enabled`)).toHaveCount(0);
    }
  });
});

test('@smoke an empty model cannot start plastic analysis from the method catalogue', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions);
  await openStepsCatalog(page);
  await expandStepsCatalog(page);
  await page.getByTestId('steps-function-plasticStatic').click();
  await expect(page.getByTestId('plastic-withheld')).toHaveCount(0);
  await expect(page.getByTestId('adv-launcher')).toBeVisible();
  await expect(page.locator('.toast').last()).toContainText(/Draw a structure first/i);
});

test.describe('@smoke functions that need a structure or current results', () => {
  test('cannot start from a card or a search hit without them, and start once they exist', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('liveCalc', 'false'));
    await page.goto('/app/basic?e2e=1');
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 30_000 });
    await openAdvancedList(page);
    for (const group of ['analysis', 'sections']) await page.getByTestId(`adv-group-toggle-${group}`).click();
    await expect(page.getByTestId('adv-fn-pdelta')).toBeDisabled();
    await expect(page.getByTestId('adv-reason-pdelta')).toHaveText('Draw a structure first');
    await page.evaluate(() => window.__stabileoActions.loadExample('portal-second-order'));
    await expect(page.getByTestId('adv-fn-pdelta')).toBeEnabled();
    await expect(page.getByTestId('adv-fn-stress')).toBeDisabled();
    await expect(page.getByTestId('adv-reason-stress')).toHaveText('Solve first');
    const search = page.getByTestId('adv-search');
    await search.fill('section');
    const hits = page.getByTestId('adv-search-results').getByRole('button');
    await expect(hits.first()).toHaveAttribute('data-testid', 'adv-fn-stress');
    await expect(hits.first()).toBeDisabled();
    const target = await page.getByTestId('adv-search-results').locator('button:enabled').first().getAttribute('data-testid');
    await search.press('Enter');
    await expect(page.getByTestId('adv-running')).toHaveAttribute('data-adv', target!.replace('adv-fn-', ''));
    await expect(page.locator('.toast-error')).toHaveCount(0);
  });
});
