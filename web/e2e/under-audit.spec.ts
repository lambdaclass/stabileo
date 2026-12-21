import { BUILD_FEATURES } from './build-features';
import { dwellingFloorLoads } from './load-generator-inputs';
import { test, expect, loadModel, alSection, designAll, designPlace, open3D } from './fixtures';
import type { DedalFile } from '../src/lib/store/file';
import type { Locator, Page } from '@playwright/test';

/** The audit notice over the model: with unified plates a row of the notice board, its text there and its link apart. */
const mainNotice = (page: Page) => BUILD_FEATURES.proPlatesUnified ? page.getByTestId('containment-notice') : page.getByTestId('under-audit-notice').filter({ visible: true });
const linkOf = (page: Page, notice: Locator) => BUILD_FEATURES.proPlatesUnified ? page.getByTestId('under-audit-notice').filter({ visible: true }) : notice.getByRole('link');
/** Folded by default: its text and its link are a click away. */
async function unfold(page: Page, cage = false) {
  const toggle = cage ? page.getByTestId('rebar-workspace').getByTestId('under-audit-toggle') : page.getByTestId('containment-toggle');
  if (cage) {
    if (!(await page.getByTestId('rebar-workspace').getByTestId('under-audit-notice').getByRole('link').isVisible())) await toggle.click();
  } else if (BUILD_FEATURES.proPlatesUnified && await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
}
const AUDIT_TEXT = /(?:Check|Verify) these results independently/;

test('@smoke known wrong result: #2670 reopening the same load with and without generator provenance updates the main notice', async ({ pro: page }) => {
  await loadModel(page, 'rc-design-qa-8');
  await page.getByTestId('pr-stage-model').click();
  if (await page.getByTestId('pro-panel-close').isVisible()) await page.getByTestId('pro-panel-close').click();
  const manual: DedalFile = JSON.parse(await page.evaluate(() => window.__stabileo.serializeProject()));
  const generated = structuredClone(manual);
  Object.assign(generated.snapshot.loads[0]!.data, { generatedBy: 'cirsoc' });
  const notice = BUILD_FEATURES.proPlatesUnified
    ? page.getByTestId('containment-row').and(page.locator('[data-kind="underReview"]'))
    : page.getByTestId('containment-notice').getByTestId('under-audit-notice');
  await expect(notice).toHaveCount(0);
  const reopen = async (file: DedalFile) => {
    expect(await page.evaluate(project => window.__stabileoActions.loadProject(project), { ...file })).toBe(true);
  };
  await reopen(generated);
  // The board folds again whenever what it says changes, as the reopened project's notices settle.
  await expect(async () => {
    if (BUILD_FEATURES.proPlatesUnified) {
      const toggle = page.getByTestId('containment-toggle');
      await expect(toggle).toBeVisible();
      if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
    }
    await expect(notice).toHaveCount(1, { timeout: 2000 });
    await expect(notice).toBeVisible({ timeout: 2000 });
    await expect(notice).toContainText(/(?:check|verify) these results independently/i, { timeout: 2000 });
    await expect(notice.getByRole('link')).toHaveAttribute('href', 'https://github.com/lambdaclass/stabileo/blob/main/docs/under-audit.md', { timeout: 2000 });
  }).toPass({ timeout: 30_000 });
  await reopen(manual);
  await expect(notice).toHaveCount(0);
});

for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }, { width: 820, height: 1180 }]) {
  test(`@smoke known wrong result: #2228 RC results independently trigger the main-view notice at ${viewport.width}px`, async ({ pro: page }) => {
    await loadModel(page, 'rc-design-qa-8');
    const checkManualLoads = async () => {
      const { snapshot } = JSON.parse(await page.evaluate(() => window.__stabileo.serializeProject())) as DedalFile;
      expect(snapshot.loads.length).toBeGreaterThan(0);
      expect(snapshot.loads.some(({ data }) => 'generatedBy' in data || 'fromDef' in data)).toBe(false);
      expect(snapshot.designData?.loadBasis).toBeUndefined();
      expect(snapshot.groups?.some(([, group]) => group.kind === 'floorLoad') ?? false).toBe(false);
    };
    await page.getByTestId('pr-stage-model').click();
    if (await page.getByTestId('pro-panel-close').isVisible()) await page.getByTestId('pro-panel-close').click();
    await checkManualLoads();
    await expect(page.getByTestId('under-audit-notice').filter({ visible: true })).toHaveCount(0);
    await designAll(page);
    expect(await page.evaluate(() => window.__stabileo.runCounts()?.total ?? 0)).toBeGreaterThan(0);
    await page.getByTestId('pr-stage-model').click();
    if (await page.getByTestId('pro-panel-close').isVisible()) await page.getByTestId('pro-panel-close').click();
    await page.setViewportSize(viewport);
    await checkManualLoads();
    const notice = mainNotice(page);
    await expect(notice).toHaveCount(1);
    await expect(notice).toContainText(AUDIT_TEXT);
    await unfold(page);
    await expect(linkOf(page, notice)).toHaveCount(1);
    await expect(page.getByTestId('design-desk')).not.toBeVisible();
    await expect(page.getByTestId('rebar-workspace')).not.toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: test.info().outputPath(`rc-only-audit-${viewport.width}.png`) });
  });

  test(`@smoke known wrong result: #2199 wind and RC results retain the audit notice at ${viewport.width}px`, async ({ pro: page }) => {
    await loadModel(page, 'rc-design-qa-8');
    await page.getByTestId('pr-stage-model').click();
    await page.getByTestId('pr-cmd-loads').click();
    await page.getByTestId('pro-auto-loads-btn').click();
    await alSection(page, 'wind');
    await page.getByTestId('al-enable-wind').check();
    await page.getByTestId('al-wind-speed').fill('45');
    await dwellingFloorLoads(page);
    await page.getByTestId('al-preview-btn').click();
    await expect(page.getByTestId('al-preview').getByTestId('under-audit-notice')).toBeVisible();
    await expect(page.getByTestId('al-delta')).toBeVisible();
    await expect(page.getByTestId('al-apply')).toBeEnabled();
    await page.getByTestId('al-apply').click();
    await expect(page.getByTestId('al-apply')).toHaveCount(0);
    expect((await page.evaluate(() => window.__stabileo.loadCaseNames())).some((name) => /wind/i.test(name))).toBe(true);
    await page.getByTestId('pro-panel-close').click();
    await page.setViewportSize(viewport);
    const notice = mainNotice(page).first();
    await expect(notice).toBeVisible();
    const checkLayout = async (name: string, viewerSelector = '.viewport-container') => {
      const inCage = viewerSelector.includes('rebar-canvas');
      await unfold(page, inCage);
      const notice = inCage ? page.getByTestId('rebar-workspace').getByTestId('under-audit-notice') : mainNotice(page).first();
      const anchor = inCage ? notice.getByRole('link') : linkOf(page, notice);
      await expect(notice).toContainText(AUDIT_TEXT);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const box = (await notice.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      expect(await notice.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(await notice.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(12);
      const link = (await anchor.boundingBox())!;
      expect(link.height).toBeGreaterThanOrEqual(44);
      expect(link.width).toBeGreaterThanOrEqual(44);
      expect(await anchor.evaluate((el) => { const r = el.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el; })).toBe(true);
      const viewer = (await page.locator(viewerSelector).boundingBox())!;
      expect(viewer.y + viewer.height).toBeLessThanOrEqual(viewport.height);
      expect(viewer.height).toBeGreaterThan(100);
      await page.screenshot({ path: test.info().outputPath(`${name}-${viewport.width}.png`) });
    };
    await checkLayout('wind-audit');
    await page.setViewportSize({ width: 1280, height: 900 });
    await designAll(page);
    await designPlace(page, 'list');
    await expect(page.getByTestId('design-desk').getByTestId('under-audit-notice')).toBeVisible();
    await page.getByTestId('pr-stage-model').click();
    if (await page.getByTestId('pro-panel-close').isVisible()) await page.getByTestId('pro-panel-close').click();
    await page.setViewportSize(viewport);
    await checkLayout('rc-audit');
    await page.setViewportSize({ width: 1280, height: 900 });
    await open3D(page);
    await page.setViewportSize(viewport);
    await expect(page.getByTestId('rebar-canvas')).toBeVisible();
    await checkLayout('cage-audit', '[data-testid="rebar-canvas"]');
  });
}
