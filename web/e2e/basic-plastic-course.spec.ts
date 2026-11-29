/**
 * Plastic collapse as the course works it: run the collapse, read a step and
 * the λ–δ diagram, see the collapse mechanism, then place the hinges of the
 * sway mechanism on the canvas and get its λ and the admissibility verdict. The collapse factor
 * is the limit analysis's, released because the exact certificate confirms it (#758).
 */
import { test, expect, type Page } from './fixtures';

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
    await page.getByTestId('rb-cmd-advanced').click();
    await page.locator('button.adv-btn', { hasText: /Plastic collapse|Colapso plástico/ }).click();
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

    await page.getByTestId('plastic-open-kinematic').click();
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
    await page.getByTestId('rb-cmd-advanced').click();
    await page.locator('button.adv-btn', { hasText: /Plastic collapse|Colapso plástico/ }).click();
    const note = page.getByTestId('plastic-withheld');
    await expect(note).toBeVisible();
    await expect(note.getByRole('link')).toHaveAttribute('href', /issues\/758$/);
    await expect(page.getByTestId('plastic-step')).toHaveCount(0);
    await expect(page.getByTestId('plastic-verdict')).toHaveCount(0);
    for (const id of ['plastic-user', 'plastic-trace', 'plastic-curve', 'plastic-mechanism', 'plastic-open-kinematic', 'plastic-open-static']) await expect(page.getByTestId(id)).toHaveCount(0);
    if (!(await page.getByTestId('adv-steps').isVisible())) await page.getByTestId('rb-cmd-advanced').click();
    await page.getByTestId('adv-steps').click();
    for (const method of ['plasticStatic', 'plasticKinematic']) {
      await expect(page.getByTestId(`steps-open-${method}`)).toBeDisabled();
      await expect(page.getByTestId(`steps-withheld-${method}`).getByRole('link')).toHaveAttribute('href', /issues\/758$/);
    }
  });
});
