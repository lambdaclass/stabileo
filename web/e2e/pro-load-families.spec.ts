import { BUILD_FEATURES } from './build-features';
import { test, expect, loadModel, alSection, designPlace } from './fixtures';

/**
 * The load generator by code family: the dialog's code selector binds a whole family at once
 * (basis, imposed loads, wind, snow, seismic), and each pane then asks for that code's own inputs.
 */
async function openDialog(page: import('@playwright/test').Page, geometryOnly = false) {
  await loadModel(page, 'rc-design-qa-8');
  if (geometryOnly) {
    expect(await page.evaluate(() => {
      const project = JSON.parse(window.__stabileo.serializeProject());
      project.snapshot.loads = [];
      return window.__stabileoActions.loadProject(project);
    })).toBe(true);
  }
  await page.getByTestId('pr-stage-model').click();
  await page.getByTestId('pr-cmd-loads').click();
  await page.getByTestId('pro-auto-loads-btn').click();
  await page.getByTestId('al-family').selectOption('cirsoc');
  await alSection(page, 'dead');
  await expect(page.getByTestId('dead-picker')).toBeVisible();
}

if (BUILD_FEATURES.proPlatesUnified) {
  test.describe('@smoke loads by code family', () => {
    test('Eurocodes: EN 1991-1-4 wind and EN 1998-1 seismic from their own inputs, combined by EN 1990', async ({ pro: page }) => {
      const generate = async (speed: number, acceleration: number) => {
        await openDialog(page, true);
        await page.getByTestId('al-family').selectOption('eurocode');
        await expect(page.getByTestId('al-family-error')).toHaveCount(0);

        await alSection(page, 'live');
        await expect(page.getByTestId('al-occupancy').locator('option')).toContainText([/Category B|offices/i]);
        await page.getByTestId('al-occupancy').selectOption('ec-B');

        await alSection(page, 'wind');
        await page.getByTestId('al-enable-wind').check();
        await page.getByTestId('ec-wind-vb0').fill(String(speed));
        await page.getByTestId('ec-wind-terrain').selectOption('III');
        await expect(page.getByTestId('al-nav-wind')).toContainText(`vb,0 ${speed}`);

        await alSection(page, 'seismic');
        await page.getByTestId('al-enable-seismic').check();
        await page.getByTestId('ec-seismic-agr').fill(String(acceleration));
        await page.getByTestId('ec-seismic-ground').selectOption('C');
        await page.getByTestId('ec-seismic-q').fill('3.9');
        await expect(page.getByTestId('al-nav-seismic')).toContainText(`agR ${acceleration}`);

        const before = (await page.evaluate(() => window.__stabileo.modelCensus())).combinations;
        await page.getByTestId('al-preview-btn').click();
        await expect(page.getByTestId('al-apply')).toBeEnabled({ timeout: 45_000 });
        await expect(page.getByTestId('al-preview')).toContainText('EN 1990');
        await page.getByTestId('al-apply').click();
        await expect(page.getByTestId('al-apply')).toHaveCount(0, { timeout: 45_000 });

        const names = await page.evaluate(() => window.__stabileo.loadCaseNames());
        expect(names.some((n) => /^Wind /.test(n))).toBe(true);
        expect(names.some((n) => /^(Seismic|Earthquake)/.test(n))).toBe(true);
        expect((await page.evaluate(() => window.__stabileo.modelCensus())).combinations).toBeGreaterThan(before);

        return page.evaluate(() => {
          const snap = JSON.parse(window.__stabileo.serializeProject()).snapshot as {
            loadCases: { id: number; name: string; type: string }[];
            loads: { type: string; data: { nodeId: number; caseId: number; fx: number; fy: number; fz: number } }[];
            combinations: { name: string; factors: { caseId: number; factor: number }[] }[];
          };
          const named = (name: string) => snap.loadCases.find(c => c.name === name)!.id;
          const forces = (name: string) => {
            const id = named(name);
            return snap.loads.filter(l => l.data.caseId === id && l.type === 'nodal3d').map(l => l.data)
              .sort((a, b) => a.nodeId - b.nodeId).map(({ nodeId, fx, fy, fz }) => ({ nodeId, fx, fy, fz }));
          };
          return { wind: forces('Wind +X'), seismic: forces('Seismic X + 0.3 Y, e +'),
            factors: snap.combinations.find(c => c.name === '1.35 D + 1.5 W (Wind +X)')?.factors,
            reduced: snap.combinations.filter(c => /^1\.35 D \+ 0\.9 W|^1\.147 D/.test(c.name)).map(c => c.name),
            deadId: snap.loadCases.find(c => c.type === 'D')!.id, windId: named('Wind +X') };
        });
      };
      const reference = await generate(20, 0.15);
      const applied = await generate(26, 0.25);
      for (const [kind, scale] of [['wind', (26 / 20) ** 2], ['seismic', 0.25 / 0.15]] as const) {
        const loads = applied[kind], baseline = reference[kind];
        expect(loads.map(l => l.nodeId)).toEqual(baseline.map(l => l.nodeId));
        expect(loads.reduce((sum, l) => sum + l.fx, 0)).toBeGreaterThan(0);
        for (const [i, load] of loads.entries()) {
          for (const axis of ['fx', 'fy', 'fz'] as const) expect(load[axis]).toBeCloseTo(scale * baseline[i]![axis], 8);
        }
      }
      expect(applied.seismic.reduce((sum, l) => sum + l.fy, 0)).toBeCloseTo(0.3 * applied.seismic.reduce((sum, l) => sum + l.fx, 0), 8);
      expect(applied.factors).toEqual([{ caseId: applied.deadId, factor: 1.35 }, { caseId: applied.windId, factor: 1.5 }]);
      expect(applied.reduced, 'with no country stated, expression 6.10 alone').toEqual([]);

      await page.getByTestId('pro-auto-loads-btn').click();
      await expect(page.getByTestId('al-family')).toHaveValue('eurocode');
      await alSection(page, 'wind');
      await expect(page.getByTestId('ec-wind-vb0')).toHaveValue('26');
      await expect(page.getByTestId('ec-wind-terrain')).toHaveValue('III');
    });

    test('the roof pane follows the family: CIRSOC weighs heavy and light roofs, TS 498 and the Eurocodes do not', async ({ pro: page }) => {
      await openDialog(page);
      await alSection(page, 'roof');
      await page.getByTestId('al-roof').check();
      await page.getByTestId('al-roof-use').selectOption('maintenance');
      await expect(page.getByTestId('al-roof-weight')).toBeVisible();
      await expect(page.getByTestId('al-roof-lr')).toContainText('–');

      await page.getByTestId('al-family').selectOption('eurocode');
      await alSection(page, 'roof');
      await expect(page.getByTestId('al-roof-weight')).toHaveCount(0);
      await expect(page.getByTestId('al-roof-lr')).toHaveText(/^Lr 0\.40\b/);

      await page.getByTestId('al-family').selectOption('turkey');
      await expect(page.getByTestId('al-family-error')).toHaveCount(0);
      await alSection(page, 'roof');
      await expect(page.getByTestId('al-roof-weight')).toHaveCount(0);
      await page.getByTestId('al-roof-use').selectOption('occupancy');
      await expect(page.getByTestId('al-roof-occupancy').locator('option:disabled')).toHaveCount(1);
      const choices = page.getByTestId('al-roof-occupancy').locator('option:enabled');
      await expect(choices).toHaveCount(2);
      expect(await choices.evaluateAll(rows => rows.map(row => (row as HTMLOptionElement).value))).toEqual(['tr_roof_occasional', 'tr_roof_terrace_garden']);

      await page.getByTestId('al-family').selectOption('cirsoc');
      await alSection(page, 'roof');
      await page.getByTestId('al-roof-use').selectOption('maintenance');
      await expect(page.getByTestId('al-roof-weight')).toBeVisible();
    });

    test('no pane of another family shows CIRSOC: each lists its own occupancies, dead load and rules', async ({ pro: page }) => {
      await openDialog(page);
      const families: Record<string, { own: RegExp; prefix?: string; tables?: true; ownTable41?: true }> = {
        eurocode: { own: /^A · / },
        uk: { own: /^A1 · / },
        us: { own: /^Access floor/ },
        turkey: { own: /^Mosques\b/, prefix: 'tr_' },
        ecuador: { own: /^Access floor/, prefix: 'nec_', tables: true },
        brazil: { own: /^Dwellings: bedrooms/, prefix: 'nbr_' },
        mexico: { own: /^a\) Dwellings/, prefix: 'ntc_', tables: true },
        india: { own: /^Dwellings: all rooms/, prefix: 'is_' },
        colombia: { own: /^Assembly: balconies/, prefix: 'nsr_', tables: true },
        peru: { own: /^Assembly: grandstands/, prefix: 'pe_', tables: true },
        bangladesh: { own: /^Access floor systems: office use/, prefix: 'bd_', tables: true },
        pakistan: { own: /^Access floor/, prefix: 'pk_', tables: true },
        chile: { own: /^Offices: private, without equipment/, prefix: 'cl_', tables: true },
        bolivia: { own: /^Cold storage/, prefix: 'bo_', tables: true, ownTable41: true },
        vietnam: { own: /^E3 · Book stores/, prefix: 'vn_', tables: true },
        indonesia: { own: /^Access floor/, prefix: 'id_', tables: true },
      };
      for (const [family, { own, prefix, tables, ownTable41 }] of Object.entries(families)) {
        await page.getByTestId('al-family').selectOption(family);
        await expect(page.getByTestId('al-family-error')).toHaveCount(0);
        for (const section of ['dead', 'live', 'roof', 'wind', 'snow', 'seismic', 'special', 'applying', 'combos'] as const) {
          await alSection(page, section);
          const pane = page.locator('.al-pane');
          await expect(pane, `${family} · ${section}`).not.toContainText(ownTable41 ? /CIRSOC|INPRES|Table 3\.1|Table 4\.1/ : tables ? /CIRSOC|INPRES|Tabla 4\.1|Table 3\.1|Table 4\.1/ : /CIRSOC|INPRES|Tabla|Table 3\.1|Table 4\.1/);
        }
        await alSection(page, 'dead');
        await expect(page.getByTestId('dead-picker')).toHaveCount(0);
        await alSection(page, 'live');
        const options = await page.getByTestId('al-occupancy').locator('option').allTextContents();
        expect(options.length, family).toBeGreaterThan(1);
        expect(options.some((o) => own.test(o)), `${family}: ${options[0]}`).toBe(true);
        if (prefix) expect(await page.getByTestId('al-occupancy').locator('option').evaluateAll((xs, p) => xs.map((x) => (x as HTMLOptionElement).value).filter((v) => !v.startsWith(p)), prefix)).toEqual([]);
        // CIRSOC 101 Tabla 4.1's dwellings row is not among them.
        expect(options.some((o) => o.startsWith('Dwellings — rooms generally'))).toBe(false);
      }
    });

    test('IS: IS 875 Parts 2 and 3 and the IS 1893 static method, combined by IS 456 Table 18 or IS 800 Table 4', async ({ pro: page }) => {
      await openDialog(page, true);
      await page.getByTestId('al-family').selectOption('india');
      await expect(page.getByTestId('al-family-error')).toHaveCount(0);

      await alSection(page, 'live');
      await page.getByTestId('al-occupancy').selectOption('is_offices');
      await alSection(page, 'wind');
      await page.getByTestId('al-enable-wind').check();
      await expect(page.getByTestId('is-wind-missing')).toBeVisible();
      await page.getByTestId('is-wind-city').selectOption('Delhi');
      await expect(page.getByTestId('is-wind-zone')).toHaveValue('50');
      await expect(page.getByTestId('is-wind-bands'), 'Table 2, terrain 2 at 10 m').toContainText('1.00');
      await expect(page.getByTestId('al-nav-wind')).toContainText('Vb 50');

      await alSection(page, 'seismic');
      await page.getByTestId('al-enable-seismic').check();
      await expect(page.getByTestId('is-seismic-missing')).toBeVisible();
      await page.getByTestId('is-town').selectOption('Pune');
      await page.getByTestId('is-soil').selectOption('II');
      await expect(page.getByTestId('is-seismic-preview')).toContainText('Z = 0.16');
      await expect(page.getByTestId('al-nav-seismic')).toContainText('Z 0.16');

      await alSection(page, 'combos');
      await expect(page.getByTestId('is-basis-table')).toHaveValue('is456');
      await page.getByTestId('al-preview-btn').click();
      await expect(page.getByTestId('al-apply')).toBeEnabled({ timeout: 45_000 });
      await expect(page.getByTestId('al-preview')).toContainText('IS');
      await expect(page.getByTestId('al-preview')).not.toContainText(/CIRSOC|INPRES/);
      await page.getByTestId('al-apply').click();
      await expect(page.getByTestId('al-apply')).toHaveCount(0, { timeout: 45_000 });

      const names = await page.evaluate(() => window.__stabileo.loadCaseNames());
      expect(names).toContain('Wind +X (IS 875-3)');
      expect(names.filter((n) => /^(Seismic|Earthquake)/.test(n))).toHaveLength(4);
      const combos = async () => page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()).snapshot.combinations as { name: string }[]).map((c) => c.name));
      expect(await combos(), 'IS 456 Table 18').toContain('1.5 D + 1.5 Lr');
      expect((await combos()).some((n) => n.startsWith('0.9 D + 1.5 W')), 'the dead load helping stability').toBe(true);

      await page.getByTestId('pro-auto-loads-btn').click();
      await expect(page.getByTestId('al-family')).toHaveValue('india');
      await alSection(page, 'combos');
      await page.getByTestId('is-basis-table').selectOption('is800');
      await alSection(page, 'applying');
      await page.getByTestId('al-clear').check();
      await page.getByTestId('al-preview-btn').click();
      await expect(page.getByTestId('al-apply')).toBeEnabled({ timeout: 45_000 });
      await page.getByTestId('al-apply').click();
      await expect(page.getByTestId('al-apply')).toHaveCount(0, { timeout: 45_000 });

      expect(await page.evaluate(() => {
        const project = JSON.parse(window.__stabileo.serializeProject());
        return window.__stabileoActions.loadProject(project);
      })).toBe(true);
      await page.getByTestId('pro-auto-loads-btn').click();
      await expect(page.getByTestId('al-family')).toHaveValue('india');
      await alSection(page, 'combos');
      await expect(page.getByTestId('is-basis-table'), 'the factor table survives saving and reopening').toHaveValue('is800');
    });

    test('NTC CDMX 2023: NTC-Viento wind, NTC-Criterios hail and the NTC-Sismo static method from SASID parameters, combined by NTC-Criterios', async ({ pro: page }) => {
      await openDialog(page, true);
      await page.getByTestId('al-family').selectOption('mexico');
      await expect(page.getByTestId('al-family-error')).toHaveCount(0);

      await alSection(page, 'live');
      await page.getByTestId('al-occupancy').selectOption('ntc_office');

      await alSection(page, 'wind');
      await page.getByTestId('al-enable-wind').check();
      await expect(page.getByTestId('ntc-wind-missing')).toBeVisible();
      await page.getByTestId('ntc-wind-vr').fill('36');
      await page.getByTestId('ntc-wind-roughness').selectOption('R2');
      await expect(page.getByTestId('ntc-wind-bands')).toContainText('0.674');
      await expect(page.getByTestId('al-nav-wind')).toContainText('VR 36');
      await page.getByTestId('ntc-wind-alcaldia').selectOption('Álvaro Obregón');
      await page.getByTestId('ntc-wind-colonia').selectOption('Corpus Christy');
      await expect(page.getByTestId('ntc-wind-vr'), 'Tabla A.1, 50 years for Group B').toHaveValue('35.03');
      await expect(page.getByTestId('ntc-wind-vr')).toBeDisabled();
      await expect(page.getByTestId('al-nav-wind')).toContainText('VR 35');

      await alSection(page, 'snow');
      await page.getByTestId('al-enable-snow').check();
      await expect(page.getByTestId('ntc-hail-summary')).toContainText('0.125');

      await alSection(page, 'seismic');
      await page.getByTestId('al-enable-seismic').check();
      await expect(page.getByTestId('ntc-seismic-missing')).toBeVisible();
      await page.getByTestId('ntc-zone').selectOption('B');
      for (const [k, v] of [['c', '0.45'], ['k', '1']]) await page.getByTestId(`ntc-${k}`).fill(v);
      await page.getByTestId('ntc-q').selectOption('3');
      await expect(page.getByTestId('ntc-seismic-preview')).toContainText('0.0750');
      await expect(page.getByTestId('al-nav-seismic')).toContainText('c 0.45');

      await page.getByTestId('al-preview-btn').click();
      await expect(page.getByTestId('al-apply')).toBeEnabled({ timeout: 45_000 });
      await expect(page.getByTestId('al-preview')).toContainText('NTC');
      await expect(page.getByTestId('al-preview')).not.toContainText(/CIRSOC|INPRES/);
      await page.getByTestId('al-apply').click();
      await expect(page.getByTestId('al-apply')).toHaveCount(0, { timeout: 45_000 });

      const names = await page.evaluate(() => window.__stabileo.loadCaseNames());
      expect(names).toContain('Wind +X (NTC-Viento)');
      expect(names.some((n) => /^Hail/.test(n))).toBe(true);
      expect(names.filter((n) => /^(Seismic|Earthquake)/.test(n))).toHaveLength(4);
      const combos = await page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()).snapshot.combinations as { name: string }[]).map((c) => c.name));
      expect(combos, 'Group B, the roof live load at its maximum').toContain('1.3 D + 1.5 Lr');
      expect(combos.some((n) => n.startsWith('1.1 D + 0.77 Lr + 1.1 W (')), 'accidental, the roof live load at Wa').toBe(true);
      expect(combos.some((n) => n.startsWith('0.9 D + 1.1 E')), 'favourable permanent load').toBe(true);

      await page.getByTestId('pro-auto-loads-btn').click();
      await expect(page.getByTestId('al-family')).toHaveValue('mexico');
      await alSection(page, 'combos');
      await page.getByTestId('ntc-basis-group').selectOption('A');
      await alSection(page, 'wind');
      await expect(page.getByTestId('ntc-wind-colonia'), 'the colonia survives reopening').toHaveValue('Corpus Christy');
      await expect(page.getByTestId('ntc-wind-vr'), 'Tabla A.1, 200 years for Group A').toHaveValue('39.53');
      await alSection(page, 'seismic');
      await expect(page.getByTestId('ntc-c')).toHaveValue('0.45');
      await page.getByTestId('al-preview-btn').click();
      await expect(page.getByTestId('al-preview'), 'Group A refuses the static method').toContainText('Group A');
    });

    test('ABNT NBR: NBR 6123 wind and the NBR 15421 spectrum from their own inputs, combined by NBR 8681 with the factors of NBR 8800', async ({ pro: page }) => {
      await openDialog(page, true);
      await page.getByTestId('al-family').selectOption('brazil');
      await expect(page.getByTestId('al-family-error')).toHaveCount(0);

      await alSection(page, 'live');
      await page.getByTestId('al-occupancy').selectOption('nbr_office');

      await alSection(page, 'wind');
      await page.getByTestId('al-enable-wind').check();
      await page.getByTestId('nbr-wind-v0').fill('40');
      await page.getByTestId('nbr-wind-category').selectOption('IV');
      await expect(page.getByTestId('nbr-wind-bands')).toContainText('0.860');
      await expect(page.getByTestId('al-nav-wind')).toContainText('V0 40');

      await alSection(page, 'seismic');
      await page.getByTestId('al-enable-seismic').check();
      await expect(page.getByTestId('nbr-seismic-missing')).toBeVisible();
      await page.getByTestId('nbr-ag').fill('0.05');
      await page.getByTestId('nbr-site').selectOption('D');
      await expect(page.getByTestId('nbr-seismic-preview')).toContainText('0.0800');
      await expect(page.getByTestId('nbr-seismic-preview')).toContainText('0.0900');
      await expect(page.getByTestId('al-nav-seismic')).toContainText('ag 0.05');

      await alSection(page, 'combos');
      await page.getByTestId('nbr-basis-table').selectOption('nbr8800');

      await page.getByTestId('al-preview-btn').click();
      await expect(page.getByTestId('al-apply')).toBeEnabled({ timeout: 45_000 });
      await expect(page.getByTestId('al-preview')).toContainText('NBR');
      await expect(page.getByTestId('al-preview')).not.toContainText(/CIRSOC|INPRES/);
      await page.getByTestId('al-apply').click();
      await expect(page.getByTestId('al-apply')).toHaveCount(0, { timeout: 45_000 });

      const names = await page.evaluate(() => window.__stabileo.loadCaseNames());
      expect(names).toContain('Wind +X (NBR 6123)');
      expect(names.filter((n) => /^(Seismic|Earthquake)/.test(n))).toHaveLength(4);
      const combos = await page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()).snapshot.combinations as { name: string }[]).map((c) => c.name));
      expect(combos.some((n) => n.startsWith('1.35 D + 1.5 Lr')), 'NBR 8800 Tabela 1, grouped permanent at 1.35, the roof live load leading').toBe(true);
      expect(combos.some((n) => n.startsWith('1.0 D + 1.4 W')), 'wind leading, D favourable').toBe(true);
      expect(combos.some((n) => n.startsWith('1.15 D + 1.0 E')), 'exceptional, with the earthquake').toBe(true);

      expect(await page.evaluate(() => {
        const project = JSON.parse(window.__stabileo.serializeProject());
        return window.__stabileoActions.loadProject(project);
      })).toBe(true);
      await page.getByTestId('pro-auto-loads-btn').click();
      await expect(page.getByTestId('al-family')).toHaveValue('brazil');
      await alSection(page, 'combos');
      await expect(page.getByTestId('nbr-basis-table'), 'the factor table survives saving and reopening').toHaveValue('nbr8800');
      await alSection(page, 'wind');
      await expect(page.getByTestId('nbr-wind-v0')).toHaveValue('40');
      await alSection(page, 'seismic');
      await expect(page.getByTestId('nbr-ag')).toHaveValue('0.05');
    });

    test('RNE: E.020 wind and snow and the E.030 static method on its own site factors, combined by E.060 or E.090', async ({ pro: page }) => {
      await openDialog(page, true);
      await page.getByTestId('al-family').selectOption('peru');
      await expect(page.getByTestId('al-family-error')).toHaveCount(0);

      await alSection(page, 'live');
      await page.getByTestId('al-occupancy').selectOption('pe_offices');

      await alSection(page, 'wind');
      await page.getByTestId('al-enable-wind').check();
      await expect(page.getByTestId('pe-wind-missing')).toBeVisible();
      await page.getByTestId('pe-wind-speed').fill('90');
      await expect(page.getByTestId('pe-wind-bands'), 'Ph = 0.005 (0.8 + 0.6) 90² kgf/m² at 10 m').toContainText('0.556');
      await expect(page.getByTestId('al-nav-wind')).toContainText('V 25');

      await alSection(page, 'snow');
      await page.getByTestId('al-enable-snow').check();
      await page.getByTestId('pe-snow-qs').fill('0.6');
      await expect(page.getByTestId('pe-snow-preview')).toContainText('0.60');

      await alSection(page, 'seismic');
      await page.getByTestId('al-enable-seismic').check();
      await expect(page.getByTestId('pe-seismic-missing')).toBeVisible();
      await page.getByTestId('pe-department').selectOption('LIMA');
      await page.getByTestId('pe-province').selectOption('LIMA');
      await page.getByTestId('pe-district').selectOption('LIMA/LIMA/MIRAFLORES');
      await expect(page.getByTestId('pe-zone'), 'Annex II').toHaveValue('4');
      await page.getByTestId('pe-soil').selectOption('S2');
      await expect(page.getByTestId('pe-seismic-preview'), 'Table 4 without V̄s30: the larger S of S2').toContainText('S = 1.10');
      await expect(page.getByTestId('al-nav-seismic')).toContainText('Z 0.45');

      await alSection(page, 'combos');
      await expect(page.getByTestId('pe-basis-table')).toHaveValue('e060');
      await page.getByTestId('pe-basis-category').selectOption('B');

      await page.getByTestId('al-preview-btn').click();
      await expect(page.getByTestId('al-apply')).toBeEnabled({ timeout: 45_000 });
      await expect(page.getByTestId('al-preview')).toContainText('E.020');
      await expect(page.getByTestId('al-preview')).not.toContainText(/CIRSOC|INPRES/);
      await page.getByTestId('al-apply').click();
      await expect(page.getByTestId('al-apply')).toHaveCount(0, { timeout: 45_000 });

      const names = await page.evaluate(() => window.__stabileo.loadCaseNames());
      expect(names).toContain('Wind +X (E.020)');
      expect(names.some((n) => /^Snow/.test(n))).toBe(true);
      expect(names.filter((n) => /^(Seismic|Earthquake)/.test(n))).toHaveLength(4);
      const combos = async () => page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()).snapshot.combinations as { name: string }[]).map((c) => c.name));
      expect((await combos()).some((n) => n.startsWith('1.4 D + 1.7 L')), 'E.060 (9-1)').toBe(true);
      expect((await combos()).some((n) => n.startsWith('0.9 D + 1.25 W')), 'E.060 (9-3)').toBe(true);
      expect((await combos()).some((n) => n.startsWith('0.9 D + 1.0 E')), 'E.060 (9-5)').toBe(true);

      await page.getByTestId('pro-auto-loads-btn').click();
      await expect(page.getByTestId('al-family')).toHaveValue('peru');
      await alSection(page, 'combos');
      await expect(page.getByTestId('pe-basis-category'), 'the category survives reopening').toHaveValue('B');
      await page.getByTestId('pe-basis-table').selectOption('e090');
      await alSection(page, 'applying');
      await page.getByTestId('al-clear').check();
      await page.getByTestId('al-preview-btn').click();
      await expect(page.getByTestId('al-apply')).toBeEnabled({ timeout: 45_000 });
      await page.getByTestId('al-apply').click();
      await expect(page.getByTestId('al-apply')).toHaveCount(0, { timeout: 45_000 });
      expect((await combos()).some((n) => n.startsWith('1.2 D + 1.3 W')), 'E.090 1.4-4').toBe(true);
    });

    test('BNBC 2020: Table 6.2.8 wind and the equivalent static earthquake of a town, combined by Sec 2.7.3 with Ev', async ({ pro: page }) => {
      await openDialog(page, true);
      await page.getByTestId('al-family').selectOption('bangladesh');
      await expect(page.getByTestId('al-family-error')).toHaveCount(0);

      await alSection(page, 'live');
      await page.getByTestId('al-occupancy').selectOption('bd_offices');

      await alSection(page, 'wind');
      await page.getByTestId('al-enable-wind').check();
      await expect(page.getByTestId('bd-wind-missing')).toBeVisible();
      await page.getByTestId('bd-wind-location').selectOption('Dhaka');
      await expect(page.getByTestId('bd-wind-speed'), 'Table 6.2.8').toHaveValue('65.7');
      await expect(page.getByTestId('bd-wind-bands'), 'qz of Eq. 6.2.17 at 10 m, exposure B').toContainText('2.251');
      await expect(page.getByTestId('al-nav-wind')).toContainText('V 65.7');

      await alSection(page, 'seismic');
      await page.getByTestId('al-enable-seismic').check();
      await expect(page.getByTestId('bd-seismic-missing')).toBeVisible();
      await page.getByTestId('bd-seismic-zone').selectOption('4');
      await page.getByTestId('bd-seismic-town').selectOption('Chittagong');
      await expect(page.getByTestId('bd-seismic-zone'), 'Table 6.2.15').toHaveValue('3');
      await page.getByTestId('bd-seismic-town').selectOption('');
      await expect(page.getByTestId('bd-seismic-zone'), 'the zone typed before the town does not come back').toHaveValue('');
      await page.getByTestId('bd-seismic-town').selectOption('Chittagong');
      await page.getByTestId('bd-seismic-site').selectOption('SC');
      await expect(page.getByTestId('bd-seismic-preview')).toContainText('S = 1.15');
      await expect(page.getByTestId('al-nav-seismic')).toContainText('Z 0.28');

      await alSection(page, 'combos');
      await page.getByTestId('bd-basis-category').selectOption('III');

      await page.getByTestId('al-preview-btn').click();
      await expect(page.getByTestId('al-apply')).toBeEnabled({ timeout: 45_000 });
      await expect(page.getByTestId('al-preview')).toContainText('BNBC');
      await expect(page.getByTestId('al-preview')).not.toContainText(/CIRSOC|INPRES/);
      await page.getByTestId('al-apply').click();
      await expect(page.getByTestId('al-apply')).toHaveCount(0, { timeout: 45_000 });

      const names = await page.evaluate(() => window.__stabileo.loadCaseNames());
      expect(names.filter((n) => /^(Seismic|Earthquake)/.test(n))).toHaveLength(4);
      const combos = await page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()).snapshot.combinations as { name: string }[]).map((c) => c.name));
      expect(combos.some((n) => n.startsWith('1.4 D')), 'Sec 2.7.3.1 (1)').toBe(true);
      expect(combos.some((n) => n.startsWith('0.9 D + 1.6 W')), 'Sec 2.7.3.1 (6)').toBe(true);
      expect(combos.some((n) => n.startsWith('1.307 D + 1.0 E')), 'Sec 2.7.3.1 (5) with Ev = 0.50 (2/3) Z S D').toBe(true);

      await page.getByTestId('pro-auto-loads-btn').click();
      await expect(page.getByTestId('al-family')).toHaveValue('bangladesh');
      await alSection(page, 'combos');
      await expect(page.getByTestId('bd-basis-category'), 'the category survives reopening').toHaveValue('III');
      await alSection(page, 'seismic');
      await expect(page.getByTestId('bd-seismic-town')).toHaveValue('Chittagong');
    });

    test('NCh: wind, snow and earthquake of Santiago from latitude, altitude and commune, combined by NCh 3171', async ({ pro: page }) => {
      await openDialog(page, true);
      await page.getByTestId('al-family').selectOption('chile');
      await expect(page.getByTestId('al-family-error')).toHaveCount(0);

      await alSection(page, 'live');
      await page.getByTestId('al-occupancy').selectOption('cl_offices');

      await alSection(page, 'wind');
      await page.getByTestId('al-enable-wind').check();
      await expect(page.getByTestId('cl-wind-missing')).toBeVisible();
      await page.getByTestId('cl-wind-latitude').fill('33,45');
      await page.getByTestId('cl-wind-altitude').fill('570');
      await expect(page.getByTestId('cl-wind-latitude'), 'a decimal comma stays as typed').toHaveValue('33,45');
      await expect(page.getByTestId('cl-wind-preview')).toContainText('zone III-A: V = 34 m/s');
      await expect(page.getByTestId('al-nav-wind')).toContainText('V 34');

      await alSection(page, 'snow');
      await page.getByTestId('al-enable-snow').check();
      await expect(page.getByTestId('cl-snow-preview'), 'pg of the place given for the wind').toContainText('0.25 =');

      await alSection(page, 'seismic');
      await page.getByTestId('al-enable-seismic').check();
      await expect(page.getByTestId('cl-seismic-missing')).toBeVisible();
      await page.getByTestId('cl-region').selectOption('Metropolitana de Santiago');
      await page.getByTestId('cl-comuna').selectOption('Metropolitana de Santiago/Santiago');
      await expect(page.getByTestId('cl-zone')).toHaveValue('2');
      await page.getByTestId('cl-site').selectOption('C');
      await expect(page.getByTestId('cl-seismic-preview')).toContainText('A₀ = 0.3 g');

      await alSection(page, 'combos');
      await page.getByTestId('cl-basis-category').selectOption('III');

      await page.getByTestId('al-preview-btn').click();
      await expect(page.getByTestId('al-apply')).toBeEnabled({ timeout: 45_000 });
      await expect(page.getByTestId('al-preview')).toContainText('NCh');
      await expect(page.getByTestId('al-preview')).not.toContainText(/CIRSOC|INPRES/);
      await page.getByTestId('al-apply').click();
      await expect(page.getByTestId('al-apply')).toHaveCount(0, { timeout: 45_000 });

      const names = await page.evaluate(() => window.__stabileo.loadCaseNames());
      expect(names.filter((n) => /^Seismic/.test(n))).toHaveLength(4);
      const combos = await page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()).snapshot.combinations as { name: string }[]).map((c) => c.name));
      expect(combos.some((n) => n.startsWith('0.9 D + 1.6 W')), 'NCh 3171 9.1.1 (6)').toBe(true);
      expect(combos.some((n) => /^1\.2 D \+ 1\.4 E .*0\.2 S/.test(n)), 'NCh 3171 9.1.1 (5)').toBe(true);

      await page.getByTestId('pro-auto-loads-btn').click();
      await expect(page.getByTestId('al-family')).toHaveValue('chile');
      await alSection(page, 'seismic');
      await expect(page.getByTestId('cl-comuna'), 'the commune survives reopening').toHaveValue('Metropolitana de Santiago/Santiago');
    });

    test('NCh 2369: the industrial code picked for the earthquake asks for its own data and combines by its 4.5.1', async ({ pro: page }) => {
      await openDialog(page, true);
      await page.getByTestId('al-family').selectOption('chile');
      await alSection(page, 'live');
      await page.getByTestId('al-occupancy').selectOption('cl_offices');
      await page.getByTestId('al-cancel').click();
      await designPlace(page, 'designData');
      await page.getByTestId('role-select-seismic').selectOption('nch2369-seismic');

      await page.getByTestId('pr-stage-model').click();
      await page.getByTestId('pr-cmd-loads').click();
      await page.getByTestId('pro-auto-loads-btn').click();
      await expect(page.getByTestId('al-family')).toHaveValue('chile');
      await alSection(page, 'live');
      await page.getByTestId('al-occupancy').selectOption('cl_offices');
      await alSection(page, 'seismic');
      await page.getByTestId('al-enable-seismic').check();
      await expect(page.getByTestId('cl-ind-missing')).toBeVisible();
      await page.getByTestId('cl-ind-region').selectOption('Biobío');
      await page.getByTestId('cl-ind-comuna').selectOption('Biobío/Concepción');
      await expect(page.getByTestId('cl-ind-zone')).toHaveValue('3');
      await page.getByTestId('cl-ind-site').selectOption('C');
      await page.getByTestId('cl-ind-system').selectOption('rcFramesIsolated');
      await expect(page.getByTestId('cl-ind-preview')).toContainText('Aᵣ = 0.56 g');
      await expect(page.getByTestId('al-nav-seismic')).toContainText('Ar 0.56');

      await page.getByTestId('al-preview-btn').click();
      await expect(page.getByTestId('al-apply')).toBeEnabled({ timeout: 45_000 });
      await expect(page.getByTestId('al-preview')).toContainText('W = 116.3 kN, base shear V₀ = 31.4 kN');
      await page.getByTestId('al-apply').click();
      await expect(page.getByTestId('al-apply')).toHaveCount(0, { timeout: 45_000 });

      expect((await page.evaluate(() => window.__stabileo.loadCaseNames())).filter((n) => /^Earthquake/.test(n))).toHaveLength(6);
      const combos = await page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()).snapshot.combinations as { name: string }[]).map((c) => c.name));
      expect(combos.map((n) => n.split(' + 1.0 E')[0]), '4.5.1 with the vertical whole, Cv = 0.7056').toEqual(expect.arrayContaining(['1.906 D', '1.412 D', '0.494 D', '0.194 D']));
      expect(combos.some((n) => /1\.4 E/.test(n)), 'no earthquake of NCh 3171 left').toBe(false);
    });

    test('TCVN: wind and earthquake of a district of Hà Nội, the finishes in a dead case of their own', async ({ pro: page }) => {
      await openDialog(page, true);
      await page.getByTestId('al-family').selectOption('vietnam');
      await expect(page.getByTestId('al-family-error')).toHaveCount(0);

      await alSection(page, 'dead');
      await page.getByTestId('dead-add-custom').click();
      await page.getByTestId('dead-q').fill('1.5');
      await page.getByTestId('dead-q').blur();

      await alSection(page, 'live');
      await page.getByTestId('al-occupancy').selectOption('vn_B1');

      await alSection(page, 'wind');
      await page.getByTestId('al-enable-wind').check();
      await expect(page.getByTestId('vn-wind-missing')).toBeVisible();
      await page.getByTestId('vn-wind-province').selectOption('Hà Nội');
      await page.getByTestId('vn-wind-district').selectOption({ index: 1 });
      await expect(page.getByTestId('vn-wind-bands')).toBeVisible();
      await expect(page.getByTestId('vn-wind-w0')).toHaveValue('0.95');
      await expect(page.getByTestId('al-nav-wind')).toContainText('44');

      await alSection(page, 'seismic');
      await page.getByTestId('al-enable-seismic').check();
      await expect(page.getByTestId('vn-seismic-missing')).toBeVisible();
      await page.getByTestId('vn-seismic-province').selectOption('Hà Nội');
      await page.getByTestId('vn-seismic-district').selectOption('Hà Nội/Quận Ba Đình');
      await page.getByTestId('vn-seismic-ground').selectOption('C');
      await page.getByTestId('vn-seismic-q').fill('3');
      await page.getByTestId('vn-seismic-q').blur();
      await expect(page.getByTestId('vn-seismic-preview')).toContainText('ag = 0.100 g; S = 1.15');

      await page.getByTestId('al-preview-btn').click();
      await expect(page.getByTestId('al-apply')).toBeEnabled({ timeout: 45_000 });
      await expect(page.getByTestId('al-preview')).toContainText('TCVN 9386-1');
      await expect(page.getByTestId('al-preview')).not.toContainText(/CIRSOC|INPRES|EN 1998/);
      await page.getByTestId('al-apply').click();
      await expect(page.getByTestId('al-apply')).toHaveCount(0, { timeout: 45_000 });

      const names = await page.evaluate(() => window.__stabileo.loadCaseNames());
      expect(names.some((n) => /finishes/i.test(n)), names.join(', ')).toBe(true);
      const combos = await page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()).snapshot.combinations as { name: string }[]).map((c) => c.name));
      expect(combos.some((n) => n.startsWith('1.1 D + 1.3 D') && n.includes('2.1 W')), 'TCVN 2737 6.2').toBe(true);
      expect(combos.some((n) => n.startsWith('1.0 D') && n.includes('0.3 L') && n.includes('1.0 E')), 'TCVN 9386-1 3.2.4').toBe(true);

      await page.getByTestId('pro-auto-loads-btn').click();
      await alSection(page, 'seismic');
      await expect(page.getByTestId('vn-seismic-district'), 'the district survives reopening').toHaveValue('Hà Nội/Quận Ba Đình');
    });

    test('NB and NBDS: wind and earthquake of Cochabamba from their tables, combined by APNB 1225002', async ({ pro: page }) => {
      await openDialog(page, true);
      await page.getByTestId('al-family').selectOption('bolivia');
      await expect(page.getByTestId('al-family-error')).toHaveCount(0);

      await alSection(page, 'live');
      await page.getByTestId('al-occupancy').selectOption('bo_offices');

      await alSection(page, 'wind');
      await page.getByTestId('al-enable-wind').check();
      await expect(page.getByTestId('bo-wind-missing')).toBeVisible();
      await page.getByTestId('bo-wind-city').selectOption('Cochabamba');
      await expect(page.getByTestId('bo-wind-bands')).toBeVisible();
      await expect(page.getByTestId('al-nav-wind')).toContainText('V 44.3');

      await alSection(page, 'seismic');
      await page.getByTestId('al-enable-seismic').check();
      await expect(page.getByTestId('bo-seismic-missing')).toBeVisible();
      await page.getByTestId('bo-department').selectOption('Cochabamba');
      await page.getByTestId('bo-town').selectOption('Cochabamba/Cochabamba');
      await expect(page.getByTestId('bo-seismic-preview')).toContainText('Ie = 1, seismic design category D');

      await page.getByTestId('al-preview-btn').click();
      await expect(page.getByTestId('al-apply')).toBeEnabled({ timeout: 45_000 });
      await expect(page.getByTestId('al-preview')).toContainText('APNB 1225002');
      await expect(page.getByTestId('al-preview')).not.toContainText(/CIRSOC|INPRES/);
      await page.getByTestId('al-apply').click();
      await expect(page.getByTestId('al-apply')).toHaveCount(0, { timeout: 45_000 });

      const names = await page.evaluate(() => window.__stabileo.loadCaseNames());
      expect(names.filter((n) => /^Seismic/.test(n))).toHaveLength(4);
      const combos = await page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()).snapshot.combinations as { name: string }[]).map((c) => c.name));
      expect(combos.some((n) => n.startsWith('0.9 D + 1.0 W')), 'APNB 1225002 2.3.1 (2-6)').toBe(true);
      expect(combos.some((n) => n.startsWith('0.9 D + 1.0 E')), 'APNB 1225002 2.3.1 (2-7)').toBe(true);

      await page.getByTestId('pro-auto-loads-btn').click();
      await alSection(page, 'seismic');
      await expect(page.getByTestId('bo-town'), 'the town survives reopening').toHaveValue('Cochabamba/Cochabamba');
    });

    test('BCP 2021: wind of Section 1609.3 and the ASCE 7-16 equivalent lateral force from SS and S1, combined by Section 1605.1', async ({ pro: page }) => {
      await openDialog(page, true);
      await page.getByTestId('al-family').selectOption('pakistan');
      await expect(page.getByTestId('al-family-error')).toHaveCount(0);

      await alSection(page, 'live');
      await page.getByTestId('al-occupancy').selectOption('pk_offices');

      await alSection(page, 'wind');
      await page.getByTestId('al-enable-wind').check();
      await page.getByTestId('pk-wind-region').selectOption('coast');
      await expect(page.getByTestId('pk-wind-speed'), '120 mph').toHaveValue('53.6');
      await page.getByTestId('pk-wind-exposure').selectOption('C');
      await expect(page.getByTestId('al-nav-wind')).toContainText('V 53.6');

      await alSection(page, 'seismic');
      await page.getByTestId('al-enable-seismic').check();
      await expect(page.getByTestId('pk-seismic-missing')).toBeVisible();
      await page.getByTestId('pk-seismic-ss').fill('1.5');
      await page.getByTestId('pk-seismic-s1').fill('0.6');
      await page.getByTestId('pk-seismic-site').selectOption('C');
      await expect(page.getByTestId('pk-seismic-preview')).toContainText('SDS = 1.200');
      await expect(page.getByTestId('al-nav-seismic')).toContainText('SS 1.5');

      await alSection(page, 'combos');
      await page.getByTestId('pk-basis-risk').selectOption('III');

      await page.getByTestId('al-preview-btn').click();
      await expect(page.getByTestId('al-apply')).toBeEnabled({ timeout: 45_000 });
      await expect(page.getByTestId('al-preview')).toContainText('BCP');
      await expect(page.getByTestId('al-preview')).not.toContainText(/CIRSOC|INPRES/);
      await page.getByTestId('al-apply').click();
      await expect(page.getByTestId('al-apply')).toHaveCount(0, { timeout: 45_000 });

      const names = await page.evaluate(() => window.__stabileo.loadCaseNames());
      expect(names.filter((n) => /^(Seismic|Earthquake)/.test(n))).toHaveLength(4);
      const combos = await page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()).snapshot.combinations as { name: string }[]).map((c) => c.name));
      expect(combos.some((n) => n.startsWith('0.9 D + 1.0 W')), 'ASCE 7-16 2.3.1 (5)').toBe(true);
      expect(combos.some((n) => n.startsWith('1.44 D + 1.0 E')), 'ASCE 7-16 2.3.6 (6) with Ev = 0.2 SDS D').toBe(true);

      await page.getByTestId('pro-auto-loads-btn').click();
      await expect(page.getByTestId('al-family')).toHaveValue('pakistan');
      await alSection(page, 'combos');
      await expect(page.getByTestId('pk-basis-risk'), 'the Risk Category survives reopening').toHaveValue('III');
    });

    test('SNI 1726 and 1727: a typed V and the equivalent lateral force from SS and S1, combined by Section 4.2.2', async ({ pro: page }) => {
      await openDialog(page, true);
      await page.getByTestId('al-family').selectOption('indonesia');
      await expect(page.getByTestId('al-family-error')).toHaveCount(0);

      await alSection(page, 'live');
      await page.getByTestId('al-occupancy').selectOption('id_offices');

      await alSection(page, 'wind');
      await page.getByTestId('al-enable-wind').check();
      await expect(page.getByTestId('id-wind-missing')).toBeVisible();
      await page.getByTestId('id-wind-speed').fill('40');
      await page.getByTestId('id-wind-exposure').selectOption('C');
      await expect(page.getByTestId('al-nav-wind')).toContainText('V 40');

      await alSection(page, 'seismic');
      await page.getByTestId('al-enable-seismic').check();
      await expect(page.getByTestId('id-seismic-missing')).toBeVisible();
      await page.getByTestId('id-seismic-ss').fill('1.5');
      await page.getByTestId('id-seismic-s1').fill('0.6');
      await page.getByTestId('id-seismic-site').selectOption('C');
      await expect(page.getByTestId('id-seismic-preview')).toContainText('SDS = 1.200');

      await page.getByTestId('al-preview-btn').click();
      await expect(page.getByTestId('al-apply')).toBeEnabled({ timeout: 45_000 });
      await expect(page.getByTestId('al-preview')).toContainText('SNI 1726');
      await expect(page.getByTestId('al-preview')).not.toContainText(/CIRSOC|INPRES|BCP/);
      await page.getByTestId('al-apply').click();
      await expect(page.getByTestId('al-apply')).toHaveCount(0, { timeout: 45_000 });

      const names = await page.evaluate(() => window.__stabileo.loadCaseNames());
      expect(names.filter((n) => /^(Seismic|Earthquake)/.test(n))).toHaveLength(4);
      const combos = await page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()).snapshot.combinations as { name: string }[]).map((c) => c.name));
      expect(combos.some((n) => n.startsWith('0.9 D + 1.0 W')), 'SNI 1726 4.2.2.1 (5)').toBe(true);
      expect(combos.some((n) => n.startsWith('1.44 D + 1.0 E')), 'SNI 1726 4.2.2.3 (6) with Ev = 0.2 SDS D').toBe(true);

      await page.getByTestId('pro-auto-loads-btn').click();
      await expect(page.getByTestId('al-family')).toHaveValue('indonesia');
      await alSection(page, 'wind');
      await expect(page.getByTestId('id-wind-speed'), 'V survives reopening').toHaveValue('40');
    });

    test('NSR-10: Título B wind and hail and the Título A spectrum of a municipality, combined by B.2.4 for the use group', async ({ pro: page }) => {
      await openDialog(page, true);
      await page.getByTestId('al-family').selectOption('colombia');
      await expect(page.getByTestId('al-family-error')).toHaveCount(0);

      await alSection(page, 'live');
      await page.getByTestId('al-occupancy').selectOption('nsr_offices');

      await alSection(page, 'wind');
      await page.getByTestId('al-enable-wind').check();
      await page.getByTestId('nsr-wind-region').selectOption('3');
      await page.getByTestId('nsr-wind-exposure').selectOption('C');
      await expect(page.getByTestId('nsr-wind-bands')).toContainText('0.85');
      await expect(page.getByTestId('al-nav-wind')).toContainText('V 28');

      await alSection(page, 'snow');
      await page.getByTestId('al-enable-snow').check();
      await page.getByTestId('nsr-hail-altitude').fill('2600');
      await expect(page.getByTestId('nsr-hail-preview')).toContainText('1.00');

      await alSection(page, 'seismic');
      await page.getByTestId('al-enable-seismic').check();
      await expect(page.getByTestId('nsr-seismic-missing')).toBeVisible();
      await page.getByTestId('nsr-department').selectOption('Bogotá D. C.');
      await page.getByTestId('nsr-municipality').selectOption('11001');
      await page.getByTestId('nsr-soil').selectOption('D');
      await expect(page.getByTestId('nsr-seismic-preview')).toContainText('0.563');
      await expect(page.getByTestId('al-nav-seismic')).toContainText('Aa 0.15');

      await alSection(page, 'combos');
      await page.getByTestId('nsr-basis-group').selectOption('III');
      await expect(page.getByTestId('nsr-basis-importance')).toContainText('1.25');

      await page.getByTestId('al-preview-btn').click();
      await expect(page.getByTestId('al-apply')).toBeEnabled({ timeout: 45_000 });
      await expect(page.getByTestId('al-preview')).toContainText('NSR-10');
      await expect(page.getByTestId('al-preview')).not.toContainText(/CIRSOC|INPRES/);
      await page.getByTestId('al-apply').click();
      await expect(page.getByTestId('al-apply')).toHaveCount(0, { timeout: 45_000 });

      const names = await page.evaluate(() => window.__stabileo.loadCaseNames());
      expect(names).toContain('Wind +X (NSR-10)');
      expect(names.some((n) => /^Hail/.test(n))).toBe(true);
      expect(names.filter((n) => /^(Seismic|Earthquake)/.test(n))).toHaveLength(4);
      const combos = await page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()).snapshot.combinations as { name: string }[]).map((c) => c.name));
      expect(combos.some((n) => n.startsWith('1.2 D + 1.6 W')), 'B.2.4-4').toBe(true);
      expect(combos.some((n) => n.startsWith('1.2 D + 1.0 E')), 'B.2.4-5').toBe(true);
      expect(combos.some((n) => n.startsWith('0.9 D + 1.0 E')), 'B.2.4-7').toBe(true);

      expect(await page.evaluate(() => {
        const project = JSON.parse(window.__stabileo.serializeProject());
        return window.__stabileoActions.loadProject(project);
      })).toBe(true);
      await page.getByTestId('pro-auto-loads-btn').click();
      await expect(page.getByTestId('al-family')).toHaveValue('colombia');
      await alSection(page, 'seismic');
      await expect(page.getByTestId('nsr-municipality'), 'the municipality survives saving and reopening').toHaveValue('11001');
      await alSection(page, 'combos');
      await expect(page.getByTestId('nsr-basis-group')).toHaveValue('III');
    });

    test('NEC-15: NEC-SE-CG wind and hail and the NEC-SE-DS spectrum from their own inputs, combined by NEC-SE-CG', async ({ pro: page }) => {
      await openDialog(page, true);
      await page.getByTestId('al-family').selectOption('ecuador');
      await expect(page.getByTestId('al-family-error')).toHaveCount(0);

      await alSection(page, 'live');
      await page.getByTestId('al-occupancy').selectOption('nec_offices');

      await alSection(page, 'wind');
      await page.getByTestId('al-enable-wind').check();
      await page.getByTestId('nec-wind-speed').fill('25');
      await page.getByTestId('nec-wind-exposure').selectOption('C');
      await expect(page.getByTestId('nec-wind-bands')).toContainText('0.80');
      await expect(page.getByTestId('al-nav-wind')).toContainText('V 25');

      await alSection(page, 'snow');
      await page.getByTestId('al-enable-snow').check();
      await page.getByTestId('nec-hail-altitude').fill('2800');
      await expect(page.getByTestId('nec-hail-preview')).toContainText('1.00');

      await alSection(page, 'seismic');
      await page.getByTestId('al-enable-seismic').check();
      await expect(page.getByTestId('nec-seismic-missing')).toBeVisible();
      await page.getByTestId('nec-zone').selectOption('V');
      await page.getByTestId('nec-region').selectOption('sierra');
      await page.getByTestId('nec-soil').selectOption('D');
      await expect(page.getByTestId('nec-seismic-preview')).toContainText('1.190');
      await expect(page.getByTestId('al-nav-seismic')).toContainText('Z 0.4');

      await page.getByTestId('al-preview-btn').click();
      await expect(page.getByTestId('al-apply')).toBeEnabled({ timeout: 45_000 });
      await expect(page.getByTestId('al-preview')).toContainText('NEC-SE');
      await expect(page.getByTestId('al-preview')).not.toContainText(/CIRSOC|INPRES/);
      await page.getByTestId('al-apply').click();
      await expect(page.getByTestId('al-apply')).toHaveCount(0, { timeout: 45_000 });

      const names = await page.evaluate(() => window.__stabileo.loadCaseNames());
      expect(names).toContain('Wind +X (NEC-SE-CG)');
      expect(names.some((n) => /^Hail/.test(n))).toBe(true);
      expect(names.filter((n) => /^(Seismic|Earthquake)/.test(n))).toHaveLength(4);
      const combos = await page.evaluate(() => (JSON.parse(window.__stabileo.serializeProject()).snapshot.combinations as { name: string }[]).map((c) => c.name));
      expect(combos.some((n) => n.startsWith('1.2 D + 1.0 E')), 'NEC-SE-CG combination 5').toBe(true);
      expect(combos.some((n) => n.startsWith('0.9 D + 1.0 E')), 'NEC-SE-CG combination 7').toBe(true);
    });
  });
}
