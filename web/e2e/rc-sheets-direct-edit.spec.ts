import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, solveModel } from './fixtures';
if (BUILD_FEATURES.proRcSheets) {

  /** A beam is edited on its drawing: a bar tapped opens its card, and a bar end dragged shows its strength as it moves and is adopted when let go. */
  test.use({ appLocale: 'es' });

  test('@smoke a bar tapped on the elevation changes there, and a dragged end follows, adopts and goes back', async ({ pro: page }) => {
    await loadModel(page, 'rc-design-qa-8');
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await page.getByTestId('rc-design').click();
    await expect(page.getByTestId('rc-building')).toHaveCount(0, { timeout: 30_000 });
    await page.getByTestId('rc-open-beam').click();
    const ws = page.getByTestId('rc-sheets-workspace');
    await ws.getByTestId('rc-row').first().click();
    const drawing = ws.getByTestId('rc-line-edit');
    await expect(drawing).toBeVisible();

    await drawing.locator('[data-testid="rc-pick-bar"]').first().press('Enter');
    const card = ws.getByTestId('rc-bar-card');
    await expect(card).toBeVisible();
    const count = Number(await card.getByTestId('rc-card-count').inputValue());
    await card.getByTestId('rc-card-count').fill(String(count + 1));
    await card.getByTestId('rc-card-count').press('Enter');
    await expect(drawing.locator('[data-testid="rc-pick-bar"]').first()).toHaveAttribute('aria-label', new RegExp(`: ${count + 1} Ø`));
    await expect(ws.getByTestId('rc-row').first().getByTestId('rc-edited-mark').or(ws.getByText('Volver a la propuesta').first())).toBeVisible();

    await drawing.locator('[data-testid="rc-pick-stirrups"]').first().press('Enter');
    await card.getByTestId('rc-card-spacing').fill('10');
    await card.getByTestId('rc-card-spacing').press('Enter');
    await expect(drawing.locator('[data-testid="rc-pick-stirrups"]').first()).toHaveAttribute('aria-label', /10$/);

    const add = ws.getByTestId('rc-line-support-0').locator('input[type="number"]').first();
    await add.fill('2'); await add.press('Enter');
    const handle = drawing.locator('[data-testid="rc-cut-handle"][data-id="support:0:1"]');
    await expect(handle).toBeVisible();
    await handle.scrollIntoViewIfNeeded();
    const x = () => handle.getAttribute('aria-valuenow').then(Number);
    const before = await x();
    const box = (await handle.boundingBox())!;
    const [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2];
    const away = before > 1.5 ? -60 : 60;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + away, cy, { steps: 6 });
    await expect.poll(x).not.toBe(before);
    await expect(card.getByTestId('rc-card-reading')).toContainText('Mu/φMn');
    const dragged = await x();
    await page.mouse.up();
    await expect(card.getByTestId('rc-card-auto')).toBeVisible();
    expect(await x()).toBeCloseTo(dragged, 6);

    await card.getByTestId('rc-card-auto').click();
    await expect.poll(x).toBeCloseTo(before, 6);

    const step = before > 1.5 ? 'ArrowLeft' : 'ArrowRight';
    await handle.press(step);
    await card.getByTestId('rc-card-count').evaluate((el: HTMLInputElement) => { el.value = '3'; el.dispatchEvent(new Event('change', { bubbles: true })); });
    const nudged = await x();
    expect(nudged).not.toBe(before);
    await page.waitForTimeout(600);
    await expect(page.getByTestId('rc-building')).toHaveCount(0, { timeout: 30_000 });
    await expect(card.getByTestId('rc-card-count'), 'an edit made while the arrow keys rest is not undone by them').toHaveValue('3');
    expect(await x(), 'nor the step they took lost').toBeCloseTo(nudged, 6);

    await page.evaluate(() => {
      const set = (id: string, v: string) => { const el = document.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-testid="rc-bar-card"] [data-testid="${id}"]`)!; el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
      set('rc-card-count', '4'); set('rc-card-dia', '12');
    });
    await expect(page.getByTestId('rc-building')).toHaveCount(0, { timeout: 30_000 });
    await expect(card.getByTestId('rc-card-count'), 'two edits in a row are both kept').toHaveValue('4');
    await expect(card.getByTestId('rc-card-dia')).toHaveValue('12');
  });
}
