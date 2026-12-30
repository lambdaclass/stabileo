import type { Page } from '@playwright/test';
import { answerWith, apply, ask, openAi, tool, words } from './ai-chat';
import { test, expect } from './fixtures';

/**
 * What the assistant reads and is told, with the real engine and the answers written by the
 * test: each figure says which results it is of, the step-by-step topics open one after
 * another, and Escape stops a request after the focus has left the panel.
 */
const BEAM = tool('create_beam', { span: 6, q: -10, interpretation: 'A 6 m beam.' });
const steps = (command: string) => tool('use_app', { interpretation: 'Opening it.', steps: [{ command }], then: 'say it is open' });

async function drafted(page: Page, text: string) {
  await ask(page, text);
  await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 40_000 });
  await apply(page);
}

test.describe('@smoke What the assistant reads and is told', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/app/basic?e2e=1');
  });

  test('the figures sent with a question say which results they are of, and the chat shows it with a way back', async ({ page }) => {
    const sent = await answerWith(page, [BEAM, words('The reaction is 60 kN.')]);
    await openAi(page);
    await drafted(page, 'A 6 m beam with 10 kN/m');

    await ask(page, 'What is the total reaction?');
    await expect(page.getByText('The reaction is 60 kN.')).toBeVisible({ timeout: 40_000 });
    expect(sent).toHaveLength(2);
    expect(sent[1]!.body).toMatch(/These figures are of load case \\".+\\"\. Model revision \d+\./);
    expect(sent[1]!.body).toContain('total vertical 60 kN');

    const read = page.getByTestId('ai-read-from');
    await expect(read).toHaveCount(1);
    await expect(read).toContainText(/Read from load case .+ · model revision \d+/);
    await expect(page.getByTestId('ai-read-show')).toBeVisible();
    await expect(page.getByTestId('ai-read-older')).toHaveCount(0);
  });

  test('the step-by-step topics open one after another, each told to the model in words', async ({ page }) => {
    const sent = await answerWith(page, [
      steps('stepsStiffness'), words('Open.'),
      steps('stepsFrames'), words('Open again.'),
      steps('stepsTrusses'), words('And again.'),
    ]);
    await openAi(page);
    await ask(page, 'Open the stiffness method step by step');
    await expect(page.getByText('Open.', { exact: true })).toBeVisible({ timeout: 40_000 });
    await ask(page, 'Now frames');
    await expect(page.getByText('Open again.', { exact: true })).toBeVisible({ timeout: 40_000 });
    await ask(page, 'Now trusses');
    await expect(page.getByText('And again.', { exact: true })).toBeVisible({ timeout: 40_000 });

    expect(sent).toHaveLength(6);
    for (const [k, command] of [[1, 'stepsStiffness'], [3, 'stepsFrames'], [5, 'stepsTrusses']] as const) {
      expect(sent[k]!.last, command).toContain(command);
      expect(sent[k]!.last, command).not.toMatch(/FAILED|did not open/);
    }
    expect(sent[0]!.body).toContain('open the stiffness method step by step');
    expect(sent[0]!.body).not.toMatch(/steps\.group\./);
  });

  test('Escape stops a request after Enter has sent it and the focus has left the panel', async ({ page }) => {
    let release: () => void = () => {};
    const held = new Promise<void>((done) => { release = done; });
    let requests = 0;
    await page.route('https://api.anthropic.com/**', async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' } });
      requests++;
      await held;
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/event-stream' }, body: BEAM }).catch(() => {});
    });
    await openAi(page);
    const input = page.locator('.chat-input');
    await input.fill('A 6 m beam with 10 kN/m');
    await input.press('Enter');
    await expect.poll(() => requests, { timeout: 15_000 }).toBe(1);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

    await page.keyboard.press('Escape');
    await expect(page.getByTestId('ai-status').last()).toContainText(/cancel/i, { timeout: 10_000 });
    release();
    await page.waitForTimeout(800);
    await expect(page.getByTestId('ai-apply')).toHaveCount(0);
    expect(await page.evaluate(() => window.__stabileo.nodeCount())).toBe(0);
  });

  test('Escape after pressing on the canvas is the canvas\'s: the request goes on', async ({ page }) => {
    let release: () => void = () => {};
    const held = new Promise<void>((done) => { release = done; });
    let requests = 0;
    await page.route('https://api.anthropic.com/**', async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
      requests++;
      await held;
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/event-stream' }, body: BEAM }).catch(() => {});
    });
    await openAi(page);
    const input = page.locator('.chat-input');
    await input.fill('A 6 m beam with 10 kN/m');
    await input.press('Enter');
    await expect.poll(() => requests, { timeout: 15_000 }).toBe(1);

    const canvas = (await page.locator('canvas').first().boundingBox())!;
    await page.mouse.click(canvas.x + canvas.width * 0.3, canvas.y + canvas.height * 0.5);
    await page.keyboard.press('Escape');
    release();
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 40_000 });
    await expect(page.getByTestId('ai-status').filter({ hasText: /cancel/i })).toHaveCount(0);
  });

  test('the chat is a log a screen reader follows', async ({ page }) => {
    await answerWith(page, [words('Hello.')]);
    await openAi(page);
    const log = page.getByTestId('ai-chat-log');
    await expect(log).toHaveAttribute('role', 'log');
    await expect(log).toHaveAttribute('aria-live', 'polite');
  });
});
