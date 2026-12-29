import { answerWith, apply, ask, openAi, tool } from './ai-chat';
import { test, expect } from './fixtures';

test.describe('@smoke The load a tool was told, against what the model solves', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/app/basic?e2e=1');
  });

  test('a cantilever with 5 kN at its tip and 2 kN/m: 11 kN downward, carried by the reactions solved', async ({ page }) => {
    const sent = await answerWith(page, [tool('create_cantilever', { length: 3, p_tip: -5, q: -2, interpretation: 'A 3 m cantilever.' })]);
    await openAi(page);
    await ask(page, 'A 3 m cantilever with 5 kN at its tip and 2 kN/m');
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 40_000 });
    await expect(page.getByTestId('ai-load-check'), 'nothing is said before the model is applied and solved').toHaveCount(0);
    await apply(page);

    const check = page.getByTestId('ai-load-check');
    await expect(check).toHaveText(/Interpreted load: 11 kN downward\. The reactions solved carry it\./);
    await expect(check).toHaveClass(/tone-info/);
    const basis = page.getByTestId('ai-load-basis');
    await expect(basis).not.toHaveAttribute('open', '');
    await basis.locator('summary').click();
    await expect(basis).toContainText("without the members' own weight");
    await expect(basis).toContainText('It does not say the request was understood');
    expect(await page.evaluate(() => window.__stabileo.verticalReaction2D())).toBeCloseTo(11, 6);
    expect(sent, 'no request is made for it').toHaveLength(1);
  });

  test('a draft changed by hand before it is applied gets no such line: it carries what the tool was never told', async ({ page }) => {
    await answerWith(page, [tool('create_cantilever', { length: 3, p_tip: -5, q: -2, interpretation: 'A 3 m cantilever.' })]);
    await openAi(page);
    await ask(page, 'A 3 m cantilever with 5 kN at its tip and 2 kN/m');
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 40_000 });
    const tip = await page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { nodes: Array<[number, { x: number }]> } }).snapshot.nodes.find(([, n]) => n.x === 3)![0]);
    await page.evaluate((id) => window.__stabileoActions.moveNode(id, 4, 0, 0), tip);
    await apply(page);

    expect(await page.evaluate(() => window.__stabileo.verticalReaction2D()), 'the longer cantilever carries 2 kN/m on 4 m and the 5 kN').toBeCloseTo(13, 6);
    await expect(page.getByTestId('ai-status').last()).toBeVisible();
    await expect(page.getByTestId('ai-load-check')).toHaveCount(0);
  });

  test('a model written member by member gets no such line', async ({ page }) => {
    const beam = tool('create_model', {
      analysisMode: '2d',
      nodes: [{ id: 1, x: 0, y: 0 }, { id: 2, x: 6, y: 0 }],
      elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }],
      materials: [{ id: 1, grade: 'S275' }], sections: [{ id: 1, profile: 'IPE 300' }],
      supports: [{ id: 1, nodeId: 1, type: 'pinned' }, { id: 2, nodeId: 2, type: 'rollerX' }],
      loads: [{ type: 'distributed', data: { elementId: 1, qI: -10, qJ: -10 } }],
      interpretation: 'A 6 m beam.',
    });
    await answerWith(page, [beam]);
    await openAi(page);
    await ask(page, 'A 6 m beam with 10 kN/m');
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 40_000 });
    await apply(page);
    expect(await page.evaluate(() => window.__stabileo.verticalReaction2D())).toBeCloseTo(60, 6);
    await expect(page.getByTestId('ai-load-check')).toHaveCount(0);
  });
});
