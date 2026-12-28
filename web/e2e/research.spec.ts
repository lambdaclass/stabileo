import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect } from '@playwright/test';
import { pickLanguage } from './fixtures';
import { EXPERIMENTS } from '../src/components/research/experiments';
import { STABILEO_PAPER_PAGES } from '../src/lib/research/stabileo-paper-pages';
import catalog from '../../research/papers.json' with { type: 'json' };
import type { StabileoTestActions, StabileoTestHooks } from '../src/lib/utils/e2e-hooks';
import { PDF_HREF, ORIGINAL_PDF_HREF } from '../src/lib/paper/pdfs';

const AWAITING_REVIEW = new Set(['bazant-zhou-2002', 'westergaard-1933', 'fajfar-2000', 'irvine-1974', 'ormondroyd-1928', 'mander-1988', 'cross-1932', 'seed-1988', 'billah-1991', 'jakobsen-1994', 'park-2019', 'burland-2003', 'marshall-1982', 'menun-der-kiureghian-2000b', 'strogatz-2005', 'gilbert-2003', 'michell-1904', 'schek-1974', 'zheng-2014', 'kane-2014', 'zienkiewicz-zhu-1987', 'bathe-2000', 'chapelle-1998', 'bathe-dvorkin-1986', 'bucalem-1993', 'bathe-dvorkin-1985', 'batoz-1980', 'courant-1943', 'calladine-1978', 'maxwell-1864', 'hrennikoff-1941', 'turner-1956', 'timoshenko-1921', 'der-kiureghian-1981', 'smeby-der-kiureghian-1985', 'wang-der-kiureghian-2014', 'igusa-der-kiureghian-1985', 'pozzi-der-kiureghian-2015', 'menun-der-kiureghian-2000', 'menun-der-kiureghian-1998', 'der-kiureghian-neuenhofer-1992', 'gay-neto-2014', 'feher-sipos-varkonyi-2026', 'heyman-1966', 'wang-2024', 'adiels-williams-2025']);
const REVIEW_NOTE = /First version|Primera versión|Primeira versão|Erste Version|Première version|İlk sürüm|review rounds?\b|rondas? de revisión|rodadas? de revisão|Prüfrunden?|cycles? de revue|inceleme turu/;

const RESEARCH_PATHS = ['/research', ...EXPERIMENTS.map((e) => e.path)];
const PATH_GROUPS = Array.from({ length: Math.ceil(RESEARCH_PATHS.length / 20) }, (_, i) => RESEARCH_PATHS.slice(i * 20, i * 20 + 20));

for (const locale of BUILD_PUBLIC_LOCALES) for (const [group, paths] of PATH_GROUPS.entries()) {
  test(`@smoke no research page shows a first-version or review-round note in ${locale} (${group + 1}/${PATH_GROUPS.length})`, async ({ page }) => {
    for (const path of paths) {
      await page.goto(`/${locale}${path}/`);
      await expect(page.locator('h1').first()).toBeVisible();
      await expect(page.locator('.rs-review, .rs-g-first')).toHaveCount(0);
      await expect(page.locator('body'), `${locale}${path}`).not.toContainText(REVIEW_NOTE);
    }
  });
}

/**
 * Stabileo Research: the gallery, and the phase-field page running its real simulation (the
 * research WASM, in a worker) for a few load steps on the coarse mesh.
 *
 * Run locally:
 *   npx playwright test --grep "@smoke research"
 */
