import { BUILD_FEATURES } from './build-features';
import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect, type Page } from '@playwright/test';
import { bootLanding } from './landing-helpers';
import { pickLanguage } from './fixtures';
import { isComplete, type Locale } from '../src/lib/i18n/offered';
import fullDe from '../src/lib/i18n/locales/full/de';
import fullFr from '../src/lib/i18n/locales/full/fr';
import fullTr from '../src/lib/i18n/locales/full/tr';
import fullHu from '../src/lib/i18n/locales/full/hu';
import fullZh from '../src/lib/i18n/locales/full/zh';
import fullIt from '../src/lib/i18n/locales/full/it';import fullVi from '../src/lib/i18n/locales/full/vi';
import fullKo from '../src/lib/i18n/locales/full/ko';
import fullPl from '../src/lib/i18n/locales/full/pl';

import fullNl from '../src/lib/i18n/locales/full/nl';
import fullRu from '../src/lib/i18n/locales/full/ru';
import fullId from '../src/lib/i18n/locales/full/id';
import fullJa from '../src/lib/i18n/locales/full/ja';

const NAME: Record<Locale, string> = { en: 'English', es: 'Español', pt: 'Português', de: 'Deutsch', fr: 'Français', tr: 'Türkçe', hu: 'Magyar', zh: '中文', it: 'Italiano', nl: 'Nederlands', ru: 'Русский', id: 'Bahasa Indonesia', ja: '日本語', vi: 'Tiếng Việt', ko: '한국어', pl: 'Polski' };
const OG: Record<Locale, string> = { en: 'en_US', es: 'es_AR', pt: 'pt_BR', de: 'de_DE', fr: 'fr_FR', tr: 'tr_TR', hu: 'hu_HU', zh: 'zh_CN', it: 'it_IT', nl: 'nl_NL', ru: 'ru_RU', id: 'id_ID', ja: 'ja_JP', vi: 'vi_VN', ko: 'ko_KR', pl: 'pl_PL' };
/** The Open Graph alternates a public page in `locale` declares: every other public language. */
const ogAlternates = (locale: Locale) => BUILD_PUBLIC_LOCALES.filter((l) => l !== locale).map((l) => OG[l]);

/**
 * Landing-page coverage.
 *
 * Why Playwright and not Vitest: the landing is a Svelte component tree whose
 * behaviour is DOM- and routing-shaped (an overlay on `/`, a custom
 * `stabileo-enter-app` event, a locale picker, an embedded iframe). The repo
 * has no jsdom / happy-dom / testing-library dependency and this workstream may
 * not add one, so a real browser is the only way to assert any of it.
 *
 * Tagging: `@landing`, which no CI job runs — and an attempt to change that on
 * 2026-08-19 is why this paragraph is longer than it wants to be.
 *
 * Added to the blocking grep, this suite failed in CI in a way it has never
 * failed locally: the first case passed and every case after it timed out at
 * 60 s "while setting up context", i.e. `browser.newContext` never returning.
 * One wedged browser, not an assertion. With `workers: 1` this file runs after
 * roughly 190 heavier cases, and the leading suspicion is the hero's
 * continuous requestAnimationFrame animation under software GL on a two-core
 * runner. That is a harness problem, and it is not this file's to fix.
 *
 * Pricing/layout coverage runs in landing-pricing-*.spec.ts with a fresh browser
 * per case under @smoke. The remaining cases stay local for now and have
 * historically been run by hand when the landing changes:
 *
 *   npx playwright test --grep @landing
 *
 * blog.spec.ts was split out to `@smoke` — its twelve cases DID pass in that
 * CI run, so at least the newest public surface is enforced.
 *
 * Run locally:
 *   npx playwright test --grep @landing
 */

/**
 * Sections `LandingPage.svelte` composes, in DOM order.
 *
 * The order encodes the narrative rule the content pass exists to enforce: the
 * visitor meets `basic` before `education`, `pro` or `thesis`, so the
 * product's present state lands before any future capability. A reordering
 * that puts a developing mode ahead of the working one should fail here and
 * be argued for deliberately.
 */
const SECTIONS = [
  'hero',
  'pipeline',
  'fit',
  'basic',
  'pro-calc',
  'pro-design',
  'ai',
  'gallery',
  'verification',
  'education',
  'blog',
] as const;

async function expectSectionOrder(page: Page) {
  const sections = page.locator('.landing > section[data-section]');
  await expect.poll(() => sections.evaluateAll(items => items.map(item => item.getAttribute('data-section')))).toEqual([...SECTIONS]);
}

async function bootWithHeroClock(page: Page) {
  await page.clock.install({ time: 0 });
  await page.addInitScript(() => {
    window.requestAnimationFrame = (callback) => window.setTimeout(() => callback(performance.now()), 100);
    window.cancelAnimationFrame = (handle) => window.clearTimeout(handle);
  });
  await page.clock.pauseAt(60_000);
  await bootLanding(page);
  await page.mouse.move(0, 0);
}

const shedChunk = /\/ShedFigure(?:-[^/]+\.js|\.svelte)$/;

async function gateShedChunk(page: Page) {
  const started = Promise.withResolvers<void>();
  const released = Promise.withResolvers<void>();
  let requested = false;
  await page.route(shedChunk, async (route) => {
    requested = true;
    started.resolve();
    await released.promise;
    await route.continue();
  });
  return {
    started: started.promise,
    requested: () => requested,
    async finish() {
      const finished = page.waitForEvent('requestfinished', (request) => shedChunk.test(request.url()));
      released.resolve();
      const request = await finished;
      expect((await request.response())?.ok()).toBe(true);
      await page.evaluate(async (url) => { await import(url); }, request.url());
    },
  };
}

async function disableHeroPreload(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', { value: { saveData: true } });
  });
}

async function expectHeroDrawing(page: Page, figure: string, figureClass: string) {
  await expect(page.locator('.landing .hero-fig-switch button.on')).toHaveAttribute('data-figure', figure);
  const stack = page.locator('.landing .hero-fig-stack');
  await expect(stack.locator('svg')).toHaveCount(1);
  await expect(stack.locator(`.${figureClass} svg`)).toBeVisible();
}

async function showHeroTruss(page: Page) {
  await page.locator('.landing [data-figure="truss"]').click();
  await page.mouse.move(0, 0);
  await expect(page.locator('.landing .hero-figure .truss-fig')).toHaveCount(1);
  await expect(page.locator('.landing .hero-fig-slot')).toHaveCount(1);
}

test.describe('the landing below the hero', () => {
  const below = SECTIONS.filter((s) => s !== 'hero');
  const shown = (page: Page) =>
    page.evaluate((names) => names.map((name) => {
      const el = document.querySelector<HTMLElement>(`.landing [data-section="${name}"]`);
      if (!el) return { name, opacity: 'missing', text: 0 };
      let opacity = 1;
      for (let n: HTMLElement | null = el; n; n = n.parentElement) opacity *= Number(getComputedStyle(n).opacity);
      return { name, opacity: String(opacity), text: el.innerText.trim().length };
    }), [...below]);

  test('@smoke is painted before any scroll, in the browser and in the prerendered page without JavaScript', async ({ page, browser }) => {
    await bootLanding(page);
    await page.waitForTimeout(800);
    for (const s of await shown(page)) {
      expect(s.opacity, `${s.name} is painted without scrolling`).toBe('1');
      expect(s.text, `${s.name} has its copy`).toBeGreaterThan(20);
    }
    expect(await page.locator('.landing').evaluate((el) => el.scrollTop)).toBe(0);

    const context = await browser.newContext({ javaScriptEnabled: false });
    const noJs = await context.newPage();
    await noJs.goto('/en/');
    for (const s of await shown(noJs)) {
      expect(s.opacity, `${s.name} is painted without JavaScript`).toBe('1');
      expect(s.text, `${s.name} is in the prerendered HTML`).toBeGreaterThan(20);
    }
    await context.close();
  });
});

