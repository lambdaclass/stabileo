/**
 * Joint typologies on the industrial shed: a typology proposed and sized at every steel joint,
 * the list with each one's state, a joint opened with its checks and its drawing, the same parts
 * in the 3D view, plates made equal across joints alike, and no claim of approval anywhere. A base
 * checked at the edge of concrete it is given.
 */
import { test, expect, PRO_URL, loadModel, solveModel, openDeskStage, deskTab, designPlace } from './fixtures';

test.describe('@slow joint typologies', () => {
  test('proposed everywhere, opened, drawn and equalized', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(PRO_URL);
    await loadModel(page, '3d-nave-industrial');
    await solveModel(page);
    await designPlace(page, 'connections');
    const overview = page.getByTestId('joints-overview');
    await expect(overview).toBeVisible();
    await overview.getByTestId('joints-propose-all').click();
    await expect(overview.getByTestId('joints-note')).toContainText(/\d/);
    await expect(overview.getByTestId('joints-table').locator('tr').first()).toBeVisible();

    // A joint opened: its typology, the checks with clauses, the drawing.
    await overview.getByTestId('joints-table').locator('tr').first().locator('button').click();
    const panel = page.getByTestId('joint-typology');
    await expect(panel).toBeVisible();
    await expect(panel.getByTestId('joint-typ-kind')).not.toHaveValue('');
    await expect(panel.getByTestId('joint-typ-checks')).toBeVisible();
    await expect(panel.getByTestId('joint-typ-drawing')).toBeVisible();
    const text = await panel.innerText();
    expect(/\bverified\b|verificad[oa]s?\b/i.test(text)).toBe(false);

    // Sizing in place, and the plates made equal across joints alike.
    await panel.getByTestId('joint-typ-size').click();
    await expect(panel.getByTestId('joint-typ-note')).toBeVisible();
    await overview.getByTestId('joints-equalize').click();
    await expect(overview.getByTestId('joints-note')).toContainText(/\d/);
    // The same joints in the design desk.
    await openDeskStage(page);
    await deskTab(page, 'joint');
    await expect(page.getByTestId('desk-joints').getByTestId('joints-table')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('a base says what concrete it counts on, and holds less at a nearer edge', async ({ page }) => {
    await page.goto(PRO_URL);
    await loadModel(page, '3d-nave-industrial');
    await solveModel(page);
    await designPlace(page, 'connections');
    const overview = page.getByTestId('joints-overview');
    await overview.getByTestId('joints-propose-all').click();
    await overview.getByTestId('joints-table').locator('tr', { hasText: /Pinned base.*sized/ }).first().locator('button').click();
    const panel = page.getByTestId('joint-typology'), said = panel.getByTestId('joint-typ-assumption').filter({ hasText: 'beyond the anchors' }), state = panel.getByTestId('joint-typ-state');
    const edge = panel.getByTestId('joint-typ-checks').locator('tr', { hasText: 'towards the edge under shear' }).locator('td.num').nth(1), held = async () => parseFloat(await edge.innerText());
    await expect(panel.getByTestId('joint-typ-kind')).toHaveValue('basePinned');
    await expect(state).toHaveAttribute('data-state', 'designed');
    await expect(said).toContainText('450 mm beyond the anchors');
    const far = await held();
    await panel.getByTestId('joint-typ-edge').fill('60');
    await panel.getByTestId('joint-typ-edge').press('Enter');
    await expect(said).toContainText('60 mm beyond the anchors');
    await expect.poll(held).toBeLessThan(far / 3);
    await panel.getByTestId('joint-typ-edge').fill('');
    await panel.getByTestId('joint-typ-edge').press('Enter');
    await expect.poll(held).toBe(far);
    await panel.getByTestId('joint-typ-head').fill('60');
    await panel.getByTestId('joint-typ-head').press('Enter');
    await expect(panel).toContainText('Each anchor ends in a 60×60×15 mm plate held by its nut.');
  });
});
