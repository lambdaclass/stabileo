/**
 * Every label an exercise names, read from its published page, is on one of the screens the exercise
 * goes through, in that language. The unit test only knows that a dictionary has the word; two
 * buttons can share it in English and not in Spanish.
 */
import { expect, test, type Page } from '@playwright/test';
import { LESSON_IDS, LESSONS, type LessonId } from './learn/lessons';

const TOOLS: Partial<Record<LessonId, string[]>> = {
  'continuous-beam': ['loadStates'],
  'influence-lines': ['influenceLine', 'trainLoad'],
  vibration: ['modal'],
};

const plain = (text: string) => text.replace(/\s+/g, ' ').replace(/^↓ /, '').replace(/ ?\(\d+\)$/, '').replace(/:$/, '').trim().toLowerCase();

async function labelsOf(page: Page, lang: string, id: LessonId): Promise<string[]> {
  await page.goto(`/${lang}/learn/${id}/`);
  await expect(page.locator('html')).toHaveAttribute('lang', new RegExp(`^${lang}`));
  await page.locator('.post-table').waitFor();
  const items = await page.locator('.post-body .post-list li').allInnerTexts();
  return [...new Set(items.flatMap((t) => [...t.matchAll(/[“«"]([^”»"]+)[”»"]/g)].map((m) => m[1]!.trim())))];
}

class Seen {
  private readonly texts = new Set<string>();
  constructor(private readonly page: Page) {}

  async look() {
    await this.page.waitForTimeout(250);
    const now = await this.page.evaluate(() => [...document.querySelectorAll<HTMLElement>('body *')]
      .filter((el) => el.getClientRects().length || el.tagName === 'OPTION')
      .flatMap((el) => [
        [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent ?? '').join(''),
        el.children.length < 4 ? el.textContent ?? '' : '', el.title ?? '', el.getAttribute('aria-label') ?? '',
      ]));
    for (const text of now) this.texts.add(plain(text));
  }

  async click(testid: string) {
    await this.page.getByTestId(testid).first().click();
    await this.look();
  }

  async clickAll(selector: string) {
    for (const one of await this.page.locator(selector).all()) if (await one.isVisible() && await one.isEnabled()) { await one.click(); await this.look(); }
  }

  /** What `closed` finds stops matching once it is opened. */
  async openAll(closed: string) {
    const next = this.page.locator(closed).filter({ visible: true });
    for (let left = 30; left > 0 && (await next.count()); left--) { await next.first().click(); await this.look(); }
  }

  missing = (labels: string[]) => labels.filter((label) => !this.texts.has(plain(label)));
}

const solved = (page: Page) => page.waitForFunction(() => (window as unknown as { __stabileo: { hasAnalysisResults(): boolean } }).__stabileo.hasAnalysisResults(), null, { timeout: 60_000 });

async function openApp(page: Page, mode: 'basic' | 'pro', example: string) {
  await page.goto(`/app/${mode}?e2e=1&example=${example}`);
  await page.waitForFunction(() => (window as unknown as { __stabileo?: { solverReady(): boolean } }).__stabileo?.solverReady());
  await page.waitForTimeout(800);
}

/** The stories and the grid are asked for only while there are none. */
async function emptyBuilding(page: Page, seen: Seen) {
  await openApp(page, 'pro', 'learn-start-pro');
  await seen.click('pr-more-moreTools');
  await seen.click('pr-cmd-building');
}

async function walkBasic(page: Page, seen: Seen, id: LessonId) {
  await seen.look();
  for (const tool of ['node', 'element', 'sections', 'support', 'load']) {
    await seen.click(`rb-cmd-${tool}`);
    await seen.clickAll('[data-testid^="dt-tab-"]');
  }
  await seen.openAll('[data-testid="basic-panel"] details:not([open]) > summary');
  await seen.click('rb-cmd-solve');
  await solved(page);
  await seen.look();
  if (LESSONS[id].workspace === 'space') return;
  await seen.click('rb-cmd-advanced');
  for (const tool of ['', ...(TOOLS[id] ?? [])]) {
    await page.getByTestId('adv-launcher').waitFor();
    await seen.openAll('[data-testid^="adv-group-toggle-"][aria-expanded="false"]');
    if (!tool) continue;
    await seen.click(`adv-fn-${tool}`);
    if (tool === 'loadStates') await page.waitForTimeout(1500);
    await seen.look();
    await seen.click('adv-close');
  }
}

async function walkSolved(page: Page, seen: Seen) {
  await seen.click('pr-solve-go');
  await solved(page);
  await seen.click('pr-stage-analyse');
}

const WALK_PRO = {
  async 'steel-shed'(page: Page, seen: Seen) {
    await seen.click('pr-more-moreTools');
    await seen.click('pr-cmd-generators');
    await seen.click('gen-card-shed');
    await seen.openAll('details[data-testid^="gen-sec-"]:not([open]) > summary');
    await page.getByTestId('gen-column-kind').selectOption('solid');
    await page.getByTestId('gen-out-atPoint').check();
    await seen.look();
    await seen.click('gen-preview-point');
    await page.keyboard.press('Escape');
    await seen.click('pr-cmd-loads');
    await seen.click('write-load');
    await page.getByTestId('load-target-by').selectOption('section');
    await seen.click('ql-more-kinds');
    await seen.click('pr-cmd-specifications');
    await seen.click('spec-section-analysis');
    await walkSolved(page, seen);
    await seen.click('pr-cmd-steelSheets');
    await seen.click('steel-open-beam');
    await page.locator('tr').filter({ hasText: 'IPE 200' }).first().click();
    await seen.look();
    await page.getByTestId('steel-sheets-close').click();
    await seen.click('pr-more-export');
  },
  async 'concrete-building'(page: Page, seen: Seen) {
    await seen.click('pr-more-moreTools');
    await seen.click('pr-cmd-building');
    await seen.clickAll('[data-testid^="building-tab-"]');
    await seen.click('building-tab-columns');
    await seen.click('building-columns-draw');
    await seen.click('building-tab-beams');
    await seen.click('pr-cmd-transform');
    await seen.click('pr-more-moreTools');
    await seen.click('pr-cmd-building');
    await seen.click('building-tab-review');
    await walkSolved(page, seen);
    await seen.click('pr-cmd-rcSheets');
    await seen.click('rc-design');
    await page.getByTestId('rc-open-beam').waitFor({ timeout: 60_000 });
    await seen.look();
    await seen.click('rc-open-beam');
  },
};

for (const lang of ['en', 'es', 'pt']) {
  for (const id of LESSON_IDS) {
    test(`/${lang}/learn/${id}/ names labels that are on screen @slow`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.addInitScript((code) => {
        localStorage.setItem('stabileo-usage-consent', JSON.stringify({ choice: 'denied' }));
        localStorage.setItem('stabileo-lang', code);
        localStorage.setItem('stabileo-lang-manual', '1');
      }, lang);
      const labels = await labelsOf(page, lang, id);
      expect(labels.length).toBeGreaterThan(8);
      const pro = LESSONS[id].workspace === 'pro';
      const seen = new Seen(page);
      if (id === 'concrete-building') await emptyBuilding(page, seen);
      await openApp(page, pro ? 'pro' : 'basic', `learn-${id}`);
      if (pro) await WALK_PRO[id as keyof typeof WALK_PRO](page, seen);
      else await walkBasic(page, seen, id);
      expect(seen.missing(labels)).toEqual([]);
    });
  }
}
