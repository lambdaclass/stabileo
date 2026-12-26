import type { Page } from '@playwright/test';
import { answerWith, apply, ask, chat, openAi, type Project, project, tool, words } from './ai-chat';
import { test, expect } from './fixtures';

const SHED = { span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 }, interpretation: 'A 12 m shed, three frames 5 m apart.' };
const LIGHT = { ...SHED, profiles: { column: 'IPE 80' } };
const SCOPE = tool('choose_scope', { modify: 'Swap the 6 steel columns for 30 × 50 cm concrete ones', keep: 'trusses, purlins, bracing and loads', rebuild: 'A new 12 × 10 m shed on concrete columns', recommended: 'modify', interpretation: 'Two ways.' });
const CONCRETE = tool('edit_model', { changes: [{ do: 'set', what: 'member', where: { part: 'column' }, data: { section: { shape: 'concrete-rect', b: 0.3, h: 0.5 } } }], interpretation: 'The 6 columns are now 30 × 50 cm concrete.' });
const LONGER = tool('edit_model', { changes: [{ do: 'set', what: 'member', where: { part: 'column' }, data: { section: 'HEB 200' } }], interpretation: 'HEB 200 columns.' });

const ids = async (page: Page) => (await project(page)).nodes.map(([id, n]) => `${id}:${n.x},${n.y},${n.z ?? 0}`);
const nameOf = (p: Project, sectionId: number) => p.sections.find(([id]) => id === sectionId)![1].name;
/** The bars, by id, as what they join and what they are made of. */
const bars = (p: Project) => new Map(p.elements.map(([id, e]) => [id, `${e.nodeI}-${e.nodeJ} ${nameOf(p, e.sectionId)}`]));
const reviewed = async (page: Page, n: number) => {
  await expect(page.getByTestId('ai-senior-review')).toHaveCount(n, { timeout: 45_000 });
  await expect(page.getByTestId('ai-flow-run')).toHaveCount(0, { timeout: 45_000 });
};
/** Moves a node as the node table does it, over the review that was made. */
const moveOne = (page: Page) => page.evaluate(() => {
  const p = JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { nodes: Array<[number, { id: number; x: number; y: number; z?: number }]> } };
  const [, n] = p.snapshot.nodes.at(-1)!;
  window.__stabileoActions.moveNode(n.id, n.x, n.y, (n.z ?? 0) + 0.1);
});

async function shed(page: Page, answers: string[], spec: object = SHED) {
  const sent = await answerWith(page, [tool('create_shed', spec), ...answers]);
  await openAi(page);
  await ask(page, 'A 12 m steel shed, 10 m long, 6 m clear height');
  await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 40_000 });
  await apply(page);
  return sent;
}

async function changesOnlyTheColumns(page: Page) {
  const sent = await shed(page, [SCOPE, CONCRETE]);
  const before = await project(page);
  await ask(page, 'Make the columns concrete');
  await expect(page.getByTestId('ai-scope-card')).toBeVisible({ timeout: 40_000 });
  expect(sent.at(-1)!.tools).toContain('choose_scope');
  await expect(page.getByTestId('ai-next-actions')).toHaveCount(0);
  expect(bars(await project(page)), 'nothing drawn while it is asked').toEqual(bars(before));
  await page.getByTestId('ai-scope-modify').click();
  await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 40_000 });
  expect(sent.at(-1)!.tools).toContain('edit_model');
  expect(sent.at(-1)!.tools.filter((t) => /^create_(shed|model|building|roof_truss)$/.test(t))).toEqual([]);
  await expect(page.getByTestId('ai-footprint')).toContainText('6');
  await expect(page.getByTestId('ai-only-asked')).toHaveCount(0);
  await apply(page);

  const after = await project(page), was = bars(before), now = bars(after);
  expect(after.nodes).toEqual(before.nodes);
  expect([...now.keys()]).toEqual([...was.keys()]);
  const changed = [...now].filter(([id, b]) => b !== was.get(id)).map(([id]) => id);
  expect(changed).toHaveLength(6);
  const fc = (p: Project, id: number) => p.materials.find(([m]) => m === p.elements.find(([e]) => e === id)![1].materialId)![1].fc;
  expect(changed.every((id) => (fc(after, id) ?? 0) > 0)).toBe(true);
  expect(await page.evaluate(() => window.__stabileo.hasAnalysisResults())).toBe(true);
  await expect(chat(page).locator('.tone-error')).toHaveCount(0);
}

