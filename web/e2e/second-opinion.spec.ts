/**
 * The second opinion: a model that came from SAP2000, the results SAP2000 gave for it, and the
 * comparison on screen. The reading and the comparison themselves are covered in
 * `lib/interop/__tests__/second-opinion.test.ts`; this checks what only the browser has: the entry
 * on the ribbon, the file input, the summary and the list, and the way back to the model.
 */

import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, expect } from './fixtures';
import { pressLink } from './interop-links';

const E = 210e6, I33 = 1e-4, H = 3, P = 10;

const S2K = `TABLE:  "PROGRAM CONTROL"
   ProgramName=SAP2000   Version=25.0.0   CurrUnits="KN, m, C"
TABLE:  "MATERIAL PROPERTIES 01 - GENERAL"
   Material=STEEL   Type=Steel
TABLE:  "MATERIAL PROPERTIES 02 - BASIC MECHANICAL PROPERTIES"
   Material=STEEL   UnitWeight=0   E1=${E}   U12=0.3
TABLE:  "FRAME SECTION PROPERTIES 01 - GENERAL"
   SectionName=COL   Material=STEEL   Shape=General   t3=0.3   t2=0.2   Area=0.01   TorsConst=2E-06   I33=${I33}   I22=4E-05   AS2=0   AS3=0
TABLE:  "JOINT COORDINATES"
   Joint=1   CoordSys=GLOBAL   CoordType=Cartesian   GlobalX=0   GlobalY=0   GlobalZ=0
   Joint=2   CoordSys=GLOBAL   CoordType=Cartesian   GlobalX=0   GlobalY=0   GlobalZ=${H}
TABLE:  "CONNECTIVITY - FRAME"
   Frame=C1   JointI=1   JointJ=2
TABLE:  "FRAME SECTION ASSIGNMENTS"
   Frame=C1   AnalSect=COL   MatProp=Default
TABLE:  "JOINT RESTRAINT ASSIGNMENTS"
   Joint=1   U1=Yes   U2=Yes   U3=Yes   R1=Yes   R2=Yes   R3=Yes
TABLE:  "LOAD PATTERN DEFINITIONS"
   LoadPat=LAT   DesignType=Other   SelfWtMult=0
TABLE:  "JOINT LOADS - FORCE"
   Joint=2   LoadPat=LAT   CoordSys=GLOBAL   F1=${P}   F2=0   F3=0   M1=0   M2=0   M3=0
END TABLE DATA
`;

const pad = (v: string | number) => (typeof v === 'number' ? v.toPrecision(9) : v).padStart(16);
const row = (...v: Array<string | number>) => v.map(pad).join('');
const RESULTS = [
  'SAP2000 v25.0.0    12/22/26 10:00:00', '',
  'Table:  Joint Displacements', '',
  row('Joint', 'OutputCase', 'CaseType', 'U1', 'U2', 'U3', 'R1', 'R2', 'R3'), row('', '', '', 'm', 'm', 'm', 'Radians', 'Radians', 'Radians'), '',
  row('2', 'LAT', 'LinStatic', (P * H ** 3) / (3 * E * I33), 0, 0, 0, (P * H * H) / (2 * E * I33), 0), '', '',
  'Table:  Joint Reactions', '',
  row('Joint', 'OutputCase', 'CaseType', 'F1', 'F2', 'F3', 'M1', 'M2', 'M3'), row('', '', '', 'KN', 'KN', 'KN', 'KN-m', 'KN-m', 'KN-m'), '',
  row('1', 'LAT', 'LinStatic', -P, 0, 0, 0, -P * H, 0), '', '',
  'Table:  Element Forces - Frames', '',
  row('Frame', 'Station', 'OutputCase', 'CaseType', 'P', 'V2', 'V3', 'T', 'M2', 'M3'), row('', 'm', '', '', 'KN', 'KN', 'KN', 'KN-m', 'KN-m', 'KN-m'), '',
  ...[0, 1.5, 3].map((x) => row('C1', x, 'LAT', 'LinStatic', 0, P, 0, 0, 0, P * (H - x))), '',
].join('\r\n');

test.describe('@smoke second opinion', () => {
  test('a SAP2000 model and its results: every family agrees, and a row leads back to the member', async ({ pro: page }) => {
    test.setTimeout(120_000);
    const dir = mkdtempSync(join(tmpdir(), 'stabileo-so-'));
    const model = join(dir, 'column.s2k'), results = join(dir, 'Results.txt');
    writeFileSync(model, S2K);
    writeFileSync(results, RESULTS);

    await page.getByTestId('pr-project').click();
    await pressLink(page, 'pp-second-opinion');
    await expect(page.getByTestId('so-no-model')).toBeVisible();
    await page.getByTestId('so-close').click();

    await pressLink(page, 'pp-interop-import');
    await page.getByTestId('interop-format-sap2000').click();
    await page.getByTestId('interop-file').setInputFiles(model);
    await page.getByTestId('interop-open').click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.modelCensus()), { timeout: 30_000 }).toMatchObject({ nodes: 2, elements: 1 });

    await pressLink(page, 'pp-second-opinion');
    await expect(page.getByTestId('so-model')).toContainText('column.s2k');
    await page.getByTestId('so-file-input').setInputFiles(results);
    await expect(page.getByTestId('so-summary')).toBeVisible({ timeout: 30_000 });
    for (const family of ['reactions', 'displacements', 'forces']) await expect(page.getByTestId(`so-card-${family}`)).toHaveClass(/v-agree/);
    await expect(page.getByTestId('so-card-periods')).toHaveClass(/v-none/);
    await expect(page.getByTestId('so-row').first()).toBeVisible();
    if (process.env.SO_SHOT) await page.screenshot({ path: process.env.SO_SHOT, fullPage: true });

    await page.getByTestId('so-family-filter').selectOption('forces');
    await page.getByTestId('so-select').first().click();
    await expect(page.getByTestId('second-opinion-workspace')).toBeHidden();
    expect(await page.evaluate(() => window.__stabileo.selection())).not.toEqual([]);
  });
});
