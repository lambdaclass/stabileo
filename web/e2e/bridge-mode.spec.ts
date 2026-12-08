/**
 * Bridge mode in PRO: a bridge described step by step becomes the model's members and is checked
 * girder by girder, with the workbench docked under the model. The engineering is pinned in
 * `lib/bridge/__tests__`; this checks the panel drives it end to end.
 */
import { test, expect, ribbonCmd, resultCmd } from './fixtures';

test.use({ viewport: { width: 1400, height: 900 } });

test.describe('@smoke bridge mode', () => {
  test('describes a two-span girder bridge, generates it, checks every girder and opens the workbench', async ({ pro: page }) => {
    await page.getByTestId('pr-stage-model').click();
    await ribbonCmd(page, 'bridge');
    await expect(page.getByTestId('bridge-panel')).toBeVisible();
    await expect(page.getByTestId('bridge-tab-axis')).toHaveAttribute('aria-selected', 'true');

    await page.getByTestId('bridge-plan-draw').click();
    const canvas = await page.getByTestId('bridge-plan-canvas').boundingBox();
    for (const [fx, fy] of [[0.1, 0.7], [0.5, 0.7], [0.9, 0.2]] as const) await page.mouse.click(canvas!.x + canvas!.width * fx, canvas!.y + canvas!.height * fy);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('bridge-plan-vertices').locator('tbody tr')).toHaveCount(3);
    await expect(page.getByTestId('bridge-plan-segments')).toContainText('arc R');
    await page.getByTestId('bridge-vertex-r-1').fill('20');
    await page.getByTestId('bridge-vertex-r-1').press('Tab');
    await expect(page.getByTestId('bridge-plan-segments')).toContainText('R 20 m');
    await page.getByTestId('bridge-plan-vertex-1').dblclick();
    await expect(page.getByTestId('bridge-plan-vertices').locator('tbody tr')).toHaveCount(2);
    await expect(page.getByTestId('bridge-plan-segments')).not.toContainText('arc');

    await page.getByTestId('bridge-tab-spans').click();
    await page.getByTestId('bridge-span-0').fill('1');
    await page.getByTestId('bridge-span-0').press('Tab');
    await expect(page.getByTestId('bridge-issues')).toContainText('3');
    await expect(page.getByTestId('bridge-run')).toBeDisabled();
    await page.getByTestId('bridge-span-0').fill('30');
    await page.getByTestId('bridge-span-0').press('Tab');
    await expect(page.getByTestId('bridge-issues')).toHaveCount(0);
    await page.getByTestId('bridge-span-add').click();
    await expect(page.getByTestId('bridge-support-3')).toBeVisible();
    await page.getByTestId('bridge-span-remove-2').click();
    await expect(page.getByTestId('bridge-support-3')).toHaveCount(0);

    await page.getByTestId('bridge-tab-deck').click();
    await expect(page.getByTestId('bridge-cross-section')).toBeVisible();
    await expect(page.getByTestId('bridge-cross-section')).toContainText('2');
    await expect(page.getByTestId('bridge-girder-props')).toContainText('0.5090');

    await page.getByTestId('bridge-tab-strands').click();
    const summary = page.getByTestId('bridge-strand-summary');
    await expect(summary).toContainText('28');
    await page.getByTestId('bridge-slot-150-5').click();
    await expect(summary).toContainText('30');
    await page.getByTestId('bridge-slot-150-5').click();
    await expect(summary).toContainText('28');

    await page.getByTestId('bridge-run').click();
    await expect(page.getByTestId('bridge-checks')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('[data-testid^="bridge-check-row-"]')).toHaveCount(10);
    for (const ratio of await page.locator('[data-testid^="bridge-ratio-"]').allTextContents()) expect(Number(ratio)).toBeLessThanOrEqual(1);
    await expect.poll(() => page.evaluate(() => window.__stabileo.elementIds().length)).toBeGreaterThan(500);
    await expect(page.getByTestId('bridge-bearings')).toBeVisible();
    await expect(page.getByTestId('bridge-stale')).toHaveCount(0, { timeout: 45_000 });

    await page.getByTestId('bridge-check-row-0').click();
    await expect(page.getByTestId('bridge-workbench')).toBeVisible();
    for (const chart of ['transfer', 'service', 'flexure', 'shear', 'prestress']) await expect(page.getByTestId(`bridge-chart-${chart}`)).toBeVisible();
    await expect(page.getByTestId('bridge-wb-checks')).toContainText('5.8.3.4.3');
    await page.getByTestId('bridge-wb-close').click();
    await expect(page.getByTestId('bridge-workbench')).toHaveCount(0);

    await page.getByTestId('bridge-tab-loads').click();
    await page.getByTestId('bridge-code-aashto').click();
    await expect(page.getByTestId('bridge-vehicle')).toContainText('HL-93');
    await expect(page.getByTestId('bridge-dirty')).toBeVisible();

    await page.getByTestId('pr-stage-analyse').click();
    await expect(page.getByTestId('pr-more-diagrams')).toBeEnabled({ timeout: 45_000 });
    await (await resultCmd(page, 'momentY')).click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.diagramType())).toBe('momentY');
  });

  test('post-tensions a two-span box deck and checks it along the bridge', async ({ pro: page }) => {
    await page.getByTestId('pr-stage-model').click();
    await ribbonCmd(page, 'bridge');
    await page.getByTestId('bridge-tab-deck').click();
    await page.getByTestId('bridge-deck-type-box').click();
    await expect(page.getByTestId('bridge-box')).toBeVisible();
    await expect(page.getByTestId('bridge-tab-strands')).toHaveCount(0);
    await page.getByTestId('bridge-tab-tendons').click();
    await expect(page.getByTestId('bridge-tendons-none')).toBeVisible();
    await page.getByTestId('bridge-tendon-count').fill('10');
    await page.getByTestId('bridge-tendon-count').press('Tab');
    await expect(page.getByTestId('bridge-tendon-force')).toBeVisible();
    await expect(page.getByTestId('bridge-tendon-profile').locator('tbody tr')).toHaveCount(5);

    await page.getByTestId('bridge-run').click();
    await expect(page.getByTestId('bridge-checks')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('[data-testid^="bridge-check-row-"]')).toHaveCount(1);
    await expect(page.getByTestId('bridge-rf-0')).not.toHaveText('—');
    await expect(page.getByTestId('bridge-bearing-h-1')).not.toHaveText('0');
    await page.getByTestId('bridge-check-row-0').click();
    await expect(page.getByTestId('bridge-chart-prestress')).toBeVisible();
    await expect(page.getByTestId('bridge-wb-checks')).toContainText('5.9.4.2.2');
  });

  test('stands the piers on the ground, fixes striped lanes, keeps Delete in the panel and picks girders on the workbench map', async ({ pro: page }) => {
    await page.getByTestId('pr-stage-model').click();
    await ribbonCmd(page, 'bridge');
    await expect(page.getByTestId('bridge-elevation-profile')).toBeVisible();
    await page.getByTestId('bridge-ground-on').check();
    await expect(page.getByTestId('bridge-ground-table').locator('tbody tr')).toHaveCount(2);
    await page.getByTestId('bridge-ground-z-1').fill('-12');
    await page.getByTestId('bridge-ground-z-1').press('Tab');
    await page.getByTestId('bridge-profile-card').getByTestId('bridge-dims').uncheck();
    await expect(page.getByTestId('bridge-elevation-profile').locator('[data-dim]')).toHaveCount(0);
    await page.getByTestId('bridge-profile-card').getByTestId('bridge-dims').check();

    await page.getByTestId('bridge-tab-spans').click();
    await expect(page.getByTestId('bridge-pier-height-1')).toBeDisabled();
    await expect(page.getByTestId('bridge-elevation-spans').locator('[data-dim="span0"]')).toBeVisible();

    await page.getByTestId('bridge-tab-deck').click();
    await page.getByTestId('bridge-lanes-fixed').click();
    await expect(page.getByTestId('bridge-lane-table').locator('tbody tr')).toHaveCount(2);
    await page.getByTestId('bridge-lane-width-0').fill('2');
    await page.getByTestId('bridge-lane-width-0').press('Tab');
    await expect(page.getByTestId('bridge-issues')).toBeVisible();
    await page.getByTestId('bridge-lane-even').click();
    await expect(page.getByTestId('bridge-issues')).toHaveCount(0);

    await page.getByTestId('bridge-run').click();
    await expect(page.getByTestId('bridge-checks')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('bridge-check-row-0').click();
    await expect(page.getByTestId('bridge-wb-picker')).toBeVisible();
    await page.getByTestId('bridge-wb-cell-2-1').click();
    await expect(page.getByTestId('bridge-wb-cell-2-1')).toHaveClass(/\bon\b/);
    const members = await page.evaluate(() => window.__stabileo.elementIds().length);
    await page.getByTestId('bridge-wb-next').click();
    await page.keyboard.press('Delete');
    await page.getByTestId('bridge-tab-axis').click();
    await page.keyboard.press('Backspace');
    expect(await page.evaluate(() => window.__stabileo.elementIds().length)).toBe(members);
  });

  test('lists the bridge girders as prestressed girders, opens one on the workbench and offers their sheets', async ({ pro: page }) => {
    await page.getByTestId('pr-stage-model').click();
    await ribbonCmd(page, 'bridge');
    await page.getByTestId('bridge-run').click();
    await expect(page.getByTestId('bridge-checks')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('bridge-stale')).toHaveCount(0, { timeout: 45_000 });

    await ribbonCmd(page, 'specifications');
    await page.getByTestId('spec-section-prestress').click();
    await expect(page.locator('[data-testid^="prestressed-row-"]')).toHaveCount(10);
    for (const ratio of await page.locator('[data-testid^="prestressed-ratio-"]').allTextContents()) expect(Number(ratio)).toBeLessThanOrEqual(1);
    await page.locator('[data-testid^="prestressed-open-"]').first().click();
    await expect(page.getByTestId('bridge-wb-beam')).toBeVisible();
    await expect(page.getByTestId('bridge-wb-checks')).toContainText('2.5.2.6.2');

    await page.getByTestId('pr-project').click();
    await page.getByTestId('pp-export-results').click();
    for (const sheet of ['Prestressed members', 'Prestress losses', 'Prestress checks', 'Prestress stations', 'Bridge bearings', 'Bridge live load']) {
      await expect(page.getByTestId(`pro-data-sheet-${sheet}`)).toBeChecked();
    }
  });

  test('schedules the reinforcement of every element and the bearings, and exports it', async ({ pro: page }) => {
    await page.getByTestId('pr-stage-model').click();
    await ribbonCmd(page, 'bridge');
    await page.getByTestId('bridge-run').click();
    await expect(page.getByTestId('bridge-checks')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('bridge-stale')).toHaveCount(0, { timeout: 45_000 });

    await page.getByTestId('bridge-tab-rebar').click();
    await expect(page.getByTestId('bridge-rebar-total')).toBeVisible();
    for (const f of ['girders', 'deck', 'diaphragms', 'piers', 'bearings']) await expect(page.getByTestId(`bridge-rebar-family-${f}`)).toBeVisible();
    await page.getByTestId('bridge-rebar-family-girders').locator('summary').click();
    await page.getByTestId('bridge-rebar-el-girder:0:0').click();
    await expect(page.getByTestId('bridge-rebar-elevation')).toBeVisible();
    await expect(page.getByTestId('bridge-rebar-detail')).toContainText('5.10.10.1');
    for (const ratio of await page.locator('[data-testid^="bridge-rebar-ratio-"]').allTextContents()) expect(Number(ratio)).toBeLessThanOrEqual(1);
    await page.getByTestId('bridge-rebar-family-deck').locator('summary').click();
    await page.getByTestId('bridge-rebar-el-deckPier:1').click();
    await expect(page.getByTestId('bridge-rebar-deck')).toBeVisible();
    await page.getByTestId('bridge-rebar-family-bearings').locator('summary').click();
    await page.locator('[data-testid^="bridge-rebar-el-pedestal:0:"]').first().click();
    expect(await page.getByTestId('bridge-rebar-section').locator('circle').count()).toBeGreaterThanOrEqual(4);
    await expect(page.getByTestId('bridge-rebar-bearings').locator('tbody tr')).toHaveCount(15);
    await expect(page.getByTestId('bridge-rebar-strands')).toBeVisible();

    const download = page.waitForEvent('download');
    await page.getByTestId('bridge-rebar-csv').click();
    expect((await download).suggestedFilename()).toMatch(/bending-schedule\.csv$/);

    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await expect(page.getByTestId('rc-bridge-notice')).toContainText('CIRSOC 802');
    await page.getByTestId('rc-to-bridge-rebar').click();
    await expect(page.getByTestId('bridge-rebar-total')).toBeVisible();
  });

  test('checks and reinforces the bridge to the Eurocode, from the site\'s shade temperatures to the schedule', async ({ pro: page }) => {
    await page.getByTestId('pr-stage-model').click();
    await ribbonCmd(page, 'bridge');
    await page.getByTestId('bridge-tab-loads').click();
    await page.getByTestId('bridge-code-eurocode').click();
    await expect(page.getByTestId('bridge-vehicle')).toContainText('LM1');
    await expect(page.getByTestId('bridge-adtt')).toHaveCount(0);
    await page.getByTestId('bridge-shade-min').fill('-20');
    await page.getByTestId('bridge-shade-min').press('Tab');
    await expect(page.getByTestId('bridge-temp-range')).toContainText('EN 1991-1-5');
    await page.getByTestId('bridge-run').click();
    await expect(page.getByTestId('bridge-checks')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('bridge-stale')).toHaveCount(0, { timeout: 45_000 });
    await expect(page.getByTestId('bridge-rf-0')).toHaveText('—');

    await page.getByTestId('bridge-tab-rebar').click();
    await expect(page.getByTestId('bridge-rebar-total')).toBeVisible();
    await page.getByTestId('bridge-rebar-family-girders').locator('summary').click();
    await page.getByTestId('bridge-rebar-el-girder:0:0').click();
    await expect(page.getByTestId('bridge-rebar-detail')).toContainText('EN 1992-1-1 6.5.3');
    for (const ratio of await page.locator('[data-testid^="bridge-rebar-ratio-"]').allTextContents()) expect(Number(ratio)).toBeLessThanOrEqual(1);
    await page.getByTestId('bridge-rebar-family-bearings').locator('summary').click();
    await expect(page.getByTestId('bridge-rebar-seats')).toHaveCount(0);
  });
});