test.describe('@smoke research', () => {
  test('the gallery shows every runnable experiment before the catalogue', async ({ page }) => {
    await page.goto('/en/research/');
    await expect(page.getByRole('heading', { name: 'Research in structural engineering' })).toBeVisible();
    await expect(page.getByRole('tab', { name: /Reproduced literature/ })).toHaveAttribute('aria-selected', 'true');
    const catalogue = catalog.papers.filter((paper) => !EXPERIMENTS.some((experiment) => experiment.paperId === paper.id));
    await expect(page.locator('.rs-g-card')).toHaveCount(catalogue.length);
    await expect(page.getByText('Research, not a design tool').first()).toBeVisible();
    const cards = page.locator('.rs-g-run .rs-g-runcard');
    expect(EXPERIMENTS.length).toBeGreaterThan(0);
    await expect(cards).toHaveCount(EXPERIMENTS.length);
    expect(await page.locator('.rs-g-run').evaluate((run) => {
      const list = document.querySelector('.rs-g-list')!;
      return Boolean(run.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING)
        && run.getBoundingClientRect().bottom <= list.getBoundingClientRect().top;
    })).toBe(true);
  });

  // One test per experiment: each opens the gallery, checks its card and follows it, so the work of
  // one test does not grow with the gallery.
  for (const experiment of EXPERIMENTS) {
    test(`the gallery card of ${experiment.path} shows its thumbnail and links to the experiment`, async ({ page }) => {
      await page.goto('/en/research/');
      const cards = page.locator('.rs-g-run .rs-g-runcard');
      expect(catalog.papers.some((paper) => paper.id === experiment.paperId)).toBe(true);
      const path = `/en${experiment.path}/`;
      const card = cards.filter({ has: page.locator(`h3 a[href="${path}"]`) });
      await expect(card).toHaveCount(1);
      const heading = card.getByRole('heading');
      await expect(heading).toBeVisible();
      const title = (await heading.innerText()).trim();
      expect(title.length).toBeGreaterThan(0);
      const paper = catalog.papers.find((p) => p.id === experiment.paperId)!;
      const rounds = new Set((paper.reviews ?? []).flatMap((r) => ('round' in r ? [r.round] : []))).size;
      if (AWAITING_REVIEW.has(experiment.paperId)) {
        expect(paper.reviews ?? []).toEqual([]);
        expect(rounds).toBe(0);
      } else expect(rounds).toBeGreaterThan(0);
      await expect(card.locator('.rs-g-first')).toHaveCount(0);
      await expect(card).not.toContainText(REVIEW_NOTE);
      // Every runnable experiment shows its build-time thumbnail, never the field icon.
      await expect(card.locator('.rs-g-thumb-icon')).toHaveCount(0);
      await expect(card.locator('a.rs-g-thumb')).toHaveAttribute('href', path);
      const img = card.locator('img');
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
      const link = card.getByRole('link', { name: 'Read & run', exact: true });
      await expect(link).toHaveAttribute('href', path);
      await link.click();
      await expect(page).toHaveURL(new URL(path, page.url()).href);
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
      await expect(page.locator('.rs-review')).toHaveCount(0);
      await expect(page.locator('body')).not.toContainText(REVIEW_NOTE);
    });
  }

  test('the gallery lists Stabileo’s own papers apart from the catalogue and filters them by track', async ({ page }) => {
    await page.goto('/en/research/');
    const literatureTab = page.getByRole('tab', { name: /Reproduced literature/ });
    const ownTab = page.getByRole('tab', { name: /Original research/ });
    const own = page.locator('#stabileo-research');
    await expect(literatureTab).toHaveAttribute('aria-selected', 'true');
    await expect(ownTab).toHaveAttribute('aria-selected', 'false');
    await expect(page.locator('.rs-g-run')).toBeVisible();
    await expect(own).toBeHidden();
    await ownTab.click();
    await expect(ownTab).toHaveAttribute('aria-selected', 'true');
    await expect(page).toHaveURL(/\/en\/research\/#stabileo-research$/);
    await expect(own).toBeVisible();
    await expect(page.locator('.rs-g-run')).toBeHidden();
    await expect(own.getByRole('heading', { name: 'Original research by Stabileo' })).toBeVisible();
    const jaie = own.locator('.rs-g-jaie');
    await expect(jaie).toBeVisible();
    await expect(jaie.locator('h3 a')).toHaveAttribute('href', '/en/paper/');
    await expect(jaie.getByRole('link', { name: 'Read full paper →', exact: true })).toHaveAttribute('href', '/en/paper/');
    await expect(jaie.locator(`a[href="${PDF_HREF}"][download]`)).toHaveCount(1);
    await expect(jaie.locator(`a[href="${ORIGINAL_PDF_HREF}"][download]`)).toHaveCount(1);
    await expect(jaie.getByRole('link', { name: 'Talk notes →', exact: true })).toHaveAttribute('href', '/en/blog/jaie-2026-talk/');
    const cards = own.locator('.rs-g-own-card');
    const numbers = () => cards.locator('.rs-g-own-no').allInnerTexts();
    const ownPapers = catalog.papers.filter((paper) => paper.id.startsWith('carrone-2026-'));
    const catalogue = catalog.papers.filter((paper) => !EXPERIMENTS.some((experiment) => experiment.paperId === paper.id));
    await expect(cards).toHaveCount(19);
    expect(ownPapers).toHaveLength(19);
    await expect(page.locator('.rs-g-list .rs-g-card')).toHaveCount(catalogue.length - 19);
    for (const paper of ownPapers) {
      await expect(own.locator(`a[href="https://doi.org/${paper.doi}"]`)).toHaveCount(1);
      await expect(page.locator(`.rs-g-list a[href="https://doi.org/${paper.doi}"]`)).toHaveCount(0);
    }
    const badges = cards.locator('.rs-g-status:not(.rs-g-interactive)');
    await expect(badges).toHaveCount(19);
    await expect(badges.filter({ hasText: 'Proposed' })).toHaveCount(0);
    await expect(badges.filter({ hasText: /^Open preprint · Lean 4 proofs$/ })).toHaveCount(14);
    await expect(badges.filter({ hasText: /^Open preprint$/ })).toHaveCount(4);
    await expect(badges.filter({ hasText: /^Working preprint$/ })).toHaveCount(1);
    await expect(cards.filter({ has: page.locator('.rs-g-own-no', { hasText: /^18$/ }) }).locator('.rs-g-status')).toHaveText('Working preprint');
    await expect(cards.locator('.rs-g-interactive')).toHaveCount(14);
    const figures = cards.locator('.rs-g-own-thumb img');
    await expect(figures).toHaveCount(19);
    for (const img of await figures.all()) {
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
    }
    await expect(own.getByRole('link', { name: 'Overview of the 19 papers on the blog →', exact: true })).toHaveAttribute('href', '/en/blog/nineteen-papers-verified-structural-engineering/');
    expect(STABILEO_PAPER_PAGES.map(([number]) => number)).toEqual(Array.from({ length: 19 }, (_, i) => String(i + 1).padStart(2, '0')));
    await expect(own.locator('a.rs-g-own-page')).toHaveCount(19);
    for (const [number, slug] of STABILEO_PAPER_PAGES) {
      const card = cards.filter({ has: page.locator('.rs-g-own-no', { hasText: new RegExp(`^${number}$`) }) });
      const href = `/en/research/papers/${slug}/`;
      await expect(card.locator('h3 a')).toHaveAttribute('href', href);
      await expect(card.getByRole('link', { name: 'Read the plain-language summary →', exact: true })).toHaveAttribute('href', href);
    }
    const links = cards.locator('.rs-g-own-links a');
    await expect(links).toHaveCount(19 * 3);
    for (const viewport of [{ width: 1280, height: 900 }, { width: 360, height: 740 }]) {
      await page.setViewportSize(viewport);
      const small = await links.evaluateAll((all) => all.map((a) => a.getBoundingClientRect()).filter((box) => box.width < 44 || box.height < 44).length);
      expect(small, `${viewport.width}×${viewport.height}`).toBe(0);
    }
    await page.setViewportSize({ width: 1280, height: 720 });

    const tracks = own.getByRole('group', { name: 'Track' });
    const all = tracks.getByRole('button', { name: 'All (19)', exact: true });
    const math = tracks.getByRole('button', { name: 'Applied math & formal verification (10)', exact: true });
    const engineering = tracks.getByRole('button', { name: 'Structural, seismic & geotechnical (9)', exact: true });
    await expect(all).toHaveAttribute('aria-pressed', 'true');
    await math.click();
    await expect(math).toHaveAttribute('aria-pressed', 'true');
    await expect(cards).toHaveCount(10);
    expect(await numbers()).toEqual(['01', '02', '08', '09', '12', '13', '14', '15', '16', '17']);
    await engineering.click();
    await expect(cards).toHaveCount(9);
    expect(await numbers()).toEqual(['03', '04', '05', '06', '07', '10', '11', '18', '19']);
    await all.click();
    await expect(cards).toHaveCount(19);
    await expect(page.locator('.rs-g-list .rs-g-card')).toHaveCount(catalogue.length - 19);

    await literatureTab.click();
    await expect(literatureTab).toHaveAttribute('aria-selected', 'true');
    await expect(page).toHaveURL(/\/en\/research\/$/);
    await expect(own).toBeHidden();
    await expect(page.locator('.rs-g-run')).toBeVisible();

    await page.goto('/en/research/#stabileo-research');
    await expect(ownTab).toHaveAttribute('aria-selected', 'true');
    await expect(own).toBeVisible();
    await expect(page.locator('.rs-g-run')).toBeHidden();
  });

  test('the phase-field page replaces its prerendered copy only once the replay has arrived, so the viewer does not jump', async ({ page }) => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route(/shauer-2025\/replay\.srpl$/, async (route) => { await held; await route.continue(); });
    await page.addInitScript(() => {
      new MutationObserver((_, observer) => {
        if (document.getElementById('prerender') || !document.querySelector('#app .rs-app')) return;
        (window as unknown as { __steps: string | null }).__steps = document.querySelector('#app .rs-app')!.getAttribute('data-steps');
        observer.disconnect();
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto('/en/research/fracture/shauer-2025/');
    await expect(page.locator('#prerender .rs-app')).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(page.locator('#prerender')).toHaveCount(1);
    release();
    await expect(page.locator('#prerender')).toHaveCount(0);
    await expect(page.locator('#app .rs-compare-line')).toBeVisible();
    expect(Number(await page.evaluate(() => (window as unknown as { __steps: string | null }).__steps))).toBeGreaterThan(0);
  });

  test('the phase-field experiment replays, then runs load steps live and plots the force', async ({ page }) => {
    const wasm: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('phasefield_bg.wasm')) wasm.push(r.url());
    });
    await page.goto('/en/research/fracture/shauer-2025/');
    await expect(page.getByText('Research, not a design tool').first()).toBeVisible();
    const app = page.locator('.rs-app');
    await expect(app).toHaveAttribute('data-source', 'replay');
    await expect.poll(async () => Number(await app.getAttribute('data-steps')), { timeout: 30_000 }).toBeGreaterThanOrEqual(70);
    await expect(page.locator('.sfv canvas').first()).toBeVisible();
    expect(wasm, 'the solver WASM loads only when a live run starts').toHaveLength(0);

    await page.locator('#rs-tab-parameters').click();
    await page.locator('#p-mesh').selectOption('coarse');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(app).toHaveAttribute('data-source', 'live');
    await expect.poll(async () => Number(await app.getAttribute('data-steps')), { timeout: 45_000 }).toBeGreaterThanOrEqual(5);
    await page.locator('#rs-tab-force').click();
    const curve = page.locator('#rs-panel-force svg path[stroke-width="1.75"]').first();
    await expect(curve).toBeVisible();
    expect(((await curve.getAttribute('d')) ?? '').split('L').length).toBeGreaterThanOrEqual(5);
    expect(wasm.length).toBeGreaterThan(0);
    // The live mesh was rebuilt while Parameters hid the viewer. A positive-size resize
    // must fit the camera and draw geometry, not just reveal an empty WebGL canvas.
    await page.locator('#rs-tab-viewer').click();
    await expect.poll(() => page.locator('.sfv canvas').first().evaluate((canvas: HTMLCanvasElement) => {
      const copy = document.createElement('canvas');
      copy.width = canvas.width; copy.height = canvas.height;
      const ctx = copy.getContext('2d')!;
      ctx.drawImage(canvas, 0, 0);
      const pixels = ctx.getImageData(0, 0, copy.width, copy.height).data;
      let different = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (Math.abs(pixels[i] - pixels[0]) + Math.abs(pixels[i + 1] - pixels[1]) + Math.abs(pixels[i + 2] - pixels[2]) > 30) different++;
      }
      return different / (copy.width * copy.height);
    })).toBeGreaterThan(0.01);
  });

  test('the application and the landing do not load research code', async ({ page }) => {
    const research: string[] = [];
    page.on('request', (r) => {
      if (/research-wasm|ResearchPage|sim\.worker|ScalarFieldViewer/.test(r.url())) research.push(r.url());
    });
    await page.goto('/en/');
    await page.waitForLoadState('networkidle');
    expect(research).toEqual([]);
  });

  for (const width of [390, 1120, 1280]) {
    test(`the experiment page reflows at ${width} px: nothing is cut off`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/en/research/fracture/shauer-2025/');
      await expect(page.locator('.rs-app')).toHaveAttribute('data-source', 'replay');
      await page.waitForTimeout(1000);
      const m = await page.evaluate(() => {
        const landing = document.querySelector('.landing') as HTMLElement;
        const pane = document.querySelector('.rs-shell-app') as HTMLElement;
        const article = document.querySelector('.rs-shell-article') as HTMLElement;
        return { lw: landing.scrollWidth, lc: landing.clientWidth, pw: pane.scrollWidth, pc: pane.clientWidth, ar: article.getBoundingClientRect().right, iw: innerWidth };
      });
      expect(m.lw).toBeLessThanOrEqual(m.lc + 1);
      expect(m.pw).toBeLessThanOrEqual(m.pc + 1);
      expect(m.ar).toBeLessThanOrEqual(m.iw + 1);
    });
  }

  test('the research page uses Plex Sans for Latin text and its Greek and maths subset', async ({ page }) => {
    await page.goto('/en/research/fracture/shauer-2025/');
    await page.waitForLoadState('networkidle');
    const loaded = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((f) => f.family.includes('IBM Plex Sans') && f.status === 'loaded').map((f) => f.unicodeRange);
    });
    expect(loaded.some((r) => r.includes('U+20-7E'))).toBe(true);
    expect(loaded.some((r) => r.includes('U+370-3FF'))).toBe(true);
  });
});

