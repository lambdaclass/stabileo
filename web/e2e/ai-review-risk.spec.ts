import type { Route } from '@playwright/test';
import { test, expect } from './fixtures';

const KEY = 'sk-ant-e2e-review-risk-0000';
const API = /^https:\/\/api\.anthropic\.com\/|^http:\/\/(127\.0\.0\.1|localhost):4040\//;

function cors(route: Route): Record<string, string> {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': route.request().headers()['access-control-request-headers'] ?? '*',
    'access-control-expose-headers': '*',
  };
}

const sse = (events: object[]) => events.map((e) => `event: ${(e as { type: string }).type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
const start = (id: string) => ({ type: 'message_start', message: { id, type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 900, output_tokens: 1 } } });

function toolUse(name: string, input: unknown): string {
  return sse([
    start('msg_shed'),
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_shed', name, input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null, stop_details: null }, usage: { output_tokens: 500 } },
    { type: 'message_stop' },
  ]);
}

function text(body: string): string {
  return sse([
    start('msg_review'),
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: body } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null, stop_details: null }, usage: { output_tokens: 200 } },
    { type: 'message_stop' },
  ]);
}

// Columns far too light for the frame: the steel checks fail until they are corrected.
const SHED = {
  span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6,
  columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 },
  profiles: { column: 'IPE 80' },
  interpretation: 'A 12 m shed, three frames 5 m apart.',
};
const LOW = JSON.stringify({ findings: [], riskLevel: 'low', reviewOrder: ['Columns'], riskyAssumptions: [], summary: 'The frame reads as sound.' });

test.describe('@slow The AI\'s review under the steel checks', () => {
  test('the steel actions wait for the AI to answer; its low risk is raised once the steel checks fail, a cancelled correction changes nothing, a finished one leaves no failing member', async ({ pro: page }) => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    let reviews = 0;
    await page.route(API, async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
      const headers = { ...cors(route), 'content-type': 'text/event-stream' };
      if ((route.request().postData() ?? '').includes('Solver Run Artifact')) {
        reviews++;
        if (reviews === 1) await held;
        return route.fulfill({ status: 200, headers, body: text(LOW) });
      }
      return route.fulfill({ status: 200, headers, body: toolUse('create_shed', SHED) });
    });
    await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-key-input').fill(KEY);
    await page.getByTestId('ai-key-save').click();
    await page.getByTestId('ai-live-toggle').uncheck();
    await page.locator('.chat-input').fill('A 12 m steel shed, 10 m long, 6 m clear height.');
    await page.getByTestId('ai-send').click();
    await page.getByTestId('ai-apply').click({ timeout: 20_000 });
    await expect(page.getByTestId('ai-apply')).toHaveCount(0, { timeout: 30_000 });

    // The review on demand: the app's checks at once, the AI's reading held back. While it answers,
    // the steel actions wait for it: no check can change under an answer still on its way.
    await page.getByTestId('ai-review-now').click();
    const verify = page.getByTestId('senior-verify').last();
    await expect(verify).toBeVisible({ timeout: 60_000 });
    await expect(verify).toBeDisabled();
    release();
    const card = page.getByTestId('ai-review-card').last();
    const risk = card.locator('.risk');
    // Low as the AI said it, raised to medium while the profiles are unchecked: members that need review.
    await expect(risk).toHaveText('Medium risk', { timeout: 30_000 });
    await expect(card.getByTestId('ai-review-raised')).toContainText('Low risk');

    // The steel sheet read after the AI answered low: the columns fail, and the card raises its risk.
    await expect(verify).toBeEnabled({ timeout: 30_000 });
    await verify.click();
    const correct = page.getByTestId('senior-size').last();
    await expect(correct).toBeVisible({ timeout: 120_000 });
    await expect(risk).toHaveText('High risk', { timeout: 30_000 });

    const columns = async () => page.evaluate(() => {
      const p = JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { sections: Array<[number, { name: string }]> } };
      return p.snapshot.sections.map(([, s]) => s.name).sort().join('|');
    });
    const before = await columns();

    // A correction cancelled midway: no new profiles, no success, the correction offered again.
    await correct.click();
    await expect(page.getByTestId('senior-size-progress').last()).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('senior-steel-cancel').last().click();
    await expect(page.getByTestId('senior-size-progress')).toHaveCount(0, { timeout: 60_000 });
    await expect(page.getByTestId('senior-size').last()).toBeVisible();
    expect(await columns()).toBe(before);
    await expect(risk).toHaveText('High risk');

    // The correction run to its end: new profiles, and the review it adds has no failing member left.
    // The card above stays with the checks of the review it answered.
    await page.getByTestId('senior-size').last().click();
    await expect(page.getByTestId('senior-size-progress').last()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('senior-size-progress')).toHaveCount(0, { timeout: 300_000 });
    expect(await columns()).not.toBe(before);
    const last = page.getByTestId('ai-senior-review').last();
    await expect(last.locator('[data-testid^="senior-steel-"].s-fail')).toHaveCount(0, { timeout: 60_000 });
    await expect(last.getByTestId('senior-size')).toHaveCount(0);
    // What the corrected profiles still need is said by its reason: second-order moments to confirm, not
    // missing data; and the chat never says everything verifies while members are held.
    await expect(last.getByTestId('senior-steel-second-order')).toBeVisible();
    await expect(last.getByTestId('senior-steel-held')).toHaveCount(0);
    await expect(page.getByText(/not everything is verified/).last()).toBeVisible();
    await expect(page.getByText(/every profile passes/i)).toHaveCount(0);
    await expect(risk).toHaveText('High risk');
    expect(reviews).toBe(1);
  });
});
