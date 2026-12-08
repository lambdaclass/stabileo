import type { Route } from '@playwright/test';
import { test, expect } from './fixtures';

const KEY = 'sk-ant-e2e-shed-site-0000';

function cors(route: Route): Record<string, string> {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': route.request().headers()['access-control-request-headers'] ?? '*',
    'access-control-expose-headers': '*',
  };
}

function toolUseStream(name: string, input: unknown): string {
  const events = [
    { type: 'message_start', message: { id: 'msg_shed', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 900, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_shed', name, input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null, stop_details: null }, usage: { output_tokens: 500 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

const SHED = {
  span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6,
  columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 },
  site: { place: 'Neuquén, Neuquén', wind_speed_m_s: 48, exposure: 'C', seismic_zone: 2, soil: 'SD' },
  interpretation: 'A 12 m shed in Neuquén, three frames 5 m apart.',
};

test.describe('@smoke A shed the AI loads where it stands', () => {
  test('the draft names the place, its wind and earthquake, and once applied the review says what lateral loads it carries', async ({ pro: page }) => {
    await page.route(/^https:\/\/api\.anthropic\.com\/|^http:\/\/(127\.0\.0\.1|localhost):4040\//, async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
      await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: toolUseStream('create_shed', SHED) });
    });
    await page.getByTestId('ai-open').click();
    await page.getByTestId('ai-key-input').fill(KEY);
    await page.getByTestId('ai-key-save').click();
    await page.getByTestId('ai-live-toggle').uncheck();

    await page.locator('.chat-input').fill('A 12 m steel shed in Neuquén, 10 m long, 6 m clear height.');
    await page.getByTestId('ai-send').click();
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('ai-assumption-site')).toContainText('Neuquén');
    await expect(page.getByTestId('ai-assumption-windSite')).toContainText('48');
    await expect(page.getByTestId('ai-assumption-seismic')).toContainText('2');

    await page.getByTestId('ai-apply').click();
    await expect(page.getByTestId('ai-apply')).toHaveCount(0, { timeout: 30_000 });
    const lateral = page.getByTestId('senior-lateral');
    await expect(lateral).toBeVisible({ timeout: 60_000 });
    await expect(lateral).toContainText('48 m/s');
    await expect(lateral).toContainText('V0');
    // What the generator recorded is what its dialog opens on.
    type Roles = Record<string, { adapterId: string | null; settings?: Record<string, unknown> }>;
    const roles = await page.evaluate(() => {
      const p = JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { regulations?: { roles: unknown } } };
      return p.snapshot.regulations?.roles;
    }) as Roles | undefined;
    expect(roles?.seismic?.adapterId).toBe('inpres103-2018');
    expect(roles?.wind?.settings?.basicSpeed).toBe(48);

    // The same review, without the AI, from the Review tab: for any solved model.
    await page.getByRole('button', { name: 'Review', exact: true }).click();
    await page.getByTestId('eng-review-run').click();
    const eng = page.getByTestId('eng-review');
    await expect(eng.getByTestId('senior-lateral')).toBeVisible({ timeout: 60_000 });
    await expect(eng.getByTestId('senior-lateral')).toContainText('48 m/s');
    await expect(eng.getByTestId('eng-review-run')).toHaveText('Review again');
  });
});
