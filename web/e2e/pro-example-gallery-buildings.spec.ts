/**
 * The PRO gallery opens on its concrete buildings, and one of them loads, saying so on a visible card
 * while it does, its slabs and walls not meshed yet, with the wind the load generator writes from the
 * settings it brings; the generator opens on those settings, the earthquake left for the reader to
 * add. The party wall, whose overrun walls carry no wind band, is refused and leaves the model as it was. The catalogue and the loads are pinned in
 * `data/__tests__/pro-examples-gallery.switch-on.test.ts`.
 */
import { BUILD_FEATURES } from './build-features';
import { test, expect, alSection } from './fixtures';

if (BUILD_FEATURES.proPlatesUnified) {
  test('@slow the gallery opens on the concrete buildings, one loads with the generator\'s wind, its dialog on its settings, and the party wall is refused whole', async ({ pro: page }) => {
    test.setTimeout(180_000);
    await page.getByTestId('pr-project').click();
    await page.getByTestId('pp-examples').click();
    const gallery = page.getByTestId('pp-gallery');
    await expect(gallery.locator('.pg-group').first()).toHaveText('Reinforced concrete buildings');
    await expect(gallery.locator('.pg-group').nth(1)).toHaveText('Steel buildings');
    const ids = await gallery.locator('.pg-card').evaluateAll((cards) => cards.slice(0, 5).map((c) => c.getAttribute('data-example')));
    expect(ids).toEqual(['pro-rc-house', 'pro-rc-four-storey', 'pro-rc-steel-columns', 'pro-rc-lift-core', 'pro-rc-party-wall']);

    await page.evaluate(() => {
      const seen: Array<[string, boolean]> = [];
      (window as unknown as { __exampleSteps: Array<[string, boolean]> }).__exampleSteps = seen;
      const card = '[data-testid="example-progress"]';
      const note = (c: Element) => {
        const step = c.getAttribute('data-step');
        const shown = c.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && c.getBoundingClientRect().height > 0;
        if (step && seen[seen.length - 1]?.[0] !== step) seen.push([step, shown]);
      };
      new MutationObserver((records) => {
        for (const r of records) {
          if (r.type === 'attributes') {
            if ((r.target as Element).matches(card)) note(r.target as Element);
            continue;
          }
          for (const n of r.addedNodes) {
            if (!(n instanceof Element)) continue;
            for (const c of [n, ...n.querySelectorAll(card)]) if (c.matches(card)) note(c);
          }
        }
      }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-step'] });
    });
    const steps = () => page.evaluate(() => (window as unknown as { __exampleSteps: Array<[string, boolean]> }).__exampleSteps.splice(0));

    await gallery.locator('[data-example="pro-rc-house"] .pp-ex').click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.elementIds().length), { timeout: 90_000 }).toBe(42);
    await expect(page.getByTestId('example-progress')).toHaveCount(0);
    expect(await steps(), 'each step shown on a visible card').toEqual([['model', true], ['loads', true], ['draw', true]]);
    expect(await page.evaluate(() => window.__stabileo.plates().length), 'slabs and walls as plates').toBe(8);
    await page.screenshot({ path: test.info().outputPath('house.png') });
    const loaded = await page.evaluate(() => ({
      census: window.__stabileo.modelCensus(),
      cases: window.__stabileo.loadCaseNames(),
      types: (window.__stabileo.loadCases() as Array<{ type?: string }>).map((c) => c.type ?? ''),
      combinations: window.__stabileo.entityData('setting', 'combinations'),
    }));
    expect(loaded.census.nodes).toBe(27);
    expect(loaded.types).toContain('W');
    expect(loaded.types).not.toContain('E');
    expect(loaded.cases.some((n) => /seismic|earthquake/i.test(n))).toBe(false);
    expect(loaded.census.combinations).toBeGreaterThan(0);

    await page.getByTestId('pr-project').click();
    await page.getByTestId('pp-examples').click();
    await gallery.locator('[data-example="pro-rc-party-wall"] .pp-ex').click();
    await gallery.locator('[data-example="pro-rc-party-wall"] .pg-go').click();
    await expect(page.locator('.toast-error').filter({ hasText: 'Could not generate loads for' })).toContainText('A height band has no physical carrier for its wind load.');
    await expect(page.getByTestId('example-progress')).toHaveCount(0);
    expect((await steps()).map(([step]) => step)).not.toContain('draw');
    const after = await page.evaluate(() => ({
      census: window.__stabileo.modelCensus(),
      cases: window.__stabileo.loadCaseNames(),
      types: (window.__stabileo.loadCases() as Array<{ type?: string }>).map((c) => c.type ?? ''),
      combinations: window.__stabileo.entityData('setting', 'combinations'),
    }));
    expect(after, 'the house back as it was, nothing of the party wall left').toEqual(loaded);
    expect(await page.evaluate(() => window.__stabileo.plates().length)).toBe(8);

    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-cmd-loads').click();
    await page.getByTestId('pro-auto-loads-btn').click();
    await expect(page.getByTestId('dead-picker')).toBeVisible();
    await alSection(page, 'live');
    await expect(page.getByTestId('al-occupancy')).toHaveValue('vivienda');
    await alSection(page, 'roof');
    await expect(page.getByTestId('al-roof')).not.toBeChecked();
    await alSection(page, 'wind');
    await expect(page.getByTestId('al-enable-wind')).toBeChecked();
    await expect(page.getByTestId('al-nav-wind')).not.toHaveClass(/\boff\b/);
    await expect(page.getByTestId('al-nav-seismic')).toHaveClass(/\boff\b/);
  });
}
