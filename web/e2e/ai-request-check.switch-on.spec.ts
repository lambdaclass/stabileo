import type { Page } from '@playwright/test';
import { answerWith, apply, ask, chat, openAi, tool } from './ai-chat';
import { BUILD_FEATURES } from './build-features';
import { test, expect } from './fixtures';

const ON = BUILD_FEATURES.aiRequestCheck;

const BEAM = 'Simply supported beam of 6 m with a uniform load of 10 kN/m';
const beam = (q: number) => tool('create_beam', { span: 6, q, interpretation: 'A 6 m beam.' });

const check = (page: Page) => page.getByTestId('ai-request-check');
const row = (page: Page, key: string) => check(page).locator(`[data-testid="ai-request-row"][data-row="${key}"]`);

async function drafted(page: Page, text: string, answers: string[]) {
  const sent = await answerWith(page, answers);
  await openAi(page);
  await ask(page, text);
  await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 40_000 });
  return sent;
}

async function newTab(page: Page) {
  await page.getByTestId('tab-switcher').click();
  await page.getByTestId('tab-switcher-new').click();
  await expect(page.getByTestId('tab-switcher-panel')).toHaveCount(0);
}

async function toTab(page: Page, index: number) {
  await page.getByTestId('tab-switcher').click();
  await page.getByTestId('tab-switcher-tab').nth(index).click();
  await expect(page.getByTestId('tab-switcher-panel')).toHaveCount(0);
}

