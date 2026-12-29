/** Axial force in colours: tension red and compression blue, swapped from Settings for those who draw it the other way. */
import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 800 } });

async function hueAt(page: Page, p: { x: number; y: number }): Promise<'red' | 'blue' | 'none'> {
  const r = 6;
  const png = await page.screenshot({ clip: { x: Math.round(p.x) - r, y: Math.round(p.y) - r, width: 2 * r + 1, height: 2 * r + 1 } });
  const counts = await page.evaluate(async (b64) => {
    const img = await new Promise<HTMLImageElement>((res) => { const i = new Image(); i.onload = () => res(i); i.src = `data:image/png;base64,${b64}`; });
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    const cx = cv.getContext('2d')!; cx.drawImage(img, 0, 0);
    const d = cx.getImageData(0, 0, img.width, img.height).data;
    let red = 0, blue = 0;
    for (let k = 0; k < d.length; k += 4) {
      if (d[k] > d[k + 1] + 60 && d[k] > d[k + 2] + 60) red++;
      else if (d[k + 2] > d[k] + 60 && d[k + 2] > d[k + 1] + 20) blue++;
    }
    return { red, blue };
  }, png.toString('base64'));
  return counts.red > counts.blue && counts.red > 0 ? 'red' : counts.blue > 0 ? 'blue' : 'none';
}

test('@smoke the axial colours swap from Settings, on the model and in its legend', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 45_000 });
  await page.evaluate(async () => {
    await window.__stabileoActions.loadExample('3d-space-truss');
    await window.__stabileoActions.solve();
  });
  await page.getByTestId('rb-cmd-axial').click();
  await page.getByTestId('shown-as-colour').click();
  await expect.poll(() => page.evaluate(() => window.__stabileo.diagramType())).toBe('axialColor');
  const swatches = page.locator('.diagram-legend .legend-color');
  const colours = () => swatches.evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundColor));
  await expect.poll(colours).toEqual(['rgb(229, 72, 42)', 'rgb(44, 108, 180)']);

  const forces = (await page.evaluate(() => window.__stabileo.memberAxialForces3D()))!;
  const pure = forces.filter((f) => Math.sign(f.nStart) === Math.sign(f.nEnd) && Math.min(Math.abs(f.nStart), Math.abs(f.nEnd)) > 1e-3);
  const clearPoint = (ids: number[]) => page.evaluate(({ ids, all }) => {
    const s = window.__stabileo;
    const seg = (id: number) => { const e = s.elementEnds(id)!; return [s.nodeScreenPos(e.i)!, s.nodeScreenPos(e.j)!] as const; };
    const segs = all.map((id) => ({ id, ends: seg(id) }));
    const dist = (p: { x: number; y: number }, [a, b]: readonly [{ x: number; y: number }, { x: number; y: number }]) => {
      const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
      const k = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
      return Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy);
    };
    for (const id of ids) {
      const [a, b] = seg(id);
      for (const k of [0.5, 0.4, 0.6, 0.3, 0.7, 0.25, 0.75]) {
        const p = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
        if (segs.every((o) => o.id === id || dist(p, o.ends) > 10)) return { id, p };
      }
    }
    return null;
  }, { ids, all: forces.map((f) => f.id) });
  const tension = await clearPoint(pure.filter((f) => f.nStart > 0).sort((a, b) => b.nStart - a.nStart).map((f) => f.id));
  const compression = await clearPoint(pure.filter((f) => f.nStart < 0).sort((a, b) => a.nStart - b.nStart).map((f) => f.id));
  expect(tension, 'a member in tension, clear of the others on screen').not.toBeNull();
  expect(compression, 'and one in compression').not.toBeNull();
  const tensionAt = tension!.p;
  const compressionAt = compression!.p;

  await expect.poll(() => hueAt(page, tensionAt), `member ${tension!.id} in tension`).toBe('red');
  await expect.poll(() => hueAt(page, compressionAt), `member ${compression!.id} in compression`).toBe('blue');

  await page.getByTestId('rb-settings').click();
  await page.getByTestId('cfg-axial-swapped').check();
  await expect.poll(colours).toEqual(['rgb(44, 108, 180)', 'rgb(229, 72, 42)']);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('stabileo-axial-swapped'))).toBe('1');
  await page.keyboard.press('Escape');
  await expect.poll(() => hueAt(page, tensionAt), `member ${tension!.id} in tension, swapped`).toBe('blue');
  await expect.poll(() => hueAt(page, compressionAt), `member ${compression!.id} in compression, swapped`).toBe('red');
});
