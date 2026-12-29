import { writeFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { addTab, closeTabList, loadModel, openBasicProjectPanel, openTabList, switchToTab, tabCount, tabModes } from './fixtures';
import { BUILD_FEATURES } from './build-features';

async function openBasic(page: Page) {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 45_000 });
}

async function sides(page: Page, panel: string) {
  const p = (await page.locator(panel).boundingBox())!;
  const v = (await page.locator('.viewport-container').boundingBox())!;
  return { panelLeftOfModel: p.x + p.width <= v.x + 1, panelRightOfModel: p.x >= v.x + v.width - 1 };
}

test.describe('@smoke the title bar and the panel side', () => {
  test('Basic: the document commands are in the title bar, the mode beside the ribbon', async ({ page }) => {
    await openBasic(page);
    const header = page.locator('.app-header');
    await expect(header.getByTestId('hdr-project')).toBeVisible();
    await expect(header.getByTestId('rb-save')).toBeVisible();
    await expect(header.getByTestId('tb-undo')).toBeVisible();
    await expect(page.getByTestId('ribbon').getByTestId('rb-quick')).toHaveCount(0);
    await expect(page.getByTestId('workspace-switch').locator('.mode-toggle button')).toHaveCount(3);

    await page.getByTestId('workspace-switch').locator('.pro-mode-btn').click();
    await expect(page.getByTestId('pro-ribbon')).toBeVisible();
    await expect(header.getByTestId('pr-project')).toBeVisible();
  });

  test('the Stabileo mark is the way home: one button, which shows a house on hover', async ({ page }) => {
    await openBasic(page);
    const home = page.locator('.app-header').getByTestId('tb-home');
    await expect(home).toHaveCount(1);
    await expect(home).toContainText('Stabileo');
    const house = home.locator('.logo-house');
    await expect(house).toHaveCSS('opacity', '0');
    await home.hover();
    await expect(house).toHaveCSS('opacity', '1');
    await home.click();
    await expect(page).toHaveURL(/\/$|\/(es|en)\/?$/);
  });

  test('the panel opens on the left, moves right and remembers it', async ({ page }) => {
    await page.addInitScript(() => {
      try { if (!sessionStorage.getItem('side-seeded')) { sessionStorage.setItem('side-seeded', '1'); localStorage.removeItem('stabileo-panel-side'); } } catch { /* private */ }
    });
    await openBasic(page);
    await openBasicProjectPanel(page);
    expect((await sides(page, '[data-testid="basic-panel"]')).panelLeftOfModel).toBe(true);

    await page.getByTestId('panel-side').click();
    await expect(page.getByTestId('panel-side')).toHaveAttribute('data-side', 'right');
    expect((await sides(page, '[data-testid="basic-panel"]')).panelRightOfModel).toBe(true);

    await page.reload();
    await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 45_000 });
    await expect(page.getByTestId('panel-side')).toHaveAttribute('data-side', 'right');
  });

  test('PRO: the panel follows the same side, and says how wide it is on that side', async ({ page }) => {
    await page.addInitScript(() => { try { localStorage.setItem('stabileo-panel-side', 'left'); } catch { /* private */ } });
    await page.goto('/app/pro?e2e=1');
    await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 45_000 });
    expect((await sides(page, '.pro-sidebar')).panelLeftOfModel).toBe(true);
    const width = (await page.locator('.pro-sidebar').boundingBox())!.width;
    const read = (name: string) => page.evaluate((n) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(n)), name);
    await expect.poll(() => read('--st-left-panel-w')).toBeCloseTo(width, 0);
    expect(await read('--st-right-panel-w')).toBe(0);
    await page.getByTestId('panel-side').click();
    expect((await sides(page, '.pro-sidebar')).panelRightOfModel).toBe(true);
    await expect.poll(() => read('--st-right-panel-w')).toBeCloseTo(width, 0);
    expect(await read('--st-left-panel-w')).toBe(0);
  });

  test('Basic opens on Model data › Nodes, as wide as PRO\'s panel, and stays closed once closed', async ({ page }) => {
    await page.addInitScript(() => {
      try { if (!sessionStorage.getItem('open-seeded')) { sessionStorage.setItem('open-seeded', '1'); localStorage.removeItem('stabileo-panel-open'); localStorage.removeItem('stabileo-panel-width'); } } catch { /* private */ }
    });
    await openBasic(page);
    const panel = page.getByTestId('basic-panel');
    await expect(panel).toBeVisible();
    await expect(panel.getByTestId('dt-tab-nodes')).toHaveClass(/active/);
    const basicWidth = (await panel.boundingBox())!.width;

    await page.getByTestId('ws-pro').click();
    await expect(page.locator('.pro-sidebar')).toBeVisible();
    expect((await page.locator('.pro-sidebar').boundingBox())!.width).toBeCloseTo(basicWidth, 0);
    await expect(page.getByTestId('pro-panel-title')).toHaveText(/nodes/i);

    await page.getByTestId('ws-plane').click();
    await panel.locator('.bp-close').click();
    await expect(panel).toHaveCount(0);
    await page.reload();
    await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 45_000 });
    await expect(page.getByTestId('basic-panel')).toHaveCount(0);
  });

  for (const width of [1440, 1100]) {
    test(`at ${width} px Basic's tool options float over the model, which starts right under the ribbon`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await openBasic(page);
      const bar = page.getByTestId('tool-options-bar');
      await expect(bar).toBeVisible();
      const model = (await page.locator('.viewport-container').boundingBox())!;
      const box = (await bar.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(model.y);
      expect(box.x).toBeGreaterThanOrEqual(model.x);
      expect(box.x + box.width).toBeLessThanOrEqual(model.x + model.width + 1);
      const ribbon = (await page.getByTestId('ribbon').boundingBox())!;
      expect(model.y).toBeLessThanOrEqual(ribbon.y + ribbon.height + 1);
    });
  }

  test('the options bar is dragged by its grip, stays on the model when the window shrinks, and goes back on a double click', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 800 });
    await openBasic(page);
    const bar = page.getByTestId('tool-options-bar');
    const grip = page.getByTestId('tool-options-grip');
    const start = (await bar.boundingBox())!;
    const g = (await grip.boundingBox())!;
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
    await page.mouse.down();
    await page.mouse.move(g.x + g.width / 2 + 2000, g.y + g.height / 2 + 250, { steps: 8 });
    await page.mouse.up();
    const model = (await page.locator('.viewport-container').boundingBox())!;
    const moved = (await bar.boundingBox())!;
    expect(moved.y).toBeGreaterThan(start.y + 200);
    expect(moved.x + moved.width).toBeLessThanOrEqual(model.x + model.width - 7);
    expect(moved.x + moved.width).toBeGreaterThan(model.x + model.width - 12);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('stabileo-options-bar-pos'))).not.toBeNull();

    await page.setViewportSize({ width: 1000, height: 600 });
    await expect.poll(async () => {
      const m = (await page.locator('.viewport-container').boundingBox())!;
      const b = (await bar.boundingBox())!;
      return b.x >= m.x && b.x + b.width <= m.x + m.width + 1 && b.y + b.height <= m.y + m.height + 1;
    }).toBe(true);

    await grip.dblclick();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('stabileo-options-bar-pos'))).toBeNull();
    const m = (await page.locator('.viewport-container').boundingBox())!;
    const back = (await bar.boundingBox())!;
    expect(Math.abs(back.x + back.width / 2 - (m.x + m.width / 2))).toBeLessThan(2);
    expect(back.y - m.y).toBeLessThan(14);
  });

  test('a tab held in its mode asks before switching, and the hold belongs to that tab', async ({ page }) => {
    await openBasic(page);
    await loadModel(page, 'portal-frame');
    await page.getByTestId('ws-lock').click();
    await expect(page.getByTestId('ws-lock')).toHaveAttribute('aria-pressed', 'true');

    await page.getByTestId('ws-space').click();
    const ask = page.getByTestId('mode-lock-ask');
    await expect(ask).toBeVisible();
    await page.getByTestId('mode-lock-keep').click();
    await expect(ask).toHaveCount(0);
    await expect(page.getByTestId('tab-switcher')).toHaveAttribute('data-mode', '2D');

    await addTab(page);
    await expect(page.getByTestId('ws-lock')).toHaveAttribute('aria-pressed', 'false');
    await switchToTab(page, 0);
    await expect(page.getByTestId('ws-lock')).toHaveAttribute('aria-pressed', 'true');

    await page.getByTestId('ws-space').click();
    await page.getByTestId('mode-lock-unlock').click();
    await expect(page.getByTestId('tab-switcher')).toHaveAttribute('data-mode', '3D');
    await expect(page.getByTestId('ws-lock')).toHaveAttribute('aria-pressed', 'false');
  });

  test('File › New project opens a tab', async ({ page }) => {
    await openBasic(page);
    const before = await tabCount(page);
    await page.getByTestId('tb-file').click();
    await page.getByTestId('tb-file-menu').getByRole('menuitem').first().click();
    await expect(page.getByTestId('tab-switcher')).toHaveAttribute('data-count', String(before + 1));
  });

  test('File › Open file reads the chosen project, on a desktop and from the phone menu', async ({ page }, info) => {
    page.on('dialog', (d) => d.accept());
    await openBasic(page);
    await loadModel(page, 'portal-frame');
    const ded = await page.evaluate(() => window.__stabileo.serializeProject());
    const file = info.outputPath('portal.ded');
    writeFileSync(file, ded);
    const members = await page.evaluate(() => window.__stabileo.elementIds().length);
    for (const phone of [false, true]) {
      if (phone) await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => window.__stabileoActions.loadExample('pratt-truss'));
      await expect.poll(() => page.evaluate(() => window.__stabileo.elementIds().length)).not.toBe(members);
      const chooser = page.waitForEvent('filechooser');
      if (phone) { await page.getByTestId('hdr-project').click(); await page.getByTestId('phone-file-menu').getByTestId('fm-open').click(); }
      else { await page.getByTestId('tb-file').click(); await page.getByTestId('fm-open').click(); }
      await (await chooser).setFiles(file);
      await expect.poll(() => page.evaluate(() => window.__stabileo.elementIds().length), phone ? 'phone' : 'desktop').toBe(members);
    }
    await expect(page.locator('input[data-file-chooser]'), 'a chosen file takes its chooser with it').toHaveCount(0);
    for (let i = 0; i < 2; i++) {
      const left = page.waitForEvent('filechooser');
      await page.getByTestId('hdr-project').click();
      await page.getByTestId('phone-file-menu').getByTestId('fm-open').click();
      await left;
    }
    await expect(page.locator('input[data-file-chooser]'), 'an abandoned chooser is cleared by the next one').toHaveCount(1);
  });

  test('the history scrubber walks back to the start and forward again', async ({ page }) => {
    await openBasic(page);
    await loadModel(page, 'two-story-frame');
    const nodes = await page.evaluate(() => window.__stabileo.nodeCount());
    await page.getByTestId('rb-cmd-node').click();
    const canvas = page.locator('.viewport2d-wrapper canvas');
    const box = (await canvas.boundingBox())!;
    await canvas.click({ position: { x: box.width * 0.3, y: box.height * 0.3 } });
    await canvas.click({ position: { x: box.width * 0.6, y: box.height * 0.3 } });
    await expect.poll(() => page.evaluate(() => window.__stabileo.nodeCount())).toBeGreaterThan(nodes);
    const edited = await page.evaluate(() => window.__stabileo.nodeCount());

    await page.getByTestId('tb-history').click();
    const scrub = page.getByTestId('tb-history-scrub');
    await scrub.fill('0');
    await expect(page.getByTestId('tb-undo')).toBeDisabled();
    await page.getByTestId('tb-history-pop').getByRole('button').last().click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.nodeCount())).toBe(edited);
  });
});

