import type { Route } from '@playwright/test';
import { test, expect, bootPro } from './fixtures';
import { test as plain } from '@playwright/test';

const KEY = 'sk-ant-e2e-steel-lifecycle-0000';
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


async function drafted(page: import('@playwright/test').Page, opts: { offline?: () => boolean } = {}) {
  let sends = 0;
  await page.route(API, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
    const headers = { ...cors(route), 'content-type': 'text/event-stream' };
    if ((route.request().postData() ?? '').includes('Solver Run Artifact')) return route.fulfill({ status: 200, headers, body: text(LOW) });
    sends++;
    if (opts.offline?.()) return route.abort('internetdisconnected');
    return route.fulfill({ status: 200, headers, body: toolUse('create_shed', SHED) });
  });
  await page.getByTestId('ai-open').click();
  await page.getByTestId('ai-key-input').fill(KEY);
  await page.getByTestId('ai-key-save').click();
  await page.getByTestId('ai-live-toggle').uncheck();
  return () => sends;
}
async function send(page: import('@playwright/test').Page) {
  await page.locator('.chat-input').fill('A 12 m steel shed, 10 m long, 6 m clear height.');
  await page.getByTestId('ai-send').click();
}
async function apply(page: import('@playwright/test').Page) {
  await page.getByTestId('ai-apply').click({ timeout: 30_000 });
  await expect(page.getByTestId('ai-apply')).toHaveCount(0, { timeout: 60_000 });
}
const sections = (page: import('@playwright/test').Page) => page.evaluate(() => {
  const p = JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { sections: Array<[number, { name: string }]> } };
  return p.snapshot.sections.map(([, s]) => s.name).sort().join('|');
});

test.describe('@slow The steel sheet\'s actions from the chat, interrupted and taken back', () => {
  test('8, 9, 12: a review ended midway says what it left unread and is offered again, relaunched it finishes; a full correction undone and redone', async ({ pro: page }) => {
    await drafted(page);
    await send(page);
    await apply(page);
    // 8. Ended midway: no verdicts on the steel, said so, and the review offered again.
    await page.getByTestId('ai-review-now').click();
    await expect(page.getByTestId('ai-flow-run')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('ai-flow-cancel').click();
    await expect(page.getByTestId('ai-flow-run')).toHaveCount(0, { timeout: 60_000 });
    await expect(page.getByTestId('senior-steel-unread')).toBeVisible();
    await expect(page.locator('[data-testid^="senior-steel-"].s-fail')).toHaveCount(0);
    // 9. Relaunched: it finishes and offers the correction of the failing columns.
    await page.getByTestId('ai-review-now').click();
    await expect(page.locator('[data-testid^="senior-steel-"].s-fail').first()).toBeVisible({ timeout: 120_000 });
    // 12. A full correction, undone and redone.
    const before = await sections(page);
    const reviews = await page.getByTestId('ai-senior-review').count();
    await page.getByTestId('ai-fix-review').click();
    await page.getByTestId('ai-scope-modify').click();
    await expect(page.getByTestId('ai-senior-review')).toHaveCount(reviews + 1, { timeout: 300_000 });
    await expect(page.getByTestId('ai-flow-run')).toHaveCount(0, { timeout: 120_000 });
    const corrected = await sections(page);
    expect(corrected).not.toBe(before);
    await page.getByTestId('tb-undo').click();
    await expect.poll(() => sections(page), { timeout: 30_000 }).toBe(before);
    await page.getByTestId('tb-redo').click();
    await expect.poll(() => sections(page), { timeout: 30_000 }).toBe(corrected);
  });

  test('31: a correction running when another project is opened stops there and writes nothing into either', async ({ pro: page }) => {
    await drafted(page);
    await send(page);
    await apply(page);
    await page.getByTestId('ai-review-now').click();
    await expect(page.getByTestId('ai-fix-review')).toBeVisible({ timeout: 120_000 });
    const before = await sections(page);
    await page.getByTestId('ai-fix-review').click();
    await page.getByTestId('ai-scope-modify').click();
    await expect(page.getByTestId('ai-flow-run')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('tab-switcher').click();
    await page.getByTestId('tab-switcher-new').click();
    await expect.poll(() => page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { nodes: unknown[] } }).snapshot.nodes.length), { timeout: 30_000 }).toBe(0);
    // The new project stays empty while the correction would have written profiles.
    await page.waitForTimeout(5_000);
    expect(await page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { elements: unknown[] } }).snapshot.elements.length)).toBe(0);
    // Back on the shed: its profiles are the ones it had, and the correction is offered again.
    await page.getByTestId('tab-switcher').click();
    await page.getByTestId('tab-switcher-tab').first().click();
    await expect.poll(() => sections(page), { timeout: 30_000 }).toBe(before);
  });

});

// The browser logs every request the network refuses: this test runs outside the fixture that fails on console errors, and checks page errors itself.
plain.describe('@slow The AI\'s answer when the connection drops', () => {
  plain('34: the connection lost says so after the client retries, keeps the model, and Try again on that message works once it is back', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(String(e)));
    await bootPro(page);
    let offline = true;
    const sends = await drafted(page, { offline: () => offline });
    await send(page);
    await expect(page.getByText(/Could not reach the AI provider\. Check your connection and try again\./)).toBeVisible({ timeout: 90_000 });
    expect(await page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { nodes: unknown[] } }).snapshot.nodes.length)).toBe(0);
    offline = false;
    const before = sends();
    await page.getByTestId('ai-retry').click();
    await expect(page.getByTestId('ai-retry')).toHaveCount(0);
    await expect(page.locator('.chat-msg.chat-user')).toHaveCount(1);
    await apply(page);
    expect(sends()).toBeGreaterThan(before);
    expect(await page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { nodes: unknown[] } }).snapshot.nodes.length)).toBeGreaterThan(0);
    expect(pageErrors).toEqual([]);
});
});
