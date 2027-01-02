import { test, expect, loadModel, ribbonCmd } from './fixtures';

type Page = import('@playwright/test').Page;

test.use({ viewport: { width: 1440, height: 900 } });

/*
 * A slab's system wherever the slab came from: a plate drawn by hand with the plate tool takes any
 * type the building's drawing gives, from Specifications › Surfaces, with its ribs and the angle
 * they run at; a slab drawn in the building takes its angle from the drawing bar and from its list.
 */

type Group = { name: string; kind: string; data?: Record<string, unknown> };
const groups = async (page: Page): Promise<Group[]> => {
  const p = JSON.parse(await page.evaluate(() => window.__stabileo.serializeProject())) as { snapshot: { groups?: Array<[number, Group]> } };
  return (p.snapshot.groups ?? []).map(([, g]) => g);
};
const slab = async (page: Page, name: string) => (await groups(page)).find((g) => g.name === name)?.data as
  | { typology?: string; spanAngle?: number; ribs?: { spacing?: number }; precast?: { width?: number }; hollowCore?: { width?: number } } | undefined;

test.describe('@smoke slab systems', () => {
  test('a plate drawn with the plate tool becomes a waffle at 30° from Specifications, and then hollow-core planks 60 cm wide', async ({ pro: page }) => {
    await loadModel(page, '3d-portal-frame');
    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-cmd-shells').click();
    await page.getByTestId('draw-plate').click();
    const at = (id: number) => page.evaluate((n) => window.__stabileo.nodeScreenPos(n), id);
    for (const n of [5, 6, 8, 7, 5]) { await page.waitForTimeout(80); const p = (await at(n))!; await page.mouse.click(p.x, p.y); }
    await expect.poll(() => page.evaluate(() => window.__stabileo.plates().length)).toBe(1);
    await page.getByTestId('draw-stop').click();
    const name = (await groups(page)).find((g) => (g.data as { surface?: unknown } | undefined)?.surface)!.name;

    await page.getByTestId('pr-cmd-specifications').click();
    await page.getByTestId('spec-section-surfaces').click();
    const card = page.getByTestId('spec-plate-system');
    await expect(card).toBeVisible();
    await card.getByTestId(`plate-type-${name}`).selectOption('waffle');
    await expect.poll(async () => (await slab(page, name))?.typology).toBe('waffle');
    await card.getByTestId(`slab-ribs-spacing-${name}`).fill('70');
    await card.getByTestId(`slab-ribs-spacing-${name}`).press('Tab');
    await card.getByTestId(`slab-angle-${name}`).fill('30');
    await card.getByTestId(`slab-angle-${name}`).press('Tab');
    await expect.poll(async () => (await slab(page, name))?.spanAngle).toBeCloseTo(30, 6);
    expect((await slab(page, name))?.ribs?.spacing).toBeCloseTo(0.7, 6);

    await card.getByTestId(`plate-type-${name}`).selectOption('hollowCore');
    await expect(card.getByTestId(`slab-plank-width-${name}`)).toBeVisible();
    await card.getByTestId(`slab-plank-width-${name}`).fill('60');
    await card.getByTestId(`slab-plank-width-${name}`).press('Tab');
    await expect.poll(async () => (await slab(page, name))?.hollowCore?.width).toBeCloseTo(0.6, 6);
    expect((await slab(page, name))?.spanAngle, 'the angle kept through the change of type').toBeCloseTo(30, 6);
    await card.getByTestId(`slab-dir-${name}-y`).click();
    await expect.poll(async () => (await slab(page, name))?.spanAngle).toBeCloseTo(90, 6);
  });

  test('a ribbed slab takes a width solid over its beams, and gives it back', async ({ pro: page }) => {
    await loadModel(page, '3d-portal-frame');
    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-cmd-shells').click();
    await page.getByTestId('draw-plate').click();
    const at = (id: number) => page.evaluate((n) => window.__stabileo.nodeScreenPos(n), id);
    for (const n of [5, 6, 8, 7, 5]) { await page.waitForTimeout(80); const p = (await at(n))!; await page.mouse.click(p.x, p.y); }
    await expect.poll(() => page.evaluate(() => window.__stabileo.plates().length)).toBe(1);
    await page.getByTestId('draw-stop').click();
    const name = (await groups(page)).find((g) => (g.data as { surface?: unknown } | undefined)?.surface)!.name;
    const strips = async () => {
      const surface = (await groups(page)).find((g) => g.name === name)?.data?.surface as { zones?: Array<{ kind?: string }> } | undefined;
      return (surface?.zones ?? []).filter((z) => z.kind === 'strip').length;
    };

    await page.getByTestId('pr-cmd-specifications').click();
    await page.getByTestId('spec-section-surfaces').click();
    const card = page.getByTestId('spec-plate-system');
    await card.getByTestId(`plate-type-${name}`).selectOption('joist');
    const solid = card.getByTestId(`slab-ribs-solid-${name}`);
    await expect(solid).toBeVisible();
    expect(await strips(), 'a slab is ribbed to its beams until asked otherwise').toBe(0);
    await solid.fill('40');
    await solid.press('Tab');
    await expect.poll(async () => ((await slab(page, name))?.ribs as { solid?: number } | undefined)?.solid).toBeCloseTo(0.4, 6);
    await expect.poll(strips).toBeGreaterThan(0);
    await solid.fill('0');
    await solid.press('Tab');
    await expect.poll(strips).toBe(0);
  });

  test('a joist slab drawn at 45° from the bar, turned from its list', async ({ pro: page }) => {
    await page.getByTestId('pr-stage-model').click();
    await ribbonCmd(page, 'building');
    await page.getByTestId('grid-heights').fill('3');
    await page.getByTestId('grid-generate-levels').click();
    await page.getByTestId('grid-open-building').click();
    await page.getByTestId('building-tab-slabs').click();
    await page.getByTestId('building-slabs-draw').click().catch(() => {});
    await page.getByTestId('plan-draw-slab-typology').selectOption('joist');
    await page.getByTestId('plan-draw-slab-angle').fill('45');
    await page.getByTestId('plan-draw-slab-angle').press('Tab');
    await page.getByTestId('plan-draw-mode-rect').click();
    const pt = async (x: number, y: number) => (await page.evaluate(([a, b]) => window.__stabileo.worldScreenPos(a!, b!, 3), [x, y]))!;
    for (const [x, y] of [[0, 0], [5, 4]] as const) { const s = await pt(x, y); await page.mouse.click(s.x, s.y); }
    await expect.poll(async () => (await slab(page, 'L1'))?.spanAngle).toBeCloseTo(45, 6);
    await page.keyboard.press('Escape');
    await page.getByTestId('slab-open-L1').click();
    await page.getByTestId('slab-angle-L1').fill('120');
    await page.getByTestId('slab-angle-L1').press('Tab');
    await expect.poll(async () => (await slab(page, 'L1'))?.spanAngle).toBeCloseTo(120, 6);
    await expect(page.getByTestId('slab-angle-L1')).toHaveValue('120');

    await page.getByTestId('pr-select').click();
    await page.getByTestId('select-mode-shells').click();
    const mid = await pt(2.5, 2);
    await page.mouse.click(mid.x, mid.y);
    const card = page.getByTestId('building-selection');
    await expect(card, 'the slab picked shows its own fields, as in its list').toBeVisible();
    await expect(card.getByTestId('slab-typology-L1')).toHaveValue('joist');
    await expect(card.getByTestId('edit-move'), 'what does not apply to a slab is not offered').toHaveCount(0);
    await expect(card.getByTestId('edit-assign'), 'the button says what it turns the slab into').toContainText(/slab · \d+ cm/i);
    await card.getByTestId('slab-typology-L1').selectOption('hollowCore');
    await expect.poll(async () => (await slab(page, 'L1'))?.typology).toBe('hollowCore');
    expect((await slab(page, 'L1'))?.spanAngle, 'the angle kept').toBeCloseTo(120, 6);
  });

  test('the model colours: by role at first, told apart or realistic, each one editable, kept in the browser', async ({ pro: page }) => {
    await page.keyboard.press('ControlOrMeta+k');
    await page.keyboard.type('Settings');
    await page.keyboard.press('Enter');
    const scheme = page.getByTestId('cfg-model-colours-scheme');
    await expect(scheme).toHaveValue('role');
    await scheme.selectOption('realistic');
    await page.getByTestId('cfg-model-colours-edit').click();
    const joist = page.getByTestId('cfg-model-colour-slab.joist');
    await expect(joist).toHaveValue('#a9a9a4');
    await joist.fill('#ff8800');
    const stored = async () => JSON.parse(await page.evaluate(() => localStorage.getItem('stabileo-model-colours') ?? 'null')) as { scheme: string; custom: Record<string, Record<string, string>> };
    await expect.poll(async () => (await stored()).custom.realistic['slab.joist']).toBe('#ff8800');
    expect((await stored()).scheme).toBe('realistic');
    await page.getByTestId('cfg-model-colours-reset').click();
    await expect(joist).toHaveValue('#a9a9a4');
  });
});

