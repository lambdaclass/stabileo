import { test, expect, ribbonCmd } from './fixtures';
import type { Page } from '@playwright/test';
import { buildDxf, dxfLine, dxfLwPolyline, simplePlanDxf } from '../src/lib/cad/__tests__/dxf-fixture';

test.use({ viewport: { width: 1400, height: 900 } });

type Model = { nodes: Array<[number, { x: number; y: number; z?: number }]>; elements: Array<[number, { nodeI: number; nodeJ: number; offset?: unknown }]>; groups?: Array<[number, { kind: string; data?: Record<string, unknown> }]> };
const model = async (page: Page): Promise<Model> => {
  const p = JSON.parse(await page.evaluate(() => window.__stabileo.serializeProject())) as { snapshot: Model };
  return p.snapshot;
};
const at = async (page: Page, x: number, y: number, z: number) => (await page.evaluate(([a, b, c]) => window.__stabileo.worldScreenPos(a!, b!, c!), [x, y, z]))!;
const click = async (page: Page, x: number, y: number, z: number) => { const s = await at(page, x, y, z); await page.mouse.click(s.x, s.y); };

async function levelsOnly(page: Page) {
  await page.getByTestId('pr-stage-model').click();
  await ribbonCmd(page, 'building');
  await page.getByTestId('grid-heights').fill('3');
  await page.getByTestId('grid-generate-levels').click();
  await page.getByTestId('grid-open-building').click();
  await expect(page.getByTestId('building-tab-columns')).toHaveAttribute('aria-selected', 'true');
}

