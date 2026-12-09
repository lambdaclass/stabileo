/**
 * PRO's model code: code and model meet only when the user says so, the panel says which side is
 * ahead, and JSON from a .ded is turned into code before anything is applied.
 */
import { test, expect, loadModel } from './fixtures';

test.use({ viewport: { width: 1440, height: 900 } });

test('@smoke the code panel says which side is ahead and syncs only on Apply or Update', async ({ pro: page }) => {
  page.on('dialog', (d) => d.accept());
  await loadModel(page, '3d-portal-frame');
  await page.evaluate(() => window.__stabileoActions.openProTab('code'));
  const sync = page.getByTestId('cp-sync');
  await expect(sync).toHaveAttribute('data-state', 'synced');

  const first = await page.evaluate(() => window.__stabileo.nodeIds()[0]!);
  await page.evaluate((id) => window.__stabileoActions.moveNode(id, 0.25, 0, 0), first);
  await expect(sync).toHaveAttribute('data-state', 'behind');
  const before = await page.getByTestId('cp-text').inputValue();
  await page.getByTestId('cp-regenerate').click();
  await expect(sync).toHaveAttribute('data-state', 'synced');
  expect(await page.getByTestId('cp-text').inputValue()).not.toBe(before);

  const text = await page.getByTestId('cp-text').inputValue();
  await page.getByTestId('cp-text').fill(text.replace(/^name .*$/m, 'name "Edited in code"'));
  await expect(sync).toHaveAttribute('data-state', 'edited');
  expect(await page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()).snapshot.name)).not.toBe('Edited in code');
  await page.getByTestId('cp-text').press('Control+Enter');
  await expect(sync).toHaveAttribute('data-state', 'synced');
  expect(await page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()).snapshot.name)).toBe('Edited in code');
});

test('@smoke JSON blocks from a .ded become code over the open model, then apply', async ({ pro: page }) => {
  await loadModel(page, '3d-portal-frame');
  await page.evaluate(() => window.__stabileoActions.openProTab('code'));
  const member = await page.evaluate(() => window.__stabileo.elementIds()[0]!);
  const nodes = await page.evaluate(() => window.__stabileo.nodeCount());
  const first = await page.evaluate(() => window.__stabileo.nodeIds()[0]!);
  await page.evaluate((id) => window.__stabileoActions.moveNode(id, 0.25, 0, 0), first);
  await expect(page.getByTestId('cp-sync'), 'the model moved on since the code was written').toHaveAttribute('data-state', 'behind');
  const json = '﻿' + JSON.stringify({
    loadCases: [{ id: 1, type: 'D', name: 'Cargas permanentes (D)' }, { id: 2, type: 'W', name: 'Viento transversal (Wx)' }],
    combinations: [{ id: 1, name: '1.4 D', factors: [{ caseId: 1, factor: 1.4 }] }],
    loads: [{ type: 'distributed3d', data: { id: 1, elementId: member, qXI: 0, qXJ: 0, qYI: 0, qYJ: 0, qZI: -0.198, qZJ: -0.198, frame: 'projected', caseId: 1 } }],
    nextId: { load: 2 },
  }, null, 2);
  await page.getByTestId('cp-text').fill(json);
  await expect(page.getByTestId('cp-sync')).toHaveAttribute('data-state', 'json');
  await page.getByTestId('cp-convert').click();
  await expect(page.getByTestId('cp-sync'), 'the converted code already holds the moved node, so only it is ahead').toHaveAttribute('data-state', 'edited');
  await expect(page.getByTestId('cp-done')).toContainText(/case, combination, load/);
  await expect(page.getByTestId('cp-errors')).toHaveCount(0);
  await page.getByTestId('cp-apply').click();
  await expect(page.getByTestId('cp-sync')).toHaveAttribute('data-state', 'synced');
  expect(await page.evaluate(() => window.__stabileo.loadCaseNames())).toEqual(['Cargas permanentes (D)', 'Viento transversal (Wx)']);
  expect(await page.evaluate(() => window.__stabileo.nodeCount())).toBe(nodes);

  await page.getByTestId('cp-text').fill('{\n  "loads": [\n    { "type": "nodal3d", }\n  ]\n}');
  await page.getByTestId('cp-convert').click();
  await expect(page.getByTestId('cp-errors')).toContainText(/line 3/i);
});

test('@smoke JSON that converts to the code on screen is still ahead of a model that moved on', async ({ pro: page }) => {
  await loadModel(page, '3d-portal-frame');
  await page.evaluate(() => window.__stabileoActions.openProTab('code'));
  const nodes = await page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()).snapshot.nodes);
  const first = await page.evaluate(() => window.__stabileo.nodeIds()[0]!);
  await page.evaluate((id) => window.__stabileoActions.moveNode(id, 0.25, 0, 0), first);
  await expect(page.getByTestId('cp-sync')).toHaveAttribute('data-state', 'behind');
  await page.getByTestId('cp-text').fill(JSON.stringify({ nodes }, null, 2));
  await page.getByTestId('cp-convert').click();
  await expect(page.getByTestId('cp-errors')).toHaveCount(0);
  await expect(page.getByTestId('cp-sync'), 'the code puts the node back, so it differs from the model').toHaveAttribute('data-state', 'edited');
  await expect(page.getByTestId('cp-apply')).toBeEnabled();
});