test.describe('@smoke examples and tutorials', () => {
  test('an empty tab offers examples with previews, and one loads from the card', async ({ page }) => {
    await page.addInitScript(() => { try { localStorage.setItem('stabileo-start-card', 'on'); } catch { /* private */ } });
    await openBasic(page);
    const card = page.getByTestId('start-card');
    await expect(card).toBeVisible();
    await expect(card.locator('[data-testid^="start-example-"]')).toHaveCount(3);
    await expect.poll(() => card.locator('svg[data-preview]:has(path.xp-member)').count()).toBe(3);
    await card.getByTestId('start-example-portal-frame').click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.nodeCount())).toBeGreaterThan(0);
    await expect(card).toHaveCount(0);
  });

  test('each mode offers its own three examples at start', async ({ page }) => {
    await page.addInitScript(() => { try { localStorage.setItem('stabileo-start-card', 'on'); } catch { /* private */ } });
    await openBasic(page);
    const picks = () => page.getByTestId('start-card').locator('[data-testid^="start-example-"]')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.replace('start-example-', '')));
    await expect.poll(picks).toEqual(['portal-frame', 'pratt-truss', 'continuous-beam']);
    await page.getByTestId('ws-space').click();
    await expect.poll(picks).toEqual(['3d-portal-frame', '3d-space-truss', 'pro-simple-shed']);
    await page.getByTestId('ws-pro').click();
    await expect.poll(picks).toEqual(BUILD_FEATURES.proPlatesUnified
      ? ['pro-rc-party-wall', 'pro-concrete-wall-storehouse', 'la-bombonera']
      : ['pro-concrete-wall-storehouse', 'la-bombonera', 'pro-simple-shed']);
  });

  test('every example is a shelf away in every mode: a PRO one turns a Basic tab to PRO, and back', async ({ page }) => {
    await openBasic(page);
    const tab = page.getByTestId('tab-switcher');
    await page.getByTestId('tb-file').click();
    await page.getByTestId('tb-open-example').click();
    await expect(page.getByTestId('ex-group-pro')).toBeVisible();
    await page.getByTestId('ex-group-pro').click();
    await page.getByTestId('pl-shelf-all').click();
    await page.locator('[data-example="pro-guyed-tower"] .pp-ex').click();
    const confirm = page.getByTestId('pp-example-confirm');
    if (await confirm.count()) await confirm.getByRole('button').first().click();
    await expect(page).toHaveURL(/\/app\/pro/);
    await expect(tab).toHaveAttribute('data-mode', 'PRO');
    await expect.poll(() => page.evaluate(() => window.__stabileo.elementIds().length)).toBeGreaterThan(20);

    await page.getByTestId('tb-file').click();
    await page.getByTestId('tb-open-example').click();
    await page.getByTestId('ex-group-2d').click();
    await page.getByTestId('example-pratt-truss').click();
    await page.getByTestId('example-confirm').getByRole('button').first().click();
    await expect(page).toHaveURL(/\/app\/basic/);
    await expect(tab).toHaveAttribute('data-mode', '2D');
    await expect.poll(() => page.evaluate(() => window.__stabileo.elementIds().length)).toBe(17);
  });

  test('a tab held in 2D opens a 3D example in a tab of its own, without asking to replace its model', async ({ page }) => {
    await openBasic(page);
    await loadModel(page, 'portal-frame');
    const kept = await page.evaluate(() => window.__stabileo.elementIds().length);
    await page.getByTestId('ws-lock').click();
    await page.getByTestId('tb-file').click();
    await page.getByTestId('tb-open-example').click();
    await page.getByTestId('ex-group-3d').click();
    await page.getByTestId('example-3d-portal-frame').click();
    await expect(page.getByTestId('example-confirm')).toHaveCount(0);
    await expect.poll(() => tabModes(page)).toEqual(['2D', '3D']);
    await switchToTab(page, 0);
    await expect(page.getByTestId('tab-switcher')).toHaveAttribute('data-mode', '2D');
    await expect.poll(() => page.evaluate(() => window.__stabileo.elementIds().length)).toBe(kept);

    await page.getByTestId('tb-file').click();
    await page.getByTestId('tb-open-example').click();
    await page.getByTestId('ex-group-pro').click();
    await page.locator('[data-testid="pp-gallery"] [data-example="pro-simple-shed"] .pp-ex').click();
    await expect(page.getByTestId('pp-example-confirm'), 'a PRO example from a held tab replaces nothing either').toHaveCount(0);
    await expect(page.getByTestId('tab-switcher')).toHaveAttribute('data-count', '3');
    expect((await tabModes(page))[0]).toBe('2D');
  });

  test('"Don\'t show at start" is remembered', async ({ page }) => {
    await page.addInitScript(() => {
      try { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('stabileo-start-card', 'on'); } } catch { /* private */ }
    });
    await openBasic(page);
    await page.getByTestId('start-off').click();
    await expect(page.getByTestId('start-card')).toHaveCount(0);
    await page.reload();
    await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 45_000 });
    await expect(page.getByTestId('start-card')).toHaveCount(0);
  });

  test('File › Open example opens the gallery with previews, and a 3D example loads', async ({ page }) => {
    await openBasic(page);
    await page.getByTestId('tb-file').click();
    await page.getByTestId('tb-open-example').click();
    const dialog = page.getByTestId('examples-dialog');
    await expect(dialog).toBeVisible();
    await expect.poll(() => dialog.locator('svg[data-preview] path.xp-member').count()).toBeGreaterThan(10);
    await dialog.getByTestId('ex-group-3d').click();
    await dialog.getByTestId('example-3d-portal-frame').click();
    await expect(dialog).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.__stabileo.nodeCount())).toBeGreaterThan(0);
  });

  test('File › View tutorials lists every walkthrough, Basic and PRO in their tabs, and links the YouTube channel', async ({ page }) => {
    await openBasic(page);
    await page.getByTestId('tb-file').click();
    await page.getByTestId('tb-tutorials').click();
    const dialog = page.getByTestId('tutorials-dialog');
    await expect(dialog.locator('[data-testid^="demo-"]')).toHaveCount(9);
    await dialog.getByTestId('tutorials-tab-pro').click();
    await expect(dialog.locator('[data-testid^="demo-"]')).toHaveCount(5);
    await expect(dialog.getByTestId('tutorials-youtube')).toHaveAttribute('href', 'https://www.youtube.com/@stabileoapp');
    await expect(dialog.getByTestId('tutorials-youtube')).toHaveAttribute('target', '_blank');
    const inside = () => page.evaluate(() => !!document.activeElement?.closest('[data-testid="tutorials-dialog"]'));
    expect(await inside(), 'the dialog takes the keyboard when it opens').toBe(true);
    for (let i = 0; i < 12; i++) await page.keyboard.press(i % 3 ? 'Tab' : 'Shift+Tab');
    expect(await inside(), 'and keeps it while it is open').toBe(true);
  });

  test('Project no longer holds the examples or the tutorials', async ({ page }) => {
    await openBasic(page);
    await openBasicProjectPanel(page);
    const panel = page.getByTestId('basic-panel');
    await expect(panel.getByTestId('ex-group-2d')).toHaveCount(0);
    await expect(panel.getByTestId('demo-menu-toggle')).toHaveCount(0);
  });
});

