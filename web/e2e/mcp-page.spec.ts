import { test, expect } from '@playwright/test';
import { MCP_COMMANDS, MCP_EXTENSION_URL } from '../src/lib/mcp-install';

test.describe('@smoke the Stabileo MCP page', () => {
  test('leads from the first button to the installation and copies the command of the chosen assistant', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/en/mcp/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Stabileo in your AI assistant');

    await page.getByRole('link', { name: 'Install', exact: true }).click();
    await expect(page.locator('#install')).toBeInViewport();
    await expect(page.getByRole('link', { name: 'Download for Claude Desktop' })).toHaveAttribute('href', MCP_EXTENSION_URL);

    const claudeCode = page.locator('.mcp-install details', { has: page.locator('summary', { hasText: 'Claude Code' }) });
    await claudeCode.locator('summary').click();
    await claudeCode.getByRole('button', { name: 'Copy' }).click();
    await expect(claudeCode.getByRole('button', { name: 'Copied' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(MCP_COMMANDS.find(({ name }) => name === 'Claude Code')!.command);
    await expect(page.getByRole('link', { name: 'Download for Claude Desktop' })).toBeHidden();
  });

  test('fits a phone, with every picture loaded', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/es/mcp/');
    for (const picture of await page.locator('.ask img').all()) {
      await picture.scrollIntoViewIfNeeded();
      await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
});
