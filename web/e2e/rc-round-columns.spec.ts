import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, solveModel } from './fixtures';
if (BUILD_FEATURES.proRcSheets) {

  /** A frame on round columns: the sheets design them as circles, in hoops, and in a spiral once it is chosen by hand, which the bending schedule and the order then list. */
  test.use({ appLocale: 'es' });

  test('@smoke round columns are designed, wound in a spiral by hand and listed in the schedule', async ({ pro: page }) => {
    await loadModel(page, 'rc-design-qa-8');
    await page.evaluate(() => {
      const D = 0.45, i = (Math.PI * D ** 4) / 64;
      const saved = JSON.parse((window.__stabileo as unknown as { serializeProject(): string }).serializeProject());
      const sections = saved.snapshot.sections as Array<[number, { name: string }]>;
      window.__stabileoActions.updateSection(sections.find(([, s]) => s.name.startsWith('RC Col'))![0], { name: 'Col 45', shape: 'CHS', b: D, h: D, a: (Math.PI * D ** 2) / 4, iy: i, iz: i, j: 2 * i });
    });
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await page.getByTestId('rc-design').click();
    await expect(page.getByTestId('rc-building')).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByTestId('rc-open-vertical')).toContainText('4');
    await page.getByTestId('rc-open-vertical').click();

    const ws = page.getByTestId('rc-sheets-workspace');
    const rows = ws.getByTestId('rc-table-vertical').getByTestId('rc-row');
    await expect(rows).toHaveCount(4);
    for (const row of await rows.all()) {
      await expect(row).toContainText('⌀45');
      await expect(row.getByTestId('rc-row-status')).toHaveText(/^(Verifica|Holgada)$/);
    }
    await rows.first().click();
    const outline = ws.locator('circle[data-testid="rc-section-outline"]');
    await expect(outline).toHaveAttribute('data-round', 'hoops');
    await expect(ws.getByTestId('rc-elev-tie').first()).toBeAttached();
    await expect(ws.getByTestId('rc-elev-turn')).toHaveCount(0);

    const ring = Number(await ws.getByTestId('rc-col-ring').inputValue());
    expect(ring % 2).toBe(0);
    await ws.getByTestId('rc-col-winding').selectOption('spiral');
    await expect(outline).toHaveAttribute('data-round', 'spiral');
    await ws.getByTestId('rc-col-winding-pitch').fill('5');
    await ws.getByTestId('rc-col-winding-pitch').press('Enter');
    await expect(rows.first()).toContainText('p=5');
    expect(await ws.getByTestId('rc-elev-turn').count()).toBeGreaterThan(20);
    await ws.getByTestId('rc-col-ring').fill(String(ring + 2));
    await ws.getByTestId('rc-col-ring').press('Enter');
    await expect(rows.first()).toContainText(`${ring + 2} Ø`);

    await ws.getByTestId('rc-tab-schedule').click();
    await expect(ws.getByTestId('rc-bbs-bvbs-left-out')).toBeVisible();
    await expect(ws.getByTestId('rc-bbs-table')).toContainText('Espiral');
    await ws.getByTestId('rc-bbs-order').click();
    await expect(ws.getByTestId('rc-order-coil').first()).toContainText('kg');
  });
}