test.describe('@smoke research review regressions', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      class WorkerStub {
        onmessage: ((e: { data: unknown }) => void) | null = null;
        terminate() {}
        postMessage(message: { type: string; runId: number; config: string }) {
          if (message.type !== 'run') return;
          (window as unknown as { sentConfig: string }).sentConfig = message.config;
          queueMicrotask(() => {
            const runId = message.runId;
            this.onmessage?.({ data: { type: 'mesh', runId, nodes: new Float64Array([0, 0, 1, 0, 1, 1, 0, 1]), elements: new Uint32Array([0, 1, 2, 3]) } });
            this.onmessage?.({ data: { type: 'step', runId,
              step: { step: 0, pseudotime: 0.01, displacement: 0.001, reaction: 1, iterations: 1, converged: true, residual: 0, damage_max: 0.1, damage_min: 0, elastic_energy: 1, fracture_energy: 0.1 },
              damage: new Float32Array(4), displacement: new Float32Array(8), syy: new Float32Array([1]) } });
            this.onmessage?.({ data: { type: 'done', runId, seconds: 0.1 } });
          });
        }
      }
      window.Worker = WorkerStub as unknown as typeof Worker;
    });
    await page.goto('/en/research/fracture/shauer-2025/?step=0');
    await expect.poll(async () => Number(await page.locator('.rs-app').getAttribute('data-steps'))).toBeGreaterThan(0);
    await page.locator('#rs-tab-parameters').click();
  });

  test('replacing a material parameter sends the new configuration and malformed input disables Run', async ({ page }) => {
    const input = page.locator('#p-e');
    const run = page.getByRole('button', { name: 'Run', exact: true });
    await input.fill('123.5');
    await input.blur();
    await run.click();
    const config = await page.evaluate(() => JSON.parse((window as unknown as { sentConfig: string }).sentConfig));
    expect(config.material).toEqual({ e: 123.5, nu: 0.3, gc: 0.0027, l0: 0.0075, plane: 'strain' });
    await input.fill('oops');
    await input.blur();
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(input).toHaveValue('oops');
    await expect(run).toBeDisabled();
    await input.fill('200');
    await input.blur();
    await expect(run).toBeEnabled();
  });

  test('article parameter links correct malformed input and run', async ({ page }) => {
    const input = page.locator('#p-l0');
    await input.fill('oops');
    await input.blur();
    await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'try ℓ = 0.015 mm', exact: true }).click();
    await expect(input).toHaveValue('0.015');
    await expect(input).toHaveAttribute('aria-invalid', 'false');
    await expect(page.locator('.rs-app')).toHaveAttribute('data-source', 'live');
    expect(await page.evaluate(() => JSON.parse((window as unknown as { sentConfig: string }).sentConfig).material.l0)).toBe(0.015);
    await expect(page.locator('.rs-app')).toHaveAttribute('data-steps', '1');
  });

  test('article step links restore the reference replay after a custom load-step run', async ({ page }) => {
    await page.locator('#p-dt').selectOption('0.06');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.locator('.rs-app')).toHaveAttribute('data-source', 'live');
    expect(await page.evaluate(() => JSON.parse((window as unknown as { sentConfig: string }).sentConfig).controls.dt)).toBe(0.06);
    await page.getByRole('button', { name: 'the peak load (step 56)', exact: true }).click();
    await expect(page.locator('.rs-app')).toHaveAttribute('data-source', 'replay');
    await expect(page.getByRole('slider', { name: 'Load step shown' })).toHaveValue('56');
    await expect.poll(async () => Number(await page.locator('.rs-app').getAttribute('data-steps'))).toBeGreaterThan(70);
  });

  test('live stress falls back to damage on returning to replay, including controls and legend', async ({ page }) => {
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await page.locator('#rs-tab-viewer').click();
    const stress = page.getByRole('radio', { name: 'σyy', exact: true });
    await stress.click();
    await expect(stress).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.shell-legend')).toContainText('σyy');
    await page.locator('#rs-tab-parameters').click();
    await page.getByRole('button', { name: 'Back to the replay' }).click();
    await page.locator('#rs-tab-viewer').click();
    await expect(stress).toBeDisabled();
    await expect(page.getByRole('radio', { name: 'Damage d', exact: true })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.shell-legend')).toBeVisible();
    await expect(page.locator('.shell-legend')).toContainText('Damage d');
    await expect(page.locator('.shell-legend')).not.toContainText('σyy');
  });
});

