/**
 * What Básico hands out: the workbook, the CSV, the figures and the calculation report.
 *
 * The drawing and the report's HTML are covered in unit tests (`lib/export/__tests__`,
 * `engine/__tests__/calc-report-content.test.ts`). What those cannot reach is the path from the
 * buttons to a file: that an export asked for before Calcular solves first, that one asked for
 * on a model that cannot be solved still comes out and says why, and that the figure dialog and
 * the report dialog produce what they offer.
 */
import { test, expect } from './fixtures';
import { openAdvancedFunction } from './advanced-panel';
import * as XLSX from 'xlsx';
import { readFileSync } from 'node:fs';

type Page = import('@playwright/test').Page;

async function openProject(page: Page) {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 60_000 });
  const panel = page.locator('[data-testid="basic-panel"][data-panel="project"]');
  if (await panel.count() === 0) await page.getByTestId('hdr-project').click();
  await expect(panel).toBeVisible();
}

async function download(page: Page, click: () => Promise<void>): Promise<{ name: string; path: string }> {
  const [d] = await Promise.all([page.waitForEvent('download'), click()]);
  return { name: d.suggestedFilename(), path: (await d.path())! };
}

function sheets(path: string): Record<string, string> {
  const wb = XLSX.read(readFileSync(path));
  return Object.fromEntries(wb.SheetNames.map((n) => [n, XLSX.utils.sheet_to_csv(wb.Sheets[n]!)]));
}

