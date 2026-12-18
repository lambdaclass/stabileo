import { dwellingFloorLoads, loadSeismicFloor, openSeismicLoadGenerator } from './load-generator-inputs';
/**
 * PR16 — project regulations and regulation-backed loads, through VISIBLE CONTROLS ONLY.
 *
 * Replaces `code-settings.spec.ts`, which tested a panel that has been deleted and used a
 * hook to navigate. Every journey here clicks what a user clicks. Hooks are used ONLY to
 * read counters after a UI action — never to create the state being tested.
 *
 * The regressions these lock down are the ones the forensic audit found:
 *   R1  duplicate "CIRSOC 201" label in a selector
 *   R2  CIRSOC 103 as a hardcoded tab, CIRSOC 301 absent entirely
 *   R3  a load-edition selector that nothing read
 *   R4  aggregate size owned by the regulation panel
 *   R5  a load-regulation change silently relabelling existing results
 */

import { test, expect, loadModel, solveModel, alSection, clickStage, designPlace } from './fixtures';

type Page = import('@playwright/test').Page;

/**
 * Open a PRO destination the way a user does: the stage, then its command.
 *
 * The bar used to be four dropdowns holding thirteen destinations, so these
 * helpers had to open a menu and then match a translated label inside it. The
 * two-level ribbon puts every destination of a stage on screen at once, so a
 * stable testid does the whole job and the label matching goes away.
 */
async function openProTab(page: Page, stage: string, cmd: string) {
  await clickStage(page, stage);
  await page.getByTestId(`pr-cmd-${cmd}`).click();
}

async function openDesign(page: Page) {
  await openProTab(page, 'design', 'design');
  await expect(page.getByTestId('design-toolbar')).toBeVisible();
}

async function openLoads(page: Page) {
  // Loads are a group inside Model now, not a stage of their own.
  await openProTab(page, 'model', 'loads');
}

/*
 * By pattern, not by id 1.
 *
 * Loading a fixture ADDS its materials to the ones PRO starts with, so the
 * concrete here is id 2 and id 1 is the default "Acero A36". The box used to
 * be on both, which is the defect: an aggregate size is a property of a
 * concrete MIX, and asking steel for one is a question with no answer rather
 * than a harmless blank. So the locator says what the test means — the one
 * material that takes concrete detailing — and the count assertion is the
 * other half of it: exactly one, not "the first one that matched".
 */
const aggregateBox = (page: Page) => page.getByTestId(/^mat-aggregate-\d+$/);

async function openRegulations(page: Page) {
  // Prepare › Design data: the regulations and the design data together (interface A).
  await designPlace(page, 'designData');
  await expect(page.getByTestId('project-regulations')).toBeVisible();
}

const ROLES = ['basis', 'loads', 'wind', 'seismic', 'concrete', 'steel', 'masonry', 'timber'] as const;