test('@smoke destroying the research page aborts the replay fetch it retries itself and ignores a late resolution', async ({ page }) => {
  await page.addInitScript(() => {
    const original = window.fetch;
    const state = window as unknown as { replaySignal: AbortSignal; releaseReplay: () => void; replayTicks: number; replayCalls: number };
    state.replayTicks = 0;
    state.replayCalls = 0;
    const timeout = window.setTimeout;
    window.setTimeout = ((handler: TimerHandler, delay?: number, ...args: unknown[]) => {
      if (delay === 110) state.replayTicks++;
      return timeout(handler, delay, ...args);
    }) as typeof window.setTimeout;
    window.fetch = async (url, init) => {
      if (String(url).includes('replay.srpl') && state.replayCalls++ === 0) throw new TypeError('offline');
      const response = await original(url, init);
      if (String(url).includes('replay.srpl')) {
        state.replaySignal = init!.signal!;
        const body = await response.arrayBuffer();
        await new Promise<void>((resolve) => { state.releaseReplay = resolve; });
        // Deliberately resolve successfully even after abort, exercising the continuation guard.
        return new Response(body);
      }
      return response;
    };
  });
  await page.goto('/en/research/fracture/shauer-2025/');
  await page.waitForFunction(() => !!(window as unknown as { releaseReplay: unknown }).releaseReplay);
  await expect(page.locator('#prerender')).toHaveCount(0);
  await expect(page.locator('#app .rs-app')).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('stabileo-navigate', { detail: '/' })));
  await expect(page.locator('.rs-app')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { replaySignal: AbortSignal }).replaySignal.aborted)).toBe(true);
  await page.evaluate(() => (window as unknown as { releaseReplay: () => void }).releaseReplay());
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as unknown as { replayTicks: number }).replayTicks)).toBe(0);
});

