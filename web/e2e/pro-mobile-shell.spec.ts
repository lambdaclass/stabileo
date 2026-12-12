/**
 * PRO's phone shell: the bar's controls have to work with the sheet SHUT.
 *
 * ── The defect this exists for ─────────────────────────────────────
 *
 * `proPanelRef` is bound by `ProPanel`, and on a phone that component mounts
 * only inside `{#if uiStore.isMobile && uiStore.rightDrawerOpen ...}`. Calcular
 * asked that ref whether it could solve:
 *
 *     disabled={!(proPanelRef?.canSolve() ?? false)}
 *
 * With the sheet shut there is no instance, so the ref is null, so the button
 * renders disabled — and being disabled its own onclick cannot fire, so it
 * cannot open the sheet that would create the panel that would enable it. The
 * sheet starts shut, so Calcular was dead on arrival and went dead again on
 * every close.
 *
 * ── Why no existing test caught it ────────────────────────────────
 *
 * Two reasons, and both are worth keeping in mind when adding to this file.
 *
 * The suite had NOTHING on `pmt-solve` — the whole PRO phone bar was untested.
 * And the manual audit that accompanied the shell work pressed "every visible,
 * ENABLED control", which by construction skips a control that is wrongly
 * disabled. A dead button is invisible to a method that only presses live ones.
 *
 * So the assertions here are about the button being ENABLED and about a press
 * producing a solve — not about it merely existing.
 */

import { test, expect, loadModel } from './fixtures';

type Page = import('@playwright/test').Page;

/** Small enough that a solve is quick; real enough that `hasModel` is true. */
const SMALL = 'rc-qa-diagnostic';

/** iPhone SE. The narrowest width the shell claims to support. */
const PHONE = { width: 375, height: 667 };

/*
 * A phone, on the model. The fixture boots on Design's member list (the screen the RC specs were
 * written against); on a phone Design is a full-screen sheet over the bar these tests press, so
 * they start where a phone user does, on the model.
 */
async function toPhone(page: import('@playwright/test').Page): Promise<void> {
  await page.setViewportSize(PHONE);
  await page.evaluate(() => window.__stabileoActions.openProTab('nodes'));
}

test.describe('@smoke PRO phone bar — Calcular', () => {
  test('is enabled with the sheet shut, and solves when pressed', async ({ pro: page }) => {
    await toPhone(page);

    const solve = page.getByTestId('pmt-solve');
    await expect(solve, 'the phone bar mounts below 768 px').toBeVisible();

    /*
     * The precondition that produced the bug. If this ever fails because
     * something started opening the sheet on boot, the test below stops
     * covering the reported defect even while passing — so it is asserted
     * rather than assumed.
     */
    await expect(
      page.getByTestId('pm-grid-toggle'),
      'the sheet must start shut, or this test is not exercising the defect',
    ).toHaveCount(0);

    await loadModel(page, SMALL);

    /*
     * THE assertion. Before the fix this was `disabled`, because the panel
     * that answers `canSolve()` had not been mounted.
     */
    await expect(
      solve,
      'Calcular must be live once a model exists, sheet open or not — it cannot ' +
        'depend on the panel it is meant to open',
    ).toBeEnabled();

    const before = await page.evaluate(() => window.__stabileo.solveCount());
    await solve.click();

    /*
     * Pressing has to SOLVE, not merely open the sheet. The press sets
     * `rightDrawerOpen` and then awaits `tick()` before calling into the panel,
     * because the panel does not exist at the moment of the click — it is
     * mounted by that very assignment.
     */
    await expect
      .poll(() => page.evaluate(() => window.__stabileo.solveCount()), {
        message: 'the press must reach ProPanel.solve(), not just open the sheet',
      })
      .toBeGreaterThan(before);

    await expect(page.getByTestId('pm-grid-toggle'), 'and the sheet opens').toBeVisible();
  });

  test('stays enabled after the sheet is closed again', async ({ pro: page }) => {
    await toPhone(page);
    await loadModel(page, SMALL);

    // Open it the way a reader would, then shut it.
    await page.getByTestId('pmt-solve').click();
    await expect(page.getByTestId('pm-grid-toggle')).toBeVisible();
    await page.getByTestId('pro-sheet-close').click();
    await expect(page.getByTestId('pm-grid-toggle')).toHaveCount(0);

    /*
     * Closing the sheet unmounts `ProPanel`, and Svelte sets a `bind:this` back
     * to null on destroy — which is the same null the first-load case had. A
     * fix that only seeded the ref once would pass the test above and fail here.
     */
    await expect(
      page.getByTestId('pmt-solve'),
      'closing the sheet unmounts the panel and nulls the ref; Calcular must survive it',
    ).toBeEnabled();
  });
});

