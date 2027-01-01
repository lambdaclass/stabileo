import type { Route } from '@playwright/test';
import { test, expect } from './fixtures';
import { BUILD_FEATURES } from './build-features';

const KEY = 'sk-ant-e2e-knowledge-0000';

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
    { type: 'message_start', message: { id: 'msg_fix', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 900, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_fix', name, input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null, stop_details: null }, usage: { output_tokens: 500 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

function textStream(text: string): string {
  const events = [
    { type: 'message_start', message: { id: 'msg_text', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 900, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null, stop_details: null }, usage: { output_tokens: 40 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

/** Every text the request sends the model: system prompt and messages, flattened. */
function textOf(body: { system?: unknown; messages: Array<{ role: string; content: unknown }> }) {
  const flat = (c: unknown): string => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((b) => (b as { text?: string }).text ?? '').join('\n') : '');
  return { system: flat(body.system), messages: body.messages.map((m) => ({ role: m.role, text: flat(m.content) })) };
}

const BRIEF = { kind: 'truss', span_m: 12, spacing_m: 6, live_load: 0.5, dead_load: 0.35, objective: 'weight', interpretation: 'A 12 m roof truss, trusses 6 m apart.' };

async function openWithAnswers(page: import('@playwright/test').Page, answers: Array<() => string>) {
  const bodies: Array<ReturnType<typeof textOf>> = [];
  await page.route('https://api.anthropic.com/**', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
    bodies.push(textOf(route.request().postDataJSON()));
    await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: answers[Math.min(bodies.length, answers.length) - 1]!() });
  });
  await page.getByTestId('ai-open').click();
  await page.getByTestId('ai-key-input').fill(KEY);
  await page.getByTestId('ai-key-save').click();
  await page.getByTestId('ai-live-toggle').uncheck();
  await page.locator('.chat-input').fill('A steel roof truss of 12 m, trusses every 6 m.');
  await page.getByTestId('ai-send').click();
  return bodies;
}

if (BUILD_FEATURES.aiKnowledge) test.describe('@slow Stabileo AI answers a truss from its accumulated knowledge', () => {

  test('the brief shows what was studied and the ways to go on; the accumulated knowledge drafts the lightest typology', async ({ pro: page }) => {
    await openWithAnswers(page, [() => toolUseStream('knowledge_brief', BRIEF)]);
    await expect(page.getByTestId('ai-knowledge-notice')).toContainText('We have studied solutions for similar structures', { timeout: 20_000 });
    await expect(page.getByTestId('ai-knowledge-studied')).toContainText('span/depth');
    for (const c of ['use', 'compare', 'optimize', 'explore', 'plain']) await expect(page.getByTestId(`ai-knowledge-${c}`)).toBeVisible();
    await expect(page.getByTestId('ai-knowledge-hypothesis')).toContainText('welded all around the perimeter');
    await expect(page.getByTestId('ai-knowledge-builds')).toContainText(/The first button builds: (Pratt|Howe|Warren with posts) L\/[\d.]+, [\d.]+ m deep, \d+ panels, .* kg\/m² of steel, unverified/);
    await page.getByTestId('ai-knowledge-use').click();
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('ai-knowledge-chosen')).toContainText('Use the accumulated knowledge');
    const chords = await page.evaluate(() => {
      const p = JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { sections: Array<[number, { name: string }]> } };
      return p.snapshot.sections.map(([, s]) => s.name).filter((n) => n.startsWith('CF SHS'));
    });
    expect(chords.length).toBeGreaterThan(0);
  });

  test('at 36 m the lightest studied, a Warren with posts, is what the first button promises, and that is what is drafted, applied, solved, saved and opened again', async ({ pro: page }) => {
    await openWithAnswers(page, [() => toolUseStream('knowledge_brief', { ...BRIEF, span_m: 36, live_load: 2, interpretation: 'A 36 m roof truss, trusses 6 m apart.' })]);
    await expect(page.getByTestId('ai-knowledge-studied')).toContainText('Warren with posts', { timeout: 20_000 });
    await expect(page.getByTestId('ai-knowledge-readonly')).toHaveCount(0);
    const promised = (await page.getByTestId('ai-knowledge-builds').textContent())!.match(/builds: Warren with posts L\/[\d.]+, ([\d.]+) m deep, (\d+) panels, (\S+)\. /)!;
    expect(promised).not.toBeNull();
    const [depth, panels, steel] = [Number(promised[1]), Number(promised[2]), promised[3]!];
    const built = () => page.evaluate(() => {
      const { snapshot: s } = JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { nodes: Array<[number, { x: number; z?: number }]>; elements: Array<[number, { nodeI: number; nodeJ: number; materialId: number }]>; materials: Array<[number, { name: string }]> } };
      const at = new Map(s.nodes), z = s.nodes.map(([, n]) => n.z ?? 0), top = Math.max(...z), low = Math.min(...z);
      const ends = s.elements.map(([, e]) => [at.get(e.nodeI)!, at.get(e.nodeJ)!] as const);
      const used = new Set(s.elements.map(([, e]) => e.materialId));
      return {
        span: Math.max(...s.nodes.map(([, n]) => n.x)) - Math.min(...s.nodes.map(([, n]) => n.x)), depth: top - low,
        posts: ends.filter(([a, b]) => Math.abs(a.x - b.x) < 1e-6).length,
        diagonals: ends.filter(([a, b]) => Math.abs(a.x - b.x) > 1e-6 && Math.abs((a.z ?? 0) - (b.z ?? 0)) > 1e-6).length,
        steels: s.materials.filter(([id]) => used.has(id)).map(([, m]) => m.name),
      };
    });
    await page.getByTestId('ai-knowledge-use').click();
    await page.getByTestId('ai-apply').click({ timeout: 20_000 });
    await expect.poll(async () => (await built()).posts, { timeout: 20_000 }).toBe(panels + 1);
    const applied = await built();
    expect(applied.span).toBeCloseTo(36, 3);
    expect(applied.depth).toBeCloseTo(depth, 2);
    expect(applied.diagonals).toBe(panels);
    expect(applied.steels.join(' ')).toContain(steel);
    await expect.poll(() => page.evaluate(() => window.__stabileo.hasAnalysisResults()), { timeout: 45_000 }).toBe(true);
    const reactions = () => page.evaluate(() => window.__stabileo.caseReactions().map((c) => Math.round(c.fz * 100) / 100));
    const first = await reactions();
    expect(first.some((fz) => Math.abs(fz - 2 * 36 * 6) < 0.5), `vertical reactions by case: ${first.join(', ')}`).toBe(true);
    const saved = await page.evaluate(() => window.__stabileo.serializeProject());
    expect(await page.evaluate((json) => window.__stabileoActions.loadProject(JSON.parse(json)), saved)).toBe(true);
    expect(await built()).toEqual(applied);
    expect(await page.evaluate(() => window.__stabileoActions.solve())).toMatchObject({ ok: true });
    expect(await reactions()).toEqual(first);
  });

  test('comparing typologies asks first, then builds, sizes with the steel sheet and ranks them, the winner verified whole, another objective ranks them again without the AI, and the AI gets the numbers to explain', async ({ pro: page }) => {
    const bodies = await openWithAnswers(page, [() => toolUseStream('knowledge_brief', BRIEF), () => textStream('The first option is the lightest.')]);
    await page.getByTestId('ai-knowledge-compare').click({ timeout: 20_000 });
    await expect(page.getByTestId('ai-knowledge-confirm')).toContainText('Builds, sizes and weighs');
    await page.getByTestId('ai-knowledge-confirm-yes').click();
    await expect(page.getByTestId('ai-compare-row-2')).toBeVisible({ timeout: 180_000 });
    await expect(page.getByTestId('ai-compare-take-0')).toBeEnabled({ timeout: 180_000 });
    await expect(page.getByTestId('ai-compare-hypothesis').filter({ hasText: 'U = 1' })).toHaveCount(1);
    const best = page.getByTestId('ai-compare').locator('tr.best');
    await expect(best).toHaveCount(1);
    await expect(page.locator('[data-testid^="ai-compare-pending-"]')).toHaveCount(0);
    const cells = (k: number) => page.getByTestId(`ai-compare-row-${k}`).locator('td').allTextContents();
    const weights = await Promise.all([0, 1, 2].map(async (k) => Number((await cells(k))[2])));
    expect(weights.every((w) => w > 0), `weights read: ${weights.join(', ')}`).toBe(true);
    const lightest = Math.min(...weights);
    expect(Number((await best.locator('td').allTextContents())[2])).toBe(lightest);
    await page.getByTestId('ai-compare-rank').selectOption('joints');
    const joints = await Promise.all([0, 1, 2].map(async (k) => Number(await page.getByTestId(`ai-compare-count-${k}`).textContent())));
    expect(Number(await best.locator('[data-testid^="ai-compare-count-"]').textContent())).toBe(Math.min(...joints));
    expect(bodies, 'ranked on this device').toHaveLength(1);
    await page.locator('.chat-input').fill('Which one would you take?');
    await page.getByTestId('ai-send').click();
    await expect.poll(() => bodies.length, { timeout: 20_000 }).toBe(2);
    const sent = bodies[1]!.messages.map((m) => m.text).join('\n');
    expect(sent).toContain('Options built, sized and checked with the steel sheet (CIRSOC 301-2018), and ranked by weight:');
    expect(sent).toMatch(/worst ratio 0\.\d+/);
    expect(sent).not.toMatch(/steel members the sheet could not verify/);
    expect(sent).toContain('[Ranked again by joints: ');
    expect(sent).toMatch(/1\. .*: [\d.]+ t, .*\d+ profiles, \d+ joints/);
    expect(sent.match(/^\d\. /gm)).toHaveLength(3);
    expect(sent).toContain('Hypothesis: tube members welded all around the perimeter at their ends, U = 1');
  });

  test('a solid-web portal is compared as it stands and with stays, says that they are not in the model and claims no saving while the second order is to confirm, never recommends them, and the one taken keeps them as an assumption when it is opened again', async ({ pro: page }) => {
    test.setTimeout(300_000);
    const shed = { kind: 'shed', span_m: 16, length_m: 12, clear_height_m: 6, spacing_m: 6, live_load: 0.5, dead_load: 0.25, objective: 'weight', interpretation: 'A 16 m shed.' };
    const bodies = await openWithAnswers(page, [() => toolUseStream('knowledge_brief', shed)]);
    await page.getByTestId('ai-knowledge-compare').click({ timeout: 20_000 });
    await page.getByTestId('ai-knowledge-confirm-yes').click();
    await expect(page.getByTestId('ai-compare-take-0')).toBeEnabled({ timeout: 240_000 });
    await expect(page.getByTestId('ai-compare-hypothesis').filter({ hasText: 'The stays are not in the model' })).toHaveCount(1);
    await expect(page.getByTestId('ai-compare-hypothesis').filter({ hasText: 'With stays the portal goes from' })).toHaveCount(0);
    await expect(page.getByTestId('ai-compare').locator('tr.best')).toHaveCount(0);
    await expect(page.locator('[data-testid^="ai-compare-row-"]').filter({ hasText: 'Solid-web portal' })).toHaveCount(2);
    const portal = page.locator('[data-testid^="ai-compare-row-"]').filter({ hasText: 'Solid-web portal with stays' });
    await expect(portal).toHaveCount(1);
    await expect(portal).not.toHaveClass(/best/);
    await expect(portal.locator('[data-testid^="ai-compare-pending-"]')).toHaveCount(1);
    await portal.locator('[data-testid^="ai-compare-take-"]').click();
    const held = () => page.evaluate(() => {
      const { snapshot: s } = JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { elements: Array<[number, { bracing?: { bottom?: unknown } }]>; provenance?: { assumptions: string[] } } };
      return { stays: s.elements.filter(([, e]) => e.bracing?.bottom === 'stays').length, assumed: s.provenance?.assumptions ?? [] };
    });
    await expect.poll(async () => (await held()).stays, { timeout: 30_000 }).toBeGreaterThan(0);
    const applied = await held();
    expect(applied.assumed).toEqual(expect.arrayContaining(['generator.assume.rafterStays', 'knowledge.tubeJoints']));
    const saved = await page.evaluate(() => window.__stabileo.serializeProject());
    expect(await page.evaluate((json) => window.__stabileoActions.loadProject(JSON.parse(json)), saved)).toBe(true);
    expect(await held()).toEqual(applied);
    expect(bodies).toHaveLength(1);
  });
});
