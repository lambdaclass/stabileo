import type { Page, Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures';

/*
 * DWG files in the Modeler's CAD wizard and in PRO templates, read by the real LibreDWG binary in
 * its worker. The reference drawings are original synthetic plans (src/lib/cad/__tests__/fixtures/reference).
 */
const REF = (f: string) => new URL(`../src/lib/cad/__tests__/fixtures/reference/${f}`, import.meta.url).pathname;
const DECODER = /libredwg-web.*\.wasm/;

test.use({ viewport: { width: 1440, height: 900 } });

const decoderRequests = (page: Page) => { const seen: string[] = []; page.on('request', (r) => { if (DECODER.test(r.url())) seen.push(r.url()); }); return seen; };
type Saved = { snapshot: { underlays?: Array<{ name: string; segments: number[]; unit?: string; layers?: string[]; source?: string }> } };
const saved = async (page: Page) => JSON.parse(await page.evaluate(() => window.__stabileo.serializeProject())) as Saved;

/** Holds every request for the decoder until `release` is called. */
async function holdDecoder(page: Page) {
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  await page.route(DECODER, async (route: Route) => { await gate; await route.continue(); });
  return { release: () => { release(); } };
}

test.describe('DWG in the Modeler and in templates', { tag: '@smoke' }, () => {
  test('the CAD wizard opens a whole plan drawn inside one block of a DWG, reads its walls and columns, and applies it as one undo step', async ({ pro: page }) => {
    const decoder = decoderRequests(page);
    await page.evaluate(() => window.dispatchEvent(new Event('stabileo-import-dxf')));
    await page.getByTestId('cad-file').setInputFiles(REF('house-in-block-AC1032.dwg'));
    await expect(page.getByTestId('cad-origin')).toContainText('2018');
    await expect(page.getByTestId('cad-origin')).toContainText('AC1032');
    await expect(page.getByTestId('cad-drawn-through'), 'a plan in one block says how much it draws').toBeVisible();
    await page.screenshot({ path: test.info().outputPath('dwg-wizard-step1.png') });
    await page.getByTestId('cad-next').click();
    await expect(page.locator('.layer-table')).toContainText('A-MUROS');
    await page.getByTestId('cad-next').click();
    await page.getByTestId('cad-generate').click();
    const before = await page.evaluate(() => window.__stabileo.undoCount());
    await page.getByTestId('cad-apply').click();
    const census = await page.evaluate(() => window.__stabileo.modelCensus());
    expect(census.nodes).toBeGreaterThan(8);
    expect(census.elements).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.__stabileo.undoCount())).toBe(before + 1);
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => page.evaluate(() => window.__stabileo.modelCensus().nodes)).toBe(0);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect.poll(() => page.evaluate(() => window.__stabileo.modelCensus().nodes)).toBe(census.nodes);

    await page.evaluate(() => window.dispatchEvent(new Event('stabileo-import-dxf')));
    await page.getByTestId('cad-file').setInputFiles(REF('house-AC1018.dwg'));
    await expect(page.getByTestId('cad-origin')).toContainText('2004');
    expect(decoder, 'the decoder binary is fetched once a page, not once a file').toHaveLength(1);
  });

  test('a DWG that cannot be read leaves the one open as it was, and only the latest of two files picked in a row counts', async ({ pro: page }) => {
    await page.evaluate(() => window.dispatchEvent(new Event('stabileo-import-dxf')));
    await page.getByTestId('cad-file').setInputFiles(REF('house-AC1032.dwg'));
    await expect(page.getByTestId('cad-origin')).toContainText('2018');
    const cut = readFileSync(REF('house-AC1018.dwg')).subarray(0, 1500);
    await page.getByTestId('cad-file').setInputFiles({ name: 'cortado.dwg', mimeType: 'application/octet-stream', buffer: cut });
    await expect(page.getByTestId('cad-load-notice')).toContainText('cortado.dwg');
    await expect(page.getByTestId('cad-origin'), 'the drawing already open stays').toContainText('2018');

    const held = await holdDecoder(page);
    await page.getByTestId('cad-file').setInputFiles(REF('house-AC1015.dwg'));
    await expect(page.getByTestId('cad-reading')).toContainText('house-AC1015.dwg');
    await page.getByTestId('cad-file').setInputFiles(REF('house-AC1024.dwg'));
    held.release();
    await expect(page.getByTestId('cad-origin')).toContainText('2010');
    await expect(page.locator('.file-name')).toHaveText('house-AC1024.dwg');
  });

  test('reading a DWG can be cancelled while the decoder loads: nothing is opened and no error is left', async ({ pro: page }) => {
    await page.evaluate(() => window.dispatchEvent(new Event('stabileo-import-dxf')));
    const held = await holdDecoder(page);
    await page.getByTestId('cad-file').setInputFiles(REF('house-AC1032.dwg'));
    await expect(page.getByTestId('cad-reading')).toBeVisible();
    await page.getByTestId('cad-read-cancel').click();
    await expect(page.getByTestId('cad-reading')).toBeHidden();
    const fetched = page.waitForResponse(DECODER);
    held.release();
    await fetched;
    await page.waitForTimeout(500);
    await expect(page.getByTestId('cad-origin')).toBeHidden();
    await expect(page.locator('.dialog .error')).toHaveCount(0);
    await page.getByTestId('cad-file').setInputFiles(REF('house-AC1032.dwg'));
    await expect(page.getByTestId('cad-origin')).toContainText('2018');
  });

  test('a decoder that cannot be loaded is said in words, and the next DWG loads it again', async ({ pro: page }) => {
    await page.evaluate(() => window.dispatchEvent(new Event('stabileo-import-dxf')));
    await page.route(DECODER, (route) => route.fulfill({ status: 200, contentType: 'application/wasm', body: 'not a module' }));
    await page.getByTestId('cad-file').setInputFiles(REF('house-AC1032.dwg'));
    await expect(page.locator('.dialog .error')).toContainText('DWG');
    await page.unroute(DECODER);
    await page.getByTestId('cad-file').setInputFiles(REF('house-AC1032.dwg'));
    await expect(page.getByTestId('cad-origin')).toContainText('2018');
  });

  test('a template from a DWG whose header lies about its unit shows the discrepancy, lays in metres, and is replaced by another DWG at the same place', async ({ pro: page }) => {
    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-cmd-grid').click();
    await page.getByTestId('underlay-file').setInputFiles(REF('house-lying-mm-AC1018.dwg'));
    await expect(page.getByTestId('underlay-unit-mismatch')).toBeVisible();
    await expect(page.getByTestId('underlay-unit')).toHaveValue('m');
    await page.getByTestId('underlay-lay').click();
    let u = (await saved(page)).snapshot.underlays!;
    expect(u).toHaveLength(1);
    expect(u[0]!.unit).toBe('m');
    expect(u[0]!.layers).toContain('A-MUROS');
    expect(u[0]!.layers).not.toContain('A-OCULTA');
    const xs = u[0]!.segments.filter((_, i) => i % 2 === 0);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(9.9);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(30);

    const before = u[0]!.segments.length;
    await page.getByTestId(`underlay-open-${u[0]!.name}`).click();
    await page.getByTestId(`underlay-replace-${u[0]!.name}`).setInputFiles(REF('house-mm-AC1018.dwg'));
    await expect(page.getByText(/\(mm\)/).first(), 'the new file\'s size points at its unit').toBeVisible();
    u = (await saved(page)).snapshot.underlays!;
    expect(u[0]!.unit, 'a replaced template keeps the unit it was laid in').toBe('m');
    expect(u[0]!.segments.length, 'a file with nothing in the template\'s area leaves the drawing as it was').toBe(before);
    await page.getByTestId(`underlay-replace-${u[0]!.name}`).setInputFiles(REF('house-AC1032.dwg'));
    await expect(page.getByText(/same level and placement/).first()).toBeVisible();
    u = (await saved(page)).snapshot.underlays!;
    expect(u[0]!.source).toBe('house-AC1032.dwg');
  });
});
