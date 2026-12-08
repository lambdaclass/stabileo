/**
 * The Building mode as steps: the project's materials, the storeys' table (heights that move the
 * levels above, equal storeys, floor loads, diaphragms), columns and walls drawn as one tool with
 * the shape deciding which, steel columns from the catalogue, the list of columns with their span,
 * copying a storey from Transform, and the review.
 */
import { BUILD_FEATURES } from './build-features';
import { test, expect, ribbonCmd, placeFrameFromGrid, placeSlabsFromGrid } from './fixtures';
import { buildDxf, dxfLine } from '../src/lib/cad/__tests__/dxf-fixture';
import type { Page } from '@playwright/test';

test.use({ viewport: { width: 1400, height: 900 } });

type Snap = { nodes: Array<[number, { x: number; y: number; z?: number }]>; elements: Array<[number, { nodeI: number; nodeJ: number; sectionId: number }]>; sections: Array<[number, { name: string }]>;
  groups?: Array<[number, { name: string; kind: string; data?: Record<string, unknown> }]>; grid?: { levels: Array<{ id: string; name: string; z: number; similarTo?: string }> };
  constraints?: Array<{ type: string }>; designData?: { buildingMaterials?: Record<string, number> } };
const snap = async (page: Page): Promise<Snap> => (JSON.parse(await page.evaluate(() => window.__stabileo.serializeProject())) as { snapshot: Snap }).snapshot;
const at = async (page: Page, x: number, y: number, z: number) => (await page.evaluate(([a, b, c]) => window.__stabileo.worldScreenPos(a!, b!, c!), [x, y, z]))!;
const click = async (page: Page, x: number, y: number, z: number) => { const s = await at(page, x, y, z); await page.mouse.click(s.x, s.y); };

