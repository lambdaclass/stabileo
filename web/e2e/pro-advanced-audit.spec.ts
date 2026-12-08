import { test, expect, loadModel, solveModel } from './fixtures';
import { openProAnalysis, type ProAnalysisId } from './pro-analysis';

/**
 * Every analysis in the Advanced panel answers when it is pressed.
 *
 * ── Why press all of them, rather than read them ───────────────────
 *
 * There are fourteen, most reached through WASM, and the failure mode they
 * share is silence: a button that runs, throws inside a worker, and leaves
 * the panel exactly as it was. That is indistinguishable from a button that
 * worked and had nothing to report, and it is the reason "check that they all
 * still work" cannot be done by reading — the code for a broken one and a
 * working one differ by an exception nobody sees.
 *
 * So this presses each and requires an ANSWER: either the analysis reports
 * something, or the panel says why it cannot. What it may not do is nothing.
 */
/** One panel per analysis, reached from its group's menu in the Analyse stage. */
const ANALYSES: ProAnalysisId[] = ['modal', 'timeHistory', 'harmonic', 'buckling', 'secondOrder', 'pushover', 'staged', 'influenceLines', 'movingLoads'];

test.describe('@slow PRO — every advanced analysis answers', () => {
  test.setTimeout(15 * 60_000);

  test('each button reports a result or a reason, never silence', async ({ pro: page }) => {
    await loadModel(page, 'rc-design-qa-8');
    await solveModel(page);

    const silent: string[] = [];
    const blocked: string[] = [];
    const answered: string[] = [];

    /** Press one button and wait for its group to say something new. */
    const press = async (btn: ReturnType<typeof page.locator>, name: string) => {
      if (await btn.isDisabled()) { blocked.push(name); return; }
      /*
       * The WHOLE panel, not the button's own group.
       *
       * Anchoring to the nearest `.adv-group`/`.adv-panel` reported seven of
       * these as silent, and they were not: Harmonic answers "Peak amplitude:
       * 0.0041 m — f_res=12.14 Hz" into a SIBLING of the block holding its
       * button. A measurement that mistakes where an answer is printed for
       * the absence of one is worse than no measurement, because it indicts
       * working code.
       */
      const tab = page.locator('.adv-tab');
      const before = (await tab.innerText()).trim();
      await btn.click();
      /*
       * ── "Changed" is not the same as "answered" ──────────────────
       *
       * Most of these buttons carry their own busy label — `{solving ?
       * t('pro.solving') : t('pro.run…')}` — and that label is INSIDE the
       * panel this reads. So the text differs from `before` on the very
       * first poll, while nothing has been computed yet, and an analysis
       * that says "Calculando…" and then throws inside the worker was being
       * recorded as having answered. That is precisely the silence this
       * suite exists to catch, walking past it.
       *
       * So wait for the panel to come to REST: changed, unchanged since the
       * poll before it, and the button no longer held disabled by `solving`.
       * An error still short-circuits — it is an answer, and the earliest
       * one available.
       */
      let previous = before;
      let stableSince: string | null = null;
      for (let waited = 0; waited < 30_000; waited += 250) {
        await page.waitForTimeout(250);
        if (await page.locator('.adv-error').count() > 0) { answered.push(name); return; }
        const now = (await tab.innerText()).trim();
        const settled = now === previous && now !== before && !(await btn.isDisabled());
        previous = now;
        if (!settled) { stableSince = null; continue; }
        /* Two consecutive quiet polls, so a label that flickers on its way
           through does not read as a result that landed. */
        if (stableSince === now) { answered.push(name); return; }
        stableSince = now;
      }
      silent.push(name);
    };

    for (const analysis of ANALYSES) {
      await openProAnalysis(page, analysis);
      if (analysis === 'staged') await page.getByTestId('stage-add').click();
      const btns = page.locator('.adv-scroll .adv-run-btn, .adv-scroll [data-testid="th-run"], .adv-scroll [data-testid="moving-run"]');
      const n = await btns.count();
      if (n === 0) { silent.push(`${analysis} (no run button)`); continue; }
      for (let i = 0; i < n; i++) await press(btns.nth(i), `${analysis}#${i}`);
    }

    await openProAnalysis(page, 'secondOrder');
    await page.getByTestId('so-imperfections').check();
    await press(page.getByTestId('adv-run-second-order'), 'secondOrder+imperfections');
    expect(blocked, 'second order with imperfections runs on this model').not.toContain('secondOrder+imperfections');
    await expect(page.getByTestId('pdelta-summary')).toContainText(/^\s*Converged/);
    await expect(page.getByTestId('pdelta-summary')).toContainText('stable');
    await expect(page.getByTestId('pdelta-summary')).not.toContainText('unstable');
    await expect(page.locator('.adv-error')).toHaveCount(0);
    await expect(page.getByTestId('pdelta-refused')).toHaveCount(0);
    await expect(page.getByTestId('secondOrder-ran-with')).toContainText('Geometric imperfections');

    console.log(`ADV answered=${answered.length} blocked=${blocked.length} silent=${silent.length}`);
    console.log(`ADV blocked: ${blocked.join(', ')}`);
    console.log(`ADV silent: ${silent.join(', ')}`);

    /*
     * A DISABLED button is a fair answer: several of these need input the
     * fixture does not provide — springs, stages, a constraint pair — and
     * refusing until it exists is right. What is not an answer is running and
     * saying nothing.
     */
    expect(silent, `these ran and said nothing: ${silent.join(', ')}`).toEqual([]);
    expect(answered.length, 'several actually ran').toBeGreaterThan(3);
  });
});
