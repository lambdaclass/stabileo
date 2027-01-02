/**
 * Drawing and moving in 2D, the editor notices what touches without being
 * connected and asks: a member drawn across another, a node dropped on a
 * node or on a member. A yes connects them inside the same undo step; a no
 * leaves them apart. A member ending where two cross is joined to both.
 */
import { readFileSync } from 'node:fs';
import { test, expect, CURRENT_STAMP, type Page } from './fixtures';

async function boot(page: Page) {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 45_000 });
}
const census = (page: Page) => page.evaluate(() => {
  const c = window.__stabileo.modelCensus();
  return { nodes: c.nodes, members: c.elements };
});
const undos = (page: Page) => page.evaluate(() => window.__stabileo.undoCount());
const pos = (page: Page, k: number) => page.evaluate((i) => {
  const id = window.__stabileo.nodeIds()[i];
  return window.__stabileo.nodeScreenPos(id)!;
}, k);

/** A beam, and a post drawn across it, single-line mode. */
async function drawCross(page: Page) {
  await page.getByTestId('rb-cmd-element').click();
  await page.getByTestId('member-mode-single').click();
  const box = (await page.locator('canvas:not(.axis-gizmo)').first().boundingBox())!;
  const at = (fx: number, fy: number) => page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
  await at(0.2, 0.55); await at(0.6, 0.55);
  await expect.poll(() => census(page)).toEqual({ nodes: 2, members: 1 });
  await at(0.4, 0.3); await at(0.4, 0.8);
  await expect.poll(() => census(page)).toEqual({ nodes: 4, members: 2 });
  return { box, at };
}

function duplicatedProject(count: number) {
  const nodes: unknown[] = [];
  const elements: unknown[] = [];
  let node = 1, element = 1;
  for (let i = 0; i < count; i++) {
    const x = i * 10;
    const n1 = node++, n2 = node++;
    nodes.push([n1, { id: n1, x, y: 0 }], [n2, { id: n2, x: x + 4, y: 0 }]);
    const base = { type: 'frame', materialId: 1, sectionId: 1, releaseI: {}, releaseJ: {} };
    elements.push([element, { ...base, id: element, nodeI: n1, nodeJ: n2 }]);
    element++;
    elements.push([element, { ...base, id: element, nodeI: n2, nodeJ: n1 }]);
    element++;
  }
  return {
    version: '2.0', name: 'Doubles', analysisMode: '2d',
    snapshot: {
      solvedWith: CURRENT_STAMP,
      name: 'Doubles',
      nodes,
      elements,
      materials: [[1, { id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 0 }]],
      sections: [[1, { id: 1, name: 'Beam', a: 0.01, iy: 1e-4, iz: 1e-4, j: 1e-4 }]],
      supports: [],
      loads: [],
      nextId: { node, element, material: 2, section: 2, support: 1, load: 1 },
    },
  };
}

async function openDoubledProject(page: Page, count: number) {
  if (!(await page.getByTestId('project-open-file').count())) await page.getByTestId('hdr-project').click();
  await page.getByTestId('project-open-file').setInputFiles({
    name: 'doubles.ded', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(duplicatedProject(count))),
  });
  await expect(page.getByTestId('connection-prompt')).toBeVisible();
}