test.describe('@smoke examples on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the phone File menu carries the doors a phone has no title bar for', async ({ page }) => {
    await openBasic(page);
    await page.getByTestId('hdr-project').click();
    await page.getByTestId('phone-file-menu').getByTestId('tb-open-example').click();
    await expect(page.getByTestId('examples-dialog')).toBeVisible();
    await page.getByTestId('pp-gallery-close').click();
    await page.getByTestId('hdr-project').click();
    await page.getByTestId('phone-file-menu').getByTestId('tb-tutorials').click();
    await expect(page.getByTestId('tutorials-youtube')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByTestId('hdr-project').click();
    await page.getByTestId('phone-file-menu').getByTestId('fm-project').click();
    await expect(page.locator('[data-testid="basic-panel"][data-panel="project"]')).toBeVisible();
  });
});

test.describe('@smoke leaving Educational on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  for (const [choice, url] of [['plane', /\/app\/basic/], ['space', /\/app\/basic/], ['pro', /\/app\/pro/]] as const) {
    test(`the mode menu takes an exercise to ${choice}`, async ({ page }) => {
      await page.goto('/app/education?e2e=1');
      await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 45_000 });
      const select = page.locator('.mode-select-mobile');
      await expect(select).toHaveValue('educativo');
      await select.selectOption(choice);
      await expect(page).toHaveURL(url);
      await expect(select).toHaveValue(choice);
    });
  }
});