// The step slider's accessible name in each language (research i18n.ts, loadStepShown).
const LOAD_STEP: Record<string, string> = { en: 'Load step shown', es: 'Paso de carga mostrado', pt: 'Passo de carga exibido' };
for (const locale of ['es', 'pt', 'en']) {
  test(`@smoke research locale ${locale} preserves replay deep-link state`, async ({ page }) => {
    const query = '?step=56&mesh=0&view=tip&deformed=0';
    await page.goto(`/en/research/fracture/shauer-2025/${query}`);
    await expect(page.getByRole('slider', { name: 'Load step shown' })).toHaveValue('56');
    await pickLanguage(page, 'nav-lang', locale);
    await expect(page).toHaveURL(new RegExp(`/${locale}/research/fracture/shauer-2025/\\?step=56&mesh=0&view=tip&deformed=0$`));
    await expect(page.getByRole('slider', { name: LOAD_STEP[locale] })).toHaveValue('56');
  });
}

for (const mode of ['basic', 'pro']) test(`@smoke research navigation preserves ${mode} editor changes against public-page shortcuts`, async ({ page }) => {
  await page.goto(`/app/${mode}?e2e=1`);
  await page.waitForFunction(() => !!window.__stabileoActions);
  const before = await page.evaluate(async () => {
    const app = window as unknown as { __stabileo: StabileoTestHooks; __stabileoActions: StabileoTestActions };
    await app.__stabileoActions.loadExample('portal-frame');
    const id = app.__stabileo.nodeIds()[0];
    const position = app.__stabileo.nodePos(id)!;
    app.__stabileoActions.moveNode(id, position.x + 0.25, position.y, position.z);
    app.__stabileoActions.selectNodes([id]);
    // PRO reads the physical model off each edit in an effect: the snapshot is the settled one.
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    return { snapshot: JSON.parse(app.__stabileo.serializeProject()).snapshot, id, position, edited: app.__stabileo.nodePos(id), undo: app.__stabileo.undoCount(), timeOrigin: performance.timeOrigin };
  });
  await page.keyboard.press('ControlOrMeta+c');
  await page.locator('.logo-home').click();
  // The nav collapses into its menu at laptop widths; open it when it has.
  const toggle = page.locator('.nav-toggle');
  if (await toggle.isVisible()) await toggle.click();
  await page.locator('.nav [data-nav="research"]').click();
  await expect(page.getByRole('heading', { name: 'Research in structural engineering' })).toBeVisible();
  for (const destination of ['/research/', '/blog/', '/']) {
    await page.evaluate(path => window.dispatchEvent(new CustomEvent('stabileo-navigate', { detail: path })), destination);
    await expect(page.locator('.app-container')).toHaveClass(/hidden-behind-landing/);
    await expect(page.locator('.app-container')).toHaveCSS('pointer-events', 'none');
    for (const key of ['Delete', 'Backspace', 'Control+z', 'Control+v', 'ControlOrMeta+z', 'ControlOrMeta+v', 'ControlOrMeta+x', 'ControlOrMeta+y']) await page.keyboard.press(key);
    await page.waitForTimeout(200);
  }
  await page.locator('.nav-actions > button.btn-primary').click();
  await expect(page.locator('.app-container')).toBeVisible();
  const after = await page.evaluate((id) => {
    const app = window as unknown as { __stabileo: StabileoTestHooks };
    return { snapshot: JSON.parse(app.__stabileo.serializeProject()).snapshot, edited: app.__stabileo.nodePos(id), undo: app.__stabileo.undoCount(), timeOrigin: performance.timeOrigin };
  }, before.id);
  expect(after).toEqual({ snapshot: before.snapshot, edited: before.edited, undo: before.undo, timeOrigin: before.timeOrigin });
  expect(after.undo).toBeGreaterThan(0);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => page.evaluate((id) => (window as unknown as { __stabileo: StabileoTestHooks }).__stabileo.nodePos(id), before.id)).toEqual(before.position);
});

