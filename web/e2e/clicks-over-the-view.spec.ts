/** A click on what is drawn over the 3D view belongs to it: the model behind is neither lit up nor selected. */
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

/** Columns every 10 cm across the whole view, so there is one behind any point of it. */
function fence(): Record<string, unknown> {
  const n = 160, nodes = [], elements = [], supports = [];
  for (let k = 0; k < n; k++) {
    nodes.push({ id: 2 * k + 1, x: k / 10, y: 0, z: 0 }, { id: 2 * k + 2, x: k / 10, y: 0, z: 16 });
    elements.push({ id: k + 1, type: 'frame', nodeI: 2 * k + 1, nodeJ: 2 * k + 2, materialId: 1, sectionId: 1 });
    supports.push({ id: k + 1, nodeId: 2 * k + 1, type: 'fixed3d' });
  }
  return {
    name: 'Fence', nodes, elements, supports, loads: [], quads: [], plates: [], constraints: [],
    materials: [{ id: 1, name: 'H-30', e: 30000, nu: 0.2, rho: 25 }],
    sections: [{ id: 1, name: '10x10', a: 0.01, iz: 8.33e-6, iy: 8.33e-6, j: 1.4e-5, b: 0.1, h: 0.1, shape: 'rect' }],
    loadCases: [{ id: 1, type: 'D', name: 'Dead' }], combinations: [],
  };
}

const selected = (page: Page) => page.evaluate(() => window.__stabileo.selectionByKind().elements);
const middle = async (page: Page, id: string) => {
  const box = (await page.getByTestId(id).boundingBox())!;
  return [box.x + box.width / 2, box.y + box.height / 2] as const;
};

test('@smoke PRO: the view menu and the build sequence keep their clicks', async ({ pro: page }) => {
  page.setDefaultTimeout(8_000);
  await page.evaluate((m) => window.__stabileoActions.loadModelData(m), fence());
  await page.getByTestId('pr-stage-model').click();
  await page.getByTestId('pr-select').click();
  await page.getByTestId('select-mode-elements').click();
  await page.getByTestId('cam-menu').click();
  await page.getByTestId('cam-view-front').click();
  await expect(page.getByTestId('cam-menu-pop')).toHaveCount(0);
  const canvas = (await page.locator('.viewport3d-wrapper > canvas:not(.axis-gizmo)').first().boundingBox())!;
  await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
  const wide = () => page.evaluate(() => {
    const a = window.__stabileo.nodeScreenPos(1), b = window.__stabileo.nodeScreenPos(320);
    return a && b ? Math.min(Math.abs(b.x - a.x), Math.abs(a.y - b.y)) : 0;
  });
  await expect.poll(async () => { await page.mouse.wheel(0, -240); return wide(); }).toBeGreaterThan(Math.max(canvas.width, canvas.height) * 1.3);

  const cube = page.getByTestId('cam-menu'), pop = page.getByTestId('cam-menu-pop');
  await cube.click();
  const over = await middle(page, 'cam-projection-orthographic');
  await cube.dispatchEvent('click');
  await expect(pop).toHaveCount(0);

  await page.mouse.move(...over);
  await expect(page.locator('.hover-tooltip'), 'a column is behind that point').toBeVisible();
  await page.mouse.click(...over);
  await expect.poll(() => selected(page)).toHaveLength(1);
  await page.keyboard.press('Escape');
  await expect.poll(() => selected(page)).toEqual([]);

  await cube.click();
  await page.mouse.move(over[0] + 2, over[1]);
  await expect(page.locator('.hover-tooltip'), 'the menu is over it now').toHaveCount(0);
  await page.mouse.click(...over);
  await expect(page.getByTestId('cam-projection-orthographic')).toHaveAttribute('aria-checked', 'true');
  expect(await selected(page)).toEqual([]);

  await page.getByTestId('cam-build-timelapse').click();
  const panel = page.getByTestId('build-timelapse-panel');
  await expect(panel).toBeVisible();
  await panel.locator('.tl-title').click();
  await panel.locator('.tl-x').last().click();
  await expect(panel).toHaveCount(0);
  expect(await selected(page)).toEqual([]);
});