test.describe('Changing a model without building it again', () => {
  test('@smoke asked in Auto, the AI first asks which way; only the columns change and the rest of the shed is the same', async ({ pro: page }) => {
    await changesOnlyTheColumns(page);
    await ask(page, 'Now HEB 200');
    await expect(page.getByTestId('ai-scope-card')).toHaveCount(1);
  });

  test('@smoke in Modify, an answer that builds another model is turned back, and what is asked is done on the one there', async ({ pro: page }) => {
    const sent = await shed(page, [tool('create_shed', { ...SHED, span_m: 20 }), LONGER]);
    const before = await project(page);
    await page.getByTestId('ai-mode').click();
    await page.getByTestId('ai-mode-modify').click();
    await ask(page, 'HEB 200 columns');
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 40_000 });
    expect(sent).toHaveLength(3);
    expect(sent[1]!.body).not.toContain('would put a whole new model in place');
    expect(sent[2]!.body).toContain('would put a whole new model in place');
    await apply(page);
    const after = await project(page);
    expect(after.nodes).toEqual(before.nodes);
    const was = bars(before);
    expect([...bars(after)].filter(([id, b]) => b !== was.get(id)).every(([, b]) => b.endsWith('HEB 200'))).toBe(true);
  });

  test('@smoke edited while the AI works, the draft says it starts from the model asked about, and the edit is back when it is discarded', async ({ pro: page }) => {
    await shed(page, [LONGER]);
    let answer = () => {};
    const waits = new Promise<void>((done) => { answer = done; });
    await page.route('https://api.anthropic.com/**', async (route) => { await waits; await route.fallback(); });
    const asked = await ids(page);
    await page.getByTestId('ai-mode').click();
    await page.getByTestId('ai-mode-modify').click();
    await ask(page, 'HEB 200 columns');
    await expect(page.locator('.chat-msg.building')).toBeVisible();
    await moveOne(page);
    const edited = await ids(page);
    answer();
    await expect(page.getByTestId('ai-from-asked')).toBeVisible({ timeout: 40_000 });
    await expect(page.getByTestId('ai-footprint'), 'the person\'s own edit is not counted as the AI\'s').toContainText(/^\s*6 \D/);
    expect(await ids(page)).toEqual(asked);
    await page.getByTestId('ai-discard').click();
    await expect(page.getByTestId('ai-apply')).toHaveCount(0);
    expect(await ids(page)).toEqual(edited);
  });

  test('@smoke chosen to build again, the new model takes the place of the old one and says so', async ({ pro: page }) => {
    await shed(page, [SCOPE, tool('create_shed', { ...SHED, columns: { kind: 'concrete' } })]);
    await ask(page, 'Make the columns concrete');
    await page.getByTestId('ai-scope-rebuild').click({ timeout: 40_000 });
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 40_000 });
    await apply(page);
    const now = await project(page);
    expect(now.materials.some(([, m]) => (m.fc ?? 0) > 0)).toBe(true);
    await expect(page.getByTestId('ai-review-now')).toBeVisible();
  });
});

test.describe('Model, review, correct, in that order', () => {
  test('@smoke the review leaves what to do next, and a model changed after it can be corrected from the one reviewed or reviewed again', async ({ pro: page }) => {
    const sent = await shed(page, [LONGER], LIGHT);
    expect(sent).toHaveLength(1);
    await page.getByTestId('ai-review-now').click();
    await reviewed(page, 1);
    expect(sent, 'the review spends no AI').toHaveLength(1);
    await expect(page.getByTestId('ai-fix-review')).toBeVisible();
    await expect(page.getByTestId('ai-fix-steel')).toBeVisible();

    const atReview = await ids(page);
    await moveOne(page);
    const edited = await ids(page);
    expect(edited).not.toEqual(atReview);
    await expect(page.getByTestId('senior-outdated')).toBeVisible();

    await page.getByTestId('ai-fix-review').click();
    await expect(page.getByTestId('ai-stale')).toBeVisible();
    expect(sent, 'nothing is sent until they choose').toHaveLength(1);
    await page.getByTestId('ai-stale-continue').click();
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 40_000 });
    await expect(page.getByTestId('ai-from-reviewed')).toBeVisible();
    await expect(page.getByTestId('ai-footprint'), 'the person\'s own edit is not counted as the AI\'s').toContainText(/^\s*6 \D/);
    expect(await ids(page), 'the draft starts from the model reviewed').toEqual(atReview);
    await page.getByTestId('ai-discard').click();
    await expect(page.getByTestId('ai-apply')).toHaveCount(0);
    expect(await ids(page), 'discarded, the model on the canvas is back').toEqual(edited);
    await expect(page.getByTestId('ai-fix-steel')).toBeVisible();

    await page.getByTestId('ai-fix-review').click();
    await page.getByTestId('ai-stale-review').click();
    await reviewed(page, 2);
    await expect(page.getByTestId('senior-outdated')).toHaveCount(1);
    expect(await ids(page)).toEqual(edited);
    expect(sent).toHaveLength(2);
  });

  test('@slow after a correction the review is offered again, and it leaves fewer things to fix', async ({ pro: page }) => {
    await shed(page, [LONGER], LIGHT);
    await page.getByTestId('ai-review-now').click();
    await reviewed(page, 1);
    await page.getByTestId('ai-fix-steel').click();
    await reviewed(page, 2);
    await expect(page.getByTestId('ai-fix-steel')).toHaveCount(0);
    const fails = (k: number) => page.getByTestId('ai-senior-review').nth(k).locator('.item.s-fail').count();
    expect(await fails(1)).toBeLessThan(await fails(0));
    await page.getByTestId('ai-fix-review').click();
    await apply(page);
    await expect(page.getByTestId('ai-review-now')).toBeVisible();
    await expect(page.getByTestId('ai-fix-review')).toHaveCount(0);
  });

  test('@smoke a message that failed is sent again as it was, and one sent can be written again', async ({ pro: page }) => {
    const sent = await answerWith(page, [words('Which span?'), tool('create_shed', SHED)]);
    await openAi(page);
    await ask(page, 'A steel shed');
    await expect(chat(page)).toContainText('Which span?', { timeout: 40_000 });
    await page.getByTestId('ai-edit-message').click();
    await expect(page.locator('.chat-input')).toHaveValue('A steel shed');
    await page.locator('.chat-input').fill('A 12 m steel shed');
    await page.getByTestId('ai-send').click();
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 40_000 });
    expect(sent).toHaveLength(2);
    expect(sent[1]!.last).toContain('A 12 m steel shed');
  });
});

test.describe('The same on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('@smoke the two ways, the draft and the review fit the panel and can be pressed', async ({ pro: page }) => {
    await changesOnlyTheColumns(page);
    await page.getByTestId('ai-review-now').click();
    await reviewed(page, 1);
    for (const button of await page.getByTestId('ai-next-actions').locator('button.step').all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await expect(page.getByTestId('solve-progress'), 'what the chat already says does not cover the model').toHaveCount(0);
  });
});
