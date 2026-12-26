/**
 * A stair the AI drafts as loads on the beam at its head, through what a person does: Apply, then
 * the Building panel's stair to change its live load and to delete it, each step solved on the
 * browser's workers and read case by case. The house: a 6 × 5 m floor at 7 kN/m² (210 kN live) on
 * a ring of beams with one across at y = 1; the stair from (3, 4.9) on the ground to (3, 1), its
 * 3.9 m span putting 7 × 3.9 / 2 = 13.65 kN live and g·S/2 = 13.53 kN dead on that beam over its
 * 1 m width (25 kN/m³, waist 0.15 m, 17 risers of 0.176 m).
 */
import type { Page, Route } from '@playwright/test';
import { test, expect, ribbonCmd } from './fixtures';

const KEY = 'sk-ant-e2e-stair-0000';
const FLOOR = 7 * 30, HEAD_L = 7 * 3.9 / 2, HEAD_D = 13.53;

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
    { type: 'message_start', message: { id: 'msg_stair', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 3000, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_stair', name, input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null, stop_details: null }, usage: { output_tokens: 700 } },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

const RING: Array<[number, number]> = [[0, 0], [6, 0], [6, 1], [6, 5], [0, 5], [0, 1]];
const HOUSE = {
  levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3 }],
  columns: RING.map((at) => ({ at, b: 0.3, h: 0.3, from: 'PB', to: 'P1' })),
  beams: [...RING.map((from, k) => ({ level: 'P1', from, to: RING[(k + 1) % RING.length], b: 0.2, h: 0.5 })), { level: 'P1', from: [0, 1], to: [6, 1], b: 0.2, h: 0.5 }],
  slabs: [{ level: 'P1', outline: [[0, 0], [6, 0], [6, 5], [0, 5]], thickness: 0.15 }],
  stairs: [{ path: [[3, 4.9], [3, 1]], width: 1, bottom: 'PB', top: 'P1', plates: false }],
  dead_load: 0, live_load: 7,
  interpretation: 'Una planta con su escalera como cargas sobre la viga de llegada.',
};

type Case = { caseId: number; type: string; fz: number; x: number; y: number };
const cases = (page: Page) => page.evaluate(() => (window.__stabileo as unknown as { caseReactions(): Case[] }).caseReactions());
const review = (page: Page) => page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()).snapshot.groups.filter(([, g]: [number, { data?: { kind?: string } }]) => g.data?.kind === 'stair').length as number);

/** Solved with the Solve command, as a person does; the dead and live cases' vertical reactions. */
async function solved(page: Page): Promise<{ D: number; L: number; yL: number }> {
  const before = await page.evaluate(() => window.__stabileo.solveCount());
  await page.getByTestId('pr-stage-analyse').click();
  await page.getByTestId('pr-cmd-solve').click();
  await expect.poll(() => page.evaluate(() => window.__stabileo.solveCount()), { timeout: 240_000 }).toBeGreaterThan(before);
  await expect.poll(() => page.evaluate(() => window.__stabileo.hasAnalysisResults()), { timeout: 240_000 }).toBe(true);
  const all = await cases(page);
  const D = all.find((c) => c.type === 'D')!, L = all.find((c) => c.type === 'L')!;
  return { D: D.fz, L: L.fz, yL: L.y };
}

async function applyHouse(page: Page) {
  await page.route('https://api.anthropic.com/**', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(route) });
    await route.fulfill({ status: 200, headers: { ...cors(route), 'content-type': 'text/event-stream' }, body: toolUseStream('create_building_on_plan', HOUSE) });
  });
  await page.getByTestId('ai-open').click();
  await page.getByTestId('ai-key-input').fill(KEY);
  await page.getByTestId('ai-key-save').click();
  await page.locator('.chat-input').fill('Una planta de 6 × 5 m con su escalera.');
  await page.getByTestId('ai-send').click();
  await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 20_000 });
}

async function openStair(page: Page) {
  await page.getByTestId('pr-stage-model').click();
  await ribbonCmd(page, 'building');
  await page.getByTestId('building-tab-stairs').click();
  if (!(await page.getByTestId('stair-live-E1').isVisible())) await page.getByTestId('stair-open-E1').click();
}

async function setLive(page: Page, q: number) {
  await openStair(page);
  await page.getByTestId('stair-live-E1').fill(String(q));
  await page.getByTestId('stair-live-E1').press('Enter');
  await page.getByTestId('stair-apply-E1').click();
  await expect.poll(() => page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()).snapshot.groups.find(([, g]: [number, { data?: { kind?: string } }]) => g.data?.kind === 'stair')?.[1].data.circulation.asLoads.live)).toBe(q);
}

