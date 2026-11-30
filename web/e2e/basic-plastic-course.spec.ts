import { test, expect, type Page } from './fixtures';
import { openAdvancedFunction, openStepsCatalog, expandStepsCatalog, revealStepsMethod } from './advanced-panel';

const SHOTS = process.env.PLASTIC_SHOTS;

/** A tap at fraction t of the way from node a to node b. */
async function tapAt(page: Page, a: number, b: number, t: number) {
  const [p, q] = await page.evaluate(([i, j]) => [window.__stabileo.nodeScreenPos(i), window.__stabileo.nodeScreenPos(j)], [a, b]);
  await page.mouse.click(p!.x + (q!.x - p!.x) * t, p!.y + (q!.y - p!.y) * t);
}

test.describe('@slow plastic collapse, explained', () => {
  test('collapse, λ–δ, mechanism and a sway mechanism chosen by hand', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/app/basic?e2e=1');
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 60_000 });
    await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
    await openAdvancedFunction(page, 'plastic');
    const collapse = 1925 / 27;
    const displayed = Number(collapse.toFixed(3));
    const collapseVerdict = page.getByTestId('plastic-verdict');
    await expect(collapseVerdict).toBeVisible();
    expect(Number((await collapseVerdict.innerText()).match(/λ\s*=\s*([+-]?\d+(?:\.\d+)?)\s*·/)?.[1])).toBe(displayed);
    await expect(page.getByTestId('plastic-withheld')).toHaveCount(0);
    await expect(page.getByTestId('plastic-certificate')).toHaveClass(/\bok\b/, { timeout: 30_000 });
    const interval = (await page.getByTestId('plastic-certificate').innerText()).match(/\[([+-]?[\d.]+),\s*([+-]?[\d.]+)\]/);
    expect(interval?.slice(1).map(Number)).toEqual([Math.floor(collapse * 1e4) / 1e4, Math.ceil(collapse * 1e4) / 1e4]);
    await expect(page.getByTestId('plastic-step')).toContainText('/4');
    await expect(page.getByTestId('plastic-hinges').locator('tbody tr')).toHaveCount(4);
    await expect(page.getByTestId('plastic-hinges').locator('.pl-closed')).toHaveCount(0);

    const trace = page.getByTestId('plastic-trace');
    await trace.locator('summary').click();
    await expect(page.getByTestId('plastic-trace-formula').first()).toContainText('Δλ');
    while (await page.getByTestId('plastic-prev').isEnabled()) await page.getByTestId('plastic-prev').click();
    await expect(page.getByTestId('plastic-step')).toContainText('1/4');
    await page.getByTestId('plastic-next').click();
    await expect(page.getByTestId('plastic-trace-moved')).toHaveCount(0);
    await page.getByTestId('plastic-next').click();
    await expect(page.getByTestId('plastic-trace-moved')).toHaveCount(1);
    await expect(page.getByTestId('plastic-trace-moved')).toContainText('2.89');
    await page.getByTestId('plastic-next').click();
    await expect(page.getByTestId('plastic-trace-moved')).toContainText('3');

    const curve = page.getByTestId('plastic-curve');
    await curve.locator('summary').click();
    await expect(page.getByTestId('plastic-curve-chart')).toBeVisible();
    await expect(page.getByTestId('plastic-curve-chart').locator('circle.pt')).toHaveCount(await page.getByTestId('plastic-step').textContent().then((s) => Number(s!.split('/')[1]) + 1));
    const download = page.waitForEvent('download');
    await page.getByTestId('plastic-curve-csv').click();
    expect((await download).suggestedFilename()).toBe('lambda-curve.csv');
    if (SHOTS) await page.getByTestId('adv-running').locator('xpath=..').screenshot({ path: `${SHOTS}/panel-steps-curve.png` });

    const mech = page.getByTestId('plastic-mechanism');
    await mech.locator('summary').click();
    await page.getByTestId('plastic-mechanism-draw').click();
    const virtualWork = await page.getByTestId('plastic-mechanism-vw').innerText();
    expect(Number(virtualWork.match(/λ\s*=.*=\s*([+-]?\d+(?:\.\d+)?)\s*$/)?.[1])).toBe(displayed);
    await expect(page.getByTestId('plastic-mechanism-vw')).toContainText(/Σ P·δ = -?[\d.,]+ kN·m·θ/);
    await expect(page.getByTestId('plastic-mechanism-vw')).toContainText(/λ = -?[\d.,]+ kN·m \/ -?[\d.,]+ kN·m =/);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/mechanism.png` });

    const user = page.getByTestId('plastic-user');
    await user.locator('summary').click();
    await page.getByTestId('plastic-user-pick').click();
    for (const [a, b, t] of [[1, 2, 0.05], [1, 2, 0.95], [4, 3, 0.05], [4, 3, 0.95]]) await tapAt(page, a, b, t);
    await expect(page.getByTestId('plastic-user-hinges').locator('li')).toHaveCount(4);
    await expect(page.getByTestId('plastic-user-lambda')).toContainText('168.750');
    await expect(page.getByTestId('plastic-user-lambda')).toContainText(/= λ·-?[\d.,]+ kN·m·θ/);
    const verdict = page.getByTestId('plastic-user-admissible');
    await expect(verdict).toHaveClass(/\bbad\b/);
    const exceeds = (await verdict.textContent())!;
    const nums = exceeds.match(/\|M\| = ([\d.,]+) kN·m > Mp = ([\d.,]+) kN·m/);
    expect(nums).not.toBeNull();
    const [m, mp] = [Number(nums![1].replace(/,/g, '')), Number(nums![2].replace(/,/g, ''))];
    expect(m).toBeGreaterThan(mp);
    const lower = Number(exceeds.match(/= ([\d.,]+)[^=]*$/)![1].replace(/,/g, ''));
    expect(lower).toBeGreaterThan(0);
    expect(lower).toBeLessThanOrEqual(71.296);
    expect(lower).toBeCloseTo((168.75 * mp) / m, 2);
    await expect(page.getByTestId('plastic-user-verdict')).toContainText(/upper bound|cota superior|limite superior/);
    await page.getByTestId('plastic-user-show-moments').click();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/user-mechanism.png` });

    // Two hinges are not a mechanism, and it says so.
    await tapAt(page, 4, 3, 0.05);
    await tapAt(page, 4, 3, 0.95);
    await expect(page.getByTestId('plastic-user-verdict')).toContainText(/GH \+ 1 = 4/);

    await openStepsCatalog(page);
    await revealStepsMethod(page, 'plasticKinematic');
    await page.getByTestId('steps-open-plasticKinematic').click();
    await expect(page.getByTestId('steps-doc')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('steps-error')).toHaveCount(0);
    await expect(page.getByTestId('steps-tab').first()).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe('@slow plastic collapse the exact certificate does not confirm', () => {
  test('known wrong result: #1927 — withholds the numerical trace and identifies the refusal', async ({ page }) => {
    await page.goto('/app/basic?e2e=1');
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 60_000 });
    await page.evaluate(async () => {
      await window.__stabileoActions.loadExample('cantilever-point');
      window.__stabileoActions.tieNodes(1, 2, [0]);
    });
    await openAdvancedFunction(page, 'plastic');
    const note = page.getByTestId('plastic-withheld');
    await expect(note).toBeVisible();
    await expect(note.locator('a')).toHaveCount(0);
    await expect(page.getByTestId('plastic-step')).toHaveCount(0);
    await expect(page.getByTestId('plastic-verdict')).toHaveCount(0);
    for (const id of ['plastic-user', 'plastic-trace', 'plastic-curve', 'plastic-mechanism', 'plastic-open-kinematic', 'plastic-open-static']) await expect(page.getByTestId(id)).toHaveCount(0);
    await openStepsCatalog(page);
    await expandStepsCatalog(page);
    for (const method of ['plasticStatic', 'plasticKinematic']) {
      await expect(page.getByTestId(`steps-open-${method}`)).toBeDisabled();
      await expect(page.getByTestId(`steps-withheld-${method}`).getByRole('link')).toHaveAttribute('href', /issues\/758$/);
    }
  });
});