test.describe('@smoke the side panel follows the model between modes', () => {
  test('Members in Basic is Members in PRO; a PRO-only tab comes back as Model data on the nodes', async ({ page }) => {
    await openBasic(page);
    await page.getByTestId('rb-cmd-sections').click();
    await page.getByTestId('dt-tab-elements').click();
    await expect(page.getByTestId('dt-tab-elements')).toHaveClass(/active/);
    await page.getByTestId('ws-pro').click();
    await expect(page.getByTestId('pro-panel-title')).toHaveText(/Members/);

    await page.evaluate(() => window.__stabileoActions.openProTab('grid'));
    await page.getByTestId('ws-space').click();
    await expect(page.getByTestId('basic-panel')).toHaveAttribute('data-panel', 'data');
    await expect(page.getByTestId('dt-tab-nodes')).toHaveClass(/active/);

    await page.getByTestId('ws-pro').click();
    await page.getByTestId('pro-panel-close').click();
    await page.getByTestId('ws-space').click();
    await expect(page.getByTestId('basic-panel'), 'a panel closed in PRO stays closed in Basic').toHaveCount(0);
  });
});

test.describe('@smoke moving and selecting from the floating bar', () => {
  test('Move switches between the view and the nodes, and Select between kinds, with All a press away', async ({ page }) => {
    await openBasic(page);
    await page.getByTestId('rb-cmd-move').click();
    await page.getByTestId('bar-move-nodes').click();
    await expect(page.getByTestId('bar-move-nodes')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('move-nodes')).toHaveClass(/on/);
    await page.getByTestId('bar-move-view').click();
    await expect(page.getByTestId('move-view')).toHaveClass(/on/);

    await page.getByTestId('rb-cmd-select').click();
    const kinds = ['elements', 'nodes', 'supports', 'loads'];
    for (const k of kinds) await expect(page.getByTestId(`bar-select-${k}`), `${k}: selecting starts on All`).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('bar-select-nodes').click();
    await expect(page.getByTestId('bar-select-nodes')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('bar-select-elements')).toHaveAttribute('aria-pressed', 'false');

    await page.getByTestId('bar-select-all').click();
    for (const k of kinds) await expect(page.getByTestId(`bar-select-${k}`)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('select-all-kinds')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('multi-kind')).toBeChecked();

    // From All, a kind pressed is the kind wanted.
    await page.getByTestId('bar-select-loads').click();
    await expect(page.getByTestId('select-all-kinds')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('bar-select-loads')).toHaveAttribute('aria-pressed', 'true');
    for (const k of kinds.filter((k) => k !== 'loads')) await expect(page.getByTestId(`bar-select-${k}`)).toHaveAttribute('aria-pressed', 'false');

    await page.getByTestId('select-all-kinds').click();
    await expect(page.getByTestId('bar-select-elements')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('select-all-kinds').click();
    await expect(page.getByTestId('multi-kind')).not.toBeChecked();
  });
});

test.describe('@smoke the project’s properties, apart from saving and exporting', () => {
  test('File › Project properties holds the data, the regulations and the templates', async ({ page }) => {
    await page.goto('/app/pro?e2e=1');
    await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 45_000 });
    await page.getByTestId('pr-project').click();
    const panel = page.getByTestId('pro-project-tab');
    await expect(panel.getByTestId('pp-save')).toBeVisible();
    await expect(panel.getByTestId('project-info')).toHaveCount(0);
    await expect(panel.getByTestId('office-templates')).toHaveCount(0);
    await expect(panel.getByTestId('project-regulations')).toHaveCount(0);

    await page.getByTestId('tb-file').click();
    await page.getByTestId('tb-project-settings').click();
    const dialog = page.getByTestId('project-settings');
    await expect(dialog.getByTestId('project-info')).toBeVisible();
    await dialog.getByTestId('pi-job').fill('Nave Norte');
    await dialog.getByTestId('pi-job').blur();
    expect(await page.evaluate(() => (window.__stabileo.entityData('setting', 'projectInfo') as { job?: string })?.job)).toBe('Nave Norte');

    await dialog.getByTestId('ps-page-regulations').click();
    await expect(dialog.getByTestId('project-regulations')).toBeVisible();
    await dialog.getByTestId('ps-page-templates').click();
    const templates = dialog.getByTestId('office-templates');
    await expect(templates).toBeVisible();
    await expect(templates, 'the group is named, its summary heading gone').toHaveAttribute('role', 'group');
    await expect(templates).toHaveAttribute('aria-label', /\S/);

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  test('a way out of the regulations to the side panel closes the dialog', async ({ page }) => {
    await page.goto('/app/pro?e2e=1');
    await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 45_000 });
    await page.getByTestId('tb-file').click();
    await page.getByTestId('tb-project-settings').click();
    await page.getByTestId('ps-page-regulations').click();
    await page.getByTestId('role-info-concrete').locator('summary').click();
    await page.getByTestId('regs-edit-materials').click();
    await expect(page.getByTestId('project-settings')).toHaveCount(0);
  });
});

