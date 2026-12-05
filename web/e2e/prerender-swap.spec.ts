import { expect, test } from '@playwright/test';
import { readPrerenderSwap, recordPrerenderSwap } from './prerender-swap';

const pages = ['/en/research/', '/en/research/mechanics/biggins-2026/', '/en/research/fracture/shauer-2025/', '/en/tools/', '/en/blog/'];

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  for (const path of pages) {
    test(`@smoke ${path} shows its live page in the task that removes the prerendered copy, motion ${reducedMotion}`, async ({ page }) => {
      await recordPrerenderSwap(page);
      await page.emulateMedia({ reducedMotion });
      await page.goto(path);
      const { transitions, visibility } = await readPrerenderSwap(page);
      expect({ transitions, visibility }).toEqual({ transitions: [], visibility: { app: 'visible', control: 'visible', controlName: expect.stringMatching(/^#app /), box: true, focusable: true, hiddenOnlyAtSwap: [] } });
    });
  }
}