test('@smoke research navigation cancels a delayed editor mount', async ({ page }) => {
  const requested = Promise.withResolvers<string>();
  const release = Promise.withResolvers<void>();
  await page.route(/\/assets\/App-[^/]+\.js$/, async (route) => {
    requested.resolve(route.request().url());
    await release.promise;
    await route.continue();
  });
  await page.addInitScript(() => {
    window.addEventListener('stabileo-app-ready', () => {
      document.documentElement.dataset.appReady = 'true';
    }, { once: true });
  });
  await page.goto('/en/');
  const timeOrigin = await page.evaluate(() => performance.timeOrigin);
  const heading = page.getByRole('heading', { name: 'Research in structural engineering' });
  try {
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('stabileo-enter-app')));
    await requested.promise;
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('stabileo-navigate', { detail: '/research/' })));
    await expect(heading).toBeVisible();
  } finally {
    release.resolve();
  }

  await page.evaluate(async (url) => {
    await import(url);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  }, await requested.promise);
  await expect(heading).toBeVisible();
  await expect(page).toHaveURL(/\/en\/research\/$/);
  await expect(page.locator('.app-container')).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-app-ready');
  await expect.poll(() => heading.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
  })).toBe(true);

  await page.locator('.nav-actions > button.btn-primary').click();
  await expect(page).toHaveURL(/\/app\/basic(\?|$)/);
  await expect(page.getByTestId('ribbon')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true');
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(timeOrigin);
});