/**
 * The floating results panel, and the door it lost.
 *
 * `MobileResultsPanel` is PRO-only and used to be opened by a button on the
 * toolbar this bar replaced. The bar arrived without it, so the panel was
 * reachable one way only — it opened itself after every solve, over the
 * results sheet — and its ✕ was a one-way exit.
 *
 * Both halves are asserted, because fixing either alone leaves a defect: an
 * opener with the auto-open still in place restores two panels arguing over
 * one screen, and dropping the auto-open without an opener makes the panel
 * unreachable outright.
 */
test.describe('@smoke PRO phone bar — the results panel', () => {
  const panel = (page: Page) => page.locator('.mrp-panel');

  test('a solve does not raise it, and the bar can', async ({ pro: page }) => {
    await toPhone(page);
    await loadModel(page, SMALL);

    const opener = page.getByTestId('pmt-results');
    await page.getByTestId('pmt-stage-analyse').click();
    await expect(opener, 'nothing to read yet, so nothing to open').toBeDisabled();

    await page.getByTestId('pmt-solve').click();
    await expect
      .poll(() => page.evaluate(() => window.__stabileo.solveCount()))
      .toBeGreaterThan(0);

    /*
     * The sheet answers the solve. A second surface on top of it is the bug,
     * not the feature — `ProPanel.solve()` has already switched to Results.
     */
    await expect(page.getByTestId('pm-grid-toggle'), 'the sheet opens').toBeVisible();
    await expect(
      panel(page),
      'a solve must not raise the floating panel over the sheet',
    ).toHaveCount(0);

    await page.getByTestId('pmt-stage-analyse').click();
    await expect(opener, 'with results, the Analyse grid can offer it').toBeEnabled();
    await opener.click();
    await expect(panel(page), 'the bar opens it').toHaveCount(1);
  });

  test('its ✕ is not a one-way exit', async ({ pro: page }) => {
    await toPhone(page);
    await loadModel(page, SMALL);
    await page.getByTestId('pmt-solve').click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.solveCount())).toBeGreaterThan(0);

    const opener = page.getByTestId('pmt-results');
    await page.getByTestId('pmt-stage-analyse').click();
    await opener.click();
    await expect(panel(page)).toHaveCount(1);

    await page.locator('.mrp-close').click();
    await expect(panel(page)).toHaveCount(0);

    // THE regression. Before this, the only way back was to solve again.
    await opener.click();
    await expect(panel(page), 'closing it must not strand the reader').toHaveCount(1);
  });
});

/**
 * The bar opens the sheet the way Basic's ribbon opens its panel: a stage button shows that
 * stage's commands, a command shows its content under a one-line head, and the same button
 * pressed again over its own commands shuts the sheet. There is no bottom bar.
 */
test.describe('@smoke PRO phone bar — stages and File', () => {
  test('a stage opens its commands, a command its content, and the stage again shuts the sheet', async ({ pro: page }) => {
    await toPhone(page);
    await expect(page.getByTestId('mobile-panel-toggle')).toHaveCount(0);
    const model = page.getByTestId('pmt-stage-model');
    const head = page.getByTestId('pm-grid-toggle');

    await model.click();
    await expect(head).toHaveAttribute('aria-expanded', 'true');
    await expect(model).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('pm-cmd-elements')).toBeVisible();
    await page.getByTestId('pm-cmd-elements').click();
    await expect(head).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('pm-place')).toHaveText(/\S/);
    expect((await head.boundingBox())!.height, 'the head is one row').toBeLessThanOrEqual(44);

    await page.getByTestId('pmt-stage-analyse').click();
    await expect(head).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('pm-cmd-diagnostics')).toBeVisible();
    await expect(page.getByTestId('pmt-stage-analyse')).toHaveAttribute('aria-pressed', 'true');
    await expect(model).toHaveAttribute('aria-pressed', 'false');

    await page.getByTestId('pmt-stage-analyse').click();
    await expect(head).toHaveCount(0);
  });

  test('a new project from File closes the sheet, with no start card to do it', async ({ pro: page }) => {
    await toPhone(page);
    expect(await page.evaluate(() => localStorage.getItem('stabileo-start-card')), 'the start card is off here').toBe('off');
    await page.getByTestId('pmt-stage-model').click();
    await expect(page.getByTestId('pm-grid')).toBeVisible();
    await page.getByTestId('pmt-file').click();
    await page.getByTestId('phone-file-menu').getByTestId('fm-new').click();
    await expect(page.locator('.pro-content'), 'the sheet is closed on the new model').toHaveCount(0);
    await expect(page.getByTestId('pmt-stage-model')).toHaveAttribute('aria-pressed', 'false');
  });

  test('File opens the document commands, and Project from there', async ({ pro: page }) => {
    await toPhone(page);
    await page.getByTestId('pmt-file').click();
    const menu = page.getByTestId('phone-file-menu');
    await expect(menu).toBeVisible();
    for (const id of ['fm-new', 'fm-open', 'tb-open-example', 'tb-tutorials', 'fm-save', 'fm-project', 'tb-project-settings']) {
      await expect(menu.getByTestId(id), id).toBeVisible();
    }
    await menu.getByTestId('fm-project').click();
    await expect(menu).toHaveCount(0);
    await expect(page.getByTestId('pm-place')).toHaveText(/\S/);
    await expect(page.getByTestId('pm-grid-toggle')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('pp-autosave'), 'the Project tab is what the sheet shows').toHaveCount(1);
  });
});