test.describe('@slow plastic collapse, withheld', () => {
  test('the course explains the refusal and the withheld methods produce no verdict', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/app/basic?e2e=1');
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 60_000 });
    await page.evaluate(async () => {
      await window.__stabileoActions.loadExample('cantilever-point');
      window.__stabileoActions.tieNodes(1, 2, [0]);
    });
    await openAdvancedFunction(page, 'plastic');

    const withheld = page.getByTestId('plastic-withheld');
    await expect(withheld).toBeVisible();
    await expect(withheld).toHaveRole('alert');
    await expect(withheld).toContainText(/4[.,]6/);
    for (const [locale, reason] of [['es', /colapso plástico/i], ['en', /plastic collapse/i]] as const) {
      await page.getByTestId('lang-select-button').click();
      await page.getByTestId('lang-select-list').locator('[data-value="' + locale + '"]').click();
      await expect(withheld).toContainText(reason);
    }
    // A note that explains, never a link out to the tracker; it closes.
    await expect(withheld.locator('a')).toHaveCount(0);
    await expect(withheld).not.toContainText('#758');
    for (const id of ['plastic-verdict', 'plastic-trace', 'plastic-curve', 'plastic-mechanism', 'plastic-user']) {
      await expect(page.getByTestId(id)).toHaveCount(0);
    }
    await page.getByTestId('plastic-withheld-close').click();
    await expect(withheld).toHaveCount(0);
    for (const id of ['plastic-verdict', 'plastic-trace', 'plastic-curve', 'plastic-mechanism', 'plastic-user']) {
      await expect(page.getByTestId(id)).toHaveCount(0);
    }
    await page.getByTestId('adv-related-steps').locator('summary').click();
    for (const id of ['plasticKinematic', 'plasticStatic']) await expect(page.getByTestId('adv-related-' + id)).toBeDisabled();
    await page.getByTestId('adv-close').click();
    await openStepsCatalog(page);
    await expandStepsCatalog(page);
    for (const id of ['plasticKinematic', 'plasticStatic']) {
      const row = page.getByTestId(`steps-withheld-${id}`);
      await expect(row).toContainText(/4[.,]6/);
      await expect(row).toHaveAttribute('role', 'alert');
      await expect(row.getByRole('link')).toHaveAttribute('href', 'https://github.com/lambdaclass/stabileo/issues/758');
      await expect(row.getByRole('link')).toContainText('#758');
      await expect(page.getByTestId(`steps-open-${id}`)).toBeDisabled();
    }
    const queries = await Promise.all(['plasticKinematic', 'plasticStatic'].map(async id =>
      [id, await page.getByTestId(`steps-method-${id}`).locator('.sc-name').innerText()] as const));
    await page.getByTestId('steps-catalog-back').click();
    for (const [id, title] of queries) {
      const search = page.getByTestId('adv-search');
      await search.fill(title);
      const hit = page.getByTestId(`adv-step-${id}`);
      await expect(hit).toBeVisible();
      await expect(hit).toBeDisabled();
      const box = await hit.boundingBox();
      if (!box) throw Error('Missing search result');
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(page.getByTestId('steps-doc')).toHaveCount(0);
      await expect(page.getByTestId('plastic-verdict')).toHaveCount(0);
      await search.press('Enter');
      await expect(page.getByTestId('steps-doc')).toHaveCount(0);
      await expect(page.getByTestId('plastic-verdict')).toHaveCount(0);
      await expect(search).toHaveValue(title);
    }
    expect(errors).toEqual([]);
  });
});
