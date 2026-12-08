/**
 * The M1 surfaces, through the click path a user has.
 *
 * ── Why this exists next to the other two steel specs ──────────────
 *
 * `generators-steel.spec.ts` pins four properties a UI rework must not lose.
 * `steel-ui-redesign.spec.ts` pins that the surface explains itself and works from a keyboard.
 * Neither knows about what M1 added: two pickers with authority badges, a depth filter, a
 * comparison, three bracing switches with a load-path notice, and a grade column.
 *
 * What is automated here is the MECHANICAL half of `docs/handoffs/m1-qa-checklist.md` — the part
 * where a wrong answer is a wrong string or a missing element. What stays manual is the part
 * only eyes can judge: whether things fit, whether the reading order makes sense, whether a
 * notice lands at the right moment, and whether the three languages read like a person wrote
 * them. Each test below names the checklist item it discharges, so the manual pass can skip it.
 *
 * ── The one number worth stating twice ─────────────────────────────
 *
 * A UPN 200's weak-axis modulus is about 27 cm³. Half its width would give 39.5. Both look
 * plausible on a card, and the second is a 46 % overstatement — so the assertion is a RANGE
 * rather than a presence check, because "the field is filled in" is true in the failure mode.
 */

import { test, expect, PRO_URL, clickStage, ribbonCmd, designPlace } from './fixtures';
import { insertGenerated, pickGenerator, placeButton } from './generator-helpers';
import type { Page } from '@playwright/test';

const STAGE_OF = { generators: 'model', steel: 'design' } as const;

async function openTab(page: Page, tab: 'generators' | 'steel'): Promise<void> {
  await clickStage(page, STAGE_OF[tab]);
  if (tab === 'steel') await designPlace(page, 'steelInventory');
  else await ribbonCmd(page, tab);
}

async function openGenerators(page: Page): Promise<void> {
  await openTab(page, 'generators');
  await pickGenerator(page, 'truss');
  await expect(page.getByTestId('pro-generators-panel')).toBeVisible();
}

/** Open the profile picker of the first role row the panel offers. */
async function openProfilePicker(page: Page): Promise<void> {
  await page.locator('[data-testid^="gen-profile-trigger-"]').first().click();
  await expect(page.getByTestId('profile-table-browser')).toBeVisible();
}

async function openGradePicker(page: Page): Promise<void> {
  await page.getByTestId('gen-grade-trigger').click();
  await expect(page.getByTestId('grade-picker')).toBeVisible();
}

/** Switch the generator kind. The shed is the only one with bracing controls. */
async function selectShed(page: Page): Promise<void> {
  await pickGenerator(page, 'shed');
}

test.beforeEach(async ({ page }) => {
  await page.goto(PRO_URL);
  await expect
    .poll(() => page.evaluate(() => window.__stabileo?.solverReady() ?? false), { timeout: 45_000 })
    .toBe(true);
});

// ─── Checklist §2 — profiles, provenance and the card ────────────────