test.describe('@smoke reaching us from the title bar', () => {
  test('Discord opens the community, and with sign-in off there is no comment button to fail', async ({ page }) => {
    await openBasic(page);
    await expect(page.getByTestId('report-bug')).toHaveCount(0);
    const discord = page.getByTestId('tb-discord');
    await expect(discord).toBeVisible();
    await expect(discord).toHaveAttribute('href', 'https://discord.gg/Q53rp7FKXA');
    await expect(discord).toHaveAttribute('target', '_blank');
    await expect(page.getByTestId('tb-feedback')).toHaveCount(0);
  });
});

/** The explanation sits behind an info mark on the box's own row, and opens on a press. */
async function tipBesideItsBox(page: Page, testid: string) {
  const row = page.getByTestId(testid).locator('xpath=ancestor::label[1]');
  const mark = row.locator('[data-info-tip]');
  await mark.click();
  const tip = page.getByRole('tooltip');
  const shown = (await tip.innerText()).trim().length > 0;
  const checked = await page.getByTestId(testid).isChecked();
  await page.keyboard.press('Escape');
  return { marks: await mark.count(), shown, checked };
}

test.describe('@smoke settings in every mode', () => {
  test('sections in order, and each explanation behind a mark beside its box', async ({ page }) => {
    await openBasic(page);
    await page.getByTestId('rb-settings').click();
    const headings = () => page.locator('.cfg .cfg-heading').allInnerTexts();
    expect((await headings()).map((h) => h.toLowerCase())).toEqual(['view', 'grid', 'model', 'results', 'general']);
    const eduWas = await page.getByTestId('cfg-edu-in-basic').isChecked();
    expect(await tipBesideItsBox(page, 'cfg-edu-in-basic')).toEqual({ marks: 1, shown: true, checked: eduWas });

    await page.getByTestId('ws-space').click();
    await expect(page.getByTestId('cfg-grid-extent')).toBeVisible();
    await expect(page.getByTestId('cfg-node-style')).toBeVisible();

    await page.getByTestId('ws-pro').click();
    await expect(page.getByTestId('pro-settings'), 'Settings stays open on the way to PRO').toHaveAttribute('aria-pressed', 'true');
    expect((await headings()).map((h) => h.toLowerCase())).toEqual(['view', 'grid', 'model', 'results', 'general']);
    const designWas = await page.getByTestId('cfg-design-in-pro').isChecked();
    expect(await tipBesideItsBox(page, 'cfg-design-in-pro')).toEqual({ marks: 1, shown: true, checked: designWas });
    await page.getByTestId('cfg-live-calc').check();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('liveCalc'))).toBe('true');
  });
});