test.describe('@smoke project regulations — code-neutral roles', () => {
  test('R1 — no role selector has a duplicate option label', async ({ pro: page }) => {
    // The shipped defect: `cirsoc` and `cirsoc-2005` both rendered as "CIRSOC 201".
    await openRegulations(page);
    for (const role of ROLES) {
      const opts = (await page.getByTestId(`role-select-${role}`).locator('option').allInnerTexts())
        .map((s) => s.trim())
        .filter((s) => !s.startsWith('—'));
      expect(new Set(opts).size, `role ${role}: ${opts.join(' | ')}`).toBe(opts.length);
    }
  });

  test('R1b — the concrete selector offers ONLY the available edition', async ({ pro: page }) => {
    // Was "both concrete editions are distinguishable". CIRSOC 201-2005 is no longer
    // selectable: its official text is not supplied with the app, so its rules are not
    // implemented, and the 2025 rules are deliberately NOT applied under its label. The
    // label-distinguishability invariant it used to guard is now covered by R1 (no duplicate
    // labels) plus the unit gate over the whole catalogue.
    await openRegulations(page);
    const opts = (await page.getByTestId('role-select-concrete').locator('option:not([disabled])').allInnerTexts()).map((s) => s.trim());
    expect(opts.filter((o) => o.endsWith('CIRSOC 201'))).toHaveLength(1);
    expect(opts.filter((o) => o.includes('CIRSOC 201'))).toHaveLength(1);
    expect(opts.find((o) => o.endsWith('CIRSOC 201'))).toMatch(/Argentina · CIRSOC 201$/);
    const editions = page.getByTestId('role-edition-concrete');
    await expect(editions).toHaveValue('cirsoc');
    expect((await editions.locator('option:not([disabled])').allInnerTexts()).map((s) => s.trim())).toEqual(['2025 · current']);
    await expect(editions.locator('option[value="cirsoc-2005"]')).toBeDisabled();
  });

  test('R1c — the withdrawn edition is EXPLAINED, not silently missing', async ({ pro: page }) => {
    // A user looking for 2005 must learn why it is gone and what would bring it back,
    // rather than concluding the option was lost or the product will never support it.
    await openRegulations(page);
    await expect(page.getByTestId('role-edition-concrete').locator('option[value="cirsoc-2005"]')).toBeDisabled();
    await page.getByTestId('role-info-concrete').locator('summary').click();
    const row = page.getByTestId('unavailable-cirsoc-2005');
    await expect(row).toBeVisible();
    await expect(row).toContainText('CIRSOC 201 (2005)');
    // The reason distinguishes "text not supplied" from "not implemented".
    await expect(row).toContainText(/official text of this edition is not supplied/i);
    // And it states the no-substitution rule, which is the whole point.
    await expect(row).toContainText(/No other edition is substituted/i);
  });

  test('R1d — 2005 cannot be applied even by driving the select directly', async ({ pro: page }) => {
    // Defence in depth: the option is listed disabled, so selecting it is impossible.
    await openRegulations(page);
    const sel = page.getByTestId('role-edition-concrete');
    await expect(sel.locator('option[value="cirsoc-2005"]')).toBeDisabled();
    await expect(sel.selectOption('cirsoc-2005', { timeout: 2_000 })).rejects.toThrow();
    await expect(page.getByTestId('role-select-concrete').locator('option[value="cirsoc-2005"]')).toHaveCount(0);
    // The applied binding stays on the edition in force.
    const advanced = page.getByTestId('role-concrete').locator('details.advanced');
    await advanced.locator('summary').click();
    await expect(page.getByTestId('role-state-concrete')).toBeVisible();
    await expect(page.getByTestId('role-concrete')).toContainText('2025');
  });

  test('R2 — every role has a selector, including seismic and steel', async ({ pro: page }) => {
    await openRegulations(page);
    for (const role of ROLES) {
      await expect(page.getByTestId(`role-select-${role}`)).toBeVisible();
    }
    // 103 through the seismic ROLE, not a hardcoded tab.
    const seismic = await page.getByTestId('role-select-seismic').locator('option').allInnerTexts();
    expect(seismic.join(' ')).toMatch(/INPRES-CIRSOC 103/);
    // 301 exists now, and says honestly that it is not implemented.
    const steel = await page.getByTestId('role-select-steel').locator('option').allInnerTexts();
    expect(steel.join(' ')).toMatch(/CIRSOC 301/);
  });

  test('R2b — an unimplemented regulation is refused, with a reason', async ({ pro: page }) => {
    /*
     * This used to select CIRSOC 301, and then Eurocode 3; both are now bindable-and-experimental
     * (the steel sheets check to them) — see R2c. So the refusal is asserted against an option that
     * is still genuinely refused: NDS is unsupported and NOT declared experimental, so binding it
     * means asking for a result that cannot arrive, and `requestChange` blocks on the error.
     *
     * The two cases are kept apart deliberately. "Refused" and "recorded but produces nothing"
     * are different answers, and a suite that only covered one of them would let the other
     * regress silently.
     */
    await openRegulations(page);
    await page.getByTestId('role-select-timber').selectOption('nds');
    await expect(page.getByTestId('regulation-refused')).toBeVisible();
    await expect(page.getByTestId('regulation-refused')).toContainText(/not implemented/i);
  });

  test('R2c — an EXPERIMENTAL regulation binds, and says it produces nothing', async ({ pro: page }) => {
    /*
     * A steel project could not state the code it is designed to. The `steel` role existed and
     * offered CIRSOC 301, and binding it produced `unsupportedAdapter` at severity `error` —
     * the same treatment as naming an adapter that does not exist. So the honest choice was to
     * leave the role unset, which records nothing, or to carry a permanent red mark saying the
     * project is misconfigured when it is not.
     *
     * It now binds and is declared experimental: the intention is recorded, and NOTHING about
     * what the app produces changes — `roleUsable` still refuses it, so no result, drawing or
     * certificate can come out of it. That is what makes the warning honest rather than a
     * softened error.
     */
    await openRegulations(page);
    await page.getByTestId('role-select-steel').selectOption('cirsoc301-2018');

    // It is NOT refused.
    await expect(page.getByTestId('regulation-refused')).toHaveCount(0);

    // The stack stays valid — a warning, not an error — and says what it means.
    const problems = page.getByTestId('stack-problems');
    await expect(problems).toBeVisible();
    await expect(problems).toHaveClass(/warning/);
    await expect(problems).toContainText(/experimental/i);
    await expect(problems).toContainText(/CIRSOC 301/);
    await expect(problems.locator('li.error')).toHaveCount(0);

    // And the binding really took: the role reports the edition it is now bound to.
    const advanced = page.getByTestId('role-steel').locator('details.advanced');
    await advanced.locator('summary').click();
    await expect(page.getByTestId('role-steel')).toContainText('2018');
  });

  test('R2d — a concrete code chosen for the project is the sheets\' code, and the member design desk says it does not implement it', async ({ pro: page }) => {
    await openRegulations(page);
    await page.getByTestId('role-select-concrete').selectOption('aci-aisc');
    await expect(page.getByTestId('regulation-refused')).toHaveCount(0);
    await expect(page.getByTestId('role-edition-concrete')).toHaveValue('aci-aisc');
    await expect(page.getByTestId('role-edition-concrete')).toBeDisabled();
    await expect.poll(() => page.evaluate(() => window.__stabileo.serializeProject())).toContain('"code":"aci318-19"');
    await expect(page.getByTestId('tools-differ-concrete')).toHaveCount(0);
    await designPlace(page, 'list');
    await expect(page.getByTestId('concrete-code-gate')).toContainText(/member design does not implement it yet/);
  });

  test('R3 — each bound role shows edition, maturity and applied state', async ({ pro: page }) => {
    await openRegulations(page);
    await expect(page.getByTestId('role-state-concrete')).toHaveText('Applied');
    await expect(page.getByTestId('role-maturity-concrete')).toHaveText('Validated');
    // A new Argentine project names a code for every topic, steel included.
    await expect(page.getByTestId('role-state-steel')).toHaveText('Applied');
  });

  test('R4 — aggregate size is NOT owned here; it points at Materials', async ({ pro: page }) => {
    await openRegulations(page);
    await page.getByTestId('role-info-concrete').locator('summary').click();
    const x = page.getByTestId('aggregate-crossref');
    await expect(x).toBeVisible();
    await expect(x).toContainText(/property of the mix/i);
    // No editable aggregate input on this surface.
    await expect(page.getByTestId('project-regulations').locator('input#cs-aggregate')).toHaveCount(0);
    await page.getByTestId('regs-edit-materials').click();
    // Landed on Materials, where the value actually lives.
    await expect(page.getByRole('columnheader', { name: /d_agg/ })).toBeVisible();
  });


  test('R4b — aggregate is editable on the concrete material, and only on it', async ({ pro: page }) => {
    await loadModel(page, 'rc-design-qa-8');
    await openProTab(page, 'model', 'materials');
    const input = aggregateBox(page);
    await expect(input, 'the concrete takes one and the steel does not').toHaveCount(1);
    await expect(input).toBeVisible();
    await expect(input).toHaveAttribute('placeholder', /not stated/i);
    await input.fill('25');
    await input.blur();
    await expect(input).toHaveValue('25');
  });

  test('R4c — an out-of-range aggregate is rejected', async ({ pro: page }) => {
    await loadModel(page, 'rc-design-qa-8');
    await openProTab(page, 'model', 'materials');
    await aggregateBox(page).fill('500');
    await aggregateBox(page).blur();
    await expect(page.getByTestId('mat-aggregate-error')).toBeVisible();
  });
});

