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
  test.afterEach(async ({ pro: page }) => {
    if (page.isClosed()) return;
    await page.evaluate(() => {
      const frame = (window as unknown as { __exampleStepsFrame?: number }).__exampleStepsFrame;
      if (frame !== undefined) cancelAnimationFrame(frame);
    });
  });

  test('@slow the gallery opens on the concrete buildings, one loads with the generator\'s wind, its dialog on its settings, and the party wall is refused whole', async ({ pro: page }) => {
    test.setTimeout(180_000);
    await page.getByTestId('pr-project').click();
    await page.getByTestId('tb-file').click();
    await page.getByTestId('tb-open-example').click();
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
        const last = seen[seen.length - 1];
        if (!step) return;
        if (last?.[0] !== step) seen.push([step, shown]);
        else if (shown) last[1] = true;
      };
      const watch = window as unknown as { __exampleStepsFrame: number };
      const everyFrame = () => {
        const c = document.querySelector(card);
        if (c) note(c);
        watch.__exampleStepsFrame = requestAnimationFrame(everyFrame);
      };
      watch.__exampleStepsFrame = requestAnimationFrame(everyFrame);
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
    const wind = await page.evaluate(() => {
      const p = JSON.parse(window.__stabileo.serializeProject()) as { snapshot: {
        nodes: Array<[number, { x: number; y: number; z?: number }]>;
        elements: Array<[number, { nodeI: number; nodeJ: number }]>;
        loads: Array<{ type: string; data: { caseId?: number; elementId?: number; frame?: string; qXI?: number; qXJ?: number; qYI?: number; qYJ?: number; a?: number; b?: number } }>;
        regulations: { roles: { wind: { settings: { dialog: { windDirs: string[] } } } } };
      } };
      const snap = p.snapshot;
      const nodes = new Map(snap.nodes), elements = new Map(snap.elements);
      const length = (id: number) => {
        const e = elements.get(id)!, i = nodes.get(e.nodeI)!, j = nodes.get(e.nodeJ)!;
        return Math.hypot(j.x - i.x, j.y - i.y, (j.z ?? 0) - (i.z ?? 0));
      };
      const cases = (window.__stabileo.loadCases() as Array<{ id: number; type?: string; name: string }>).filter((c) => c.type === 'W');
      return {
        configured: snap.regulations.roles.wind.settings.dialog.windDirs,
        cases: cases.map((c) => {
          const own = snap.loads.filter((l) => l.data.caseId === c.id);
          const force = { x: 0, y: 0 };
          for (const l of own) {
            if (l.type !== 'distributed3d' || l.data.frame !== 'global') continue;
            const run = (l.data.b ?? length(l.data.elementId!)) - (l.data.a ?? 0);
            force.x += ((l.data.qXI ?? 0) + (l.data.qXJ ?? 0)) / 2 * run;
            force.y += ((l.data.qYI ?? 0) + (l.data.qYJ ?? 0)) / 2 * run;
          }
          return { name: c.name, loads: own.length, global: own.filter((l) => l.type === 'distributed3d' && l.data.frame === 'global').length, force };
        }),
      };
    });
    expect(wind.configured, 'the house\'s wind settings').toEqual(['+x', '-x', '+y', '-y']);
    expect(wind.cases.length).toBeGreaterThan(0);
    const named = new Set<string>();
    for (const c of wind.cases) {
      expect(c.loads, `${c.name}: loads of its own`).toBeGreaterThan(0);
      expect(c.global, `${c.name}: every load a member load in global axes`).toBe(c.loads);
      const dirs = [...c.name.matchAll(/([+−-])([XY])\b/g)].map(([, sign, axis]) => ({ sign: sign === '+' ? 1 : -1, axis: axis!.toLowerCase() as 'x' | 'y' }));
      expect(dirs.length, `${c.name}: names its direction`).toBeGreaterThan(0);
      const scale = Math.hypot(c.force.x, c.force.y);
      expect(scale, `${c.name}: a nonzero wind force`).toBeGreaterThan(0);
      for (const axis of ['x', 'y'] as const) {
        const d = dirs.find((x) => x.axis === axis);
        if (d) expect(Math.sign(c.force[axis]), `${c.name}: pushes ${d.sign > 0 ? '+' : '-'}${axis}`).toBe(d.sign);
        else expect(Math.abs(c.force[axis]), `${c.name}: nothing along ${axis}`).toBeLessThan(1e-6 * scale);
      }
      for (const d of dirs) named.add(`${d.sign > 0 ? '+' : '-'}${d.axis}`);
    }
    expect([...named].sort(), 'wind in each configured direction and no other').toEqual([...wind.configured].sort());

    await page.getByTestId('pr-project').click();
    await page.getByTestId('tb-file').click();
    await page.getByTestId('tb-open-example').click();
    const partyWall = gallery.locator('[data-example="pro-rc-party-wall"]');
    await partyWall.locator('.pp-ex').click();
    await expect(partyWall.getByTestId('pp-example-confirm'), 'with a model open the card asks first and loads nothing').toBeVisible();
    expect(await page.evaluate(() => window.__stabileo.elementIds().length)).toBe(42);
    await partyWall.locator('.pg-go').click();
    await expect(page.locator('.toast-error').filter({ hasText: 'Could not generate loads for' })).toContainText('A height band has no physical carrier for its wind load.');
    await expect(page.getByTestId('example-progress')).toHaveCount(0);
    expect((await steps()).map(([step]) => step)).not.toContain('draw');
    await page.evaluate(() => cancelAnimationFrame((window as unknown as { __exampleStepsFrame: number }).__exampleStepsFrame));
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