test.describe('Básico exports', () => {
  for (const space of [false, true]) test(`@slow known wrong result: #2491 a ${space ? '3D' : '2D'} reaction figure uses the selected case and combination loads`, async ({ page }) => {
    test.setTimeout(120_000);
    await openProject(page);
    await page.evaluate(() => window.__stabileoActions.loadModelData({
      name: 'Reaction export',
      materials: [{ id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 78.5 }],
      sections: [{ id: 1, name: 'Beam', a: 0.01, iz: 0.0001, iy: 0.0001, j: 0.00001 }],
      nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 4, y: 0, z: 0 }, { id: 3, x: -4, y: 0, z: 0 }],
      elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 },
        { id: 2, type: 'frame', nodeI: 3, nodeJ: 1, materialId: 1, sectionId: 1 }],
      supports: [{ id: 1, nodeId: 1, type: 'fixed', dz: 0.001 }, { id: 2, nodeId: 3, type: 'fixed' }],
      loads: [
        { type: 'nodal', data: { id: 1, nodeId: 2, fx: 0, fz: -10, my: 0, caseId: 1 } },
        { type: 'nodal', data: { id: 2, nodeId: 2, fx: 0, fz: 30, my: 0, caseId: 2 } },
      ],
      plates: [], quads: [], constraints: [],
      loadCases: [{ id: 1, type: 'D', name: 'Dead' }, { id: 2, type: 'L', name: 'Live' }],
      combinations: [{ id: 1, name: '2D + 3L', factors: [{ caseId: 1, factor: 2 }, { caseId: 2, factor: 3 }] }],
    }));
    await page.getByTestId('rb-cmd-load').click();
    await page.locator('.combos-fold > summary').click();
    await page.getByTestId('load-cases-toggle').check();
    await page.getByTestId('selfweight-toggle').uncheck();
    if (space) await page.getByTestId('ws-space').click();
    await page.evaluate(() => window.__stabileoActions.solve());

    const planeLabels = space ? null : await page.locator('.viewport2d-wrapper canvas').first().evaluateHandle(canvas => {
      const context = (canvas as HTMLCanvasElement).getContext('2d')!;
      const labels: { text: string; color: string; x: number; y: number }[] = [];
      const arrows: { color: string; axis: 'x' | 'z'; direction: number; x: number; y: number }[] = [];
      let points: [number, number][] = [];
      const begin = context.beginPath.bind(context), move = context.moveTo.bind(context), line = context.lineTo.bind(context);
      const fill = context.fill.bind(context);
      context.beginPath = () => { points = []; begin(); };
      context.moveTo = (x, y) => { points = [[x, y]]; move(x, y); };
      context.lineTo = (x, y) => { points.push([x, y]); line(x, y); };
      context.fill = new Proxy(fill, { apply(target, receiver, args) {
        if (points.length === 3) {
          const [tip, left, right] = points;
          if (left[1] === right[1] && tip[0] === (left[0] + right[0]) / 2 && right[0] > left[0])
            arrows.push({ color: String(context.fillStyle), axis: 'z', direction: Math.sign(tip[1] - left[1]), x: tip[0], y: tip[1] });
          if (left[0] === right[0] && tip[1] === (left[1] + right[1]) / 2 && right[1] > left[1])
            arrows.push({ color: String(context.fillStyle), axis: 'x', direction: Math.sign(tip[0] - left[0]), x: tip[0], y: tip[1] });
        }
        return Reflect.apply(target, receiver, args);
      } });
      const clear = context.clearRect.bind(context);
      const draw = context.fillText.bind(context);
      const state = { labels, arrows, frame: 0, highlights: 0 };
      const arc = context.arc.bind(context);
      context.arc = (...args) => {
        if (context.strokeStyle === '#4ecdc4' && args[2] === 14) state.highlights++;
        arc(...args);
      };
      context.clearRect = (...args) => { state.frame++; state.highlights = 0; labels.length = 0; arrows.length = 0; clear(...args); };
      context.fillText = (text, ...args) => { labels.push({ text, color: String(context.fillStyle), x: args[0], y: args[1] }); draw(text, ...args); };
      return state;
    });
    for (const [set, expected, absent] of [
      ['case_1', ['10'], ['30']],
      ['combo_1', ['20', '90'], ['10', '30']],
    ] as const) {
      if (planeLabels) await page.evaluate(() => window.__stabileoActions.setReactionView(false));
      await page.getByTestId('rb-cmd-momentY').click();
      await page.getByTestId('results-view-bar').locator('select').first().selectOption(set);
      const comparison = page.getByTestId('results-view-bar').locator('select').nth(1);
      await comparison.selectOption({ label: 'Imposed settlements' });
      if (planeLabels) {
        await expect.poll(() => planeLabels.evaluate(({ labels }) => labels.some(label => label.text === 'Overlay: Imposed settlements'))).toBe(true);
      } else {
        await expect(page.getByText('Overlay: Imposed settlements', { exact: true })).toBeVisible();
      }
      const settlementMoment = 6 * 200000 * 1000 * 0.0001 * 0.001 / 4 ** 2;
      await expect.poll(() => page.evaluate(space => space
        ? Reflect.get(window, '__overlayMomentPeak')
        : Number(document.querySelector<HTMLCanvasElement>('.viewport2d-wrapper canvas')?.dataset.overlayPeak), space)).toBeCloseTo(settlementMoment, 9);
      await comparison.selectOption('none');
      if (planeLabels) {
        const checkForces = async () => {
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          const painted = await planeLabels.jsonValue();
          const node = await page.locator('.viewport2d-wrapper canvas').first().evaluate(canvas => {
            const point = window.__stabileo.nodeScreenPos(2)!;
            const box = canvas.getBoundingClientRect();
            return { x: point.x - box.x, y: point.y - box.y };
          });
          const arrows = painted.arrows.filter(a => a.color === '#ff4444' || a.color === '#4ea8de');
          for (const arrow of arrows) {
            expect(arrow.axis).toBe('z');
            expect(arrow.x).toBeCloseTo(node.x, 8);
            expect(arrow.y).toBeCloseTo(node.y, 8);
          }
          const forces = painted.labels.flatMap(({ text, color, x, y }) => {
            const match = /\b(F[xyz])=([+−-]?\d+(?:[.,]\d+)?)\s*kN\b/i.exec(text);
            if (!match) return [];
            const distance = (a: typeof arrows[number]) => Math.hypot(a.x - x, a.y - y);
            const nearest = arrows.filter(a => a.color === color).sort((a, b) => distance(a) - distance(b))[0];
            const direction = nearest && arrows.splice(arrows.indexOf(nearest), 1)[0].direction;
            return [[match[1], Number(match[2].replace(',', '.').replace('−', '-')), direction]];
          });
          expect(arrows).toEqual([]);
          expect(forces.sort(), JSON.stringify(painted)).toEqual(expected.map(value => ['Fz', Number(value) * (value === '90' ? 1 : -1), value === '90' ? -1 : 1]).sort());
        };
        await openAdvancedFunction(page, 'whatif');
        if (await page.getByTestId('whatif-show-loads').getAttribute('aria-pressed') === 'false') await page.getByTestId('whatif-show-loads').click();
        await checkForces();
        const previous = (await planeLabels.jsonValue()).frame;
        await page.evaluate(() => window.__stabileoActions.setReactionView(true));
        const reaction = set === 'case_1' ? 10 : -2 * settlementMoment / 4;
        await expect.poll(() => planeLabels.evaluate(({ labels, frame }, { previous, reaction }) =>
          frame > previous && labels.some(label => label.text === 'Rz=' + reaction.toFixed(2) + ' kN' && label.color === '#00e676'),
          { previous, reaction })).toBe(true);
        if (set !== 'case_1') {
          const atThree = -2 * settlementMoment / 4;
          const applied = 3 * 30 - 2 * 10;
          const expectedByX = [atThree, -applied - atThree];
          await expect.poll(() => planeLabels.evaluate(state => state.labels
            .filter(label => label.color === '#00e676' && label.text.startsWith('Rz='))
            .sort((a, b) => a.x - b.x).map(label => label.text))).toEqual(expectedByX.map(force => 'Rz=' + force.toFixed(2) + ' kN'));
        }
        await checkForces();
        const beforeSelection = (await planeLabels.jsonValue()).frame;
        await page.evaluate(() => window.__stabileoActions.selectLoad(2));
        expect(await page.evaluate(() => window.__stabileo.selectionByKind().loads)).toEqual([2]);
        await expect.poll(() => planeLabels.evaluate(state => state.frame)).toBeGreaterThan(beforeSelection);
        await expect.poll(() => planeLabels.evaluate(state => state.highlights)).toBe(set === 'case_1' ? 0 : 1);
      }
      await page.getByTestId('hdr-project').click();
      await page.getByTestId('export-drawings').click();
      await page.getByTestId('view-export-format-svg').click();
      const section = page.getByTestId('view-export-content');
      if (!(await section.getByTestId('view-export-model').isVisible())) await section.locator('summary').click();
      await page.getByTestId('view-export-model').uncheck();
      await page.getByTestId('view-export-reactions').check();
      const file = await download(page, () => page.getByTestId('view-export-download').click());
      const svg = readFileSync(file.path, 'utf8');
      for (const value of expected) expect(svg).toMatch(new RegExp(`(?:>|[^0-9])${value}(?:\\.0+)? kN(?:<|[^·])`));
      if (set === 'case_1') expect([...svg.matchAll(/10(?:\.0+)? kN(?!·)/g)].length).toBeGreaterThanOrEqual(2);
      for (const value of absent) expect(svg).not.toMatch(new RegExp(`(?:>|[^0-9])${value}(?:\\.0+)? kN(?:<|[^·])`));
    }
  });

  test('a workbook asked for before solving solves first; one that cannot solve says why', async ({ page }) => {
    test.setTimeout(120_000);
    await openProject(page);

    // Nothing to solve yet: the workbook still comes out, and its results sheets send the reader
    // to the summary, which carries the reason.
    const results = async (f: 'xlsx' | 'csv') => download(page, async () => { await page.getByTestId('export-results').click(); await page.getByTestId(`results-format-${f}`).click(); await page.getByTestId('results-export-download').click(); });
    let wb = sheets((await results('xlsx')).path);
    const names = Object.keys(wb);
    expect(wb[names[0]!]).toMatch(/could not be solved/i);
    expect(Object.values(wb).join('\n')).toMatch(/fix the error described in the Summary sheet/i);

    await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
    wb = sheets((await results('xlsx')).path);
    const reactions = Object.entries(wb).find(([n]) => /reaction/i.test(n))?.[1] ?? '';
    // Two fixed bases, with numbers: solved by the export itself.
    expect(reactions.split('\n').filter((l) => /^\d+,/.test(l))).toHaveLength(2);

    const csv = readFileSync((await results('csv')).path, 'utf8');
    expect(csv.split('\n')[0]).toMatch(/^# Stabileo/);
  });

  test('the view dialog makes vector figures of what is chosen, and there is no DXF', async ({ page }) => {
    test.setTimeout(120_000);
    await openProject(page);
    await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
    await expect(page.locator('[data-testid="basic-panel"]').getByRole('button', { name: 'DXF', exact: true })).toHaveCount(0);

    await page.getByTestId('export-drawings').click();
    await page.getByTestId('view-export-format-svg').click();
    const dialog = page.getByTestId('view-export-dialog');
    await expect(dialog).toBeVisible();
    await page.getByTestId('view-export-despiece').check();
    await page.getByTestId('view-export-moment').check();
    const svg = await download(page, () => page.getByTestId('view-export-download').click());
    expect(svg.name).toMatch(/\.svg$/);
    const text = readFileSync(svg.path, 'utf8');
    expect(text).toContain('<svg');
    // Drawn, not captured: paths and text, no raster.
    expect(text).toContain('<path');
    expect(text).toMatch(/kN·m/);
    expect(text).not.toContain('<image');
    await expect(dialog).toBeHidden();

    await page.getByTestId('export-drawings').click();
    await page.getByTestId('view-export-format-png').click();
    const png = await download(page, () => page.getByTestId('view-export-download').click());
    expect(png.name).toMatch(/\.png$/);
    expect(readFileSync(png.path).subarray(1, 4).toString()).toBe('PNG');
  });

  for (const space of [false, true]) test(`@smoke member colour and colour map export with their values and key, in ${space ? '3D' : '2D'}`, async ({ page }) => {
    test.setTimeout(120_000);
    await openProject(page);
    await page.evaluate((id) => window.__stabileoActions.loadExample(id), space ? '3d-portal-frame' : 'portal-frame');
    await page.evaluate(() => window.__stabileoActions.solve());
    for (const content of ['axialColor', 'colorMap']) {
      await page.getByTestId('hdr-project').click();
      if (!(await page.getByTestId('export-drawings').isVisible())) await page.getByTestId('hdr-project').click();
      await page.getByTestId('export-drawings').click();
      await page.getByTestId('view-export-format-svg').click();
      const section = page.getByTestId('view-export-content');
      if (!(await section.getByTestId('view-export-model').isVisible())) await section.locator('summary').click();
      for (const c of ['model', 'reactions', 'despiece', 'moment', 'shear', 'axial', 'deformed', 'axialColor', 'colorMap']) {
        await page.getByTestId(`view-export-${c}`).setChecked(c === content);
      }
      const file = await download(page, () => page.getByTestId('view-export-download').click());
      const svg = readFileSync(file.path, 'utf8');
      if (content === 'axialColor') {
        expect(svg).toContain('Tension (+)');
        expect(svg).toMatch(/>-\d+\.\d kN</);
      } else {
        expect(svg).toMatch(/>\d+(\.\d+)? (kN·m|kN)</);
        expect(svg).toContain('rgb(255,0,0)');
      }
    }
  });

  test('the report carries the chosen parts: kinematics, free body and diagrams', async ({ page }) => {
    test.setTimeout(120_000);
    await openProject(page);
    await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
    await page.getByTestId('export-report').click();
    await expect(page.getByTestId('calc-report-dialog')).toBeVisible();
    // The members' dimensions, asked for in Figures.
    await page.getByTestId('calc-report-figures').locator('summary').click();
    await page.getByTestId('calc-report-lengths').check();
    const [report] = await Promise.all([page.waitForEvent('popup'), page.getByTestId('calc-report-generate').click()]);
    await report.waitForLoadState();
    // The tab opens inside the click and the report arrives once it is built: wait for it.
    await expect(report.locator('h1#sec-kinematics')).toBeVisible({ timeout: 60_000 });
    const lengthTexts = await report.locator('figure.result-fig svg text').evaluateAll((ts) => ts.filter((x) => /^\d+\.\d{2} m$/.test(x.textContent ?? '')).length);
    expect(lengthTexts).toBeGreaterThan(0);
    await expect(report.locator('h1#sec-kinematics')).toBeVisible();
    await expect(report.locator('h1#sec-despiece')).toBeVisible();
    // The model figure, then the loaded structure, the free body, the deformed shape, M, V and N.
    await expect(report.locator('figure.result-fig svg')).toHaveCount(6);
    await expect(report.locator('h1#sec-forces')).toBeVisible();
  });
});