for (const failure of ['constructor', 'unavailable', 'error']) {
  test(`@smoke research displays pre-mesh ${failure} failure`, async ({ page }) => {
    await page.addInitScript((kind) => {
      window.Worker = class {
        onmessage: ((e: { data: unknown }) => void) | null = null;
        constructor() { if (kind === 'constructor') throw new Error('test solver failure'); }
        terminate() {}
        postMessage(m: { runId: number }) {
          queueMicrotask(() => this.onmessage?.({ data: { type: kind, runId: m.runId, message: 'test solver failure' } }));
        }
      } as unknown as typeof Worker;
    }, failure);
    await page.goto('/en/research/fracture/shauer-2025/');
    await expect.poll(async () => Number(await page.locator('.rs-app').getAttribute('data-steps'))).toBeGreaterThan(0);
    await page.locator('#rs-tab-parameters').click();
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await page.locator('#rs-tab-viewer').click();
    await expect(page.locator('.rs-placeholder')).toContainText('The solver failed. Retry or return to the replay in Parameters.');
    await expect(page.locator('.rs-placeholder')).not.toContainText('Loading the replay');
    await expect(page.locator('body')).not.toContainText('test solver failure');
  });
}

test('@smoke research short desktop reaches Run, Stop and Back to replay', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.addInitScript(() => {
    // Keep a run pending so Stop is available deterministically.
    window.Worker = class { postMessage() {} terminate() {} } as unknown as typeof Worker;
  });
  await page.goto('/en/research/fracture/shauer-2025/');
  await expect.poll(async () => Number(await page.locator('.rs-app').getAttribute('data-steps'))).toBeGreaterThan(0);
  await page.locator('#rs-tab-parameters').click();
  const panel = page.locator('#rs-panel-parameters');
  await expect(panel).toHaveCSS('overflow-y', 'auto');
  expect(await panel.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByRole('button', { name: 'Back to the replay', exact: true }).click();
  await expect(page.locator('.rs-app')).toHaveAttribute('data-source', 'replay');
});

for (const interaction of ['viewer', 'wheel', 'camera', 'tab', 'keyboard tab', 'article tab']) {
  test(`@smoke research playback stops on ${interaction} interaction`, async ({ page }) => {
    await page.goto('/en/research/fracture/shauer-2025/');
    await expect(page.locator('#prerender')).toHaveCount(0);
    const slider = page.getByRole('slider', { name: 'Load step shown' });
    await expect(page.locator('.sfv canvas').first()).toBeVisible();
    await slider.scrollIntoViewIfNeeded();
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
    if (interaction === 'viewer') await page.locator('.sfv canvas').first().click();
    else if (interaction === 'wheel') {
      await page.locator('.sfv canvas').first().hover();
      await page.mouse.wheel(0, 50);
    } else if (interaction === 'camera') await page.getByRole('button', { name: 'Zoom to extents', exact: true }).click();
    else if (interaction === 'article tab') await page.getByRole('button', { name: 'the force', exact: true }).click();
    else if (interaction === 'tab') await page.locator('#rs-tab-force').click();
    else {
      await page.locator('#rs-tab-viewer').focus();
      await page.keyboard.press('ArrowRight');
    }
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
    const step = await slider.inputValue();
    await page.waitForTimeout(350);
    await expect(slider).toHaveValue(step);
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect.poll(() => slider.inputValue()).not.toBe(step);
  });
}

test('@smoke public-page entry installs editor hooks after its lazy mount', async ({ page }) => {
  await page.goto('/en/research/?e2e=1');
  await expect(page.getByRole('heading', { name: 'Research in structural engineering' })).toBeVisible();
  const origin = await page.evaluate(() => performance.timeOrigin);
  await page.locator('.nav-actions > button.btn-primary').click();
  await expect.poll(() => page.evaluate(() => !!window.__stabileo)).toBe(true);
  await expect(page.locator('canvas').first()).toBeVisible();
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin);
});