if (ON) {
  test.describe('@smoke What the message says, against the model its answer drafted', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/app/basic?e2e=1');
    });

    test('a draft that holds what the message says: said before Apply, with what was not written shown as the draft’s own', async ({ page }) => {
      const sent = await drafted(page, BEAM, [beam(-10)]);

      await expect(check(page)).toHaveAttribute('data-state', 'same');
      await expect(check(page)).toContainText('The draft holds what your message says');
      await expect(row(page, 'supports')).toHaveAttribute('data-state', 'same');
      await expect(row(page, 'length')).toContainText('6 m');
      await expect(row(page, 'line')).toHaveAttribute('data-state', 'same');
      await expect(row(page, 'line')).toContainText('10 kN/m downward (direction not written: taken downward)');
      await expect(row(page, 'selfWeight')).toHaveAttribute('data-state', 'assumed');
      await expect(row(page, 'selfWeight')).toContainText('Not in your message');
      await expect(row(page, 'selfWeight')).toContainText('not included');
      await expect(page.getByTestId('ai-request-show')).toHaveCount(0);
      const scope = page.getByTestId('ai-request-scope');
      await scope.locator('summary').click();
      await expect(scope).toContainText('The section and the material were not compared');

      await apply(page);
      await expect(page.getByTestId('ai-request-applied')).toHaveText(/The model applied holds what your message says: Supports: simply supported; Span: 6 m; Distributed load: 10 kN\/m downward\./);
      await expect(page.getByTestId('ai-request-applied')).toHaveClass(/tone-info/);
      await expect(page.getByTestId('ai-load-check'), 'the equilibrium line is its own').toHaveText(/Interpreted load: 60 kN downward\. The reactions solved carry it\./);
      await expect(check(page), 'the card is of the draft, and the draft is applied').toHaveCount(0);
      expect(await page.evaluate(() => window.__stabileo.verticalReaction2D())).toBeCloseTo(60, 6);
      expect(sent, 'no request is made for it').toHaveLength(1);
    });

    test('10 kN/m asked and 1 kN/m drafted: the draft shows the difference and where to change it, and applying it is not said as a match', async ({ page }) => {
      const sent = await drafted(page, BEAM, [beam(-1)]);

      await expect(check(page)).toHaveAttribute('data-state', 'differs');
      await expect(check(page)).toContainText('The draft differs from your message');
      await expect(page.getByTestId('ai-request-source')).toHaveText('The tool was given values other than those in your message.');
      const line = row(page, 'line');
      await expect(line).toHaveAttribute('data-state', 'differs');
      await expect(line.locator('.rc-from')).toHaveText('10 kN/m');
      await expect(line.locator('.rc-drafted')).toHaveText('1 kN/m downward');
      await expect(row(page, 'length')).toHaveAttribute('data-state', 'same');
      await expect(page.getByTestId('ai-request-show')).toHaveCount(1);
      await page.getByTestId('ai-request-show').click();
      expect((await page.evaluate(() => window.__stabileo.selectionByKind())).loads, 'the load to change is selected in the model').toHaveLength(1);
      await expect(check(page), 'selecting it changes nothing').toHaveAttribute('data-state', 'differs');

      await apply(page);
      const applied = page.getByTestId('ai-request-applied');
      await expect(applied).toHaveText(/The model applied differs from your message: Distributed load: 1 kN\/m downward \(your message: 10 kN\/m downward\)\./);
      await expect(applied).toHaveClass(/tone-warning/);
      await expect(chat(page).locator('.chat-status.tone-success'), 'nothing is said as a success').toHaveCount(0);
      await expect(page.getByTestId('ai-load-check'), 'the reactions carry what the tool was told, and that line says only that').toHaveText(/Interpreted load: 6 kN downward/);
      expect(await page.evaluate(() => window.__stabileo.verticalReaction2D()), 'the model is the draft, unchanged').toBeCloseTo(6, 6);
      expect(sent).toHaveLength(1);
    });

    test('a point load asked at midspan and put on the support: same resultant, another place', async ({ page }) => {
      await drafted(page, 'Simply supported beam, 6 m span, 50 kN point load at midspan', [tool('create_beam', { span: 6, p_tip: -50, interpretation: 'A 6 m beam.' })]);
      await expect(check(page)).toHaveAttribute('data-state', 'differs');
      await expect(row(page, 'point').locator('.rc-drafted')).toHaveText('50 kN downward 6 m from the left end (on a support)');
      await apply(page);
      await expect(page.getByTestId('ai-load-check'), 'the reactions do carry 50 kN').toHaveText(/Interpreted load: 50 kN downward/);
      await expect(page.getByTestId('ai-request-applied')).toHaveClass(/tone-warning/);
    });

    test('a request in three sentences, its supports told in other words and its load over the whole span, is read and compared', async ({ page }) => {
      await drafted(page, 'New beam on two simple supports. Span 6 m. Apply 10 kN/m downward over the full span.', [beam(-10)]);
      await expect(check(page)).toHaveAttribute('data-state', 'same');
      await expect(row(page, 'supports')).toHaveAttribute('data-state', 'same');
      await expect(row(page, 'supports')).toContainText('on two simple supports');
      await expect(row(page, 'line')).toHaveAttribute('data-state', 'same');
      await expect(row(page, 'line')).toContainText('10 kN/m downward');
      await expect(row(page, 'line')).not.toContainText('direction not written');
      await apply(page);
      await expect(page.getByTestId('ai-request-applied')).toHaveClass(/tone-info/);
      expect(await page.evaluate(() => window.__stabileo.verticalReaction2D())).toBeCloseTo(60, 6);
    });

    test('a sense said once for two loads is that of both: a draft that turns the tip load upward differs, and applying it is not said as a match', async ({ page }) => {
      await drafted(page, 'A 3 m cantilever. Apply downward 2 kN/m and 5 kN at the tip.', [tool('create_cantilever', { length: 3, q: -2, p_tip: 5, interpretation: 'A 3 m cantilever.' })]);
      await expect(check(page)).toHaveAttribute('data-state', 'differs');
      await expect(row(page, 'line')).toHaveAttribute('data-state', 'same');
      await expect(row(page, 'point')).toHaveAttribute('data-state', 'differs');
      await expect(row(page, 'point').locator('.rc-drafted')).toContainText('5 kN upward');
      await apply(page);
      await expect(page.getByTestId('ai-request-applied')).toHaveClass(/tone-warning/);
      expect(await page.evaluate(() => window.__stabileo.verticalReaction2D()), '6 kN down and 5 kN up').toBeCloseTo(1, 6);
    });

    test('a point load asked at the middle of a cantilever is outside what is read: nothing is compared', async ({ page }) => {
      await drafted(page, 'A 3 m cantilever with 5 kN down at midspan', [tool('create_cantilever', { length: 3, p_tip: -5, interpretation: 'A 3 m cantilever.' })]);
      await expect(check(page)).toHaveCount(0);
      await apply(page);
      await expect(page.getByTestId('ai-request-applied')).toHaveCount(0);
    });

    test('a cantilever asked fixed on the right is not the one the tools draw: nothing is compared', async ({ page }) => {
      await drafted(page, 'Cantilever of 3 m, fixed at the right end, with 2 kN/m downward', [tool('create_cantilever', { length: 3, q: -2, interpretation: 'A 3 m cantilever.' })]);
      await expect(check(page)).toHaveCount(0);
    });

    test('a message that is not a complete request is not compared, and the chat goes on as it does', async ({ page }) => {
      await drafted(page, 'A 6 m beam with 10 kN/m on its left half', [beam(-10)]);
      await expect(check(page)).toHaveCount(0);
      await apply(page);
      await expect(page.getByTestId('ai-request-applied')).toHaveCount(0);
      await expect(chat(page).locator('.chat-status.tone-success')).toHaveCount(1);
      await expect(page.getByTestId('ai-load-check')).toHaveText(/Interpreted load: 60 kN downward/);
    });

    test('millimetres, newtons and the symbols L and q are read to the numbers the draft holds', async ({ page }) => {
      await drafted(page, 'Simply supported beam, L = 4800 mm, q = 6000 N/m acting downwards', [tool('create_beam', { span: 4.8, q: -6, interpretation: 'A 4.8 m beam.' })]);
      await expect(check(page)).toHaveAttribute('data-state', 'same');
      await expect(row(page, 'length')).toHaveAttribute('data-state', 'same');
      await expect(row(page, 'length')).toContainText('4.8 m');
      await expect(row(page, 'line')).toHaveAttribute('data-state', 'same');
      await expect(row(page, 'line')).toContainText('6 kN/m downward');
      await expect(row(page, 'line')).not.toContainText('direction not written');
    });

    test('a beam said to be cantilevered with a tip load, drafted as a beam on two supports: the difference is shown', async ({ page }) => {
      await drafted(page, 'A 3 m beam, cantilevered, with a 5 kN downward tip load', [tool('create_beam', { span: 3, p_tip: -5, interpretation: 'A 3 m beam.' })]);
      await expect(check(page)).toHaveAttribute('data-state', 'differs');
      await expect(row(page, 'supports')).toHaveAttribute('data-state', 'differs');
      await expect(row(page, 'length')).toHaveAttribute('data-state', 'same');
      await apply(page);
      await expect(page.getByTestId('ai-request-applied')).toHaveClass(/tone-warning/);
    });

    test('self-weight left out in other words is read as left out, beside a sense said once for two loads', async ({ page }) => {
      await drafted(page, 'Ignore self weight. A 3 m cantilever. Apply downward 2 kN/m and 5 kN at the tip.', [tool('create_cantilever', { length: 3, q: -2, p_tip: -5, interpretation: 'A 3 m cantilever.' })]);
      await expect(check(page)).toHaveAttribute('data-state', 'same');
      await expect(row(page, 'selfWeight')).toHaveAttribute('data-state', 'same');
      await expect(row(page, 'line')).not.toContainText('direction not written');
      await expect(row(page, 'point')).toHaveAttribute('data-state', 'same');
      await expect(row(page, 'point')).not.toContainText('direction not written');
    });

    test('a value given as the weight itself is not a load to add: nothing is compared', async ({ page }) => {
      await drafted(page, 'Simply supported beam of 6 m with self-weight: 2 kN/m downward', [beam(-2)]);
      await expect(check(page)).toHaveCount(0);
      await apply(page);
      await expect(page.getByTestId('ai-request-applied')).toHaveCount(0);
    });

    test('"the central beam" does not place its load at midspan: nothing is compared', async ({ page }) => {
      await drafted(page, 'Central simply supported beam of 6 m with 10 kN downward', [tool('create_beam', { span: 6, p_tip: -10, interpretation: 'A 6 m beam.' })]);
      await expect(check(page)).toHaveCount(0);
    });

    test('a draft changed by hand loses its comparison, and nothing is said of the message once it is applied', async ({ page }) => {
      await drafted(page, BEAM, [beam(-1)]);
      await expect(check(page)).toHaveAttribute('data-state', 'differs');
      const right = await page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { nodes: Array<[number, { x: number }]> } }).snapshot.nodes.find(([, n]) => n.x === 6)![0]);
      await page.evaluate((id) => window.__stabileoActions.moveNode(id, 7, 0, 0), right);
      await expect(check(page)).toHaveCount(0);
      await apply(page);
      await expect(page.getByTestId('ai-request-applied')).toHaveCount(0);
    });

    test('switching self-weight on after the draft drops the comparison, which was made without it', async ({ page }) => {
      await drafted(page, BEAM, [beam(-10)]);
      await expect(check(page)).toHaveAttribute('data-state', 'same');
      await page.getByTestId('rb-cmd-load').click();
      await page.locator('.combos-fold > summary').click();
      await page.getByTestId('selfweight-toggle').check();
      await expect(check(page)).toHaveCount(0);
    });

    test('leaving the tab drops the comparison, and coming back does not bring it', async ({ page }) => {
      await drafted(page, BEAM, [beam(-1)]);
      await expect(check(page)).toHaveAttribute('data-state', 'differs');
      await newTab(page);
      await toTab(page, 0);
      await expect(page.getByTestId('ai-apply')).toBeVisible();
      await expect(check(page)).toHaveCount(0);
      await apply(page);
      await expect(page.getByTestId('ai-request-applied')).toHaveCount(0);
    });

    test('a correction replaces the draft: the comparison goes with it and the corrected draft has none', async ({ page }) => {
      await drafted(page, BEAM, [beam(-1), beam(-10)]);
      await expect(check(page)).toHaveAttribute('data-state', 'differs');
      await ask(page, 'The load is 10 kN/m');
      await expect(chat(page).locator('.fate-replaced')).toHaveCount(1, { timeout: 40_000 });
      await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 40_000 });
      await expect(check(page), 'a correction is not a complete request of its own').toHaveCount(0);
      await apply(page);
      await expect(page.getByTestId('ai-request-applied')).toHaveCount(0);
      expect(await page.evaluate(() => window.__stabileo.verticalReaction2D())).toBeCloseTo(60, 6);
    });
  });
} else {
  test.describe('@smoke The message is not compared with the draft where that is switched off', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/app/basic?e2e=1');
    });

    test('with the comparison off, the draft and what is said once it is applied are what they were', async ({ page }) => {
      await drafted(page, BEAM, [beam(-1)]);
      await expect(check(page)).toHaveCount(0);
      await apply(page);
      await expect(page.getByTestId('ai-request-applied')).toHaveCount(0);
      await expect(chat(page).locator('.chat-status.tone-success')).toHaveCount(1);
      await expect(page.getByTestId('ai-load-check')).toHaveText(/Interpreted load: 6 kN downward\. The reactions solved carry it\./);
    });
  });
}
