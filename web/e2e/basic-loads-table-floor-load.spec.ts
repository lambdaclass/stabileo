import { test, expect, placeFrameFromGrid } from './fixtures';
import type { Page } from '@playwright/test';

const loads = (page: Page) => page.evaluate(() => window.__stabileo.allLoads());
const undos = (page: Page) => page.evaluate(() => window.__stabileo.undoCount());

async function floorLoadProject(page: Page): Promise<Record<string, unknown>> {
  await page.getByTestId('pr-stage-model').click();
  await page.getByTestId('pr-cmd-grid').click();
  await page.getByTestId('grid-bays-x').fill('6');
  await page.getByTestId('grid-generate-x').click();
  await page.getByTestId('grid-bays-y').fill('5');
  await page.getByTestId('grid-generate-y').click();
  await page.getByTestId('grid-heights').fill('3');
  await page.getByTestId('grid-generate-levels').click();
  await page.getByTestId('grid-open-building').click();
  await placeFrameFromGrid(page);
  await page.getByTestId('pr-cmd-loads').click();
  await page.getByTestId('load-tab-floor').click();
  await page.getByTestId('fl-target').selectOption({ label: 'N1' });
  await page.getByTestId('fl-q').fill('4');
  await page.getByTestId('fl-q').press('Tab');
  await page.getByTestId('fl-apply').click();
  await expect(page.getByTestId('fl-def-row')).toHaveCount(1);
  return JSON.parse(await page.evaluate(() => window.__stabileo.serializeProject()));
}

test.describe('@smoke Basic 3D loads table delete', () => {
  test('keeps a floor load\'s row and deletes a hand-written one', async ({ pro: page }) => {
    const file = await floorLoadProject(page);
    const snapshot = file.snapshot as { loads: Array<{ type: string; data: Record<string, unknown> }>; nextId: { load: number }; nodes: Array<[number, unknown]> };
    const handId = snapshot.nextId.load;
    snapshot.loads.push({ type: 'nodal3d', data: { id: handId, nodeId: snapshot.nodes[0]![0], fx: 1, fy: 0, fz: 0, mx: 0, my: 0, mz: 0, caseId: 1 } });
    snapshot.nextId.load = handId + 1;

    await page.goto('/app/basic?e2e=1');
    await page.waitForFunction(() => !!window.__stabileoActions && window.__stabileo.solverReady());
    expect(await page.evaluate((f) => window.__stabileoActions.loadProject(f), { ...file, analysisMode: '3d' })).toBe(true);
    await page.getByTestId('rb-cmd-load').click();
    await expect(page.getByTestId('dt-tab-loads')).toBeVisible();

    const before = await loads(page);
    expect(new Set(before.map((l) => l.data.id)).size, JSON.stringify(before.map((l) => [l.type, l.data.id, l.data.fromDef]))).toBe(before.length);
    const defined = before.find((l) => l.data.fromDef !== undefined);
    expect(defined, 'the project carries a floor load').toBeTruthy();
    expect(before.some((l) => l.data.id === handId)).toBe(true);
    const row = (id: unknown) => page.locator(`xpath=//table[.//th[normalize-space(.)='Target']]/tbody/tr[td[contains(@class,'id-cell') and normalize-space(.)='${id}']]`);

    const undosBefore = await undos(page);
    await row(defined!.data.id).locator('td > button.del').click();
    await expect(row(defined!.data.id)).toHaveCount(1);
    expect(await loads(page)).toEqual(before);
    expect(await undos(page)).toBe(undosBefore);

    await row(handId).locator('td > button.del').click();
    await expect(row(handId)).toHaveCount(0);
    expect(await loads(page)).toEqual(before.filter((l) => l.data.id !== handId));
    expect(await undos(page)).toBe(undosBefore + 1);
  });
});
