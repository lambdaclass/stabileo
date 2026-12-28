import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, solveModel, foldSideViews } from './fixtures';
import { setDesignOption } from './design-options';
if (BUILD_FEATURES.proRcSheets) {

  /**
   * The slabs of a level of the seven-storey example in one plan: one bar per package with its legs
   * folded onto the plan, the base mesh, the other bottom bars and the top bars switched apart, the
   * labels clear of each other on a plan as wide as the window, the strips adding up to what the panels
   * require, the corner bars of the exterior corners, and the bent-bar option laying every other span
   * bar over both supports, bent at ln/8 of a two-way panel.
   */
  test.use({ appLocale: 'es' });

  test('@slow the reinforcement sheets draw the slabs of a level as one plan', async ({ pro: page }) => {
    test.setTimeout(180_000);
    await loadModel(page, 'pro-edificio-7p');
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('pr-cmd-rcSheets').click();
    await expect(page.getByTestId('rc-design')).toBeEnabled({ timeout: 60_000 });
    await page.getByTestId('rc-design').click();
    await expect(page.getByTestId('rc-open-slab')).toBeEnabled({ timeout: 60_000 });

    await page.setViewportSize({ width: 1440, height: 1400 });
    await page.getByTestId('rc-open-slab').click();
    const ws = page.getByTestId('rc-sheets-workspace');
    await expect(ws.getByTestId('rc-table-slab')).toBeVisible();
    await foldSideViews(page);
    await ws.getByTestId('rc-slab-view-plan').click();
    await expect(ws.getByTestId('rc-table-slab')).toHaveCount(0);
    const level = ws.locator('.rcw-tools select');
    const fig = ws.getByTestId('rc-slab-plan-level');
    const shown = (await fig.getAttribute('data-level'))!;
    await level.selectOption((await level.locator('option').nth(2).getAttribute('value'))!);
    await expect(fig).not.toHaveAttribute('data-level', shown);
    const second = (await level.locator('option').nth(2).textContent())!.trim();

    const bars = fig.getByTestId('rc-plan-bar');
    const rows = fig.getByTestId('rc-plan-schedule').locator('tbody tr');
    const base = await fig.getByTestId('rc-plan-show-base').count();
    if (base) await fig.getByTestId('rc-plan-show-base').check();
    await expect.poll(() => bars.count()).toBeGreaterThan(10);
    expect(await bars.count()).toBe(await rows.count());
    const marks = await bars.evaluateAll((g) => g.map((x) => x.getAttribute('data-mark')));
    expect(new Set(marks).size).toBe(marks.length);
    await expect(fig.locator('[data-testid="rc-plan-bar"][data-layer="top"][data-kind="support"]').first()).toBeVisible();
    await expect(fig.locator('[data-testid="rc-plan-bar"][data-layer="top"]').first()).toContainText(/Ø\d+ c\/\d+(,\d+)? L=\d+,\d\d/);
    expect(await fig.locator('[data-testid="rc-plan-bar"][data-layer="top"] [data-testid="rc-plan-leg"]').count()).toBeGreaterThan(0);
    const stripCount = async () => {
      const m = /Franjas verificadas con el área que piden los paños: (\d+) de (\d+)$/.exec((await fig.getByTestId('rc-plan-checks').textContent()) ?? '');
      expect(m, 'the strip count is stated').not.toBeNull();
      return { ok: Number(m![1]), of: Number(m![2]) };
    };
    const checkIds = async () => ((await fig.getByTestId('rc-plan-checks').getAttribute('data-checks')) ?? '').split('|').filter(Boolean);
    const strips = await stripCount();
    const stripIds = await checkIds();
    expect(stripIds).toHaveLength(strips.of);
    expect(strips.of).toBeGreaterThan(4);
    expect(strips.ok).toBe(strips.of);
    await expect(fig.getByTestId('rc-plan-checks')).not.toHaveClass(/\bbad\b/);
    await expect(fig.getByTestId('rc-plan-short')).toHaveCount(0);
    await expect(fig.getByTestId('rc-plan-cantilever')).toHaveCount(1);
    const svg = fig.getByTestId('rc-plan-svg');
    expect((await svg.boundingBox())!.width).toBeGreaterThan((await fig.boundingBox())!.width - 40);
    const labels = await fig.getByTestId('rc-plan-label').evaluateAll((xs) => xs.map((x) => { const r = x.getBoundingClientRect(); return { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom, t: x.textContent }; }));
    for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) {
      const a = labels[i]!, b = labels[j]!;
      expect(a.x0 < b.x1 - 1 && b.x0 < a.x1 - 1 && a.y0 < b.y1 - 1 && b.y0 < a.y1 - 1, `${a.t} / ${b.t}`).toBe(false);
    }
    expect(await fig.locator('[data-testid="rc-plan-bar"][data-layer="bottom"] [data-testid="rc-plan-leg"]').count()).toBeGreaterThan(0);
    await expect(fig.getByTestId('rc-plan-corners')).toContainText('§8.7.3.1');
    await fig.screenshot({ path: test.info().outputPath('slab-plan.png') });

    await fig.getByTestId('rc-plan-show-top').uncheck();
    await expect(fig.locator('[data-testid="rc-plan-bar"][data-layer="top"]')).toHaveCount(0);
    expect(await fig.locator('[data-testid="rc-plan-bar"][data-layer="bottom"]').count()).toBeGreaterThan(0);
    await fig.getByTestId('rc-plan-show-top').check();
    if (base) {
      await fig.getByTestId('rc-plan-show-base').uncheck();
      await expect(fig.getByTestId('rc-plan-base-note')).toBeVisible();
      expect(await fig.locator('[data-testid="rc-plan-bar"][data-layer="top"]').count()).toBeGreaterThan(0);
      await fig.getByTestId('rc-plan-show-base').check();
    }
    if (await fig.getByTestId('rc-plan-show-bottom').isEnabled()) await fig.getByTestId('rc-plan-show-bottom').uncheck();
    if (base) await fig.getByTestId('rc-plan-show-base').uncheck();
    await expect(fig.locator('[data-testid="rc-plan-bar"][data-layer="bottom"]')).toHaveCount(0);
    await fig.screenshot({ path: test.info().outputPath('slab-plan-top.png') });

    await ws.getByTestId('rc-slab-view-panels').click();
    await expect(ws.getByTestId('rc-table-slab')).toBeVisible();

    // A panel given too little bottom steel by hand: its strips stop verifying, the plan says which and how many.
    const panel = ws.getByTestId('rc-row').filter({ has: page.locator('td:nth-child(2)', { hasText: new RegExp(`^${second}$`) }) }).first();
    await panel.click();
    const bottomX = ws.getByTestId('rc-editor').locator('fieldset').first();
    // The thinnest bar the design data offer, at the widest spacing the box takes.
    await bottomX.locator('select').selectOption((await bottomX.locator('select option').first().getAttribute('value'))!);
    await bottomX.locator('input[type="number"]').fill('40');
    await bottomX.locator('input[type="number"]').press('Tab');
    await expect(panel.locator('td.stc')).toHaveText('No verifica');
    await ws.getByTestId('rc-slab-view-plan').click();
    await level.selectOption({ label: second });
    await expect(fig.getByTestId('rc-plan-checks')).toHaveClass(/\bbad\b/);
    const failing = await stripCount();
    expect(failing.of).toBe(strips.of);
    expect(failing.ok).toBeLessThan(failing.of);
    await expect(fig.getByTestId('rc-plan-short')).not.toHaveCount(0);
    await expect(fig.getByTestId('rc-plan-short').first()).toContainText('<');
    await ws.getByTestId('rc-slab-view-panels').click();
    if (!(await ws.getByTestId('rc-editor').isVisible())) await panel.click();
    await ws.getByTestId('rc-editor').getByRole('button', { name: 'Volver a la propuesta' }).click();
    await expect(panel.locator('td.stc')).not.toHaveText('No verifica');
    await page.keyboard.press('Escape');

    await setDesignOption(page, 'slabBentBars');
    await page.getByTestId('rc-redesign').click();
    await expect(page.getByTestId('rc-stale')).toHaveCount(0, { timeout: 60_000 });
    await page.getByTestId('rc-open-slab').click();
    await ws.getByTestId('rc-slab-view-plan').click();
    await level.selectOption({ label: second });
    await expect(fig.locator('[data-testid="rc-plan-bar"][data-kind="bent"]').first()).toBeVisible();
    await expect(fig.getByTestId('rc-plan-bend')).toContainText('1/8·ln');
    const acrossTwoSupports = await svg.evaluate(el => {
      const coordinate = (element: Element, attribute: string) => Number(element.getAttribute(attribute));
      const panels = [...el.querySelectorAll('rect.panel')].map(r => {
        const x = coordinate(r, 'x'), y = coordinate(r, 'y');
        return { x, y, end: x + coordinate(r, 'width'), bottom: y + coordinate(r, 'height') };
      });
      const beams = [...el.querySelectorAll('line.support')].filter(b => b.getAttribute('x1') === b.getAttribute('x2'));
      return [...el.querySelectorAll<SVGPolylineElement>('g[data-kind="bent"][data-dir="x"] .rod')].flatMap(rod => {
        const left = rod.points.getItem(3), right = rod.points.getItem(4);
        const panel = panels.find(p => left.y > p.y && left.y < p.bottom && left.x > p.x && right.x < p.end);
        if (!panel) return [];
        const widthAt = (x: number) => {
          const widths = beams.filter(b => Math.abs(coordinate(b, 'x1') - x) <= 4 * Number.EPSILON * Math.max(1, Math.abs(x))
            && Math.min(coordinate(b, 'y1'), coordinate(b, 'y2')) <= left.y && Math.max(coordinate(b, 'y1'), coordinate(b, 'y2')) >= left.y)
            .map(b => coordinate(b, 'stroke-width'));
          return widths.length ? Math.max(...widths) : 0;
        };
        const wl = widthAt(panel.x), wr = widthAt(panel.end);
        if (!wl || !wr) return [];
        const lo = panel.x + wl / 2, hi = panel.end - wr / 2;
        return [{ left: (left.x - lo) / (hi - lo), right: (hi - right.x) / (hi - lo) }];
      });
    });
    expect(acrossTwoSupports).toHaveLength(4);
    for (const bend of acrossTwoSupports) {
      expect(bend.left).toBeCloseTo(1 / 8, 5);
      expect(bend.right).toBeCloseTo(1 / 8, 5);
    }
    await expect(fig.locator('[data-testid="rc-plan-bar"][data-kind="corner"]').first()).toBeVisible();
    await expect(fig.getByTestId('rc-plan-checks')).not.toHaveClass(/\bbad\b/);
    const bentStrips = await stripCount();
    await expect(fig.getByTestId('rc-plan-checks')).toHaveText(`Franjas verificadas con el área que piden los paños: ${bentStrips.of} de ${bentStrips.of}`);
    const bentIds = await checkIds();
    expect(bentIds).toHaveLength(bentStrips.of);
    const added = [...bentIds];
    for (const id of stripIds) {
      const at = added.indexOf(id);
      expect(at, `${id} is still checked once the bars are bent`).toBeGreaterThanOrEqual(0);
      added.splice(at, 1);
    }
    for (const id of added) expect(id, 'a check bending adds is a corner sample').toMatch(/^corner:/);
    await expect(fig.getByTestId('rc-plan-short')).toHaveCount(0);
    await fig.screenshot({ path: test.info().outputPath('slab-plan-bent.png') });
  });
}