test.describe('@smoke connections in 2D', () => {
  test('a member drawn across another: connect, in the same undo step', async ({ page }) => {
    await boot(page);
    const u0 = await undos(page);
    await drawCross(page);
    const prompt = page.getByTestId('connection-prompt');
    await expect(prompt).toBeVisible();
    await expect(prompt).toContainText(/cruza|crosses/);
    await page.getByTestId('connection-accept').click();
    await expect(prompt).toHaveCount(0);
    await expect.poll(() => census(page)).toEqual({ nodes: 5, members: 4 });
    expect(await undos(page)).toBe(u0 + 2);
    // One undo takes back the post and its connection together.
    await page.keyboard.press('Escape');
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => census(page)).toEqual({ nodes: 2, members: 1 });
  });

  test('left unconnected, then a member ending on the crossing joins both', async ({ page }) => {
    await boot(page);
    const { at } = await drawCross(page);
    await page.getByTestId('connection-decline').click();
    await expect(page.getByTestId('connection-prompt')).toHaveCount(0);
    expect(await census(page)).toEqual({ nodes: 4, members: 2 });
    // The crossing: the post's x, the beam's height.
    const beam = await pos(page, 0), post = await pos(page, 2);
    await at(0.75, 0.25);
    await page.mouse.click(post.x, beam.y);
    // Both members split at one new node, plus the new member and its free end.
    await expect.poll(() => census(page)).toEqual({ nodes: 6, members: 5 });
  });

  test('a node dropped on another asks to join them; one undo takes back both', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
    const start = await census(page);
    const u0 = await undos(page);
    await page.getByTestId('rb-cmd-move').click();
    await page.getByTestId('move-nodes').click();
    // Drag the first node onto the second.
    const ids = await page.evaluate(() => window.__stabileo.nodeIds());
    const a = (await page.evaluate((id) => window.__stabileo.nodeScreenPos(id), ids[0]))!;
    const b = (await page.evaluate((id) => window.__stabileo.nodeScreenPos(id), ids[ids.length - 1]))!;
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 5 });
    await page.mouse.move(b.x + 3, b.y - 2, { steps: 5 });
    await page.mouse.up();
    const prompt = page.getByTestId('connection-prompt');
    await expect(prompt).toBeVisible();
    await expect(prompt).toContainText(/encima|on top/);
    await page.getByTestId('connection-accept').click();
    await expect.poll(async () => (await census(page)).nodes).toBe(start.nodes - 1);
    expect(await undos(page)).toBe(u0 + 1);
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => census(page)).toEqual(start);
  });

  test('a node dropped on a member asks to split it; no leaves it unconnected', async ({ page }) => {
    await boot(page);
    const { at } = await drawCross(page);
    await page.getByTestId('connection-decline').click();
    // A free node, dropped on the beam at a quarter of its length.
    await page.keyboard.press('Escape');
    await page.getByTestId('rb-cmd-node').click();
    await at(0.8, 0.3);
    await expect.poll(async () => (await census(page)).nodes).toBe(5);
    await page.getByTestId('rb-cmd-move').click();
    await page.getByTestId('move-nodes').click();
    const n = await pos(page, 4), b0 = await pos(page, 0), b1 = await pos(page, 1);
    const q = { x: b0.x + (b1.x - b0.x) * 0.25, y: b0.y };
    await page.mouse.move(n.x, n.y);
    await page.mouse.down();
    await page.mouse.move(q.x, q.y - 20, { steps: 5 });
    await page.mouse.move(q.x, q.y + 1, { steps: 5 });
    await page.mouse.up();
    const prompt = page.getByTestId('connection-prompt');
    await expect(prompt).toBeVisible();
    await expect(prompt).toContainText(/sobre la barra|on member/);
    await page.getByTestId('connection-decline').click();
    expect((await census(page)).members).toBe(2);
    // Asked again, the answer is yes: the beam is split at the node.
    await page.mouse.move(q.x, q.y);
    await page.mouse.down();
    await page.mouse.move(q.x + 30, q.y - 30, { steps: 5 });
    await page.mouse.move(q.x, q.y + 1, { steps: 5 });
    await page.mouse.up();
    await page.getByTestId('connection-accept').click();
    await expect.poll(async () => (await census(page)).members).toBe(3);
  });

  test('two crossings, two questions: the card steps through them', async ({ page }) => {
    await boot(page);
    const { at } = await drawCross(page);
    // A second post across the beam, before answering the first question.
    await at(0.5, 0.3); await at(0.5, 0.8);
    await expect.poll(() => census(page)).toEqual({ nodes: 6, members: 3 });
    await expect(page.getByTestId('connection-pos')).toHaveText('2 / 2');
    await expect(page.getByTestId('connection-prompt')).toContainText(/3/);
    await page.getByTestId('connection-prev').click();
    await expect(page.getByTestId('connection-pos')).toHaveText('1 / 2');
    await expect(page.getByTestId('connection-prompt')).toContainText(/2/);
    // Connect the first post; the second question is still there.
    await page.getByTestId('connection-accept').click();
    await expect.poll(() => census(page)).toEqual({ nodes: 7, members: 5 });
    await expect(page.getByTestId('connection-nav')).toHaveCount(0);
    await expect(page.getByTestId('connection-prompt')).toBeVisible();
    await page.getByTestId('connection-accept').click();
    await expect.poll(() => census(page)).toEqual({ nodes: 8, members: 7 });
    await expect(page.getByTestId('connection-prompt')).toHaveCount(0);
  });
});

