import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, solveModel } from './fixtures';
import { setDesignOption } from './design-options';

if (BUILD_FEATURES.proRcSheets) {
  test.use({ appLocale: 'en' });

  test('@smoke INPRES-CIRSOC 103: the sheets start from the edition in force, a column answers its articles, and chapter 18 is one choice away', async ({ pro: page }) => {
    const saved = () => page.evaluate(() => window.__stabileo.serializeProject());
    await loadModel(page, 'rc-design-qa-seismic');
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await setDesignOption(page, 'seismic');
    const data = page.getByTestId('rc-design-data'), basis = data.getByTestId('dd-inpres103-basis');
    await expect(basis).toHaveValue('2021');
    await expect(data.getByTestId('dd-opt-seismic-clause')).toHaveText('INPRES-CIRSOC 103-II');
    await expect(data.getByTestId('dd-seismic-rules').locator('li')).toHaveCount(7);
    await expect(data.getByTestId('seismic-overstrength')).toBeDisabled();

    const r = data.getByTestId('dd-inpres103-r');
    await r.fill('6');
    await r.dispatchEvent('change');
    await expect.poll(saved).toMatch(/"inpres103":\{[^}]*"r":6/);
    await r.fill('40');
    await r.dispatchEvent('change');
    await expect(r).toHaveValue('6');

    await basis.selectOption('2005');
    await expect.poll(saved).toMatch(/"inpres103":\{[^}]*"edition":"2005"/);
    await page.getByTestId('tb-undo').click();
    await expect(basis).toHaveValue('2021');

    await page.getByTestId('rc-design').click();
    await expect(page.getByTestId('rc-open-vertical')).toBeEnabled({ timeout: 120_000 }); // slow-ok: the sheets design every member and combination before the families open
    await page.getByTestId('rc-open-vertical').click();
    const ws = page.getByTestId('rc-sheets-workspace');
    await ws.locator('[data-testid="rc-row"][data-family="column"]').first().click();
    const checks = ws.getByTestId('rc-checks').first();
    await expect(checks).toContainText('2.3.7.1');
    await expect(checks).not.toContainText('§18.7');
    await page.keyboard.press('Escape');
    await expect(ws).toHaveCount(0);

    await basis.selectOption('aci');
    await expect(data.getByTestId('dd-inpres103-r')).toHaveCount(0);
    await expect.poll(saved).not.toContain('"inpres103"');
  });
}