test.describe('@smoke one tab, three modes', () => {
  const tabs = (page: Page) => page.getByTestId('tab-switcher');
  const members = (page: Page) => page.evaluate(() => window.__stabileo.elementIds().length);

  test('a model goes 2D → 3D → Professional and back down unchanged, with no question', async ({ page }) => {
    await openBasic(page);
    await expect(page.getByTestId('workspace-switch').locator('.mode-toggle button')).toHaveCount(3);
    await loadModel(page, 'portal-frame');
    const before = await members(page);

    await page.getByTestId('ws-space').click();
    await expect(tabs(page)).toHaveAttribute('data-mode', '3D');
    await page.getByTestId('ws-pro').click();
    await expect(page).toHaveURL(/\/app\/pro/);
    await expect(tabs(page)).toHaveAttribute('data-mode', 'PRO');
    expect(await members(page)).toBe(before);

    await page.getByTestId('ws-plane').click();
    await expect(page.getByTestId('pro-to-basic')).toHaveCount(0);
    await expect(page).toHaveURL(/\/app\/basic/);
    await expect(tabs(page)).toHaveAttribute('data-mode', '2D');
    expect(await members(page)).toBe(before);
    await expect(tabs(page)).toHaveAttribute('data-count', '1');
  });

  const shells = (page: Page) => page.evaluate(() => window.__stabileo.shellCount());

  async function openShellModel(page: Page) {
    await page.goto('/app/pro?e2e=1');
    await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 45_000 });
    await loadModel(page, 'mat-foundation');
  }

  test('a Professional model with shells is seen in Basic in the same tab, and comes back whole', async ({ page }) => {
    await openShellModel(page);
    const before = await members(page);
    const plates = await shells(page);
    expect(plates).toBeGreaterThan(0);

    await page.getByTestId('ws-space').click();
    const dialog = page.getByTestId('pro-to-basic');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId('pro-to-basic-simplified')).toContainText(/56/);
    await dialog.getByTestId('pro-to-basic-stay').click();
    await expect(dialog).toHaveCount(0);
    await expect(tabs(page)).toHaveAttribute('data-mode', 'PRO');

    await page.getByTestId('ws-space').click();
    await page.getByTestId('pro-to-basic-view').click();
    await expect(page).toHaveURL(/\/app\/basic/);
    await expect(tabs(page)).toHaveAttribute('data-count', '1');
    await expect(tabs(page)).toHaveAttribute('data-mode', 'PRO → 3D');
    await expect(page.getByTestId('view-banner')).toBeVisible();
    expect(await shells(page)).toBe(0);
    expect(await members(page), 'the slab is read as members: joined to the beams under it, or strips of its own').toBeGreaterThanOrEqual(before);

    await page.getByTestId('ws-plane').click();
    await page.getByTestId('s2d-mode-project').click();
    await page.getByTestId('s2d-apply').click();
    await expect(tabs(page)).toHaveAttribute('data-mode', 'PRO → 2D');
    const banner = page.getByTestId('view-banner');
    expect((await banner.boundingBox())!.height, 'the view notice takes at most two rows').toBeLessThan(64);
    await expect(page.getByTestId('view-banner-close'), 'a projection that leaves the slab-only self-weight out keeps its notice').toHaveCount(0);
    await expect(tabs(page)).toHaveAttribute('data-mode', 'PRO → 2D');

    await page.getByTestId('ws-pro').click();
    await expect(page).toHaveURL(/\/app\/pro/);
    await expect(tabs(page)).toHaveAttribute('data-count', '1');
    await expect(tabs(page)).toHaveAttribute('data-mode', 'PRO');
    await expect(page.getByTestId('view-banner')).toHaveCount(0);
    expect(await shells(page)).toBe(plates);
    expect(await members(page)).toBe(before);

  });

  test('a view notice closed on one view comes back on the next', async ({ page }) => {
    await page.goto('/app/pro?e2e=1');
    await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 45_000 });
    await loadModel(page, 'full-stadium');
    expect(await shells(page)).toBeGreaterThan(0);
    await page.getByTestId('ws-space').click();
    await page.getByTestId('pro-to-basic-view').click();
    const banner = page.getByTestId('view-banner');
    await expect(banner).toBeVisible();
    await page.getByTestId('view-banner-close').click();
    await expect(banner).toHaveCount(0);

    await page.getByTestId('ws-pro').click();
    await expect(tabs(page)).toHaveAttribute('data-mode', 'PRO');
    await page.getByTestId('ws-space').click();
    await page.getByTestId('pro-to-basic-view').click();
    await expect(tabs(page)).toHaveAttribute('data-mode', 'PRO → 3D');
    await expect(banner, 'a notice closed on one view comes back on the next').toBeVisible();
  });

  test('to edit, the view moves to a new tab and this one is PRO again', async ({ page }) => {
    await openShellModel(page);
    const plates = await shells(page);
    await page.getByTestId('ws-space').click();
    await page.getByTestId('pro-to-basic-view').click();
    await expect(tabs(page)).toHaveAttribute('data-mode', 'PRO → 3D');

    await page.evaluate(() => window.__stabileoActions.moveNode(window.__stabileo.nodeIds()[0], -1, -1, 0));
    await page.getByTestId('toast-view-to-tab').click();
    await expect(tabs(page)).toHaveAttribute('data-count', '2');
    expect((await tabModes(page))[1]).toBe('3D');
    await openTabList(page);
    await expect(page.getByTestId('tab-switcher-row').nth(1).locator('.mts-row-name')).toHaveText(/PRO → 3D/);
    await closeTabList(page);
    expect(await page.evaluate(() => window.__stabileo.nodePos(window.__stabileo.nodeIds()[0])!.x)).toBe(-1);

    await switchToTab(page, 0);
    await expect(tabs(page)).toHaveAttribute('data-mode', 'PRO');
    expect(await shells(page)).toBe(plates);
    expect(await page.evaluate(() => window.__stabileo.nodePos(window.__stabileo.nodeIds()[0])!.x)).toBe(0);
  });

  test('or straight to an editable copy, and the PRO tab stays', async ({ page }) => {
    await openShellModel(page);
    const before = await members(page);
    await page.getByTestId('ws-space').click();
    await page.getByTestId('pro-to-basic-copy').click();
    await expect(tabs(page)).toHaveAttribute('data-count', '2');
    expect((await tabModes(page))[1]).toBe('3D');
    await expect(page).toHaveURL(/\/app\/basic/);
    expect(await members(page)).toBeGreaterThanOrEqual(before);
    expect(await shells(page)).toBe(0);
    await switchToTab(page, 0);
    await expect(tabs(page)).toHaveAttribute('data-mode', 'PRO');
    await expect(page).toHaveURL(/\/app\/pro/);
  });
});