test.describe('@smoke plate systems', () => {
  test('walls drawn in the building: a partition from its fold carries nothing on the ground, and another wall picked in the 3D becomes load-bearing masonry from Specifications', async ({ pro: page }) => {
    await page.getByTestId('pr-stage-model').click();
    await ribbonCmd(page, 'building');
    await page.getByTestId('grid-heights').fill('3');
    await page.getByTestId('grid-generate-levels').click();
    await page.getByTestId('grid-open-building').click();
    await page.getByTestId('building-columns-draw').click();
    await page.getByTestId('plan-draw-mode-polyline').click();
    const pt = async (x: number, y: number) => (await page.evaluate(([a, b]) => window.__stabileo.worldScreenPos(a!, b!, 0), [x, y]))!;
    for (const [x, y] of [[0, 5], [0, 0], [6, 0]] as const) { const s = await pt(x, y); await page.mouse.click(s.x, s.y); }
    await page.keyboard.press('Enter');
    type G = { name: string; kind: string; members: { quads?: number[] }; data?: Record<string, unknown> };
    const walls = async () => ((JSON.parse(await page.evaluate(() => window.__stabileo.serializeProject())) as { snapshot: { groups?: Array<[number, G]> } }).snapshot.groups ?? []).filter(([, g]) => g.data?.kind === 'wall');
    await expect.poll(async () => (await walls()).length).toBe(2);
    await page.keyboard.press('Escape');

    await page.getByTestId('wall-open-M1').click();
    await page.getByTestId('wall-typology-M1').selectOption('partition');
    await expect(page.getByTestId('wall-carried-M1'), 'on the ground floor it bears on the ground').toBeVisible();
    await expect.poll(async () => (await walls()).find(([, g]) => g.name === 'M1')?.[1].members.quads?.length ?? 0, 'no shells left').toBe(0);
    await expect(page.getByTestId('wall-unit-M1')).toBeVisible();

    const m2 = (await walls()).find(([, g]) => g.name === 'M2')!;
    await page.evaluate((keys) => window.__stabileoActions.selectShells(keys), (m2[1].members.quads ?? []).map((q) => `q${q}`));
    await page.getByTestId('pr-cmd-specifications').click();
    await page.getByTestId('spec-section-surfaces').click();
    const card = page.getByTestId('plate-system-M2');
    await expect(card).toBeVisible();
    await expect(card.getByTestId('plate-type-M2').locator('option[value="joist"]'), 'an upright plate is offered walls only').toHaveCount(0);
    await card.getByTestId('plate-type-M2').selectOption('masonry');
    await expect.poll(async () => (await walls()).find(([, g]) => g.name === 'M2')?.[1].data?.typology).toBe('masonry');
    await expect(card.getByTestId('wall-kind-M2')).toBeVisible();
    await card.getByTestId('wall-unit-M2').selectOption('hollowConcrete');
    await expect.poll(async () => ((await walls()).find(([, g]) => g.name === 'M2')?.[1].data?.masonry as { unit?: string } | undefined)?.unit).toBe('hollowConcrete');
  });
});
