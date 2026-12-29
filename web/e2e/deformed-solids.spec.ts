/** The deformed shape of a slab on columns: its volumes bend in the sections view, its surface shows in the line view, and leaving it puts everything back. */
import type { Page } from '@playwright/test';
import { test, expect, resultCmd } from './fixtures';

/** A 6 × 6 m slab in 16 plates on four columns, soft enough to sag visibly at the true scale. */
function softTable(): Record<string, unknown> {
  const n = 4, side = 6, nodes = [], quads = [], loads = [];
  const at = (i: number, j: number) => j * (n + 1) + i + 1;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    nodes.push({ id: at(i, j), x: (i * side) / n, y: (j * side) / n, z: 3 });
    loads.push({ type: 'nodal3d', data: { id: at(i, j), nodeId: at(i, j), fx: 0, fy: 0, fz: -5, mx: 0, my: 0, mz: 0, caseId: 1 } });
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) quads.push({ id: j * n + i + 1, nodes: [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], materialId: 1, thickness: 0.2 });
  const heads = [at(0, 0), at(n, 0), at(n, n), at(0, n)];
  heads.forEach((h, k) => nodes.push({ ...nodes.find((p) => p.id === h)!, id: 101 + k, z: 0 }));
  return {
    name: 'Soft table', nodes, quads, loads, plates: [], constraints: [],
    materials: [{ id: 1, name: 'Soft', e: 300, nu: 0.2, rho: 0 }],
    sections: [{ id: 1, name: '30x30', a: 0.09, iz: 6.75e-4, iy: 6.75e-4, j: 1.14e-3, b: 0.3, h: 0.3, shape: 'rect' }],
    elements: heads.map((h, k) => ({ id: k + 1, type: 'frame', nodeI: 101 + k, nodeJ: h, materialId: 1, sectionId: 1 })),
    supports: heads.map((_, k) => ({ id: k + 1, nodeId: 101 + k, type: 'fixed3d' })),
    loadCases: [{ id: 1, type: 'D', name: 'Dead' }], combinations: [],
  };
}

/** The slab drawn as a composite floor over its deck, and a wall under it that is only a load, neither of which is among the volumes of the analysis. */
async function asBuilt(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const file = JSON.parse(window.__stabileo.serializeProject());
    const quads = file.snapshot.quads.map(([id]: [number]) => id);
    file.snapshot.groups = [
      [1, { id: 1, name: 'Composite deck', kind: 'physicalMember', origin: 'user', members: { quads }, data: { kind: 'slab', typology: 'composite', deck: { height: 0.06, pitch: 0.2, bottom: 0.06, top: 0.11 }, spanDirection: 'x' } }],
      [2, { id: 2, name: 'Infill', kind: 'physicalMember', origin: 'user', members: {}, data: { kind: 'wall', typology: 'masonry', carried: { a: { x: 1, y: 3 }, b: { x: 5, y: 3 }, z0: 0, z1: 3, thickness: 0.15 } } }],
    ];
    return window.__stabileoActions.loadProject(file);
  });
}

/** The drawing once it stops changing, without the strip at the bottom where the view's name is written. */
async function settled(page: Page): Promise<Buffer> {
  const shot = async () => {
    const box = (await page.locator('canvas:not(.axis-gizmo)').first().boundingBox())!;
    return page.screenshot({ clip: { ...box, height: box.height - 120 } });
  };
  let last = await shot();
  await expect.poll(async () => { const next = await shot(), same = next.equals(last); last = next; return same; }, { timeout: 20_000 }).toBe(true);
  return last;
}

for (const built of [false, true]) test(`@smoke PRO: ${built ? 'a composite floor and a wall that is only a load bend' : 'a slab and its columns bend'} as volumes, as a surface in the line view, and go back to rest`, async ({ pro: page }) => {
  page.setDefaultTimeout(8_000);
  const shaderErrors: string[] = [];
  page.on('console', (m) => { if (/Shader Error|not compiled|INVALID_|VALIDATE_STATUS/i.test(m.text())) shaderErrors.push(m.text()); });
  await page.evaluate((m) => window.__stabileoActions.loadModelData(m), softTable());
  if (built) expect(await asBuilt(page)).toBe(true);
  const solved = await page.evaluate(() => window.__stabileoActions.solve());
  expect(solved && 'ok' in solved && solved.ok, JSON.stringify(solved)).toBe(true);
  await page.getByTestId('pr-stage-analyse').click();
  const style = async (bars: 'sections' | 'lines') => {
    await page.getByTestId('cam-menu').click();
    await page.getByTestId(`cam-bars-${bars}`).click();
    await page.locator('.cam-backdrop').dispatchEvent('click');
    await expect(page.getByTestId('cam-menu-pop')).toHaveCount(0);
  };
  await page.getByTestId('solve-progress-done').click();
  await page.evaluate(() => document.querySelectorAll<HTMLElement>('.toast .toast-dismiss').forEach((b) => b.click()));
  await expect(page.locator('.toast')).toHaveCount(0);
  // It closes by itself after a few seconds, which may fall between two shots.
  await page.evaluate(() => document.querySelector<HTMLElement>('[data-testid="containment-notice"] .cn-close')?.click());
  await expect(page.getByTestId('containment-notice')).toHaveCount(0);

  const show = async (diagram: 'none' | 'deformed') => {
    await (await resultCmd(page, diagram)).click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.diagramType())).toBe(diagram);
  };
  for (const bars of ['sections', 'lines'] as const) {
    await style(bars);
    await show('none');
    const rest = await settled(page);
    await show('deformed');
    expect((await settled(page)).equals(rest), `${bars}: the deformed shape is drawn`).toBe(false);
    await show('none');
    expect((await settled(page)).equals(rest), `${bars}: at rest again`).toBe(true);
  }
  expect(shaderErrors).toEqual([]);
});
