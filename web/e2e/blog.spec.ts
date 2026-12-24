import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect, type Page } from '@playwright/test';
import { closeTabList, openTabList, pickLanguage } from './fixtures';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AREA_LABELS, CHANGELOG } from '../src/lib/changelog';
import { COVERAGE_AREAS } from '../src/lib/coverage/types';

/**
 * The blog at /blog.
 *
 * What makes this worth a browser rather than a unit test is the routing. The
 * site is a static bundle on GitHub Pages: there is no server that knows what
 * /blog/<slug> is, so `public/404.html` redirects to `/?route=<path>` and
 * App.svelte puts the address back with `replaceState`. Three things can only
 * be checked by driving that path — a shared deep link arriving cold, the
 * address bar staying on the post instead of being rewritten to /app/basic by
 * the editor's own URL sync, and the browser's back button.
 *
 * Tagging: `@smoke`, so CI's blocking job runs it. It sits with landing.spec.ts
 * conceptually but not by tag: the landing suite wedges the browser in CI (see
 * the note in .github/workflows/ci.yml), and these twelve cases passed there in
 * the run that proved it. Twelve fast cases over the blog are worth having
 * enforced; they are not worth attaching to a suite that cannot run yet.
 *
 * Run locally:
 *   npx playwright test --grep "@smoke blog"
 */

const SLUG = 'the-determinism-boundary';

async function expectChangelogMonths(page: Page, locale: (typeof BUILD_PUBLIC_LOCALES)[number]) {
  const months = [...new Set(CHANGELOG.map((entry) => entry.date.slice(0, 7)))];
  const sections = page.locator('.cl-timeline > .cl-month');
  await expect(sections).toHaveCount(months.length);
  for (const [index, month] of months.entries()) {
    const entries = CHANGELOG.filter((entry) => entry.date.startsWith(month));
    const section = sections.nth(index);
    await expect(section).toHaveAttribute('id', `m-${month}`);
    await expect(section.getByTestId('changelog-entry')).toHaveCount(entries.length);
    await expect(section.getByRole('heading', { level: 3 })).toHaveText(entries.map((entry) => entry.i18n[locale].title));
    const expected = entries.map((entry) => ({
      date: entry.date,
      groups: [...new Set(entry.areas)].map((area) => ({
        area,
        items: entry.i18n[locale].items.filter((_, index) => entry.areas[index] === area),
      })),
    }));
    await expect.poll(() => section.getByTestId('changelog-entry').evaluateAll((articles) => articles.map((article) => ({
      date: article.getAttribute('data-date'),
      groups: [...article.querySelectorAll('.cl-group')].map((group) => ({
        area: group.querySelector('h4')?.getAttribute('data-area'),
        items: [...group.querySelectorAll('li')].map((item) => item.textContent),
      })),
    })))).toEqual(expected);
  }
}

async function boot(page: Page, path: string, locale = 'en') {
  await page.addInitScript((l) => {
    try {
      localStorage.clear(); localStorage.setItem('stabileo-start-card', 'off'); localStorage.setItem('stabileo-panel-side', 'right'); localStorage.setItem('stabileo-panel-open', 'closed');
      localStorage.setItem('stabileo-lang', l);
      localStorage.setItem('stabileo-lang-manual', '1');
    } catch {
      /* private mode */
    }
  }, locale);
  await page.goto(path);
}

