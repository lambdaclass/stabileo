import type { Page } from '@playwright/test';

/** Presses a button of the project tab's Links card, which starts closed. */
export async function pressLink(page: Page, testid: string): Promise<void> {
  const card = page.getByTestId('pp-links');
  if (!(await card.evaluate((d) => (d as HTMLDetailsElement).open))) await page.getByTestId('pp-links-summary').click();
  await page.getByTestId(testid).click();
}
