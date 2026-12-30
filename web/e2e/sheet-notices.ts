import type { Locator, Page } from '@playwright/test';

/** The line of notices of the sheets, while it says something about `id`, folded or not. */
export const says = (scope: Page | Locator, id: string): Locator => scope.locator(`[data-testid="sheet-notices"][data-notices~="${id}"]`);

/** One notice of the sheets, with the list unfolded. */
export async function sheetNotice(scope: Page | Locator, id: string): Promise<Locator> {
  const line = says(scope, id), more = line.getByTestId('sheet-notices-more');
  await line.waitFor();
  if (await more.count() && await more.getAttribute('aria-expanded') !== 'true') await more.click();
  return line.locator(`[data-testid="sheet-notice"][data-notice="${id}"]`);
}