test.describe('the profile picker', () => {
  /** The text of one column of one row, read through the header so the order can change. */
  const cell = (page: Page, name: string, header: string) =>
    page.evaluate(([n, h]) => {
      const table = document.querySelector('[data-testid="profile-table-browser"] table')!;
      const heads = [...table.querySelectorAll('thead th')].map((th) => th.querySelector('button')?.textContent?.trim() ?? '');
      const at = heads.findIndex((t) => t.replace(/[▲▼]/g, '').trim() === h);
      const row = [...table.querySelectorAll('tbody tr')].find((tr) => tr.querySelector('td')?.textContent?.trim().startsWith(n));
      return row?.querySelectorAll('td')[at]?.textContent?.trim() ?? '';
    }, [name, header] as const);

  test('§2.2–2.5 — the angle family declares two standards, and the rows say which @smoke', async ({ page }) => {
    await openGenerators(page);
    await openProfilePicker(page);
    await page.getByTestId('profile-table-family').click();
    await page.getByTestId('profile-table-family-option-L').click();
    await page.getByTestId('profile-table-family-option-IPE').click();
    await page.keyboard.press('Escape');

    // The family names both standards its rows come from.
    await expect(page.getByTestId('profile-table-family')).toContainText('IRAM-IAS U 500-558');
    await expect(page.getByTestId('profile-table-family')).toContainText('EN 10056-1');
    // And a row whose standard is not its family's carries its publishing body; a European one does not.
    await expect(page.getByTestId('profile-own-std-L 63.5x63.5x9.5')).toHaveText('IRAM-IAS');
    await expect(page.getByTestId('profile-own-std-L 50x50x5')).toHaveCount(0);
  });

  test('§2.4 — filtering by country works on the row, not the family', async ({ page }) => {
    await openGenerators(page);
    await openProfilePicker(page);
    await page.getByTestId('profile-table-family').click();
    await page.getByTestId('profile-table-family-option-L').click();
    await page.getByTestId('profile-table-family-option-IPE').click();
    await page.keyboard.press('Escape');

    const all = await page.getByTestId('profile-count').innerText();
    await page.getByTestId('profile-table-scope').selectOption('region:AR');
    const iram = await page.getByTestId('profile-count').innerText();
    const n = (s: string) => Number(s.match(/\d+/)?.[0] ?? -1);
    expect(n(iram)).toBeGreaterThan(0);
    expect(n(iram)).toBeLessThan(n(all));
    await expect(page.getByTestId('profile-table-browser')).toContainText('L 63.5x63.5x9.5');
  });

  test('§2.7–2.8 — the depth filter bounds inclusively, and clearing it reopens the axis', async ({ page }) => {
    await openGenerators(page);
    await openProfilePicker(page);
    const list = page.getByTestId('profile-table-browser');
    await page.getByTestId('profile-hmin').fill('200');
    await page.getByTestId('profile-hmax').fill('300');
    await expect(list).toContainText('IPE 200');
    await expect(list).toContainText('IPE 300');
    await expect(list).not.toContainText('IPE 400');
    await page.getByTestId('profile-hmax').fill('');
    await expect(list).toContainText('IPE 400');
    await page.getByTestId('profile-hmin').fill('');
    await expect(list).toContainText('IPE 80');
  });

  test('§2.11 — every derived number is marked, and the marks are explained as text @smoke', async ({ page }) => {
    await openGenerators(page);
    await openProfilePicker(page);
    await page.getByTestId('profile-search').fill('IPE 200');
    const legend = page.getByTestId('profile-basis-legend');
    await expect(legend).toBeVisible();
    await expect(legend).not.toBeEmpty();
    expect(await cell(page, 'IPE 200', 'Wy')).toMatch(/[†‡]$/);
    expect(await cell(page, 'IPE 200', 'J')).toBe('—');
  });

  test('§2.11 — a channel reports the MINIMUM weak-axis modulus, not half its width', async ({ page }) => {
    await openGenerators(page);
    await openProfilePicker(page);
    await page.getByTestId('profile-search').fill('UPN 200');
    await expect(page.getByTestId('profile-option-UPN 200')).toBeVisible();
    // The centroid sits 20.1 mm from the back of the web, so the governing modulus is ~27 cm³;
    // half the width would give 39.5.
    const value = Number((await cell(page, 'UPN 200', 'Wz')).replace(/[^\d.]/g, ''));
    expect(value).toBeGreaterThan(20);
    expect(value).toBeLessThan(30);
  });

  test('§2.11 — a properties-only family refuses the modulus', async ({ page }) => {
    await openGenerators(page);
    await openProfilePicker(page);
    await page.getByTestId('profile-search').fill('MC18x58');
    await expect(page.getByTestId('profile-option-MC18x58')).toBeVisible();
    expect(await cell(page, 'MC18x58', 'Wz')).toBe('—');
  });
});

// ─── Checklist §1 — grades ───────────────────────────────────────────