// Real layout coverage; run in CI with browsers available (no worker stub).
for (const locale of BUILD_PUBLIC_LOCALES) {
  for (const viewport of [{ width: 360, height: 800 }, { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 810, height: 1080 }]) {
    test(`Shauer accessible reflow ${locale} ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(`/${locale}/research/fracture/shauer-2025/`);
      const viewer = page.locator('.rs-viewer-slot');
      await expect(viewer).toBeVisible();
      await expect.poll(async () => (await viewer.boundingBox())?.y ?? Infinity).toBeLessThan(viewport.height - 44);
      for (const tab of ['viewer', 'force', 'convergence', 'parameters']) {
        await page.locator(`#rs-tab-${tab}`).click();
        const metrics = await page.evaluate(() => {
          const pane = document.querySelector('.rs-app') as HTMLElement;
          const visible = (e: Element) => e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0;
          const controls = [...pane.querySelectorAll('button, select, input')].filter(visible);
          return {
            overflow: document.documentElement.scrollWidth - innerWidth,
            paneOverflow: pane.scrollWidth - pane.clientWidth,
            small: controls.filter(e => {
              const r = e.getBoundingClientRect(); return r.width < 44 || r.height < 44;
            }).map(e => e.outerHTML),
            tiny: [...pane.querySelectorAll('button, input, select, label, .sfv-mark, .rs-seg-label, .rs-tog-label')].filter(visible)
              .filter(e => parseFloat(getComputedStyle(e).fontSize) < 12).map(e => e.outerHTML),
          };
        });
        expect(metrics.overflow).toBeLessThanOrEqual(1);
        expect(metrics.paneOverflow).toBeLessThanOrEqual(1);
        expect(metrics.small).toEqual([]);
        expect(metrics.tiny).toEqual([]);
      }
      await page.locator('#rs-tab-convergence').click();
      const readout = page.locator('#rs-panel-convergence .chart input[type=range]').last();
      const shown = page.locator('#rs-panel-convergence .readout').last();
      await readout.focus();
      await expect(shown).toBeVisible();
      const first = await shown.innerText();
      await readout.press('ArrowRight');
      await expect(shown).not.toHaveText(first);
      const second = await shown.innerText();
      await readout.evaluate((el: HTMLInputElement) => { el.value = el.max; el.dispatchEvent(new Event('input', { bubbles: true })); });
      await expect(shown).not.toHaveText(second);
    });
  }
}

test('@smoke the research search finds papers by name, author, field, status and decade', async ({ page }) => {
  await page.goto('/es/research/');
  await expect(page.locator('#prerender')).toHaveCount(0);
  const search = page.getByTestId('research-search');
  const cards = page.locator('.rs-g-runcard');
  const bylines = () => cards.locator('.rs-g-by').allInnerTexts();
  await expect(cards).toHaveCount(EXPERIMENTS.length);
  const papers = EXPERIMENTS.map((e) => catalog.papers.find((p) => p.id === e.paperId)!);

  await search.fill('Kiureghian');
  const byAuthor = papers.filter((p) => p.crossref.authors.some((a) => a.includes('Kiureghian'))).length;
  await expect.poll(async () => { const b = await bylines(); return b.length >= byAuthor && b.length < papers.length && b.every((x) => x.includes('Kiureghian')); }).toBe(true);
  await expect.poll(async () => (await page.getByTestId('research-count').innerText()).includes(String((await cards.count()) + (await page.locator('#literature .rs-g-list > li').count())))).toBe(true);

  await search.fill('');
  const field = papers[0].area;
  await page.getByTestId('research-field').selectOption(field);
  await expect(cards).toHaveCount(papers.filter((p) => p.area === field).length);

  await page.getByTestId('research-field').selectOption('');
  const decade = String(Math.floor(papers[0].crossref.year / 10) * 10);
  await page.getByTestId('research-decade').selectOption(decade);
  await page.getByTestId('research-order').selectOption('oldest');
  const inDecade = papers.filter((p) => String(Math.floor(p.crossref.year / 10) * 10) === decade).sort((a, b) => a.crossref.year - b.crossref.year);
  await expect(cards).toHaveCount(inDecade.length);
  expect((await bylines())[0]).toContain(String(inDecade[0].crossref.year));

  await search.fill('zzz-no-such-paper');
  await expect(page.getByTestId('research-empty')).toBeVisible();
  await page.getByTestId('research-clear').click();
  await expect(search).toHaveValue('');
  await expect(cards).toHaveCount(EXPERIMENTS.length);
  await expect(page.getByTestId('research-count')).toHaveCount(0);
});

test('@smoke while a prerendered research page loads its code, the page has one main heading', async ({ page }) => {
  const release = Promise.withResolvers<void>();
  const requested = Promise.withResolvers<void>();
  await page.route('**/assets/RiksCrisfieldPage-*.js', async (route) => { requested.resolve(); await release.promise; await route.continue(); });
  await page.goto('/de/research/benchmarks/riks-crisfield/', { waitUntil: 'domcontentloaded' });
  await requested.promise;
  await expect(page.locator('#prerender h1')).toBeVisible();
  await expect(page.locator('h1')).toHaveCount(1);
  release.resolve();
  await expect(page.locator('#prerender')).toHaveCount(0);
  await expect(page.locator('h1')).toHaveCount(1);
});
