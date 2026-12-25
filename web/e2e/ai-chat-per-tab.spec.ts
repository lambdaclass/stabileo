import type { Page, Route } from '@playwright/test';
import { test, expect } from './fixtures';
import { BUILD_FEATURES } from './build-features';

const KEY = 'sk-ant-e2e-per-tab-0000';
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const SHED_REQUEST = 'Un galpón de 24 × 60 m en Córdoba, 7 m libres, con viento y sismo';

function cors(route: Route): Record<string, string> {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': route.request().headers()['access-control-request-headers'] ?? '*',
    'access-control-expose-headers': '*',
  };
}

function stream(block: Record<string, unknown>, delta: Record<string, unknown>, stop: string): string {
  const events = [
    { type: 'message_start', message: { id: 'msg_tab', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 900, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: block },
    { type: 'content_block_delta', index: 0, delta },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null, stop_details: null }, usage: { output_tokens: 500 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}
const tool = (name: string, input: unknown) => stream({ type: 'tool_use', id: 'toolu_tab', name, input: {} }, { type: 'input_json_delta', partial_json: JSON.stringify(input) }, 'tool_use');
const words = (text: string) => stream({ type: 'text', text: '' }, { type: 'text_delta', text }, 'end_turn');

const SITE = { place: 'Córdoba, Córdoba', wind_speed_m_s: 45, exposure: 'C', seismic_zone: 1, soil: 'SD' };
const BRIEF = { kind: 'shed', span_m: 24, length_m: 60, clear_height_m: 7, objective: 'weight', interpretation: 'Un galpón de 24 × 60 m.' };
const SHED = { span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 }, interpretation: 'A 12 m shed, three frames 5 m apart.' };

interface Sent { tools: string[]; system: string; body: string }

/** Answers the AI's requests in order, each once its gate, if it has one, is opened. */
async function answerWith(page: Page, answers: Array<{ body: string; gate?: Promise<void> }>): Promise<Sent[]> {
  const sent: Sent[] = [];
  await page.route('https://api.anthropic.com/**', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
    const body = route.request().postDataJSON() as { tools?: Array<{ name: string }>; system?: unknown };
    sent.push({ tools: (body.tools ?? []).map((t) => t.name), system: JSON.stringify(body.system), body: JSON.stringify(body) });
    const answer = answers[Math.min(sent.length, answers.length) - 1]!;
    await answer.gate;
    await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: answer.body }).catch(() => undefined);
  });
  return sent;
}

async function openAi(page: Page) {
  await page.getByTestId('ai-open').click();
  await page.getByTestId('ai-key-input').fill(KEY);
  await page.getByTestId('ai-key-save').click();
  await page.getByTestId('ai-live-toggle').uncheck();
}

async function ask(page: Page, text: string) {
  await page.locator('.chat-input').fill(text);
  await page.getByTestId('ai-send').click();
}

const chat = (page: Page) => page.getByTestId('ai-build');
const members = (page: Page) => page.evaluate(() => window.__stabileo.elementIds().length);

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

async function showAi(page: Page) {
  if (!(await chat(page).isVisible())) await page.getByTestId('ai-open').click();
  await expect(chat(page)).toBeVisible();
}

if (BUILD_FEATURES.aiKnowledge) test.describe('@smoke A phone set to «Español (Estados Unidos)»', () => {
  test.use({ ...PHONE, locale: 'es-US', timezoneId: 'America/Argentina/Buenos_Aires' });

  test('in Argentina, starts on CIRSOC and gets the studied options for a shed, which can be drafted', async ({ page }) => {
    await page.addInitScript(() => { localStorage.removeItem('stabileo-country'); localStorage.setItem('stabileo-start-card', 'off'); });
    await page.goto('/app/pro?e2e=1');
    const sent = await answerWith(page, [{ body: tool('knowledge_brief', { ...BRIEF, site: SITE }) }]);
    await openAi(page);
    await ask(page, SHED_REQUEST);
    await expect(page.getByTestId('ai-knowledge')).toBeVisible({ timeout: 20_000 });
    expect(sent[0]!.tools).toContain('knowledge_brief');
    await page.getByTestId('ai-knowledge-use').click();
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('ai-assumption-site')).toContainText('Córdoba');
    expect(await members(page)).toBeGreaterThan(100);
  });
});

if (BUILD_FEATURES.aiKnowledge) test.describe('@smoke A project under codes the library has no options for', () => {
  test.use({ appCountry: 'US' });

  test('the AI is not offered them, and a brief that comes anyway is built instead of refused', async ({ pro: page }) => {
    const sent = await answerWith(page, [{ body: tool('knowledge_brief', { ...BRIEF, site: SITE }) }]);
    await openAi(page);
    await ask(page, 'A 24 × 60 m shed, 7 m clear, with wind and earthquake');
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.tools).not.toContain('knowledge_brief');
    expect(sent[0]!.tools).toContain('create_shed');
    expect(sent[0]!.body).not.toContain('wind_speed_m_s');
    await expect(page.getByTestId('ai-status')).toContainText('ASCE');
    await expect(page.getByTestId('ai-assumption-lateral')).toContainText('not included');
    expect(await members(page)).toBeGreaterThan(100);
  });
});

