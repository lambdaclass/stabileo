import type { Page } from '@playwright/test';
import { answerWith, apply, ask, openAi, tool } from './ai-chat';
import { test, expect } from './fixtures';

/**
 * A new beam from the message to its first solve, with the provider's answers written by the test
 * and the real engine. The reactions are read support by support with the largest moment: 10 kN
 * on a 6 m beam sums 10 kN wherever it stands.
 */

const reactions = (page: Page) => page.evaluate(() => window.__stabileo.supportReactions2D());
const largestMoment = (page: Page) => page.evaluate(() => window.__stabileo.freshMaxMoment());
const weightOn = (page: Page) => page.evaluate(() => window.__stabileo.selfWeightOn());
/** What a reload would bring back: the accepted project, as the autosave writes it. */
const savedWeight = (page: Page) => page.evaluate(() => (JSON.parse(window.__stabileo.savedProject()) as { includeSelfWeight: boolean }).includeSelfWeight);
const members = (page: Page) => page.evaluate(() => window.__stabileo.elementIds().length);
const drafted = (page: Page) => expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 40_000 });
const check = (page: Page) => page.getByTestId('ai-draft-check');
const weightRow = (page: Page) => page.getByTestId('ai-assumption-selfWeight');
const loadLine = (page: Page) => page.getByTestId('ai-load-check');
const loadSaid = (page: Page) => loadLine(page).locator('.chat-text');

async function near(page: Page, up: number[], moment: number, digits = 3) {
  const got = (await reactions(page))!;
  expect(got).toHaveLength(up.length);
  up.forEach((v, k) => expect(got[k]).toBeCloseTo(v, 3));
  expect(await largestMoment(page)).toBeCloseTo(moment, digits);
}

const MIDSPAN = 'A simply supported beam of 6 m with a 10 kN point load at midspan, without self-weight';
const ON_SUPPORT = 'Point loads on a support that takes them whole: 1. They go straight into the support and stress no member. If they were meant within the span, correct their position.';

test.describe('@smoke A point load on a new beam stands where it was put', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/app/basic?e2e=1');
  });

  test('asked at midspan and answered on the right end: the draft says where the load is and that the support takes it, before it is applied', async ({ page }) => {
    await answerWith(page, [tool('create_beam', { span: 6, p_tip: -10, interpretation: 'A 6 m beam with 10 kN at midspan.' })]);
    await openAi(page);
    await ask(page, MIDSPAN);
    await drafted(page);
    await expect(page.locator('.change-summary')).toHaveText('Beam 6 m, P = -10 kN at the right end');
    await expect(check(page)).toContainText(ON_SUPPORT);
    await apply(page);
    await near(page, [0, 10], 0);
    await expect(loadSaid(page), 'the sum is the load told, wherever it stands').toHaveText('Interpreted load: 10 kN downward. The reactions solved carry it.');
  });

  test('asked at midspan and answered at midspan: 5 kN at each support and 15 kN·m, and nothing to warn of', async ({ page }) => {
    const sent = await answerWith(page, [tool('create_beam', { span: 6, p_mid: -10, self_weight: false, interpretation: 'A 6 m beam with 10 kN at midspan.' })]);
    await openAi(page);
    await ask(page, MIDSPAN);
    await drafted(page);
    await expect(page.locator('.change-summary')).toHaveText('Beam 6 m, P = -10 kN at midspan, without self-weight');
    await expect(check(page)).not.toContainText('on a support');
    await apply(page);
    await near(page, [5, 5], 15);
    await expect(loadSaid(page)).toHaveText('Interpreted load: 10 kN downward. The reactions solved carry it.');
    const tools = JSON.parse(sent[0]!.body) as { tools: Array<{ name: string; input_schema: { properties: Record<string, unknown> } }> };
    expect(Object.keys(tools.tools.find((t) => t.name === 'create_beam')!.input_schema.properties)).toEqual(expect.arrayContaining(['p_tip', 'p_mid', 'p', 'p_at', 'self_weight']));
  });

  test('a load with no place is refused, the assistant asks where, and the place answered is the place built', async ({ page }) => {
    const sent = await answerWith(page, [
      tool('create_beam', { span: 6, p: -10, interpretation: 'A 6 m beam with 10 kN.' }),
      tool('ask_before_building', { questions: [{ question: 'Where does the 10 kN load act?', options: ['At midspan', 'At 1.5 m from the left end'], recommended: 0 }], interpretation: 'I need the place of the load.' }),
      tool('create_beam', { span: 6, p: -10, p_at: 1.5, interpretation: 'A 6 m beam with 10 kN at 1.5 m.' }),
    ]);
    await openAi(page);
    await ask(page, 'A simply supported beam of 6 m with a 10 kN point load');
    await expect(page.getByTestId('ai-ask-card')).toBeVisible({ timeout: 40_000 });
    expect(sent, 'the refused call went back once, with why').toHaveLength(2);
    expect(sent[1]!.body).toContain('p needs p_at, the distance from the left end where it acts');
    expect(sent[1]!.body).toContain('ask them where instead of choosing a place');
    expect(await members(page), 'nothing was built on a guess').toBe(0);

    await page.getByTestId('ai-ask-option-0-1').check();
    await page.getByTestId('ai-ask-build').click();
    await drafted(page);
    await expect(page.locator('.change-summary')).toHaveText('Beam 6 m, P = -10 kN at 1.5 m from the left end');
    await apply(page);
    await near(page, [7.5, 2.5], 11.25);
  });

  test('a place off the beam is refused twice and nothing is built', async ({ page }) => {
    const sent = await answerWith(page, [tool('create_beam', { span: 6, p: -10, p_at: 7, interpretation: 'A 6 m beam with 10 kN at 7 m.' })]);
    await openAi(page);
    await ask(page, 'A simply supported beam of 6 m with a 10 kN point load at 7 m from the left end');
    await expect(page.getByTestId('ai-status').last()).toContainText('p_at must lie between 0 and 6 m, got 7: the load would be off the member', { timeout: 40_000 });
    expect(sent).toHaveLength(2);
    expect(await members(page)).toBe(0);
    await expect(page.getByTestId('ai-apply')).toHaveCount(0);
  });

  test('an upward load is told upward, never as a negative load downward', async ({ page }) => {
    await answerWith(page, [tool('create_beam', { span: 6, q: 10, interpretation: 'A 6 m beam with 10 kN/m of uplift.' })]);
    await openAi(page);
    await ask(page, 'A simply supported beam of 6 m with 10 kN/m of uplift');
    await drafted(page);
    await apply(page);
    await near(page, [-30, -30], 45);
    await expect(loadSaid(page)).toHaveText('Interpreted load: 60 kN upward. The reactions solved carry it.');
    await expect(loadLine(page)).toHaveAttribute('role', 'status');
  });
});

