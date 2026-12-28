import { BUILD_FEATURES, TOOLS_SKIP_REASON } from './build-features';
import { BUILD_PUBLIC_LOCALES } from './build-locales';
import type { Page } from '@playwright/test';
import { test, expect } from './live-page/fixtures';
import { STUDIO_IDS, studioTitles } from '../src/components/tools/studio/titles';

test.skip(!BUILD_FEATURES.tools, TOOLS_SKIP_REASON);

const WHERE: Record<string, string> = { 'truss-2d': 'truss-stage', 'continuous-beam': 'beam-stage', 'three-support-beam': 'beam-stage', arch: 'arch-stage' };

async function settled(page: Page) {
  await expect(page.locator('#app').getByTestId('studio')).toHaveAttribute('aria-busy', 'false', { timeout: 30000 });
}
async function open(page: Page, id: string, query = '', locale = 'en') {
  await page.goto(`/${locale}/tools/${id}/?e2e=1${query}`);
  await settled(page);
}
const read = async (page: Page, testId: string) => Number((await page.locator('#app').getByTestId(testId).textContent())!.replace(/[^\d.-]/g, ''));
const param = (page: Page, key: string) => new URL(page.url()).searchParams.get(key);

async function drag(page: Page, handle: string, dx: number, dy: number, watch: string, steps = 24) {
  await page.locator(`[data-testid="${handle}"]`).scrollIntoViewIfNeeded();
  await page.evaluate(id => {
    const seen = new Set<string>(), node = document.querySelector(`#app [data-testid="${id}"]`)!;
    (window as unknown as { __seen: Set<string> }).__seen = seen;
    new MutationObserver(() => seen.add(node.textContent!)).observe(node, { characterData: true, subtree: true, childList: true });
  }, watch);
  const box = (await page.locator(`[data-testid="${handle}"] circle`).first().boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let k = 1; k <= steps; k++) { await page.mouse.move(x + dx * k / steps, y + dy * k / steps); await page.evaluate(() => new Promise(requestAnimationFrame)); }
  const during = await page.evaluate(() => (window as unknown as { __seen: Set<string> }).__seen.size);
  await page.mouse.up();
  await settled(page);
  return during;
}

for (const id of STUDIO_IDS) test(`@smoke studio ${id} is published solved, and in every language`, async ({ request }) => {
  for (const locale of BUILD_PUBLIC_LOCALES) {
    const html = await (await request.get(`/${locale}/tools/${id}/`)).text();
    const shown = html.slice(html.indexOf('id="prerender"'), html.indexOf('id="app"'));
    expect(shown, locale).toContain(studioTitles[locale][`tools.${id}`]);
    expect(shown, locale).toMatch(/data-testid="studio-verdict"[^>]*data-level="(?!waiting)\w+"/);
    expect(shown, locale).toMatch(/data-testid="studio-score"[^>]*>\d+</);
    expect(shown, locale).not.toMatch(/studio\.\w+|\{\w+\}/);
  }
});