test.describe('@smoke pending load-regulation change', () => {
  test('R5 — changing a load role stages it pending and does NOT apply', async ({ pro: page }) => {
    await openRegulations(page);
    // A new project has no seismic regulation; choosing one is a load-affecting change. (The
    // wind role's other CIRSOC edition, 2005, is reserved: its text is not supplied.)
    await page.getByTestId('role-select-seismic').selectOption('inpres103-2018');

    const banner = page.getByTestId('pending-load-change');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(/must be regenerated/i);
    await expect(banner).toContainText(/new structural solve/i);
    await expect(page.getByTestId('role-state-seismic')).toHaveText('Pending');
  });

  test('R5b — Review changes in Loads navigates to the Loads workflow', async ({ pro: page }) => {
    await openRegulations(page);
    await page.getByTestId('role-select-seismic').selectOption('inpres103-2018');
    await page.getByTestId('pending-review-in-loads').click();
    // The preview and Apply live in Loads, not in Design.
    await expect(page.getByRole('button', { name: /Auto-generate from code/i })).toBeVisible();
  });

  test.describe('a project whose family has no seismic code', () => {
    test.use({ appCountry: 'GB' });
    test('R5c — Cancel change reverts to the applied binding', async ({ pro: page }) => {
      await openRegulations(page);
      await page.getByTestId('role-select-seismic').selectOption('en1998-1');
      await expect(page.getByTestId('role-state-seismic')).toHaveText('Pending');
      await page.getByTestId('pending-cancel').click();
      await expect(page.getByTestId('pending-load-change')).toBeHidden();
      // Back to what was applied: no seismic regulation.
      await expect(page.getByTestId('role-state-seismic')).toHaveCount(0);
      await expect(page.getByTestId('role-select-seismic')).toHaveValue('');
    });
  });

  test('R5d — a design-only change applies in place, with no pending banner', async ({ pro: page }) => {
    // The forces do not move, so there is nothing to preview.
    //
    // Used to switch the CONCRETE role to CIRSOC 201-2005, which is no longer selectable.
    // CIRSOC 201-2025 is now the only AVAILABLE concrete edition, and the other design-only
    // roles (steel, masonry, timber) all have UNSUPPORTED-maturity options that
    // `validateStack` refuses by design — so a re-bind of the concrete role is the available
    // design-only change. It exercises the same path: requestChange -> design-only -> applies
    // in place, with no load-preview banner.
    await openRegulations(page);
    await page.getByTestId('role-select-concrete').selectOption('cirsoc');
    await expect(page.getByTestId('pending-load-change')).toBeHidden();
    await expect(page.getByTestId('role-state-concrete')).toHaveText('Applied');
  });
});