test.describe("@smoke The members' own weight of a new beam, from the tool to the first solve", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/app/basic?e2e=1');
  });

  test('asked for: the draft says so, a reload meanwhile would not keep it, applying counts it once, and the line tells it apart', async ({ page }) => {
    await answerWith(page, [tool('create_beam', { span: 6, q: -10, self_weight: true, interpretation: 'A 6 m beam with 10 kN/m and its own weight.' })]);
    await openAi(page);
    expect(await weightOn(page), 'a new Basic project leaves it out').toBe(false);
    await ask(page, 'A simply supported beam of 6 m with 10 kN/m and self-weight');
    await drafted(page);
    await expect(page.locator('.change-summary')).toHaveText('Beam 6 m, q = -10 kN/m, with self-weight');
    await expect(weightRow(page)).toContainText('counted in the calculation');
    await expect(weightRow(page)).toContainText('chosen by the AI');
    expect(await weightOn(page)).toBe(true);
    expect(await savedWeight(page), 'the draft is not the project yet').toBe(false);

    await apply(page);
    await near(page, [31.267, 31.267], 46.9, 2);
    await expect(loadSaid(page)).toHaveText("Interpreted load: 60 kN downward. The reactions solved carry it. The calculation also counts the members' own weight, 2.53 kN, which no tool is told and this comparison leaves out.");
    expect(await savedWeight(page)).toBe(true);

    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => members(page)).toBe(0);
    expect(await weightOn(page), 'the setting is the project\'s, outside the undo history, as when ticked by hand').toBe(true);
  });

  test('asked for and then discarded: the project is as it was, and a tab opened meanwhile starts as the project was', async ({ page }) => {
    await answerWith(page, [tool('create_beam', { span: 6, q: -10, self_weight: true, interpretation: 'A 6 m beam with 10 kN/m and its own weight.' })]);
    await openAi(page);
    await ask(page, 'A simply supported beam of 6 m with 10 kN/m and self-weight');
    await drafted(page);
    expect(await weightOn(page)).toBe(true);

    await page.getByTestId('tab-switcher').click();
    await page.getByTestId('tab-switcher-new').click();
    await expect(page.getByTestId('tab-switcher-panel')).toHaveCount(0);
    expect(await weightOn(page), 'a new project does not inherit what a draft turned on').toBe(false);
    await page.getByTestId('tab-switcher').click();
    await page.getByTestId('tab-switcher-tab').nth(0).click();
    await expect(page.getByTestId('tab-switcher-panel')).toHaveCount(0);
    if (!(await page.getByTestId('ai-build').isVisible())) await page.getByTestId('ai-open').click();

    await page.getByTestId('ai-discard').click();
    await expect(page.getByTestId('ai-apply')).toHaveCount(0);
    expect(await weightOn(page)).toBe(false);
    expect(await savedWeight(page)).toBe(false);
    expect(await members(page)).toBe(0);
  });

  test('not said: the project keeps its setting, the draft says which, and the calculation follows it', async ({ page }) => {
    await answerWith(page, [tool('create_beam', { span: 6, q: -10, interpretation: 'A 6 m beam with 10 kN/m.' })]);
    await openAi(page);
    await ask(page, 'A simply supported beam of 6 m with 10 kN/m');
    await drafted(page);
    await expect(weightRow(page)).toContainText('left out of the calculation, as the project was set');
    await expect(weightRow(page)).toContainText("Stabileo's rule");
    expect(await weightOn(page)).toBe(false);
    await apply(page);
    await near(page, [30, 30], 45);
    await expect(loadSaid(page)).toHaveText('Interpreted load: 60 kN downward. The reactions solved carry it.');
  });

  test('not said, in a project that counts it: it stays counted, and the draft and the line say so', async ({ page }) => {
    await answerWith(page, [tool('create_beam', { span: 6, q: -10, interpretation: 'A 6 m beam with 10 kN/m.' })]);
    await openAi(page);
    await page.evaluate(() => window.__stabileo.setSelfWeight(true));
    await ask(page, 'A simply supported beam of 6 m with 10 kN/m');
    await drafted(page);
    await expect(weightRow(page)).toContainText('counted in the calculation, as the project was set');
    await apply(page);
    await near(page, [31.267, 31.267], 46.9, 2);
    await expect(loadSaid(page)).toContainText("also counts the members' own weight, 2.53 kN");
  });

  test('asked to leave it out in a project that counts it: left out while the draft waits and after applying, back on if discarded', async ({ page }) => {
    await answerWith(page, [tool('create_beam', { span: 6, q: -10, self_weight: false, interpretation: 'A 6 m beam with 10 kN/m, without its own weight.' })]);
    await openAi(page);
    await page.evaluate(() => window.__stabileo.setSelfWeight(true));
    await ask(page, 'A simply supported beam of 6 m with 10 kN/m, without self-weight');
    await drafted(page);
    await expect(weightRow(page)).toContainText('left out of the calculation');
    await expect(weightRow(page)).toContainText('chosen by the AI');
    expect(await weightOn(page)).toBe(false);
    expect(await savedWeight(page)).toBe(true);
    await page.getByTestId('ai-discard').click();
    await expect(page.getByTestId('ai-apply')).toHaveCount(0);
    expect(await weightOn(page)).toBe(true);

    await ask(page, 'A simply supported beam of 6 m with 10 kN/m, without self-weight');
    await drafted(page);
    await apply(page);
    await near(page, [30, 30], 45);
    expect(await weightOn(page)).toBe(false);
    await expect(loadSaid(page)).toHaveText('Interpreted load: 60 kN downward. The reactions solved carry it.');
  });

  test('changed by hand while the draft waits: the draft follows the project, and nothing says the weight was counted', async ({ page }) => {
    await answerWith(page, [tool('create_beam', { span: 6, q: -10, self_weight: true, interpretation: 'A 6 m beam with 10 kN/m and its own weight.' })]);
    await openAi(page);
    await ask(page, 'A simply supported beam of 6 m with 10 kN/m and self-weight');
    await drafted(page);
    await expect(weightRow(page)).toContainText('counted in the calculation');
    await page.evaluate(() => window.__stabileo.setSelfWeight(false));
    await expect(weightRow(page)).toContainText('left out of the calculation, as the project was set');
    await expect(weightRow(page)).toContainText("Stabileo's rule");
    await apply(page);
    await near(page, [30, 30], 45);
    await expect(loadSaid(page)).toHaveText('Interpreted load: 60 kN downward. The reactions solved carry it.');
  });
});