test.describe('blog', () => {
  for (const locale of BUILD_PUBLIC_LOCALES.filter((l) => l !== 'es')) {
    test(`@smoke the changelog page in ${locale}: every entry in its language, no raw key, and an alternate per published language`, async ({ page }) => {
      await boot(page, `/${locale}/changelog/`, locale);
      const weeks = page.getByTestId('changelog-entry');
      await expect(weeks).toHaveCount(CHANGELOG.length);
      await expectChangelogMonths(page, locale);
      await expect(weeks.first().getByRole('heading', { level: 3 })).toHaveText(CHANGELOG[0].i18n[locale].title);
      await expect(weeks.last().locator('li').first()).toHaveText(CHANGELOG.at(-1)!.i18n[locale].items[0]);
      expect(await page.locator('main, body').first().innerText()).not.toMatch(/\b(changelog|landing|blog)\.[a-zA-Z]/);
      const alts = await page.locator('link[rel="alternate"][hreflang]').evaluateAll((els) => els.map((e) => e.getAttribute('hreflang')).sort());
      expect(alts).toEqual([...BUILD_PUBLIC_LOCALES, 'x-default'].sort());
    });
  }

  test('@smoke the changelog page lists every entry since February by month, and filters by area', async ({ page }) => {
    await boot(page, '/es/changelog/', 'es');

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Historial de cambios de Stabileo');
    await expect(page.locator('nav .nav-links a[data-nav="blog"]')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('nav .nav-links [aria-current]')).toHaveCount(1);
    const weeks = page.getByTestId('changelog-entry');
    await expect(weeks).toHaveCount(CHANGELOG.length);
    await expect(weeks.first()).toHaveAttribute('data-date', CHANGELOG[0].date);
    await expect(weeks.first().getByRole('heading', { level: 3 })).toHaveText(CHANGELOG[0].i18n.es.title);
    await expect(weeks.first().getByRole('heading', { level: 4 }).first()).toHaveText(AREA_LABELS.es[CHANGELOG[0].areas[0]]);
    await expect(weeks.first().locator('li').first()).toHaveText(CHANGELOG[0].i18n.es.items[0]);
    await expect(page.getByRole('heading', { level: 2, name: 'Octubre de 2026' })).toBeVisible();
    await expectChangelogMonths(page, 'es');
    const total = CHANGELOG.reduce((n, e) => n + e.areas.length, 0);
    await expect(page.getByTestId('changelog-stats')).toContainText(`${total} cambios · desde febrero de 2026`);
    const chipCounts = await page.locator('.cl-filter .cl-chip-n').allInnerTexts();
    expect(chipCounts.reduce((n, c) => n + Number(c), 0), 'the area counts add up to the total').toBe(total);
    const first = weeks.last();
    await expect(first).toHaveAttribute('data-date', '2026-02-01');
    await expect(first.locator('time')).toHaveText(/feb\s*mes/);

    const shots = page.locator('.cl-shot img');
    await expect(shots).toHaveCount(CHANGELOG.filter((e) => e.shot).length);
    await expect(shots.first()).toHaveAttribute('src', `/screenshots/${CHANGELOG.find((e) => e.shot)!.shot!.base}-1600.webp`);
    await shots.first().scrollIntoViewIfNeeded();
    await expect.poll(() => shots.first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

    const edu = CHANGELOG.filter((e) => e.areas.includes('edu'));
    await page.getByRole('button', { name: /^Educativo/ }).click();
    await expect(weeks).toHaveCount(edu.length);
    await expect(weeks.first().getByRole('heading', { level: 4 })).toHaveText(['Educativo']);
    const eduChanges = edu.reduce((n, e) => n + e.areas.filter((a) => a === 'edu').length, 0);
    await expect(page.getByRole('button', { name: /^Educativo/ }).locator('.cl-chip-n')).toHaveText(String(eduChanges));
    await expect(page.getByTestId('changelog-stats')).toContainText(`${eduChanges} cambios`);
    await page.getByRole('button', { name: 'Todo' }).click();
    await expect(weeks).toHaveCount(CHANGELOG.length);
  });

  test('@smoke renders the index at /blog', async ({ page }) => {
    await boot(page, '/blog');

    await expect(page.locator('.landing.blog')).toBeVisible();
    await expect(page.locator('.landing.blog h1')).toHaveText('Blog');
    await expect(page.locator('.post-card')).not.toHaveCount(0);
    // The three index pages used to share one title, which made them
    // indistinguishable in a result list. Each names its language's copy now.
    await expect(page).toHaveTitle(/Blog — notes on the solver/);
    // The application is not loaded behind it: the public pages render on their own
    // (Root.svelte), and the application and its engine load on the first app route.
    await expect(page.locator('.app-container')).toHaveCount(0);
  });

  test('@smoke every card on the index shows its cover', async ({ page }) => {
    await boot(page, '/blog');

    const cards = page.locator('.post-card');
    await expect(cards).not.toHaveCount(0);
    const count = await cards.count();
    for (let i = 0; i < count; i++) {
      const cover = cards.nth(i).locator('.post-cover');
      await cover.scrollIntoViewIfNeeded();
      const box = await cover.boundingBox();
      expect(box!.height, `card ${i} cover height`).toBeGreaterThan(80);
      if (['drawing', 'release'].includes((await cover.getAttribute('data-cover')) ?? '')) {
        await expect(cover.locator('svg')).toBeVisible();
      } else {
        await expect
          .poll(() => cover.locator('img:visible').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), { message: `card ${i} image` })
          .toBe(true);
      }
    }
    const stems = await page.locator('.post-cover img:visible').evaluateAll((imgs) => imgs.map((img) => (img as HTMLImageElement).currentSrc.replace(/-(800|1600)\.\w+$/, '')));
    expect(new Set(stems).size).toBe(stems.length);
  });

  test('@smoke the index searches, filters and lists its posts', async ({ page }) => {
    await boot(page, '/es/blog', 'es');
    await expect(page.locator('#prerender')).toHaveCount(0);
    const cards = page.locator('#app .post-card');
    await expect(cards).not.toHaveCount(0);
    const all = await cards.count();
    await page.getByTestId('blog-search').fill('Bredt');
    await expect(cards.first()).toHaveAttribute('data-slug', 'torsion-bredt-saint-venant');
    expect(await cards.count()).toBeLessThan(all);
    await expect(page.getByTestId('blog-count')).toContainText(String(await cards.count()));

    await page.getByTestId('blog-view-list').click();
    await expect(page.getByTestId('blog-view-list')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#app .post-row').first()).toHaveAttribute('data-slug', 'torsion-bredt-saint-venant');

    await page.getByTestId('blog-search').fill('zzzz sin resultados');
    await expect(page.getByTestId('blog-empty')).toBeVisible();

    await page.getByRole('button', { name: 'Limpiar filtros' }).click();
    await expect(page.locator('#app .post-row')).toHaveCount(all);
    await page.getByTestId('blog-order').selectOption('oldest');
    const dates = await page.locator('#app .post-row time').evaluateAll((els) => els.map((e) => e.getAttribute('datetime') ?? ''));
    expect(dates).toEqual([...dates].sort());
    await page.getByTestId('blog-view-cards').click();
    await page.getByTestId('blog-order').selectOption('newest');
    await expect(cards).toHaveCount(all);
  });

  test('@smoke opens a post and keeps its address', async ({ page }) => {
    await boot(page, '/blog');

    // By slug, not by position: the index is newest-first, so "the first card"
    // is whatever was published last.
    await page.locator(`.post-card[data-slug="${SLUG}"] .post-card-title`).click();

    await expect(page.locator('.post-title')).toBeVisible();
    // The editor syncs the URL to its own mode on every render. If that sync
    // ever stops excluding the blog, the page will be right and the address
    // will say /app/basic — which is the link a reader copies.
    await expect(page).toHaveURL(new RegExp(`/blog/${SLUG}/$`));
    await expect(page).toHaveTitle(/— Stabileo$/);
  });

  for (const slug of ['jaie-2026-talk', 'tiic-2026-second-place', 'tiic-2026-companies']) {
    test(`@smoke the ${slug} post shows its photos, loaded and described`, async ({ page }) => {
      await boot(page, `/blog/${slug}`);
      await expect(page.locator('.post-title')).toBeVisible();
      const photos = page.locator('.post-photo img');
      await expect(photos).toHaveCount(2);
      for (const img of await photos.all()) {
        await img.scrollIntoViewIfNeeded();
        await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBeGreaterThan(0);
        expect((await img.getAttribute('alt'))?.length).toBeGreaterThan(20);
        expect(await img.evaluate((el: HTMLImageElement) => el.currentSrc)).toMatch(/\/photos\/[a-z0-9-]+-(800|1600)\.(avif|webp)$/);
      }
      await expect(page.locator('.post-photo figcaption').first()).not.toBeEmpty();
    });
  }

  test('@smoke the stabileo-ai-from-dxf post shows its clip silent, looping and with a poster', async ({ page }) => {
    await boot(page, '/blog/stabileo-ai-from-dxf');
    await expect(page.locator('.post-title')).toBeVisible();
    const video = page.locator('.post-video');
    await expect(video).toHaveCount(1);
    // Playwright's Chromium has no H.264 decoder, so this checks what the page
    // promises (silent, looping, inline, described) and that both files are served.
    expect(await video.evaluate((el: HTMLVideoElement) => [el.muted, el.loop, el.playsInline])).toEqual([true, true, true]);
    expect((await video.getAttribute('aria-label'))?.length).toBeGreaterThan(20);
    for (const attr of ['src', 'poster']) {
      const url = await video.getAttribute(attr);
      expect(url).toMatch(/^\/videos\/[a-z0-9/-]+(\.mp4|-poster\.webp)$/);
      expect((await page.request.get(url!)).status()).toBe(200);
    }
    await expect(page.locator('.post-shot figcaption').first()).not.toBeEmpty();
  });

  test('@smoke a cold deep link renders the post', async ({ page }) => {
    // How a shared link arrives in production: 404.html hands the path over as
    // ?route=, and App.svelte restores it.
    await boot(page, `/?route=%2Fblog%2F${SLUG}`);

    await expect(page.locator('.post-title')).toBeVisible();
    /*
     * No trailing slash required here, and that is deliberate. This route
     * carries no language prefix — it is the shape links handed out before
     * the prefixes existed — and App.svelte restores those verbatim rather
     * than rewriting somebody's saved address. A PREFIXED route is
     * normalised through publicHref; see the case below.
     */
    await expect(page).toHaveURL(new RegExp(`/blog/${SLUG}/?$`));

    /*
     * The same handoff WITH a language prefix — the form the site published
     * before the slashes and that people already hold. That one IS normalised
     * through publicHref, so the address bar and the page's own canonical do
     * not disagree.
     *
     * Folded into this test rather than given its own, on purpose: one browser
     * runs all 327 e2e cases with `workers: 1`, and it wedges near the end with
     * `browser.newContext: Test ended`. Every added case brings that forward.
     * Two navigations in one context cost nothing; a second test costs a
     * context. See the note in .github/workflows/ci.yml.
     */
    await page.goto(`/?route=%2Fes%2Fblog%2F${SLUG}`);
    await expect(page.locator('.post-title')).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/es/blog/${SLUG}/$`));
  });

  test('@smoke the browser back button returns to the post', async ({ page }) => {
    await boot(page, `/blog/${SLUG}`);
    await expect(page.locator('.post-title')).toBeVisible();

    await page.locator('.post-back').click();
    await expect(page.locator('.post-card')).not.toHaveCount(0);

    await page.goBack();
    await expect(page.locator('.post-title')).toBeVisible();
  });

  test('@smoke an unknown slug says so instead of rendering nothing', async ({ page }) => {
    await boot(page, '/blog/no-such-post');

    await expect(page.locator('.blog-head h1')).toHaveText('That post does not exist.');
    await expect(page.locator('.post-title')).toHaveCount(0);
  });

  test('@smoke a nested address is a missing post, not the index', async ({ page }) => {
    // App.svelte routes anything under /blog/ here, so this address IS the
    // blog's to answer. It used to answer with the INDEX: the slug pattern
    // required a single segment, missed entirely, and fell through to the
    // "no slug" branch — which draws a working-looking page under an address
    // that promised a post.
    await boot(page, '/blog/no-such-post/and-deeper');

    await expect(page.locator('.blog-head h1')).toHaveText('That post does not exist.');
    await expect(page.locator('.post-card')).toHaveCount(0);
  });

  test('@smoke the post reads in each offered language', async ({ page }) => {
    const first: Record<string, string> = {
      en: 'The determinism boundary: why an AI agent must not do the arithmetic',
      es: 'La frontera de determinismo: por qué un agente de IA no debe calcular',
      pt: 'A fronteira de determinismo: por que um agente de IA não deve calcular',
    };
    for (const [locale, title] of Object.entries(first)) {
      await boot(page, `/blog/${SLUG}`, locale);
      await expect(page.locator('.post-title')).toHaveText(title);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
    }
  });

  /**
   * Switching language has to move the ADDRESS, not only the text.
   *
   * This is the defect multilingual sites ship most often: the page translates
   * and the URL keeps naming the language you left, so what the reader copies,
   * shares and what a crawler stores all disagree with what is on screen. It
   * is asserted in both directions and on all three surfaces because a
   * one-directional fix reads as working right up until someone goes back.
   */
  const TITLES = {
    en: 'The determinism boundary: why an AI agent must not do the arithmetic',
    es: 'La frontera de determinismo: por qué un agente de IA no debe calcular',
    pt: 'A fronteira de determinismo: por que um agente de IA não deve calcular',
  } as const;

  for (const [from, to] of [['pt', 'es'], ['es', 'pt'], ['en', 'es']] as const) {
    test(`@smoke a post switched from ${from} to ${to} moves both the page and the URL`, async ({ page }) => {
      await boot(page, `/${from}/blog/${SLUG}`);
      await expect(page.locator('.post-title')).toHaveText(TITLES[from]);

      await pickLanguage(page, 'nav-lang', to);

      await expect(page.locator('.post-title')).toHaveText(TITLES[to]);
      await expect(page).toHaveURL(new RegExp(`/${to}/blog/${SLUG}/$`));
      await expect(page.locator('html')).toHaveAttribute('lang', to);
      // The picker reports where you are, not where you were.
      await expect(page.getByTestId('nav-lang')).toHaveAttribute('data-value', to);
    });
  }

  test('@smoke the blog index switches language too, body and all', async ({ page }) => {
    // The index's h1 is the word "Blog" in all three languages, so asserting
    // the heading would pass on a page that never translated. The lead does
    // the work here.
    await boot(page, '/es/blog');
    const lead = page.locator('.landing.blog .lead');
    await expect(lead).toContainText(/verificaciones normativas/i);

    await pickLanguage(page, 'nav-lang', 'en');

    await expect(page).toHaveURL(/\/en\/blog\/$/);
    await expect(lead).toContainText(/code checks/i);
    await expect(page.locator(`.post-card[data-slug="${SLUG}"] .post-card-title`)).toHaveText(TITLES.en);
  });

  test('@smoke the browser back button undoes a language switch', async ({ page }) => {
    /*
     * Booted on the slashed address on purpose. In production the host 301s
     * `/pt/blog/x` to it before the application loads, so that is the URL a
     * reader is ever on; `vite preview` serves both, so booting unslashed
     * here would test a state the site cannot actually be in — and then
     * `goBack` would return to it.
     */
    await boot(page, `/pt/blog/${SLUG}/`);
    await expect(page.locator('#prerender')).toHaveCount(0);
    await pickLanguage(page, 'nav-lang', 'es');
    await expect(page).toHaveURL(new RegExp(`/es/blog/${SLUG}/$`));

    await page.goBack();

    await expect(page).toHaveURL(new RegExp(`/pt/blog/${SLUG}/$`));
    await expect(page.locator('.post-title')).toHaveText(TITLES.pt);
  });

  test('@smoke the URL wins over a stored preference', async ({ page }) => {
    // Someone whose last choice was Spanish opens a Portuguese link they were
    // sent. They must get the page they were sent, not the one they last read.
    await boot(page, `/pt/blog/${SLUG}`, 'es');
    await expect(page.locator('.post-title')).toHaveText(TITLES.pt);
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt');
  });

  test('@smoke an unprefixed link still opens the post', async ({ page }) => {
    // Every link shared before the prefixes existed looks like this.
    await boot(page, `/blog/${SLUG}`, 'es');
    await expect(page.locator('.post-title')).toHaveText(TITLES.es);
  });

  test('@smoke the embedded editor waits to be asked, then shows the post’s own numbers', async ({ page }) => {
    /*
     * The landing carried an embed like this once and it taught two lessons:
     * a second application booting on every visit, and an iframe under the
     * pointer swallowing the wheel. So the first assertion here is that
     * nothing loads until someone asks for it.
     *
     * The second is the one that makes the embed worth having: the figures on
     * screen are the figures in the prose. If the fixture, the solver or the
     * text ever drift apart, this fails.
     */
    await boot(page, '/es/blog/torsion-bredt-saint-venant');

    const embed = page.locator('.post-embed');
    await embed.scrollIntoViewIfNeeded();
    await expect(embed.locator('iframe')).toHaveCount(0);
    await expect(embed.locator('.post-embed-start')).toBeVisible();

    await embed.locator('.post-embed-start').click();
    await expect(embed.locator('iframe')).toHaveCount(1);

    const app = page.frameLocator('.post-embed iframe');
    // The model is the one the post describes: a tube under 1 kN·m.
    await expect(app.locator('body')).toContainText('1.00', { timeout: 45_000 });
    // And the three theories, with the two values the table quotes.
    await expect(app.locator('body')).toContainText('Cauchy', { timeout: 45_000 });
    await expect(app.locator('body')).toContainText('13.34');
    await expect(app.locator('body')).toContainText('12.73');
  });

  test('@smoke the STAAD.Pro page links the samples it compares, and a link opens one in PRO', async ({ page }) => {
    await boot(page, '/en/staad-pro-alternative/', 'en');
    const links = page.locator('.post-link a[href^="/app/pro?example="]');
    await expect(links).toHaveCount(4);
    expect(await links.evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(
      ['06', '02', '07', '05'].map((n) => `/app/pro?example=validation-${n}`),
    );
    await expect(links.first()).toHaveAttribute('target', '_blank');

    await page.goto('/app/pro?example=validation-06&e2e=1');
    await expect(page.getByTestId('tab-switcher').locator('.mts-name')).toHaveText(/Validación 06/, { timeout: 30_000 });
    await expect.poll(() => page.evaluate(() => window.__stabileo?.elementIds().length ?? 0), { timeout: 30_000 }).toBe(25);
  });

  test('@smoke the coverage page counts each area from what is published', async ({ page }) => {
    await boot(page, '/en/coverage/', 'en');
    await expect(page.locator('.coverage-card')).toHaveCount(COVERAGE_AREAS.length);
    await expect(page.locator('[data-area="languages"] .coverage-total')).toHaveText(`${BUILD_PUBLIC_LOCALES.length} languages`);
    await expect(page.locator('[data-area="languages"] [data-state="available"] li')).toHaveCount(BUILD_PUBLIC_LOCALES.length);
    await expect(page.locator('[data-area="languages"] [data-state="available"]')).toContainText('Spanish');
    await expect(page.locator('[data-area="concrete"] [data-state="available"]')).toContainText('ACI 318-19');
    await expect(page.locator('[data-area="steel"] [data-state="available"]')).toContainText('CIRSOC 301-2018');
    await expect(page.locator('[data-area="sections"] .coverage-total')).toHaveText(/^[\d,]+ sections · Fully verified: [\d,]+$/);
    await expect(page.locator('[data-area="concrete"] [data-state="available"] li', { hasText: 'CIRSOC 201-2025' }).locator('.coverage-chip-state')).toHaveText('Verified');
    await expect(page.locator('[data-area="concrete"] [data-state="available"] li', { hasText: 'ACI 318-19' }).locator('.coverage-chip-state')).toHaveText('Validation pending');

    const map = page.locator('[data-testid="coverage-map"]');
    await expect(map.locator('path[data-country="AR"]')).toHaveAttribute('fill', 'var(--cov-available)');
    await expect(map.locator('path[data-country="NG"]')).not.toHaveAttribute('fill', 'var(--wm-empty)');
    const concrete = page.locator('[data-area-option="concrete"]');
    await expect(async () => {
      await concrete.click();
      await expect(concrete).toHaveAttribute('aria-checked', 'true', { timeout: 1_000 });
    }).toPass();
    await expect(map.locator('path[data-country="FR"]')).toHaveAttribute('fill', 'var(--cov-available)');
    await expect(map.locator('path[data-country="NG"]')).toHaveAttribute('fill', 'var(--wm-empty)');

    await boot(page, '/es/coverage/', 'es');
    await expect(page.locator('[data-area="languages"] [data-state="available"]')).toContainText('Inglés');
    await expect(page.locator('[data-area="sections"] [data-state="available"]')).toContainText('Argentina');
  });

  test('@smoke a STAAD.Pro link keeps the open project and opens its model in a PRO tab of its own', async ({ context }) => {
    const first = await context.newPage();
    await first.clock.install();
    await first.goto('/app/basic?example=portal-frame&e2e=1');
    await expect(first.getByTestId('tab-switcher').locator('.mts-name')).toHaveText(/Portal Frame/, { timeout: 30_000 });
    await first.clock.fastForward(31_000);
    await expect.poll(() => first.evaluate(() => localStorage.getItem('stabileo-workspace') ?? '')).toContain('Portal Frame');
    await first.close();

    const page = await context.newPage();
    await page.goto('/app/pro?example=validation-06&e2e=1');
    await expect(page.getByTestId('tab-switcher').locator('.mts-name')).toHaveText(/Validación 06/, { timeout: 30_000 });
    await openTabList(page);
    await expect(page.getByTestId('tab-switcher-row').filter({ hasText: /Portal Frame/ })).toHaveCount(1);
    await closeTabList(page);
    await expect(page).toHaveURL(/\/app\/pro/);
    await expect.poll(() => page.evaluate(() => window.__stabileo?.elementIds().length ?? 0), { timeout: 30_000 }).toBe(25);
  });

  test('@smoke the CIRSOC post opens PRO on the check it describes', async ({ page }) => {
    /*
     * The other half of the embed contract: this post's subject lives in PRO's
     * design workflow, not in Basic's section panel, so it opens `/app/pro`.
     *
     * The caption names the three buttons the reader has to press, and the
     * editor inside the frame runs in the reader's language — so the caption
     * has to name them in that language too. An English caption on a Spanish
     * page sends someone hunting for a button that says something else.
     */
    /*
     * Booted explicitly in Spanish. `boot`'s init script runs in EVERY frame,
     * the embedded editor included, so leaving the default would have the
     * harness itself force the iframe into English and then assert it is not.
     */
    await boot(page, '/es/blog/verificacion-flexion-cirsoc-201', 'es');

    const embed = page.locator('.post-embed');
    await embed.scrollIntoViewIfNeeded();
    await expect(embed.locator('iframe')).toHaveCount(0);

    const caption = await embed.locator('figcaption').innerText();
    expect(caption).toContain('Calcular solicitaciones');
    /*
     * «Calcular acero requerido», not «Verificar según norma».
     *
     * H2 renamed this command, and the rename is the correction: `runCodeCheck` reads results,
     * demands and the code adapter and never looks at a provided bar — it publishes what the
     * CODE REQUIRES. Sitting in a group labelled "Verify", ahead of "Design", it said the
     * reinforcement had been checked before any existed.
     *
     * This caption had ALREADY worked around the old name in prose — "hasta que no hay barras
     * no hay nada que verificar" — which is the same point the rename makes structurally. The
     * post now names the button for what it does and keeps the explanation.
     */
    expect(caption).toContain('Calcular acero requerido');
    // «Size…» is the one design command of interface A (it was «Diseñar todo»).
    expect(caption).toContain('Dimensionar…');

    await embed.locator('.post-embed-start').click();
    await expect(embed.locator('iframe')).toHaveAttribute('src', /\/app\/pro\?/);

    const app = page.frameLocator('.post-embed iframe');
    // Design is off in a fresh browser: the link asks, and nothing of design is on until the
    // reader answers. The caption names the answer, in this language.
    expect(caption).toContain('Activar el diseño en esta visita');
    const ask = app.getByTestId('toast-enable-design-link');
    await expect(ask).toHaveText('Activar el diseño en esta visita', { timeout: 45_000 });
    await expect(app.getByTestId('pr-stage-design')).toHaveCount(0);
    await ask.click();
    await expect(app.locator('body')).toContainText('CIRSOC 201', { timeout: 45_000 });
    // The buttons the caption promises are really there, in this language.
    await expect(app.getByTestId('cmd-compute-demands')).toHaveText('Calcular solicitaciones');
    await expect(app.getByTestId('cmd-code-check')).toHaveText('Calcular acero requerido');
  });

  /*
   * The caption promises a RESULT, not just two labelled buttons — and that is
   * the half that broke. It used to name two buttons and quote D/C = 0.81; the
   * two buttons leave the table reading "no reinforcement / not verified", and
   * 0.81 never appeared on screen at all. Asserting the labels exist could not
   * catch that. This runs the flow the caption describes, to the end, and reads
   * the number back.
   */
  test('@slow the CIRSOC embed reaches the state its caption promises', async ({ page }) => {
    test.slow();
    await boot(page, '/es/blog/verificacion-flexion-cirsoc-201', 'es');

    const embed = page.locator('.post-embed');
    await embed.scrollIntoViewIfNeeded();
    // The numbers read back below are the ones the caption quotes.
    const caption = await embed.locator('figcaption').innerText();
    expect(caption).toContain('D/C = 0,94');
    expect(caption).toContain('Gobierna la armadura máxima en el tramo (Max steel (span))');
    await embed.locator('.post-embed-start').click();

    const app = page.frameLocator('.post-embed iframe');
    // The reader's answer to the link's question first: design is off in a fresh browser.
    await app.getByTestId('toast-enable-design-link').click({ timeout: 60_000 });
    await expect(app.locator('body')).toContainText('CIRSOC 201', { timeout: 60_000 });

    // Exactly the three presses the caption asks for, in its order. Each wait is
    // the toolbar's own disabled state — the workflow's real gate: code check arms
    // only once demands exist and the previous run is no longer busy. A bare
    // `toBeVisible` on the body would wait on nothing.
    await app.getByTestId('cmd-compute-demands').click();
    await expect(app.getByTestId('cmd-code-check')).toBeEnabled({ timeout: 60_000 });
    await app.getByTestId('cmd-code-check').click();
    await expect(app.getByTestId('cmd-autodesign')).toBeEnabled({ timeout: 60_000 });
    await app.getByTestId('cmd-autodesign').click();
    await app.getByTestId('desk-run').click();

    const table = app.locator('body');
    for (const id of [1, 2]) {
      const row = app.getByTestId('design-row-' + id);
      await expect(app.getByTestId('row-util-' + id)).toHaveText('0.94', { timeout: 90_000 });
      await expect(row).toHaveAttribute('data-util', '0.935');
      await expect(app.getByTestId('row-status-' + id)).toContainText('Verificada');
      await expect(row.getByText('Max steel (span)', { exact: true })).toBeVisible();
    }
    await expect(table).not.toContainText('sin armadura');
  });

  /*
   * The kinematic embed, checked the way the CIRSOC one had to be: by driving
   * it to the end and reading the panel back, not by asserting a button exists.
   *
   * Two real defects were found this way while writing the post. The fixture
   * was missing `plates`, which threw inside the example loader and was
   * swallowed by an empty catch — the model half-loaded and the deep link
   * never ran. And `?kin=1` raised the panel flag without opening the Advanced
   * tab that hosts the report on desktop Basic, so it worked on a phone and
   * did nothing on a laptop.
   */
  test('@slow the kinematic embed reaches the state its caption promises', async ({ page }) => {
    test.slow();
    await boot(page, '/es/blog/conceptual-side-advanced-tools', 'es');

    const embed = page.locator('.post-embed');
    await embed.scrollIntoViewIfNeeded();
    await embed.locator('.post-embed-start').click();
    await expect(embed.locator('iframe')).toHaveAttribute('src', /example=hidden-mechanism&kin=1/);

    const app = page.frameLocator('.post-embed iframe');
    // The report is docked in the Advanced tab; if the deep link fails to open
    // it, nothing below this line can pass.
    // 'Avanzado' in the DOM; the ribbon uppercases it in CSS.
    await expect(app.getByTestId('bp-title')).toHaveText(/^Avanzado\s*›\s*Análisis cinemático$/, { timeout: 60_000 });

    const body = app.locator('body');
    await expect(body).toContainText('GH = 3×2 + 3 − 3×3 − 0 = 0');
    /*
     * Generous timeouts on the rank check, and the reason is worth keeping.
     *
     * Step 3 needs the WASM engine, and `?kin=1` opens the panel before it has
     * loaded. The panel says "not verified yet" and retries until the engine
     * arrives — so this waits for the answer rather than for the first paint.
     * CI failed here once with the panel claiming the structure was STABLE,
     * which was the bug this timeout must not hide: see rankChecked in
     * kinematic-report.ts.
     */
    await expect(body).toContainText('NO suficiente', { timeout: 30_000 });
    await expect(body).toContainText('1 modo de mecanismo', { timeout: 30_000 });
    // And it must never have settled on the opposite claim.
    await expect(body).not.toContainText('La estructura es estable');
    // The verdict the post's table quotes, in the words the panel uses.
    await expect(body).toContainText('no se puede resolver');
  });

  test('@smoke a post marks Blog as the current section, and its Blog item goes back to the index', async ({ page }) => {
    await boot(page, `/es/blog/${SLUG}`, 'es');
    await expect(page.locator('#prerender')).toHaveCount(0);
    const blog = page.locator('nav.site-header [data-nav="blog"]');
    await expect(blog).toHaveText('Blog');
    await expect(blog).toHaveAttribute('aria-current', 'page');
    // A real href, so it is crawlable and middle-clickable, not a button.
    await expect(blog).toHaveAttribute('href', '/es/blog/');
    await blog.click();
    await expect(page).toHaveURL(/\/es\/blog\/$/);
    await expect(page.locator('.post-card')).not.toHaveCount(0);
  });


  test('@smoke a post describes itself to a search engine', async ({ page }) => {
    // The byline on screen is prose; this is the only machine-readable
    // statement of who wrote the post and when. Without it a result is a page
    // of text; with it, it can carry an author and a date.
    await boot(page, `/es/blog/${SLUG}`);

    const raw = await page.locator('script[type="application/ld+json"]').textContent();
    const graph = JSON.parse(raw!)['@graph'] as Array<Record<string, any>>;
    const data = graph.find((n) => n['@type'] === 'BlogPosting')!;
    expect(data.inLanguage).toBe('es');
    expect(data.datePublished).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(data.dateModified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(data.author.map((a: { name: string }) => a.name)).toContain('Bautista Chesta');
    // It must claim the address it is actually served at, in this language.
    expect(data.url).toBe(`https://stabileo.com/es/blog/${SLUG}/`);
    expect(data.mainEntityOfPage['@id']).toBe(data.url);
    // A breadcrumb from the home page through the blog to the post.
    const crumbs = graph.find((n) => n['@type'] === 'BreadcrumbList')!;
    expect(crumbs.itemListElement.map((i: { item: string }) => i.item)).toEqual([
      'https://stabileo.com/es/', 'https://stabileo.com/es/blog/', data.url,
    ]);
    // Open Graph calls it an article, with its date.
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'article');
    await expect(page.locator('meta[property="article:published_time"]')).toHaveAttribute('content', data.datePublished);
  });

  test('@smoke a post served by the fallback never states the landing structured data while its code loads', async ({ page }) => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const chunk = /\/assets\/BlogPage-[^/]+\.js$/;
    await page.route(chunk, async (route) => {
      await gate;
      await route.continue();
    });
    const held = page.waitForRequest(chunk);
    await boot(page, `/es/blog/${SLUG}`, 'es');
    await held;
    const graphs = () => page.locator('script[type="application/ld+json"]').evaluateAll((els) =>
      els.map((e) => (JSON.parse(e.textContent ?? '{}')['@graph'] ?? []).map((n: { '@type': string }) => n['@type'])));
    expect((await graphs()).flat()).not.toContain('SoftwareApplication');
    release();
    await expect.poll(async () => (await graphs()).flat()).toContain('BlogPosting');
    expect((await graphs()).flat()).not.toContain('SoftwareApplication');
  });

  test('@smoke the index is not an article, and the post is not the homepage', async ({ page }) => {
    // Two mistakes that look like nothing and cost the whole point of the
    // exercise: structured data on a page that is not an article, and a
    // canonical that hands a post's credit to the front page.
    await boot(page, '/es/blog');
    // The index states itself as the blog, not as an article.
    const index = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!)['@graph'];
    const types = index.map((n: { '@type': string }) => n['@type']).sort();
    expect(types).toEqual(['Blog', 'BreadcrumbList', 'Organization', 'Organization', 'Organization', 'WebSite']);
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'website');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://stabileo.com/es/blog/',
    );

    await boot(page, `/pt/blog/${SLUG}`);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      `https://stabileo.com/pt/blog/${SLUG}/`,
    );
    // And it points at its siblings, which is how they get discovered at all.
    const alts = await page
      .locator('link[rel="alternate"][hreflang]')
      .evaluateAll((els) => els.map((e) => `${e.getAttribute('hreflang')} ${e.getAttribute('href')}`).sort());
    // The languages the post is written in: the three it is published in, and any whose translation file exists.
    const written = ['en', 'es', 'pt', ...['de', 'fr', 'tr', 'hu', 'it', 'zh', 'nl', 'ru', 'id', 'ja', 'vi', 'ko', 'pl'].filter((l) =>
      existsSync(fileURLToPath(new URL(`../src/lib/blog/translations/${l}/${SLUG}.ts`, import.meta.url))))];
    expect(alts).toEqual([
      ...[...BUILD_PUBLIC_LOCALES].sort().filter((l) => written.includes(l)).map((l) => `${l} https://stabileo.com/${l}/blog/${SLUG}/`),
      // x-default names the English version of THIS POST. English because the
      // root declares /en as its canonical, so pointing the default at the
      // root would name a URL that is not canonical for itself — and this
      // post's path because a default that jumps to the home page sends every
      // unmatched reader away from the thing they were about to be shown.
      `x-default https://stabileo.com/en/blog/${SLUG}/`,
    ].sort());
  });

  test('@smoke the tables render as tables, with every row filled', async ({ page }) => {
    await boot(page, `/blog/${SLUG}`);

    const tables = page.locator('.post-table');
    await expect(tables).toHaveCount(2);

    const first = tables.first();
    const cols = await first.locator('thead th').count();
    const widths = await first.locator('tbody tr').evaluateAll((rows) =>
      rows.map((r) => r.querySelectorAll('th,td').length),
    );
    expect(widths.every((w) => w === cols)).toBe(true);

    // The demand rises when the section grows — the whole argument of the post.
    await expect(first).toContainText('80.8');
    await expect(first).toContainText('105.6');
  });

  test('@smoke no horizontal overflow at the QA widths', async ({ page }) => {
    // A seven-column table on a phone must scroll inside its own box. If it
    // ever widens the document instead, the whole article slides sideways.
    for (const width of [390, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await boot(page, `/blog/${SLUG}`);
      await expect(page.locator('.post-title')).toBeVisible();
      const overflow = await page.evaluate(() => {
        const el = document.querySelector('.landing.blog') as HTMLElement;
        return { scroll: el.scrollWidth, client: el.clientWidth };
      });
      expect(overflow.scroll, `overflows at ${width}px`).toBeLessThanOrEqual(overflow.client + 1);
    }
  });

  test('@smoke the hero carries a quiet way in, on the first screen', async ({ page }) => {
    await boot(page, '/');

    const link = page.locator('.landing .hero-blog');
    await expect(link).toBeVisible();
    await expect(link).toHaveText(/read our blog/i);
    await expect(page.locator('.landing .hero-ctas .btn-primary')).toHaveCount(1);
    await expect(page.locator('.landing .hero-ctas .hero-blog')).toHaveCount(0);

    await link.click();
    await expect(page).toHaveURL(/\/blog\/$/);
    await expect(page.locator('.post-card')).not.toHaveCount(0);
  });

  test('@smoke the landing offers a way in, at the foot of the deck', async ({ page }) => {
    await boot(page, '/');

    const section = page.locator('.landing section[data-section="blog"]');
    await section.scrollIntoViewIfNeeded();
    await expect(section).toBeVisible();

    await section.locator('.btn-primary').click();
    await expect(page).toHaveURL(/\/blog\/$/);
    await expect(page.locator('.post-card')).not.toHaveCount(0);
  });

  test('@smoke the latest post arrives on the landing without covering its way out', async ({ page }) => {
    for (const width of [390, 820]) {
      await page.setViewportSize({ width, height: 900 });
      await boot(page, '/');
      const section = page.locator('.landing section[data-section="blog"]');
      await section.scrollIntoViewIfNeeded();
      await expect(section.locator('.blog-card')).toHaveCount(3);
      const latest = section.locator('.blog-grid');
      await expect(latest).toBeVisible();
      await expect(section.locator('.blog-card h3').first()).not.toBeEmpty();

      const button = section.locator('.btn-primary');
      const [card, link, box] = await Promise.all([latest.boundingBox(), button.boundingBox(), section.boundingBox()]);
      expect(card!.y + card!.height, `card covers the index link at ${width}px`).toBeLessThanOrEqual(link!.y);
      expect(link!.y + link!.height, `index link leaves its section at ${width}px`).toBeLessThanOrEqual(box!.y + box!.height);
      const overflow = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
      expect(overflow.scroll, `overflows at ${width}px`).toBeLessThanOrEqual(overflow.client + 1);
    }
  });

  test('@smoke the editor opens the blog in place', async ({ page }) => {
    await boot(page, '/app/');
    await page.waitForFunction(() => document.querySelector('.app-container') !== null);

    await page.evaluate(() => window.dispatchEvent(new CustomEvent('stabileo-navigate', { detail: '/blog' })));

    await expect(page).toHaveURL(/\/blog\/?$/);
    await expect(page.locator('.post-card')).not.toHaveCount(0);
    await expect(page.locator('.app-container')).toHaveClass(/hidden-behind-landing/);
  });

  test('@smoke the editor is one click away and leaves the blog behind', async ({ page }) => {
    await boot(page, `/blog/${SLUG}`);

    await page.locator('#app .site-header .nav-actions .btn-primary').click();

    await expect(page.locator('.landing.blog')).toHaveCount(0);
    await expect(page.locator('.app-container')).not.toHaveClass(/hidden-behind-landing/);
    await expect(page).toHaveURL(/\/app\//);
  });
});
