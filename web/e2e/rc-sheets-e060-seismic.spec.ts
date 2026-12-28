import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, solveModel } from './fixtures';
import { setDesignOption } from './design-options';

if (BUILD_FEATURES.proRcSheets) {
  test.use({ appLocale: 'en' });

  /** The sheets to E.060 with the seismic design on: the building's lateral system is asked, and which articles of chapter 21 the beams answer to follow it. */
  test('@smoke E.060 chapter 21: the lateral system sets the articles, and its two factors are the code\'s own', async ({ pro: page }) => {
    await loadModel(page, 'rc-design-qa-seismic');
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await page.getByTestId('rc-panel-code').getByTestId('rc-code-select').selectOption('e060-2009');
    await setDesignOption(page, 'seismic');
    const data = page.getByTestId('rc-design-data'), system = data.getByTestId('dd-e060-system-select');
    await expect(system).toHaveValue('frames');
    await expect(data.getByTestId('dd-seismic-rules')).toContainText('21');
    await expect(data.getByTestId('seismic-overstrength')).toBeDisabled();
    await expect(data.getByTestId('seismic-overstrength')).toHaveValue('1.25');
    await system.selectOption('walls');
    await expect.poll(() => page.evaluate(() => window.__stabileo.serializeProject())).toContain('"e060System":"walls"');
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
    await expect(system).toHaveValue('frames');
    await page.getByTestId('rc-panel-code').getByTestId('rc-code-select').selectOption('nsr10-c-2010');
    await expect(system).toHaveCount(0);
  });
}
