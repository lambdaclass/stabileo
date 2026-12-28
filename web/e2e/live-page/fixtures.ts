import { test as base, expect } from '@playwright/test';

/** `goto` also waits until the live page has replaced its prerendered copy, whose controls are inert. */
export const test = base.extend({
  page: async ({ page }, use) => {
    const goto = page.goto.bind(page);
    page.goto = async (url, options) => {
      const response = await goto(url, options);
      await expect(page.locator('#prerender')).toHaveCount(0, { timeout: 30000 });
      return response;
    };
    await use(page);
  },
});

export { expect };
