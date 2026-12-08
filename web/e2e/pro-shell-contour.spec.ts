import { readFileSync } from 'node:fs';
import * as XLSX from 'xlsx';
import { test, expect, loadModel, solveModel, resultCmd, resultTable } from './fixtures';

/**
 * The shell contour, on the model it exists for.
 *
 * A raft's whole result is its bending field, and the contour opened on von
 * Mises — which for a slab in bending is ≈ 0. The plate came out one flat
 * colour under a notice saying the component was negligible, and the reader
 * had to already know which of nine components a raft is about in order to
 * find the map that was there all along. "Shell results do not work" is a
 * reasonable thing to conclude from that.
 */
test.describe('@smoke PRO — the shell contour opens on something worth looking at', () => {
  test('a raft opens on a component that varies, not on one that is ≈ 0', async ({ pro: page }) => {
    await loadModel(page, 'mat-foundation');
    await solveModel(page);

    await page.getByTestId('pr-stage-analyse').click();
    /* Stress is one command now: the "Colour maps" group is gone, because a
       colour map is a way of DRAWING a quantity rather than a quantity. */
    await (await resultCmd(page, 'stress')).click();
    await page.getByTestId('pro-stress-members').uncheck();

    /* First, not second: in stress mode the variable dropdown is gone —
       the command already said which variable. */
    const component = page.locator('select.pro-viz-sel').first();
    await expect(component).toBeVisible();

    /*
     * Asserted through the OPTION LABEL, which is where the application states
     * its own verdict: the selector appends "— ≈0" to a component it has
     * measured as negligible for this result set. So this reads the app's
     * judgement rather than hard-coding which component a raft ought to show,
     * which would be a second opinion that could drift from the first.
     */
    const chosen = await component.inputValue();
    const label = await component.locator(`option[value="${chosen}"]`).textContent();
    expect(label, `opened on ${chosen}`).not.toContain('≈0');

    // And the legend is showing a real range, not a degenerate one.
    const legend = page.locator('.shell-legend');
    await expect(legend).toBeVisible();
    await expect(legend).not.toHaveClass(/shell-legend-empty/);
  });

  test('known wrong result: #1927 — hiding every contour mesh clears the painted indication while stress data is available', async ({ pro: page }) => {
    await page.addInitScript(() => {
      const events = new EventTarget();
      const scenes: import('three').Scene[] = [];
      events.addEventListener('observe', event => {
        const object = (event as CustomEvent).detail;
        if (object.isScene) scenes.push(object);
      });
      Object.assign(window, {
        __THREE_DEVTOOLS__: events,
        toggleTestShells(visible: boolean) {
          let count = 0;
          for (const scene of scenes) scene.traverse(object => {
            if (object.userData.shellFace) { object.visible = visible; count++; }
          });
          return count;
        },
      });
    });
    await page.reload();
    await page.waitForFunction(() => !!window.__stabileoActions && window.__stabileo.solverReady());
    await loadModel(page, 'mat-foundation');
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await (await resultCmd(page, 'stress')).click();
    await page.getByTestId('pro-stress-members').uncheck();
    await expect.poll(() => page.evaluate(() => window.__stabileo.hasDrawnResults())).toBe(true);
    for (const visible of [false, true]) {
      expect(await page.evaluate(v => (window as Window & { toggleTestShells(v: boolean): number }).toggleTestShells(v), visible)).toBeGreaterThan(0);
      const size = page.viewportSize()!;
      await page.setViewportSize({ width: size.width + 1, height: size.height });
      await expect(page.locator('.shell-legend')).toBeVisible();
      await expect.poll(() => page.evaluate(() => window.__stabileo.hasDrawnResults())).toBe(visible);
    }
  });

  test('a component chosen by hand is never overridden', async ({ pro: page }) => {
    await loadModel(page, 'mat-foundation');
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    /* Stress is one command now: the "Colour maps" group is gone, because a
       colour map is a way of DRAWING a quantity rather than a quantity. */
    await (await resultCmd(page, 'stress')).click();
    await page.getByTestId('pro-stress-members').uncheck();

    /* First, not second: in stress mode the variable dropdown is gone —
       the command already said which variable. */
    const component = page.locator('select.pro-viz-sel').first();
    await component.selectOption('vonMises');
    /* Negligible here, and that is the reader's business: they asked for it,
       possibly to confirm exactly that it is negligible. */
    await page.waitForTimeout(300);
    await expect(component).toHaveValue('vonMises');
  });
});

test.describe('@smoke PRO — the shells\' faces and criteria', () => {
  test('a raft lists its faces\' Von Mises and Tresca, and exports every column', async ({ pro: page }) => {
    await loadModel(page, 'mat-foundation', { meshBeforeAnalysis: false });
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await resultTable(page, 'shells');
    const faces = page.getByTestId('shell-faces');
    await expect(faces).toBeVisible();
    // A slab in bending: its faces carry what its membrane does not.
    await expect(faces.locator('tbody tr').first()).toBeVisible();
    const selected = page.getByTestId('pr-load-select');
    const firstCombo = await selected.locator('option[value^="combo:"]').first().getAttribute('value');
    await selected.selectOption(firstCombo!);
    const comboId = firstCombo!.slice('combo:'.length);
    const comboName = await selected.locator('option:checked').textContent();
    const wait = page.waitForEvent('download');
    await page.getByTestId('shell-faces-csv').click();
    const dl = await wait;
    expect(dl.suggestedFilename()).toBe('shells.csv');
    // The CSV opens with its provenance as `# key: value` lines, then the table.
    const raw = readFileSync((await dl.path())!, 'utf8');
    expect(raw.split('\n')[0]).toMatch(/^# /);
    const text = raw.split('\n').filter((l) => !l.startsWith('# ')).join('\n');
    const header = text.split('\n')[0]!;
    for (const col of ['topVonMises [kN/m²]', 'bottomTresca [kN/m²]', 'SZZ [kN/m²]', 'MXX [kN·m/m]']) expect(header).toContain(col);
    const csv = XLSX.read(text, { type: 'string' });
    const assertSource = (sheet: XLSX.WorkSheet) => {
      const rows = XLSX.utils.sheet_to_json<{ source: string; sourceId: number; sourceName: string }>(sheet);
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect(row.source).toBe('combination');
        expect(row.sourceId).toBe(Number(comboId));
        expect(row.sourceName).toBe(comboName);
      }
    };
    assertSource(csv.Sheets[csv.SheetNames[0]!]!);
    const excelWait = page.waitForEvent('download');
    await page.getByTestId('shell-faces-xlsx').click();
    const excel = await excelWait;
    const wb = XLSX.read(readFileSync((await excel.path())!), { type: 'buffer' });
    assertSource(wb.Sheets.ShellCentres!);
  });
});