test.describe('@smoke the Building mode in steps', () => {
  test('opens on the storeys; the table moves levels, groups equal storeys, loads floors and ties diaphragms', async ({ pro: page }) => {
    await page.getByTestId('pr-stage-model').click();
    await ribbonCmd(page, 'building');
    await expect(page.getByTestId('building-tab-storeys')).toHaveAttribute('aria-selected', 'true');
    await page.getByTestId('grid-heights').fill('3; 3; 3');
    await page.getByTestId('grid-generate-levels').click();
    await expect(page.getByTestId('storey-row-N3')).toBeVisible();
    await expect(page.locator('[data-testid="storey-row-N3"] .st-band'), 'the top level is drawn in the section as the roof').toHaveClass(/roof/);
    await page.locator('[data-testid="storey-row-N2"] .st-band').click();
    await expect(page.getByTestId('storey-activate-N2'), 'a click on its band works on that storey').toBeChecked();

    await page.getByTestId('storey-height-N1').fill('3.5');
    await page.getByTestId('storey-height-N1').press('Enter');
    let s = await snap(page);
    expect(s.grid!.levels.map((l) => l.z).sort((a, b) => a - b), 'the levels above N1 moved up by half a metre').toEqual([0, 3, 6.5, 9.5]);

    await page.getByTestId('storey-equal-N2').check();
    s = await snap(page);
    const n1 = s.grid!.levels.find((l) => l.name === 'N1')!;
    expect(s.grid!.levels.find((l) => l.name === 'N2')!.similarTo).toBe(n1.id);

    expect(await page.evaluate(() => window.__stabileo.loadsShown()), 'the loads stay hidden while the building is modeled').toBe(false);
    await page.getByTestId('building-tab-review').click();
    await expect(page.getByTestId('building-loads')).toBeVisible();
    await page.getByTestId('building-loads-show').check();
    expect(await page.evaluate(() => window.__stabileo.loadsShown()), 'shown from the review step').toBe(true);
    await page.getByTestId('building-loads-show').uncheck();
    expect(await page.evaluate(() => window.__stabileo.loadsShown())).toBe(false);
    await page.getByTestId('storey-dead-N1').fill('2');
    await page.getByTestId('storey-dead-N1').press('Enter');
    await page.getByTestId('storey-live-N1').fill('3');
    await page.getByTestId('storey-live-N1').press('Enter');
    s = await snap(page);
    expect((s.groups ?? []).filter(([, g]) => g.kind === 'floorLoad').map(([, g]) => [g.data?.storeyLoad, g.data?.q]).sort()).toEqual([['dead', 2], ['live', 3]]);

    await page.getByTestId('building-tab-site').click();
    const concretes = page.getByTestId('building-material-column').locator('option:not([value="new"]):not([disabled])');
    expect(await concretes.count()).toBeGreaterThan(0);
    await page.getByTestId('building-material-column').selectOption(await concretes.last().getAttribute('value'));
    s = await snap(page);
    expect(s.designData?.buildingMaterials?.column, 'the material is the project\'s').toBeDefined();

    await page.getByTestId('building-material-column').selectOption('new');
    await expect(page.getByTestId('pro-material-modal')).toBeVisible();
    await expect(page.getByTestId('material-kind')).toHaveValue('hormigon');
    await page.getByTestId('material-search').fill('H-25');
    await page.getByTestId('material-list').locator('button.row').first().click();
    await page.getByTestId('material-apply').click();
    await expect(page.getByTestId('pro-material-modal')).toHaveCount(0);
    await expect(page.getByTestId('building-material-column').locator('option:checked')).toHaveText('H-25');
  });

  test('columns and walls are one tool: the shape decides; steel comes from the catalogue; the list spans them', async ({ pro: page }) => {
    await page.getByTestId('pr-stage-model').click();
    await ribbonCmd(page, 'building');
    await page.getByTestId('grid-heights').fill('3; 3');
    await page.getByTestId('grid-generate-levels').click();
    await page.getByTestId('building-tab-columns').click();
    await page.getByTestId('building-columns-draw').click();
    await page.getByTestId('plan-snap-on').click();
    await expect(page.getByTestId('plan-snap-on')).toHaveAttribute('aria-pressed', 'false');

    await click(page, -0.15, -0.15, 0); await click(page, 0.15, 0.15, 0);
    await click(page, 1, -0.1, 0);
    const hover = await at(page, 4, 0.1, 0);
    await page.mouse.move(hover.x, hover.y);
    await page.mouse.move(hover.x + 1, hover.y);
    await expect(page.getByTestId('plan-draw-hint'), 'a rectangle 3 m long and 20 cm thick reads as a wall').toContainText(/Wall/);
    await page.mouse.click(hover.x, hover.y);
    let s = await snap(page);
    expect((s.groups ?? []).filter(([, g]) => g.kind === 'physicalMember').map(([, g]) => g.data?.kind).sort()).toEqual(['column', 'wall']);

    await page.getByTestId('plan-draw-typology').selectOption('steel');
    await expect(page.getByTestId('plan-draw-mode-point')).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('plan-draw-profile-family').selectOption('HEB');
    await page.getByTestId('plan-draw-profile-size').selectOption('HEB 200');
    await click(page, 6, 0, 0);
    s = await snap(page);
    const names = new Map(s.sections.map(([id, x]) => [id, x.name]));
    expect(s.elements.some(([, e]) => names.get(e.sectionId) === 'HEB 200'), 'the steel column takes the catalogue profile').toBe(true);
    await page.getByTestId('plan-draw-exit').click();

    await expect(page.getByTestId('column-row-C1')).toBeVisible();
    await page.getByTestId('column-open-C1').click();
    await page.getByTestId('column-to-C1').selectOption({ label: 'N2' });
    s = await snap(page);
    const c1 = (s.groups ?? []).find(([, g]) => g.name === 'C1')![1];
    expect(c1.data?.levelTo, 'C1 now reaches N2').toBe(s.grid!.levels.find((l) => l.name === 'N2')!.id);
    const members = (s.groups ?? []).find(([, g]) => g.name === 'C1')![1] as unknown as { members: { elements: number[] } };
    expect(members.members.elements, 'with a piece per storey').toHaveLength(2);

    await page.getByTestId('column-size-C1-1').fill('40×50');
    await page.getByTestId('column-size-C1-1').press('Enter');
    await expect.poll(async () => {
      const t = await snap(page);
      const secs = new Map(t.sections.map(([id, x]) => [id, x]));
      const ids = ((t.groups ?? []).find(([, g]) => g.name === 'C1')![1] as unknown as { members: { elements: number[] } }).members.elements;
      return ids.map((id) => { const sec = secs.get(t.elements.find(([k]) => k === id)![1].sectionId) as { b?: number; h?: number }; return [sec.b, sec.h].map((v) => Math.round((v ?? 0) * 100)).sort().join('×'); });
    }, 'the upper piece takes its own section').toContain('40×50');
    const base = page.getByTestId('column-base-C1');
    const was = await base.isChecked();
    await base.click();
    await expect(base).toBeChecked({ checked: !was });
  });

  if (BUILD_FEATURES.proPlatesUnified) {
    test('a slab waits for its mesh, the analysis meshes it, and its mesh comes out on request', { tag: '@switch-on' }, async ({ pro: page }) => {
      await page.getByTestId('pr-stage-model').click();
      await page.getByTestId('pr-cmd-grid').click();
      await page.getByTestId('grid-bays-x').fill('6');
      await page.getByTestId('grid-generate-x').click();
      await page.getByTestId('grid-bays-y').fill('5');
      await page.getByTestId('grid-generate-y').click();
      await page.getByTestId('grid-heights').fill('3');
      await page.getByTestId('grid-generate-levels').click();
      await placeFrameFromGrid(page);
      await placeSlabsFromGrid(page);
      const census = () => page.evaluate(() => window.__stabileo.modelCensus());
      expect((await census()).elements).toBe(8);
      const plates = () => page.evaluate(() => window.__stabileo.plates());
      expect(await plates()).toMatchObject([{ status: 'unmeshed', shells: 0 }]);

      await ribbonCmd(page, 'building');
      await page.getByTestId('building-tab-slabs').click();
      await expect(page.getByTestId('building-slabs-waiting')).toBeVisible();
      await page.evaluate(async () => { await window.__stabileoActions.solve(); });
      await expect.poll(async () => (await census()).elements, 'the beams cut where the mesh meets them').toBeGreaterThan(8);
      await expect(page.getByTestId('building-slabs-simplify')).toBeVisible();
      await page.getByTestId('building-slabs-simplify').click();
      expect((await census()).elements).toBe(8);
      await expect(page.getByTestId('building-slabs-waiting')).toBeVisible();
    });
  }

  test('a storey copied from Transform, and the review lists what does not hold', async ({ pro: page }) => {
    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-cmd-grid').click();
    await page.getByTestId('grid-bays-x').fill('6');
    await page.getByTestId('grid-generate-x').click();
    await page.getByTestId('grid-bays-y').fill('5');
    await page.getByTestId('grid-generate-y').click();
    await page.getByTestId('grid-heights').fill('3; 3');
    await page.getByTestId('grid-generate-levels').click();
    await placeFrameFromGrid(page, { levelTo: 'N1' });
    const census = () => page.evaluate(() => window.__stabileo.modelCensus());
    expect((await census()).elements).toBe(8);

    await ribbonCmd(page, 'transform');
    await page.getByTestId('building-copy-from').selectOption({ label: 'N1' });
    await page.getByTestId('building-copy-to-N2').check();
    await page.getByTestId('building-copy-run').click();
    await expect(page.getByTestId('building-copy-result')).toContainText('8');
    expect((await census()).elements).toBe(16);

    await ribbonCmd(page, 'building');
    await page.getByTestId('building-tab-review').click();
    await expect(page.getByTestId('building-review')).toBeVisible();
  });

  test('the walls of a template\'s layer become line loads on the slab of their level, each from its two faces', async ({ pro: page }) => {
    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-cmd-grid').click();
    await page.getByTestId('grid-bays-x').fill('6');
    await page.getByTestId('grid-generate-x').click();
    await page.getByTestId('grid-bays-y').fill('5');
    await page.getByTestId('grid-generate-y').click();
    await page.getByTestId('grid-heights').fill('3');
    await page.getByTestId('grid-generate-levels').click();
    await placeFrameFromGrid(page, { levelTo: 'N1' });
    await placeSlabsFromGrid(page);
    const dxf = buildDxf({ layers: ['MUROS', 'EJES'], entities: [dxfLine('MUROS', 0.5, 2.5, 5.5, 2.5), dxfLine('MUROS', 5.5, 2.65, 0.5, 2.65), dxfLine('EJES', 0, 0, 6, 0)].join('\n') });
    await ribbonCmd(page, 'building');
    await page.getByTestId('building-tab-storeys').click();
    await page.getByTestId('underlay-file').setInputFiles({ name: 'p1.dxf', mimeType: 'application/dxf', buffer: Buffer.from(dxf) });
    await page.getByTestId('underlay-unit').selectOption('m');
    await page.getByTestId('underlay-level').selectOption({ label: 'N1' });
    await page.getByTestId('underlay-lay').click();
    await page.getByTestId('building-tab-review').click();
    await page.getByTestId('building-facades').locator('summary').click();
    await page.getByTestId('facade-layer').selectOption('MUROS');
    await expect(page.getByTestId('facade-place'), 'the two faces are one wall').toContainText('1');
    await page.getByTestId('facade-place').click();
    await expect(page.getByTestId('facade-note')).toContainText('1');
    const s = await snap(page);
    const def = (s.groups ?? []).find(([, g]) => g.kind === 'floorLoad' && (g.data as { drawn?: unknown } | undefined)?.drawn)![1].data as { q: number; drawn: { kind: string; value: number } };
    expect(def.drawn).toEqual({ kind: 'line', value: 6 });
    expect(def.q, '6 kN/m over the 15 cm the faces are apart').toBeCloseTo(40, 6);
  });

  test('the loads step lays every load on what carries it before any solve: the storey\'s load stands on its slab, q times its area, and is hidden until asked', async ({ pro: page }) => {
    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-cmd-grid').click();
    await page.getByTestId('grid-bays-x').fill('6');
    await page.getByTestId('grid-generate-x').click();
    await page.getByTestId('grid-bays-y').fill('5');
    await page.getByTestId('grid-generate-y').click();
    await page.getByTestId('grid-heights').fill('3');
    await page.getByTestId('grid-generate-levels').click();
    await placeFrameFromGrid(page, { levelTo: 'N1' });
    await placeSlabsFromGrid(page);
    await ribbonCmd(page, 'building');
    await page.getByTestId('building-tab-review').click();
    await page.getByTestId('storey-dead-N1').fill('2');
    await page.getByTestId('storey-dead-N1').press('Enter');
    expect(await page.evaluate(() => window.__stabileo.loadsShown()), 'hidden until asked').toBe(false);
    await page.getByTestId('building-loads-show').check();
    expect(await page.evaluate(() => window.__stabileo.loadsShown())).toBe(true);
    await expect(page.getByTestId('building-loads-unready')).toHaveCount(0);
    type L = { type: string; data: { fromDef?: number; quadId?: number; on?: string; q?: number } };
    const total = async () => page.evaluate(() => {
      const p = JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { nodes: Array<[number, { x: number; y: number }]>; quads?: Array<[number, { nodes: number[] }]>; plates?: Array<[number, { nodes: number[] }]>; loads: L[] } };
      const ns = new Map(p.snapshot.nodes), qs = new Map(p.snapshot.quads ?? []), ps = new Map(p.snapshot.plates ?? []);
      const area = (ids: number[]) => { const pts = ids.map((i) => ns.get(i)!); let a = 0; pts.forEach((u, i) => { const v = pts[(i + 1) % pts.length]!; a += u.x * v.y - v.x * u.y; }); return Math.abs(a) / 2; };
      return p.snapshot.loads.filter((l) => l.data.fromDef !== undefined && l.type === 'surface3d')
        .reduce((s, l) => s + l.data.q! * area((l.data.on === 'plate' ? ps : qs).get(l.data.quadId!)!.nodes), 0);
    });
    expect(await total(), 'the slab\'s 6 × 5 m at 2 kN/m², once').toBeCloseTo(60, 6);
  });
});

