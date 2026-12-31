import { test, expect, resultCmd, ribbonCmd, solveModel, type Page } from './fixtures';
import { says } from './sheet-notices';

/** How many pixels are not the same in two shots. */
const changed = (page: Page, a: string, b: string) => page.evaluate(async (two) => {
  const [p, q] = await Promise.all(two.map(async (d) => {
    const im = await createImageBitmap(await (await fetch(`data:image/png;base64,${d}`)).blob());
    const c = new OffscreenCanvas(im.width, im.height).getContext('2d')!;
    c.drawImage(im, 0, 0);
    return c.getImageData(0, 0, im.width, im.height).data;
  }));
  let n = 0;
  for (let i = 0; i < p!.length; i += 4) if (Math.abs(p![i]! - q![i]!) + Math.abs(p![i + 1]! - q![i + 1]!) + Math.abs(p![i + 2]! - q![i + 2]!) > 12) n++;
  return n;
}, [a, b]);

test.describe('@smoke the masonry sheets', () => {
  test('a solved house reads its walls, a changed bar follows and goes back, and the code changes its checks', async ({ pro: page }) => {
    await page.getByTestId('pr-project').click();
    await page.getByTestId('tb-file').click();
    await page.getByTestId('tb-open-example').click();
    await page.getByTestId('pl-shelf-mad').click();
    await page.locator('[data-example="pro-confined-masonry-house"] .pp-ex').click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.quadIds().length), { timeout: 30_000 }).toBeGreaterThan(50);
    await solveModel(page);
    await page.getByTestId('pr-stage-analyse').click();
    await ribbonCmd(page, 'masonrySheets');
    await page.getByTestId('masonry-open').click();
    const ws = page.getByTestId('masonry-workspace'), rows = ws.getByTestId('masonry-row');
    await expect(rows).toHaveCount(5);
    await expect(says(ws, 'unread')).toHaveCount(0);

    await rows.first().click();
    await expect(ws.getByTestId('masonry-elevation')).toBeVisible();
    const planWalls = ws.getByTestId('masonry-plan-wall');
    await expect(planWalls).toHaveCount(5);
    const firstKey = (await ws.locator('[data-testid="masonry-plan-wall"][aria-pressed="true"]').getAttribute('data-key'))!;
    const other = ws.locator('[data-testid="masonry-plan-wall"][aria-pressed="false"]').first(), otherKey = (await other.getAttribute('data-key'))!;
    await other.focus();
    await page.keyboard.press('Enter');
    await expect(ws.locator(`[data-testid="masonry-plan-wall"][data-key="${otherKey}"]`)).toHaveAttribute('aria-pressed', 'true');
    await ws.locator(`[data-testid="masonry-plan-wall"][data-key="${firstKey}"]`).focus();
    await page.keyboard.press('Enter');
    await expect(ws.getByTestId('masonry-elevation')).toBeVisible();
    const bars = ws.getByTestId('masonry-beam-bars'), proposed = await bars.inputValue();
    await bars.fill('6');
    await bars.press('Enter');
    await expect(rows.first()).toContainText('6 Ø');
    await ws.getByTestId('masonry-revert-beam').click();
    await expect(bars).toHaveValue(proposed);

    const depth = ws.getByTestId('masonry-column-h'), columnBars = ws.getByTestId('masonry-column-bars');
    await depth.fill('45');
    await depth.press('Enter');
    await columnBars.fill('10');
    await columnBars.press('Enter');
    await expect(columnBars).toHaveValue('10');
    await expect(depth).toHaveValue('45');
    await ws.getByTestId('masonry-revert-column').click();

    await ws.getByTestId('masonry-code').selectOption('e070');
    await expect(ws.locator('[data-key="check.e070.cracking"]')).toBeVisible();
    await expect(ws.getByTestId('masonry-storeys')).toBeVisible();
    await ws.getByTestId('masonry-code').selectOption('tms402');
    await expect(ws.locator('[data-key="check.tms402.shearCapacity"]')).toBeVisible();
    await expect(ws.getByTestId('masonry-set-kind')).toBeDisabled();
    await expect(ws.getByTestId('masonry-vertical-endDia')).toHaveValue(/^(12\.7|15\.9|19\.1|22\.2|25\.4)$/);
    await expect(ws.getByTestId('masonry-caption-vertical')).toContainText(/Ø[\d.,]+ c\/\d+$/);
    await ws.getByTestId('masonry-set-class').selectOption('ordinary');
    await expect(ws.locator('[data-key="check.tms402.shearCapacity"]')).toHaveCount(0);
    await ws.getByTestId('masonry-code').selectOption('ec6');
    await expect(ws.locator('[data-key="check.ec6.shear"]')).toBeVisible();
    const fk = ws.getByTestId('masonry-set-fm');
    await expect(fk).toHaveAttribute('placeholder', '4.5');
    await ws.getByTestId('masonry-set-group').selectOption('1');
    await expect(fk).toHaveAttribute('placeholder', '5.5');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('pmt-stage-analyse').click();
    await page.getByTestId('pm-cmd-masonrySheets').click();
    await page.getByTestId('masonry-open').click();
    await rows.first().click();
    const within = async (id: string) => { const b = (await ws.getByTestId(id).first().boundingBox())!; return b.x >= 0 && b.x + b.width <= 390; };
    for (const id of ['masonry-row-status', 'masonry-elevation', 'masonry-part-vertical', 'masonry-check']) expect(await within(id), id).toBe(true);
    await page.keyboard.press('Escape');
    await expect(ws.getByTestId('masonry-detail')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(ws).toHaveCount(0);
  });

  test('masonry walls are drawn with their bond, brick at first, block or plain from the settings', async ({ pro: page }) => {
    const shaderErrors: string[] = [];
    page.on('console', (m) => { if (/THREE\.WebGLProgram|Shader Error/.test(m.text())) shaderErrors.push(m.text()); });
    await page.getByTestId('pr-project').click();
    await page.getByTestId('tb-file').click();
    await page.getByTestId('tb-open-example').click();
    await page.getByTestId('pl-shelf-mad').click();
    await page.locator('[data-example="pro-confined-masonry-house"] .pp-ex').click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.quadIds().length), { timeout: 30_000 }).toBeGreaterThan(50);
    await page.keyboard.press('ControlOrMeta+k');
    await page.keyboard.type('Settings');
    await page.keyboard.press('Enter');
    const look = page.getByTestId('cfg-model-masonry'), canvas = page.locator('.viewport3d-wrapper canvas:not(.axis-gizmo):not(.tl-frame):not(.fb-overlay)').first();
    await expect(look).toHaveValue('brick');
    const shot = async (v: string) => { await look.selectOption(v); await page.waitForTimeout(400); return (await canvas.screenshot()).toString('base64'); };
    const plain = await shot('plain'), brick = await shot('brick'), block = await shot('block');
    const again = await shot('plain');
    const [bricks, blocks, back] = [await changed(page, plain, brick), await changed(page, brick, block), await changed(page, plain, again)];
    expect(bricks).toBeGreaterThan(5000);
    expect(blocks).toBeGreaterThan(5000);
    expect(back).toBeLessThan(200);
    expect(shaderErrors).toEqual([]);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('stabileo-model-colours') ?? 'null').masonry)).toBe('plain');
  });

  test('a wall keeps its bond on the deformed shape, and the settings change it there too', async ({ pro: page }) => {
    const shaderErrors: string[] = [];
    page.on('console', (m) => { if (/Shader Error|not compiled|INVALID_|VALIDATE_STATUS/i.test(m.text())) shaderErrors.push(m.text()); });
    await page.getByTestId('pr-project').click();
    await page.getByTestId('tb-file').click();
    await page.getByTestId('tb-open-example').click();
    await page.getByTestId('pl-shelf-mad').click();
    await page.locator('[data-example="pro-confined-masonry-house"] .pp-ex').click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.quadIds().length), { timeout: 30_000 }).toBeGreaterThan(50);
    const out = await page.evaluate(() => window.__stabileoActions.solve());
    expect(out && 'ok' in out && out.ok, JSON.stringify(out)).toBe(true);
    await page.getByTestId('pr-stage-analyse').click();
    await page.getByTestId('solve-progress-done').click();
    await page.getByTestId('cam-menu').dispatchEvent('click');
    await page.getByTestId('cam-bars-sections').dispatchEvent('click');
    await page.locator('.cam-backdrop').dispatchEvent('click', undefined, { timeout: 1_000 }).catch(() => {});
    await (await resultCmd(page, 'deformed')).click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.diagramType())).toBe('deformed');
    await page.keyboard.press('ControlOrMeta+k');
    await page.keyboard.type('Settings');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('containment-notice'), 'the notice over the view closes by itself').toHaveCount(0, { timeout: 20_000 });
    const look = page.getByTestId('cfg-model-masonry'), canvas = page.locator('.viewport3d-wrapper canvas:not(.axis-gizmo):not(.tl-frame):not(.fb-overlay)').first();
    const shot = async (v: string) => { await look.selectOption(v); await page.waitForTimeout(400); return (await canvas.screenshot()).toString('base64'); };
    const plain = await shot('plain'), brick = await shot('brick'), block = await shot('block'), again = await shot('plain');
    expect(await changed(page, plain, brick)).toBeGreaterThan(5000);
    expect(await changed(page, brick, block)).toBeGreaterThan(5000);
    expect(await changed(page, plain, again)).toBeLessThan(200);
    expect(shaderErrors).toEqual([]);
  });
});
