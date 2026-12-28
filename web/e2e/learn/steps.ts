import type { Page } from '@playwright/test';

export const panel = (page: Page) => page.getByTestId('basic-panel');
export const command = (page: Page, id: string) => page.getByTestId(`rb-cmd-${id}`).click();
export const strip = (page: Page) => page.getByTestId('tool-options-bar');

async function dataTab(page: Page, tool: string, tab: string) {
  await command(page, tool);
  await page.getByTestId(`dt-tab-${tab}`).click();
}

export async function nodes(page: Page, points: readonly (readonly number[])[]) {
  await dataTab(page, 'node', 'nodes');
  const add = panel(page).getByRole('button', { name: '+ Node' });
  for (const point of points) {
    const fields = add.locator('xpath=..').getByRole('spinbutton');
    for (const [i, value] of point.entries()) await fields.nth(i).fill(String(value));
    await add.click();
  }
}

export async function members(page: Page, pairs: readonly (readonly [number, number])[], type: 'frame' | 'truss' = 'frame') {
  await dataTab(page, 'element', 'elements');
  const add = panel(page).getByRole('button', { name: '+ Member' });
  const fields = add.locator('xpath=..').locator('select');
  for (const [i, j] of pairs) {
    await fields.nth(0).selectOption(String(i));
    await fields.nth(1).selectOption(String(j));
    await fields.nth(2).selectOption(type);
    await add.click();
  }
}

export async function fit(page: Page) {
  await page.getByTestId('dock-fit').or(page.getByRole('button', { name: /^Zoom to Fit/i })).last().click();
  await page.waitForTimeout(300);
}

type At = { x: number; y: number };

async function nodeAt(page: Page, id: number): Promise<At> {
  const at = await page.evaluate((n) => (window as unknown as { __stabileo: { nodeScreenPos(id: number): At | null } }).__stabileo.nodeScreenPos(n), id);
  if (!at) throw new Error(`node ${id} is not on screen`);
  return at;
}

export async function clickNode(page: Page, id: number) {
  const at = await nodeAt(page, id);
  await page.mouse.click(at.x, at.y);
}

/** At a third of the span, where no node, midside mark or crossing member is. */
export async function clickMember(page: Page, i: number, j: number) {
  const [a, b] = [await nodeAt(page, i), await nodeAt(page, j)];
  await page.mouse.click(a.x + (b.x - a.x) * 0.35, a.y + (b.y - a.y) * 0.35);
}

export async function support(page: Page, kind: 'Fixed' | 'Pin.' | 'Roller', at: readonly number[]) {
  await command(page, 'support');
  await strip(page).getByRole('button', { name: kind }).click();
  for (const id of at) await clickNode(page, id);
}

/** The 2D strip names a force Fi/Fj or Fx/Fz by the axes last used; on a node they are the same force. */
const FORCE = { horizontal: /^F[ix]$/, vertical: /^F[jz]$/ } as const;

export async function pointLoad(page: Page, direction: keyof typeof FORCE, value: number, at: readonly number[]) {
  await command(page, 'load');
  await strip(page).getByRole('button', { name: 'Point', exact: true }).click();
  await strip(page).getByRole('button', { name: FORCE[direction] }).first().click();
  await strip(page).getByRole('spinbutton').first().fill(String(value));
  for (const id of at) await clickNode(page, id);
}

export async function lineLoad(page: Page, value: number, on: readonly (readonly [number, number])[]) {
  await command(page, 'load');
  await strip(page).getByRole('button', { name: 'Distributed', exact: true }).click();
  await strip(page).getByRole('button', { name: 'Z', exact: true }).click();
  for (const n of [0, 1]) await strip(page).getByRole('spinbutton').nth(n).fill(String(value));
  for (const [i, j] of on) await clickMember(page, i, j);
}

export async function solve(page: Page) {
  await command(page, 'solve');
  await page.waitForFunction(() => (window as unknown as { __stabileo: { hasAnalysisResults(): boolean } }).__stabileo.hasAnalysisResults());
}

export async function results(page: Page, tab: 'Displacements' | 'Reactions' | 'Internal Forces'): Promise<string[][]> {
  await panel(page).getByRole('button', { name: tab }).click();
  return panel(page).locator('table').last().locator('tbody tr').evaluateAll((rows) => rows.map((r) => [...r.querySelectorAll('td')].map((c) => (c.textContent ?? '').trim())));
}

export async function advanced(page: Page, group: string, tool: string) {
  const back = page.getByTestId('adv-close').or(page.getByTestId('steps-catalog-back'));
  if (await back.isVisible()) await back.click();
  else await command(page, 'advanced');
  await page.getByTestId('adv-launcher').waitFor();
  const entry = page.getByTestId(`adv-fn-${tool}`);
  if (!(await entry.isVisible())) await page.getByTestId(`adv-group-toggle-${group}`).click();
  await entry.click();
}

/** The model's first section, changed for a catalogue profile. */
export async function profile(page: Page, family: string, size: string) {
  await command(page, 'sections');
  await panel(page).getByTitle('Change section').first().click();
  await page.getByTestId('catalogue-family').click();
  await page.getByTestId('catalogue-family-search').fill(family);
  await page.getByTestId(`catalogue-family-option-${family}`).click();
  await page.getByTestId('catalogue-size-search').fill(size);
  await page.locator('.profile-row').filter({ hasText: size }).first().click();
}

export async function uniformLoad(page: Page, load: { case: string; direction: 'gravity' | 'X' | 'Y'; value: number; section: string }) {
  await page.getByTestId('ql-case').selectOption({ label: load.case });
  await page.getByTestId(`ql-dir-${load.direction}`).click();
  await page.getByTestId('ql-value').fill(String(load.value));
  await page.getByTestId('load-target-by').selectOption('section');
  await page.getByTestId('load-target-section').selectOption({ label: load.section });
  await page.getByTestId('ql-add').click();
}

/** Clicks a plan point once the view has come to rest: opening a storey's plan glides to it. */
export async function clickPlan(page: Page, x: number, y: number) {
  const where = () => page.evaluate(([a, b]) => (window as unknown as { __stabileo: { worldScreenPos(x: number, y: number, z: number): At | null } }).__stabileo.worldScreenPos(a!, b!, 0), [x, y]);
  let at = await where();
  for (let still = 0; still < 3;) {
    await page.waitForTimeout(80);
    const next = await where();
    still = next && at && Math.hypot(next.x - at.x, next.y - at.y) < 0.5 ? still + 1 : 0;
    at = next;
  }
  await page.mouse.move(at!.x, at!.y);
  await page.waitForTimeout(100);
  await page.mouse.click(at!.x, at!.y);
  await page.waitForTimeout(150);
}