test.describe('@smoke PRO phone sheet — the head says how to go back', () => {
  test('inside a command, the stage is a back button and the place a title; over the commands, the place is the way back', async ({ pro: page }) => {
    await toPhone(page);
    await page.getByTestId('pmt-stage-model').click();
    await page.getByTestId('pm-cmd-elements').click();
    const back = page.getByTestId('pm-grid-toggle');
    await expect(back).toHaveAttribute('aria-expanded', 'false');
    await expect(back).toContainText(/model/i);
    await expect(back.getByTestId('pm-place'), 'the place is not part of the back button').toHaveCount(0);
    await page.locator('.pm-title').click();
    await expect(page.getByTestId('pm-grid'), 'the title does nothing').toHaveCount(0);
    await back.click();
    await expect(page.getByTestId('pm-grid')).toBeVisible();
    const ret = page.getByTestId('pm-grid-toggle');
    await expect(ret).toHaveAttribute('aria-expanded', 'true');
    await expect(ret.getByTestId('pm-place')).toHaveText(/members/i);
    await ret.click();
    await expect(page.getByTestId('pm-grid')).toHaveCount(0);
    await expect(page.getByTestId('pm-place')).toHaveText(/members/i);
  });

  test('the pointer\'s caret chooses what a tap selects, and arms selecting; the sheet head has no chips', async ({ pro: page }) => {
    await toPhone(page);
    await page.getByTestId('pmt-stage-model').click();
    await page.getByTestId('pm-cmd-elements').click();
    await expect(page.getByTestId('pmt-pointer')).toHaveAttribute('data-tool', 'pan');
    await page.getByTestId('pmt-pointer-more').click();
    const menu = page.getByTestId('pmt-pointer-menu');
    await menu.getByTestId('pmt-select-nodes').click();
    await expect(page.getByTestId('pmt-pointer'), 'choosing what to select arms selecting').toHaveAttribute('data-tool', 'select');
    await expect(menu.getByTestId('pmt-select-nodes')).toHaveAttribute('aria-pressed', 'true');
    await expect(menu.getByTestId('pmt-select-elements')).toHaveAttribute('aria-pressed', 'false');
    await menu.getByTestId('pmt-select-all').click();
    for (const k of ['nodes', 'elements', 'shells', 'supports', 'loads']) await expect(menu.getByTestId(`pmt-select-${k}`), k).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pm-select-modes')).toHaveCount(0);
  });

  test('arming selection leaves the sheet shut, so the model stays there to tap', async ({ pro: page }) => {
    await toPhone(page);
    await expect(page.getByTestId('pro-sheet-close')).toHaveCount(0);
    await page.getByTestId('pmt-pointer').click();
    await expect(page.getByTestId('pmt-pointer')).toHaveAttribute('data-tool', 'select');
    await expect(page.getByTestId('pro-sheet-close')).toHaveCount(0);
    await page.getByTestId('pmt-pointer-more').click();
    await page.getByTestId('pmt-pointer-menu').getByTestId('pmt-select-nodes').click();
    await expect(page.getByTestId('pro-sheet-close')).toHaveCount(0);
  });

  test('the gear opens Settings in the sheet, over a stage\'s commands too, and closes it again', async ({ pro: page }) => {
    await toPhone(page);
    await page.getByTestId('pmt-stage-model').click();
    await expect(page.getByTestId('pm-grid')).toBeVisible();
    await page.getByTestId('pro-settings').click();
    await expect(page.getByTestId('pm-grid')).toHaveCount(0);
    await expect(page.getByTestId('pm-place')).toHaveText(/settings/i);
    await expect(page.getByTestId('pro-settings')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('pmt-stage-model').click();
    await expect(page.getByTestId('pm-grid')).toBeVisible();
    await expect(page.getByTestId('pm-grid-toggle'), 'no way back to Settings from the commands').toHaveCount(0);
    await page.getByTestId('pro-settings').click();
    await expect(page.getByTestId('pm-place')).toHaveText(/settings/i);
    await page.getByTestId('pro-settings').click();
    await expect(page.locator('.pro-content')).toHaveCount(0);
  });

  test('the three bars line up slot by slot', async ({ page }) => {
    await page.setViewportSize({ width: 430, height: 900 });
    const slots = async (ids: string[]) => Promise.all(ids.map(async (id) => { const b = (await page.getByTestId(id).boundingBox())!; return [Math.round(b.x), Math.round(b.width)]; }));
    await page.goto('/app/basic?e2e=1');
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 45_000 });
    const basic = await slots(['hdr-project', 'rb-pointer', 'rb-camera']);
    await page.goto('/app/pro?e2e=1');
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 45_000 });
    const pro = await slots(['pmt-file', 'pmt-pointer', 'pmt-camera']);
    for (let i = 0; i < 3; i++) {
      expect(Math.abs(pro[i]![0]! - basic[i]![0]!), `slot ${i} at the same place`).toBeLessThanOrEqual(1);
      expect(Math.abs(pro[i]![1]! - basic[i]![1]!), `slot ${i} as wide`).toBeLessThanOrEqual(1);
    }
    expect(Math.abs(pro[1]![1]! - (await page.getByTestId('pmt-stage-model').boundingBox())!.width), 'the pointer is a slot like the stages').toBeLessThanOrEqual(1);
  });
});