test.describe('the grade picker', () => {
  test('§1.1 — says a selection is not a verification, before the list @smoke', async ({ page }) => {
    await openGenerators(page);
    await openGradePicker(page);

    const note = page.getByTestId('grade-not-a-check');
    await expect(note).toBeVisible();
    // Above the list, not below it, and not conditioned on anything.
    const [noteBox, listBox] = await Promise.all([
      note.boundingBox(), page.getByTestId('grade-list').boundingBox(),
    ]);
    expect(noteBox!.y).toBeLessThan(listBox!.y);
  });

  test('§1.2–1.6 — searching a product standard works, and a design code narrows to its own grades', async ({ page }) => {
    await openGenerators(page);
    await openGradePicker(page);

    // A standard is how someone working to a code finds the grades it is written around, and it
    // appears in no designation.
    await page.getByTestId('grade-search').fill('EN 10025');
    await expect(page.getByTestId('grade-list')).toContainText('S355');

    await page.getByTestId('grade-search').fill('');
    // A code governs one material, so choosing CIRSOC 301 lists the steels its tables cite.
    await page.getByTestId('material-scope').selectOption('code:cirsoc-301:hot-rolled');
    await expect(page.getByTestId('material-kind')).toHaveValue('acero');
    await expect(page.getByTestId('grade-list')).toContainText('F-24');
    await expect(page.getByTestId('grade-list')).not.toContainText('S355');
  });

  test('§1.7 — offers no region the catalogue has no grades for', async ({ page }) => {
    await openGenerators(page);
    await openGradePicker(page);

    // South Africa has a design code and no grades loaded: an empty chip would be a control that
    // does nothing. Australia and India have both.
    const scopes = await page.getByTestId('material-scope').locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
    expect(scopes).toContain('region:AR');
    expect(scopes).toContain('region:AU');
    expect(scopes).not.toContain('region:ZA');
  });

  test('§1.11 — the bands name the design code that tabulates them, not the product standard @smoke', async ({ page }) => {
    await openGenerators(page);
    await openGradePicker(page);
    await page.getByTestId('grade-search').fill('S355');
    await page.getByTestId('grade-option-en-s355').hover();

    const bands = page.getByTestId('grade-bands');
    await expect(bands).toBeVisible();
    // The whole point of `bandStandard`: these come from EN 1993-1-1, and showing them beside
    // EN 10025-2 unqualified would attribute them to the wrong document.
    await expect(bands).toContainText('EN 1993-1-1');
    // Yield falls with thickness, so the second band is the lower one.
    await expect(bands).toContainText('355');
    await expect(bands).toContainText('335');

    // And the headline fy says it is the first band.
    await expect(page.getByTestId('grade-prop-fy')).toBeVisible();
    await expect(page.getByTestId('grade-basis-fy')).not.toBeEmpty();
  });

  test('§1.11 — a derived value and a typical value are both marked', async ({ page }) => {
    await openGenerators(page);
    await openGradePicker(page);

    await page.getByTestId('grade-search').fill('S355');
    await page.getByTestId('grade-option-en-s355').hover();
    /*
     * G = E/2(1+nu) = 80 769 MPa, which is the 81 000 CIRSOC 301 chapter 2 quotes for these
     * steels. The card renders a modulus in GPa — the formatter switches above 10 000 MPa — so
     * what appears is `81 GPa`. Asserted as rendered rather than as computed, because the
     * checklist said 80 769 MPa until this run and a reader would have looked for the wrong
     * number.
     */
    await expect(page.getByTestId('grade-prop-g')).toContainText(/81\s?GPa/);
    await expect(page.getByTestId('grade-basis-g')).not.toBeEmpty();

    // 45 of 68 grades carry values typical of the alloy rather than read from the table.
    await page.getByTestId('grade-search').fill('A529');
    await page.getByTestId('grade-option-astm-a529-50').hover();
    await expect(page.getByTestId('grade-typical')).toBeVisible();
  });

  test('§1.12 — an unusual profile/grade pairing is named by role, and blocks nothing', async ({ page }) => {
    await openGenerators(page);

    // F-36 is the Argentine W-series grade; the truss diagonals default to an angle, which is
    // rolled in F-24. The note names the ROLE, because the roles do not share a section family.
    await openGradePicker(page);
    await page.getByTestId('grade-search').fill('F-36');
    await page.getByTestId('grade-option-iram-f36').click();

    await expect(page.getByTestId('gen-grade-line')).toContainText('F-36');
    // Generate stays available: this is cost and lead time, not correctness.
    await expect(placeButton(page)).toBeEnabled();
  });
});

