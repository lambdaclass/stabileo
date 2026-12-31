import { BUILD_FEATURES } from './build-features';
import type { Page } from '@playwright/test';
import { test, expect, loadModel, releaseCore, solveModel } from './fixtures';
import { setDesignOption } from './design-options';
import { says, sheetNotice } from './sheet-notices';
if (BUILD_FEATURES.proRcSheets) {

  /**
   * The seven-storey concrete building solved as the app solves it and designed by the sheets with
   * chapter 18: opened from its gallery card no other row fails, the core's walls standing on the base the
   * card holds, and a column states its hoops against Ash and hx; with its core base released, the
   * core's ground-floor walls fail, for resting on a node, and so do the capacity shear of the beam the core
   * then twists and the joint of the column it meets, until one click holds the walls' bases; then M3 alone
   * fails, its edge over 0.2·f'c and too thin for boundary ties at the least spacing. The
   * balconies' deflection cannot be read from service combinations that carry the roof live load,
   * so each of the seven is refused for that reason alone.
   */
  test.use({ appLocale: 'en' });

  const BALCONIES = 7;

  async function slabsHoldBalconiesRefused(page: Page): Promise<void> {
    await expect(page.getByTestId('rc-open-slab')).toContainText(new RegExp(`\\b${BALCONIES} failing`));
    await page.getByTestId('rc-open-slab').click();
    const ws = page.getByTestId('rc-sheets-workspace');
    await ws.getByTestId('rc-tab-slab').click();
    await expect(ws.getByTestId('rc-row').first()).toBeVisible();
    await expect(ws.locator('[data-testid="rc-row"].st-fail')).toHaveCount(BALCONIES);
    const balconies = BUILD_FEATURES.proPlatesUnified ? await page.evaluate(() => {
      const snap = JSON.parse(window.__stabileo.serializeProject()).snapshot as {
        groups: [number, { members: { nodes?: number[]; quads?: number[] }; data?: { kind?: string } }][];
        nodes: [number, { x: number; y: number; z?: number }][];
        quads: [number, { nodes: number[] }][];
      };
      const nodes = new Map(snap.nodes), quads = new Map(snap.quads);
      return snap.groups.flatMap(([id, group]) => {
        if (group.data?.kind !== 'slab') return [];
        const ids = group.members.nodes?.length ? group.members.nodes : (group.members.quads ?? []).flatMap(q => quads.get(q)!.nodes);
        const points = ids.map(n => nodes.get(n)!);
        const xs = points.map(n => n.x), ys = points.map(n => n.y);
        if (Math.min(...xs) !== 16 || Math.max(...xs) !== 18 || Math.min(...ys) !== 0 || Math.max(...ys) !== 10) return [];
        const levels = [...new Set(points.map(n => n.z ?? 0))];
        return levels.length === 1 ? [{ id, level: levels[0]! }] : [];
      }).sort((a, b) => a.level - b.level);
    }) : null;
    if (balconies) expect(balconies.map(b => b.level)).toEqual([3.5, 6.5, 9.5, 12.5, 15.5, 18.5, 21.5]);
    const keys = balconies
      ? balconies.map(b => `slab:${b.id}`)
      : await ws.getByTestId('rc-row').evaluateAll(rows => rows.filter(r => /\bCant\.\s+15\s+2\.00 × 10\.00\b/.test((r as HTMLElement).innerText)).map(r => r.getAttribute('data-key')!));
    expect(keys).toHaveLength(BALCONIES);
    const placed = await page.evaluate((keys) => {
      const snap = JSON.parse(window.__stabileo.serializeProject()).snapshot as {
        groups: [number, { members: { nodes?: number[]; quads?: number[]; plates?: number[] } }][];
        nodes: [number, { x: number; y: number; z?: number }][];
        quads?: [number, { nodes: number[] }][];
        plates?: [number, { nodes: number[] }][];
      };
      const groups = new Map(snap.groups), nodes = new Map(snap.nodes), quads = new Map(snap.quads ?? []), plates = new Map(snap.plates ?? []);
      return keys.map((key) => {
        const group = groups.get(Number(/^slab:(\d+)$/.exec(key)?.[1]));
        if (!group) return { key, levels: [] as number[], box: [] as number[] };
        const ids = [...(group.members.nodes ?? []), ...(group.members.quads ?? []).flatMap(q => quads.get(q)?.nodes ?? []), ...(group.members.plates ?? []).flatMap(q => plates.get(q)?.nodes ?? [])];
        const points = ids.map(n => nodes.get(n)!);
        const xs = points.map(n => n.x), ys = points.map(n => n.y);
        return { key, levels: [...new Set(points.map(n => n.z ?? 0))], box: points.length ? [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] : [] };
      });
    }, keys);
    for (const b of placed) {
      expect(b.levels, `${b.key} lies on one level`).toHaveLength(1);
      expect(b.box, `${b.key} is the 2 × 10 m balcony`).toEqual([16, 18, 0, 10]);
    }
    expect(placed.map(b => b.levels[0]).sort((a, b) => a! - b!)).toEqual([3.5, 6.5, 9.5, 12.5, 15.5, 18.5, 21.5]);
    expect((await ws.locator('[data-testid="rc-row"].st-fail').evaluateAll(rows => rows.map(r => r.getAttribute('data-key')!))).sort()).toEqual([...keys].sort());
    for (const key of keys) {
      const balcony = ws.locator(`[data-testid="rc-row"][data-key="${key}"]`);
      await expect(balcony).toHaveCount(1);
      await expect(balcony.getByTestId('rc-row-status')).toHaveText('Needs a service reading with the roof load');
      await balcony.click();
      const bad = ws.getByTestId('rc-checks').locator('tr.bad');
      await expect(bad).toHaveCount(1);
      await expect(bad.locator('td').first()).toHaveText('Deflection: cannot be read from the service combinations with the roof live load');
      await expect(bad.locator('.st')).toHaveText('✗');
      await expect(bad.locator('td.n').nth(0)).toHaveText('');
      await expect(ws.getByTestId('rc-checks').getByRole('row').filter({ has: page.getByRole('cell', { name: 'Deflection', exact: true }) })).toHaveCount(0);
    }
    await page.keyboard.press('Escape');
  }

  async function expectNoAdoptedFootings(page: Page): Promise<void> {
    expect(await page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()).snapshot.footings ?? [])).toHaveLength(0);
    const open = page.getByTestId('rc-open-footing');
    await expect(open).toBeEnabled();
    await expect(open).toContainText(/\b0 failing · not adopted/);
    await open.click();
    const ws = page.getByTestId('rc-sheets-workspace');
    await expect(ws.getByTestId('rc-footing-layouts')).toBeVisible();
    await expect(ws.getByTestId('rc-foundation-none')).toBeVisible();
    await expect(ws.getByTestId('rc-foundation-adopted')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(ws).toHaveCount(0);
  }

  async function adoptFootings(page: Page): Promise<void> {
    const open = page.getByTestId('rc-open-footing');
    await open.click();
    const ws = page.getByTestId('rc-sheets-workspace');
    await ws.getByTestId('rc-foundation-view-footings').click();
    await ws.getByTestId('rc-foundation-adopt-footings').click();
    await expect(ws.getByTestId('rc-foundation-layout-footings').getByTestId('rc-foundation-adopted-tag')).toBeVisible();
    await expect(ws.getByTestId('rc-foundation-adopted')).toBeVisible();
    await expect(ws.getByTestId('rc-foundation-none')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(ws).toHaveCount(0);
    await open.click();
    await expect(ws.getByTestId('rc-foundation-adopted')).toBeVisible();
    const sheet = ws.locator('[data-testid="rc-row"][data-key^="footing:"]');
    const members = await sheet.count();
    const failing = await ws.locator('[data-testid="rc-row"].st-fail[data-key^="footing:"]').count();
    expect(members, 'the adopted layout lists its footings in the sheet').toBeGreaterThan(0);
    expect(await ws.locator('[data-testid="rc-row"]').count(), 'the footing sheet lists footings only').toBe(members);
    await page.keyboard.press('Escape');
    await expect(ws).toHaveCount(0);
    await expect(open).toHaveText(new RegExp(`(?:^|\\D)${members === 1 ? '1 member' : `${members} members`} · ${failing === 1 ? '1 failing' : `${failing} failing`}$`));
    await expect(open).not.toContainText('not adopted');
  }

  async function addServiceCombinations(page: Page): Promise<void> {
    const serviceCombos = () => page.evaluate(() => {
      const snap = JSON.parse(window.__stabileo.serializeProject()).snapshot as { combinations?: Array<{ name: string }> };
      return (snap.combinations ?? []).filter((c) => /^S\d+: /.test(c.name)).length;
    });
    expect(await serviceCombos()).toBe(0);
    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-cmd-loads').click();
    await page.getByTestId('load-tab-combos').click();
    await page.getByTestId('combo-gen-service').click();
    await page.getByRole('button', { name: 'Generate selected' }).click();
    await expect.poll(serviceCombos).toBeGreaterThan(0);
  }

  async function designSeismic(page: Page): Promise<void> {
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await expect(page.getByTestId('rc-sheets-panel')).toBeVisible();
    const mesh = page.getByTestId('rc-mesh-walls');
    if (await mesh.count()) {
      await mesh.click();
      await expect(mesh).toHaveCount(0, { timeout: 120_000 });
    }
    await expect(page.getByTestId('rc-design')).toBeEnabled({ timeout: 120_000 });
    await page.getByTestId('rc-design').click();
    await expect(page.getByTestId('rc-open-vertical')).toBeEnabled({ timeout: 120_000 }); // slow-ok: the sheets design every member and combination before the families open
    const covers = page.getByTestId('rc-covers-apply');
    if (await covers.count()) {
      await covers.click();
      await expect(says(page, 'covers')).toHaveCount(0);
    }
    await setDesignOption(page, 'seismic');
    await page.getByTestId('dd-inpres103-basis').selectOption('aci');
    const redesign = page.getByTestId('rc-redesign');
    if (await redesign.count()) await redesign.click();
    await expect(page.getByTestId('rc-redesign')).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByTestId('rc-building')).toHaveCount(0, { timeout: 180_000 }); // slow-ok: chapter 18 designs every column against the joints' beams again
    await expect(page.getByTestId('rc-open-vertical')).toBeEnabled();
  }

  test('@slow the seven-storey example designs with the seismic provisions; the balconies\' deflection is refused, and without unified plates so are the core walls and piers for their mesh', async ({ pro: page }) => {
    test.setTimeout(600_000);
    await expect.poll(() => page.evaluate(() => window.__stabileo?.solverReady() ?? false), { timeout: 60_000 }).toBe(true);
    await page.evaluate(() => window.__stabileoActions.loadExample('pro-edificio-7p', 'publishedGallery'));
    await expect.poll(() => page.evaluate(() => window.__stabileo.elementIds().length), { timeout: 60_000 }).toBeGreaterThan(0);
    await addServiceCombinations(page);
    await solveModel(page);

    await designSeismic(page);

    await slabsHoldBalconiesRefused(page);
    await expectNoAdoptedFootings(page);
    const unmeshed = BUILD_FEATURES.proPlatesUnified ? 0 : 21;
    for (const [f, n] of [['beam', 0], ['vertical', unmeshed]] as const) {
      const open = page.getByTestId(`rc-open-${f}`);
      await expect(open).toBeEnabled();
      await open.click();
      const family = page.getByTestId('rc-sheets-workspace');
      await expect(family.getByTestId(`rc-table-${f}`)).toBeVisible();
      await expect(family.getByTestId('rc-row').first()).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(open, `${f} rows`).toContainText(new RegExp(`\\b${n} failing`));
    }
    if (unmeshed) await expect(await sheetNotice(page, 'wallsNoMesh'), 'the three core walls, one shell along their base on each of the seven storeys').toContainText(/21 walls have fewer than two elements along their base/);
    else await expect(says(page, 'wallsNoMesh')).toHaveCount(0);

    await page.getByTestId('rc-open-vertical').click();
    const ws = page.getByTestId('rc-sheets-workspace');
    await ws.getByTestId('rc-tab-vertical').click();
    await expect(ws.locator('[data-testid="rc-row"].st-fail')).toHaveCount(unmeshed);
    if (unmeshed) {
      const walls = ws.locator('[data-testid="rc-row"][data-family="wall"]');
      await expect(walls).toHaveCount(unmeshed);
      await expect(walls.and(ws.locator('.st-fail'))).toHaveCount(unmeshed);
      for (const status of await walls.getByTestId('rc-row-status').allInnerTexts()) expect(status.trim()).toBe('Needs a finer wall mesh');
    }
    await expect(ws.getByTestId('rc-pier-row').filter({ hasText: 'Fails' })).toHaveCount(0);
    const refusedPiers = ws.getByTestId('rc-pier-row').filter({ has: page.getByTestId('rc-needs-input-tag') });
    await expect(refusedPiers, 'the core\'s pier on each of the seven storeys, built from the walls refused for their mesh').toHaveCount(unmeshed ? 7 : 0);
    for (const status of await refusedPiers.getByTestId('rc-row-status').allInnerTexts()) expect(status.trim()).toBe('Needs a finer wall mesh');
    await ws.locator('[data-testid="rc-row"][data-family="column"]').first().click();
    const checks = ws.getByTestId('rc-checks').first();
    await expect(checks).toContainText('§18.7.5.4');
    await expect(checks).toContainText('§18.7.5.2');
    await page.keyboard.press('Escape');
    await expect(ws).toHaveCount(0);
    await adoptFootings(page);
  });

  test('@slow the seven-storey building with its core released fails at its unheld core walls, and once they are held only where one needs a boundary element its thickness cannot tie', async ({ pro: page }) => {
    test.setTimeout(600_000);
    await loadModel(page, 'pro-edificio-7p');
    await releaseCore(page);
    await addServiceCombinations(page);
    await solveModel(page);
    await designSeismic(page);
    await expectNoAdoptedFootings(page);
    await expect(page.getByTestId('rc-open-beam')).toBeEnabled();
    await expect(page.getByTestId('rc-open-beam')).toContainText(BUILD_FEATURES.proPlatesUnified ? /\b1 failing/ : /\b0 failing/);
    if (BUILD_FEATURES.proPlatesUnified) {
      await expect(says(page, 'wallsNoMesh')).toHaveCount(0);
      await expect(page.getByTestId('rc-open-vertical')).toContainText(/\b4 failing/);
    } else {
      await expect(await sheetNotice(page, 'wallsNoMesh'), 'the three core walls, one shell along their base on each of the seven storeys').toContainText(/21 walls have fewer than two elements along their base/);
      await expect(page.getByTestId('rc-open-vertical')).toContainText(/\b21 failing/);
    }
    await slabsHoldBalconiesRefused(page);

    await page.getByTestId('rc-open-vertical').click();
    const ws = page.getByTestId('rc-sheets-workspace');
    await ws.getByTestId('rc-tab-vertical').click();
    const unmeshed = BUILD_FEATURES.proPlatesUnified ? 0 : 21;
    if (unmeshed) {
      await expect(ws.locator('[data-testid="rc-row"][data-family="wall"]')).toHaveCount(unmeshed);
      await expect(ws.locator('[data-testid="rc-row"][data-family="wall"].st-fail')).toHaveCount(unmeshed);
      await expect(ws.locator('[data-testid="rc-row"][data-family="column"].st-fail')).toHaveCount(0);
    }
    else {
      const joint = ws.locator('[data-testid="rc-row"][data-family="column"].st-fail');
      await expect(joint).toHaveCount(1);
      await expect(joint).toContainText('C5');
      await joint.click();
      const bad = ws.getByTestId('rc-checks').first().locator('tr.bad');
      await expect(bad).toHaveCount(1);
      await expect(bad).toContainText('§18.8.4');
    }
    const ground = ws.locator('[data-testid="rc-row"][data-family="wall"].st-fail').filter({ hasText: 'N0' });
    await expect(ground).toHaveCount(3);
    await ground.first().click();
    await ws.getByTestId('rc-wall-hold-base').click();
    await expect(ws.getByTestId('rc-wall-hold-base')).toHaveCount(0, { timeout: 180_000 });
    for (const [f, n] of [['beam', 0], ['vertical', unmeshed || 1], ['slab', BALCONIES]] as const) {
      await ws.getByTestId(`rc-tab-${f}`).click();
      await expect(ws.getByTestId('rc-row').first()).toBeVisible({ timeout: 180_000 });
      await expect(ws.locator('[data-testid="rc-row"].st-fail'), `${f} rows`).toHaveCount(n, { timeout: 60_000 });
    }
    if (!unmeshed) {
      await ws.getByTestId('rc-tab-vertical').click();
      const m3 = ws.locator('[data-testid="rc-row"][data-family="wall"].st-fail');
      await expect(m3).toHaveCount(1);
      await expect(m3).toContainText('M3');
      await expect(m3).toContainText('N0');
      await expect(m3).toContainText('632.0');
      await m3.click();
      const checks = ws.getByTestId('rc-checks').first();
      await expect(checks).toContainText('σ = 6.34 MPa ≥ 0.2·f\'c = 6.00 MPa');
      await expect(checks).toContainText('s ≤ t/3 = 6.7 cm → t ≥ 3·7.5 = 22.5 cm');
    }
    if (unmeshed) {
      await ws.getByTestId('rc-tab-vertical').click();
      await expect(ws.locator('[data-testid="rc-row"][data-family="wall"].st-fail')).toHaveCount(unmeshed);
      await expect(await sheetNotice(page.getByTestId('rc-sheets-workspace'), 'wallsNoMesh')).toContainText(/21 walls/);
    }
  });
}