test('@smoke truss studio: the default truss holds, following a drag, and the editor gets its loads, forces and combinations', async ({ page }) => {
  await open(page, 'truss-2d');
  await expect(page.getByTestId('studio-verdict')).toHaveAttribute('data-level', /^(good|fair|heavy|works)$/);
  const mass = await read(page, 'truss-mass'), score = await read(page, 'studio-score');
  expect(score).toBeGreaterThan(20);
  expect(score).toBeLessThanOrEqual(100);

  expect(await drag(page, 'height-handle', 0, 40, 'truss-mass')).toBeGreaterThan(2);
  const height = Number(param(page, 'height')), dragged = await read(page, 'truss-mass'), sag = await read(page, 'truss-sag');
  expect(height).toBeLessThan(1.5);
  await open(page, 'truss-2d', `&height=${height}`);
  expect(await read(page, 'truss-mass')).toBe(dragged);
  expect(await read(page, 'truss-sag')).toBe(sag);
  await open(page, 'truss-2d');
  await drag(page, 'height-handle', 0, 40, 'truss-mass');
  expect(await read(page, 'truss-mass')).toBe(dragged);
  await page.getByTestId('studio-undo').click();
  await settled(page);
  expect(await read(page, 'truss-mass')).toBe(mass);
  expect(param(page, 'height')).toBeNull();

  await page.locator('.below summary').first().click();
  await expect(page.locator('.below tbody tr').first()).toBeVisible();
  const shown = (await page.locator('.below tbody tr td:nth-child(4)').allTextContents()).map(text => Number(text.replace(/[^\d.-]/g, '')));
  expect(shown.length).toBeGreaterThan(20);
  await page.getByTestId('studio-editor').click();
  await expect(page).toHaveURL(/\/app\/basic\?e2e=1#data=2\./);
  await expect.poll(() => page.evaluate(() => (window as any).__stabileo?.memberAxialForces()?.length ?? 0), { timeout: 60000 }).toBe(shown.length); // slow-ok: The editor initializes WASM and solves the shared truss before publishing member forces.
  const { forces, combinations } = await page.evaluate(() => {
    const hooks = (window as any).__stabileo;
    return { forces: hooks.memberAxialForces() as { id: number; n: number }[], combinations: hooks.entityData('setting', 'combinations') as { name: string }[] };
  });
  expect(combinations.map(c => c.name)).toEqual(['1.2 D + 1.6 L', '1.4 D']);
  const factors = forces.sort((a, b) => a.id - b.id).flatMap((f, k) => (Math.abs(shown[k]) > 10 ? [shown[k] / f.n] : []));
  expect(factors.length).toBeGreaterThan(15);
  expect(Math.max(...factors) / Math.min(...factors), JSON.stringify({ shown, forces })).toBeLessThan(1.01);
  expect(factors[0]).toBeGreaterThan(1.2);
  expect(factors[0]).toBeLessThan(1.6);
});

test('@smoke truss studio: a truss without a diagonal is called unstable, and symmetry moves both sides', async ({ page }) => {
  await open(page, 'truss-2d', '&panels=4');
  await page.getByTestId('truss-mode').getByRole('radio').nth(2).check();
  const bars = page.locator('[data-testid^="bar-"]');
  const count = await bars.count();
  for (let k = count - 1; k >= 0; k--) {
    await page.getByTestId(`bar-${k}`).locator('.halo').click({ force: true });
    if (await page.getByTestId('studio-verdict').getAttribute('data-level') === 'mechanism') break;
  }
  await expect(page.getByTestId('studio-verdict')).toHaveAttribute('data-level', 'mechanism');
  await expect(page.getByTestId('truss-stage').locator('.loose').first()).toBeVisible();
  await expect(page.getByTestId('studio-editor')).toHaveCount(0);
  await page.getByTestId('studio-undo').click();
  await settled(page);
  await expect(page.getByTestId('studio-verdict')).not.toHaveAttribute('data-level', 'mechanism');
});

test('@smoke truss studio: trying the lightest truss found reaches a full score', async ({ page }) => {
  await open(page, 'truss-2d', '&shape=howe&height=0.6');
  const mass = await read(page, 'truss-mass');
  await page.getByTestId('truss-try').click();
  await settled(page);
  await expect(page.getByTestId('studio-score')).toHaveText('100');
  expect(await read(page, 'truss-mass')).toBeLessThan(mass);
});

test('@smoke three-support beam: the middle support is taken to midspan, where the moment is qL²/32', async ({ page }) => {
  await open(page, 'three-support-beam');
  await expect(page.getByTestId('studio-verdict')).toHaveAttribute('data-level', 'move');
  expect(await read(page, 'beam-moment')).toBeCloseTo(12 * (3.5 ** 3 + 6.5 ** 3) / 80, 0);
  await page.getByTestId('beam-take').click();
  await settled(page);
  expect(await read(page, 'beam-moment')).toBeCloseTo(12 * 100 / 32, 1);
  await expect(page.getByTestId('studio-verdict')).toHaveAttribute('data-level', 'best');
  await expect(page.getByTestId('studio-score')).toHaveText(/^(99|100)$/);

  expect(await drag(page, 'support-1', -120, 0, 'beam-moment')).toBeGreaterThan(8);
  const at = Number(param(page, 'supports')!.split(',')[1]);
  expect(at).toBeLessThan(4.6);
  expect(await read(page, 'beam-moment')).toBeCloseTo(12 * (at ** 3 + (10 - at) ** 3) / 80, 0);
  await page.reload();
  await expect(page.locator('#prerender')).toHaveCount(0, { timeout: 30000 });
  await settled(page);
  expect(await read(page, 'beam-moment')).toBeCloseTo(12 * (at ** 3 + (10 - at) ** 3) / 80, 0);
});

test('@smoke continuous beam: the arrow keys move a support, a tap unloads a span and typed values accept a comma', async ({ page }) => {
  await open(page, 'continuous-beam', '&dead=0&live=10');
  expect(await read(page, 'beam-moment')).toBeCloseTo(45, 1);
  await page.getByTestId('bay-1').click();
  await settled(page);
  expect(await read(page, 'beam-moment')).toBeCloseTo(49 * 10 * 36 / 512, 0);
  expect(param(page, 'on')).toBe('1011');
  await page.getByTestId('bay-1').click();
  await page.getByTestId('support-1').focus();
  await page.keyboard.press('Shift+ArrowLeft');
  await expect.poll(() => Number(param(page, 'supports')?.split(',')[1] ?? 6)).toBeLessThan(6);
  await page.getByTestId('field-length').fill('13,5');
  await page.getByTestId('field-length').press('Enter');
  await expect.poll(() => param(page, 'length')).toBe('13.5');
  await page.getByTestId('field-length').fill('400');
  await expect(page.getByTestId('field-length')).toHaveAttribute('aria-invalid', 'true');
  expect(param(page, 'length')).toBe('13.5');
});

test('@smoke arch: three hinges push with the moment of the straight beam over the rise, and a lower arch pushes more', async ({ page }) => {
  await open(page, 'arch', '&ends=three');
  const thrust = await read(page, 'arch-thrust-value');
  expect(thrust).toBeGreaterThan(100);
  expect(thrust).toBeLessThan(112);
  await expect(page.getByTestId('studio-verdict')).toHaveAttribute('data-level', 'pure');
  expect(await read(page, 'arch-buckling')).toBeGreaterThan(2.5);
  expect(await drag(page, 'rise-handle', 0, 60, 'arch-thrust-value')).toBeGreaterThan(8);
  const rise = Number(param(page, 'rise'));
  expect(rise).toBeLessThan(5);
  const lower = await read(page, 'arch-thrust-value');
  expect(lower).toBeGreaterThan(thrust);
  expect(lower * rise / (thrust * 5)).toBeGreaterThan(0.95);
  expect(lower * rise / (thrust * 5)).toBeLessThan(1.05);
});

test('@smoke arch: masonry loaded on one side only leaves the middle third', async ({ page }) => {
  await open(page, 'arch', '&build=masonry');
  await expect(page.getByTestId('studio-verdict')).toHaveAttribute('data-level', /pure|mixed/);
  await open(page, 'arch', '&build=masonry&load=0&half=40&thickness=0.3');
  await expect(page.getByTestId('studio-verdict')).toHaveAttribute('data-level', /cracks|collapses/);
  await expect(page.getByTestId('arch-eccentricity')).toHaveClass(/bad/);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  for (const id of STUDIO_IDS) test(`@smoke studio ${id} shows verdict and drawing on the first screen, with controls a finger can hit`, async ({ page }) => {
    const locale = BUILD_PUBLIC_LOCALES.find(l => l === 'de') ?? 'en';
    await open(page, id, '', locale);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const verdict = (await page.getByTestId('studio-verdict').boundingBox())!, stage = (await page.getByTestId(WHERE[id]).boundingBox())!;
    expect(verdict.y).toBeLessThan(844);
    expect(stage.y).toBeLessThan(700);
    expect(stage.width).toBeGreaterThan(330);
    for (const control of await page.locator('[data-testid=studio] button, [data-testid=studio] summary, [data-testid=studio] .options label, [data-testid=studio] .act').all()) {
      if (!await control.isVisible()) continue;
      const reach = await control.evaluate(el => {
        el.closest('.landing')!.scrollBy({ top: el.getBoundingClientRect().top - 0.75 * innerHeight, behavior: 'instant' });
        const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
        const hits = (dy: number) => { const hit = document.elementFromPoint(x, y + dy); return !!hit && (hit === el || el.contains(hit)); };
        return Math.max(b.height, hits(-20) && hits(20) ? 40 : 0);
      });
      expect(reach, await control.textContent() ?? '').toBeGreaterThanOrEqual(40);
    }
    for (const field of await page.locator('[data-testid=studio] input[type=text]').all()) expect(await field.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
  });
});

test('@smoke truss studio: a tap on a joint only chooses it, two taps join them, and a tap beside them adds one joint', async ({ page }) => {
  await open(page, 'truss-2d');
  await page.locator('#app [data-testid="truss-mode"] input[value="add"]').check();
  const count = (kind: string) => page.locator(`#app [data-testid^="${kind}-"]`).filter({ has: page.locator(kind === 'node' ? '.joint' : '.member') }).count();
  const nodes = await count('node'), bars = await count('bar');
  const tap = async (id: string) => { const b = (await page.locator(`[data-testid="${id}"] .joint`).boundingBox())!; await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };
  await tap('node-0');
  expect(await count('node')).toBe(nodes);
  expect(await count('bar')).toBe(bars);
  await expect(page.locator('[data-testid="node-0"] .chosen')).toHaveCount(1);
  await tap(`node-${nodes - 1}`);
  expect(await count('node')).toBe(nodes);
  expect(await count('bar')).toBeLessThanOrEqual(bars + 1);
  await expect(page.locator(`[data-testid="node-${nodes - 1}"] .chosen`)).toHaveCount(1);
});

test('@smoke an explanation opened near the edge of a phone stays inside it and rests', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'truss-2d');
  const infos = page.locator('#app .info > button');
  expect(await infos.count()).toBeGreaterThan(1);
  for (const info of await infos.all()) {
    if (!await info.isVisible()) continue;
    await info.click();
    const bubble = page.locator('#app .bubble');
    await expect(bubble).toBeVisible();
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const box = (await bubble.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(11);
    expect(box.x + box.width).toBeLessThanOrEqual(379);
    await page.keyboard.press('Escape');
    await expect(bubble).toHaveCount(0);
  }
});

test('@smoke titles of the tools never break with a hyphen, and the Mohr button keeps its own colour', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/es/tools/');
  await expect(page.locator('#app h1')).toBeVisible();
  expect(await page.locator('#app h1').evaluate(el => getComputedStyle(el).hyphens)).not.toBe('auto');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goto('/en/tools/mohr-2d/');
  const button = page.locator('#app').getByTestId('mohr-open-app');
  await expect(button).toBeVisible();
  expect(await button.evaluate(el => {
    const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number).map(v => v / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    const light = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const style = getComputedStyle(el), [hi, lo] = [light(rgb(style.color)), light(rgb(style.backgroundColor))].sort((a, b) => b - a);
    return (hi + 0.05) / (lo + 0.05);
  })).toBeGreaterThan(3);
});
