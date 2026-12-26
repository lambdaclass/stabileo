import type { Page } from '@playwright/test';
import { answerWith, apply, ask, chat, openAi, type Project, project, tool, words } from './ai-chat';
import { test, expect } from './fixtures';

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const SITE = { place: 'Salt Lake City, Utah', wind_speed_m_s: 47, exposure: 'C', ground_snow_kn_m2: 2, sds_g: 0.9, sd1_g: 0.4, s1_g: 0.45, tl_s: 8 };
const shed = (frames: number) => ({ span_m: 24, bay_m: 6, frames, clear_height_m: 7, columns: { kind: 'lattice' }, site: SITE, interpretation: `A steel shed of 24 × ${6 * (frames - 1)} m in Salt Lake City.` });
const change = (what: object, interpretation: string) => tool('edit_model', { changes: [what], interpretation });
const COLUMNS = change({ do: 'replace', what: 'member', where: { part: 'column' }, data: { section: 'HEB 300' } }, 'Cambié las columnas reticuladas por perfiles HEB 300.');
const CONSTANT = change({ do: 'replace', what: 'member', where: { part: 'truss' }, data: { section: 'IPE 500' } }, 'Cambié las cabriadas por vigas de alma llena IPE 500.');
const TAPERED = change({ do: 'set', what: 'member', where: { part: 'rafter' }, data: { taper: { stations: [{ at: 0, h: 0.7 }, { at: 1, h: 0.4 }] } } }, 'Las vigas van de 70 cm sobre las columnas a 40 cm en la cumbrera.');

const solved = (page: Page) => expect.poll(() => page.evaluate(() => window.__stabileo.hasAnalysisResults()), { timeout: 45_000 }).toBe(true);
/** Every request answered, applied and calculated, with nothing left for the person to do. */
async function converse(page: Page, requests: string[], solving = 45_000): Promise<Project[]> {
  const after: Project[] = [];
  for (const text of requests) {
    await ask(page, text);
    await expect(page.getByTestId('ai-apply')).toBeVisible({ timeout: 45_000 });
    await apply(page, solving);
    await solved(page);
    await expect(chat(page).locator('.tone-error')).toHaveCount(0);
    after.push(await project(page));
  }
  return after;
}
const rafters = ({ nodes, elements }: Project) => {
  const at = new Map(nodes);
  return elements.filter(([, e]) => { const a = at.get(e.nodeI)!, b = at.get(e.nodeJ)!; return a.y === b.y && Math.min(a.z ?? 0, b.z ?? 0) > 6.9 && Math.abs((b.z ?? 0) - (a.z ?? 0)) > 0.01 && Math.abs(b.x - a.x) > 0.1; });
};
const nameOf = (p: Project, id: number) => p.sections.find(([k]) => k === id)![1].name;

const TURNS = [
  [COLUMNS, 'Podrias editar las columnas para que sean perfiles tipo doble T de alma llena, en vez de reticulados?', (now: Project, before: Project, frames: number) => {
    const made = (p: Project) => p.elements.filter(([, e]) => nameOf(p, e.sectionId) === 'HEB 300').length;
    expect(made(before)).toBe(0);
    expect(made(now)).toBeGreaterThanOrEqual(2 * frames);
  }],
  [CONSTANT, 'Y sos capaz de hacer las cabriadas de alma llena con seccion constante?', (now: Project, before: Project) => {
    expect(new Set(rafters(now).map(([, e]) => nameOf(now, e.sectionId)))).toEqual(new Set(['IPE 500']));
    expect(rafters(now).length).toBeLessThan(rafters(before).length);
  }],
  [TAPERED, 'Y sos capaz de hacer las cabriadas de alma llena con seccion variable?', (now: Project, _before: Project, frames: number) => {
    const bars = rafters(now), depths = bars.flatMap(([, e]) => [e.sectionId, e.variableSection?.sectionJ ?? e.sectionId]).map((id) => now.sections.find(([k]) => k === id)![1].h!);
    expect(bars.filter(([, e]) => e.variableSection).length).toBeGreaterThanOrEqual(2 * frames);
    expect(Math.max(...depths)).toBeCloseTo(0.7, 3);
    expect(Math.min(...depths)).toBeCloseTo(0.4, 3);
  }],
] as const;

/** The Salt Lake City conversation, or the turns of it given, on a shed of so many frames. */
async function salt(page: Page, frames: number, turns: ReadonlyArray<(typeof TURNS)[number]> = TURNS, solving?: number) {
  const sent = await answerWith(page, [tool('create_shed', shed(frames)), ...turns.map(([answer]) => answer)]);
  await openAi(page);
  const after = await converse(page, [`A steel shed of 24 × ${6 * (frames - 1)} m in Salt Lake City, 7 m clear height`, ...turns.map(([, asked]) => asked)], solving);
  expect(sent).toHaveLength(turns.length + 1);
  turns.forEach(([, , check], k) => check(after[k + 1]!, after[k]!, frames));
}

test.use({ appCountry: 'US' });

test.describe('A shed taken from trusses to tapered solid-web beams by asking', () => {
  test('@smoke latticed columns become solid-web ones, calculated', async ({ pro: page }) => {
    await salt(page, 3, [TURNS[0]]);
  });
  test('@smoke trusses become solid-web beams, calculated', async ({ pro: page }) => {
    await salt(page, 3, [TURNS[1]]);
  });
  test('@slow the whole conversation, on the building of 24 × 60 m', async ({ pro: page }) => {
    test.setTimeout(400_000);
    await salt(page, 11, TURNS, 120_000);
  });
});

test.describe('Tapered from the start, on a phone', () => {
  test.use(PHONE);
  const tapered = { ...shed(3), columns: { kind: 'solid', taper: {} }, truss: { taper: { h_ends: 0.7, h_middle: 0.4 } } };
  test('@smoke a tapered portal shed is placed and calculated', async ({ pro: page }) => {
    await answerWith(page, [tool('create_shed', tapered)]);
    await openAi(page);
    const [one] = await converse(page, ['A tapered portal shed, 24 × 12 m, in Salt Lake City']);
    expect(rafters(one!).length).toBeGreaterThan(0);
    expect(rafters(one!).every(([, e]) => e.variableSection)).toBe(true);
  });
  test('@slow it is made twice as long by asking, and calculated', async ({ pro: page }) => {
    test.setTimeout(180_000);
    const sent = await answerWith(page, [tool('create_shed', tapered), tool('use_app', { steps: [{ command: 'copy', settings: { by: [0, 12, 0] } }, { command: 'solve' }], interpretation: 'La repito a continuación.', then: 'say how long it is' }), words('Listo: ahora mide 24 m de largo.')]);
    await openAi(page);
    const [one] = await converse(page, ['A tapered portal shed, 24 × 12 m, in Salt Lake City']);
    expect(rafters(one!).every(([, e]) => e.variableSection)).toBe(true);
    await ask(page, 'Hacela el doble de larga');
    await expect(chat(page)).toContainText('Listo: ahora mide 24 m de largo.', { timeout: 45_000 });
    const long = await project(page);
    expect(Math.max(...long.nodes.map(([, n]) => n.y))).toBeCloseTo(24, 6);
    expect(rafters(long)).toHaveLength((rafters(one!).length / 3) * 5);
    expect(rafters(long).every(([, e]) => e.variableSection)).toBe(true);
    await solved(page);
    await expect(chat(page).locator('.tone-error')).toHaveCount(0);
    expect(sent.length).toBeGreaterThanOrEqual(2);
  });
});
