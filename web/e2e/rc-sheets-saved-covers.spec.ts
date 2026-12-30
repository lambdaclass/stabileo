import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, solveModel } from './fixtures';
import { says, sheetNotice } from './sheet-notices';
if (BUILD_FEATURES.proRcSheets) {

  /**
   * A project saved before the covers of CIRSOC 201 Table 20.5.1.3.1 became the defaults, stating
   * none, reopens with the 25 mm it was designed with: the sheets say those covers are under the
   * table, keep the members out of the bending schedule by name, and the button that adopts the
   * table's covers clears both.
   */
  test.use({ appLocale: 'es' });
  const HELD = ['C1', 'C2', 'C3', 'C4'];

  test('@smoke a project saved at the earlier 25 mm covers reopens at them, is held out of the schedule, and adopting the table clears it', async ({ pro: page }) => {
    await loadModel(page, 'rc-design-qa-8');
    const opened = await page.evaluate(() => {
      const file = JSON.parse(window.__stabileo.serializeProject()) as { snapshot: Record<string, unknown> };
      delete file.snapshot.coverDefaults;
      delete file.snapshot.designData;
      return window.__stabileoActions.loadProject(file);
    });
    expect(opened).toBe(true);
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await expect(page.getByTestId('rc-sheets-panel')).toBeVisible();
    await page.getByTestId('rc-design').click();
    await expect(page.getByTestId('rc-open-beam')).toBeEnabled({ timeout: 30_000 }); // slow-ok: the sheets design every member and combination before the families open

    const notice = await sheetNotice(page, 'covers');
    await expect(notice).toContainText('Tabla 20.5.1.3.1');
    const items = notice.getByTestId('sheet-notice-line');
    expect(await items.evaluateAll((li) => li.map((i) => i.getAttribute('data-kind')).sort())).toEqual(expect.arrayContaining(['beam', 'column']));
    for (const origin of await items.evaluateAll((li) => li.map((i) => i.getAttribute('data-origin')))) expect(origin).toBe('oldDefault');
    await expect(notice).toContainText('valor por defecto anterior del programa');

    await page.getByTestId('rc-open-beam').click();
    const ws = page.getByTestId('rc-sheets-workspace');
    await ws.getByTestId('rc-tab-schedule').click();
    const unverified = ws.getByTestId('rc-bbs-unverified');
    await expect(unverified).toBeVisible();
    await expect(unverified).toContainText('Sin verificar, fuera de la planilla de doblado: ');
    const names = (await unverified.innerText()).replace('Sin verificar, fuera de la planilla de doblado: ', '').replace(/\.$/, '').split(', ');
    expect(names).toEqual(HELD);
    const view = ws.getByTestId('rc-schedule-view');
    const scheduled = async () => {
      for (const more of await view.getByTestId('rc-bbs-more').all()) if ((await more.innerText()).startsWith('+')) await more.click();
      return view.getByTestId('rc-bbs-use').evaluateAll((bs) => bs.map((b) => b.firstChild?.textContent?.trim() ?? ''));
    };
    const before = await scheduled();
    expect(before.length).toBeGreaterThan(0);
    expect(before.filter((n) => HELD.includes(n))).toEqual([]);

    await ws.getByTestId('rc-covers-apply').click();
    await expect(says(page, 'covers')).toHaveCount(0);
    await expect(page.getByTestId('rc-building')).toHaveCount(0, { timeout: 60_000 }); // slow-ok: the new covers design every member again
    await expect(page.getByTestId('rc-stale')).toHaveCount(0);
    await ws.getByTestId('rc-tab-schedule').click();
    await expect(view).toBeVisible();
    await expect.poll(() => view.getByTestId('rc-bbs-row').count(), { timeout: 60_000 }).toBeGreaterThan(0); // slow-ok: the redesign at the table covers fills the schedule again
    await expect(ws.getByTestId('rc-bbs-unverified')).toHaveCount(0);
    const after = await scheduled();
    expect(HELD.filter((n) => !after.includes(n))).toEqual([]);
  });
}
