import { expect, type Page } from '@playwright/test';

/** PRO's analyses by their ribbon group, as `lib/store/pro-analyses.svelte.ts` lists them. */
const GROUP = {
  modal: 'dynamics', timeHistory: 'dynamics', harmonic: 'dynamics',
  buckling: 'stability', secondOrder: 'stability', pushover: 'stability', staged: 'stability',
  influenceLines: 'movingLoads', movingLoads: 'movingLoads',
} as const;

export type ProAnalysisId = keyof typeof GROUP;

/** One analysis, opened from its group's menu in the Analyse stage. */
export async function openProAnalysis(page: Page, id: ProAnalysisId): Promise<void> {
  await page.getByTestId('pr-stage-analyse').click();
  // On the narrowest desktop the three menus are one (the ribbon's sixth fit step).
  const menu = page.getByTestId(`pr-more-${GROUP[id]}`);
  await (await menu.isVisible() ? menu : page.getByTestId('pr-more-advancedAnalysis')).click();
  await page.getByTestId(`pr-cmd-${id}`).click();
  await expect(page.getByTestId('adv-panel')).toHaveAttribute('data-analysis', id);
}
