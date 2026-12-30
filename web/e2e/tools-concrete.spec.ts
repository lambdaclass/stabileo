import { BUILD_FEATURES, TOOLS_SKIP_REASON } from './build-features';
import { test, expect } from './live-page/fixtures';
import { drag, open, param, read, settled } from './studio-page';

test.skip(!BUILD_FEATURES.tools, TOOLS_SKIP_REASON);

const AR = '&code=cirsoc201-2025';
const model = async (page: import('@playwright/test').Page) => {
  await page.getByTestId('studio-editor').click();
  await expect(page).toHaveURL(/\/app\/basic\?e2e=1#data=2\./);
  await expect.poll(() => page.evaluate(() => (window as any).__stabileo?.entityData('section', 1)?.b ?? 0), { timeout: 60000 }).toBeGreaterThan(0); // slow-ok: The editor initializes WASM before it reads the shared model.
  return page.evaluate(() => {
    const hooks = (window as any).__stabileo;
    return { section: hooks.entityData('section', 1) as { b: number; h: number }, combinations: (hooks.entityData('setting', 'combinations') as { name: string }[]).map(c => c.name) };
  });
};

test('@smoke concrete beam: dragging the depth redesigns the bars, undo gives them back and a link keeps them', async ({ page }) => {
  await open(page, 'rc-beam', AR);
  await expect(page.getByTestId('studio-verdict')).toHaveAttribute('data-level', /^(good|fair|heavy)$/);
  const steel = await read(page, 'rc-steel'), bars = await page.getByTestId('rc-bottom').textContent();
  expect(bars).toMatch(/^\d Ø\d+/);
  expect(await read(page, 'rc-bending')).toBeCloseTo((1.2 * (15 + 25 * 0.2 * 0.5) + 1.6 * 8) * 25 / 8, 0);

  expect(await drag(page, 'depth-handle', 0, 95, 'rc-bending')).toBeGreaterThan(2);
  const h = Number(param(page, 'h'));
  expect(h).toBeLessThan(0.4);
  expect(await read(page, 'rc-steel')).not.toBe(steel);
  const dragged = await page.getByTestId('rc-bottom').textContent();
  await page.reload();
  await expect(page.locator('#prerender')).toHaveCount(0, { timeout: 30000 });
  await settled(page);
  expect(await page.getByTestId('rc-bottom').textContent()).toBe(dragged);

  await open(page, 'rc-beam', AR);
  await drag(page, 'depth-handle', 0, 95, 'rc-bending');
  await page.getByTestId('studio-undo').click();
  await settled(page);
  await expect(page.getByTestId('rc-bottom')).toHaveText(bars!);
  expect(param(page, 'h')).toBeNull();
});

test('@smoke concrete beam: too shallow says what fails, and the depth it offers holds at the lowest cost', async ({ page }) => {
  await open(page, 'rc-beam', `${AR}&h=0.2&dead=30&live=20`);
  const verdict = page.getByTestId('studio-verdict');
  await expect(verdict).toHaveAttribute('data-level', 'fails');
  await expect(verdict).toHaveAttribute('data-topic', /^(bending|sag|brittle|shear|fit)$/);
  await expect(page.getByTestId('rc-checks').locator('[data-ok=false]').first()).toBeVisible();
  await page.getByTestId('rc-try').click();
  await settled(page);
  await expect(verdict).toHaveAttribute('data-level', 'good');
  await expect(page.getByTestId('studio-score')).toHaveText('100');
  await expect(page.getByTestId('rc-checks').locator('[data-ok=false]')).toHaveCount(0);
});

test('@smoke concrete beam: bars of the reader are kept and checked, and the automatic ones come back', async ({ page }) => {
  await open(page, 'rc-beam', AR);
  const auto = await page.getByTestId('rc-bottom').textContent();
  await open(page, 'rc-beam', `${AR}&bottom=2x10`);
  await expect(page.getByTestId('rc-bottom')).toHaveText('2 Ø10');
  await expect(page.getByTestId('studio-verdict')).toHaveAttribute('data-topic', 'bending');
  await expect(page.getByTestId('rc-bending')).toHaveClass(/bad/);
  await page.getByTestId('rc-try').click();
  await settled(page);
  await expect(page.getByTestId('rc-bottom')).toHaveText(auto!);
  expect(param(page, 'bottom')).toBeNull();
});

test('@smoke concrete beam: another code brings its own steel, bars and factors', async ({ page }) => {
  await open(page, 'rc-beam', AR);
  await expect(page.getByTestId('rc-fy')).toHaveValue('420');
  const factored = await read(page, 'rc-bending');
  for (const [code, fy, dead, live] of [['en1992-1-1', '500', 1.35, 1.5], ['nbr6118-2023', '500', 1.4, 1.4], ['tcvn5574-2018', '400', 1.3, 1.3], ['is456-2000', '500', 1.5, 1.5], ['ts500-2000', '420', 1.4, 1.6]] as const) {
    await page.getByTestId('studio-code').selectOption(code);
    await expect.poll(() => read(page, 'rc-bending')).not.toBe(factored);
    await settled(page);
    await expect(page.getByTestId('rc-fy')).toHaveValue(fy);
    expect(Math.abs(await read(page, 'rc-bending') - (dead * 17.5 + live * 8) * 25 / 8), code).toBeLessThan(0.6);
    expect(param(page, 'code')).toBe(code);
  }
});

test('@smoke concrete beam: a point load follows the finger, and the editor gets the beam with its cases', async ({ page }) => {
  await open(page, 'rc-beam', `${AR}&ends=both&point=60&at=0.5`);
  const top = await page.getByTestId('rc-top').textContent();
  expect(top).toMatch(/Ø/);
  expect(await drag(page, 'point-handle', -90, 0, 'rc-bending')).toBeGreaterThan(3);
  expect(Number(param(page, 'at'))).toBeLessThan(0.4);
  const { section, combinations } = await model(page);
  expect(section).toMatchObject({ b: 0.2, h: 0.5 });
  expect(combinations).toEqual(['1.2 D + 1.6 L', '1.4 D']);
});

test('@smoke concrete section: a moment upside down moves the bars to the top', async ({ page }) => {
  await open(page, 'rc-beam', `${AR}&from=section&moment=120&shear=70`);
  await expect(page.getByTestId('rc-elevation')).toHaveCount(0);
  await expect(page.getByTestId('studio-editor')).toHaveCount(0);
  const bottom = await page.getByTestId('rc-bottom').textContent();
  await open(page, 'rc-beam', `${AR}&from=section&moment=120&shear=70&up=1`);
  await expect(page.getByTestId('rc-top')).toHaveText(bottom!);
});

test('@smoke concrete column: the force point is dragged out of the curve, and the depth offered brings it back', async ({ page }) => {
  await open(page, 'rc-column', AR);
  await expect(page.getByTestId('studio-verdict')).toHaveAttribute('data-level', /^(good|fair|heavy)$/);
  await expect(page.getByTestId('rc-curve')).toBeVisible();
  expect(await drag(page, 'force-handle', 150, 0, 'rc-use')).toBeGreaterThan(5);
  expect(Number(param(page, 'm'))).toBeGreaterThan(80);
  await open(page, 'rc-column', `${AR}&n=900&m=260`);
  await expect(page.getByTestId('studio-verdict')).toHaveAttribute('data-level', 'fails');
  await page.getByTestId('rc-try').click();
  await settled(page);
  await expect(page.getByTestId('studio-verdict')).toHaveAttribute('data-level', 'good');
  expect(Number(param(page, 'h'))).toBeGreaterThan(0.3);
  expect(await read(page, 'rc-use')).toBeLessThanOrEqual(100);
});

test('@smoke concrete column: a taller column grows its moment, and the editor gets the column', async ({ page }) => {
  await open(page, 'rc-column', `${AR}&n=700&m=50&height=3`);
  const short = await read(page, 'rc-needed');
  await page.getByTestId('field-height').fill('7');
  await page.getByTestId('field-height').press('Enter');
  await settled(page);
  expect(await read(page, 'rc-needed')).toBeGreaterThan(short + 5);
  await expect(page.getByTestId('rc-second-order')).toBeVisible();
  const { section } = await model(page);
  expect(section.b).toBe(0.3);
});

test('@smoke concrete: the arrow keys change a section, and typed values accept a comma', async ({ page }) => {
  await open(page, 'rc-beam', AR);
  await page.getByTestId('depth-handle').focus();
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => Number(param(page, 'h') ?? 0.5)).toBeGreaterThan(0.5);
  await page.getByTestId('field-span').fill('6,5');
  await page.getByTestId('field-span').press('Enter');
  await expect.poll(() => param(page, 'span')).toBe('6.5');
  await page.getByTestId('field-span').fill('90');
  await expect(page.getByTestId('field-span')).toHaveAttribute('aria-invalid', 'true');
  expect(param(page, 'span')).toBe('6.5');
});

test('@smoke concrete: a drag of the section keeps answering within a few frames', async ({ page }) => {
  await open(page, 'rc-column', AR);
  const box = (await page.locator('[data-testid="force-handle"] circle').first().boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  const waits: number[] = [];
  for (let k = 1; k <= 40; k++) {
    await page.mouse.move(x + 3 * k, y - k);
    waits.push(await page.evaluate(() => { const from = performance.now(); return new Promise<number>(done => requestAnimationFrame(() => requestAnimationFrame(() => done(performance.now() - from)))); }));
  }
  await page.mouse.up();
  waits.sort((a, b) => a - b);
  expect(waits[20], `median of ${waits.map(Math.round)}`).toBeLessThan(120);
});
