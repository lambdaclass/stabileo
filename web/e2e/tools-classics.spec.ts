import type { Page } from '@playwright/test';
import { BUILD_FEATURES, TOOLS_SKIP_REASON } from './build-features';
import { test, expect } from './live-page/fixtures';
import { drag, open, param, read, settled } from './studio-page';

test.skip(!BUILD_FEATURES.tools, TOOLS_SKIP_REASON);

const EC = '&code=ec3';
const type = async (page: Page, field: string, value: string) => { await page.getByTestId(field).fill(value); await page.getByTestId(field).press('Enter'); await settled(page); };
const level = (page: Page) => page.getByTestId('studio-verdict').getAttribute('data-level');

async function inEditor(page: Page) {
  await page.getByTestId('studio-editor').click();
  await expect(page).toHaveURL(/\/app\/basic\?e2e=1#data=2\./);
  await expect.poll(() => page.evaluate(() => (window as any).__stabileo?.memberAxialForces()?.length ?? 0), { timeout: 60000 }).toBeGreaterThan(0); // slow-ok: The editor initializes WASM and solves the shared model before publishing member forces.
  return page.evaluate(() => {
    const hooks = (window as any).__stabileo;
    return { forces: hooks.memberAxialForces() as { id: number; n: number }[], section: hooks.entityData('section', 1) as { name: string }, material: hooks.entityData('setting', 'materials')[0][1] as { fy: number }, combinations: (hooks.entityData('setting', 'combinations') as { name: string }[]).map(c => c.name) };
  });
}

test('@smoke simple beam: its end is dragged, the formula and the engine agree, and the editor gets the profile', async ({ page }) => {
  await open(page, 'simply-supported-beam', EC);
  expect(await read(page, 'span-moment')).toBeCloseTo(12 * 36 / 8, 1);
  expect(await level(page)).toBe('good');
  const profile = await page.getByTestId('span-profile').textContent(), reach = await read(page, 'span-reach');
  expect(reach).toBeGreaterThanOrEqual(6);

  expect(await drag(page, 'length-handle', -150, 0, 'span-moment')).toBeGreaterThan(8);
  const length = Number(param(page, 'length'));
  expect(length).toBeLessThan(5.5);
  expect(await read(page, 'span-moment')).toBeCloseTo(12 * length ** 2 / 8, 0);
  await expect(page.getByTestId('span-profile')).not.toHaveText(profile!);
  for (const what of ['moment', 'shear', 'deflection']) await expect(page.getByTestId(`engine-${what}`)).toHaveText((await page.getByTestId(`book-${what}`).textContent())!);

  await page.getByTestId('beam-add-point').click();
  await settled(page);
  expect(await read(page, 'span-moment')).toBeGreaterThan(12 * length ** 2 / 8 + 1);
  const shown = await page.getByTestId('span-profile').textContent();
  const { section, material } = await inEditor(page);
  expect(section.name).toBe(shown);
  expect(material.fy).toBe(235);
});

test('@smoke simple beam: a profile that is too small says so, and how far it would reach', async ({ page }) => {
  await open(page, 'simply-supported-beam', `${EC}&length=9&section=IPE+200`);
  expect(['fails', 'sags']).toContain(await level(page));
  const reach = await read(page, 'span-reach');
  expect(reach).toBeLessThan(9);
  await type(page, 'field-length', String(Math.floor(reach * 10) / 10));
  expect(['good', 'spare']).toContain(await level(page));
  await open(page, 'simply-supported-beam', `${EC}&length=9&section=IPE+200`);
  await page.getByTestId('studio-take').click();
  await settled(page);
  expect(await level(page)).toBe('good');
  expect(param(page, 'section')).toBeNull();
});

test('@smoke cantilever: the wall takes all the load and its moment, and the dot of the chart moves the tip', async ({ page }) => {
  await open(page, 'cantilever-beam', EC);
  expect(await read(page, 'span-wall')).toBeCloseTo(4 * 2.5 + 6, 1);
  expect(await read(page, 'span-moment')).toBeCloseTo(4 * 2.5 ** 2 / 2 + 6 * 2.5, 1);
  expect(await drag(page, 'reach-point', 60, 0, 'span-moment')).toBeGreaterThan(5);
  const length = Number(param(page, 'length'));
  expect(length).toBeGreaterThan(2.7);
  expect(await read(page, 'span-moment')).toBeCloseTo(4 * length ** 2 / 2 + 6 * length, 0);
  await page.getByTestId('studio-undo').click();
  await settled(page);
  expect(param(page, 'length')).toBeNull();
});

test('@smoke column: the force is dragged past what its tube holds, and a brace at mid-height saves steel', async ({ page }) => {
  await open(page, 'column-buckling', EC);
  expect(await read(page, 'column-force')).toBeCloseTo(1.35 * 60 + 1.5 * 60, 0);
  expect(await level(page)).toBe('good');
  expect(await read(page, 'column-length')).toBeCloseTo(4, 2);
  const tube = await page.getByTestId('column-mass').textContent(), mass = await read(page, 'column-mass');
  const shelf = page.getByTestId('studio-section'), names = await shelf.locator('option').allTextContents(), auto = names[0].split(': ')[1];
  await shelf.selectOption({ label: names.slice(1).find(name => name.startsWith(auto))! });
  await settled(page);
  expect(await level(page)).toBe('good');
  expect(await drag(page, 'strength-point', 0, -80, 'column-force')).toBeGreaterThan(8);
  expect(await level(page)).toBe('fails');
  expect(await read(page, 'column-force')).toBeGreaterThan(await read(page, 'column-strength'));

  await open(page, 'column-buckling', EC);
  await expect(page.getByTestId('column-mass')).toHaveText(tube!);
  await page.getByTestId('studio-take').click();
  await settled(page);
  expect(Number(param(page, 'brace'))).toBe(0.5);
  expect(await read(page, 'column-length')).toBeCloseTo(2, 2);
  expect(await read(page, 'column-mass')).toBeLessThan(mass);
  const { forces, combinations } = await inEditor(page);
  expect(forces.map(f => Math.round(f.n))).toEqual([-120, -120]);
  expect(combinations).toEqual(['1.35 D + 1.5 L']);
});

test('@smoke column: the way its ends are held changes the length that buckles', async ({ page }) => {
  await open(page, 'column-buckling', EC);
  const lengths: number[] = [];
  for (const ends of ['pinned', 'fixedPinned', 'fixed', 'flagpole']) { await page.getByTestId('column-ends').selectOption(ends); await settled(page); lengths.push(await read(page, 'column-length')); }
  expect(lengths.map(v => v / 4)).toEqual([1, 0.7, 0.5, 2].map(v => expect.closeTo(v, 1)));
});

test('@smoke portal frame: a ridge and fixed bases follow the finger, and the editor gets the roof load straight down', async ({ page }) => {
  await open(page, 'portal-frame', EC);
  const moment = await read(page, 'portal-moment'), sway = await read(page, 'portal-sway');
  expect(await level(page)).toBe('good');
  expect(await drag(page, 'rise-handle', 0, -60, 'portal-moment')).toBeGreaterThan(5);
  const rise = Number(param(page, 'rise'));
  expect(rise).toBeGreaterThan(0.4);
  expect(await read(page, 'portal-moment')).not.toBe(moment);
  await page.getByTestId('variant-fixed').click();
  await settled(page);
  expect(param(page, 'bases')).toBe('fixed');
  expect(await read(page, 'portal-sway')).toBeLessThan(sway);
  const pushed = await read(page, 'portal-moment');
  expect(await drag(page, 'wind-handle', -40, 0, 'portal-moment')).toBeGreaterThan(3);
  expect(Number(param(page, 'wind'))).toBeGreaterThan(12);
  expect(await read(page, 'portal-moment')).not.toBe(pushed);
  await type(page, 'field-wind', '0');
  const { forces } = await inEditor(page);
  expect(forces).toHaveLength(4);
  const columns = forces.sort((a, b) => a.id - b.id).filter((_, k) => k === 0 || k === 3).map(f => f.n);
  for (const n of columns) expect(n).toBeCloseTo(-(4 + 8) * 10 / 2, 1);
});

test('@smoke portal frame: the profile that is too small names what fails, and the picked one brings it back', async ({ page }) => {
  await open(page, 'portal-frame', `${EC}&section=IPE+160`);
  expect(['strength', 'sway', 'sag', 'buckling']).toContain(await level(page));
  await page.getByTestId('studio-take').click();
  await settled(page);
  expect(await level(page)).toBe('good');
  await page.getByTestId('portal-view').getByRole('radio').nth(1).check();
  await expect(page.getByTestId('portal-moved')).toBeVisible();
});

test('@smoke influence line: the vehicle is taken to its worst place by hand and by the button', async ({ page }) => {
  await open(page, 'influence-line', `${EC}&vehicle=axle&axle=100&length=12&supports=0,12&at=6&front=2`);
  expect(await read(page, 'influence-now')).toBeCloseTo(100, 0);
  expect(await read(page, 'influence-worst')).toBeCloseTo(100 * 12 / 4, 0);
  expect(await drag(page, 'vehicle-handle', 120, 0, 'influence-now')).toBeGreaterThan(10);
  const front = Number(param(page, 'front'));
  expect(front).toBeGreaterThan(3);
  expect(await read(page, 'influence-now')).toBeCloseTo(100 * Math.min(front, 12 - front) / 2, 0);
  await page.getByTestId('studio-take').click();
  await settled(page);
  expect(await level(page)).toBe('worst');
  expect(Number(param(page, 'front'))).toBeCloseTo(6, 2);
  expect(await read(page, 'influence-high')).toBeCloseTo(300, 0);
});

test('@smoke influence line: the vehicle drives across, stops at a touch and turns round', async ({ page }) => {
  await open(page, 'influence-line', EC);
  const start = await page.getByTestId('influence-now').textContent();
  await page.getByTestId('influence-drive').click();
  await expect(page.getByTestId('influence-drive')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('influence-now')).not.toHaveText(start!);
  await page.getByTestId('influence-drive').click();
  await expect(page.getByTestId('influence-drive')).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('influence-turn').click();
  await settled(page);
  expect(param(page, 'back')).toBe('1');
  await drag(page, 'support-1', -60, 0, 'influence-worst');
  expect(Number(param(page, 'supports')!.split(',')[1])).toBeLessThan(12);
  expect(await inEditor(page)).toMatchObject({ material: { fy: 235 } });
});

test('@smoke vibration: the frequency falls with the square of the length, and a slow beam says so', async ({ page }) => {
  await open(page, 'beam-natural-frequency', EC);
  expect(await level(page)).toBe('calm');
  const profile = await page.getByTestId('vibration-profile').textContent();
  await page.getByTestId('studio-section').selectOption({ label: (await page.getByTestId('studio-section').locator('option').allTextContents()).find(text => text.startsWith(profile!))! });
  await settled(page);
  const f = await read(page, 'frequency-1');
  expect(f).toBeGreaterThanOrEqual(4);
  expect(await read(page, 'frequency-2') / f).toBeCloseTo(4, 1);
  await type(page, 'field-length', '14');
  expect(await read(page, 'frequency-1') / f).toBeCloseTo(0.25, 1);
  expect(['shaky', 'weak']).toContain(await level(page));
  expect(await drag(page, 'length-handle', -160, 0, 'frequency-1')).toBeGreaterThan(5);
  expect(Number(param(page, 'length'))).toBeLessThan(13);
});

test('@smoke vibration: the drawing moves on its own, can be paused and stays still for who asks for less motion', async ({ page }) => {
  await open(page, 'beam-natural-frequency', EC);
  const shape = page.getByTestId('vibration-shape'), running = () => shape.evaluate(el => el.getAnimations().length), drawn = () => shape.locator('path').getAttribute('d');
  await expect.poll(running).toBe(1);
  await page.getByTestId('vibration-play').click();
  await expect.poll(running).toBe(0);
  const first = await drawn();
  await page.getByTestId('vibration-mode').getByRole('radio').nth(2).check();
  await expect.poll(drawn).not.toBe(first);
  await page.getByTestId('vibration-play').click();
  await expect.poll(running).toBe(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(running).toBe(0);
});

test('@smoke the way to the editor appears once it can carry the model, and follows each change', async ({ page }) => {
  const asked = Promise.withResolvers<void>(), release = Promise.withResolvers<void>();
  await page.route('**/assets/share-*.js', async route => { asked.resolve(); await release.promise; await route.continue(); });
  try {
    await open(page, 'simply-supported-beam', EC);
    await asked.promise;
    const link = page.locator('#app').getByTestId('studio-editor');
    await expect(link).toHaveCount(0);
    release.resolve();
    await expect(link).toHaveAttribute('href', /\/app\/basic\?e2e=1#data=2\./);
    const before = await link.getAttribute('href');
    await type(page, 'field-load', '20');
    await expect(link).not.toHaveAttribute('href', before!);
  } finally { release.resolve(); }
});

for (const [id, handle, watch] of [['portal-frame', 'span-handle', 'portal-moment'], ['influence-line', 'support-1', 'influence-worst'], ['column-buckling', 'height-handle', 'column-strength'], ['beam-natural-frequency', 'length-handle', 'frequency-1']]) {
  test(`@smoke ${id}: a drag keeps answering within a few frames`, async ({ page }) => {
    await open(page, id, EC);
    await expect(page.getByTestId(watch)).toHaveText(/\d/);
    await page.getByTestId(handle).scrollIntoViewIfNeeded();
    const box = (await page.locator(`[data-testid="${handle}"] circle`).first().boundingBox())!, x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    const waits: number[] = [];
    for (let k = 1; k <= 40; k++) {
      await page.mouse.move(x - 2 * k, y + k);
      waits.push(await page.evaluate(() => { const from = performance.now(); return new Promise<number>(done => requestAnimationFrame(() => requestAnimationFrame(() => done(performance.now() - from)))); }));
    }
    await page.mouse.up();
    waits.sort((a, b) => a - b);
    expect(waits[20], `median of ${waits.map(Math.round)}`).toBeLessThan(120);
  });
}