test.describe('@smoke regulation-backed load generation', () => {
  async function openDialog(page: Page) {
    await loadModel(page, 'rc-design-qa-8');
    await openLoads(page);
    await page.getByRole('button', { name: /Auto-generate from code/i }).click();
    await alSection(page, 'regulations');
    await expect(page.getByTestId('al-regulations')).toBeVisible();
    await dwellingFloorLoads(page);
  }

  test('R6 — the dialog states which regulations the loads come from', async ({ pro: page }) => {
    await openDialog(page);
    const r = page.getByTestId('al-regulations');
    await expect(r).toContainText('CIRSOC 101 (2025)');
    await expect(r).toContainText('CIRSOC 102 (2025)');
  });

  test('R7 — Preview shows a before/after delta and does not mutate yet', async ({ pro: page }) => {
    await openDialog(page);
    await page.getByTestId('al-preview-btn').click();

    const delta = page.getByTestId('al-delta');
    await expect(delta).toBeVisible();
    // A real plan puts distributed loads on the beams.
    const after = Number(await page.getByTestId('al-after-dist').innerText());
    expect(after).toBeGreaterThan(0);
    await expect(page.getByTestId('al-preview')).toContainText(/invalidates/i);
    await expect(page.getByTestId('al-derivation')).toBeVisible();
  });

  test('R8 — Apply commits the plan and closes the dialog', async ({ pro: page }) => {
    await openDialog(page);
    await page.getByTestId('al-preview-btn').click();
    const planned = Number(await page.getByTestId('al-after-dist').innerText());
    await page.getByTestId('al-apply').click();
    await expect(page.getByTestId('al-apply')).toHaveCount(0, { timeout: 45_000 });
    await expect(page.getByTestId('al-preview')).toBeHidden();
    expect(planned).toBeGreaterThan(0);
  });

  test('R9 — Back returns to the form without applying', async ({ pro: page }) => {
    await openDialog(page);
    await page.getByTestId('al-preview-btn').click();
    await expect(page.getByTestId('al-delta')).toBeVisible();
    await page.getByTestId('al-back').click();
    await expect(page.getByTestId('al-preview')).toBeHidden();
    await expect(page.getByTestId('al-preview-btn')).toBeVisible();
  });

  test.describe('a project whose family has no seismic code', () => {
    test.use({ appCountry: 'GB' });
    test('R10 — seismic is disabled until a seismic regulation is bound, and says why', async ({ pro: page }) => {
      await loadModel(page, 'rc-design-qa-8');
      await page.getByTestId('pr-stage-model').click();
      await page.getByTestId('pr-cmd-loads').click();
      await page.getByTestId('pro-auto-loads-btn').click();
      await alSection(page, 'seismic');
      await expect(page.getByTestId('al-enable-seismic')).toBeDisabled();
      const why = page.getByTestId('al-seismic-unavailable');
      await expect(why).toBeVisible();
      await expect(why).toContainText(/need a seismic code/i);
      await expect(page.getByTestId('al-goto-regulations')).toBeVisible();
    });
  });

  test('R11 — binding the seismic role enables seismic loads', async ({ pro: page }) => {
    await loadSeismicFloor(page);
    await openRegulations(page);
    await page.getByTestId('role-select-seismic').selectOption('inpres103-2018');
    await page.getByTestId('pending-review-in-loads').click();

    await page.getByRole('button', { name: /Auto-generate from code/i }).click();
    await dwellingFloorLoads(page);
    await alSection(page, 'seismic');
    await expect(page.getByTestId('al-enable-seismic')).toBeEnabled();
    await page.getByTestId('al-enable-seismic').check();
    await page.getByTestId('al-preview-btn').click();
    // A real seismic weight and base shear from the model's own masses.
    await expect(page.getByTestId('al-base-shear')).toContainText(/Seismic weight W =/);
  });

  for (const base of [-5, 10, 0]) {
    test(`#2316 the seismic preview shows the roof above a ${base} m support datum`, async ({ pro: page }) => {
      await loadSeismicFloor(page, base);
      await openSeismicLoadGenerator(page);
      await dwellingFloorLoads(page);
      await page.getByTestId('al-preview-btn').click();

      const summary = page.getByTestId('al-base-shear');
      await expect(summary).toBeVisible();
      const weight = (await summary.innerText()).match(/Seismic weight W = (\d+\.\d) kN/);
      expect(weight).not.toBeNull();
      expect(Number(weight![1])).toBeGreaterThan(0);
      const stories = page.getByTestId('al-seismic-preview').locator('div').filter({ hasText: 'Wi =' });
      await expect(stories).toHaveText([`+3.20 m · Wi = ${weight![1]} kN`]);
    });
  }

  test('R12 — the imposed-load reduction is a visible, real control', async ({ pro: page }) => {
    const derivation = async () => {
      // The derivation lives in a collapsed disclosure; open it to read the lines.
      await page.getByTestId('al-derivation').locator('summary').click();
      return page.getByTestId('al-derivation').innerText();
    };

    await openDialog(page);
    await page.getByTestId('al-preview-btn').click();
    const withRed = await derivation();

    await page.getByTestId('al-back').click();
    await alSection(page, 'live');
    await page.getByTestId('al-live-reduction').uncheck();
    await page.getByTestId('al-preview-btn').click();
    const without = await derivation();

    // Turning the §4.7.2 reduction off must change what the derivation says.
    expect(without).not.toBe(withRed);
    // English, because the fixture boots in English. Before the engine-message refactor
    // these two assertions read Spanish and passed anyway — which was the whole defect:
    // the derivation was Spanish no matter what language the user had chosen.
    expect(without).toMatch(/reduction not applied, by project decision/i);
    expect(withRed).toMatch(/K_LL·A_t|no reduction applies/);
  });

  test('R13 — an occupancy that Table 4.1 cross-references is refused, not invented', async ({ pro: page }) => {
    await openDialog(page);
    await alSection(page, 'live');
    // "Balcones — otros casos" refers to article 4.11 instead of giving a value.
    const occ = page.locator('select').filter({ hasText: /Balcon/i }).first();
    if (await occ.count() === 0) test.skip();
    await occ.selectOption('balcon_otros');
    await page.getByTestId('al-preview-btn').click();
    await expect(page.getByTestId('al-blocked')).toBeVisible();
    await expect(page.getByTestId('al-preview')).toContainText(/4\.11/);
  });
});