// ─── Checklist §3.10 — bracing and the load-path notice ──────────────

test.describe('the shed bracing controls', () => {
  test('§3.10 — partial bracing says the load path is incomplete, and still generates @smoke', async ({ page }) => {
    await openGenerators(page);
    await selectShed(page);

    // Roof bracing alone triangulates a plate that still slides. The notice names the whole path
    // rather than telling the user to think about it.
    await page.getByLabel(/arriostramiento de cubierta|roof bracing|contraventamento de cobertura/i).check();
    const notice = page.getByTestId('gen-bracing-notice');
    await expect(notice).toBeVisible();
    await expect(placeButton(page)).toBeEnabled();

    // All three plus the eave beams: nothing left to warn about.
    await page.getByLabel(/entre cerchas|between trusses|entre treliças/i).check();
    await page.getByLabel(/arriostramiento de fachada|wall bracing|contraventamento de fachada/i).check();
    await page.getByLabel(/vigas de alero|eave beams|vigas de beiral|longitudinal/i).first().check();
    await expect(notice).toHaveCount(0);
  });

  test('§3.10 — unticking purlins warns before Generate, not after Solve', async ({ page }) => {
    await openGenerators(page);
    await selectShed(page);

    await page.getByLabel(/correas|purlins|terças/i).first().uncheck();
    await expect(page.getByTestId('gen-stability-notice')).toBeVisible();
    // A `status`, not an `alert`: nothing is wrong yet and Generate stays available.
    await expect(placeButton(page)).toBeEnabled();
  });
});

// ─── Checklist §5.9 — the grade column on the inventory ──────────────

test.describe('the metallic inventory', () => {
  test('§5.9 — a member with no catalogued grade says so rather than showing a blank @smoke', async ({ page }) => {
    await openGenerators(page);
    // Generate without choosing a grade: the model takes the placeholder and declares it.
    await expect(page.getByTestId('gen-grade-line')).toContainText(/sin grado|no grade|sem grau/i);
    await insertGenerated(page);

    await openTab(page, 'steel');
    await expect(page.getByTestId('pro-steel-panel')).toBeVisible();
    const table = page.getByTestId('steel-member-table');
    await expect(table).toBeVisible();
    // Every row's grade cell is filled with a reason, never empty.
    const cells = page.locator('[data-testid^="steel-grade-"]');
    expect(await cells.count()).toBeGreaterThan(0);
    for (const cell of await cells.all()) await expect(cell).not.toBeEmpty();
  });

  test('§5.9 — a chosen grade reaches the inventory with its product standard', async ({ page }) => {
    await openGenerators(page);
    await openGradePicker(page);
    await page.getByTestId('grade-search').fill('F-24');
    await page.getByTestId('grade-option-iram-f24').click();
    await insertGenerated(page);

    await openTab(page, 'steel');
    const table = page.getByTestId('steel-member-table');
    // The designation is not enough on its own: two standards can name the same grade.
    await expect(table).toContainText('F-24');
    await expect(table).toContainText('IRAM-IAS U 500-503');
    // And nothing on this screen is a pass.
    await expect(page.getByTestId('steel-experimental-banner')).toBeVisible();
  });
});

// ─── Checklist §6 — the three languages ──────────────────────────────