test.describe('@smoke PRO phone sheet — the grid is the whole sheet while it is up', () => {
  test('no tab content under the grid, no stale highlight, and the head looks like a control', async ({ pro: page }) => {
    await toPhone(page);
    await page.getByTestId('pmt-file').click();
    await page.getByTestId('phone-file-menu').getByTestId('fm-project').click();
    await expect(page.getByTestId('pp-autosave')).toBeVisible();

    await page.getByTestId('pmt-stage-model').click();
    await expect(page.getByTestId('pm-grid')).toBeVisible();
    await expect(page.getByTestId('pp-autosave'), 'Project stays mounted but out of sight under the grid').toBeHidden();

    await page.getByTestId('pm-cmd-building').click();
    await page.getByTestId('pmt-stage-model').click();
    await expect(page.getByTestId('pm-cmd-building')).not.toHaveClass(/active/);
    const content = await page.locator('.pro-content').evaluate((el) => [...el.children].filter((c) => !c.classList.contains('pm-groups') && getComputedStyle(c).display !== 'none' && (c as HTMLElement).offsetHeight > 0).length);
    expect(content, 'nothing but the grid shows in the sheet').toBe(0);

    const head = page.getByTestId('pm-grid-toggle');
    const style = await head.evaluate((el) => { const s = getComputedStyle(el); return { border: s.borderTopWidth, bg: s.backgroundColor }; });
    expect(style.border).not.toBe('0px');
    expect(style.bg).not.toBe('rgba(0, 0, 0, 0)');
  });
});

test.describe('@smoke PRO phone sheet — from one stage to the next', () => {
  test('Model leads to Analyse, where Solve is, and Analyse back to Model, from the corner of the sheet', async ({ pro: page }) => {
    await toPhone(page);
    await page.getByTestId('pmt-stage-model').click();
    const grid = page.getByTestId('pm-grid');
    await expect(grid).toHaveAttribute('data-stage', 'model');
    const next = page.getByTestId('pm-next-stage');
    await expect(next).toHaveAttribute('data-next', 'analyse');
    const box = (await next.boundingBox())!;
    const sheet = (await page.locator('.pro-content').boundingBox())!;
    expect(sheet.x + sheet.width - (box.x + box.width), 'in the right corner').toBeLessThan(24);
    await next.click();
    await expect(grid).toHaveAttribute('data-stage', 'analyse');
    await expect(page.getByTestId('pm-cmd-solve')).toBeVisible();
    await expect(next).toHaveAttribute('data-next', 'model');
    await next.click();
    await expect(grid).toHaveAttribute('data-stage', 'model');
  });
});
