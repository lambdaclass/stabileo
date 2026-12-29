import type { Page } from '@playwright/test';
import { answerWith, apply, ask, openAi, tool, words } from './ai-chat';
import { test, expect } from './fixtures';

/**
 * What the assistant writes is what the model holds, read back with the real engine and the
 * answers written by the test: a roof truss asked in Basic 2D solves in the plane, and a size out
 * of any usual range is on the draft before it is applied.
 */
const reaction = (page: Page) => page.evaluate(() => window.__stabileo.verticalReaction2D());
const axial = (page: Page) => page.evaluate(() => (window.__stabileo.memberAxialForces() ?? []).map((f) => Math.abs(f.n)));
const saved = (page: Page) => page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()) as {
  snapshot: { drawPlane2D?: string; nodes: Array<[number, { x: number; y: number; z?: number }]>; supports: Array<[number, { type: string }]>; loads: Array<{ type: string; data: Record<string, number> }> };
});

test.describe('@smoke What the assistant writes is what the model holds', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/app/basic?e2e=1');
  });

  test('a 12 m roof truss asked in 2D is a plane model that solves on its first Apply, its bars working', async ({ page }) => {
    const sent = await answerWith(page, [tool('create_roof_truss', { span_m: 12, interpretation: 'A 12 m roof truss.' })]);
    await openAi(page);
    await ask(page, 'A 12 m roof truss');
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 40_000 });
    await apply(page);

    const { snapshot } = await saved(page);
    expect(snapshot.drawPlane2D).toBe('xy');
    expect(snapshot.nodes.every(([, n]) => (n.z ?? 0) === 0)).toBe(true);
    expect(Math.max(...snapshot.nodes.map(([, n]) => n.y))).toBeGreaterThan(0);
    expect(snapshot.supports.map(([, s]) => s.type).sort()).toEqual(['pinned', 'rollerX']);
    const applied = -snapshot.loads.reduce((sum, l) => sum + (l.data.fz ?? 0), 0);
    expect(applied).toBeCloseTo(72.897, 2);

    const up = await reaction(page);
    expect(up, 'the two bearings carry the roof loads and the truss\'s own weight').toBeGreaterThan(applied);
    expect(up).toBeLessThan(applied * 1.2);
    expect(Math.max(...await axial(page)), 'the bars carry the load: no node is held in the air').toBeGreaterThan(applied / 2);
    await expect(page.locator('.saved-plane-choice')).toHaveCount(0);
    await expect(page.getByTestId('ai-fix-solver')).toHaveCount(0);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.tools).toContain('create_roof_truss');
    expect(sent[0]!.tools.filter((name) => ['create_shed', 'create_structure', 'create_footbridge'].includes(name))).toEqual([]);
  });

  test('a shed asked in 2D is not drawn: the call is sent back once and the canvas stays empty', async ({ page }) => {
    const shed = tool('create_shed', { span_m: 20, bay_m: 5, frames: 7, clear_height_m: 6, interpretation: 'A shed.' });
    const sent = await answerWith(page, [shed, words('A shed is a 3D structure: open the 3D workspace to build it.')]);
    await openAi(page);
    await ask(page, 'A 20 m shed');
    await expect(page.getByText('A shed is a 3D structure: open the 3D workspace to build it.')).toBeVisible({ timeout: 40_000 });
    await expect(page.getByTestId('ai-apply')).toHaveCount(0);
    expect(sent).toHaveLength(2);
    expect((await saved(page)).snapshot.nodes).toEqual([]);
  });

  test('a beam written 6000 m long is on the draft as written, with its length to check, and applies if the person says so', async ({ page }) => {
    await answerWith(page, [tool('create_beam', { span: 6000, q: -10, interpretation: 'A 6 m beam.' })]);
    await openAi(page);
    await ask(page, 'A 6 m beam with 10 kN/m');
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 40_000 });
    await expect(page.getByTestId('ai-draft-check')).toContainText('Members longer than 200 m: 1 (the longest, 6000 m). Check that lengths are in meters.');

    await apply(page);
    expect(Math.max(...(await saved(page)).snapshot.nodes.map(([, n]) => n.x))).toBe(6000);
  });
});