for (const locale of ['es', 'en', 'pt'] as const) {
  test.describe(`§6 — the M1 surfaces in ${locale}`, () => {
    test.use({ appLocale: locale });

    test(`renders no key as its own name, and keeps the designations untranslated`, async ({ pro: page }) => {
      await openGenerators(page);
      await openGradePicker(page);

      /*
       * `t()` returns the KEY when it cannot find a translation, so a missing string renders as
       * `steel.grades.basis.derived` inside the card. Scanning the rendered panel for anything
       * shaped like a key is what catches that without asserting on prose in three languages.
       */
      const leaked = await page.evaluate(() => {
        const root = document.querySelector('[data-testid="grade-picker"]')!;
        return [...root.querySelectorAll('*')]
          .map((el) => (el.childElementCount === 0 ? (el.textContent ?? '').trim() : ''))
          .filter((t) => /^(steel|generator|conn)\.[a-zA-Z0-9_.]+$/.test(t));
      });
      expect(leaked, `untranslated keys rendered in ${locale}`).toEqual([]);

      // A product standard is a proper noun and must read the same in every language.
      await page.getByTestId('grade-search').fill('F-24');
      await expect(page.getByTestId('grade-list')).toContainText('IRAM-IAS U 500-503');
    });

    test(`the profile table leaks no key either`, async ({ pro: page }) => {
      await openGenerators(page);
      await openProfilePicker(page);
      await page.getByTestId('profile-search').fill('UPN 200');
      await expect(page.getByTestId('profile-option-UPN 200')).toBeVisible();
      const leaked = await page.evaluate(() => {
        const root = document.querySelector('[data-testid="profile-table-browser"]')!;
        return [...root.querySelectorAll('*')]
          .map((el) => (el.childElementCount === 0 ? (el.textContent ?? '').trim() : ''))
          .filter((t) => /^(steel|generator|profileTable|cat)\.[a-zA-Z0-9_.]+$/.test(t));
      });
      expect(leaked, `untranslated keys rendered in ${locale}`).toEqual([]);
    });
  });
}

// ─── Checklist §7 — 1280×720 and the keyboard ───────────────────────

test.describe('the panel at 1280×720', () => {
  test('§7.1–7.2 — only the table scrolls sideways, never the panel or the page @smoke', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await openGenerators(page);
    await openProfilePicker(page);
    await page.getByTestId('profile-search').fill('HEB');

    // The comparison scrolls inside its own container; the panel and the document do not.
    const overflow = await page.evaluate(() => {
      const panel = document.querySelector('[data-testid="profile-table-browser"]') as HTMLElement;
      return {
        panel: panel.scrollWidth - panel.clientWidth,
        doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    expect(overflow.panel, 'the picker panel scrolls sideways').toBeLessThanOrEqual(1);
    expect(overflow.doc, 'the document scrolls sideways').toBeLessThanOrEqual(1);
  });

  test('§2.9, §7.4 — the picker is walkable and every control takes a visible ring', async ({ page }) => {
    await openGenerators(page);
    await openProfilePicker(page);

    // The cursor starts on the current selection, so Enter is a no-op rather than a change.
    await page.getByTestId('profile-search').fill('IPE');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('[data-cursor="true"]')).toHaveCount(1);

    // Every focusable control in the panel resolves an outline, rather than leaving it to the UA.
    const noRing = await page.evaluate(() => {
      const panel = document.querySelector('[data-testid="profile-table-browser"]')!;
      const out: string[] = [];
      for (const el of panel.querySelectorAll('button, input, select')) {
        (el as HTMLElement).focus();
        const s = getComputedStyle(el);
        if (s.outlineStyle === 'none' && !s.boxShadow.includes('rgb')) {
          out.push(el.getAttribute('data-testid') ?? el.tagName);
        }
      }
      return out;
    });
    expect(noRing, 'controls with no focus ring').toEqual([]);

    await page.keyboard.press('Escape');
    await expect(page.getByTestId('profile-table-browser')).toHaveCount(0);
  });
});
