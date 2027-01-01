import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 800 } });

type Side = 'above' | 'below' | 'none';

async function openBeam(page: Page) {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 45_000 });
  await page.evaluate(async () => {
    await window.__stabileoActions.loadExample('simply-supported');
    await window.__stabileoActions.solve();
  });
}

/** The side of the beam holding the diagram's colour, `at` of the way along the first member. */
async function sideDrawn(page: Page, hue: 'red' | 'blue', at: number): Promise<Side> {
  const p = (await page.evaluate((k) => {
    const s = window.__stabileo, e = s.elementEnds(1)!, a = s.nodeScreenPos(e.i)!, b = s.nodeScreenPos(e.j)!;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  }, at))!;
  const count = async (dy: number) => {
    const png = await page.screenshot({ clip: { x: Math.round(p.x) - 6, y: Math.round(p.y) + dy, width: 13, height: 60 } });
    return page.evaluate(async ({ b64, hue }) => {
      const img = await new Promise<HTMLImageElement>((res) => { const i = new Image(); i.onload = () => res(i); i.src = `data:image/png;base64,${b64}`; });
      const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
      const cx = cv.getContext('2d')!; cx.drawImage(img, 0, 0);
      const d = cx.getImageData(0, 0, img.width, img.height).data;
      let n = 0;
      for (let k = 0; k < d.length; k += 4) {
        const [r, g, b] = [d[k]!, d[k + 1]!, d[k + 2]!];
        if (hue === 'red' ? r > g + 20 && r > b + 20 : b > r + 30 && b > g + 15) n++;
      }
      return n;
    }, { b64: png.toString('base64'), hue });
  };
  const above = await count(-66), below = await count(6);
  return above > 3 * below + 20 ? 'above' : below > 3 * above + 20 ? 'below' : 'none';
}

test('@smoke one diagram is inverted on its own, and stays inverted after a reload', async ({ page }) => {
  await openBeam(page);
  await page.getByTestId('rb-cmd-momentY').click();
  await expect.poll(() => sideDrawn(page, 'red', 0.5), 'the moment, below as by hand').toBe('below');
  await page.getByTestId('rb-cmd-shearZ').click();
  await expect.poll(() => sideDrawn(page, 'blue', 0.1)).not.toBe('none');
  const shear = await sideDrawn(page, 'blue', 0.1);

  await page.getByTestId('rb-cmd-momentY').click();
  await page.getByTestId('invert-diagram').check();
  await expect.poll(() => sideDrawn(page, 'red', 0.5), 'the moment, inverted').toBe('above');
  await page.getByTestId('rb-cmd-shearZ').click();
  await expect(page.getByTestId('invert-diagram')).not.toBeChecked();
  await expect.poll(() => sideDrawn(page, 'blue', 0.1), 'the shear, as it was').toBe(shear);

  await page.reload();
  await openBeam(page);
  await page.getByTestId('rb-cmd-momentY').click();
  await expect(page.getByTestId('invert-diagram')).toBeChecked();
  await expect.poll(() => sideDrawn(page, 'red', 0.5), 'the moment, after a reload').toBe('above');

  await page.getByTestId('rb-settings').click();
  await expect(page.getByTestId('invert-moment')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('invert-shear')).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('invert-moment').click();
  await page.keyboard.press('Escape');
  await expect.poll(() => sideDrawn(page, 'red', 0.5), 'the moment, back from Settings').toBe('below');
});
