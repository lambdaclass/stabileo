/**
 * The joint review: asked after a solve, it goes over the model, marks what it finds, and in
 * Diagnostics lists each joint to fix, set aside or fix with the others it recommends.
 */
import type { Release } from '../src/lib/store/model.svelte';
import { test, expect, bootPro } from './fixtures';

const rel = { my: false, mz: false, t: false } satisfies Release;

/** A portal frame whose beam is crossed, without a shared node, by a beam held at its two ends. */
function crossedFrame() {
  const node = (id: number, x: number, y: number, z: number) => [id, { id, x, y, z }];
  const bar = (id: number, i: number, j: number) => [id, { id, type: 'frame', nodeI: i, nodeJ: j, materialId: 1, sectionId: 1, releaseI: rel, releaseJ: rel }];
  return {
    version: '2.0', name: 'Crossed frame', timestamp: '2026-12-05T12:00:00.000Z', analysisMode: 'pro',
    snapshot: {
      localAxisConvention: 'zUpStrongAxis',
      nodes: [node(1, 0, 0, 0), node(2, 0, 0, 3), node(3, 4, 0, 3), node(4, 4, 0, 0), node(5, 2, -2, 3), node(6, 2, 2, 3)],
      materials: [[1, { id: 1, name: 'H-25', e: 30000, nu: 0.2, rho: 25, fc: 25 }]],
      sections: [[1, { id: 1, name: '20x40', a: 0.08, iz: 1.07e-3, iy: 2.67e-4, j: 7.3e-4, b: 0.2, h: 0.4 }]],
      elements: [bar(1, 1, 2), bar(2, 2, 3), bar(3, 3, 4), bar(4, 5, 6)],
      supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }], [2, { id: 2, nodeId: 4, type: 'fixed3d' }], [3, { id: 3, nodeId: 5, type: 'pinned3d' }], [4, { id: 4, nodeId: 6, type: 'pinned3d' }]],
      loads: [{ type: 'nodal3d', data: { id: 1, nodeId: 2, fx: 5, fy: 0, fz: -20, mx: 0, my: 0, mz: 0, caseId: 1 } }],
      loadCases: [{ id: 1, type: 'D', name: 'Dead Load' }],
      combinations: [],
      nextId: { node: 7, material: 2, section: 2, element: 5, support: 5, load: 2, loadCase: 2, combination: 1 },
    },
  };
}

test('@smoke after a solve it asks to go over the joints, marks the crossing, and fixes it from Diagnostics in one undo step', async ({ page }) => {
  await bootPro(page);
  expect(await page.evaluate((f) => window.__stabileoActions.loadProject(f), crossedFrame())).toBe(true);
  const census = () => page.evaluate(() => window.__stabileo.modelCensus());
  expect((await census()).elements).toBe(4);

  await page.evaluate(async () => { await window.__stabileoActions.solve(); });
  const prompt = page.getByTestId('joint-prompt');
  await expect(prompt).toHaveAttribute('data-state', 'ask');
  const box = (await prompt.boundingBox())!;
  for (const panel of await page.locator('aside.pro-sidebar:visible').all()) {
    const p = (await panel.boundingBox())!;
    expect(box.x >= p.x + p.width || box.x + box.width <= p.x, 'the prompt stands clear of the panel').toBe(true);
  }
  await page.getByTestId('joint-prompt-yes').click();
  await expect(prompt).toHaveAttribute('data-state', 'done');
  await expect(page.getByTestId('joint-prompt-result')).toContainText('1');
  expect((await census()).elements, 'going over the joints changes nothing').toBe(4);

  await page.getByTestId('joint-prompt-open').click();
  await expect(prompt).toBeHidden();
  const rows = page.getByTestId('joint-row');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAttribute('data-kind', 'barsCross');

  // Set aside, it is not among the recommended; put back, it is.
  await page.getByTestId('joint-dismiss').click();
  await expect(rows).toHaveCount(0);
  await expect(page.getByTestId('joint-fix-recommended')).toBeDisabled();
  await page.getByTestId('joint-dismissed').click();
  await page.getByTestId('joint-restore').click();
  await expect(rows).toHaveCount(1);

  await page.getByTestId('joint-fix-recommended').click();
  await expect(page.getByTestId('joint-report')).toBeVisible();
  await expect(page.getByTestId('joint-clean')).toBeVisible();
  expect((await census()).elements, 'both beams cut at a new node where they cross').toBe(6);

  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
  await expect.poll(async () => (await census()).elements).toBe(4);
});
