import type { Page } from '@playwright/test';
import { answerWith, apply, ask, openAi, tool } from './ai-chat';
import { test, expect } from './fixtures';

/**
 * What the assistant leaves in a plane model, read back as statics with the real engine and the
 * answers written by the test. Reactions are signed: a load asked downward gives them upward.
 */
const reaction = (page: Page) => page.evaluate(() => window.__stabileo.verticalReaction2D());
const moment = (page: Page) => page.evaluate(() => Math.abs(window.__stabileo.freshMaxMoment() ?? NaN));
const saved = (page: Page) => page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { drawPlane2D?: string; loads: Array<{ type: string; data: Record<string, number> }> } });
const solve = (page: Page) => page.evaluate(() => window.__stabileoActions.solve()) as Promise<{ ok: boolean; error?: string }>;
const planeChoice = (page: Page) => page.locator('.saved-plane-choice');

const CANTILEVER = tool('create_cantilever', { length: 3, p_tip: -5, q: -2, interpretation: 'A 3 m cantilever.' });

async function drafted(page: Page, text: string) {
  await ask(page, text);
  await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 40_000 });
  await apply(page);
}

test.describe('@smoke The assistant\'s plane models as statics', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/app/basic?e2e=1');
  });

  test('a cantilever with a tip load solves on its first Apply: 11 kN and 24 kN·m, in one request', async ({ page }) => {
    const sent = await answerWith(page, [CANTILEVER]);
    await openAi(page);
    await drafted(page, 'A 3 m cantilever with 5 kN at its tip and 2 kN/m');

    expect(await reaction(page)).toBeCloseTo(11, 6);
    expect(await moment(page)).toBeCloseTo(24, 3);
    await expect(planeChoice(page)).toHaveCount(0);
    await expect(page.getByTestId('ai-fix-solver')).toHaveCount(0);
    expect(sent).toHaveLength(1);
    expect((await saved(page)).snapshot.drawPlane2D).toBe('xy');
  });

  test('10 kN/m asked downward on a beam drawn right to left: 60 kN of upward reaction', async ({ page }) => {
    const beam = tool('create_model', {
      analysisMode: '2d',
      nodes: [{ id: 1, x: 6, y: 0 }, { id: 2, x: 0, y: 0 }],
      elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }],
      materials: [{ id: 1, grade: 'S275' }], sections: [{ id: 1, profile: 'IPE 300' }],
      supports: [{ id: 1, nodeId: 1, type: 'pinned' }, { id: 2, nodeId: 2, type: 'rollerX' }],
      loads: [{ type: 'distributed', data: { elementId: 1, qI: -1, qJ: -1 } }],
      interpretation: 'A 6 m beam.',
    });
    await answerWith(page, [beam, tool('set_all_beam_loads', { q: -10, interpretation: '10 kN/m downward on the beam.' })]);
    await openAi(page);
    await drafted(page, 'A 6 m beam, pinned on the right and on a roller on the left, 1 kN/m');
    expect(await reaction(page)).toBeCloseTo(6, 6);

    await drafted(page, 'Put 10 kN/m downward on the beam');
    expect(await reaction(page)).toBeCloseTo(60, 6);
    expect(await moment(page)).toBeCloseTo(45, 3);
    expect((await saved(page)).snapshot.loads.map((l) => l.data.qI)).toEqual([-10]);
  });

  test('an older project that never said its plane: XZ is refused naming the load, XY gives 11 kN', async ({ page }) => {
    await answerWith(page, [CANTILEVER]);
    await openAi(page);
    await drafted(page, 'A 3 m cantilever with 5 kN at its tip and 2 kN/m');
    const file = await saved(page);
    delete file.snapshot.drawPlane2D;
    expect(await page.evaluate((f) => window.__stabileoActions.loadProject(f), file)).toBe(true);

    await expect(planeChoice(page)).toBeVisible();
    await planeChoice(page).getByRole('button', { name: 'XZ' }).click();
    const inXZ = await solve(page);
    expect(inXZ.ok).toBe(false);
    expect(inXZ.error).toContain('acts outside the XZ plane (Fz)');
    expect(await page.evaluate(() => window.__stabileo.hasAnalysisResults())).toBe(false);
    await expect(planeChoice(page), 'the choice is offered again').toBeVisible();
    expect((await saved(page)).snapshot.loads.find((l) => l.type === 'nodal')!.data.fz, 'the load stays as entered').toBe(-5);

    await planeChoice(page).getByRole('button', { name: 'XY' }).click();
    expect((await solve(page)).ok).toBe(true);
    expect(await reaction(page)).toBeCloseTo(11, 6);
    expect(await moment(page)).toBeCloseTo(24, 3);
    await expect(planeChoice(page)).toHaveCount(0);
  });
});
