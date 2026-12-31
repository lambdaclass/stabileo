import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, releaseCore, solveModel } from './fixtures';
import { setDesignOption } from './design-options';
import { ENV_V } from '../src/lib/rc-sheets/line-chart-layout';
import { decimalFor, makeFmt } from '../src/lib/rc-sheets/format';
import { says, sheetNotice } from './sheet-notices';
if (BUILD_FEATURES.proRcSheets) {

  /**
   * Reinforcement by sheets on the seven-storey concrete example: solved, its physical members
   * recognised (walls meshed by a second solve), every family has rows and the beams and columns their
   * sections, the core's ground-floor walls fail for resting on one node until one click holds their bases and designs again, a continuous beam's run
   * adopted short fails and says why, going back to the proposal makes it verify again, and a span
   * opens into its checks by combination.
   */
  test.use({ appLocale: 'es' });

  test('@slow the reinforcement sheets design beams, columns, slabs and walls of a solved building', async ({ pro: page }) => {
    test.setTimeout(600_000);
    await loadModel(page, 'pro-edificio-7p');
    await releaseCore(page);
    await page.evaluate(() => window.__stabileoActions.setMeshBeforeAnalysis(false));
    // Two combinations by the same name, as a file of one's own beside the generated ones can hold: each keeps its row.
    await page.evaluate(() => {
      const a = window.__stabileoActions as unknown as { combineCases(n: string): void };
      a.combineCases('1.0 todos'); a.combineCases('1.0 todos');
    });
    await solveModel(page);

    await page.getByTestId('pr-stage-analyse').click();
    // The panel says what it is building before the rows hold the page: recorded as it shows, for it can come and go between two looks.
    await page.evaluate(() => {
      const w = window as unknown as { building: string[] };
      w.building = [];
      new MutationObserver(() => { const b = document.querySelector('[data-testid="rc-building"]'); if (b) w.building.push(b.textContent ?? ''); }).observe(document.body, { childList: true, subtree: true });
    });
    await page.getByTestId('pr-cmd-rcSheets').click();
    await expect(page.getByTestId('rc-sheets-panel')).toBeVisible();
    // Opening the sheets designs nothing: they wait for the button.
    await expect(page.getByTestId('rc-design')).toBeVisible();
    await expect(page.getByTestId('rc-open-beam')).toHaveCount(0);
    // The physical elements are already read; the walls, one element a storey, are meshed for the sheets.
    await expect(page.getByTestId('rc-recognize')).toHaveCount(0);
    if (BUILD_FEATURES.proPlatesUnified) {
      await page.getByTestId('rc-mesh-walls').click();
      await expect(page.getByTestId('rc-mesh-walls')).toHaveCount(0, { timeout: 120_000 });
    } else {
      await expect(page.getByTestId('rc-mesh-walls')).toHaveCount(0);
    }
    await expect(page.getByTestId('rc-design')).toBeEnabled({ timeout: 120_000 });
    await page.getByTestId('rc-design').click();
    // It says what it is designing, with a bar of members done, before the rows hold the page.
    await expect.poll(() => page.evaluate(() => (window as unknown as { building: string[] }).building.some((x) => x.includes('combinaciones')))).toBe(true);

    await expect(page.getByTestId('rc-open-beam')).toBeEnabled({ timeout: 60_000 });
    await expect(page.getByTestId('rc-open-vertical')).toBeEnabled();
    await page.getByTestId('rc-dd-edit').click();
    const coverInput = (k: string) => page.getByTestId('rc-design-data').getByTestId(`design-data-cover-${k}`);
    const kinds = ['beam', 'column', 'slab', 'wall', 'footing'];
    await coverInput('beam').fill('15');
    await coverInput('beam').dispatchEvent('change');
    await expect(coverInput('beam')).toHaveValue('15');
    const beamShort = (await sheetNotice(page, 'covers')).locator('[data-kind="beam"]');
    await expect(beamShort).toHaveAttribute('data-origin', 'stored');
    const target = Number(await beamShort.getAttribute('data-target'));
    expect(target).toBeGreaterThan(15);
    expect(target % 5).toBe(0);
    const before = Object.fromEntries(await Promise.all(kinds.map(async (k) => [k, await coverInput(k).inputValue()] as const)));
    const shortKinds = await page.locator('[data-notice="covers"]').getByTestId('sheet-notice-line').evaluateAll((items) => items.map((i) => i.getAttribute('data-kind')));
    await page.evaluate(() => { (window as unknown as { building: string[] }).building = []; });
    await page.getByTestId('rc-covers-apply').click();
    await expect(says(page, 'covers')).toHaveCount(0);
    await expect(coverInput('beam')).toHaveValue(String(target));
    for (const k of kinds) if (!shortKinds.includes(k)) await expect(coverInput(k)).toHaveValue(before[k]);
    await expect.poll(() => page.evaluate(() => (window as unknown as { building: string[] }).building.length), { message: 'applying the covers designs the sheets again' }).toBeGreaterThan(0);
    await expect(page.getByTestId('rc-building')).toHaveCount(0, { timeout: 180_000 });
    await expect(page.getByTestId('rc-stale')).toHaveCount(0);
    await expect(page.getByTestId('rc-redesign')).toHaveCount(0);
    await expect(coverInput('beam')).toHaveValue(String(target));
    await page.getByTestId('rc-dd-edit').click();
    if (BUILD_FEATURES.proPlatesUnified) {
      await expect(says(page, 'wallsNoMesh')).toHaveCount(0);
    } else {
      await expect(page.getByTestId('rc-mesh-walls')).toHaveCount(0);
      const noMesh = await sheetNotice(page, 'wallsNoMesh');
      const unmeshed = Number(/(\d+) tabiques? tienen? menos de dos elementos/.exec(await noMesh.innerText())?.[1]);
      expect(unmeshed).toBeGreaterThan(0);
      await expect(noMesh).toContainText('esta versión no malla los tabiques');
      const failing = Number(/(\d+) no verifican?/.exec(await page.getByTestId('rc-open-vertical').innerText())?.[1]);
      expect(failing).toBeGreaterThanOrEqual(unmeshed);
    }
    await expect(page.getByTestId('rc-open-slab')).toBeEnabled();
    await expect(page.getByTestId('rc-panel-code').getByTestId('rc-code-select')).toHaveValue('cirsoc201-2025');
    await expect(page.getByTestId('rc-code-desc')).toHaveAttribute('data-tip', /CIRSOC 201-2025/);

    await page.getByTestId('rc-open-beam').click();
    const ws = page.getByTestId('rc-sheets-workspace');
    await expect(ws).toBeVisible();
    // The close button stays at the top right of the header however its controls wrap, and the table scrolls inside with the panels' scrollbars.
    for (const width of [1920, 1600, 1440, 1280, 1100, 900]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => ws.getByTestId('rc-head').evaluate((h) => h.scrollWidth - h.clientWidth), { message: `header overflow at ${width} px` }).toBeLessThanOrEqual(0);
      // Everything on one row; under 1280 px the tabs take a second one, so that none is out of sight.
      await expect.poll(async () => (await ws.locator('.rcw-head').boundingBox())!.height, { message: `header at ${width} px` }).toBeLessThan(width >= 1280 ? 52 : 84);
      const head = (await ws.locator('.rcw-head').boundingBox())!, close = (await ws.getByTestId('rc-close').boundingBox())!;
      expect(close.x + close.width, `close inside the window at ${width} px`).toBeLessThanOrEqual(width);
      await expect(ws.getByTestId('rc-plans-export')).toBeInViewport({ ratio: 1 });
      expect(close.y - head.y).toBeLessThan(14);
      for (const tab of ['beam', 'vertical', 'slab', 'punching', 'schedule']) await expect(ws.getByTestId(`rc-tab-${tab}`)).toBeInViewport({ ratio: 1 });
      expect(head.x + head.width - (close.x + close.width)).toBeLessThan(16);
    }
    await expect(ws).toHaveClass(/st-panel-scrollbars/);
    expect(await ws.locator('.rcw-body').evaluate((b) => getComputedStyle(b).overflowX)).toMatch(/auto|scroll/);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(ws.getByTestId('rc-code').getByTestId('rc-code-select')).toHaveValue('cirsoc201-2025');
    const lineKeys = () => ws.locator('[data-testid="rc-row"][data-key^="line:"]').evaluateAll(rows => rows.map(row => row.getAttribute('data-key')!).sort());
    const expectedLines = await lineKeys();
    expect(expectedLines.length).toBeGreaterThan(0);
    const first = ws.getByTestId('rc-row').first();
    await expect(first).toContainText(/Verifica|Holgada/);
    await expect(first).not.toContainText('No verifica');
    const generous = ws.locator('tr.st-warn .stc').first();
    if (await generous.count()) {
      const [colour, warn] = await generous.evaluate((el) => {
        const probe = el.appendChild(document.createElement('span'));
        probe.style.color = 'var(--st-warn)';
        const w = getComputedStyle(probe).color;
        probe.remove();
        return [getComputedStyle(el).color, w];
      });
      expect(colour, 'a generous row is not painted as a warning').not.toBe(warn);
    }

    await first.click();
    await expect(ws.getByTestId('rc-line-svg')).toBeVisible();
    const covers = await ws.getByTestId('rc-section').evaluateAll((figs) => figs.map((f) => Number(f.getAttribute('data-cover'))));
    expect(covers.length).toBeGreaterThan(0);
    expect(covers.map((c) => Math.round(c * 1000)), 'the redesigned beam is drawn with the applied cover').toEqual(covers.map(() => target));
    const drawn = await ws.getByTestId('rc-section').evaluateAll((figs) => figs.map((f) => {
      const n = (el: Element, a: string) => Number(el.getAttribute(a));
      const k = n(f, 'data-scale'), tie = n(f, 'data-tie') / 1000;
      const outline = f.querySelector('[data-testid="rc-section-outline"]')!;
      const hoop = f.querySelector('.hoop')!;
      const box = hoop.tagName === 'rect'
        ? { x0: n(hoop, 'x'), y0: n(hoop, 'y'), x1: n(hoop, 'x') + n(hoop, 'width'), y1: n(hoop, 'y') + n(hoop, 'height') }
        : (() => { const p = hoop.getAttribute('points')!.trim().split(/\s+/).map((q) => q.split(',').map(Number)); const xs = p.map((q) => q[0]!), ys = p.map((q) => q[1]!); return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }; })();
      const ox0 = n(outline, 'x'), oy0 = n(outline, 'y'), ox1 = ox0 + n(outline, 'width'), oy1 = oy0 + n(outline, 'height');
      const stirrupNote = [...f.querySelectorAll('.note')].map((d) => d.textContent ?? '').find((t) => /^(?:\d+r )?Ø\d+ c\//.test(t)) ?? '';
      return {
        sides: [box.x0 - ox0, ox1 - box.x1, box.y0 - oy0, oy1 - box.y1].map((px) => px / k - tie / 2),
        tie: n(f, 'data-tie'), noted: Number(/Ø(\d+) c\//.exec(stirrupNote)?.[1]),
        stroke: parseFloat(getComputedStyle(hoop).strokeWidth), k,
      };
    }));
    expect(drawn.length).toBe(covers.length);
    for (const [i, { sides, tie, noted, stroke, k }] of drawn.entries()) {
      expect(tie, `section ${i}: the drawn stirrup is the one its note schedules`).toBe(noted);
      expect(Math.abs(stroke / (tie / 1000 * k) - 1), `section ${i}: the stirrup's stroke is its diameter to scale`).toBeLessThanOrEqual(1e-5);
      for (const [j, c] of sides.entries()) expect(Math.abs(c * 1000 - target), `section ${i}, side ${j}: the stirrup's outer face drawn at the applied cover`).toBeLessThanOrEqual(1e-6);
    }
    // The bars drawn apart and the schedule's marks on them and beside each section go away together.
    await expect(ws.getByTestId('rc-line-marks')).toContainText('A');
    await expect(ws.getByTestId('rc-section-marks').first()).toContainText('A');
    await expect(ws.getByTestId('rc-track').first()).toBeAttached();
    await ws.getByTestId('rc-marks-toggle').uncheck();
    await expect(ws.getByTestId('rc-line-marks')).toHaveCount(0);
    await expect(ws.getByTestId('rc-section-marks')).toHaveCount(0);
    await expect(ws.getByTestId('rc-track')).toHaveCount(0);
    await ws.getByTestId('rc-marks-toggle').check();
    await expect(ws.getByTestId('rc-line-envelope')).toBeVisible();
    const PATH = /^(M[\d.]+,[\d.]+( L[\d.]+,[\d.]+)+ ?)+$/;
    const phiVnIn = (await ws.getByTestId('rc-env-phivn').getAttribute('d'))!.trim();
    const phiVnOut = (await ws.getByTestId('rc-env-phivn-out').getAttribute('d'))!.trim();
    if (phiVnIn) {
      expect(phiVnIn).toMatch(PATH);
    } else {
      expect(phiVnOut, 'a φVn above the chart is drawn along the whole line at its top').toMatch(PATH);
      const axis = ws.getByTestId('rc-env-v-axis');
      const [x1, x2, yAxis] = await Promise.all(['x1', 'x2', 'y1'].map(async (a) => Number(await axis.getAttribute(a))));
      const pts = [...phiVnOut.matchAll(/([\d.]+),([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
      const xs = pts.map((p) => p[0]), ys = [...new Set(pts.map((p) => p[1]))];
      expect(Math.abs(Math.min(...xs) - x1), 'from the line\'s start, to the path\'s 0.1 rounding').toBeLessThanOrEqual(0.05 + 1e-9);
      expect(Math.abs(Math.max(...xs) - x2), 'to the line\'s end').toBeLessThanOrEqual(0.05 + 1e-9);
      expect(ys, 'only at the chart\'s top and bottom edges').toHaveLength(2);
      const edges = [yAxis - (ENV_V / 2 - 4), yAxis + (ENV_V / 2 - 4)];
      const sorted = [...ys].sort((a, b) => a - b);
      for (const [i, y] of sorted.entries()) expect(Math.abs(y - edges[i]!), 'at the plot\'s own edge, ENV_V/2 − 4 from the shear axis, to the path\'s 0.1 rounding').toBeLessThanOrEqual(0.05 + 1e-9);
      const top = Number(await ws.getByTestId('rc-env-vu-scale').getAttribute('data-value'));
      const off = Number(await ws.getByTestId('rc-env-phivn-off').getAttribute('data-value'));
      expect(top).toBeGreaterThan(0);
      expect(off, 'it is clipped only where it exceeds three times the shear demand').toBeGreaterThan(3 * top);
      const esFmt = makeFmt(decimalFor('es'));
      await expect(ws.getByTestId('rc-env-vu-scale')).toHaveText(`${esFmt(top, 0)} kN`);
      await expect(ws.getByTestId('rc-env-phivn-off')).toHaveText(`↥ ${esFmt(off, 0)} kN`);
    }
    await expect(ws.getByTestId('rc-env-mu-scale')).toHaveText(/^\d+ kN·m$/);
    await expect(ws.getByTestId('rc-env-vu-scale')).toHaveText(/^\d+ kN$/);
    await ws.getByTestId('rc-envelope-toggle').uncheck();
    await expect(ws.getByTestId('rc-line-envelope')).toHaveCount(0);
    await ws.getByTestId('rc-envelope-toggle').check();
    await expect(ws.getByTestId('rc-line-cut').first()).toHaveText('1');
    await expect(ws.getByTestId('rc-section').first()).toContainText('1–1');
    await ws.getByTestId('rc-cuts-toggle').uncheck();
    await expect(ws.getByTestId('rc-line-cuts')).toHaveCount(0);
    await ws.getByTestId('rc-cuts-toggle').check();
    await expect(ws.getByTestId('rc-schedule')).toBeVisible();
    await expect(ws.getByTestId('rc-section').first()).toContainText('V1-1 · i');
    await expect(ws.getByTestId('rc-section').first().locator('circle').first()).toBeVisible();
    const proposedStatus = (await first.locator('td.stc').textContent())!.trim();
    expect(proposedStatus).toMatch(/^(Verifica|Holgada)$/);
    const editor = ws.getByTestId('rc-line-editor');
    await editor.getByRole('spinbutton', { name: 'Cantidad' }).first().fill('2');
    await editor.getByRole('spinbutton', { name: 'Cantidad' }).first().press('Tab');
    await editor.getByRole('combobox', { name: 'Diámetro' }).first().selectOption('10');
    await expect(ws.getByTestId('rc-row').first()).toContainText('No verifica');
    const short = ws.getByTestId('rc-span-toggle').filter({ hasText: 'No verifica' }).first();
    const shortSpan = (await short.locator('strong').textContent())!;
    await short.click();
    await expect(ws.getByTestId('rc-checks').filter({ hasText: '✗' }).first()).toBeVisible();
    await short.click();

    await editor.getByRole('button', { name: 'Volver a la propuesta' }).click();
    await expect(ws.getByTestId('rc-row').first().locator('td.stc')).toHaveText(proposedStatus);
    const named = page.getByTestId('rc-span-toggle').filter({ has: page.locator('strong', { hasText: new RegExp(`^${shortSpan.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) });
    const restored = ws.locator('.rcd-span').filter({ has: named }).first();
    const restoredToggle = restored.getByTestId('rc-span-toggle');
    await expect(restoredToggle).toContainText(/Verifica|Holgada/);
    await expect(restoredToggle).not.toContainText('No verifica');
    await restoredToggle.click();
    const restoredChecks = restored.getByTestId('rc-checks');
    await expect(restoredChecks.locator('td.st').first()).toHaveText('✓');
    await expect(restoredChecks.locator('td.st', { hasText: '✗' })).toHaveCount(0);
    await expect(ws.getByTestId('rc-checks').first().locator('td.st', { hasText: '✗' })).toHaveCount(0);
    await restoredToggle.click();

    await ws.getByTestId('rc-span-toggle').first().click();
    await ws.locator('summary', { hasText: 'Por combinación' }).first().click();
    await expect(ws.getByTestId('rc-combos').first()).toBeVisible();
    await expect(ws.getByTestId('rc-combos').first().locator('tr', { hasText: '1.0 todos' })).toHaveCount(2);

    await ws.getByTestId('rc-tab-vertical').click();
    await expect(ws.getByTestId('rc-table-vertical')).toBeVisible();
    await ws.getByTestId('rc-row').first().click();
    await expect(ws.getByTestId('rc-checks').first()).toContainText('Tabla 20.5.1.3.1');
    await expect(ws.getByTestId('rc-checks').first()).toContainText('§10.3.1');
    await expect(ws.getByTestId('rc-section')).toHaveCount(1);
    await expect(ws.getByTestId('rc-section').locator('circle').first()).toBeVisible();
    // The storey in elevation: one tie each spacing from half a spacing above the floor, through the joint above.
    const elev = ws.getByTestId('rc-column-elevation');
    await expect(elev).toBeVisible();
    expect(await elev.getByTestId('rc-elev-tie').count()).toBeGreaterThan(15);
    await expect(elev.getByTestId('rc-elev-zone')).toHaveCount(2);
    await expect(elev).toContainText('§25.7.2.1');
    await expect(elev.getByTestId('rc-elev-note')).toContainText('Una sola separación');
    await ws.getByTestId('rc-tab-slab').click();
    await expect(ws.getByTestId('rc-table-slab')).toBeVisible();
    // A slab's four layers, each switched off and on by itself.
    await ws.getByTestId('rc-row').first().click();
    const slabFig = ws.getByTestId('rc-slab-layers');
    for (const f of ['bottomX', 'bottomY', 'topX', 'topY']) {
      const present = await slabFig.getByTestId(`rc-slab-layer-${f}`).isEnabled();
      await expect(slabFig.getByTestId(`rc-slab-plan-${f}`)).toHaveCount(present ? 1 : 0);
    }
    await slabFig.getByTestId('rc-slab-layer-bottomY').uncheck();
    await expect(slabFig.getByTestId('rc-slab-plan-bottomY')).toHaveCount(0);
    await expect(slabFig.getByTestId('rc-slab-plan-bottomX')).toHaveCount(1);
    await slabFig.getByTestId('rc-slab-layer-bottomY').check();
    await expect(slabFig.getByTestId('rc-slab-plan-bottomY')).toHaveCount(1);
    await ws.getByTestId('rc-tab-vertical').click();
    await expect(ws.getByTestId('rc-table-vertical')).toBeVisible();
    const walls = ws.locator('[data-testid="rc-row"][data-family="wall"]');
    const ground = walls.filter({ hasText: 'N0' });
    await expect(ground).toHaveCount(3);
    await expect(ground.first()).toContainText(/No verifica|Sin armado posible/);
    await ground.first().click();
    await expect(ws.getByTestId('rc-checks').first()).toContainText('La base del tabique apoya en toda su longitud');
    await expect(ws.getByTestId('rc-resize-hint')).toHaveCount(0);
    // One click holds the three bases, solves again and designs again, with the window kept open.
    await ws.getByTestId('rc-wall-hold-base').click();
    const heldStatus = BUILD_FEATURES.proPlatesUnified ? /^(Verifica|Holgada)$/ : /^Necesita una malla más fina$/;
    await expect(ground.first().getByTestId('rc-row-status')).toHaveText(heldStatus, { timeout: 120_000 });
    await expect(ws.getByTestId('rc-progress')).toHaveCount(0);
    await expect(walls.filter({ hasText: 'N0' })).toHaveCount(3);
    await expect(ws.getByTestId('rc-wall-hold-base')).toHaveCount(0);
    await expect(ws.getByTestId('rc-wall-base-unheld')).toHaveCount(0);
    await expect(ws.getByTestId('rc-solve-design')).toHaveCount(0);
    const groundKeys = await ground.evaluateAll(rows => rows.map(row => row.getAttribute('data-key')!));
    expect(groundKeys).toHaveLength(3);
    for (const key of groundKeys) {
      expect(key).toMatch(/^wall:\d+:\d+$/);
      const support = await page.evaluate(id => {
        const snap = JSON.parse(window.__stabileo.serializeProject()).snapshot as {
          groups: [number, { members: { quads?: number[]; plates?: number[] } }][];
          quads: [number, { nodes: number[] }][]; plates: [number, { nodes: number[] }][];
          nodes: [number, { z?: number }][]; supports: [number, { nodeId: number; type: string }][];
        };
        const group = new Map(snap.groups).get(id)!.members;
        const nodes = new Map(snap.nodes), supports = new Map(snap.supports.map(([, s]) => [s.nodeId, s.type]));
        const quads = new Map(snap.quads), plates = new Map(snap.plates);
        const ids = new Set([...(group.quads ?? []).flatMap(q => quads.get(q)!.nodes),
          ...(group.plates ?? []).flatMap(p => plates.get(p)!.nodes)]);
        const ground = [...ids].filter(n => (nodes.get(n)!.z ?? 0) === 0);
        return { nodes: ground.length, fixed: ground.filter(n => supports.get(n) === 'fixed3d').length };
      }, Number(key.split(':')[1]));
      expect(support.nodes, key).toBeGreaterThan(1);
      expect(support.fixed, key).toBe(support.nodes);
      await expect(ws.locator(`[data-testid="rc-row"][data-key="${key}"]`).getByTestId('rc-row-status')).toHaveText(heldStatus);
    }
    if (BUILD_FEATURES.proPlatesUnified) {
      await expect(walls.filter({ hasText: 'N1' }).first()).toContainText('Verifica');
    } else {
      await expect(walls.filter({ hasText: 'N1' }).first().getByTestId('rc-row-status')).toHaveText('Necesita una malla más fina');
      await expect(walls.and(ws.locator('.st-fail'))).toHaveCount(await walls.count());
      await walls.filter({ hasText: 'N1' }).first().click();
      await expect(ws.getByTestId('rc-checks').first()).toContainText('Malla insuficiente para el momento en el plano');
      await walls.filter({ hasText: 'N1' }).first().click();
    }
    // A wall's bars: the verticals and the horizontals, the U-bars that close its edges, each kind switched by itself.
    await walls.filter({ hasText: 'N1' }).first().click();
    const wallFig = ws.getByTestId('rc-wall-detail');
    if (BUILD_FEATURES.proPlatesUnified) {
      await expect(wallFig).toBeVisible();
      await expect(wallFig).toContainText(/Horquillas en los bordes|Una sola cortina: las horizontales terminan con gancho/);
      const ends = wallFig.getByTestId('rc-wall-plan').getByTestId('rc-wall-plan-ends');
      if (/Una sola cortina/.test((await wallFig.textContent()) ?? '')) {
        await expect(ends.locator('path')).toHaveCount(0);
        expect(await ends.getByTestId('rc-wall-plan-hook').count()).toBeGreaterThanOrEqual(2);
      } else await expect(ends.locator('path')).toHaveCount(2);
      await expect(wallFig.getByTestId('rc-wall-note').filter({ hasText: 'Tabique ordinario (capítulo 11)' })).toHaveCount(1);
      await expect(wallFig.getByTestId('rc-wall-plan-column-tag').first()).toHaveText('C1 40×40');
      await wallFig.getByTestId('rc-wall-layer-vertical').uncheck();
      await expect(wallFig.getByTestId('rc-wall-elev-vertical')).toHaveCount(0);
      await expect(wallFig.getByTestId('rc-wall-elev-horizontal')).toHaveCount(1);
    } else {
      await expect(ws.getByTestId('rc-wall-unverified')).toHaveText('Sin verificar: no se dibujan barras hasta que el tabique verifique.');
      await expect(wallFig).toHaveCount(0);
      await expect(ws.getByTestId('rc-wall-plan-ends')).toHaveCount(0);
      await expect(ws.getByTestId('rc-wall-elev-ends')).toHaveCount(0);
    }

    // The code is switched from the sheets themselves: every family is designed again to it at once; the choice is the project's.
    const picker = ws.getByTestId('rc-code').getByTestId('rc-code-select');
    for (const [code, clause] of [['en1992-1-1', '9.2.1.3, 6.1'], ['bs-en1992-1-1', '9.2.1.3, 6.1'], ['ts500-2000', '7.1, 7.3'], ['is456-2000', '26.5.1.1'], ['nbr6118-2023', '17.3.5.2.1'], ['tcvn5574-2018', '8.1.2, 10.3.5'], ['nsr10-c-2010', 'C.10.5.1'], ['e060-2009', '10.5.1, 10.5.2'], ['aci318-19', '§9.7.3, §22.2']] as const) {
      await picker.selectOption(code);
      await expect(ws.getByTestId('rc-progress')).toHaveCount(0, { timeout: 60_000 });
      await expect(ws.getByTestId('rc-stale')).toHaveCount(0);
      await ws.getByTestId('rc-tab-beam').click();
      await expect(ws.getByTestId('rc-row').first()).toBeVisible();
      await ws.getByTestId('rc-row').first().click();
      await expect(ws.getByTestId('rc-checks').first()).toContainText(clause);
      const euro = code === 'en1992-1-1' || code === 'bs-en1992-1-1';
      const alpha = code === 'bs-en1992-1-1' ? 0.85 : 1;
      if (euro) {
        const span = ws.getByTestId('rc-span-toggle').first();
        await span.click();
        const basis = ws.getByTestId('rc-step').filter({ hasText: 'αcc =' }).first();
        await expect(basis).toContainText(`αcc = ${alpha.toFixed(2).replace('.', ',')}`);
      }
      for (const family of ['vertical', 'slab'] as const) {
        await ws.getByTestId(`rc-tab-${family}`).click();
        const row = family === 'vertical' ? ws.locator('[data-testid="rc-row"][data-family="column"]').first() : ws.getByTestId('rc-row').first();
        await expect(row).toBeVisible();
        await row.click();
        const criterion = family === 'vertical' ? (euro ? '9.5.3(3)' : code === 'ts500-2000' ? '7.4.1' : code === 'is456-2000' ? '26.5.3.1(a)' : code === 'nbr6118-2023' ? '17.3.5.3' : code === 'tcvn5574-2018' ? '10.3.3' : code === 'nsr10-c-2010' ? 'C.10.9.1' : code === 'e060-2009' ? '10.9.1' : '§10.6.1.1')
          : euro ? '9.3.1.1(3)' : code === 'ts500-2000' ? 'TS 500' : code === 'is456-2000' ? '26.5.2.1' : code === 'nbr6118-2023' ? '19.3.3.2' : code === 'tcvn5574-2018' ? '8.1.1, 10.3.3' : code === 'nsr10-c-2010' ? 'C.10.5.4' : code === 'e060-2009' ? '9.7.2' : '§8.7.2.2';
        await expect(ws.getByTestId('rc-checks').first()).toContainText(criterion);
        if (euro) {
          const material = ws.getByTestId('rc-step').filter({ hasText: 'fck · fyk → fcd · fyd' }).locator('.val').first();
          const values = (await material.textContent())!.replaceAll(',', '.').match(/\d+(?:\.\d+)?/g)!.map(Number);
          expect(values).toHaveLength(4);
          expect(values[2]).toBeCloseTo(alpha * values[0]! / 1.5, 1);
        }
      }
    }
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('rc-panel-code').getByTestId('rc-code-select')).toHaveValue('aci318-19');

    // Exact reinforcement: every line either bends bars up or says why it cannot, span by span.
    await setDesignOption(page, 'bentBars');
    await page.getByTestId('rc-redesign').click();
    await expect(page.getByTestId('rc-stale')).toHaveCount(0, { timeout: 60_000 });
    await page.getByTestId('rc-open-beam').click();
    expect(await lineKeys()).toEqual(expectedLines);
    for (const key of expectedLines) {
      const summary = ws.locator(`[data-testid="rc-row"][data-key="${key}"]`).getByTestId('rc-line-spans');
      await expect(summary).toHaveCount(1);
      await expect(summary).toContainText(/lev\./);
    }
    const v4 = ws.getByTestId('rc-row').filter({ has: page.locator('td.nm', { hasText: /^V4\D*$/ }) }).first();
    await v4.click();
    if (await v4.getByTestId('rc-line-no-bent').count()) {
      await expect(ws.getByTestId('rc-line-bent-note').first()).toBeVisible();
      for (const reason of await ws.getByTestId('rc-line-bent-note').evaluateAll((xs) => xs.map((x) => x.getAttribute('data-reason')))) expect(['noSagging', 'noHogging', 'short']).toContain(reason);
    } else await expect(ws.getByTestId('rc-bent-bar').first()).toBeVisible();
    await page.keyboard.press('Escape');

    // The project's denser column ends, the design's own setting, drawn in the elevation.
    await setDesignOption(page, 'endZones');
    await page.getByTestId('rc-redesign').click();
    await expect(page.getByTestId('rc-stale')).toHaveCount(0, { timeout: 60_000 });
    await page.getByTestId('rc-open-vertical').click();
    await ws.getByTestId('rc-row').first().click();
    await expect(ws.locator('[data-testid="rc-elev-zone"][data-kind="end"]')).toHaveCount(2);
    await expect(ws.getByTestId('rc-elev-note')).toContainText('el proyecto lo pide');

    // From a row to its element: the window closes, the storey's members are selected and the Members tab is open, to change their section there.
    await expect(ws.getByTestId('rc-resize')).toBeVisible();
    await expect(ws.getByTestId('rc-resize-searching')).toHaveCount(0, { timeout: 20_000 });
    await ws.getByTestId('rc-goto-members').click();
    await expect(ws).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.__stabileo.selection().length)).toBeGreaterThan(0);
    await expect(page.getByTestId('pro-panel-title')).toHaveText('Barras');
  });
}