test.describe('@smoke the light theme', () => {
  const cornerPixel = (page: Page, selector: string) => page.evaluate((sel) => {
    const c = [...document.querySelectorAll<HTMLCanvasElement>(sel)].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    const probe = document.createElement('canvas');
    probe.width = 1; probe.height = 1;
    const g = probe.getContext('2d')!;
    g.drawImage(c, 4, c.height - 4, 1, 1, 0, 0, 1, 1);
    return [...g.getImageData(0, 0, 1, 1).data.slice(0, 3)];
  }, selector);

  test('Settings turns the whole editor light, the drawing included, and it stays after a reload', async ({ page }) => {
    await openBasic(page);
    await loadModel(page, 'portal-frame');
    const canvas = '.viewport2d-wrapper canvas';
    expect(Math.max(...await cornerPixel(page, canvas)), 'the drawing starts on the dark ground').toBeLessThan(90);

    await page.getByTestId('rb-settings').click();
    await page.getByTestId('cfg-theme').selectOption('light');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect.poll(async () => Math.min(...await cornerPixel(page, canvas)), { message: 'the drawing is redrawn on a light ground' }).toBeGreaterThan(200);

    await page.reload();
    await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 45_000 });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await page.getByTestId('ws-space').click();
    await loadModel(page, '3d-portal-frame');
    const scene = '.viewport3d-wrapper canvas';
    await expect.poll(async () => Math.min(...await cornerPixel(page, scene)), { message: 'the 3D scene is light too' }).toBeGreaterThan(200);

    const toggle = page.getByTestId('theme-toggle');
    await expect(toggle).toHaveAccessibleName('Switch to dark mode');
    await toggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(toggle).toHaveAccessibleName('Switch to light mode');
    await expect.poll(async () => Math.max(...await cornerPixel(page, scene))).toBeLessThan(90);
    if (!(await page.getByTestId('cfg-theme').isVisible())) await page.getByTestId('rb-settings').click();
    await expect(page.getByTestId('cfg-theme'), 'the title bar button and Settings are one setting').toHaveValue('dark');
  });

  test('the home page takes the editor theme: light carries over, and dark is the site ink rather than the editor slate', async ({ page }) => {
    await page.addInitScript(() => { try { if (!sessionStorage.getItem('seeded')) localStorage.setItem('stabileo-theme', 'dark'); sessionStorage.setItem('seeded', '1'); } catch { /* private */ } });
    await openBasic(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.locator('.app-header').getByTestId('tb-home').click();
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', /./);
    await page.goBack();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByTestId('theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.locator('.app-header').getByTestId('tb-home').click();
    await expect(page.locator('#app .site-header')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });

  test('switching the theme keeps the 3D view where the user left it', async ({ page }) => {
    await openBasic(page);
    await page.getByTestId('ws-space').click();
    await loadModel(page, '3d-portal-frame');
    await page.getByTestId('cam-menu').click();
    await page.getByTestId('cam-view-top').click();
    await page.waitForTimeout(250);
    const before = (await page.evaluate(() => window.__stabileo.cameraState()))!;
    await page.getByTestId('theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect.poll(async () => (await page.evaluate(() => window.__stabileo.cameraState()))!.polarDeg).toBeCloseTo(before.polarDeg, 1);
    const after = (await page.evaluate(() => window.__stabileo.cameraState()))!;
    expect(Math.max(...after.pos.map((v, i) => Math.abs(v - before.pos[i])))).toBeLessThan(1e-6);
  });

  test('the title bar toggle is a desktop control; a phone switches the theme in Settings and keeps it', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openBasic(page);
    await expect(page.getByTestId('theme-toggle')).toHaveCount(0);
    const html = page.locator('html');
    const pick = (await html.getAttribute('data-theme')) === 'light' ? 'dark' : 'light';
    await page.getByTestId('rb-settings').click();
    await page.getByTestId('cfg-theme').selectOption(pick);
    await expect(html).toHaveAttribute('data-theme', pick);
    await page.reload();
    await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 45_000 });
    await expect(html).toHaveAttribute('data-theme', pick);
    if (!(await page.getByTestId('cfg-theme').isVisible())) await page.getByTestId('rb-settings').click();
    await expect(page.getByTestId('cfg-theme')).toHaveValue(pick);
  });

  test('on a tablet the title bar makes room for the toggle by folding labels first', async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 720 });
    await openBasic(page);
    await page.getByTestId('ws-pro').click();
    await expect(page.getByTestId('pro-settings')).toBeVisible();
    await expect(page.getByTestId('theme-toggle')).toBeVisible();
    expect(await page.evaluate(() => document.body.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect(page.getByTestId('theme-toggle')).toBeVisible();
  });
});
