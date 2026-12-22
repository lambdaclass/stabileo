/**
 * A STAAD.Pro file opens as a model, and the model goes back out as one.
 *
 * The reading rules and the axes are covered in `lib/interop/__tests__`. This checks what only the
 * browser has: the file input, the report the engineer reads before anything is replaced, the
 * model that lands, and the file that downloads.
 */

import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, expect } from './fixtures';

const STD = `STAAD SPACE
UNIT METER KN
JOINT COORDINATES
1 0 0 0; 2 0 4 0; 3 6 4 0; 4 6 0 0
MEMBER INCIDENCES
1 1 2; 2 2 3; 3 4 3
MEMBER PROPERTY EUROPEAN
1 3 TABLE ST HE200B
2 TABLE ST IPE300
CONSTANTS
MATERIAL STEEL ALL
SUPPORTS
1 4 FIXED
LOAD 1 LOADTYPE Dead TITLE DEAD
SELFWEIGHT Y -1
MEMBER LOAD
2 UNI GY -10
LOAD 2 LOADTYPE Live TITLE LIVE
MEMBER LOAD
2 UNI GY -5
LOAD COMB 3 ULS
1 1.2 2 1.6
FLOOR LOAD
PERFORM ANALYSIS
FINISH
`;

const S2K = `File C:\\models\\portal.s2k was saved on m/d/yy at h:mm:ss
 
TABLE:  "PROGRAM CONTROL"
   ProgramName=SAP2000   Version=24.0.0   CurrUnits="KN, m, C"
TABLE:  "MATERIAL PROPERTIES 01 - GENERAL"
   Material=S355   Type=Steel   SymType=Isotropic
TABLE:  "MATERIAL PROPERTIES 02 - BASIC MECHANICAL PROPERTIES"
   Material=S355   UnitWeight=78.5   E1=210000000   U12=0.3   A1=1.2E-05
TABLE:  "FRAME SECTION PROPERTIES 01 - GENERAL"
   SectionName=HEB200   Material=S355   Shape="I/Wide Flange"   t3=0.2   t2=0.2   tf=0.015   tw=0.009
   SectionName=IPE300   Material=S355   Shape="I/Wide Flange"   t3=0.3   t2=0.15   tf=0.0107   tw=0.0071
TABLE:  "JOINT COORDINATES"
   Joint=1   CoordSys=GLOBAL   CoordType=Cartesian   GlobalX=0   GlobalY=0   GlobalZ=0
   Joint=2   CoordSys=GLOBAL   CoordType=Cartesian   GlobalX=0   GlobalY=0   GlobalZ=4
   Joint=3   CoordSys=GLOBAL   CoordType=Cartesian   GlobalX=6   GlobalY=0   GlobalZ=4
   Joint=4   CoordSys=GLOBAL   CoordType=Cartesian   GlobalX=6   GlobalY=0   GlobalZ=0
TABLE:  "CONNECTIVITY - FRAME"
   Frame=C1   JointI=1   JointJ=2
   Frame=B1   JointI=2   JointJ=3
   Frame=C2   JointI=4   JointJ=3
TABLE:  "FRAME SECTION ASSIGNMENTS"
   Frame=C1   AnalSect=HEB200   MatProp=Default
   Frame=B1   AnalSect=IPE300   MatProp=Default
   Frame=C2   AnalSect=HEB200   MatProp=Default
TABLE:  "JOINT RESTRAINT ASSIGNMENTS"
   Joint=1   U1=Yes   U2=Yes   U3=Yes   R1=Yes   R2=Yes   R3=Yes
   Joint=4   U1=Yes   U2=Yes   U3=Yes   R1=Yes   R2=Yes   R3=Yes
TABLE:  "LOAD PATTERN DEFINITIONS"
   LoadPat=DEAD   DesignType=Dead   SelfWtMult=1
   LoadPat=LIVE   DesignType=Live   SelfWtMult=0
TABLE:  "FRAME LOADS - DISTRIBUTED"
   Frame=B1   LoadPat=LIVE   CoordSys=GLOBAL   Type=Force   Dir=Gravity   DistType=RelDist   RelDistA=0   RelDistB=1   FOverLA=5   FOverLB=5
TABLE:  "COMBINATION DEFINITIONS"
   ComboName=ULS   ComboType="Linear Add"   CaseType="Linear Static"   CaseName=DEAD   ScaleFactor=1.2
   ComboName=ULS   CaseType="Linear Static"   CaseName=LIVE   ScaleFactor=1.6
END TABLE DATA
`;

