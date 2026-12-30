/**
 * A new project starts from the codes of the country the user works in (`stabileo-country`,
 * else the regional variant or the browser), and keeps what the user changes.
 */
import { test, expect, designPlace } from './fixtures';

type Page = import('@playwright/test').Page;

async function openRegulations(page: Page) {
  await designPlace(page, 'designData');
  await expect(page.getByTestId('project-regulations')).toBeVisible();
}

const picked = (page: Page, role: string) => page.getByTestId(`role-select-${role}`);

test.describe('@smoke project codes by country', () => {
  test.describe('Argentina', () => {
    test.use({ appCountry: 'AR' });
    test('every topic starts on CIRSOC or INPRES-CIRSOC, the seismic code waiting for its zone', async ({ pro: page }) => {
      await openRegulations(page);
      const expected: Record<string, string> = {
        basis: 'cirsoc101-2025-basis', loads: 'cirsoc101-2025-loads', wind: 'cirsoc102-2025', snow: 'cirsoc104-2005',
        seismic: 'inpres103-2018', thermal: 'cirsoc101-2025-thermal', concrete: 'cirsoc', steel: 'cirsoc301-2018',
        masonry: 'inpres103-iii-2018', timber: 'cirsoc601-2016',
      };
      for (const [role, id] of Object.entries(expected)) await expect(picked(page, role), role).toHaveValue(id);
      await expect(page.getByTestId('role-attention-seismic')).toHaveCount(0);
      await page.getByTestId('role-info-seismic').locator('summary').click();
      await expect(page.getByTestId('role-info-seismic')).toContainText('Settings still required');
    });
  });

  test.describe('the United States', () => {
    test.use({ appCountry: 'US' });
    test('ASCE 7-22, ACI 318 and AISC 360; the thermal topic says its family has no code for it', async ({ pro: page }) => {
      await openRegulations(page);
      for (const [role, id] of Object.entries({ basis: 'asce7-22-basis', wind: 'asce7-22-wind', seismic: 'asce7-22-seismic', concrete: 'aci-aisc', steel: 'aisc360-22' })) {
        await expect(picked(page, role), role).toHaveValue(id);
      }
      await expect(picked(page, 'thermal')).toHaveValue('');
      await expect(picked(page, 'thermal').locator('option[value=""]')).toHaveText(/not covered by this family/);
    });

    test('a code the user picks stays with the project when it is saved and opened again', async ({ pro: page }) => {
      await openRegulations(page);
      await picked(page, 'concrete').selectOption('eurocode');
      await expect(picked(page, 'concrete')).toHaveValue('eurocode');
      expect(await page.evaluate(() => window.__stabileoActions.loadProject(JSON.parse(window.__stabileo.serializeProject())))).toBe(true);
      await openRegulations(page);
      await expect(picked(page, 'concrete')).toHaveValue('eurocode');
      await expect(picked(page, 'basis')).toHaveValue('asce7-22-basis');
    });
  });

  test.describe('Colombia', () => {
    test.use({ appCountry: 'CO' });
    test('the NSR-10 for the loads, the earthquake, concrete and steel', async ({ pro: page }) => {
      await openRegulations(page);
      for (const [role, id] of Object.entries({ basis: 'nsr10-basis', loads: 'nsr10-loads', wind: 'nsr10-wind', snow: 'nsr10-hail', seismic: 'nsr10-seismic', concrete: 'nsr10-c-2010', steel: 'nsr10-f2' })) {
        await expect(picked(page, role), role).toHaveValue(id);
      }
    });
  });

  test.describe('Peru', () => {
    test.use({ appCountry: 'PE' });
    test('the RNE for the loads and the earthquake, E.060 to combine and for concrete, E.090 for steel', async ({ pro: page }) => {
      await openRegulations(page);
      for (const [role, id] of Object.entries({ basis: 'e060-basis', loads: 'e020-loads', wind: 'e020-wind', snow: 'e020-snow', seismic: 'e030-seismic', concrete: 'e060-2009', steel: 'e090-2006' })) {
        await expect(picked(page, role), role).toHaveValue(id);
      }
    });
  });

  test.describe('Türkiye', () => {
    test.use({ appCountry: 'TR' });
    test('TS 498 and TBDY 2018 for the actions, TS 500 for concrete and ÇYTHYE for steel', async ({ pro: page }) => {
      await openRegulations(page);
      for (const [role, id] of Object.entries({ loads: 'ts498-1997-loads', seismic: 'tbdy2018', concrete: 'ts500-2000', steel: 'cythye-2018' })) {
        await expect(picked(page, role), role).toHaveValue(id);
      }
    });
  });

  test.describe('Mexico', () => {
    test.use({ appCountry: 'MX' });
    test('the NTC of Mexico City for the loads, the earthquake, concrete and steel', async ({ pro: page }) => {
      await openRegulations(page);
      for (const [role, id] of Object.entries({ basis: 'ntc23-basis', loads: 'ntc23-loads', wind: 'ntc23-wind', snow: 'ntc23-hail', seismic: 'ntc23-seismic', concrete: 'ntc-concreto-2023', steel: 'ntc-acero-2023' })) {
        await expect(picked(page, role), role).toHaveValue(id);
      }
    });
  });

  test.describe('Bangladesh', () => {
    test.use({ appCountry: 'BD' });
    test('the BNBC 2020 for the loads, wind, earthquake, combinations, concrete and steel', async ({ pro: page }) => {
      await openRegulations(page);
      for (const [role, id] of Object.entries({ basis: 'bnbc2020-basis', loads: 'bnbc2020-loads', wind: 'bnbc2020-wind', seismic: 'bnbc2020-seismic', concrete: 'bnbc2020-concrete', steel: 'bnbc2020-steel' })) {
        await expect(picked(page, role), role).toHaveValue(id);
      }
    });
  });

  test.describe('Chile', () => {
    test.use({ appCountry: 'CL' });
    test('the NCh for the loads, wind, snow, earthquake and combinations, the DS 60 for concrete, NCh 427/1 for steel', async ({ pro: page }) => {
      await openRegulations(page);
      for (const [role, id] of Object.entries({ basis: 'nch3171-basis', loads: 'nch1537-loads', wind: 'nch432-wind', snow: 'nch431-snow', seismic: 'nch433-seismic', concrete: 'ds60-2011', steel: 'nch427-2016' })) {
        await expect(picked(page, role), role).toHaveValue(id);
      }
    });
  });

  test.describe('Vietnam', () => {
    test.use({ appCountry: 'VN' });
    test('TCVN 2737 for the loads, wind and combinations, TCVN 9386-1 for the earthquake and TCVN 5574 for concrete', async ({ pro: page }) => {
      await openRegulations(page);
      for (const [role, id] of Object.entries({ basis: 'tcvn2737-basis', loads: 'tcvn2737-loads', wind: 'tcvn2737-wind', seismic: 'tcvn9386-seismic', concrete: 'tcvn5574-2018' })) {
        await expect(picked(page, role), role).toHaveValue(id);
      }
    });
  });
  test.describe('Bolivia', () => {
    test.use({ appCountry: 'BO' });
    test('the NB for the loads, wind and combinations and the NBDS for the earthquake, ACI 318 and AISC 360 for design', async ({ pro: page }) => {
      await openRegulations(page);
      for (const [role, id] of Object.entries({ basis: 'nb1225002-basis', loads: 'nb1225002-loads', wind: 'nb1225003-wind', seismic: 'nbds2023-seismic', concrete: 'aci-aisc', steel: 'aisc360-22' })) {
        await expect(picked(page, role), role).toHaveValue(id);
      }
    });
  });

  test.describe('Pakistan', () => {
    test.use({ appCountry: 'PK' });
    test('the BCP 2021 for the loads, wind, earthquake and combinations, ACI 318 and AISC 360 for design', async ({ pro: page }) => {
      await openRegulations(page);
      for (const [role, id] of Object.entries({ basis: 'bcp2021-basis', loads: 'bcp2021-loads', wind: 'bcp2021-wind', seismic: 'bcp2021-seismic', concrete: 'aci-aisc', steel: 'aisc360-22' })) {
        await expect(picked(page, role), role).toHaveValue(id);
      }
    });
  });

  test.describe('Indonesia', () => {
    test.use({ appCountry: 'ID' });
    test('SNI 1727 for the loads and wind, SNI 1726 for the earthquake and combinations, SNI 2847 for concrete and SNI 1729 for steel', async ({ pro: page }) => {
      await openRegulations(page);
      for (const [role, id] of Object.entries({ basis: 'sni1726-basis', loads: 'sni1727-loads', wind: 'sni1727-wind', seismic: 'sni1726-seismic', concrete: 'sni2847-2019', steel: 'sni1729-2020' })) {
        await expect(picked(page, role), role).toHaveValue(id);
      }
    });
  });

  test.describe('Spain', () => {
    test.use({ appCountry: 'ES' });
    test('the Eurocodes for the loads and the Código Estructural for concrete and steel', async ({ pro: page }) => {
      await openRegulations(page);
      for (const [role, id] of Object.entries({ basis: 'en1990', loads: 'en1991-1-1', wind: 'en1991-1-4', snow: 'en1991-1-3', seismic: 'en1998-1', concrete: 'ce2021-concrete', steel: 'ce2021-steel' })) {
        await expect(picked(page, role), role).toHaveValue(id);
      }
    });
  });

  test.describe('Italy', () => {
    test.use({ appCountry: 'IT' });
    test('the Eurocodes for the loads and the NTC 2018 for concrete and steel', async ({ pro: page }) => {
      await openRegulations(page);
      for (const [role, id] of Object.entries({ basis: 'en1990', loads: 'en1991-1-1', wind: 'en1991-1-4', snow: 'en1991-1-3', seismic: 'en1998-1', concrete: 'ntc2018-concrete', steel: 'ntc2018-steel' })) {
        await expect(picked(page, role), role).toHaveValue(id);
      }
    });
  });

  test.describe('a CEN member', () => {
    test.use({ appCountry: 'DE' });
    test('the Eurocodes', async ({ pro: page }) => {
      await openRegulations(page);
      for (const [role, id] of Object.entries({ basis: 'en1990', loads: 'en1991-1-1', wind: 'en1991-1-4', snow: 'en1991-1-3', seismic: 'en1998-1', concrete: 'eurocode', steel: 'eurocode3' })) {
        await expect(picked(page, role), role).toHaveValue(id);
      }
    });
  });
});