for (const [where, use] of [['a computer', {}], ['a phone', PHONE]] as const) {
  test.describe(`@smoke The AI in each tab, on ${where}`, () => {
    test.use(use);

    test('a draft and its words stay in their tab; a new one starts empty, asks on its own and both are found again', async ({ pro: page }) => {
      const sent = await answerWith(page, [{ body: tool('create_shed', SHED) }, { body: words('About 50 cm deep.') }]);
      await openAi(page);
      await ask(page, 'A 12 m steel shed');
      await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
      const drafted = await members(page);
      expect(drafted).toBeGreaterThan(20);
      await page.locator('.chat-input').fill('half written');

      await newTab(page);
      await showAi(page);
      await expect(page.getByTestId('ai-apply')).toHaveCount(0);
      await expect(chat(page).locator('.chat-msg')).toHaveCount(0);
      await expect(page.locator('.chat-input')).toHaveValue('');
      expect(await members(page)).toBe(0);
      await ask(page, 'How deep is a 6 m beam?');
      await expect(chat(page)).toContainText('About 50 cm deep.', { timeout: 20_000 });
      expect(sent[1]!.body).not.toContain('A 12 m steel shed');

      await toTab(page, 0);
      await showAi(page);
      await expect(chat(page)).toContainText('A 12 m steel shed');
      await expect(chat(page)).not.toContainText('How deep');
      await expect(page.locator('.chat-input')).toHaveValue('half written');
      expect(await members(page)).toBe(drafted);
      await page.getByTestId('ai-discard').click();
      await expect(page.getByTestId('ai-apply')).toHaveCount(0);
      expect(await members(page)).toBe(0);

      await toTab(page, 1);
      await showAi(page);
      await expect(chat(page)).toContainText('About 50 cm deep.');
      await expect(chat(page)).not.toContainText('A 12 m steel shed');
    });

    test('an answer that comes while another tab is on screen is said there, touches nothing of it and is placed on returning', async ({ pro: page }) => {
      let open!: () => void;
      const gate = new Promise<void>((go) => { open = go; });
      await answerWith(page, [{ body: tool('create_shed', SHED), gate }]);
      await openAi(page);
      await ask(page, 'A 12 m steel shed');
      await expect(page.locator('.chat-msg.building')).toBeVisible();

      await newTab(page);
      await showAi(page);
      await expect(chat(page).locator('.chat-msg')).toHaveCount(0);
      open();
      await expect(page.getByText(/The AI answered in the tab/)).toBeVisible({ timeout: 20_000 });
      expect(await members(page)).toBe(0);
      await expect(page.getByTestId('ai-apply')).toHaveCount(0);

      await toTab(page, 0);
      await showAi(page);
      await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
      const drafted = await members(page);
      expect(drafted).toBeGreaterThan(20);
      await page.getByTestId('ai-apply').click();
      await expect(page.getByTestId('ai-apply')).toHaveCount(0, { timeout: 60_000 });
      await expect.poll(() => page.evaluate(() => window.__stabileo.hasAnalysisResults()), { timeout: 60_000 }).toBe(true);
      expect(await members(page)).toBe(drafted);
    });
  });
}

test.describe('@slow The AI in each tab, in the middle of its work', () => {
  test('a draft applied while the person goes to another tab is solved and reviewed on its own model', async ({ pro: page }) => {
    await answerWith(page, [{ body: tool('create_shed', SHED) }]);
    await openAi(page);
    await ask(page, 'A 12 m steel shed');
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
    const drafted = await members(page);
    await page.getByTestId('ai-apply').click();
    await newTab(page);
    await showAi(page);
    await expect(chat(page).locator('.chat-msg')).toHaveCount(0);
    await page.waitForTimeout(3_000);
    expect(await members(page)).toBe(0);
    expect(await page.evaluate(() => window.__stabileo.hasAnalysisResults()), 'results of the tab left').toBe(false);
    await toTab(page, 0);
    await showAi(page);
    await expect(page.getByTestId('ai-apply')).toHaveCount(0, { timeout: 60_000 });
    await expect(page.getByTestId('senior-lateral')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('senior-outdated')).toHaveCount(0);
    expect(await members(page)).toBe(drafted);
  });

  test('closing the tab of a request cuts it, and the next tab goes on as if nothing', async ({ pro: page }) => {
    await answerWith(page, [{ body: tool('create_shed', SHED), gate: new Promise(() => undefined) }, { body: words('Here.') }]);
    await openAi(page);
    await ask(page, 'A 12 m steel shed');
    await newTab(page);
    await showAi(page);
    await page.getByTestId('tab-switcher').click();
    await page.getByTestId('tab-switcher-row').first().getByTestId('tab-switcher-close').click();
    await page.getByTestId('ask-yes').click();
    await page.keyboard.press('Escape');
    await showAi(page);
    await ask(page, 'Are you there?');
    await expect(chat(page)).toContainText('Here.', { timeout: 20_000 });
    expect(await members(page)).toBe(0);
  });
});
