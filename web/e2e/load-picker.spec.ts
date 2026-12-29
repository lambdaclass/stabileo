/** The load picker with a long list of combinations: it scrolls, and every option keeps the height of its text. */
import { test, expect } from './fixtures';

test('@smoke PRO: the options of a long list of combinations are readable and can be picked', async ({ pro: page }) => {
  const at = (id: number, x: number) => ({ id, x, y: 0, z: 0 });
  await page.evaluate((m) => window.__stabileoActions.loadModelData(m), {
    name: 'Many combinations', nodes: [at(1, 0), at(2, 4)], plates: [], quads: [], constraints: [],
    materials: [{ id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 0 }],
    sections: [{ id: 1, name: '30x30', a: 0.09, iz: 6.75e-4, iy: 6.75e-4, j: 1.14e-3, b: 0.3, h: 0.3, shape: 'rect' }],
    elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }],
    supports: [{ id: 1, nodeId: 1, type: 'fixed3d' }],
    loads: [{ type: 'nodal3d', data: { id: 1, nodeId: 2, fx: 0, fy: 0, fz: -5, mx: 0, my: 0, mz: 0, caseId: 1 } }],
    loadCases: [{ id: 1, type: 'D', name: 'Dead' }],
    combinations: Array.from({ length: 60 }, (_, i) => ({ id: i + 1, name: `Combination ${i + 1}`, factors: [{ caseId: 1, factor: 1 + i / 100 }] })),
  });
  const solved = await page.evaluate(() => window.__stabileoActions.solve());
  expect(solved && 'ok' in solved && solved.ok, JSON.stringify(solved)).toBe(true);
  await page.getByTestId('pr-stage-analyse').click();
  await page.getByTestId('pr-load-select').click();
  await page.getByTestId('pr-load-tab-combo').click();
  await page.getByTestId('pr-load-search').fill('Combination');
  const options = page.getByTestId('pr-load-option');
  await expect(options).toHaveCount(60);
  const cut = await options.evaluateAll((els) => els.filter((e) => e.clientHeight < e.scrollHeight).length);
  expect(cut).toBe(0);
  const last = options.last(), value = await last.getAttribute('data-value');
  await last.click();
  await expect(page.getByTestId('pr-load-select')).toHaveAttribute('data-value', value!);
});