test.describe('@smoke SAP2000 and ETABS in and out', () => {
  test('an .s2k file opens, goes out as .e2k and .s2k, and the .e2k opens as the same frame', async ({ pro: page }) => {
    test.setTimeout(120_000);
    const dir = mkdtempSync(join(tmpdir(), 'stabileo-csi-'));
    const path = join(dir, 'portal.s2k');
    writeFileSync(path, S2K);

    await page.getByTestId('pr-project').click();
    await page.getByTestId('pp-interop-import').click();
    await page.getByTestId('interop-format-sap2000').click();
    await page.getByTestId('interop-file').setInputFiles(path);
    await expect(page.getByTestId('interop-counts')).toContainText('4');
    await page.getByTestId('interop-open').click();
    await expect
      .poll(() => page.evaluate(() => window.__stabileo.modelCensus()), { timeout: 30_000 })
      .toMatchObject({ nodes: 4, elements: 3, supports: 2, loadCases: 2, combinations: 1 });
    expect(await page.evaluate(() => window.__stabileo.sectionNames().sort())).toEqual(['HEB 200', 'IPE 300']);

    await page.getByTestId('pp-interop-export').click();
    const e2kDownload = page.waitForEvent('download');
    await page.getByTestId('interop-export-etabs').click();
    const e2k = await e2kDownload;
    expect(e2k.suggestedFilename()).toMatch(/\.e2k$/);
    const e2kPath = join(dir, 'portal.e2k');
    await e2k.saveAs(e2kPath);
    const text = readFileSync(e2kPath, 'utf8');
    expect(text).toContain('$ STORIES - IN SEQUENCE FROM TOP');
    expect(text).toMatch(/LINE\s+"\S+"\s+COLUMN/);
    await page.keyboard.press('Escape');

    await page.getByTestId('pp-interop-export').click();
    const s2kDownload = page.waitForEvent('download');
    await page.getByTestId('interop-export-sap2000').click();
    const s2k = await s2kDownload;
    expect(s2k.suggestedFilename()).toMatch(/\.s2k$/);
    expect(readFileSync((await s2k.path())!, 'utf8')).toContain('TABLE:  "CONNECTIVITY - FRAME"');
    await page.keyboard.press('Escape');

    await page.getByTestId('pp-interop-import').click();
    await page.getByTestId('interop-format-etabs').click();
    await page.getByTestId('interop-file').setInputFiles(e2kPath);
    await expect(page.getByTestId('interop-open')).toBeEnabled();
    await page.getByTestId('interop-open').click();
    await expect
      .poll(() => page.evaluate(() => window.__stabileo.modelCensus()), { timeout: 30_000 })
      .toMatchObject({ nodes: 4, elements: 3, supports: 2, loadCases: 2, combinations: 1 });
    expect(await page.evaluate(() => window.__stabileo.sectionNames().sort())).toEqual(['HEB 200', 'IPE 300']);
  });
});

test.describe('@smoke STAAD.Pro, SAF and IFC in and out', () => {
  test('a .std file is read, reported, opened and written back', async ({ pro: page }) => {
    test.setTimeout(120_000);
    const path = join(mkdtempSync(join(tmpdir(), 'stabileo-std-')), 'portal.std');
    writeFileSync(path, STD);

    await page.getByTestId('pr-project').click();
    await page.getByTestId('pp-interop-import').click();
    await expect(page.getByTestId('interop-dialog')).toBeVisible();
    await page.getByTestId('interop-file').setInputFiles(path);
    await expect(page.getByTestId('interop-counts')).toContainText('4');
    await expect(page.getByTestId('interop-open')).toBeEnabled();
    await page.getByTestId('interop-open').click();

    await expect
      .poll(() => page.evaluate(() => window.__stabileo.modelCensus()), { timeout: 30_000 })
      .toMatchObject({ nodes: 4, elements: 3, supports: 2, loadCases: 2, combinations: 1 });
    expect(await page.evaluate(() => window.__stabileo.sectionNames().sort())).toEqual(['HEB 200', 'IPE 300']);

    await page.getByTestId('pp-interop-export').click();
    const download = page.waitForEvent('download');
    await page.getByTestId('interop-export-staad').click();
    const file = await download;
    const text = readFileSync((await file.path())!, 'utf8');
    expect(file.suggestedFilename()).toMatch(/\.std$/);
    expect(text).toContain('MEMBER INCIDENCES');
    expect(text).toContain('TABLE ST IPE300');
    expect(text).toContain('LOAD COMB');
    await page.keyboard.press('Escape');

    await page.getByTestId('pp-interop-export').click();
    const safDownload = page.waitForEvent('download');
    await page.getByTestId('interop-export-saf').click();
    const saf = await safDownload;
    expect(saf.suggestedFilename()).toMatch(/\.xlsx$/);
    const safPath = join(mkdtempSync(join(tmpdir(), 'stabileo-saf-')), 'portal.xlsx');
    await saf.saveAs(safPath);
    await page.keyboard.press('Escape');

    await page.getByTestId('pp-interop-import').click();
    await page.getByTestId('interop-format-saf').click();
    await page.getByTestId('interop-file').setInputFiles(safPath);
    await expect(page.getByTestId('interop-open')).toBeEnabled();
    await page.getByTestId('interop-open').click();
    await expect
      .poll(() => page.evaluate(() => window.__stabileo.modelCensus()), { timeout: 30_000 })
      .toMatchObject({ nodes: 4, elements: 3, supports: 2, combinations: 1 });
    expect(await page.evaluate(() => window.__stabileo.sectionNames().sort())).toEqual(['HEB 200', 'IPE 300']);

    await page.getByTestId('pp-interop-export').click();
    const ifcDownload = page.waitForEvent('download');
    await page.getByTestId('interop-export-ifc').click();
    const ifc = await ifcDownload;
    const ifcPath = join(mkdtempSync(join(tmpdir(), 'stabileo-ifc-')), 'portal.ifc');
    await ifc.saveAs(ifcPath);
    expect(readFileSync(ifcPath, 'utf8')).toContain('IFCSTRUCTURALANALYSISMODEL');
    await page.keyboard.press('Escape');

    await page.getByTestId('pp-interop-import').click();
    await page.getByTestId('interop-format-ifc').click();
    await page.getByTestId('interop-file').setInputFiles(ifcPath);
    await expect(page.getByTestId('interop-open')).toBeEnabled();
    await page.getByTestId('interop-open').click();
    await expect
      .poll(() => page.evaluate(() => window.__stabileo.modelCensus()), { timeout: 30_000 })
      .toMatchObject({ nodes: 4, elements: 3, supports: 2, combinations: 1 });
  });
});
