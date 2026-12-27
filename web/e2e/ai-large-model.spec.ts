import type { Route } from '@playwright/test';
import { test, expect } from './fixtures';

const KEY = 'sk-ant-e2e-large-model-0000';
const API = /^https:\/\/api\.anthropic\.com\/|^http:\/\/(127\.0\.0\.1|localhost):4040\//;

function cors(route: Route): Record<string, string> {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': route.request().headers()['access-control-request-headers'] ?? '*',
    'access-control-expose-headers': '*',
  };
}

function toolUse(name: string, input: unknown): string {
  const events = [
    { type: 'message_start', message: { id: 'msg_big', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 900, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_big', name, input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null, stop_details: null }, usage: { output_tokens: 500 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

const REFERENCE = {
  span_m: 30, spans: 2, bay_m: 5, frames: 11, clear_height_m: 10, columns: { kind: 'lattice' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 2 },
  crane: { rail_height_m: 8, capacity_t: 15 }, site: { place: 'Buenos Aires', wind_speed_m_s: 45, exposure: 'C', enclosure: 'enclosed', seismic_zone: 0 },
  interpretation: 'Two 30 m spans, 50 m long, a 15 t crane in each.',
};
const SMALL = { span_m: 12, bay_m: 5, frames: 2, clear_height_m: 8, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 }, crane: { rail_height_m: 6.5, capacity_t: 10, wheel_load_kn: 80, trolley_t: 2 }, interpretation: 'A 12 m shed with a 10 t crane.' };

async function draft(page: import('@playwright/test').Page, input: unknown, answer?: 'ask-yes' | 'ask-no') {
  await page.route(API, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
    await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: toolUse('create_shed', input) });
  });
  await page.getByTestId('ai-open').click();
  await page.getByTestId('ai-key-input').fill(KEY);
  await page.getByTestId('ai-key-save').click();
  await page.getByTestId('ai-live-toggle').uncheck();
  await page.locator('.chat-input').fill('A shed with a crane.');
  await page.getByTestId('ai-send').click();
  await page.getByTestId('ai-apply').click({ timeout: 60_000 });
  if (answer) {
    await expect(page.getByTestId('ask-dialog')).toContainText(/experimental/i, { timeout: 60_000 });
    await page.getByTestId(answer).click();
  }
  await expect(page.getByTestId('ai-apply')).toHaveCount(0, { timeout: 400_000 });
}

test.describe.configure({ timeout: 600_000 });
test.describe('@slow A model too big to solve, and a crane solved as an experiment', () => {
  test('the reference shed is drawn and kept; PRO\'s Calculate says why it does not start, without offering to exhaust the tab', async ({ pro: page }) => {
    await draft(page, REFERENCE);
    const counts = await page.evaluate(() => {
      const p = JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { elements: unknown[]; loadCases: unknown[]; combinations: unknown[] } };
      return { elements: p.snapshot.elements.length, cases: p.snapshot.loadCases.length, combinations: p.snapshot.combinations.length };
    });
    expect(counts.elements).toBeGreaterThan(3000);
    expect(counts.combinations).toBe(5306);
    await expect(page.getByText(/5306 combinations/).first()).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-solve').click();
    const card = page.getByTestId('solve-progress');
    await expect(card).toHaveAttribute('data-phase', 'failed', { timeout: 30_000 });
    await expect(card).toContainText('5306');
    await expect(page.getByTestId('ask-dialog')).toHaveCount(0);
    // Nothing was taken away to make it fit.
    const after = await page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { combinations: unknown[] } }).snapshot.combinations.length);
    expect(after).toBe(5306);
  });

  test('a small crane shed is solved only once its experimental combination is accepted, from the chat or from PRO\'s Calculate', async ({ pro: page }) => {
    // Declined where the draft is applied: drawn and kept, not solved.
    await draft(page, SMALL, 'ask-no');
    await expect(page.getByTestId('solve-progress')).toHaveAttribute('data-phase', 'failed');
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-solve').click();
    const ask = page.getByTestId('ask-dialog');
    await expect(ask).toContainText(/experimental/i, { timeout: 30_000 });
    await page.getByTestId('ask-yes').click();
    await expect(page.getByTestId('solve-progress')).toHaveAttribute('data-phase', 'done', { timeout: 400_000 });
  });

  test('accepted where the draft is applied, the review says the crane combination is experimental', async ({ pro: page }) => {
    await draft(page, SMALL, 'ask-yes');
    await page.getByTestId('ai-review-now').click();
    await expect(page.getByTestId('senior-crane-combination')).toHaveCount(1, { timeout: 120_000 });
  });
});
