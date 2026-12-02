import { test as base, expect } from './fixtures';
import { openAdvancedFunction } from './advanced-panel';

const test = base.extend({
  context: async ({ playwright, browserName, launchOptions, contextOptions, baseURL, viewport, colorScheme, locale, storageState }, use) => {
    const browser = await playwright[browserName].launch({
      ...launchOptions,
      args: (launchOptions.args ?? []).filter((a) => a !== '--hide-scrollbars'),
      ignoreDefaultArgs: ['--hide-scrollbars'],
    });
    try {
      await use(await browser.newContext({ ...contextOptions, baseURL, viewport, colorScheme, locale, storageState }));
    } finally {
      await browser.close();
    }
  },
});

test('@smoke a step-by-step sketch keeps its width when the panel starts to scroll', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1400 });
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 45_000 });
  await openAdvancedFunction(page, 'stepsTrusses');
  await page.getByTestId('steps-example-joints').click();
  const sketch = page.locator('.sf-body svg.step-sketch').first();
  await expect(sketch).toBeVisible();

  const measure = () => page.evaluate(() => {
    const body = document.querySelector<HTMLElement>('.sf-body')!;
    return {
      sketch: document.querySelector('.sf-body svg.step-sketch')!.getBoundingClientRect().width,
      overflows: body.scrollHeight > body.clientHeight,
      scrollbar: body.offsetWidth - body.clientWidth,
    };
  });
  const before = await measure();
  expect(before.overflows).toBe(false);

  await page.evaluate(() => {
    const spacer = document.createElement('div');
    spacer.style.height = '3000px';
    document.querySelector('.sf-body')!.append(spacer);
  });
  await expect.poll(async () => (await measure()).overflows).toBe(true);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const after = await measure();
  expect(after.scrollbar).toBeGreaterThan(0);
  expect(after.sketch).toBe(before.sketch);
});