test.describe('@smoke drawing the building on the plan', () => {
  test('with levels and no axes, columns are drawn on the plan and beams frame into them', async ({ pro: page }) => {
    await levelsOnly(page);

    await page.getByTestId('building-columns-draw').click();
    await expect(page.getByTestId('plan-draw-bar')).toBeVisible();
    await expect(page.getByTestId('plan-view-chip')).toBeVisible();
    await page.getByTestId('plan-draw-fp--1--1').click();
    await click(page, 0, 0, 0);
    await expect(page.getByTestId('plan-draw-step')).toContainText(/opuesta|opposite/i);
    await click(page, 0.4, 0.3, 0);
    await expect.poll(async () => (await model(page)).elements.length).toBe(1);

    await page.getByTestId('plan-draw-mode-point').click();
    await page.getByTestId('plan-draw-fp-0-0').click();
    await click(page, 6, 0, 0);
    await expect.poll(async () => (await model(page)).elements.length).toBe(2);

    let m = await model(page);
    const columns = (m.groups ?? []).filter(([, g]) => g.kind === 'physicalMember' && g.data?.kind === 'column');
    expect(columns.map(([, g]) => g.data?.fixedPoint)).toEqual([[-1, -1], [0, 0]]);
    const corner = m.elements[0]![1];
    expect(corner.offset, 'the analysis axis on the centre of what was drawn').toBeFalsy();
    const base = new Map(m.nodes).get(corner.nodeI)!;
    expect(base.x, 'the centre of the rectangle drawn, to the snap').toBeCloseTo(0.2, 1);
    expect(base.y).toBeCloseTo(0.15, 1);

    await page.getByTestId('plan-draw-exit').click();
    await page.getByTestId('building-tab-beams').click();
    await page.getByTestId('building-beams-draw').click();
    await expect(page.getByTestId('plan-draw-kind-beam')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('plan-view-level').locator('option:checked'), 'the storey stays the one its columns were drawn on').toContainText('N0');
    await expect(page.getByTestId('plan-draw-level'), 'and its beams go on its ceiling').toContainText('N1');
    await page.getByTestId('plan-draw-mode-axis').click();
    await page.getByTestId('plan-draw-width').fill('20');
    await page.getByTestId('plan-draw-width').press('Enter');
    await page.getByTestId('plan-draw-height').fill('50');
    await page.getByTestId('plan-draw-height').press('Enter');
    await click(page, 0.2, 0.15, 3);
    await click(page, 6, 0, 3);
    await expect.poll(async () => (await model(page)).elements.length).toBe(3);
    m = await model(page);
    const tops = m.nodes.filter(([, n]) => Math.abs((n.z ?? 0) - 3) < 1e-6).map(([id]) => id).sort();
    const beam = m.elements[2]![1];
    expect([beam.nodeI, beam.nodeJ].sort()).toEqual(tops);

    const hover = await at(page, 6, 2, 3);
    await page.mouse.move(hover.x, hover.y);
    await page.keyboard.type('4');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await model(page)).elements.length).toBe(4);
    m = await model(page);
    const pos = new Map(m.nodes);
    const typed = m.elements[3]![1];
    const [i, j] = [pos.get(typed.nodeI)!, pos.get(typed.nodeJ)!];
    expect(Math.hypot(j.x - i.x, j.y - i.y), 'the length typed').toBeCloseTo(4, 9);
    expect(j.y - i.y, 'towards the pointer').toBeGreaterThan(3.9);
  });

  test('on a DXF template, the corners of its column and the faces of its wall snap exactly, from the level above too', async ({ pro: page }) => {
    await page.getByTestId('pr-stage-model').click();
    await ribbonCmd(page, 'building');
    await page.getByTestId('grid-heights').fill('3');
    await page.getByTestId('grid-generate-levels').click();
    await page.getByTestId('underlay-file').setInputFiles({ name: 'plan.dxf', mimeType: 'application/dxf', buffer: Buffer.from(simplePlanDxf()) });
    await page.getByTestId('underlay-unit').selectOption('m');
    await page.getByTestId('underlay-level').selectOption({ label: 'N0' });
    await page.getByTestId('underlay-lay').click();
    await expect(page.getByTestId('underlay-row-plan')).toBeVisible();
    await page.getByTestId('grid-open-building').click();

    const shift = await page.evaluate(() => { const u = JSON.parse(window.__stabileo.serializeProject()).snapshot.underlays[0]; return { x: u.dx, y: u.dy }; });
    const X = (x: number) => x + shift.x, Y = (y: number) => y + shift.y;

    await page.getByTestId('building-columns-draw').click();
    const near = await at(page, X(5.86), Y(-0.14), 0);
    await page.mouse.move(near.x, near.y);
    await page.mouse.move(near.x + 1, near.y);
    await expect(page.getByTestId('plan-draw-snap')).toHaveAttribute('data-mode', 'endpoint');
    await page.mouse.click(near.x, near.y);
    await click(page, X(6.14), Y(0.13), 0);
    await expect.poll(async () => (await model(page)).elements.length).toBe(1);
    let m = await model(page);
    const base = m.nodes.map(([, n]) => n).filter((n) => (n.z ?? 0) === 0);
    expect(base.map((n) => [+n.x.toFixed(9), +n.y.toFixed(9)])).toEqual([[X(6), Y(0)]]);

    await page.getByTestId('plan-draw-exit').click();
    await page.getByTestId('building-tab-beams').click();
    await page.getByTestId('plan-view-level').selectOption({ index: 0 });
    await expect(page.getByTestId('building-storey-borrowed'), 'the storey above draws over the one below').toContainText('N0');
    await page.getByTestId('plan-view-level').selectOption({ index: 1 });
    await expect(page.getByTestId('building-storey-template')).toContainText('plan');
    await page.getByTestId('building-beams-draw').click();
    await page.getByTestId('plan-draw-mode-faces').click();
    await click(page, X(0.02), Y(2.01), 3);
    await click(page, X(5.98), Y(2.02), 3);
    await click(page, X(3.02), Y(2.21), 3);
    await expect.poll(async () => (await model(page)).elements.length).toBe(2);
    m = await model(page);
    const pos = new Map(m.nodes);
    const b = m.elements[1]![1];
    expect([pos.get(b.nodeI), pos.get(b.nodeJ)].map((n) => [+n!.x.toFixed(9), +n!.y.toFixed(9), n!.z])).toEqual([[X(0), Y(2.1), 3], [X(6), Y(2.1), 3]]);
  });
  test('columns, beams and a slab drawn as rectangles; the slab tells its free side, and with the snaps off the point is free', async ({ pro: page }) => {
    await levelsOnly(page);
    await page.getByTestId('building-columns-draw').click();
    for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) {
      await click(page, x - 0.15, y - 0.15, 0);
      await click(page, x + 0.15, y + 0.15, 0);
    }
    await expect.poll(async () => (await model(page)).elements.length).toBe(4);
    await page.getByTestId('plan-draw-exit').click();

    await page.getByTestId('building-tab-beams').click();
    await page.getByTestId('building-beams-draw').click();
    await expect(page.getByTestId('plan-draw-mode-rect')).toHaveAttribute('aria-checked', 'true');
    for (const [a, b] of [[[0, -0.1], [6, 0.1]], [[5.9, 0], [6.1, 5]], [[-0.1, 0], [0.1, 5]]] as const) {
      await click(page, a[0], a[1], 3);
      await click(page, b[0], b[1], 3);
    }
    await expect.poll(async () => (await model(page)).elements.length).toBe(7);
    await page.getByTestId('plan-draw-exit').click();

    await page.getByTestId('building-tab-slabs').click();
    await expect(page.getByTestId('building-storey-borrowed'), 'no template laid: nothing borrowed').toHaveText(/./);
    await page.getByTestId('building-slabs-draw').click();
    await expect(page.getByTestId('plan-draw-level')).toContainText('N1');
    await expect(page.getByTestId('plan-draw-mode-panel')).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('plan-draw-mode-rect').click();
    await click(page, 0.1, 0.1, 3);
    const hover = await at(page, 5.9, 4.9, 3);
    await page.mouse.move(hover.x, hover.y);
    await page.mouse.move(hover.x + 1, hover.y);
    await expect(page.getByTestId('plan-draw-free-edge'), 'the side with no beam, before the click').toHaveCount(1);
    await page.mouse.click(hover.x, hover.y);
    await expect.poll(async () => (await model(page)).groups?.find(([, g]) => g.data?.kind === 'slab')?.[1].data?.edges).toEqual(['beam', 'beam', 'free', 'beam']);

    await page.getByTestId('plan-snap-on').click();
    await expect(page.getByTestId('plan-snap-on')).toHaveAttribute('aria-pressed', 'false');
    const near = await at(page, 6.03, 0.04, 3);
    await page.mouse.move(near.x, near.y);
    await page.mouse.move(near.x + 1, near.y);
    await expect(page.getByTestId('plan-draw-snap'), 'nothing captures the point').toHaveCount(0);
    await page.keyboard.press('F3');
    await page.mouse.move(near.x, near.y);
    await expect(page.getByTestId('plan-draw-snap')).toHaveCount(1);

    // On the level above, a box over the whole bay does not take the columns of the storey below, hidden under it.
    await page.getByTestId('plan-draw-exit').click();
    await page.getByTestId('plan-view-up').click();
    await page.getByTestId('pr-select').click();
    await page.getByTestId('select-mode-elements').click();
    const [p0, p1] = [await at(page, -1, -1, 3), await at(page, 7, 6, 3)];
    await page.mouse.move(p0.x, p1.y);
    await page.mouse.down();
    await page.mouse.move((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, { steps: 4 });
    await page.mouse.move(p1.x, p0.y, { steps: 4 });
    await page.mouse.up();
    const snap = await model(page);
    const z = new Map(snap.nodes.map(([id, n]) => [id, n.z ?? 0]));
    const columns = snap.elements.filter(([, e]) => z.get(e.nodeI) !== z.get(e.nodeJ)).map(([id]) => id);
    const taken = await page.evaluate(() => window.__stabileo.selection());
    expect(columns.length).toBe(4);
    expect(taken.filter((id) => columns.includes(id))).toEqual([]);
    await page.getByTestId('plan-view-down').click();
    await page.mouse.move(p0.x, p1.y);
    await page.mouse.down();
    await page.mouse.move(p1.x, p0.y, { steps: 6 });
    await page.mouse.up();
    await expect.poll(async () => (await page.evaluate(() => window.__stabileo.selection())).length, 'on its own storey the same box takes them').toBeGreaterThan(0);
  });
  test('a wall drawn as a long rectangle with the column tool reaches the columns and stands its storey', async ({ pro: page }) => {
    await levelsOnly(page);
    await page.getByTestId('building-columns-draw').click();
    for (const [x, y] of [[0, 0], [6, 0]] as const) { await click(page, x - 0.15, y - 0.15, 0); await click(page, x + 0.15, y + 0.15, 0); }
    await expect.poll(async () => (await model(page)).elements.length).toBe(2);
    // Same tool: a rectangle much longer than it is thick goes as a wall.
    await click(page, 0.15, -0.1, 0);
    await click(page, 5.85, 0.1, 0);
    await expect.poll(async () => (await model(page)).groups?.find(([, g]) => g.data?.kind === 'wall')?.[1].data).toMatchObject({ kind: 'wall', levelFrom: expect.any(String), levelTo: expect.any(String) });
    const m = await model(page);
    expect(m.elements.length, 'the columns are cut to share the wall’s mesh').toBeGreaterThan(2);
  });

  test('on a template, a click inside each column and between the lines of each wall captures them, and the bar switches kinds', async ({ pro: page }) => {
    const rect = (x: number, y: number) => dxfLwPolyline('COLS', [[x - 0.15, y - 0.15], [x + 0.15, y - 0.15], [x + 0.15, y + 0.15], [x - 0.15, y + 0.15]], true);
    const walls = [
      dxfLine('MUROS', 0.15, -0.15, 5.85, -0.15), dxfLine('MUROS', 0.15, 0.05, 5.85, 0.05),
      dxfLine('MUROS', 0.15, 5.15, 5.85, 5.15), dxfLine('MUROS', 0.15, 4.95, 5.85, 4.95),
      dxfLine('MUROS', -0.15, 0.15, -0.15, 4.85), dxfLine('MUROS', 0.05, 0.15, 0.05, 4.85),
      dxfLine('MUROS', 6.15, 0.15, 6.15, 4.85), dxfLine('MUROS', 5.95, 0.15, 5.95, 4.85),
    ];
    const dxf = buildDxf({ insunits: 6, layers: ['COLS', 'MUROS'], entities: [rect(0, 0), rect(6, 0), rect(6, 5), rect(0, 5), ...walls].join('\n') });
    await page.getByTestId('pr-stage-model').click();
    await ribbonCmd(page, 'building');
    await page.getByTestId('grid-heights').fill('3');
    await page.getByTestId('grid-generate-levels').click();
    await page.getByTestId('underlay-file').setInputFiles({ name: 'walls.dxf', mimeType: 'application/dxf', buffer: Buffer.from(dxf) });
    await page.getByTestId('underlay-unit').selectOption('m');
    await page.getByTestId('underlay-level').selectOption({ label: 'N0' });
    await page.getByTestId('underlay-lay').click();
    await page.getByTestId('grid-open-building').click();
    const shift = await page.evaluate(() => { const u = JSON.parse(window.__stabileo.serializeProject()).snapshot.underlays[0]; return { x: u.dx, y: u.dy }; });
    const X = (x: number) => x + shift.x, Y = (y: number) => y + shift.y;
    const r6 = (v: number) => Math.round(v * 1e6) / 1e6 + 0;

    await page.getByTestId('building-columns-draw').click();
    await page.getByTestId('plan-draw-mode-capture').click();
    for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) await click(page, X(x + 0.06), Y(y + 0.09), 0);
    await expect.poll(async () => (await model(page)).groups?.filter(([, g]) => g.data?.kind === 'column').length).toBe(4);
    await expect(page.getByTestId('plan-draw-last')).toContainText('C4');
    let m = await model(page);
    expect(m.nodes.filter(([, n]) => (n.z ?? 0) === 0).map(([, n]) => [r6(n.x - shift.x), r6(n.y - shift.y)]), 'each on the centre of its outline').toEqual([[0, 0], [6, 0], [6, 5], [0, 5]]);

    await page.keyboard.press('b');
    await expect(page.getByTestId('plan-draw-kind-beam')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('building-tab-beams'), 'the panel follows').toHaveAttribute('aria-selected', 'true');
    await page.getByTestId('plan-draw-mode-capture').click();
    const inWall = await at(page, X(3), Y(-0.05), 3);
    await page.mouse.move(inWall.x, inWall.y);
    await page.mouse.move(inWall.x + 1, inWall.y);
    await expect(page.getByTestId('plan-draw-frames'), 'the two columns it frames into').toHaveCount(2);
    await page.mouse.click(inWall.x, inWall.y);
    await click(page, X(3), Y(5.05), 3);
    await expect.poll(async () => (await model(page)).elements.length).toBe(6);
    m = await model(page);
    const pos = new Map(m.nodes);
    const tops = (ids: number[]) => ids.map((id) => { const n = pos.get(id)!; return [r6(n.x - shift.x), r6(n.y - shift.y), n.z ?? 0]; });
    expect(tops([m.elements[4]![1].nodeI, m.elements[4]![1].nodeJ]), 'from column to column, at its ceiling').toEqual([[0, 0, 3], [6, 0, 3]]);

    await page.getByTestId('plan-draw-mode-rect').click();
    await page.getByTestId('plan-snap-on').click();
    await expect(page.getByTestId('plan-snap-on')).toHaveAttribute('aria-pressed', 'false');
    await click(page, X(2.9), Y(0.3), 3);
    await click(page, X(3.1), Y(4.7), 3);
    await expect.poll(async () => (await model(page)).elements.length, 'the beams it falls short of are reached and cut').toBe(9);
    m = await model(page);
    const last = m.elements[m.elements.length - 1]![1];
    const pos2 = new Map(m.nodes);
    const [ni, nj] = [last.nodeI, last.nodeJ].map((id) => { const n = pos2.get(id)!; return [n.x - shift.x, n.y - shift.y]; });
    expect([ni![1], nj![1]].map(r6), 'on the axes of the two beams').toEqual([0, 5]);
    for (const n of [ni!, nj!]) expect(Math.abs(n[0]! - 3), 'where it was drawn, to the free point’s centimetre').toBeLessThan(0.011);
  });

  test('a flat beam inside the slab, a waffle slab by a click in its panel, raised; a stair by its walking line, typed, with its section', async ({ pro: page }) => {
    await levelsOnly(page);
    await page.getByTestId('building-columns-draw').click();
    for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) {
      await click(page, x - 0.15, y - 0.15, 0);
      await click(page, x + 0.15, y + 0.15, 0);
    }
    await expect.poll(async () => (await model(page)).elements.length).toBe(4);
    await page.getByTestId('plan-draw-exit').click();

    await page.getByTestId('building-tab-beams').click();
    await page.getByTestId('building-beams-draw').click();
    await page.getByTestId('plan-draw-beam-typology').selectOption('flat');
    await expect(page.getByTestId('plan-draw-height-flat'), 'a flat beam is as deep as the slab').toBeVisible();
    await click(page, 0, -0.1, 3); await click(page, 6, 0.1, 3);
    await page.getByTestId('plan-draw-beam-typology').selectOption('dropped');
    for (const [a, b] of [[[5.9, 0], [6.1, 5]], [[0, 4.9], [6, 5.1]], [[-0.1, 0], [0.1, 5]]] as const) {
      await click(page, a[0], a[1], 3);
      await click(page, b[0], b[1], 3);
    }
    await expect.poll(async () => (await model(page)).groups?.filter(([, g]) => g.data?.kind === 'beam').length).toBe(4);
    const beams = (await model(page)).groups!.filter(([, g]) => g.data?.kind === 'beam').map(([, g]) => g.data?.typology);
    expect(beams).toEqual(['flat', 'dropped', 'dropped', 'dropped']);
    await page.getByTestId('plan-draw-exit').click();

    await page.getByTestId('building-tab-slabs').click();
    await page.getByTestId('building-slabs-draw').click();
    await page.getByTestId('plan-draw-slab-typology').selectOption('waffle');
    await expect(page.getByTestId('plan-draw-ribs-h')).toBeVisible();
    await page.getByTestId('plan-draw-rise').fill('-5');
    await page.getByTestId('plan-draw-rise').press('Enter');
    await click(page, 2, 2, 3);
    await expect.poll(async () => (await model(page)).groups?.find(([, g]) => g.data?.kind === 'slab')?.[1].data?.typology).toBe('waffle');
    const slab = (await model(page)).groups!.find(([, g]) => g.data?.kind === 'slab')![1].data!;
    const surface = slab.surface as { face?: string; rise?: number };
    expect(surface.rise).toBeCloseTo(-0.05, 6);
    expect(surface.face).toBe('top');

    await page.getByTestId('plan-draw-kind-load').click();
    await page.getByTestId('plan-draw-mode-line').click();
    await page.getByTestId('plan-draw-load-value').fill('6');
    await page.getByTestId('plan-draw-load-value').press('Enter');
    await click(page, 1, 2.5, 3);
    await click(page, 5, 2.5, 3);
    const loadDef = async () => (await model(page)).groups?.find(([, g]) => g.kind === 'floorLoad' && (g.data as { drawn?: unknown } | undefined)?.drawn)?.[1].data as { q: number; drawn: { kind: string; value: number } } | undefined;
    await expect.poll(async () => (await loadDef())?.drawn).toEqual({ kind: 'line', value: 6 });
    expect((await loadDef())!.q, 'spread over a 15 cm strip').toBeCloseTo(40, 6);
    await page.getByTestId('plan-draw-exit').click();

    await page.getByTestId('building-tab-stairs').click();
    await page.getByTestId('building-stairs-draw').click();
    await click(page, 1, 1, 0);
    await page.keyboard.type('@4.5;0');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('building-stair-preview'), 'the section grows as it is drawn').toBeVisible();
    const risers = page.locator('[data-testid^="building-stair-risers-"]');
    await expect.poll(async () => (await risers.evaluateAll((els) => els.map((e) => Number((e as HTMLInputElement).value)))).reduce((a, b) => a + b, 0), 'the rise in risers of about 17.5 cm, the pointer the next corner').toBe(17);
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await model(page)).groups?.filter(([, g]) => g.data?.kind === 'stair').length).toBe(1);
    await expect(page.getByTestId('building-stairs-placed')).toContainText('E1');
    await page.getByTestId('building-stair-as-loads').click();
    await expect(page.getByTestId('building-stair-as-loads')).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('building-stair-as-plates').click();

    await expect(page.getByTestId('building-stairs-draw'), 'the stair tool stays on after a stair is placed, its button pressed').toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('drafting-aids'), 'the aids sit on the status bar while drawing').toBeVisible();
    const polar = page.getByTestId('aid-polar');
    const was = await polar.getAttribute('aria-pressed');
    await page.keyboard.press('F10');
    await expect(polar).not.toHaveAttribute('aria-pressed', was!);
  });

  test('each step lists what it drew, to rename, pick and edit again: a beam\'s typology, a slab\'s type, a stair\'s width, a column\'s profile', async ({ pro: page }) => {
    await levelsOnly(page);
    await page.getByTestId('building-columns-draw').click();
    for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) {
      await click(page, x - 0.15, y - 0.15, 0);
      await click(page, x + 0.15, y + 0.15, 0);
    }
    await expect.poll(async () => (await model(page)).elements.length).toBe(4);
    await page.getByTestId('plan-draw-exit').click();
    await page.getByTestId('building-tab-beams').click();
    await page.getByTestId('building-beams-draw').click();
    for (const [a, b] of [[[0, -0.1], [6, 0.1]], [[5.9, 0], [6.1, 5]], [[0, 4.9], [6, 5.1]], [[-0.1, 0], [0.1, 5]]] as const) {
      await click(page, a[0], a[1], 3);
      await click(page, b[0], b[1], 3);
    }
    await expect.poll(async () => (await model(page)).groups?.filter(([, g]) => g.data?.kind === 'beam').length).toBe(4);
    await page.getByTestId('plan-draw-exit').click();
    await page.getByTestId('building-tab-slabs').click();
    await page.getByTestId('building-slabs-draw').click();
    await click(page, 3, 2.5, 3);
    await expect.poll(async () => (await model(page)).groups?.filter(([, g]) => g.data?.kind === 'slab').length).toBe(1);
    await page.getByTestId('plan-draw-exit').click();

    const group = async (name: string) => (await model(page)).groups?.find(([, g]) => (g as { name?: string }).name === name)?.[1];
    await page.getByTestId('building-tab-beams').click();
    await expect(page.getByTestId('building-beam-list')).toBeVisible();
    await page.getByTestId('beam-open-V1').click();
    await page.getByTestId('beam-typology-V1').selectOption('inverted');
    await expect.poll(async () => (await group('V1'))?.data?.typology, 'placed again as an inverted beam').toBe('inverted');
    await page.getByTestId('beam-name-V1').fill('VA');
    await page.getByTestId('beam-name-V1').press('Enter');
    await expect.poll(async () => (await group('VA'))?.data?.kind).toBe('beam');
    await page.getByTestId('beam-select-V2').click();
    await expect(page.getByTestId('beam-typology-V2'), 'picked in the model, its fold opens').toBeVisible();

    await page.getByTestId('building-tab-slabs').click();
    await page.getByTestId('slab-open-L1').click();
    await page.getByTestId('slab-typology-L1').selectOption('waffle');
    await expect.poll(async () => (await group('L1'))?.data?.typology).toBe('waffle');
    await expect(page.getByTestId('slab-ribs-h-L1'), 'a waffle takes its ribs, not a thickness').toBeVisible();

    await page.getByTestId('building-tab-stairs').click();
    await page.getByTestId('building-stairs-draw').click();
    await click(page, 1, 7, 0);
    await page.keyboard.type('@4.5;0');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await model(page)).groups?.filter(([, g]) => g.data?.kind === 'stair').length).toBe(1);
    await page.getByTestId('plan-draw-exit').click();
    await page.getByTestId('stair-open-E1').click();
    await expect(page.getByTestId('stair-preview-E1')).toBeVisible();
    await expect(page.getByTestId('stair-apply-E1'), 'nothing to apply until a value changes').toBeDisabled();
    await page.getByTestId('stair-width-E1').fill('150');
    await page.getByTestId('stair-width-E1').press('Enter');
    await page.getByTestId('stair-apply-E1').click();
    await expect.poll(async () => ((await group('E1'))?.data?.circulation as { width?: number } | undefined)?.width).toBeCloseTo(1.5, 6);

    await page.getByTestId('building-tab-columns').click();
    await page.getByTestId('column-open-C1').click();
    await page.getByTestId('column-typology-C1').selectOption('steel');
    await expect.poll(async () => (await group('C1'))?.data?.typology).toBe('steel');
    await expect(page.getByTestId('column-profile-C1-family'), 'a steel column shows its profile').toBeVisible();
  });

  test('the selection edits what was drawn: a beam between two slabs asks which stays, an end is released, a beam is extended to a picked point', async ({ pro: page }) => {
    await levelsOnly(page);
    await page.getByTestId('building-columns-draw').click();
    for (const [x, y] of [[0, 0], [3, 0], [6, 0], [6, 5], [3, 5], [0, 5]] as const) {
      await click(page, x - 0.15, y - 0.15, 0);
      await click(page, x + 0.15, y + 0.15, 0);
    }
    await expect.poll(async () => (await model(page)).elements.length).toBe(6);
    await page.getByTestId('plan-draw-exit').click();
    await page.getByTestId('building-tab-beams').click();
    await page.getByTestId('building-beams-draw').click();
    for (const [a, b] of [[[0, -0.1], [6, 0.1]], [[0, 4.9], [6, 5.1]], [[-0.1, 0], [0.1, 5]], [[5.9, 0], [6.1, 5]], [[2.9, 0], [3.1, 5]]] as const) {
      await click(page, a[0], a[1], 3);
      await click(page, b[0], b[1], 3);
    }
    await expect.poll(async () => (await model(page)).groups?.filter(([, g]) => g.data?.kind === 'beam').length).toBe(5);
    await page.getByTestId('plan-draw-exit').click();
    await page.getByTestId('building-tab-review').click();
    await expect(page.getByTestId('building-issue-panelWithoutSlab'), 'the two panels the beams close, still without slab').toHaveCount(2);
    await page.getByTestId('building-tab-slabs').click();
    await page.getByTestId('building-slabs-draw').click();
    const over = await at(page, 1.5, 2.5, 3);
    await page.mouse.move(over.x, over.y); await page.mouse.move(over.x + 1, over.y);
    await expect(page.getByTestId('plan-draw-empty-panel'), 'each empty panel marked while slabs are placed by panel').toHaveCount(2);
    await click(page, 1.5, 2.5, 3);
    await page.mouse.move(over.x + 2, over.y);
    await expect(page.getByTestId('plan-draw-empty-panel')).toHaveCount(1);
    await click(page, 4.5, 2.5, 3);
    await expect.poll(async () => (await model(page)).groups?.filter(([, g]) => g.data?.kind === 'slab').length).toBe(2);
    await page.getByTestId('plan-draw-exit').click();
    await page.getByTestId('building-tab-review').click();
    await expect(page.getByTestId('building-issue-panelWithoutSlab')).toHaveCount(0);

    const groups = async (kind: string) => (await model(page)).groups!.filter(([, g]) => g.data?.kind === kind).map(([, g]) => (g as unknown as { name: string }).name);
    await page.getByTestId('pr-select').click();
    await page.getByTestId('select-mode-elements').click();
    await click(page, 3, 2.5, 3);
    await expect(page.getByTestId('building-selection')).toBeVisible();
    await expect(page.getByTestId('building-selection-names')).toHaveText('V5');
    const [first] = await groups('slab');
    await page.getByTestId('edit-delete').click();
    await expect(page.getByTestId('edit-which-slab')).toBeVisible();
    await page.getByTestId(`edit-keep-${first}`).click();
    await expect.poll(() => groups('slab')).toEqual([first]);
    await expect.poll(() => groups('beam')).toEqual(['V1', 'V2', 'V3', 'V4']);

    await click(page, 1.5, 5, 3);
    await expect(page.getByTestId('building-selection-names')).toHaveText('V2');
    await page.getByTestId('edit-release-0').check();
    await expect(page.getByTestId('edit-done')).toBeVisible();
    await expect.poll(async () => (await model(page)).elements.some(([, e]) => {
      const r = (e as { releaseI?: { my?: boolean }; releaseJ?: { my?: boolean } });
      return !!(r.releaseI?.my || r.releaseJ?.my);
    })).toBe(true);

    await ribbonCmd(page, 'building');
    await page.getByTestId('building-tab-beams').click();
    await page.getByTestId('building-beams-draw').click();
    await page.getByTestId('plan-draw-mode-axis').click();
    await click(page, 0, 1, 3);
    await click(page, 1.5, 1, 3);
    await expect.poll(() => groups('beam')).toHaveLength(5);
    await page.getByTestId('plan-draw-exit').click();
    await page.getByTestId('pr-select').click();
    await click(page, 0.75, 1, 3);
    await expect(page.getByTestId('building-selection-names')).toHaveText('V5');
    await page.getByTestId('edit-extend').click();
    await expect(page.getByTestId('plan-pick-bar')).toBeVisible();
    await click(page, 6, 1.05, 3);
    await expect(page.getByTestId('plan-pick-bar')).toHaveCount(0);
    await expect(page.getByTestId('edit-done')).toContainText('V5');
    const m = await model(page);
    const pos = new Map(m.nodes);
    const v5 = m.groups!.find(([, g]) => (g as unknown as { name: string }).name === 'V5')![1] as unknown as { members: { elements: number[] } };
    const xs = v5.members.elements.flatMap((id) => { const e = m.elements.find(([k]) => k === id)![1]; return [pos.get(e.nodeI)!.x, pos.get(e.nodeJ)!.x]; });
    expect(Math.max(...xs), 'it reaches the beam on the far side').toBeGreaterThan(5.8);

    const v5y = async () => {
      const mm = await model(page);
      const p = new Map(mm.nodes);
      const g = mm.groups!.find(([, x]) => (x as unknown as { name: string }).name === 'V5')![1] as unknown as { members: { elements: number[] } };
      const e = mm.elements.find(([k]) => k === g.members.elements[0])![1];
      return p.get(e.nodeI)!.y;
    };
    const y0 = await v5y();
    await expect(page.getByTestId('plan-grip-mid'), 'grips on the beam selected').toBeVisible();
    await page.getByTestId('plan-grip-mid').click();
    await expect(page.getByTestId('plan-pick-bar')).toBeVisible();
    await page.keyboard.type('@0;0.5');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('plan-pick-bar')).toHaveCount(0);
    await expect.poll(async () => Math.round(((await v5y()) - y0) * 1000) / 1000, 'moved half a metre by its middle grip').toBe(0.5);
  });

  test('a boundary closes a panel without stiffness, and a joist slab placed there runs across the beam clicked', async ({ pro: page }) => {
    await levelsOnly(page);
    await page.getByTestId('building-columns-draw').click();
    for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) {
      await click(page, x - 0.15, y - 0.15, 0);
      await click(page, x + 0.15, y + 0.15, 0);
    }
    await expect.poll(async () => (await model(page)).elements.length).toBe(4);
    await page.getByTestId('plan-draw-exit').click();
    await page.getByTestId('building-tab-beams').click();
    await page.getByTestId('building-beams-draw').click();
    for (const [a, b] of [[[0, -0.1], [6, 0.1]], [[5.9, 0], [6.1, 5]], [[-0.1, 0], [0.1, 5]]] as const) {
      await click(page, a[0], a[1], 3);
      await click(page, b[0], b[1], 3);
    }
    await page.getByTestId('plan-draw-mode-axis').click();
    await page.getByTestId('plan-draw-beam-typology').selectOption('boundary');
    await click(page, 0, 5, 3);
    await click(page, 6, 5, 3);
    await page.keyboard.press('Escape');
    const bars = (await model(page)).elements.length;
    await expect.poll(async () => (await model(page)).groups?.filter(([, g]) => g.data?.typology === 'boundary').length).toBe(1);
    expect((await model(page)).elements.length, 'a boundary adds no bar').toBe(bars);
    await expect(page.getByTestId('plan-draw-bar'), 'Esc stops drawing, with a select of the bar still focused').toBeHidden();
    await expect(page.getByTestId('boundary-row-Z1')).toBeVisible();

    await page.getByTestId('building-tab-slabs').click();
    await page.getByTestId('building-slabs-draw').click();
    await page.getByTestId('plan-draw-slab-typology').selectOption('joist');
    await click(page, 3, 2.5, 3);
    await expect(page.getByTestId('plan-pick-bar'), 'it asks for the beam the joists rest on').toBeVisible();
    await click(page, 3, 0, 3);
    await expect(page.getByTestId('plan-pick-bar')).toHaveCount(0);
    const slab = (await model(page)).groups!.find(([, g]) => g.data?.kind === 'slab')![1].data as { edges: string[]; ribs: { direction: string } };
    expect(slab.ribs.direction, 'across the beam along x').toBe('y');
    expect(slab.edges.filter((e) => e === 'free'), 'the boundary side is free').toHaveLength(1);
  });

  test('a right click stops drawing and a button takes it up again; a slab picked in plan shows what carries it; the foundation level goes under the storeys', async ({ pro: page }) => {
    await levelsOnly(page);
    await page.getByTestId('building-columns-draw').click();
    for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) {
      await click(page, x - 0.15, y - 0.15, 0);
      await click(page, x + 0.15, y + 0.15, 0);
    }
    await expect(page.getByTestId('plan-draw-right-click')).toBeVisible();
    const mid = await at(page, 3, 7, 0);
    await page.mouse.click(mid.x, mid.y, { button: 'right' });
    await expect(page.getByTestId('plan-draw-bar')).toHaveCount(0);
    await expect(page.getByTestId('plan-draw-resume')).toBeVisible();
    await page.getByTestId('plan-draw-resume').click();
    await expect(page.getByTestId('plan-draw-kind-column')).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('plan-draw-kind-beam').click();
    for (const [a, b] of [[[0, -0.1], [6, 0.1]], [[5.9, 0], [6.1, 5]], [[-0.1, 0], [0.1, 5]]] as const) {
      await click(page, a[0], a[1], 3);
      await click(page, b[0], b[1], 3);
    }
    await page.getByTestId('plan-draw-kind-slab').click();
    await page.getByTestId('plan-draw-mode-rect').click();
    await click(page, 0.2, 0.2, 3);
    await click(page, 5.8, 5, 3);
    await expect.poll(async () => (await model(page)).groups?.filter(([, g]) => g.data?.kind === 'slab').length).toBe(1);
    const slab = (await model(page)).groups!.find(([, g]) => g.data?.kind === 'slab')![1].data as { edges: string[] };
    expect(slab.edges.filter((e) => e === 'free'), 'three sides on beams, one free').toHaveLength(1);
    await page.getByTestId('plan-draw-exit').click();
    await page.getByTestId('pr-select').click();
    await page.getByTestId('select-mode-shells').click();
    await click(page, 3, 2.5, 3);
    await expect(page.getByTestId('plan-slab-edge-held')).toHaveCount(3);
    await expect(page.getByTestId('plan-slab-edge-free')).toHaveCount(1);

    await ribbonCmd(page, 'building');
    await page.getByTestId('building-tab-storeys').click();
    await page.getByTestId('storey-foundation').fill('1.5');
    await page.getByTestId('storey-foundation').press('Enter');
    await expect.poll(async () => (await page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()) as { snapshot: { grid: { levels: Array<{ z: number; foundation?: boolean }> } } })).snapshot.grid.levels.find((l) => l.foundation)?.z).toBe(-1.5);
  });

  test('the view\'s button takes the figure of what is drawn and stops it; a click on a stair in plan takes the stair, not the slab over it', async ({ pro: page }) => {
    await levelsOnly(page);
    await page.getByTestId('building-columns-draw').click();
    await expect(page.getByTestId('pointer-mode')).toHaveAttribute('data-mode', 'draw-column');
    await expect(page.getByTestId('building-columns-draw'), 'the panel\'s button pressed while it draws').toHaveAttribute('aria-pressed', 'true');
    for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) {
      await click(page, x - 0.15, y - 0.15, 0);
      await click(page, x + 0.15, y + 0.15, 0);
    }
    await page.getByTestId('plan-draw-kind-beam').click();
    await expect(page.getByTestId('pointer-mode')).toHaveAttribute('data-mode', 'draw-beam');
    await expect(page.getByTestId('plan-draw-right-drag'), 'the bar says a right drag moves the view').toBeVisible();
    const before = await at(page, 0, 0, 0);
    await page.mouse.move(before.x + 40, before.y - 200);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(before.x + 120, before.y - 200, { steps: 6 });
    await page.mouse.up({ button: 'right' });
    await expect(page.getByTestId('plan-draw-bar'), 'a right drag moves the view and keeps drawing').toBeVisible();
    await expect.poll(async () => (await at(page, 0, 0, 0)).x - before.x).toBeGreaterThan(40);
    for (const [a, b] of [[[0, -0.1], [6, 0.1]], [[5.9, 0], [6.1, 5]], [[-0.1, 0], [0.1, 5]], [[0, 4.9], [6, 5.1]]] as const) {
      await click(page, a[0], a[1], 3);
      await click(page, b[0], b[1], 3);
    }
    await page.getByTestId('plan-draw-kind-slab').click();
    await click(page, 3, 2.5, 3);
    await expect.poll(async () => (await model(page)).groups?.filter(([, g]) => g.data?.kind === 'slab').length).toBe(1);
    await page.getByTestId('plan-draw-kind-stair').click();
    await click(page, 1, 1.2, 0);
    await click(page, 5, 1.2, 0);
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await model(page)).groups?.filter(([, g]) => g.data?.kind === 'stair').length).toBe(1);
    await page.getByTestId('pointer-mode').click();
    await expect(page.getByTestId('plan-draw-bar'), 'a click on the view\'s button stops drawing').toHaveCount(0);

    const ids = async () => { const g = (await model(page)).groups!; return { stair: g.find(([, x]) => x.data?.kind === 'stair')![0], slab: g.find(([, x]) => x.data?.kind === 'slab')![0] }; };
    const { stair, slab } = await ids();
    await page.getByTestId('pr-select').click();
    await page.getByTestId('select-mode-shells').click();
    await click(page, 3, 1.2, 0);
    await expect.poll(async () => (await page.evaluate(() => window.__stabileo.plateSelection())).plates, 'the stair under the ceiling\'s slab').toEqual([stair]);
    await click(page, 3, 3.8, 3);
    await expect.poll(async () => (await page.evaluate(() => window.__stabileo.plateSelection())).plates, 'the slab where there is no stair').toEqual([slab]);
  });

  test('the drawing follows the step opened, and Esc stops it with the panel\'s button still focused; a left drag moves the view without drawing', async ({ pro: page }) => {
    await levelsOnly(page);
    await page.getByTestId('building-columns-draw').click();
    await click(page, -0.15, -0.15, 0);
    await page.getByTestId('building-tab-beams').click();
    await expect(page.getByTestId('plan-draw-kind-beam'), 'the beams step draws beams').toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('building-beams-draw')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('building-tab-slabs').click();
    await expect(page.getByTestId('plan-draw-kind-slab')).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('building-tab-storeys').click();
    await expect(page.getByTestId('plan-draw-bar'), 'the storeys draw nothing on the plan').toHaveCount(0);

    await page.getByTestId('building-tab-columns').click();
    await page.getByTestId('building-columns-draw').click();
    await expect(page.getByTestId('building-columns-draw')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('plan-draw-bar'), 'Esc stops drawing').toHaveCount(0);
    await expect(page.getByTestId('pointer-mode')).not.toHaveAttribute('data-mode', /^draw-/);

    await page.getByTestId('building-tab-stairs').click();
    await page.getByTestId('building-stairs-draw').click();
    await click(page, 1, 1.2, 0);
    await click(page, 5, 1.2, 0);
    await page.getByTestId('building-stairs-draw').focus();
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await model(page)).groups?.filter(([, g]) => g.data?.kind === 'stair').length, 'Enter closes the stair, not the focused button').toBe(1);
    await expect(page.getByTestId('building-stairs-draw')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');

    await page.getByTestId('building-tab-columns').click();
    await page.getByTestId('building-columns-draw').click();
    const before = await at(page, 0, 0, 0);
    await page.mouse.move(before.x + 40, before.y - 200);
    await page.mouse.down();
    await page.mouse.move(before.x + 140, before.y - 200, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => (await at(page, 0, 0, 0)).x - before.x).toBeGreaterThan(40);
    await page.keyboard.press('Escape');
    expect((await model(page)).groups?.filter(([, g]) => g.data?.kind === 'column') ?? [], 'a drag places nothing').toHaveLength(0);
  });

  test('a slab in a panel open on one side rests on its wall and beams and shows its free side; a hole by rectangle; a door in a wall flush with the columns, from the plan and from its fold', async ({ pro: page }) => {
    await levelsOnly(page);
    await page.getByTestId('building-columns-draw').click();
    for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) {
      await click(page, x - 0.15, y - 0.15, 0);
      await click(page, x + 0.15, y + 0.15, 0);
    }
    // A wall flush with the left columns' outer faces, drawn as a long rectangle with the column tool.
    await click(page, -0.15, 0, 0);
    await click(page, 0, 5, 0);
    await expect.poll(async () => (await model(page)).groups?.filter(([, g]) => g.data?.kind === 'wall').length).toBe(1);
    await page.getByTestId('plan-draw-kind-beam').click();
    await expect(page.getByTestId('plan-draw-beam-typology').locator('option[value="edge"]'), 'no «edge» typology: any beam drawn at the edge is one').toHaveCount(0);
    for (const [a, b] of [[[0, -0.1], [6, 0.1]], [[0, 4.9], [6, 5.1]]] as const) {
      await click(page, a[0], a[1], 3);
      await click(page, b[0], b[1], 3);
    }
    await page.getByTestId('building-tab-slabs').click();
    await expect(page.getByTestId('plan-draw-kind-slab')).toHaveAttribute('aria-checked', 'true');
    await click(page, 3, 2.5, 3);
    await expect.poll(async () => (await model(page)).groups?.filter(([, g]) => g.data?.kind === 'slab').length, 'the panel open on its right closes between the columns').toBe(1);
    await expect(page.getByTestId('plan-slab-edge-free'), 'its one free side dashed on the plan').toHaveCount(1);
    await page.getByTestId('plan-draw-mode-holeRect').click();
    await click(page, 2, 2, 3);
    await click(page, 3, 3, 3);
    await expect.poll(async () => ((await model(page)).groups?.find(([, g]) => g.data?.kind === 'slab')?.[1].data?.surface as { loops?: number[] } | undefined)?.loops?.length, 'a hole by two corners').toBe(2);
    await page.keyboard.press('Escape');
    await page.getByTestId('slab-open-L1').click();
    await expect(page.getByTestId('slab-rest-L1')).toHaveAttribute('data-rest', 'freeEdges');
    await expect(page.getByTestId('slab-noholes-L1')).toBeVisible();

    await page.getByTestId('building-tab-columns').click();
    await page.getByTestId('building-columns-draw').click();
    await page.getByTestId('plan-draw-mode-opening').click();
    await click(page, -0.075, 2, 0);
    await click(page, -0.075, 2.9, 0);
    const openings = async () => ((await model(page)).groups?.find(([, g]) => g.data?.kind === 'wall')?.[1].data?.openings as unknown[] | undefined)?.length ?? 0;
    await expect.poll(openings, 'a door by two points along the wall').toBe(1);
    await page.keyboard.press('Escape');
    await page.getByTestId('wall-open-M1').click();
    await page.getByTestId('wall-add-window-M1').click();
    await expect.poll(openings, 'and a window from its fold').toBe(2);
    await expect(page.getByTestId('wall-opening-width-M1-0')).toBeVisible();
  });

  test('a polygon slab over two walls in an L shows which sides rest while it is drawn, and the + on a free side rests it on the wall', async ({ pro: page }) => {
    await levelsOnly(page);
    await page.getByTestId('building-columns-draw').click();
    await page.getByTestId('plan-draw-mode-polyline').click();
    await click(page, 0, 5, 0);
    await click(page, 0, 0, 0);
    await click(page, 6, 0, 0);
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await model(page)).groups?.filter(([, g]) => g.data?.kind === 'wall').length).toBe(2);
    await page.getByTestId('building-tab-slabs').click();
    await page.getByTestId('plan-draw-mode-polygon').click();
    // Drawn 0.6 m off the left wall: the bottom side rests on the wall, the others are free.
    await click(page, 0.6, 0, 3);
    await click(page, 6, 0, 3);
    await click(page, 6, 5, 3);
    const hover = await at(page, 0.6, 5, 3);
    await page.mouse.move(hover.x, hover.y);
    await expect(page.getByTestId('plan-draw-held-edge').first(), 'the side on the wall, solid, while drawing').toBeAttached();
    await expect(page.getByTestId('plan-draw-free-edge').first()).toBeAttached();
    await click(page, 0.6, 5, 3);
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await model(page)).groups?.filter(([, g]) => g.data?.kind === 'slab').length).toBe(1);
    await page.keyboard.press('Escape');
    await page.getByTestId('slab-open-L1').click();
    await page.getByTestId('slab-select-L1').click();
    const grips = page.locator('[data-testid^="plan-grip-rest-"]');
    await expect(grips.first()).toBeVisible();
    const boxes = await grips.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { id: e.getAttribute('data-testid')!, x: r.x }; }));
    const left = boxes.reduce((a, b) => (b.x < a.x ? b : a));
    await page.getByTestId(left.id).click();
    const minX = async () => {
      const g = (await model(page)).groups?.find(([, x]) => x.data?.kind === 'slab');
      const ids = (g?.[1] as { members?: { nodes?: number[] } } | undefined)?.members?.nodes ?? [];
      const xs = (await model(page)).nodes.filter(([id]) => ids.includes(id)).map(([, n]) => n.x);
      return xs.length ? Math.min(...xs) : NaN;
    };
    await expect.poll(minX, 'its left side moved onto the wall').toBeCloseTo(0, 3);
    await expect(page.getByTestId('slab-rest-L1')).toHaveAttribute('data-rest', 'freeEdges');
  });
});