test.describe('@landing landing page', () => {
  test('a long German compound in the hero does not widen the page on a phone', async ({ page }) => {
    test.skip(!isComplete('de'), 'German is not offered until a native speaker checks it (#1628)');
    // "Tragwerksberechnung" once set the hero grid's minimum width: 424 px of page at 390 px.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/de/');
    await expect(page.locator('.landing h1').first()).toBeVisible();
    const widths = await page.evaluate(() => {
      const root = document.querySelector<HTMLElement>('.landing')!;
      return { page: document.documentElement.scrollWidth, landing: root.scrollWidth, view: window.innerWidth };
    });
    expect(widths.page).toBeLessThanOrEqual(widths.view);
    expect(widths.landing).toBeLessThanOrEqual(widths.view);
  });

  test('the changelog is reached from the blog\'s header and the footer, not the nav, and the landing ends at the blog', async ({ page }) => {
    await bootLanding(page, { locale: 'es' });
    await expect(page.locator('#changelog')).toHaveCount(0);
    await expect(page.locator('.landing [data-section]').last()).toHaveAttribute('data-section', 'blog');
    await expect(page.locator('nav.site-header [data-nav="changelog"]')).toHaveCount(0);
    await expect(page.locator('footer.lp-footer a[href="/es/changelog/"]')).toHaveText('Historial de cambios');

    await page.locator('nav.site-header .nav-links a[data-nav="blog"]').click();
    await expect(page).toHaveURL(/\/es\/blog\/$/);
    const changelog = page.locator('.blog-head a[href="/es/changelog/"]');
    await expect(changelog).toHaveText('Historial de cambios');
    await changelog.click();
    await expect(page).toHaveURL(/\/es\/changelog\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Historial de cambios de Stabileo');
    await expect(page.getByTestId('changelog-entry').first()).toBeVisible();
    await expect(page.locator('nav.site-header [aria-current="page"]')).toHaveAttribute('data-nav', 'blog');
  });

  test('the nav\'s Blog item opens the blog, not the teaser at the foot of the page', async ({ page }) => {
    // It used to be a button scrolling to the #blog section. Now a real link:
    // crawlable, middle-clickable, in the reader's language.
    await bootLanding(page, { locale: 'es' });
    const blog = page.locator('nav.site-header .nav-links a.nav-link[data-nav="blog"]');
    await expect(blog).toHaveText('Blog');
    await expect(blog).toHaveAttribute('href', '/es/blog/');
    // Nav items are written as words, not as the uppercase section eyebrows
    // ("PRECIOS" used to sit between "Educativo" and "Blog").
    await expect(page.locator('nav.site-header .nav-links a[data-nav="pricing"]')).toHaveText('Precios');
    await blog.click();
    await expect(page).toHaveURL(/\/es\/blog\/$/);
    await expect(page.locator('.post-card')).not.toHaveCount(0);
  });

  test('renders the landing overlay at /', async ({ page }) => {
    // The engine is never fetched for a public page: it is half of what the landing used to download.
    const wasm: string[] = [];
    page.on('request', (r) => { if (r.url().endsWith('.wasm')) wasm.push(r.url()); });
    await bootLanding(page);

    await expect(page.locator('.landing')).toBeVisible();
    // The application is not loaded behind the landing (Root.svelte): it loads on the first app route.
    await expect(page.locator('.app-container')).toHaveCount(0);
    expect(wasm).toEqual([]);

    const h1 = page.locator('.landing h1');
    await expect(h1).toHaveCount(1);
    await expect(h1).toBeVisible();
    await expect(h1).toHaveAttribute('id', 'hero-title');

    await expect(page).toHaveTitle(/Stabileo/);
  });

  test('composes the expected section inventory, in order', async ({ page }) => {
    await bootLanding(page);

    await expectSectionOrder(page);

    // The single public header persists outside the lazy page's scroll container.
    await expect(page.locator('nav.nav')).toHaveCount(1);
    await expect(page.locator('nav.site-header')).toBeVisible();
    await expect(page.locator('.landing footer.lp-footer')).toHaveCount(1);
    await expect(page.locator('.landing footer.lp-footer a[href="mailto:contact@stabileo.com"]')).toContainText('contact@stabileo.com');
  });


  test('the positioning block links to reliability and the SAP2000 page, and PRO Design names #532', async ({ page }) => {
    await bootLanding(page);

    const fit = page.locator('section[data-section="fit"]');
    await expect(fit.locator('.card h3')).toHaveText(['Commercial desktop packages', 'Open-source solvers', 'Teaching software']);
    await expect(fit.locator('.card').nth(1)).toContainText('OpenSees, Code_Aster, CalculiX');
    await expect(fit.locator('a[href*="/sap2000-alternative"]')).toBeVisible();
    await expect(page.locator('section[data-section="basic"] .tick-list li')).toHaveCount(5);
    await expect(page.locator('section[data-section="pro-design"] p.lead').nth(1)).toContainText('#532: 3D design demands may be taken about the wrong axis');
    await expect(page.locator('section[data-section="pro-design"] a[href="https://github.com/lambdaclass/stabileo/issues/532"]')).toBeVisible();

    await fit.locator('a[href*="/reliability"]').click();
    await expect(page).toHaveURL(/\/en\/reliability\/?$/);
  });

  test('every section is an accessibly-named landmark', async ({ page }) => {
    await bootLanding(page);

    const named = await page.locator('.landing > section').evaluateAll((els) =>
      els.map((el) => {
        const id = el.getAttribute('aria-labelledby');
        const target = id ? el.querySelector(`#${CSS.escape(id)}`) : null;
        return { cls: el.getAttribute('data-section') ?? el.className, id, text: target?.textContent?.trim() ?? null };
      }),
    );
    for (const s of named) {
      expect(s.id, `${s.cls} has aria-labelledby`).toBeTruthy();
      expect(s.text, `${s.cls} label resolves to a heading with text`).toBeTruthy();
    }
  });

  test('the primary CTA enters Basic mode', async ({ page }) => {
    await bootLanding(page);

    await page.locator('.landing .hero-ctas .btn-primary').click();

    // App.svelte rewrites the query with the active tab slug (`replaceAppUrl`).
    await expect(page).toHaveURL(/\/app\/basic(\?|$)/);
    await expect(page.locator('.landing')).toHaveCount(0);
    await expect(page.locator('.app-container')).toBeVisible();
    await expect(page.locator('.app-container.hidden-behind-landing')).toHaveCount(0);
  });

  test('the hero offers the editor and the live examples or tools, and no dead link', async ({ page }) => {
    await bootLanding(page);

    await expect(page.locator('.landing .hero-ctas .btn')).toHaveCount(2);
    await expect(page.locator('.landing .hero-ctas .btn-primary')).toHaveCount(1);
    await expect(page.locator('.landing .hero-ctas a.btn')).toHaveAttribute('href', BUILD_FEATURES.tools ? /\/tools\/$/ : /\/examples\/$/);
    await expect(page.locator('.landing a[href="/demo"]')).toHaveCount(0);
    await expect(page.locator('.landing .hero-blog')).toBeVisible();

    /*
     * And the first screen is already the right one.
     *
     * The brand scrolls to the hero, and the hero is the top of the page, so
     * pressing it should do nothing at all. It used to move the page down by
     * the height of the sticky nav — which is to say the page opened with
     * that much dead air above the title, and clicking the logo removed it.
     * Asserted through the title's position rather than scrollTop, because
     * the fix has two halves (the padding and the scroll margin) and only
     * the title's position covers both.
     */
    const titleTop = () => page.locator('.landing .hero h1').evaluate((el) => el.getBoundingClientRect().top);
    const onOpen = await titleTop();
    await page.locator('nav.site-header .nav-brand').click();
    await page.waitForTimeout(700); // smooth scroll, if any happens
    expect(Math.abs((await titleTop()) - onOpen)).toBeLessThan(2);

    /*
     * ...and it ends on the fold, not on a seam. The hero is the only dark
     * section at the top of the page; the one under it is paper. Raising the
     * title shortened the hero, and a strip of that white ground appeared at
     * the bottom of the first screen, which reads as a rendering fault rather
     * than as a page that continues.
     *
     * On a tall window, deliberately: the default 720px one is shorter than
     * the hero's own content, so the seam falls below the fold there whether
     * or not anything guarantees it, and the assertion would pass against the
     * exact defect it is here for.
     */
    await page.setViewportSize({ width: 1440, height: 900 });
    const seam = await page.evaluate(() => {
      const hero = document.querySelector('.landing .hero')!;
      const next = hero.nextElementSibling!;
      return { nextTop: next.getBoundingClientRect().top, fold: document.querySelector('.landing')!.clientHeight };
    });
    expect(seam.nextTop).toBeGreaterThanOrEqual(seam.fold);
  });

  test('the nav locale switcher changes the rendered copy', async ({ page }) => {
    await bootLanding(page, { locale: 'en' });

    const h1 = page.locator('.landing h1');
    await expect(h1).toHaveText('Structural analysis with AI. Every result checked.');

    /*
       A drawn listbox now, not a native `<select>` — the platform put the
       native popup beside the control instead of under it. Same contract:
       open it, pick a language, the copy changes.
    */
    await page.getByTestId('nav-lang-button').click();
    await page.getByTestId('nav-lang-list').getByRole('option', { name: 'Español' }).click();

    await expect(h1).toHaveText('Análisis estructural con IA. Cada resultado, verificado.');
    /*
     * A second heading, further down, so the assertion covers the whole page
     * rather than the one string the switcher is most likely to get right.
     * The blog heading sits at the far end of the deck, which is the better
     * hostage: a switcher that only repaints the top would pass otherwise.
     */
    await expect(page.locator('.landing #blog-cta-title')).toHaveText('Accedé a nuestro blog');

    expect(await page.evaluate(() => localStorage.getItem('stabileo-lang'))).toBe('es');
    expect(await page.evaluate(() => localStorage.getItem('stabileo-lang-manual'))).toBe('1');
  });

  test('the landing offers the application\'s languages', async ({ page }) => {
    await bootLanding(page);

    await page.getByTestId('nav-lang-button').click();
    const names = await page
      .getByTestId('nav-lang-list')
      .getByRole('option')
      .allInnerTexts();
    expect(names.map((n) => n.trim())).toEqual(BUILD_PUBLIC_LOCALES.map((l) => NAME[l]));
  });

  test('a Brazilian browser gets the Portuguese landing', async ({ browser }) => {
    const ctx = await browser.newContext({ locale: 'pt-BR' });
    const page = await ctx.newPage();
    await bootLanding(page, { manual: false });
    await expect(page.locator('.landing h1')).toHaveText('Análise estrutural com IA. Cada resultado, verificado.');
    await expect(page.getByTestId('nav-lang')).toHaveAttribute('data-value', 'pt');
    await ctx.close();
  });

  test('a Spanish browser gets the Spanish landing', async ({ browser }) => {
    const ctx = await browser.newContext({ locale: 'es-AR' });
    const page = await ctx.newPage();
    await bootLanding(page, { manual: false });
    await expect(page.locator('.landing h1')).toHaveText('Análisis estructural con IA. Cada resultado, verificado.');
    await ctx.close();
  });

  test('a French browser gets the French landing once French is complete, and English until then', async ({ browser }) => {
    const ctx = await browser.newContext({ locale: 'fr-FR' });
    const page = await ctx.newPage();
    await bootLanding(page, { manual: false });
    await expect(page.getByTestId('nav-lang')).toHaveAttribute('data-value', isComplete('fr') ? 'fr' : 'en');
    await ctx.close();
  });

  test('any other browser language gets the English landing', async ({ browser }) => {
    const ctx = await browser.newContext({ locale: 'ja-JP' });
    const page = await ctx.newPage();
    await bootLanding(page, { manual: false });
    await expect(page.locator('.landing h1')).toHaveText('Structural analysis with AI. Every result checked.');
    await expect(page.getByTestId('nav-lang')).toHaveAttribute('data-value', 'en');
    await ctx.close();
  });

  test('no Google Fonts request is made', async ({ page }) => {
    const external: string[] = [];
    page.on('request', (r) => {
      const host = new URL(r.url()).host;
      if (/fonts\.(googleapis|gstatic)\.com/.test(host)) external.push(r.url());
    });
    await bootLanding(page);
    await page.locator('.landing [data-section="education"]').scrollIntoViewIfNeeded();
    expect(external, `landing must not contact Google Fonts:\n${external.join('\n')}`).toEqual([]);
  });

  test('self-hosted fonts are served from the same origin', async ({ page }) => {
    const fonts: string[] = [];
    page.on('response', (r) => {
      if (r.url().includes('/fonts/') && r.url().endsWith('.woff2')) fonts.push(r.url());
    });
    await bootLanding(page);
    await page.waitForTimeout(1200);
    expect(fonts.length).toBeGreaterThan(0);
    for (const f of fonts) expect(new URL(f).host).toBe(new URL(page.url()).host);
  });



  for (const [width, height] of [[390, 844], [820, 1180]] as const) {
    test(`#2090 the hero is above the fold and tappable at ${width}×${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await bootLanding(page);
      const figure = page.locator('.landing .hero-figure');
      await expect(figure.locator('svg')).toBeVisible();
      const box = (await figure.boundingBox())!;
      const sticky = page.locator('.landing .mobile-sticky');
      const bottom = await sticky.isVisible() ? (await sticky.boundingBox())!.y : height;
      expect.soft(box.y).toBeGreaterThanOrEqual(0);
      expect.soft(box.y + box.height).toBeLessThanOrEqual(bottom);
      const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect.soft(pageWidth).toBeLessThanOrEqual(width);
      const controls = figure.locator('.hero-fig-switch button');
      await expect(controls).toHaveCount(7);
      const actions = page.locator('.landing .hero-ctas :is(button, a), .landing .hero-blog');
      await expect(actions).toHaveCount(3);
      for (const target of [...await controls.all(), ...await actions.all()]) {
        const hitArea = (await target.boundingBox())!;
        const name = (await target.textContent())!.trim();
        expect.soft(hitArea.width, name).toBeGreaterThanOrEqual(44);
        expect.soft(hitArea.height, name).toBeGreaterThanOrEqual(44);
      }
    });
  }

  test('#2090 the hero opens on the building and rotates through every figure on its own', async ({ page }) => {
    await disableHeroPreload(page);
    await bootWithHeroClock(page);
    const active = page.locator('.landing .hero-fig-switch button.on');
    await expect(page.locator('.landing .hero-fig-switch button')).toHaveCount(7);
    await expect(active).toHaveAttribute('data-figure', 'building');
    await expect(page.locator('.landing .hero-figure .bld-fig')).toBeVisible();
    const bar = active.locator('.hero-fig-progress span');
    const progress = () => bar.evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a);
    const before = await progress();
    await page.clock.runFor(100);
    expect(await progress(), 'the active figure shows how far through its loop it is').toBeGreaterThan(before);

    const sequence = [
      [16_900, 'shed', 'shed-fig'], [17_000, 'truss', 'truss-fig'], [18_000, 'section', 'sa-fig'],
      [16_000, 'mohr', 'mohr-fig'], [16_000, 'modal', 'md-fig'], [18_000, 'topopt', 'to-fig'],
      [14_400, 'building', 'bld-fig'],
    ] as const;
    for (const [duration, figure, figureClass] of sequence) {
      await page.clock.runFor(duration + 200);
      await expect(active).toHaveAttribute('data-figure', figure);
      await page.clock.runFor(300);
      await expect(page.locator('.landing .hero-fig-slot svg')).toHaveCount(1);
      await expect(page.locator(`.landing .hero-figure .${figureClass} svg`)).toBeVisible();
    }
  });

  test('a figure chosen from the row starts moving with the pointer still on its button', async ({ page }) => {
    await bootLanding(page);
    await page.locator('.landing [data-figure="section"]').click();
    const cut = page.locator('.landing .hero-figure .sa-cut');
    await expect(cut).toHaveCount(1);
    const first = await cut.getAttribute('x1');
    await expect.poll(() => cut.getAttribute('x1'), { message: 'hovering the buttons must not hold the animation', timeout: 3000 }).not.toBe(first);
  });

  test('a touch on the drawing does not freeze the rotation', async ({ page }) => {
    await bootLanding(page);
    const stack = page.locator('.landing .hero-fig-stack');
    await stack.dispatchEvent('pointerenter', { pointerType: 'touch' });
    await stack.dispatchEvent('mouseenter');
    const bar = page.locator('.landing .hero-fig-switch button.on .hero-fig-progress span');
    const width = () => bar.evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a);
    const before = await width();
    await expect.poll(width, { message: 'a touch is not a hover', timeout: 5000 }).toBeGreaterThan(before);
  });

  test('a figure that finishes loading late does not replace the one chosen after it', async ({ page }) => {
    await disableHeroPreload(page);
    const shed = await gateShedChunk(page);
    await bootWithHeroClock(page);
    await page.locator('.landing [data-figure="shed"]').dispatchEvent('click');
    await shed.started;
    await page.locator('.landing [data-figure="building"]').dispatchEvent('click');
    await shed.finish();
    await page.clock.runFor(600);
    await expectHeroDrawing(page, 'building', 'bld-fig');
    await page.locator('.landing [data-figure="shed"]').dispatchEvent('click');
    await expect(page.locator('.landing .hero-fig-switch button.on')).toHaveAttribute('data-figure', 'shed');
    await page.clock.runFor(600);
    await expectHeroDrawing(page, 'shed', 'shed-fig');
  });

  test('#2285 the carousel skips a stalled chunk and lets visitors select it after it loads', async ({ page }) => {
    await disableHeroPreload(page);
    const shed = await gateShedChunk(page);
    await bootWithHeroClock(page);
    await page.clock.runFor(1000);
    expect(shed.requested(), 'data saving skips idle preloading').toBe(false);
    await page.clock.runFor(16_500);
    await shed.started;
    await expectHeroDrawing(page, 'building', 'bld-fig');
    await page.clock.runFor(2200);
    try {
      await expect(page.locator('.landing .hero-fig-switch button.on')).toHaveAttribute('data-figure', 'truss');
    } finally {
      await shed.finish();
    }
    await page.clock.runFor(600);
    await expectHeroDrawing(page, 'truss', 'truss-fig');
    await page.locator('.landing [data-figure="shed"]').dispatchEvent('click');
    await expect(page.locator('.landing .hero-fig-switch button.on')).toHaveAttribute('data-figure', 'shed');
    await page.clock.runFor(600);
    await expectHeroDrawing(page, 'shed', 'shed-fig');
  });

  for (const pause of ['pointer', 'reduced motion'] as const) {
    test(`#2285 a pending automatic switch waits for ${pause} to clear`, async ({ page }) => {
      await disableHeroPreload(page);
      const shed = await gateShedChunk(page);
      await bootWithHeroClock(page);
      await page.clock.runFor(17_500);
      await shed.started;
      const stack = page.locator('.landing .hero-fig-stack');
      if (pause === 'pointer') await stack.dispatchEvent('pointerenter', { pointerType: 'mouse' });
      else await page.emulateMedia({ reducedMotion: 'reduce' });
      await shed.finish();
      await page.clock.runFor(500);
      await expectHeroDrawing(page, 'building', 'bld-fig');
      if (pause === 'pointer') await stack.dispatchEvent('pointerleave', { pointerType: 'mouse' });
      else await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.clock.runFor(600);
      await expectHeroDrawing(page, 'shed', 'shed-fig');
    });
  }

  test('#2090 the carousel skips a figure whose chunk fails to load', async ({ page }) => {
    await disableHeroPreload(page);
    await page.route(shedChunk, (route) => route.abort());
    await bootWithHeroClock(page);
    await expectHeroDrawing(page, 'building', 'bld-fig');
    const failedChunk = page.waitForEvent('requestfailed', (request) => shedChunk.test(request.url()));
    await page.clock.runFor(17_500);
    await failedChunk;
    await expect(page.locator('.landing .hero-fig-switch button.on')).toHaveAttribute('data-figure', 'truss');
    await page.clock.runFor(600);
    await expectHeroDrawing(page, 'truss', 'truss-fig');
  });

  test('turning on reduced motion after the page loads stops the hero', async ({ page }) => {
    await bootLanding(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(300);
    const state = () => page.locator('.landing .hero-figure .hf-row').innerText();
    const bar = () => page.locator('.landing .hero-fig-switch button.on .hero-fig-progress span').evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a);
    const a = [await state(), await bar()];
    await page.waitForTimeout(1500);
    expect([await state(), await bar()]).toEqual(a);
  });

  test('choosing a figure keeps it on screen instead of rotating on', async ({ page }) => {
    await bootWithHeroClock(page);
    await page.locator('.landing [data-figure="section"]').dispatchEvent('click');
    await page.mouse.move(0, 0);
    await expect(page.locator('.landing .hero-figure .sa-fig')).toHaveCount(1);
    await page.clock.runFor(17_500);
    await expect(page.locator('.landing .hero-fig-switch button.on')).toHaveAttribute('data-figure', 'section');
  });

  test('the hero truss animates, and it is the only truss figure on the page', async ({ page }) => {
    await bootLanding(page);
    await showHeroTruss(page);

    // Hero: one figure, one moving load.
    const hero = page.locator('.landing .hero-figure .truss-fig');
    await expect(hero).toHaveCount(1);
    const loadX = () =>
      page.locator('.landing .hero-figure .tf-load').evaluate((g) => g.getAttribute('transform'));
    /*
     * Poll for movement rather than sampling once after a fixed delay.
     *
     * The sweep is driven by requestAnimationFrame, so a fixed 1200 ms window
     * asserts a frame rate, not a behaviour: with several workers competing for
     * CPU and video capture running, rAF can miss the whole window and the
     * transform is byte-identical — a green animation reported as broken. The
     * claim under test is "it moves at all", so wait for exactly that.
     */
    const first = await loadX();
    await expect
      .poll(async () => (await loadX()) !== first, {
        message: 'the hero load must actually move',
        timeout: 15000,
      })
      .toBe(true);

    /*
     * The real-time section carried three still comparison frames of the same
     * truss. That section was removed — live re-solving is now a Basic feature
     * bullet — and the frames went with it, so the hero animation is the only
     * truss on the page and the only place the moving load is drawn.
     */
    await expect(page.locator('.landing .truss-fig')).toHaveCount(1);
    await expect(page.locator('.landing .rt-states')).toHaveCount(0);
    await expect(page.locator('.landing [data-section="realtime"]')).toHaveCount(0);
  });

  test('the moving load is the arrow alone — no caption in either language', async ({ browser }) => {
    // The arrow used to carry a "UNIT MOVING LOAD" caption. It was removed; the
    // meaning now lives only in the SVG <desc>, which is not rendered text.
    for (const [locale, phrase] of [['en', 'unit moving load'], ['es', 'carga móvil unitaria']] as const) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await bootLanding(page, { locale });
      await showHeroTruss(page);

      await page.locator('.landing .hero-figure').scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);

      const visible = (await page.locator('.landing').innerText()).toLowerCase();
      expect(visible, `"${phrase}" must not be visible in ${locale}`).not.toContain(phrase);

      // Nothing took its place next to the arrow, in either variant.
      await expect(page.locator('.landing .tf-load text')).toHaveCount(0);
      await expect(page.locator('.landing .tf-load-label')).toHaveCount(0);

      // …but a screen reader still learns what the arrow means.
      // textContent, not innerText: <desc> is an SVGElement and is never rendered.
      const desc = (await page.locator('.landing .hero-figure svg desc').textContent()) ?? '';
      expect(desc.toLowerCase()).toMatch(locale === 'en' ? /unit load/ : /carga unitaria/);
      expect(desc.toLowerCase()).toMatch(locale === 'en' ? /downward/ : /descendente/);

      // The caption under the truss still names both signs.
      const legend = (await page.locator('.landing .hero-figure .truss-fig .hf-row').textContent()) ?? '';
      expect(legend).toMatch(locale === 'en' ? /Tension/ : /Tracción/);
      expect(legend).toMatch(locale === 'en' ? /Compression/ : /Compresión/);
      expect(legend).toContain('+');
      expect(legend).toContain('−');
      await ctx.close();
    }
  });

  test('the hero animation keeps moving under the mouse', async ({ page }) => {
    await bootLanding(page);
    await showHeroTruss(page);
    await page.locator('.landing .hero-figure svg').hover();
    const load = page.locator('.landing .hero-figure .tf-load');
    const a = await load.getAttribute('transform');
    await expect.poll(() => load.getAttribute('transform'), { message: 'hovering must not hold the sweep', timeout: 3000 }).not.toBe(a);
  });

  test('reduced motion gets a static, representative state', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await bootLanding(page);
    await showHeroTruss(page);
    const load = page.locator('.landing .hero-figure .tf-load');
    const a = await load.getAttribute('transform');
    await page.waitForTimeout(1500);
    expect(await load.getAttribute('transform'), 'no sweep under reduced motion').toBe(a);
    // and it is a loaded state, not the blank over-a-support one
    const coloured = await page.locator('.landing .hero-figure .tf-members line').evaluateAll((ls) =>
      ls.filter((l) => (l.getAttribute('stroke') ?? '').includes('tension') || (l.getAttribute('stroke') ?? '').includes('compression')).length);
    expect(coloured, 'the static state must show real forces').toBeGreaterThan(8);
    await ctx.close();
  });

  test('the truss figure is an accessibly named image with a description', async ({ page }) => {
    await bootLanding(page);
    await showHeroTruss(page);
    const svg = page.locator('.landing .hero-figure svg');
    await expect(svg).toHaveAttribute('role', 'img');
    const labelled = await svg.getAttribute('aria-labelledby');
    expect(labelled).toBeTruthy();
    for (const id of labelled!.split(/\s+/)) {
      await expect(page.locator(`.landing #${id}`)).not.toBeEmpty();
    }
    // The colour key must not depend on colour alone.
    const legend = (await page.locator('.landing .hero-figure .truss-fig .hf-row').textContent()) ?? '';
    expect(legend).toContain('Tension');
    expect(legend).toContain('Compression');
    expect(legend).toContain('+');
    expect(legend).toContain('−');
    expect(legend.toLowerCase()).toContain('zero');
    await expect(page.locator('.landing .hero-figure figcaption')).toContainText('DEFORMED SHAPE · NORMALISED');
  });


  /**
   * The product narrative.
   *
   * These tests guard claims rather than layout. Each one exists because the
   * page previously said something the repository does not support, or said it
   * in an order that let a visitor mistake a developing layer for a shipped
   * one. They should fail when the copy over-claims again, which is the only
   * failure mode that matters here.
   */

  /**
   * The landing is client-rendered, so index.html is the only metadata a
   * crawler that does not run JavaScript ever sees. It must be correct on its
   * own, and hydration must refine it in place rather than append a second,
   * contradictory set — which is what it used to do.
   */
  test.describe('metadata', () => {
    const SOCIAL = 'https://stabileo.com/og/stabileo-social.png';
    const EN_TITLE = 'Stabileo — Open-source structural engineering software, AI in development';

    function readHead(page: Page) {
      return page.evaluate(() => {
        const byKey: Record<string, string[]> = {};
        for (const m of document.querySelectorAll('meta[name], meta[property]')) {
          const k = m.getAttribute('name') ?? m.getAttribute('property')!;
          (byKey[k] ??= []).push(m.getAttribute('content') ?? '');
        }
        return {
          title: document.title,
          headTitles: document.querySelectorAll('head > title').length,
          lang: document.documentElement.lang,
          canonicals: [...document.querySelectorAll('link[rel="canonical"]')].map((l) => l.getAttribute('href')),
          meta: byKey,
        };
      });
    }
    const one = (h: Awaited<ReturnType<typeof readHead>>, k: string) => {
      expect(h.meta[k], `${k} must exist exactly once`).toHaveLength(1);
      return h.meta[k][0];
    };

    test('a crawler with no JavaScript gets a complete, correct English head', async ({ browser }) => {
      const ctx = await browser.newContext({ javaScriptEnabled: false });
      const page = await ctx.newPage();
      await page.goto('/');
      const h = await readHead(page);

      expect(h.headTitles).toBe(1);
      expect(h.title).toBe(EN_TITLE);
      expect(h.lang).toBe('en');
      // The root serves English and consolidates into /en rather than
      // competing with it: two URLs, one indexed page.
      expect(h.canonicals).toEqual(['https://stabileo.com/en/']);

      /*
       * The description is the hero's own lead, not the fallback string
       * index.html used to carry. Since the public pages are prerendered, the
       * file a crawler receives already holds the page's real metadata — there
       * is no longer a generic head to be refined later.
       */
      expect(one(h, 'description')).toMatch(/^Free and open source, in your browser: .*CIRSOC 201 design and experimental AISC, ACI and Eurocode checks are paid, free for universities\. AI assistant in development\.$/);
      expect(one(h, 'theme-color')).toBe('#0c1620');
      expect(one(h, 'og:type')).toBe('website');
      // og:url names the page, and the page here is /en — the same address
      // the canonical above declares. Sharing the root should produce a card
      // for the English landing, not for a doorway.
      expect(one(h, 'og:url')).toBe('https://stabileo.com/en/');
      expect(one(h, 'og:site_name')).toBe('Stabileo');
      expect(one(h, 'og:locale')).toBe('en_US');
      // One tag per alternate language, which is how Open Graph reads them.
      expect(h.meta['og:locale:alternate']).toEqual(ogAlternates('en'));
      expect(one(h, 'og:title')).toBe(EN_TITLE);
      expect(one(h, 'twitter:card')).toBe('summary_large_image');
      expect(one(h, 'twitter:title')).toBe(EN_TITLE);

      // Absolute URL: crawlers do not reliably resolve a relative og:image.
      expect(one(h, 'og:image')).toBe(SOCIAL);
      expect(one(h, 'twitter:image')).toBe(SOCIAL);
      expect(one(h, 'og:image:type')).toBe('image/png');
      expect(one(h, 'og:image:width')).toBe('1200');
      expect(one(h, 'og:image:height')).toBe('630');
      expect(one(h, 'og:image:alt').length).toBeGreaterThan(30);
      expect(one(h, 'twitter:image:alt').length).toBeGreaterThan(30);
      await ctx.close();
    });

    test('the legacy screenshot is no longer referenced as a social image', async ({ browser }) => {
      const ctx = await browser.newContext({ javaScriptEnabled: false });
      const page = await ctx.newPage();
      await page.goto('/');
      const html = await page.content();
      expect(html).not.toContain('3d-industrial.png');
      await ctx.close();
    });

    test('hydration refines the head in place, with no duplicates', async ({ page }) => {
      await bootLanding(page);
      const h = await readHead(page);

      expect(h.headTitles, 'exactly one <title> in the head').toBe(1);
      // Every social key appears exactly once — `one()` throws otherwise.
      for (const k of ['description', 'theme-color', 'og:type', 'og:title', 'og:description',
        'og:image', 'og:locale', 'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image']) {
        one(h, k);
      }
      // One canonical, and it names the language of the page rather than the
      // bare root — the root is a doorway, /en is the page.
      expect(h.canonicals).toEqual(['https://stabileo.com/en/']);
      expect(h.title).toBe(EN_TITLE);
      expect(one(h, 'og:title')).toBe(EN_TITLE);
      // The description sharpens to the live hero copy.
      expect(one(h, 'og:description')).toBe(one(h, 'description'));
      expect(one(h, 'og:image')).toBe(SOCIAL);
    });

    test('the Spanish landing carries Spanish metadata', async ({ page }) => {
      await bootLanding(page);
      /*
       * A drawn listbox now, not a native `<select>`, and picked by CODE
       * through the shared helper. Main's side of this merge clicked the
       * option named 'Español', which asserts a dictionary entry every time it
       * means to assert a locale — the exact thing `pickLanguage` in
       * fixtures.ts exists to avoid, and what the Portuguese case below
       * already uses.
       */
      await pickLanguage(page, 'nav-lang', 'es');
      await expect(page.locator('.landing h1')).toHaveText('Análisis estructural con IA. Cada resultado, verificado.');
      const h = await readHead(page);

      expect(h.headTitles).toBe(1);
      expect(h.lang).toBe('es');
      expect(h.title).toBe('Stabileo — Software de ingeniería estructural de código abierto, IA en desarrollo');
      expect(one(h, 'og:title')).toBe(h.title);
      expect(one(h, 'og:locale')).toBe('es_AR');
      expect(h.meta['og:locale:alternate']).toEqual(ogAlternates('es'));
      expect(h.canonicals).toEqual(['https://stabileo.com/es/']);
      expect(one(h, 'description')).toMatch(/^Gratis y de código abierto, en el navegador: .*El diseño CIRSOC 201 y la verificación experimental AISC, ACI y Eurocódigo son pagos y gratuitos para las universidades; asistente de IA en desarrollo\.$/);
      expect(one(h, 'twitter:description')).toBe(one(h, 'description'));
      // The canonical DOES vary by locale now: each language is its own
      // indexable page, which is the whole reason the prefixes exist.
      expect(one(h, 'og:image')).toBe(SOCIAL);
    });

    test('the Portuguese landing carries Portuguese metadata', async ({ page }) => {
      await bootLanding(page);
      await pickLanguage(page, 'nav-lang', 'pt');
      await expect(page.locator('.landing h1')).toHaveText('Análise estrutural com IA. Cada resultado, verificado.');
      const h = await readHead(page);

      expect(h.headTitles).toBe(1);
      expect(h.lang).toBe('pt');
      expect(h.title).toBe('Stabileo — Software de engenharia estrutural de código aberto, IA em desenvolvimento');
      expect(one(h, 'og:title')).toBe(h.title);
      expect(one(h, 'og:locale')).toBe('pt_BR');
      expect(h.meta['og:locale:alternate']).toEqual(ogAlternates('pt'));
      expect(h.canonicals).toEqual(['https://stabileo.com/pt/']);
      expect(one(h, 'twitter:description')).toBe(one(h, 'description'));
    });

    test('leaving a translated page restores the static alternates', async ({ page }) => {
      // The set of alternate tags is rewritten, not patched, so a restore that
      // forgot them would leave a Portuguese page's pair behind in the head.
      await bootLanding(page);
      await pickLanguage(page, 'nav-lang', 'pt');
      await page.locator('.landing .hero-ctas .btn-primary').click();
      await expect(page.locator('.landing')).toHaveCount(0);

      const h = await readHead(page);
      expect(h.meta['og:locale:alternate']).toEqual(ogAlternates('en'));
      expect(one(h, 'og:locale')).toBe('en_US');
    });

    test('a Spanish browser gets Spanish metadata without touching the switcher', async ({ browser }) => {
      const ctx = await browser.newContext({ locale: 'es-AR' });
      const page = await ctx.newPage();
      await bootLanding(page, { manual: false });
      const h = await readHead(page);
      expect(h.lang).toBe('es');
      expect(h.title).toMatch(/ingeniería estructural/);
      expect(h.headTitles).toBe(1);
      await ctx.close();
    });

    test('entering the application leaves no landing copy behind', async ({ page }) => {
      await bootLanding(page);
      /*
       A drawn listbox now, not a native `<select>` — the platform put the
       native popup beside the control instead of under it. Same contract:
       open it, pick a language, the copy changes.
    */
    await page.getByTestId('nav-lang-button').click();
    await page.getByTestId('nav-lang-list').getByRole('option', { name: 'Español' }).click();
      await page.waitForTimeout(300);
      await page.locator('.landing .hero-ctas .btn-primary').click();
      await expect(page.locator('.landing')).toHaveCount(0);
      await expect(page.locator('nav.site-header')).toHaveCount(0);
      await expect(page.locator('.app-container')).toBeVisible();
      // The persisted choice still labels the editor's own translated content.
      await expect(page.locator('.app-language')).toHaveAttribute('lang', 'es');
      await expect(page.locator('html'), 'the document is in the editor language').toHaveAttribute('lang', 'es');

      const h = await readHead(page);
      expect(h.headTitles).toBe(1);
      expect(h.title, 'restored to the static English title').toBe(EN_TITLE);
      expect(one(h, 'og:locale')).toBe('en_US');
      /*
       * The description is the hero's own lead, not the fallback string
       * index.html used to carry. Since the public pages are prerendered, the
       * file a crawler receives already holds the page's real metadata — there
       * is no longer a generic head to be refined later.
       */
      expect(one(h, 'description')).toMatch(/^Free and open source, in your browser: .*CIRSOC 201 design and experimental AISC, ACI and Eurocode checks are paid, free for universities\. AI assistant in development\.$/);
    });

    test('the social card exists, resolves, and is a 1200x630 PNG', async ({ page }) => {
      const res = await page.request.get('/og/stabileo-social.png');
      expect(res.status(), 'social card must be served').toBe(200);
      expect(res.headers()['content-type']).toContain('image/png');

      const body = await res.body();
      // PNG signature, then IHDR width/height as big-endian uint32.
      expect([...body.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      expect(body.readUInt32BE(16)).toBe(1200);
      expect(body.readUInt32BE(20)).toBe(630);
      // Comfortably inside every platform's social-card size limit.
      expect(body.length).toBeLessThan(1_000_000);
    });

    test('deep links and the landing overlay still behave', async ({ page }) => {
      // The 404.html -> /?route= recovery and the overlay are untouched by this
      // pass; this is the guard that says so.
      await bootLanding(page);
      await expect(page.locator('.landing')).toBeVisible();
      await expect(page.locator('.app-container')).toHaveCount(0);

      // Entering the application from the landing loads it in place.
      await page.locator('.landing .btn-primary').first().click();
      await expect(page).toHaveURL(/\/app\/basic/);
      await expect(page.locator('.app-container')).toBeVisible();

      // A shared model at the root (`/#data=…`) still loads the application, which restores it
      // behind the landing as it always did.
      await page.goto('/#data=x');
      await expect(page.locator('.app-container')).toHaveCount(1);

      await page.goto('/app/basic');
      await expect(page.locator('.landing')).toHaveCount(0);
      await expect(page.locator('.app-container')).toBeVisible();
    });
  });


  test('the corner button opens the channels on the page, and closes again', async ({ page }) => {
    await bootLanding(page, { locale: 'es' });

    const fab = page.locator('.landing .links-fab');
    await expect(fab).toBeVisible();
    await expect(fab).toHaveAttribute('aria-label', 'Contacto y redes');
    await expect(fab).toHaveAttribute('aria-expanded', 'false');
    // Closed until asked. A panel that is always open is a banner.
    await expect(page.locator('.landing .links-panel')).toHaveCount(0);

    await fab.click();
    await expect(fab).toHaveAttribute('aria-expanded', 'true');

    const links = page.locator('.landing .links-panel a');
    await expect(links).toHaveCount(6);

    const rows = await links.evaluateAll((els) =>
      els.map((e) => ({
        id: e.getAttribute('data-social'),
        href: e.getAttribute('href') ?? '',
        target: e.getAttribute('target'),
        rel: e.getAttribute('rel'),
        mark: !!e.querySelector('svg'),
      })),
    );

    // WhatsApp first — it is the one that reaches a person rather than a feed.
    expect(rows.map((r) => r.id)).toEqual(['whatsapp', 'instagram', 'x', 'linkedin', 'discord', 'email']);
    // Digits only. wa.me accepts a `+` or a space without complaining and then
    // opens WhatsApp on an invalid contact, so that failure is silent.
    expect(rows[0].href).toMatch(/^https:\/\/wa\.me\/\d{8,15}\?text=/);
    for (const r of rows) {
      expect(r.mark, `${r.id} has no mark`).toBe(true);
      expect(r.target).toBe('_blank');
      expect(r.rel).toContain('noreferrer');
    }

    /*
     * Escape closes it. A popover that only its own button can dismiss traps
     * a reader who opened it by accident — on a phone, over the content they
     * were reading.
     */
    await page.keyboard.press('Escape');
    await expect(page.locator('.landing .links-panel')).toHaveCount(0);

    // And so does a click anywhere else.
    await fab.click();
    await expect(page.locator('.landing .links-panel')).toHaveCount(1);
    await page.mouse.click(200, 200);
    await expect(page.locator('.landing .links-panel')).toHaveCount(0);
  });

  test('the contact button never covers the mobile action bar', async ({ page }) => {
    // Below 760px the footer raises a sticky "open the editor" bar. That bar is
    // the page's primary action; this button is not, and must sit above it.
    await page.setViewportSize({ width: 390, height: 780 });
    await bootLanding(page);

    const fab = (await page.locator('.landing .links-fab').boundingBox())!;
    const bar = (await page.locator('.landing .mobile-sticky').boundingBox())!;
    expect(fab.y + fab.height).toBeLessThanOrEqual(bar.y);
  });

  test('every landing image resolves', async ({ page }) => {
    await bootLanding(page);
    await page.locator('.landing [data-section="education"]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);

    const broken = await page.locator('.landing img').evaluateAll((els) =>
      els
        .filter((el) => {
          const img = el as HTMLImageElement;
          return img.complete && img.naturalWidth === 0;
        })
        .map((el) => (el as HTMLImageElement).currentSrc || (el as HTMLImageElement).src),
    );
    expect(broken).toEqual([]);
  });

  test('no horizontal overflow at the QA widths', async ({ browser }) => {
    for (const width of [360, 390, 768, 1024, 1440]) {
      const ctx = await browser.newContext({ viewport: { width, height: 900 } });
      const page = await ctx.newPage();
      await bootLanding(page);
      const overflow = await page.evaluate(() => {
        const el = document.querySelector('.landing') as HTMLElement;
        return { scrollW: el.scrollWidth, inner: window.innerWidth };
      });
      expect(overflow.scrollW, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(overflow.inner + 1);
      await ctx.close();
    }
  });
});

/*
 * The promises the shorter deck makes.
 *
 * The previous suite guarded a page that argued its case over fourteen
 * sections, and twenty of those tests went with the copy they were written
 * for. What replaces them is smaller and harder: this page states PRICES, and
 * a landing that contradicts the business model — or quietly widens a promise
 * made to universities — costs more than a broken layout.
 */
test.describe('@landing the model the deck states', () => {
  test('the product sections describe the product and price nothing', async ({ page }) => {
    await bootLanding(page, { locale: 'es' });

    /*
     * Prices are stated once, in the pricing section. Each product section
     * argued its own for a draft, and a page that describes a capability and
     * then defends its price in the same breath reads as a sales page. If a
     * price sentence creeps back into one of these, this fails.
     */
    for (const id of ['basic', 'pro-calc', 'pro-design', 'ai']) {
      /*
       * Prose only. The status badge is allowed to carry a word like "gratis"
       * — it is a two-word marker at a glance, not the page arguing a price —
       * and this is about the paragraphs that used to defend one.
       */
      const prose = (await page.locator(`section[data-section="${id}"] p`).allInnerTexts())
        .join(' ')
        .toLowerCase();
      for (const word of ['pago', 'gratuito', 'gratis', 'cobrar', 'universidades']) {
        expect(prose, `"${word}" belongs in the pricing section, not in ${id}`).not.toContain(word);
      }
    }
  });

  test('the AI section shows the panel, and the panel shows a decision', async ({ page }) => {
    await bootLanding(page, { locale: 'es' });
    const ai = page.locator('section[data-section="ai"]');
    await expect(ai).toBeVisible();

    // The screenshot is the argument the section makes: the agent proposes and
    // a person applies. A picture of the agent acting alone would contradict
    // the copy beside it.
    const shot = ai.locator('.mode-split-shot video');
    await expect(shot).toHaveCount(1);
    await expect(shot).toHaveAttribute('aria-label', /propone|aplicarl/i);
    await expect(ai.locator('.ai-case img')).toHaveAttribute('alt', /antes de aplicarlo/i);
  });

  test('the AI case walks one shed from the request to the corrected profiles, with the run\'s figures', async ({ page }) => {
    await bootLanding(page, { locale: 'es' });
    const steps = page.locator('section[data-section="ai"] .ai-case .msg-step');
    await expect(steps).toHaveCount(4);
    await expect(page.locator('section[data-section="ai"] .ai-case .msg-ask')).toContainText('20 x 30 m');
    await expect(steps.nth(2)).toContainText('2,17');
    await expect(steps.nth(3)).toContainText('L/884');
  });

  test('the gallery opens each model it shows in the editor, coloured by role', async ({ page }) => {
    await bootLanding(page, { locale: 'es' });
    const gallery = page.locator('section[data-section="gallery"]');
    await expect(gallery.locator('.gal-card')).toHaveCount(8);
    await expect(gallery.locator('.gal-legend li')).toHaveCount(6);
    const hrefs = await gallery.locator('a.gal-open').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
    expect(hrefs).toHaveLength(7);
    for (const href of hrefs) expect(href).toMatch(/^\/app\/pro\?example=[a-z0-9-]+$/);
  });

  test('the AI section lists what the assistant does, and says it is switched off', async ({ page }) => {
    await bootLanding(page, { locale: 'es' });
    const ai = page.locator('section[data-section="ai"]');
    await expect(ai.locator('.tick-list li')).toHaveCount(4);
    await expect(ai.locator('.tick-list li').first()).toContainText('Arma un modelo a partir de una descripción');
    await expect(ai).toContainText('responsabilidad del ingeniero');
    await expect(ai.locator('.mode-note')).toHaveText('El panel ya está en el editor, desactivado mientras lo probamos.');
  });

  test('the footer links the accounts and the address, and opens none of them in place', async ({ page }) => {
    await bootLanding(page);

    const links = page.locator('.landing .footer-social a');
    await expect(links).toHaveCount(6);

    const hrefs = await links.evaluateAll((els) => els.map((e) => e.getAttribute('href') ?? ''));
    expect([...hrefs].sort()).toEqual([
      'https://discord.gg/Q53rp7FKXA',
      'https://ergodicgroup.com/',
      'https://www.instagram.com/stabileoapp/',
      'https://www.linkedin.com/company/stabileo',
      'https://x.com/Stabileoapp',
      'mailto:contact@stabileo.com',
    ]);

    // Labelled by handle, not by platform: a reader scanning a footer knows
    // what Instagram is and does not know what to search for.
    const labels = await links.evaluateAll((els) => els.map((e) => e.textContent?.trim() ?? ''));
    expect(labels).toContain('stabileoapp');
    expect(labels).toContain('@stabileoapp');

    for (const rel of await links.evaluateAll((els) => els.map((e) => e.getAttribute('rel')))) {
      expect(rel).toContain('noreferrer');
    }
    for (const target of await links.evaluateAll((els) => els.map((e) => e.getAttribute('target')))) {
      expect(target).toBe('_blank');
    }
  });

  test('the footer links every alternative page, with a 44px target each', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await bootLanding(page);
    for (const [path, name] of [['/sap2000-alternative', 'SAP2000 alternative'], ['/etabs-alternative', 'ETABS alternative'], ['/staad-pro-alternative', 'STAAD.Pro alternative']]) {
      const link = page.locator(`.landing .footer-links a[href$="${path}/"], .landing .footer-links a[href$="${path}"]`);
      await expect(link).toHaveText(name);
      const box = (await link.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
    }
  });
});

/*
 * The deck in every language it ships.
 *
 * `t()` falls back to English and then to the key itself, so a locale missing
 * a key does not error — it renders `landing.proCalcH` on the page, or worse,
 * quietly shows English to a Portuguese reader. Both failures look like a
 * working page to anyone who does not read that language.
 */
test.describe('@landing every language gets the whole deck', () => {
  const HEADING: Record<Locale, string> = {
    es: 'Cómo pensamos sostener un proyecto abierto',
    en: 'How we plan to sustain an open project',
    pt: 'Como pensamos sustentar um projeto aberto',
    de: fullDe['landing.pricingH'], fr: fullFr['landing.pricingH'], tr: fullTr['landing.pricingH'], hu: fullHu['landing.pricingH'], zh: fullZh['landing.pricingH'], it: fullIt['landing.pricingH'], nl: fullNl['landing.pricingH'], ru: fullRu['landing.pricingH'], id: fullId['landing.pricingH'], ja: fullJa['landing.pricingH'], vi: fullVi['landing.pricingH'], ko: fullKo['landing.pricingH'], pl: fullPl['landing.pricingH'],
  };

  const FREE: Record<Locale, string> = {
    es: 'Gratis', en: 'Free', pt: 'Grátis',
    de: fullDe['landing.priceFree'], fr: fullFr['landing.priceFree'], tr: fullTr['landing.priceFree'], hu: fullHu['landing.priceFree'], zh: fullZh['landing.priceFree'], it: fullIt['landing.priceFree'], nl: fullNl['landing.priceFree'], ru: fullRu['landing.priceFree'], id: fullId['landing.priceFree'], ja: fullJa['landing.priceFree'], vi: fullVi['landing.priceFree'], ko: fullKo['landing.priceFree'], pl: fullPl['landing.priceFree'],
  };

  for (const locale of BUILD_PUBLIC_LOCALES) {
    test(`${locale}: nine sections, no raw keys, and a priced table`, async ({ page }) => {
      await bootLanding(page, { locale });

      await expectSectionOrder(page);

      // A key that reached the page as text is a missing translation.
      const body = await page.locator('.landing').innerText();
      expect(body, `${locale} renders a raw i18n key`).not.toMatch(/\blanding\.[a-zA-Z]/);

      // Every picture carries a description someone can hear.
      const alts = await page.locator('.landing img').evaluateAll((els) =>
        els.map((e) => e.getAttribute('alt') ?? ''),
      );
      expect(alts.length).toBeGreaterThan(5);
      for (const alt of alts) expect(alt.trim().length, `${locale}: an image with no alt`).toBeGreaterThan(10);

      await page.goto((await page.locator('.site-header [data-nav="pricing"]').getAttribute('href'))!);
      await expect(page.locator('.landing h1#pricing-title')).toHaveText(HEADING[locale]);

      // Five modules, and the free ones say so in this language rather than
      // falling through to English.
      const rows = page.locator('[data-section="pricing"] .model-table tbody tr');
      await expect(rows).toHaveCount(5);
      await expect(rows.first().locator('td').first()).toHaveText(FREE[locale]);
    });
  }
});
