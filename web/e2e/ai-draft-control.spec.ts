import type { Page } from '@playwright/test';
import { answerWith, apply, ask, chat, openAi, project, tool, words } from './ai-chat';
import { test, expect } from './fixtures';

/**
 * Who decides what becomes the model: the person. A question changes nothing, a draft stays a
 * draft until it is applied, leaving it gives back the model there was, and a change that reaches
 * past what was selected says so before it is applied. The answers are the test's; the app, the
 * engine and the storage are real.
 */
const BEAM = tool('create_beam', { span: 6, q: -10, interpretation: 'A 6 m beam with 10 kN/m.' });
const LONGER = tool('create_beam', { span: 9, q: -1, interpretation: 'A 9 m beam.' });
/** The model on the canvas, which while a draft waits is the draft and not what is saved. */
const span = (page: Page) => page.evaluate(() => Math.max(...window.__stabileo.nodeIds().map((id) => window.__stabileo.nodePosition(id)!.x)));
const savedSpan = (page: Page) => page.evaluate(() => Math.max(...(JSON.parse(window.__stabileo.savedProject()) as { snapshot: { nodes: Array<[number, { x: number }]> } }).snapshot.nodes.map(([, n]) => n.x)));

async function drafted(page: Page, text: string) {
  await ask(page, text);
  await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 40_000 });
}
async function applied(page: Page, text: string) {
  await drafted(page, text);
  await apply(page);
}

