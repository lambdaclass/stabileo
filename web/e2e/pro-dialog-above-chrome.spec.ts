import { test, expect, loadModel } from './fixtures';

/**
 * A dialog opened from a panel is drawn above the app's top bar and ribbon. The load generator lives
 * inside the left panel, whose stacking context sits under the top bar, so on a laptop screen the bar
 * covered the dialog's header and its code selector.
 */
test.describe('@smoke dialogs above the app chrome', () => {
  test('the load generator\'s header and code selector are on top, and its backdrop covers the top bar', async ({ pro: page }) => {
    await page.setViewportSize({ width: 1288, height: 666 });
    await loadModel(page, 'rc-design-qa-8');
    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-cmd-loads').click();
    await page.getByTestId('pro-auto-loads-btn').click();
    const family = page.getByTestId('al-family');
    await expect(family).toBeVisible();
    const box = (await family.boundingBox())!;
    const onTop = await page.evaluate(([x, y]) => {
      const hit = document.elementFromPoint(x!, y!);
      return { family: !!hit?.closest('[data-testid="al-family"]'), title: !!document.elementFromPoint(x!, y!)?.closest('.al-dialog') };
    }, [box.x + box.width / 2, box.y + box.height / 2]);
    expect(onTop).toEqual({ family: true, title: true });
    const header = (await page.locator('.al-header').boundingBox())!;
    expect(header.y).toBeGreaterThanOrEqual(0);
    expect(await page.evaluate(() => !!document.elementFromPoint(8, 8)?.closest('.al-overlay'))).toBe(true);
  });
});