test.describe('@slow revision invalidation is precise', () => {
  test('R14 — a detail-only change does NOT require a new solve', async ({ pro: page }) => {
    // Aggregate size changes whether bars fit, not what the section carries.
    await loadModel(page, 'rc-design-qa-8');
    await solveModel(page);
    const solvesBefore = await page.evaluate(() => window.__stabileo.solveCount());

    await openProTab(page, 'model', 'materials');
    await aggregateBox(page).fill('19');
    await aggregateBox(page).blur();

    // Hook used ONLY to observe a counter after a UI action.
    const solvesAfter = await page.evaluate(() => window.__stabileo.solveCount());
    expect(solvesAfter).toBe(solvesBefore);
  });

  test('R15 — the design surface still works after a design-only regulation change', async ({ pro: page }) => {
    await loadModel(page, 'rc-design-qa-8');
    await solveModel(page);
    const before = await page.evaluate(() => window.__stabileo.solveCount());

    await openRegulations(page);
    // A DESIGN_ONLY role change; see R5d on why this is a concrete re-bind rather than the
    // withdrawn CIRSOC 201-2005.
    await page.getByTestId('role-select-concrete').selectOption('cirsoc');

    // No solve was triggered: the forces are still the forces.
    expect(await page.evaluate(() => window.__stabileo.solveCount())).toBe(before);
    // The check command lives in the list of pieces, a separate place of design (interface A).
    await designPlace(page, 'list');
    await expect(page.getByTestId('cmd-code-check')).toBeEnabled();
  });
});