test.describe('@smoke The person decides what becomes the model', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/app/basic?e2e=1');
  });

  test('Ask changes nothing, even when the answer is an action written as text', async ({ page }) => {
    const sent = await answerWith(page, [BEAM, words('{"action":"create_beam","params":{"span":9,"q":-1},"interpretation":"another beam"}')]);
    await openAi(page);
    await applied(page, 'A simply supported 6 m beam with 10 kN/m');
    const reaction = await page.evaluate(() => window.__stabileo.verticalReaction2D());

    await ask(page, '/ask would a 9 m beam work?');
    await expect(chat(page)).toContainText('Ask only answers: nothing was built or changed.');
    expect(sent[1]!.tools).toEqual([]);
    await expect(page.getByTestId('ai-apply')).toHaveCount(0);
    expect(await span(page)).toBe(6);
    expect(await page.evaluate(() => window.__stabileo.verticalReaction2D()), 'the results stay').toBe(reaction);
  });

  test('a question about a draft that waits leaves that draft as it is', async ({ page }) => {
    const sent = await answerWith(page, [BEAM, LONGER, tool('create_beam', { span: 12, interpretation: 'A 12 m beam.' })]);
    await openAi(page);
    await applied(page, 'A simply supported 6 m beam with 10 kN/m');
    await drafted(page, 'Show me what a 9 m one would look like');
    expect(await span(page)).toBe(9);

    await ask(page, '/ask why that section?');
    await expect(chat(page)).toContainText('Ask only answers: nothing was built or changed.');
    expect(sent[2]!.tools).toEqual([]);
    expect(sent[2]!.last).toContain('why that section?');
    expect(sent[2]!.last).not.toContain('/ask');
    await expect(page.getByTestId('ai-apply')).toBeVisible();
    expect(await span(page), 'the draft is still the 9 m one').toBe(9);

    await page.getByTestId('ai-discard').click();
    await expect(page.getByTestId('ai-apply')).toHaveCount(0);
    expect(await span(page)).toBe(6);
  });

  test('leaving a draft that was changed by hand gives back the accepted model, and Undo brings the changes back', async ({ page }) => {
    await answerWith(page, [BEAM, LONGER]);
    await openAi(page);
    await applied(page, 'A simply supported 6 m beam with 10 kN/m');
    await drafted(page, 'Show me what a 9 m one would look like');
    const tip = await page.evaluate(() => window.__stabileo.nodeIds().find((id) => window.__stabileo.nodePosition(id)!.x === 9)!);
    await page.evaluate((id) => window.__stabileoActions.moveNode(id, 9.5, 0, 0), tip);
    expect(await span(page)).toBe(9.5);

    await page.getByTestId('ai-discard').click();
    await expect(page.getByTestId('ai-apply')).toHaveCount(0);
    expect(await span(page), 'the model accepted before the draft').toBe(6);
    await expect(chat(page)).toContainText('Draft discarded.');
    await expect(chat(page)).toContainText('The draft had changes made by hand, and they went with it.');

    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press('ControlOrMeta+z');
    expect(await span(page), 'the draft as it was changed').toBe(9.5);
  });

  test('a draft that waits is never what is saved: the file, the autosave and a reload keep the accepted model', async ({ page }) => {
    await answerWith(page, [BEAM, LONGER]);
    await openAi(page);
    await applied(page, 'A simply supported 6 m beam with 10 kN/m');
    await drafted(page, 'Show me what a 9 m one would look like');
    expect(await span(page)).toBe(9);
    expect(await savedSpan(page), 'the project as a file').toBe(6);
    await page.evaluate(() => window.__stabileoActions.autosaveNow());

    await page.reload();
    await page.waitForFunction(() => !!(window as { __stabileoActions?: unknown }).__stabileoActions, null, { timeout: 40_000 });
    const banner = page.getByTestId('autosave-prompt');
    if (await banner.isVisible({ timeout: 15_000 }).catch(() => false)) await banner.locator('button.restore').click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.nodeCount()), { timeout: 15_000 }).toBeGreaterThan(0);
    expect(await span(page), 'the model that comes back').toBe(6);
  });

  test('a draft applied is saved at once: the autosave holds it without waiting for its timer', async ({ page }) => {
    await answerWith(page, [BEAM]);
    await openAi(page);
    await drafted(page, 'A simply supported 6 m beam with 10 kN/m');
    await page.evaluate(() => window.__stabileoActions.autosaveNow());
    expect((await page.evaluate(() => window.__stabileo.autosaveStored())).fingerprint.nodes, 'while it waits, the empty project it was asked on').toBe(0);
    await apply(page);
    await expect.poll(async () => (await page.evaluate(() => window.__stabileo.autosaveStored())).fingerprint.nodes, { timeout: 15_000 }).toBe(2);
  });

  test('a change that reaches past the selection says so, and is asked again of the selection alone', async ({ page }) => {
    const frame = tool('create_multi_story_frame', { n_bays: 2, n_floors: 2, bay_width: 5, floor_height: 3, q_beam: -10, interpretation: 'A 2 by 2 frame.' });
    const sent = await answerWith(page, [frame, tool('change_section', { section: 'IPE 500', interpretation: 'IPE 500.' }), 'PLACEHOLDER']);
    await openAi(page);
    await applied(page, 'A frame of 2 bays and 2 storeys');
    const base = await project(page);
    const y = (id: number) => base.nodes.find(([n]) => n === id)![1].y;
    const chosen = base.elements.filter(([, e]) => y(e.nodeI) === y(e.nodeJ)).map(([id]) => id).slice(0, 2);
    const name = (p: typeof base, sectionId: number) => p.sections.find(([id]) => id === sectionId)![1].name;

    await page.evaluate((ids) => window.__stabileoActions.selectElements(ids), chosen);
    await ask(page, '/modify change the two selected beams to IPE 500');
    const beyond = page.getByTestId('ai-beyond-selection');
    await expect(beyond).toContainText('Also changes what you had not selected', { timeout: 40_000 });
    await expect(beyond).toContainText('Members');
    await expect(page.getByTestId('ai-apply'), 'a change past the selection is never applied by a plain Apply').toHaveCount(0);
    await expect(page.getByTestId('ai-apply-beyond')).toHaveText('Apply beyond the selection');
    await expect(page.getByTestId('ai-only-selection-apply')).toBeVisible();

    await page.unroute('https://api.anthropic.com/**');
    const again = await answerWith(page, [tool('change_section', { section: 'IPE 500', element_ids: chosen, interpretation: 'IPE 500 on the two selected beams.' })]);
    await page.getByTestId('ai-only-selection').click();
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 40_000 });
    expect(again[0]!.last).toContain(`members ${chosen.join(', ')}`);
    expect(again[0]!.tools.filter((n) => /^create_(?!system)/.test(n))).toEqual([]);
    await expect(page.getByTestId('ai-beyond-selection')).toHaveCount(0);
    await apply(page);

    const after = await project(page);
    const changed = after.elements.filter(([id, e]) => name(after, e.sectionId) !== name(base, base.elements.find(([b]) => b === id)![1].sectionId)).map(([id]) => id);
    expect(changed.sort()).toEqual([...chosen].sort());
    expect(sent.length).toBe(2);
  });

  test('a conversation kept in one project is taken up in another only after saying so', async ({ page }) => {
    const sent = await answerWith(page, [BEAM, words('Understood.')]);
    await openAi(page);
    await applied(page, 'A simply supported 6 m beam with 10 kN/m ZZ-PROJECT-A');
    await page.getByTestId('ai-menu').click();
    await page.getByTestId('ai-new-chat').click();
    await page.getByTestId('tab-switcher').click();
    await page.getByTestId('tab-switcher-new').click();
    if (!(await chat(page).isVisible())) await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-menu').click();
    await page.getByTestId('ai-chats').click();

    await expect(page.getByTestId('ai-chats-elsewhere')).toBeVisible();
    await expect(page.getByTestId('ai-chat-resume'), 'not offered as one of this project').toHaveCount(0);
    await page.getByTestId('ai-chat-other').first().click();
    await expect(page.getByTestId('ai-chat-other-confirm')).toContainText('what was said there goes to the AI with your next request');

    await page.getByTestId('ai-chats-back').click();
    await ask(page, 'Add 5 kN/m');
    await expect(chat(page)).toContainText('Understood.');
    expect(sent.at(-1)!.body, 'nothing of the other project was sent').not.toContain('ZZ-PROJECT-A');

    await page.getByTestId('ai-menu').click();
    await page.getByTestId('ai-chats').click();
    await page.getByTestId('ai-chat-other').first().click();
    await page.getByTestId('ai-chat-resume-here').click();
    await ask(page, 'And now?');
    await expect.poll(() => sent.at(-1)!.body.includes('ZZ-PROJECT-A'), { timeout: 15_000 }).toBe(true);
  });

  test('applying past the selection is a choice of its own, and then all of it changes', async ({ page }) => {
    const frame = tool('create_multi_story_frame', { n_bays: 2, n_floors: 2, bay_width: 5, floor_height: 3, q_beam: -10, interpretation: 'A 2 by 2 frame.' });
    await answerWith(page, [frame, tool('change_section', { section: 'IPE 500', interpretation: 'IPE 500.' })]);
    await openAi(page);
    await applied(page, 'A frame of 2 bays and 2 storeys');
    const base = await project(page);
    const y = (id: number) => base.nodes.find(([n]) => n === id)![1].y;
    const chosen = base.elements.filter(([, e]) => y(e.nodeI) === y(e.nodeJ)).map(([id]) => id).slice(0, 2);

    await page.evaluate((ids) => window.__stabileoActions.selectElements(ids), chosen);
    await ask(page, '/modify change the two selected beams to IPE 500');
    await expect(page.getByTestId('ai-apply-beyond')).toBeVisible({ timeout: 40_000 });
    await page.getByTestId('ai-apply-beyond').click();
    await expect(page.getByTestId('ai-apply-beyond')).toHaveCount(0, { timeout: 45_000 });

    const after = await project(page);
    const named = after.elements.map(([, e]) => after.sections.find(([id]) => id === e.sectionId)![1].name);
    expect(named.every((n) => n === 'IPE 500')).toBe(true);
    expect(named.length).toBe(base.elements.length);
  });

  test('another model opened in the same tab is another project: the conversation had on the first one is not this one\'s', async ({ page }) => {
    await answerWith(page, [BEAM]);
    await openAi(page);
    await applied(page, 'A simply supported 6 m beam with 10 kN/m ZZ-PROJECT-A');
    await page.getByTestId('ai-menu').click();
    await page.getByTestId('ai-new-chat').click();
    await page.getByTestId('ai-menu').click();
    await page.getByTestId('ai-chats').click();
    await expect(page.getByTestId('ai-chats-here'), 'while the tab holds the project it was had on').toBeVisible();
    await expect(page.getByTestId('ai-chat-resume')).toHaveCount(1);
    await page.getByTestId('ai-chats-back').click();

    await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
    await page.getByTestId('ai-menu').click();
    await page.getByTestId('ai-chats').click();
    await expect(page.getByTestId('ai-chats-elsewhere')).toBeVisible();
    await expect(page.getByTestId('ai-chat-resume'), 'not offered as one of this project').toHaveCount(0);
    await expect(page.getByTestId('ai-chat-other')).toHaveCount(1);
  });
});

