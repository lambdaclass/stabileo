import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, solveModel } from './fixtures';
if (BUILD_FEATURES.proRcSheets) {

  /**
   * A row names the check that governs it, and an open column shows its interaction diagram: a point
   * and its row in the combination table choose each other, and the reading under the plots follows.
   */
  test.use({ appLocale: 'es' });

  test('@smoke a column names what governs it, and its diagram and its combinations choose each other', async ({ pro: page }) => {
    await loadModel(page, 'rc-design-qa-8');
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await page.getByTestId('rc-design').click();
    await expect(page.getByTestId('rc-building')).toHaveCount(0, { timeout: 30_000 });
    await page.getByTestId('rc-open-vertical').click();
    const ws = page.getByTestId('rc-sheets-workspace');
    const row = ws.locator('[data-testid="rc-row"][data-family="column"]').first();
    await expect(row.getByTestId('rc-row-ratio')).toHaveText(/^\d+,\d\d$/);
    await expect(row.getByTestId('rc-row-governs')).toHaveAttribute('data-check', /^rcSheets\./);

    await row.click();
    const diagram = ws.getByTestId('rc-interaction');
    await expect(diagram.getByTestId('rc-interaction-plot')).toHaveCount(3);
    const table = ws.getByTestId('rc-combos').first();
    await ws.locator('summary', { hasText: 'Por combinación' }).first().click();
    const names = await table.locator('tbody tr').count();
    const first = diagram.locator('[data-plot="mx"]');
    await expect(first.getByTestId('rc-interaction-point')).toHaveCount(names);
    for (const d of await diagram.getByTestId('rc-interaction-curve').evaluateAll((ps) => ps.map((p) => p.getAttribute('d') ?? ''))) {
      expect(d.length).toBeGreaterThan(100);
      expect(d).not.toMatch(/NaN|Infinity/);
    }

    const chosen = () => table.locator('tbody tr.on').getAttribute('data-at');
    const start = await chosen();
    expect(start).not.toBeNull();
    const other = String((Number(start) + 1) % names);
    await table.locator(`tbody tr[data-at="${other}"] button`).click();
    await expect(first.locator('.pt.on')).toHaveAttribute('data-at', other);
    const name = (await table.locator(`tbody tr[data-at="${other}"] td`).first().textContent())!.trim();
    await page.mouse.move(0, 0);
    await expect(ws.getByTestId('rc-interaction-reading').locator('strong')).toHaveText(name);
    await first.locator(`[data-testid="rc-interaction-point"][data-at="${start}"]`).dispatchEvent('click');
    await expect.poll(chosen).toBe(start);

    await table.getByTestId('rc-combos-sort').click();
    const ratios = (await table.locator('tbody tr td:nth-last-child(2)').allTextContents()).map((x) => Number(x.replace(',', '.')));
    expect(ratios).toEqual([...ratios].sort((a, b) => b - a));

    await page.setViewportSize({ width: 900, height: 900 });
    for (const id of ['rc-tab-beam', 'rc-tab-vertical', 'rc-tab-schedule', 'rc-only-edited', 'rc-close']) await expect(ws.getByTestId(id)).toBeInViewport({ ratio: 1 });
  });
}
