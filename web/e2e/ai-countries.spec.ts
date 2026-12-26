import type { Page, Route } from '@playwright/test';
import { test, expect } from './fixtures';
import { BUILD_FEATURES } from './build-features';

const KEY = 'sk-ant-e2e-countries-0000';
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const API = /^https:\/\/api\.anthropic\.com\/|^http:\/\/(127\.0\.0\.1|localhost):4040\//;

const PLACES = [
  {
    who: 'the United States', locale: 'en-US', timezoneId: 'America/Denver', asked: 'A 12 × 15 m steel shed in Salt Lake City, 5 m clear, with wind, snow and earthquake',
    site: { place: 'Salt Lake City, Utah', wind_speed_m_s: 46, exposure: 'C', altitude_m: 1288, ground_snow_kn_m2: 1.9, sds_g: 1, sd1_g: 0.6, s1_g: 0.55, tl_s: 8, soil: 'D' },
    basis: /ASCE\/SEI 7.*AISC 360/s, reads: ['wind_speed_m_s', 'sds_g'], rows: { windSite: /ASCE.*46/s, snowSite: /ASCE/, seismicSite: /ASCE/ }, roles: { wind: /^asce7/, snow: /^asce7/, seismic: /^asce7/ },
  },
  {
    who: 'Germany', locale: 'de-DE', timezoneId: 'Europe/Berlin', asked: 'Eine Stahlhalle 12 × 15 m in Aachen, 5 m lichte Höhe, mit Wind, Schnee und Erdbeben',
    site: { place: 'Aachen', wind_speed_m_s: 25, terrain: 'II', altitude_m: 173, ground_snow_kn_m2: 0.85, ground_acceleration_g: 0.08, soil: 'B' },
    basis: /EN 1990.*EN 1993/s, reads: ['terrain', 'ground_acceleration_g'], rows: { windSite: /1991-1-4.*25/s, snowSite: /1991-1-3/, seismicSite: /1998/ }, roles: { wind: /^en1991/, snow: /^en1991/, seismic: /^en1998/ },
  },
  {
    who: 'Brazil', locale: 'pt-BR', timezoneId: 'America/Fortaleza', asked: 'Um galpão metálico de 12 × 15 m em Fortaleza, 5 m livres, com vento e sismo',
    site: { place: 'Fortaleza, Ceará', wind_speed_m_s: 30, terrain: 'II', ground_acceleration_g: 0.05, soil: 'D' },
    basis: /NBR 8681.*NBR 8800/s, reads: ['terrain', 'ground_acceleration_g'], rows: { windSite: /6123.*30/s, seismicSite: /15421/ }, roles: { wind: /^nbr6123/, seismic: /^nbr15421/ },
  },
] as const;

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
    { type: 'message_start', message: { id: 'msg_place', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 900, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_place', name, input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null, stop_details: null }, usage: { output_tokens: 500 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

/** PRO as someone there opens it for the first time: nothing says the country but the browser's language and clock. */
async function askFrom(page: Page, place: (typeof PLACES)[number], answer: string): Promise<string[]> {
  const sent: string[] = [];
  await page.addInitScript(() => { localStorage.removeItem('stabileo-country'); localStorage.setItem('stabileo-start-card', 'off'); });
  await page.route(API, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
    sent.push(JSON.stringify(route.request().postDataJSON()));
    await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: answer });
  });
  await page.goto('/app/pro?e2e=1');
  await page.getByTestId('ai-open').click();
  await page.getByTestId('ai-key-input').fill(KEY);
  await page.getByTestId('ai-key-save').click();
  await page.getByTestId('ai-live-toggle').uncheck();
  await page.locator('.chat-input').fill(place.asked);
  await page.getByTestId('ai-send').click();
  return sent;
}

async function readsItsCodes(page: Page, place: (typeof PLACES)[number], sent: string[]) {
  await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 30_000 });
  expect(sent).toHaveLength(1);
  for (const param of place.reads) expect(sent[0]).toContain(param);
  expect(sent[0]).not.toMatch(/INPRES|CIRSOC 10[24]/);
  await expect(page.getByTestId('ai-assumption-site')).toContainText(place.site.place.split(',')[0]!);
  for (const [key, text] of Object.entries(place.rows)) await expect(page.getByTestId(`ai-assumption-${key}`)).toContainText(text);
  for (const row of await page.locator('[data-testid^="ai-assumption-"]').allTextContents()) expect(row).not.toMatch(/CIRSOC|INPRES|IRAM/);
}

const BRIEF = { kind: 'shed', span_m: 12, length_m: 15, clear_height_m: 5, objective: 'weight', interpretation: 'A 12 × 15 m shed.' };
const SHED = { span_m: 12, bay_m: 5, frames: 3, clear_height_m: 5, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 0.8 }, interpretation: 'A 12 m shed, three frames 5 m apart.' };

for (const place of PLACES) for (const [where, use] of [['a computer', {}], ['a phone', PHONE]] as const) {
  if (BUILD_FEATURES.aiKnowledge) test.describe(`@smoke Stabileo AI from ${place.who}, on ${where}`, () => {
    test.use({ ...use, locale: place.locale, timezoneId: place.timezoneId });

    test('proposes studied options for a shed and drafts one with the wind, snow and earthquake of the codes there', async ({ page }) => {
      const sent = await askFrom(page, place, toolUse('knowledge_brief', { ...BRIEF, site: place.site }));
      await expect(page.getByTestId('ai-knowledge')).toBeVisible({ timeout: 30_000 });
      await expect(page.getByTestId('ai-knowledge')).toContainText(place.basis);
      await page.getByTestId('ai-knowledge-use').click();
      await readsItsCodes(page, place, sent);
      expect(await page.evaluate(() => window.__stabileo.elementIds().length)).toBeGreaterThan(100);
    });
  });
}

for (const place of PLACES) test.describe(`@slow Stabileo AI from ${place.who}, to the end`, () => {
  test.use({ locale: place.locale, timezoneId: place.timezoneId });

  test('the shed drafted is applied, solved and reviewed under the codes there', async ({ page }) => {
    test.setTimeout(180_000);
    const sent = await askFrom(page, place, toolUse('create_shed', { ...SHED, site: place.site }));
    await readsItsCodes(page, place, sent);
    await page.getByTestId('ai-apply').click();
    await expect(page.getByTestId('ai-apply').or(page.getByTestId('ai-flow-run'))).toHaveCount(0, { timeout: 90_000 });
    expect(await page.evaluate(() => window.__stabileo.hasAnalysisResults())).toBe(true);
    await page.getByTestId('ai-review-now').click();
    const lateral = page.getByTestId('senior-lateral');
    await expect(lateral).toHaveCount(1, { timeout: 60_000 });
    await expect(lateral).toContainText(`${place.site.wind_speed_m_s} m/s`);
    await expect(lateral).toContainText('V0');
    const roles = await page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { regulations?: { roles: Record<string, { adapterId: string | null }> } } }).snapshot.regulations?.roles);
    for (const [role, id] of Object.entries(place.roles)) expect(roles?.[role]?.adapterId, role).toMatch(id);
  });
});