test.describe('@smoke mass overlap actions', () => {
  const state = (page: Page) => page.evaluate(() => ({
    undo: window.__stabileo.undoCount(),
    version: window.__stabileo.modelVersion(),
    elements: window.__stabileo.elementIds().length,
  }));

  test('thirteen overlaps offer the mass buttons and focus stays on the question', async ({ page }) => {
    await boot(page);
    await openDoubledProject(page, 13);
    await expect(page.getByTestId('connection-pos')).toHaveText('13 / 13');
    const removeAll = page.getByTestId('connection-remove-all');
    const keepAll = page.getByTestId('connection-keep-all');
    await expect(removeAll).toContainText('13');
    await expect(keepAll).toContainText('13');
    await expect(page.getByTestId('connection-focus')).toBeVisible();

    const before = await state(page);
    await page.getByTestId('connection-focus').click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.selection().length)).toBe(2);
    await expect(page.getByTestId('connection-pos')).toHaveText('13 / 13');
    expect(await state(page)).toEqual(before);

    await removeAll.click();
    await expect(page.getByTestId('connection-prompt')).toHaveCount(0);
    await expect.poll(async () => (await state(page)).elements).toBe(13);
    expect((await state(page)).undo).toBe(before.undo + 1);
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(async () => (await state(page)).elements).toBe(26);
  });

  test('keep all clears the queue without an undo step or a model change', async ({ page }) => {
    await boot(page);
    await openDoubledProject(page, 3);
    await expect(page.getByTestId('connection-pos')).toHaveText('3 / 3');
    const before = await state(page);
    await page.getByTestId('connection-keep-all').click();
    await expect(page.getByTestId('connection-prompt')).toHaveCount(0);
    const after = await state(page);
    expect(after).toEqual(before);
    expect(after.elements).toBe(6);
  });

  test('a single overlap keeps the previous card and offers focus without mass buttons', async ({ page }) => {
    await boot(page);
    await openDoubledProject(page, 1);
    await expect(page.getByTestId('connection-focus')).toBeVisible();
    await expect(page.getByTestId('connection-remove-all')).toHaveCount(0);
    await expect(page.getByTestId('connection-keep-all')).toHaveCount(0);
    await expect(page.getByTestId('connection-nav')).toHaveCount(0);
    const before = await state(page);
    await page.getByTestId('connection-focus').click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.selection().length)).toBe(2);
    expect(await state(page)).toEqual(before);
    await expect(page.getByTestId('connection-prompt')).toBeVisible();
  });

  test('focus then a single delete leaves the next question on the card', async ({ page }) => {
    await boot(page);
    await openDoubledProject(page, 2);
    await expect(page.getByTestId('connection-pos')).toHaveText('2 / 2');
    await page.getByTestId('connection-focus').click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.selection().length)).toBe(2);
    await page.getByTestId('connection-accept').click();
    await expect.poll(async () => (await state(page)).elements).toBe(3);
    await expect(page.getByTestId('connection-prompt')).toBeVisible();
    await expect(page.getByTestId('connection-focus')).toBeVisible();
    await expect(page.getByTestId('connection-remove-all')).toHaveCount(0);
  });

  test('Enter answers only the current question, not the whole queue', async ({ page }) => {
    await boot(page);
    await openDoubledProject(page, 2);
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await state(page)).elements).toBe(3);
    await expect(page.getByTestId('connection-prompt')).toBeVisible();
    await expect(page.getByTestId('connection-focus')).toBeVisible();
  });

  test('the alternative answer can delete the other member of the pair', async ({ page }) => {
    await boot(page);
    await openDoubledProject(page, 1);
    const ids = await page.evaluate(() => window.__stabileo.elementIds());
    const other = page.getByTestId('connection-delete-other');
    await expect(other).toContainText(String(ids[0]));
    await other.click();
    await expect(page.getByTestId('connection-prompt')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.__stabileo.elementIds())).toEqual([ids[1]]);
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(async () => (await state(page)).elements).toBe(2);
  });

  test('the overlap card exports every overlap to a CSV file', async ({ page }) => {
    await boot(page);
    await openDoubledProject(page, 3);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('connection-export-csv').click()]);
    expect(download.suggestedFilename()).toMatch(/^overlaps-.*\.csv$/);
    const text = readFileSync(await download.path(), 'utf8');
    const lines = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
    expect(lines).toHaveLength(4);
    expect(lines[0]).toContain('Member A');
    expect(lines[0]).toContain('Member B');
    expect(lines[0]).toContain('Overlap type');
    expect(lines.slice(1).every((l) => l.includes('Duplicate'))).toBe(true);
    await expect(page.getByTestId('connection-prompt')).toBeVisible();
  });

  test('an open card follows a language switch in its message and every button', async ({ page }) => {
    await boot(page);
    await openDoubledProject(page, 2);
    const card = page.getByTestId('connection-prompt');
    const choose = async (locale: string) => {
      await page.getByTestId('lang-select-button').click();
      await page.getByTestId('lang-select-list').locator(`[data-value="${locale}"]`).click();
    };
    await expect(page.getByTestId('connection-pos')).toHaveText('2 / 2');
    await expect(card).toContainText('Member 4 repeats member 3');
    await expect(page.getByTestId('connection-accept')).toHaveText('Delete member 4');
    await expect(page.getByTestId('connection-decline')).toHaveText('Keep both');

    await choose('ru');
    await expect(card).toContainText('Стержень 4 повторяет стержень 3');
    await expect(page.getByTestId('connection-remove-all')).toHaveText('Удалить все (2)');
    await expect(page.getByTestId('connection-accept')).toHaveText('Удалить стержень 4');
    await expect(page.getByTestId('connection-delete-other')).toHaveText('Удалить стержень 3');
    await expect(page.getByTestId('connection-decline')).toHaveText('Оставить оба');

    await choose('en');
    await expect(card).toContainText('Member 4 repeats member 3');
    await expect(page.getByTestId('connection-remove-all')).toHaveText('Delete all (2)');
    await expect(page.getByTestId('connection-keep-all')).toHaveText('Keep all (2)');
    await expect(page.getByTestId('connection-focus')).toHaveText('Show');
    await expect(page.getByTestId('connection-accept')).toHaveText('Delete member 4');
    await expect(page.getByTestId('connection-delete-other')).toHaveText('Delete member 3');
    await expect(page.getByTestId('connection-decline')).toHaveText('Keep both');
    await expect(page.getByTestId('connection-export-csv')).toHaveText('Export CSV');
  });

  test('the card with all actions fits a narrow screen', async ({ page }) => {
    await boot(page);
    await openDoubledProject(page, 13);
    await page.setViewportSize({ width: 390, height: 800 });
    const card = page.getByTestId('connection-prompt');
    await expect(card).toBeVisible();
    const box = (await card.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    for (const id of ['connection-focus', 'connection-remove-all', 'connection-keep-all', 'connection-accept', 'connection-delete-other', 'connection-decline', 'connection-export-csv']) {
      await expect(page.getByTestId(id)).toBeInViewport();
    }
  });
});
