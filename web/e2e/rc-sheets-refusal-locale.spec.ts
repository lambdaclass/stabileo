import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, solveModel } from './fixtures';
if (BUILD_FEATURES.proRcSheets) {

  test.use({ appLocale: 'es' });
  const ES = 'Ninguna combinación de servicio toma estos casos de carga de cubierta';
  const EN = 'No service combination takes these roof load cases';

  test('@smoke a beam sheet open on its deflection refusal follows a language change in place', async ({ pro: page }) => {
    await loadModel(page, 'rc-design-qa-8');
    const opened = await page.evaluate(() => {
      const file = JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { loadCases: unknown[]; loads: unknown[]; sections: Array<[number, Record<string, unknown>]> } };
      const s = file.snapshot;
      s.loadCases.push({ id: 4, type: 'S', name: 'Nieve' });
      s.loads.push({ type: 'distributed3d', data: { id: 999, elementId: 5, qYI: 0, qYJ: 0, qZI: -2, qZJ: -2, caseId: 4 } });
      for (const [, sec] of s.sections) if (sec.h === 0.55) Object.assign(sec, { h: 0.3, a: 0.09, iy: 0.000675, iz: 0.000675, j: 0.00114 });
      return window.__stabileoActions.loadProject(file);
    });
    expect(opened).toBe(true);
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await expect(page.getByTestId('rc-sheets-panel')).toBeVisible();
    await page.getByTestId('rc-design').click();
    await expect(page.getByTestId('rc-open-beam')).toBeEnabled({ timeout: 30_000 }); // slow-ok: the sheets design every member and combination before the families open
    await page.getByTestId('rc-open-beam').click();
    const ws = page.getByTestId('rc-sheets-workspace');
    await ws.getByTestId('rc-row').first().click();
    await ws.getByTestId('rc-span-toggle').first().click();
    const step = ws.getByTestId('rc-step').filter({ hasText: 'Nieve' }).first();
    await expect(step).toContainText(ES);
    await page.getByTestId('lang-select-button').evaluate((b: HTMLElement) => b.click());
    await page.getByTestId('lang-select-list').locator('[data-value="en"]').evaluate((o: HTMLElement) => o.click());
    await expect(ws).toBeVisible();
    await expect(step).toContainText(EN);
    await expect(step).not.toContainText(ES);
    await expect(step).toContainText('Nieve');
  });
}
