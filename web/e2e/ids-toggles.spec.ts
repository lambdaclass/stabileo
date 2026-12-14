/**
 * Ids start off, and each table or tool that makes an entity carries a small IDs check bound to
 * the same setting as View (PRO) or Settings (Basic): turned on or off in either place, both agree.
 */
import { test, expect, loadModel } from './fixtures';

test.use({ viewport: { width: 1440, height: 900 } });

test.describe('@smoke the IDs checks beside Draw', () => {
  test('PRO: nodes, members and shells start without ids, and their checks follow View both ways', async ({ pro: page }) => {
    await loadModel(page, '3d-portal-frame');
    for (const [cmd, kind, view] of [['nodes', 'nodes', 'view-label-nodes'], ['elements', 'members', 'view-label-members'], ['shells', 'shells', 'view-label-shells']] as const) {
      await page.getByTestId('pr-stage-model').click();
      await page.getByTestId(`pr-cmd-${cmd}`).click();
      const check = page.getByTestId(`ids-${kind}-check`);
      await expect(check, `${kind} start off`).not.toBeChecked();
      const ids = (await page.getByTestId(`ids-${kind}`).boundingBox())!;
      const draw = (await page.getByTestId(cmd === 'nodes' ? 'draw-node' : cmd === 'elements' ? 'draw-element' : 'draw-plate').boundingBox())!;
      expect(ids.x + ids.width, `${kind}: left of Draw`).toBeLessThanOrEqual(draw.x);
      expect(Math.abs((ids.y + ids.height / 2) - (draw.y + draw.height / 2)), `${kind}: on Draw's row`).toBeLessThan(3);
      await check.check();
      await page.getByTestId('pr-cmd-view').click();
      await expect(page.getByTestId(view), `${kind}: on in View`).toBeChecked();
      await page.getByTestId(view).uncheck();
      await page.getByTestId(`pr-cmd-${cmd}`).click();
      await expect(check, `${kind}: off from View`).not.toBeChecked();
    }
  });

  test('Basic 2D: the node and member tools carry the ids, bound to Settings', async ({ page }) => {
    await page.goto('/app/basic?e2e=1');
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 45_000 });
    await page.getByTestId('rb-cmd-node').click();
    const nodes = page.getByTestId('ids-nodes-check');
    await expect(nodes).not.toBeChecked();
    await nodes.check();
    await page.getByTestId('rb-settings').click();
    await expect(page.getByTestId('cfg-node-ids')).toBeChecked();
    await page.getByTestId('cfg-node-ids').uncheck();
    await expect(page.getByTestId('cfg-element-ids')).not.toBeChecked();
    await page.getByTestId('cfg-element-ids').check();
    await page.getByTestId('rb-cmd-element').click();
    await expect(page.getByTestId('ids-members-check'), 'on from Settings').toBeChecked();
    await page.getByTestId('rb-cmd-node').click();
    await expect(nodes, 'off from Settings').not.toBeChecked();
  });
});