test.describe('a stair as loads on the beam at its head, from the AI\'s draft to its deletion', () => {
  test.setTimeout(900_000);
  test('Apply, solve, change its live load 7 → 0 → 7, delete it: each solve on the workers carries what the stair puts, no more, and the file opened again too', async ({ pro: page }) => {
    await applyHouse(page);
    await page.getByTestId('ai-apply').click();
    await expect(page.getByTestId('ai-status').last()).toHaveClass(/tone-success/, { timeout: 240_000 });
    const first = await solved(page);
    expect(first.L).toBeCloseTo(FLOOR + HEAD_L, 3);
    expect(first.yL, 'the head\'s load acts on the beam at y = 1').toBeCloseTo((FLOOR * 2.5 + HEAD_L * 1) / (FLOOR + HEAD_L), 3);

    await setLive(page, 0);
    const zero = await solved(page);
    expect(zero.L).toBeCloseTo(FLOOR, 3);
    expect(zero.D, 'the dead case does not move with the live load').toBeCloseTo(first.D, 3);

    await setLive(page, 7);
    const again = await solved(page);
    expect(again.L).toBeCloseTo(FLOOR + HEAD_L, 3);
    expect(again.D).toBeCloseTo(first.D, 3);

    await openStair(page);
    await page.getByTestId('stair-delete-E1').click();
    await expect.poll(() => review(page)).toBe(0);
    const gone = await solved(page);
    expect(gone.L, 'deleted: the floor alone, none of its loads left on the cut beam').toBeCloseTo(FLOOR, 3);
    expect(first.D - gone.D, 'and its dead load, g·S/2 over its width, taken off with it').toBeCloseTo(HEAD_D, 1);

    const file = JSON.parse(await page.evaluate(() => window.__stabileo.serializeProject()));
    expect(await page.evaluate((f) => window.__stabileoActions.loadProject(f), file)).toBe(true);
    const reopened = await solved(page);
    expect(reopened.L).toBeCloseTo(FLOOR, 3);
    expect(reopened.D).toBeCloseTo(gone.D, 3);
    const dir = process.env.STAIR_EVIDENCE_DIR;
    if (dir) await page.screenshot({ path: `${dir}/stair-deleted-reopened.png` });
  });

  test('with meshing before the analysis off: the solve stops, «Mesh pending» and a new solve carry the stair; its head\'s beam taken off, the review says so and offers to place its loads again', async ({ pro: page }) => {
    // Meshing before the analysis off, as a person leaves it in the solve's settings (kept across sessions).
    await page.evaluate(() => localStorage.setItem('stabileo-mesh-before-analysis', '0'));
    await page.reload();
    await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 60_000 });
    await expect.poll(() => page.evaluate(() => window.__stabileo.solverReady()), { timeout: 60_000 }).toBe(true);
    await applyHouse(page);
    await page.getByTestId('ai-apply').click();
    await expect(page.getByTestId('ai-status').last()).toHaveClass(/tone-warning/, { timeout: 240_000 });
    expect(await page.evaluate(() => window.__stabileo.hasAnalysisResults()), 'the slab not meshed, the solve stops').toBe(false);

    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-cmd-shells').click();
    await page.getByTestId('plate-list-mesh-pending').click();
    await page.getByTestId('plate-mesh-apply').click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.plates().every((p) => p.status === 'current')), { timeout: 30_000 }).toBe(true);
    const meshed = await solved(page);
    expect(meshed.L).toBeCloseTo(FLOOR + HEAD_L, 3);

    // The beam the stair's head rests on, deleted from the Building panel's list: what the stair put on it goes with it.
    const beam = await page.evaluate(() => {
      const s = JSON.parse(window.__stabileo.serializeProject()).snapshot as { loads: Array<{ data: { generatedBy?: string; elementId?: number } }>; groups: Array<[number, { name: string; data?: { kind?: string }; members: { elements?: number[] } }]> };
      const on = new Set(s.loads.filter((l) => l.data.generatedBy?.endsWith(':1')).map((l) => l.data.elementId!));
      return s.groups.find(([, g]) => g.data?.kind === 'beam' && (g.members.elements ?? []).some((e) => on.has(e)))?.[1].name ?? null;
    });
    expect(beam).not.toBeNull();
    await page.getByTestId('pr-stage-model').click();
    await ribbonCmd(page, 'building');
    await page.getByTestId('building-tab-beams').click();
    await page.getByTestId(`beam-delete-${beam}`).click();
    await page.getByTestId('building-tab-review').click();
    await expect(page.getByTestId('building-issue-stairHeadChanged')).toBeVisible();
    await expect(page.getByTestId('building-issue-relay-E1')).toBeVisible();
    const dir = process.env.STAIR_EVIDENCE_DIR;
    if (dir) await page.screenshot({ path: `${dir}/stair-head-lost-review.png` });

    const file = JSON.parse(await page.evaluate(() => window.__stabileo.serializeProject()));
    expect(await page.evaluate((f) => window.__stabileoActions.loadProject(f), file)).toBe(true);
    await page.getByTestId('pr-stage-model').click();
    await ribbonCmd(page, 'building');
    await page.getByTestId('building-tab-review').click();
    await expect(page.getByTestId('building-issue-stairHeadChanged'), 'opened again, it is said again').toBeVisible();
  });
});
