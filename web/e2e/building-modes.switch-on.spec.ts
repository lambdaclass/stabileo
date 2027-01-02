import { BUILD_FEATURES } from './build-features';
/**
 * The two modes over the building, each through one whole piece of work: BIM draws a house, sends
 * its weight to the calculation and writes it as IFC; the site releases, pours and tests columns of
 * a building calculated in PRO, and opens the copy to solve with the strength it measured.
 */
import { readFileSync } from 'node:fs';
import { test, expect, loadModel, solveModel } from './fixtures';
import type { Page } from '@playwright/test';

if (BUILD_FEATURES.buildingModes) {
  const project = (page: Page) => page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()).snapshot);

  /** Where a point of the plan is on screen. */
  async function at(page: Page, x: number, y: number): Promise<[number, number]> {
    const plan = page.getByTestId('building-plan'), box = (await plan.boundingBox())!;
    const [vx, vy, vw, vh] = (await plan.locator('svg').first().getAttribute('viewBox'))!.split(' ').map(Number) as [number, number, number, number];
    return [box.x + ((x - vx) / vw) * box.width, box.y + ((-y - vy) / vh) * box.height];
  }
  async function click(page: Page, x: number, y: number): Promise<void> { const p = await at(page, x, y); await page.mouse.move(...p); await page.mouse.click(...p); }

  test.describe('@smoke BIM mode', () => {
    test('a steel building stands as it is built, and its joints answer for the calculation', async ({ pro: page }) => {
      await page.getByTestId('ws-bim').click();
      await page.getByTestId('bim-example-steel').click();
      await expect(page.getByTestId('building-space')).toBeVisible();
      await page.getByTestId('steel-open').click();
      await expect(page.getByTestId('steel-sum')).toContainText('120 pieces');
      await expect(page.getByTestId('steel-clash')).toHaveCount(0);
      await page.getByTestId('steel-tab-all').click();
      await page.getByTestId('steel-joint').filter({ hasText: 'End plate' }).first().click();
      await expect(page.getByTestId('steel-one')).toContainText('Not calculated');
      await solveModel(page);
      await expect(page.getByTestId('steel-one')).not.toContainText('Not calculated');
      await page.getByTestId('steel-joint').filter({ hasText: 'End plate' }).filter({ hasText: '%' }).first().click();
      await expect(page.getByTestId('steel-one')).toContainText('Verifies');
      await page.getByTestId('opt-steel').uncheck();
      await expect(page.getByTestId('steel-panel')).toHaveCount(0);
    });
    test('the purlins of a shed rest on its rafters with their cleats checked, and go under them and back', async ({ pro: page }) => {
      const seated = async () => (((await project(page)) as unknown as { elements: Array<[number, { seat?: { toward: number[] } }]> }).elements).filter(([, e]) => e.seat).map(([, e]) => e.seat!.toward[2]);
      await page.getByTestId('ws-bim').click();
      await page.getByTestId('bim-example-shed').click({ timeout: 60_000 });
      await expect(page.getByTestId('building-space')).toBeVisible();
      await solveModel(page);
      await page.getByTestId('steel-open').click();
      await expect(page.getByTestId('steel-clash')).toHaveCount(0);
      await page.getByTestId('steel-tab-all').click();
      await page.getByTestId('steel-joint').filter({ hasText: 'Seat' }).first().click();
      await expect(page.getByTestId('steel-one')).toContainText('Verifies');
      await expect(page.getByTestId('seat-checks')).toContainText('%');
      await expect(page.getByTestId('seat-up')).toHaveAttribute('aria-pressed', 'true');
      expect(new Set(await seated())).toEqual(new Set([1]));
      await page.getByTestId('seat-down').click();
      await expect.poll(async () => (await seated()).filter((z) => z === -1).length).toBeGreaterThan(50);
      await expect(page.getByTestId('steel-one')).toContainText('Not calculated');
      await page.keyboard.press('ControlOrMeta+z');
      await expect.poll(async () => new Set(await seated()).size).toBe(1);
    });
    test('the whole building is cut, measured between its corners, seen by parts and walked through', async ({ pro: page }) => {
      await page.getByTestId('ws-bim').click();
      await page.getByTestId('bim-example').click();
      await page.getByTestId('bim-view-space').click();
      await expect(page.getByTestId('building-space')).toHaveAttribute('data-solids', /^[1-9]\d/);
      const space = page.getByTestId('building-space'), whole = Number(await space.getAttribute('data-solids'));
      const at = async (q: number[]) => { const box = (await space.boundingBox())!, [x, y] = await page.evaluate((v) => (window as unknown as { __space: { screen(q: number[]): [number, number] } }).__space.screen(v), q); return [box.x + x, box.y + y] as const; };
      const touch = async (q: number[]) => page.mouse.click(...(await at(q)));
      await page.keyboard.press('m');
      await touch([-0.1, -0.1, 0]); await touch([10.1, -0.1, 0]);
      await expect(page.getByTestId('space-length')).toContainText('10.300 m');
      await page.getByTestId('measure-clear').click();

      await page.getByTestId('space-cut').click();
      await page.getByTestId('cut-level').click();
      await expect(page.getByTestId('space-bar')).toContainText('1.20 m');
      const grip = (await page.getByTestId('cut-grip').boundingBox())!, [x, y] = [grip.x + grip.width / 2, grip.y + grip.height / 2];
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 40, { steps: 4 }); await page.mouse.up();
      await expect(page.getByTestId('space-bar')).not.toContainText('1.20 m');
      await expect(space).toHaveAttribute('data-cuts', '1');

      await page.getByTestId('space-walk').click();
      await touch([3, 3, 0.05]);
      await expect(space).toHaveAttribute('data-eye', /^3\.0\d,3\.0\d,0\.0\d|^2\.9\d,2\.9\d,0\.0\d/);
      await page.keyboard.down('w'); await page.waitForTimeout(1500); await page.keyboard.up('w');
      await expect(space).not.toHaveAttribute('data-eye', /^(3\.0|2\.9)/);
      await page.getByTestId('walk-up').click();
      await expect(space).toHaveAttribute('data-eye', /,2\.8\d$/);
      await page.keyboard.press('Escape');
      await expect(space).not.toHaveAttribute('data-eye');
      await page.getByTestId('cuts-clear').click();
      await expect(space).toHaveAttribute('data-cuts', '0');

      await page.getByTestId('space-select').click();
      await touch([-0.1, 2, 1]);
      await expect(page.getByTestId('space-alone')).toBeEnabled();
      await page.getByTestId('space-alone').click();
      const few = Number(await space.getAttribute('data-solids'));
      expect(few).toBeLessThan(whole / 4);
      await page.getByTestId('space-grow').click();
      await expect.poll(async () => Number(await space.getAttribute('data-solids'))).toBeGreaterThan(few);
      await page.getByTestId('space-all-back').click();
      await expect(space).toHaveAttribute('data-solids', String(whole));
    });

    test('a block of flats is checked against its code, asks for what it lacks and leaves as a report', async ({ pro: page }) => {
      await page.getByTestId('ws-bim').click();
      await page.getByTestId('bim-example-flats').click();
      await expect(page.getByTestId('verdict-fail').locator('b')).toHaveText('6');
      await expect(page.getByTestId('verdict-missing').locator('b')).toHaveText('3');
      const passed = Number(await page.getByTestId('verdict-ok').locator('b').textContent());
      await page.getByTestId('verdict-missing').click();
      await page.getByTestId('ask-street').getByRole('button').click();
      await page.getByTestId('lot-street').fill('17.32'); await page.getByTestId('lot-street').press('Enter');
      await page.getByTestId('permit-tab-review').click();
      await expect(page.getByTestId('verdict-missing').locator('b')).toHaveText('0');
      await expect(page.getByTestId('verdict-ok').locator('b')).toHaveText(String(passed + 3));

      await page.getByTestId('permit-tab-rooms').click();
      await page.getByTestId('brush-purpose').selectOption('storage');
      await click(page, 7.7, 2.6);
      const a = (await project(page)).designData.architecture;
      expect(a.permit.lot.street).toBe(17.32);
      expect(a.rooms.filter((r: { purpose: string }) => r.purpose === 'bedroom')).toHaveLength(5);

      await page.getByTestId('permit-tab-review').click();
      const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('permit-pdf').click()]);
      expect(readFileSync(await file.path()).subarray(0, 5).toString()).toBe('%PDF-');
    });
    test('a pipe is drawn up a storey, a duct says which beam it goes through, and both are measured', async ({ pro: page }) => {
      await page.getByTestId('ws-bim').click();
      await page.getByTestId('bim-example').click();
      await page.getByTestId('bim-view-plan').click();
      await page.getByTestId('tool-run').click();
      await page.getByTestId('run-system').selectOption('+cold');
      await click(page, 1, 1);
      await page.mouse.move(...await at(page, 3, 1)); await page.keyboard.type('3'); await page.keyboard.press('Enter');
      await page.getByTestId('run-up').click();
      await click(page, 4, 3);
      await page.getByTestId('run-end').click();
      let n = (await project(page)).designData.architecture.network;
      expect(n.joints.map((j: { x: number; y: number; h: number }) => [j.x, j.y, j.h])).toEqual([[1, 1, 0.5], [4, 1, 0.5], [4, 1, 0.5], [4, 3, 0.5]]);
      expect(new Set(n.joints.map((j: { levelId: string }) => j.levelId)).size).toBe(2);

      await page.getByTestId('bim-level').selectOption({ index: 0 });
      await page.getByTestId('run-system').selectOption('+supply');
      await click(page, 2, 3); await click(page, 7, 3); await page.getByTestId('run-end').click();
      await page.getByTestId('network-panel-open').click();
      await page.getByTestId('net-tab-pass').click();
      const through = page.getByTestId('meeting');
      await expect(through).toHaveCount(2);
      await through.last().click();
      await page.getByTestId('tool-select').click(); await click(page, 3, 3);
      await expect(page.getByTestId('run-length')).toContainText('5.00');
      const low = page.getByTestId('run-low'), h = Number((await low.inputValue()).replace(',', '.'));
      await low.fill(String(h + 0.2)); await low.press('Enter');
      await expect(page.getByTestId('network-plan')).toHaveAttribute('data-runs', '3');
      await page.getByTestId('bim-view-tables').click(); await page.getByTestId('table-network').click();
      await expect(page.getByTestId('net-row').nth(0)).toContainText('7.80');
      await expect(page.getByTestId('net-row').nth(1)).toContainText('400 × 250 mm');
      await expect(page.getByTestId('net-fitting').first()).toContainText('90°');
      n = (await project(page)).designData.architecture.network;
      expect(n.runs).toHaveLength(4);
    });
    test('a duct through a beam is in the beam\'s design, and up through a slab it is opened in what is calculated', async ({ pro: page }) => {
      await page.getByTestId('ws-bim').click();
      await page.getByTestId('bim-example').click();
      await page.getByTestId('bim-view-plan').click();
      await page.getByTestId('tool-run').click();
      await page.getByTestId('run-system').selectOption('+supply');
      await click(page, 2, 3); await click(page, 7, 3); await page.getByTestId('run-up').click(); await page.getByTestId('run-end').click();
      const holes = async () => Object.values((await project(page)).groups as Array<[number, { data?: { kind?: string; surface?: { loops: number[] } } }]>).map(([, g]) => g).filter((g) => g.data?.kind === 'slab').reduce((n, g) => n + (g.data!.surface?.loops.length ?? 1) - 1, 0);
      const before = await holes();
      await page.getByTestId('network-panel-open').click();
      await page.getByTestId('net-tab-pass').click();
      const states = page.getByTestId('pass-state');
      await expect(states.filter({ hasText: /./ }).first()).toBeVisible();
      await expect(page.locator('[data-testid=pass-state][data-state=notSolved]')).toHaveCount(1);
      await expect(page.locator('[data-testid=pass-state][data-state=open]')).toHaveCount(1);
      await page.getByTestId('passes-update').click();
      await expect(page.getByTestId('passes-due')).toHaveCount(0);
      await expect(page.locator('[data-testid=pass-state][data-state=open]')).toHaveCount(0);
      expect(await holes()).toBe(before + 1);
      expect((await project(page)).designData.architecture.network.opened).toHaveLength(1);
    });
    test('a house is drawn by its measures, its column is the calculation\'s, and it leaves as IFC', async ({ pro: page }) => {
      await page.getByTestId('ws-bim').click();
      await page.getByTestId('bim-begin').click();
      await page.getByTestId('opt-exterior').check();
      await click(page, 0, 0);
      await page.mouse.move(...await at(page, 3, 0)); await page.keyboard.type('8'); await page.keyboard.press('Enter');
      await page.mouse.move(...await at(page, 8, 2)); await page.keyboard.type('5'); await page.keyboard.press('Enter');
      await click(page, 0, 5); await click(page, 0, 0);
      await page.getByTestId('tool-door').click(); await click(page, 2, 0);
      await page.getByTestId('tool-room').click(); await page.getByTestId('rooms-all').click();
      await page.getByTestId('tool-column').click(); await click(page, 8, 5);
      const s = await project(page), a = s.designData.architecture;
      expect(a.walls.map((w: { a: object; b: object }) => [w.a, w.b])).toEqual([[{ x: 0, y: 0 }, { x: 8, y: 0 }], [{ x: 8, y: 0 }, { x: 8, y: 5 }], [{ x: 8, y: 5 }, { x: 0, y: 5 }], [{ x: 0, y: 5 }, { x: 0, y: 0 }]]);
      expect(a.walls[0].openings).toHaveLength(1);
      expect(a.rooms).toHaveLength(1);
      expect(s.elements).toHaveLength(1);

      await page.getByTestId('bim-view-tables').click();
      await expect(page.getByTestId('takeoff-row')).toHaveCount(3);
      await page.getByTestId('bim-view-space').click();
      await expect(page.getByTestId('building-space')).toHaveAttribute('data-solids', /^[1-9]/);
      await page.getByTestId('bim-menu').click();
      const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('bim-export-ifc').click()]);
      const ifc = readFileSync(await file.path(), 'utf8');
      expect(ifc.match(/=IFCWALL\(/g)).toHaveLength(4);
      for (const kind of ['IFCDOOR', 'IFCSPACE', 'IFCCOLUMN']) expect(ifc.match(new RegExp(`=${kind}\\(`, 'g')), kind).toHaveLength(1);

      await page.getByTestId('mode-pro').click();
      await expect(page.getByTestId('building-mode-bim')).toHaveCount(0);
      expect(await page.evaluate(() => window.__stabileo.elementIds().length)).toBe(1);
    });
  });

  /** A PDF of one page, 400 by 200 points, with a black line of 200 points across its middle. */
  function pdfPlan(draw = '4 w 100 100 m 300 100 l S'): Buffer {
    const parts = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 200] /Contents 4 0 R /Resources << >> >>', `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`];
    let out = '%PDF-1.4\n'; const starts: number[] = [];
    parts.forEach((p, i) => { starts.push(out.length); out += `${i + 1} 0 obj\n${p}\nendobj\n`; });
    const xref = out.length;
    return Buffer.from(`${out}xref\n0 5\n0000000000 65535 f \n${starts.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`, 'latin1');
  }

  test.describe('@smoke BIM background', () => {
    test('a PDF lies under the plan, takes its scale from a known length and is kept with the project', async ({ pro: page }) => {
      await page.getByTestId('ws-bim').click();
      await page.getByTestId('bim-begin').click();
      await page.getByTestId('bim-menu').click(); await page.getByTestId('bim-background').click();
      await page.getByTestId('picture-file').setInputFiles({ name: 'planta.pdf', mimeType: 'application/pdf', buffer: pdfPlan() });
      await expect(page.getByTestId('plan-picture')).toBeVisible({ timeout: 20_000 });
      await expect(page.getByTestId('picture-row')).toContainText('planta');
      // It comes in 20 m wide: the line goes from 5 to 15, at half its height.
      await click(page, 5, 5); await click(page, 15, 5);
      await page.getByTestId('picture-real').fill('8'); await page.getByTestId('picture-real').press('Enter');
      await page.getByTestId('picture-apply').click();
      const [p] = (await project(page)).designData.architecture.pictures;
      expect(p.scaled).toBe(true);
      expect(p.width * p.scale).toBeCloseTo(16, 0); expect(p.height * p.scale).toBeCloseTo(8, 0);
      const dark = await page.evaluate(async (src: string) => {
        const img = new Image(); img.src = src; await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const x = c.getContext('2d')!; x.drawImage(img, 0, 0);
        const at = (u: number, v: number) => x.getImageData(Math.round(u * c.width), Math.round(v * c.height), 1, 1).data[0]!;
        return [at(0.5, 0.5), at(0.1, 0.5), at(0.5, 0.25)];
      }, p.image);
      expect(dark[0]).toBeLessThan(80); expect(dark[1]).toBeGreaterThan(200); expect(dark[2]).toBeGreaterThan(200);
      await page.getByTestId('tool-wall').click();
      await expect(page.getByTestId('plan-picture')).toBeVisible();
    });
  });

  test.describe('@smoke BIM round trip', () => {
    test('the sample house leaves as IFC and comes back whole into an empty project', async ({ pro: page }) => {
      const count = (s: { designData: { architecture: { walls: unknown[]; rooms: unknown[] } }; elements: unknown[] }) => [s.designData.architecture.walls.length, s.designData.architecture.rooms.length, s.elements.length];
      await page.getByTestId('ws-bim').click();
      await page.getByTestId('bim-example').click();
      await expect(page.getByTestId('building-space')).toBeVisible();
      const was = count(await project(page));
      await page.getByTestId('bim-menu').click();
      const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('bim-export-ifc').click()]), path = await file.path();
      await page.goto('/app/pro?building=bim&e2e=1');
      await page.getByTestId('bim-begin').click();
      await page.getByTestId('bim-menu').click();
      await page.getByTestId('bim-import-ifc').setInputFiles({ name: 'house.ifc', mimeType: 'application/x-step', buffer: readFileSync(path) });
      await expect(page.getByTestId('bim-report')).toContainText('Structure: 29 elements.', { timeout: 30_000 });
      expect(count(await project(page))).toEqual(was);
      await page.getByTestId('bim-view-tables').click();
      await expect(page.getByTestId('takeoff-row').filter({ hasText: 'Stair' })).toHaveCount(1);
    });
  });

  test.describe('@smoke BIM and PRO in step', () => {
    test('a column and a storey changed in BIM are those PRO calculates', async ({ pro: page }) => {
      const heights = async () => (await project(page)).grid.levels.map((l: { z: number }) => Number(l.z.toFixed(3)));
      const top = async () => Math.max(...(await project(page)).nodes.map(([, n]: [number, { z?: number }]) => n.z ?? 0));
      await page.getByTestId('ws-bim').click();
      await page.getByTestId('bim-example').click();
      await page.getByTestId('bim-view-plan').click(); await page.getByTestId('plan-fit').click();
      await click(page, 6, 0);
      await page.getByTestId('insp-h').fill('50'); await page.getByTestId('insp-h').press('Enter');
      const s = await project(page), used = new Set(s.elements.map(([, e]: [number, { sectionId: number }]) => e.sectionId));
      expect(s.sections.filter(([id, x]: [number, { b: number; h: number }]) => used.has(id) && x.b === 0.3 && x.h === 0.5)).toHaveLength(1);
      await page.getByTestId('bim-menu').click(); await page.getByTestId('bim-storey').click();
      await page.getByTestId('storey-height').first().fill('3.2'); await page.getByTestId('storey-height').first().press('Enter');
      await expect.poll(heights).toEqual([0, 3.2, 6]);
      expect(await top()).toBeCloseTo(6, 6);
      await page.getByTestId('mode-pro').click();
      await solveModel(page);
      expect(await page.evaluate(() => window.__stabileo.verticalReaction3D())).toBeGreaterThan(900);
    });
  });

  test.describe('@smoke BIM on a phone', () => {
    test('tables, types and sheets open at their start and scroll to their end', async ({ pro: page }) => {
      await page.getByTestId('ws-bim').click();
      await page.getByTestId('bim-example').click();
      await expect(page.getByTestId('building-space')).toBeVisible();
      await page.setViewportSize({ width: 390, height: 720 });
      await page.getByTestId('bim-view-tables').click();
      const rows = page.getByTestId('takeoff-row'), bar = (await page.getByTestId('bim-view-tables').boundingBox())!;
      const first = (await rows.first().boundingBox())!;
      expect(first.y).toBeGreaterThan(bar.y + bar.height); expect(first.y).toBeLessThan(400);
      await expect(rows.first().locator('td.nm')).toBeVisible();
      await rows.last().scrollIntoViewIfNeeded();
      await expect(rows.last()).toBeInViewport();
      expect((await rows.last().boundingBox())!.width).toBeLessThanOrEqual(390);
      await page.getByTestId('bim-view-types').click();
      await expect(page.getByTestId('bim-types').getByRole('heading').first()).toBeInViewport();
    });
  });

  test.describe('@smoke BIM revisions', () => {
    test('what is issued stays, the next one marks what changed, and the site says which copy holds', async ({ pro: page }) => {
      await page.getByTestId('ws-bim').click();
      await page.getByTestId('bim-example').click();
      await page.getByTestId('bim-view-sheets').click();
      const issue = async (why: string) => { await page.getByTestId('rev-start').click(); await page.getByTestId('rev-reason').fill(why); await page.getByTestId('who-name').fill('L. Paz'); await page.getByTestId('rev-issue').click(); await expect(page.getByTestId('rev-what')).toContainText(why); };
      await issue('For construction');
      const first = (await project(page)).issuedSheets;
      expect(first.issues[0]).toMatchObject({ code: 'A', by: 'L. Paz', reason: 'For construction' });

      await page.getByTestId('rev-today').click();
      await page.getByTestId('bim-view-plan').click();
      const window = (await project(page)).designData.architecture.walls.flatMap((w: { a: { x: number; y: number }; b: { x: number; y: number }; openings?: Array<{ typeId: string; at: number }> }) => (w.openings ?? []).map((o) => ({ w, o }))).find((x: { o: { typeId: string } }) => x.o.typeId.startsWith('bim-v'));
      const L = Math.hypot(window.w.b.x - window.w.a.x, window.w.b.y - window.w.a.y), k = window.o.at / L;
      await click(page, window.w.a.x + (window.w.b.x - window.w.a.x) * k, window.w.a.y + (window.w.b.y - window.w.a.y) * k);
      await page.keyboard.press('Delete');
      await page.getByTestId('bim-view-sheets').click();
      await page.getByTestId('rev-against').selectOption({ index: 1 });
      await expect(page.getByTestId('rev-changes')).toHaveAttribute('data-count', '2');
      await page.getByTestId('sheet-pick').selectOption({ index: 1 });
      await expect(page.getByTestId('rev-places')).toHaveAttribute('data-places', /^[1-9]/);
      await issue('One window less');
      const both = (await project(page)).issuedSheets;
      expect(both.issues.map((i: { code: string }) => i.code)).toEqual(['A', 'B']);
      expect(both.issues[0]).toEqual(first.issues[0]);
      expect(both.issues[1].sheets.length).toBeLessThan(both.issues[0].sheets.length);

      await page.getByTestId('mode-works').click();
      await page.getByTestId('works-view-sheets').click();
      await page.getByTestId('copy-number').selectOption(both.issues[1].sheets[1].number);
      await page.getByTestId('copy-code').fill('a');
      await expect(page.getByTestId('copy-state')).toContainText('One window less');
      await page.getByTestId('copy-code').fill('b');
      await expect(page.getByTestId('copy-state')).toHaveClass(/inForce/);
    });
  });

  test.describe('@smoke BIM weights', () => {
    test('the walls\' weight is solved with the structure: the reactions are the two together', async ({ pro: page }) => {
      await page.getByTestId('ws-bim').click();
      await page.getByTestId('bim-storeys').fill('2');
      await page.getByTestId('bim-begin').click();
      const corners = [[0, 0], [6, 0], [6, 4], [0, 4]] as const;
      await page.getByTestId('tool-column').click();
      for (const c of corners) await click(page, ...c);
      await page.getByTestId('bim-level').selectOption({ index: 1 });
      await page.getByTestId('tool-beam').click();
      for (const c of [...corners, corners[0]]) await click(page, ...c);
      await page.getByTestId('tool-slab').click();
      await click(page, 0, 0); await click(page, 6, 4);
      await page.getByTestId('tool-wall').click();
      for (const c of [...corners, corners[0]]) await click(page, ...c);
      const reaction = async () => { await page.getByTestId('mode-pro').click(); await solveModel(page); const r = await page.evaluate(() => window.__stabileo.caseReactions()); await page.getByTestId('ws-bim').click(); return r.find((c) => c.type === 'D')!.fz; };
      const walls = ((1900 * 0.015 + 900 * 0.18 + 1000 * 0.015) * 9.81 / 1000) * 20 * 3, own = (4 * 0.3 * 0.3 * 3 + 20 * 0.2 * 0.5 + 24 * 0.15) * 25;
      expect(await reaction()).toBeCloseTo(own + walls, 1);
      await expect(page.getByTestId('weight-chip')).toContainText(`${walls.toFixed(1)} kN`);
      await page.getByTestId('bim-view-plan').click(); await page.getByTestId('tool-select').click();
      await click(page, 3, 4); await page.keyboard.press('Delete');
      expect(await reaction()).toBeCloseTo(own + walls * 14 / 20, 1);
      await page.getByTestId('weight-chip').click(); await page.getByTestId('weights-on').uncheck();
      expect(await reaction()).toBeCloseTo(own, 1);
    });
  });

  test.describe('@smoke BIM documents', () => {
    test('a storey is copied whole, and the sheets carry its plans, its elevations and its dimensions as PDF and DXF', async ({ pro: page }) => {
      await page.getByTestId('ws-bim').click();
      await page.getByTestId('bim-storeys').fill('2');
      await page.getByTestId('bim-begin').click();
      for (const [x, y] of [[0, 0], [8, 0], [8, 5], [0, 5], [0, 0]] as const) await click(page, x, y);
      await page.getByTestId('tool-column').click();
      for (const [x, y] of [[0, 0], [8, 0], [8, 5], [0, 5]] as const) await click(page, x, y);
      await page.getByTestId('tool-stair').click();
      for (const [x, y] of [[2, 0.9], [2, 3.9], [3.4, 3.9], [3.4, 0.9]] as const) await click(page, x, y);
      await page.getByTestId('stair-finish').click();
      await page.getByTestId('tool-dimension').click();
      for (const [x, y] of [[0, 0], [8, 0], [4, 1.5]] as const) await click(page, x, y);
      let s = await project(page);
      expect(s.designData.architecture.dimensions).toHaveLength(1);
      expect(s.quads.length).toBeGreaterThan(0);

      await page.getByTestId('bim-menu').click(); await page.getByTestId('bim-copy').click();
      await page.getByTestId('copy-to').first().check(); await page.getByTestId('copy-run').click();
      s = await project(page);
      expect(s.designData.architecture.walls).toHaveLength(8);
      expect(s.elements).toHaveLength(8);

      await page.getByTestId('bim-view-sheets').click();
      await expect(page.getByTestId('sheet-item-plan')).toHaveCount(2);
      await expect(page.getByTestId('sheet-item-facade')).toHaveCount(4);
      await expect(page.getByTestId('sheet-paper').locator('svg')).toContainText('1:50');
      const save = async (id: string) => { const [f] = await Promise.all([page.waitForEvent('download'), page.getByTestId(id).click()]); return readFileSync(await f.path()); };
      expect((await save('sheets-pdf')).subarray(0, 5).toString()).toBe('%PDF-');
      expect((await save('sheets-dxf')).subarray(0, 2).toString()).toBe('PK');
    });
  });

  test.describe('@smoke samples of the two modes', () => {
    test('the sample house opens finished and is solved', async ({ pro: page }) => {
      await page.getByTestId('ws-bim').click();
      await page.getByTestId('bim-example').click();
      await expect(page.getByTestId('building-space')).toHaveAttribute('data-solids', /^[1-9]\d/);
      expect((await project(page)).designData.architecture.rooms).toHaveLength(9);
      await page.getByTestId('mode-pro').click();
      await solveModel(page);
      const cases = await page.evaluate(() => window.__stabileo.caseReactions());
      // 2 kN/m² on the two slabs less the stair's opening, and 3 on the stair's 4.2 m²: the head clears 2.1 m from z = 0.52 up.
      const opening = 4.2 * (1 - (2.8 - 0.18 - 2.1) / 2.8);
      expect(cases.find((c) => c.type === 'L')!.fz).toBeCloseTo(2 * (70 - opening) + 3 * 4.2, 1);
      expect(cases.find((c) => c.type === 'D')!.fz).toBeGreaterThan(200);
      await page.getByTestId('pr-stage-analyse').click(); await page.getByTestId('pr-cmd-rcSheets').click(); await page.getByTestId('rc-design').click();
      await expect(page.getByTestId('rc-building')).toHaveCount(0, { timeout: 30_000 });
      await expect(page.getByTestId(/^failures-rc-/)).toHaveCount(0);
    });
    test('the steel goes to the shop with its marks, its lists and a file for each piece', async ({ pro: page }) => {
      await page.goto('/app/pro?building=bim&e2e=1');
      await page.getByTestId('bim-example-steel').click({ timeout: 60_000 });
      await page.getByTestId('bim-view-tables').click();
      await page.getByTestId('table-shop').click();
      await expect(page.getByTestId('shop-unit')).toHaveCount(15);
      await expect(page.getByTestId('shop-loose')).toContainText('PRO');
      const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('shop-zip').click()]);
      expect(file.suggestedFilename()).toMatch(/Shop\.zip$/);
      await expect(page.getByTestId('shop-sent')).toContainText('16 machine files');
      const data = (await project(page)).designData as unknown as { architecture: { steelMarks: { units: Record<string, string> } } };
      expect(Object.keys(data.architecture.steelMarks.units).length).toBe(14);
      await page.getByTestId('shop-sheets').click();
      await expect(page.getByTestId('sheet-item-steel')).toHaveCount(3);
      const paper = page.getByTestId('sheet-paper'), pick = page.getByTestId('sheet-pick');
      await expect(paper).toContainText('Plan at');
      const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByTestId('sheets-pdf').click()]);
      expect(pdf.suggestedFilename()).toMatch(/\.pdf$/);
      await pick.selectOption({ label: await pick.locator('option', { hasText: 'C1 ×' }).first().innerText() });
      await expect(paper).toContainText('from the front');
      await expect(paper).toContainText('HEB');
      await page.getByTestId('bim-view-tables').click();
      await page.getByTestId('table-shop').click();
      await page.getByTestId('shop-unit').first().getByRole('button', { name: 'Show in 3D' }).click();
      await expect(page.getByTestId('building-space')).toBeVisible();
      await page.getByRole('button', { name: 'Joints', exact: true }).click();
      await expect(page.getByTestId('steel-mark')).toContainText('C1');
    });
    test('a pipe by the plate of a beam is a clash, and is gone to in 3D from either list', async ({ pro: page }) => {
      await page.goto('/app/pro?building=bim&e2e=1');
      await page.getByTestId('bim-example-steel').click({ timeout: 60_000 });
      await page.getByTestId('bim-view-plan').click();
      await page.getByTestId('tool-run').click();
      await page.getByTestId('run-system').selectOption('+cold');
      const height = page.getByTestId('run-height');
      await height.fill('3.95'); await height.press('Enter');
      await page.getByTestId('size-d').fill('50'); await page.getByTestId('size-d').press('Enter');
      await click(page, 7.2, 2); await click(page, 7.2, -2); await page.getByTestId('run-end').click();
      await page.getByTestId('network-panel-open').click();
      await page.getByTestId('net-tab-clash').click();
      const joint = page.getByTestId('meeting').filter({ hasText: 'End plate' });
      await expect(joint).toHaveCount(1);
      await joint.click();
      await expect(page.getByTestId('building-space')).toBeVisible();
      await page.getByTestId('steel-open').click();
      await expect(page.getByTestId('steel-one')).toContainText('End plate');
      const run = page.getByTestId('steel-run');
      await expect(run).toHaveCount(1);
      await run.click();
      await expect(run).toHaveClass(/\bon\b/);
    });
    test('the sample site opens half built, with its low sample and its query', async ({ pro: page }) => {
      await page.getByTestId('ws-works').click();
      await page.getByTestId('works-example').click();
      await expect(page.getByTestId('works-progress')).toContainText('50 %');
      await expect(page.getByTestId('issue-row')).toHaveCount(1);
      await page.getByTestId('works-view-measures').click();
      await expect(page.getByTestId('measure-row')).toHaveCount(1);
      await expect(page.getByTestId('measure-bare')).toContainText('without reinforcement');
    });

    test('the bars PRO designs are the kilograms the site measures', async ({ pro: page }) => {
      await page.getByTestId('ws-bim').click();
      await page.getByTestId('bim-example').click();
      await expect(page.getByTestId('building-space')).toBeVisible();
      await page.getByTestId('mode-pro').click();
      await solveModel(page);
      await page.getByTestId('pr-stage-analyse').click(); await page.getByTestId('pr-cmd-rcSheets').click(); await page.getByTestId('rc-design').click();
      await expect(page.getByTestId('rc-building')).toHaveCount(0, { timeout: 30_000 });
      await expect(page.getByTestId(/^failures-rc-/)).toHaveCount(0);
      await page.getByTestId('ws-works').click();
      await page.getByTestId('works-view-measures').click();
      await expect.poll(async () => Object.keys((await project(page)).designData.site.works?.steel?.kg ?? {}).length).toBe(29);
      const { steel } = (await project(page)).designData.site.works, kg = Object.values(steel.kg as Record<string, number>).reduce((s, x) => s + x, 0);
      expect(steel.other).toBeUndefined();
      expect(kg / 24).toBeGreaterThan(60); expect(kg / 24).toBeLessThan(140);
    });
  });

  test.describe('@smoke site mode', () => {
    test('two columns are released, poured and tested, and a low result opens the copy to solve', async ({ pro: page }) => {
      await loadModel(page, 'pro-edificio-7p');
      await page.getByTestId('ws-works').click();
      await page.getByTestId('works-begin').click();
      await page.getByTestId('works-view-plan').click();
      const mark = async (m: string) => {
        const label = page.getByTestId('building-plan').locator('text.mark-t').filter({ hasText: new RegExp(`^${m}$`) });
        await click(page, Number(await label.getAttribute('x')), -Number(await label.getAttribute('y')));
      };
      await page.getByTestId('works-many').check();
      await mark('C1'); await mark('C2');
      await expect(page.getByTestId('works-actions')).toContainText('2');
      await page.getByTestId('many-rebar').click();
      await expect(page.getByTestId('rebar-form')).toContainText(/Column C1[\s\S]*Column C2/);
      await page.getByTestId('rebar-all-ok').click();
      await page.getByTestId('who-name').fill('Ana');
      await page.getByTestId('rebar-release').click();
      await page.getByTestId('works-panel').locator('.x').click();
      await page.getByTestId('many-pour').click();
      await page.getByTestId('pour-date').fill(new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10));
      await page.getByTestId('pour-ticket-0').fill('0001'); await page.getByTestId('pour-volume-0').fill('2');
      await page.getByTestId('pour-add-sample').click();
      await page.getByTestId('pour-save').click();
      await page.getByTestId('add-test-M1').click();
      await page.getByTestId('test-strength-0').fill('25'); await page.getByTestId('test-strength-1').fill('26');
      await expect(page.getByTestId('test-result')).toContainText('25.5');
      await page.getByTestId('test-save').click();
      await page.getByTestId('works-panel').locator('.x').click();
      await page.getByTestId('works-many').uncheck();
      await mark('C2');
      await expect(page.getByTestId('element-state')).toHaveText('Low strength');
      const works = (await project(page)).designData.site.works;
      expect(works.records.map((r: { kind: string }) => r.kind)).toEqual(['rebar', 'pour']);
      expect(works.tests).toHaveLength(1);

      const before = await page.evaluate(() => window.__stabileo.elementIds().length);
      await page.getByTestId('try-strength').click();
      await expect(page.getByTestId('building-mode-works')).toHaveCount(0);
      const copy = await project(page), measured = copy.materials.filter(([, m]: [number, { fc?: number; fy?: number }]) => (m.fc ?? m.fy) === 25.5);
      expect(measured).toHaveLength(1);
      const at = new Map<number, { x: number; y: number; z?: number }>(copy.nodes);
      const bars = copy.elements.filter(([, e]: [number, { materialId: number }]) => e.materialId === measured[0][0]).map(([, e]: [number, { nodeI: number; nodeJ: number }]) => [at.get(e.nodeI)!, at.get(e.nodeJ)!]);
      // A wall's mesh may have cut a column in several bars: what counts is that the two columns changed, whole and alone.
      expect(new Set(bars.flat().map((n: { x: number; y: number }) => `${n.x};${n.y}`)).size).toBe(2);
      expect(bars.reduce((h: number, [a, b]: [{ z?: number }, { z?: number }]) => h + Math.abs((a.z ?? 0) - (b.z ?? 0)), 0)).toBeCloseTo(7, 6);
      expect(copy.elements).toHaveLength(before);
    });

    test('the phases proposed from the building read a pour as progress, which is reported and measured once', async ({ pro: page }) => {
      const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10), closePanel = () => page.getByTestId('works-panel').locator('.x').click();
      await loadModel(page, 'pro-edificio-7p');
      await page.getByTestId('ws-works').click();
      await page.getByTestId('works-begin').click();
      await page.getByTestId('works-view-schedule').click();
      await page.getByTestId('propose-form').locator('input[type=date]').fill(day(-40));
      await page.getByTestId('propose-form').locator('input[type=number]').fill('12');
      await page.getByTestId('propose-phases').click();
      await expect(page.getByTestId('phase-row')).toHaveCount(14);
      await expect(page.getByTestId('plan-loose')).toHaveCount(0);
      await page.getByTestId('phase-row').first().click();
      await page.getByTestId('phase-see').click();
      await page.getByTestId('many-pour').click();
      await page.getByTestId('pour-date').fill(day(-30));
      await page.getByTestId('pour-ticket-0').fill('0001'); await page.getByTestId('pour-volume-0').fill('12.5');
      await page.getByTestId('who-name').fill('Ana');
      await page.getByTestId('pour-save').click();
      await expect(page.getByTestId('pour-watch')).toContainText('No reinforcement released');
      await closePanel();
      await page.getByTestId('works-view-schedule').click();
      await expect(page.getByTestId('phase-row').first()).toHaveAttribute('data-state', 'done');
      await expect(page.getByTestId('phase-row').nth(1)).toHaveAttribute('data-state', 'late');
      await expect(page.getByTestId('plan-done')).toHaveText('7 %');

      await page.getByTestId('works-menu').click(); await page.getByTestId('menu-day').click();
      await page.getByTestId('day-trade-0').fill('Steel fixer'); await page.getByTestId('day-count-0').fill('4'); await page.getByTestId('day-work').fill('Columns');
      await page.getByTestId('day-save').click(); await closePanel();

      await page.getByTestId('works-view-measures').click();
      await page.getByTestId('measure-save').click();
      await expect(page.getByTestId('measure-row')).toHaveCount(1);
      const works = (await project(page)).designData.site.works, [sheet] = works.records.filter((r: { kind: string }) => r.kind === 'measure'), poured = works.records.find((r: { kind: string }) => r.kind === 'pour');
      const sum = (l: Array<{ now?: number; volume?: number }>, k: 'now' | 'volume') => l.reduce((s, x) => s + (x[k] ?? 0), 0);
      expect(sum(sheet.lines, 'now')).toBeCloseTo(sum(poured.elements, 'volume'), 1);
      await page.getByTestId('measure-new').click();
      await expect(page.getByTestId('measure-save')).toBeDisabled();

      await page.getByTestId('works-menu').click();
      const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('dossier-pdf').click()]);
      expect(readFileSync(await file.path()).subarray(0, 5).toString()).toBe('%PDF-');
    });
  });

  test.describe('@smoke site walk on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
    test('a drawing is marked with its photo, the walk closes, and a new version asks for the marks where it changed', async ({ pro: page }) => {
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
      const wall = '4 w 40 40 m 360 40 l S 40 40 m 40 160 l S', walk = async () => (await project(page)).designData.site.works.walk;
      const still = async () => { let was = ''; await expect.poll(async () => { const now = JSON.stringify(await page.getByTestId('stage-page').boundingBox()), same = now === was; was = now; return same; }).toBe(true); return JSON.parse(was); };
      const tap = async (x: number, y: number) => { const p = await still(); await page.touchscreen.tap(p.x + x * p.width, p.y + y * p.width); };
      const bring = async (draw: string, of?: string) => {
        await page.getByTestId('plans-file').setInputFiles({ name: 'E-03 Planta.pdf', mimeType: 'application/pdf', buffer: pdfPlan(draw) });
        await expect(page.getByTestId('plan-draft')).toBeVisible({ timeout: 20_000 });
        if (of) await page.getByTestId('draft-of').selectOption({ index: 1 }); else { await page.getByTestId('draft-number').fill('E-03'); await page.getByTestId('draft-title').fill('Ground floor'); }
        await page.getByTestId('plans-save').click();
      };
      await page.locator('select', { has: page.locator('option[value="works"]') }).first().selectOption('works');
      await page.getByTestId('works-plans').click();
      await bring(wall);
      await expect(page.getByTestId('stage-page')).toBeVisible();
      await page.getByTestId('walk-start').click();
      await page.getByTestId('who-name').fill('Ana'); await page.getByTestId('walk-who-go').click();
      await expect(page.getByTestId('walk-bar')).toBeVisible();

      await tap(0.5, 0.2);
      await expect(page.getByTestId('mark-text')).toBeVisible();
      await page.getByTestId('photo-camera').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png });
      await expect(page.getByTestId('photo')).toHaveCount(1);
      await page.getByTestId('mark-text').fill('Crack beside the opening'); await page.getByTestId('mark-to').fill('Masons'); await page.getByTestId('mark-in-3').click();
      const pin = (await page.getByTestId('pin').boundingBox())!, panel = (await page.getByTestId('works-panel').boundingBox())!;
      expect(pin.y + pin.height).toBeLessThan(panel.y + 1);
      await page.getByTestId('mark-done').click();
      await tap(0.1, 0.25);
      await page.getByTestId('mark-text').fill('Cover spacers missing'); await page.getByTestId('mark-kind-missing').click(); await page.getByTestId('mark-done').click();
      await tap(0.8, 0.1);
      await page.getByTestId('mark-done').click();
      await expect(page.getByTestId('pin')).toHaveCount(3);

      await page.getByTestId('walk-open').click(); await page.getByTestId('walk-close').click();
      const kept = await walk();
      expect(kept.marks.map((m: { text: string; to?: string; kind: string; photos: unknown[] }) => [m.text, m.to, m.kind, m.photos.length])).toEqual([['Crack beside the opening', 'Masons', 'fix', 1], ['Cover spacers missing', 'Masons', 'missing', 0]]);
      expect(kept.marks[0].due).toBe(await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 3); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-'); }));
      expect(kept.marks[0].spot.page.x).toBeCloseTo(0.5, 2); expect(kept.marks[0].spot.page.y).toBeCloseTo(0.2, 2);
      expect(kept.walks[0].closedAt).toBeTruthy();

      await page.getByTestId('walk-report').click();
      await expect(page.getByTestId('report-count')).toContainText('2');
      const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByTestId('report-make').click()]), bytes = readFileSync(await pdf.path()).toString('latin1');
      expect(bytes.match(/\/Subtype \/Image/g)).toHaveLength(3);
      await expect(page.getByTestId('report-row')).toHaveCount(1);
      expect((await walk()).reports[0].marks).toEqual(kept.marks.map((m: { id: string }) => m.id));
      await page.getByTestId('works-panel').locator('.x').click();
      await page.getByTestId('works-sheet-back').click();
      await page.getByTestId('plans-add').click();
      await bring(`${wall} 200 90 m 200 140 l S`, 'E-03');
      await page.getByTestId('works-view-marks').click();
      await page.getByTestId('marks-look').click();
      await expect(page.getByTestId('mark-row')).toHaveCount(1);
      await page.getByTestId('mark-row').click();
      await expect(page.getByTestId('mark-look')).toContainText('B');
      await page.getByTestId('note-text').fill('Filled and painted'); await page.getByTestId('note-fixed').click();
      await expect(page.getByTestId('mark-state')).toHaveText('Fixed, to check');
      expect((await walk()).marks[0].notes[0]).toMatchObject({ text: 'Filled and painted', state: 'fixed', by: 'Ana' });
    });
  });

  test.describe('@smoke site mode in a country whose criterion is not held', () => {
    test.use({ appCountry: 'US' });
    test('a result has no verdict and says why, until the project sets its own criterion', async ({ pro: page }) => {
      await page.getByTestId('ws-bim').click();
      await page.getByTestId('bim-begin').click();
      await page.getByTestId('tool-column').click(); await click(page, 2, 2);
      await page.getByTestId('mode-works').click();
      await page.getByTestId('open-criterion').click();
      await expect(page.getByTestId('criterion-country')).toContainText('United States');
      await expect(page.getByTestId('criterion-form')).toContainText('have not read');
      await expect(page.getByTestId('criterion-form')).not.toContainText('CIRSOC');
      await expect(page.getByTestId('criterion-example')).toHaveCount(0);
      await page.getByTestId('works-panel').locator('.x').click();
      await page.getByTestId('works-view-plan').click();
      await click(page, 2, 2);
      await page.getByTestId('act-pour').click();
      await page.getByTestId('pour-date').fill(new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10));
      await page.getByTestId('pour-ticket-0').fill('0001'); await page.getByTestId('pour-volume-0').fill('1');
      await page.getByTestId('pour-add-sample').click();
      await page.getByTestId('who-name').fill('Ana');
      await page.getByTestId('pour-save').click();
      await page.getByTestId('add-test-M1').click();
      await page.getByTestId('test-strength-0').fill('1');
      await expect(page.getByTestId('test-result')).toContainText('No verdict');
      await page.getByTestId('test-save').click();
      await expect(page.getByTestId('sample-M1')).toContainText('tested');
      await page.getByTestId('works-panel').locator('.x').click();
      await page.getByTestId('works-view-board').click();
      await expect(page.getByTestId(/^lot-/)).toContainText('no verdict');
      await page.getByTestId('open-criterion').click();
      await page.getByTestId('criterion-own').check();
      await page.getByTestId('criterion-form').locator('.go').click();
      await expect(page.getByTestId(/^lot-/)).toContainText('does not meet');
      expect((await project(page)).designData.site.works.criterion.mode).toBe('own');
    });
  });
}
