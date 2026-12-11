import type { Release } from '../src/lib/store/model.svelte';
import { BUILD_FEATURES } from './build-features';
/**
 * Re-check prompt for old projects, and reproducible results (roadmap: "Trust and verification
 * backlog", items 8 and 9).
 *
 *  - A project saved before projects recorded which version solved them opens with a notice
 *    that lists only the registered changes that concern THAT model, cannot be dismissed
 *    without acknowledging it, and leaves the results marked stale until they are re-run.
 *  - The same model solved twice, and on the worker vs the main thread, gives bit-identical
 *    results; the reproduce dialog confirms a report's provenance.
 */
import { BUILD_OFFERED_LOCALES } from './build-locales';
import { test, expect, loadModel, solveModel, bootPro } from './fixtures';
import type { Locator, Page } from '@playwright/test';

/** Opens the notices board, unless a workspace covers it and the stale notice stands over that on its own. */
async function openBoard(page: import('@playwright/test').Page) {
  const toggle = page.getByTestId('containment-toggle'), banner = page.getByTestId('recheck-stale-banner');
  await expect(toggle.or(banner).first()).toBeVisible();
  if (await banner.isVisible()) return;
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
}

if (BUILD_FEATURES.proPlatesUnified) {

  // Vite names the lazy chunk after applicability.ts; full-registry.ts is its static dependency.
  const NOTICE_CHUNK = '**/applicability-*.js';

  // This spec is about the notice: it must open untouched (fixtures.ts presses «Continue» elsewhere).
  test.use({ recheckNotice: 'assert' });

  const STEEL = { id: 1, name: 'F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 235 };
  const CONCRETE = { id: 2, name: 'H-25', e: 30000, nu: 0.2, rho: 25, fy: 25 };

  /** A `.ded` as a build before solve stamps wrote it: no `snapshot.solvedWith`. */
  function oldProject(materialId: 1 | 2, type: 'truss' | 'frame') {
    const rel = { my: false, mz: false, t: false } satisfies Release;
    return {
      version: '2.0',
      name: materialId === 1 ? 'Old steel truss' : 'Old concrete frame',
      timestamp: '2026-09-01T12:00:00.000Z',
      analysisMode: 'pro',
      snapshot: {
        localAxisConvention: 'zUpStrongAxis',
        nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 4, y: 0, z: 0 }], [3, { id: 3, x: 2, y: 0, z: 2 }]],
        materials: [[1, STEEL], [2, CONCRETE]],
        sections: [[1, { id: 1, name: 'S', a: 0.01, iz: 1e-4, iy: 1e-4, j: 1e-5, b: 0.2, h: 0.3 }]],
        elements: [
          [1, { id: 1, type, nodeI: 1, nodeJ: 3, materialId, sectionId: 1, releaseI: rel, releaseJ: rel }],
          [2, { id: 2, type, nodeI: 3, nodeJ: 2, materialId, sectionId: 1, releaseI: rel, releaseJ: rel }],
          [3, { id: 3, type, nodeI: 1, nodeJ: 2, materialId, sectionId: 1, releaseI: rel, releaseJ: rel }],
        ],
        supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }], [2, { id: 2, nodeId: 2, type: 'fixed3d' }]],
        loads: [{ type: 'nodal3d', data: { id: 1, nodeId: 3, fx: 0, fy: 0, fz: -20, mx: 0, my: 0, mz: 0, caseId: 1 } }],
        loadCases: [{ id: 1, type: 'D', name: 'Dead Load' }],
        combinations: [],
        nextId: { node: 4, material: 3, section: 2, element: 4, support: 3, load: 2, loadCase: 2, combination: 1 },
      },
    };
  }

  const recheck = (page: Page) => page.evaluate(() => window.__stabileo.recheck());

  test.describe('@smoke re-check prompt for old projects', () => {
    test('keeps old results stale and acknowledgement disabled while notice details load', async ({ pro: page }) => {
      let requested = false;
      let release!: () => void;
      const pending = new Promise<void>(resolve => { release = resolve; });
      await page.route(NOTICE_CHUNK, async route => {
        requested = true;
        await pending;
        await route.continue();
      });
      try {
        expect(await page.evaluate(f => window.__stabileoActions.loadProject(f), oldProject(1, 'frame'))).toBe(true);
        await expect(page.getByTestId('recheck-notice')).toBeVisible();
        await expect.poll(() => requested).toBe(true);
        await expect(page.getByTestId('recheck-later')).toBeDisabled();
        await expect(page.getByTestId('recheck-rerun')).toBeDisabled();
        expect((await recheck(page)).stale).toBe(true);
      } finally {
        release();
      }
      await expect(page.locator('[data-change-id="cirsoc301-tension-needs-connection"]')).toBeVisible();
      await expect(page.getByTestId('recheck-later')).toBeDisabled();
      await page.getByTestId('recheck-ack').check();
      await expect(page.getByTestId('recheck-later')).toBeEnabled();
      await page.getByTestId('recheck-later').click();
      await expect(page.getByTestId('recheck-notice')).toBeHidden();
      expect((await recheck(page)).stale).toBe(true);
    });

    test('recovers from an unavailable notice chunk without losing work or clearing stale status', async ({ page }) => {
      await bootPro(page);
      await page.route(NOTICE_CHUNK, route => route.abort());
      const project = oldProject(1, 'frame');
      project.snapshot.nodes[2][1] = { id: 3, x: 2.75, y: 0, z: 2 };
      expect(await page.evaluate(f => window.__stabileoActions.loadProject(f), project)).toBe(true);
      await expect(page.getByTestId('recheck-reload')).toBeVisible();
      await expect(page.getByTestId('recheck-later')).toBeDisabled();
      const before = await page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()).snapshot);
      const stale = await recheck(page);
      expect(stale.stale).toBe(true);
      await page.unroute(NOTICE_CHUNK);
      await Promise.all([page.waitForEvent('load'), page.getByTestId('recheck-reload').click()]);
      for (const id of stale.changes) {
        await expect(page.locator(`[data-change-id="${id}"]`)).toBeVisible();
      }
      await expect(page.getByTestId('recheck-later')).toBeDisabled();
      await page.getByTestId('recheck-ack').check();
      await expect(page.getByTestId('recheck-later')).toBeEnabled();
      const after = await page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()).snapshot);
      expect(after).toEqual(before);
      expect((await recheck(page)).stale).toBe(true);
      await page.getByTestId('recheck-later').click();
      await openBoard(page);
      await expect(page.getByTestId('recheck-stale-banner')).toBeVisible();
    });

    test('keeps the session open when recovery cannot save the workspace', async ({ page }) => {
      await bootPro(page);
      await page.route(NOTICE_CHUNK, route => route.abort());
      expect(await page.evaluate(f => window.__stabileoActions.loadProject(f), oldProject(1, 'frame'))).toBe(true);
      await expect(page.getByTestId('recheck-reload')).toBeVisible();
      const before = await page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()).snapshot);
      await page.evaluate(() => {
        Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
      });
      await page.getByTestId('recheck-reload').click();
      await expect(page.getByTestId('recheck-notice').getByRole('alert')).toBeVisible();
      expect(await page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()).snapshot)).toEqual(before);
      expect((await recheck(page)).stale).toBe(true);
      await expect(page.getByTestId('recheck-later')).toBeDisabled();
    });

    test('a steel project lists the CIRSOC 301 tension change; the notice holds until acknowledged', async ({ pro: page }) => {
      expect(await page.evaluate((f) => window.__stabileoActions.loadProject(f), oldProject(1, 'frame'))).toBe(true);
      const notice = page.getByTestId('recheck-notice');
      await expect(notice).toBeVisible();
      await expect(notice.locator('[data-change-id="cirsoc301-tension-needs-connection"]')).toBeVisible();
      await expect(notice.locator('[data-change-id="cirsoc201-strain-compatibility"]')).toHaveCount(0);

      await page.keyboard.press('Escape');
      await expect(notice).toBeVisible();
      await expect(page.getByTestId('recheck-later')).toBeDisabled();
      await expect(page.getByTestId('recheck-rerun')).toBeDisabled();
      await page.getByTestId('recheck-ack').check();
      await expect(page.getByTestId('recheck-later')).toBeEnabled();
      await expect(page.getByTestId('recheck-rerun')).toBeEnabled();

      await page.getByTestId('recheck-later').click();
      await expect(notice).toBeHidden();
      // Acknowledged, not re-run: still stale, and the banner says so.
      await openBoard(page);
      await expect(page.getByTestId('recheck-stale-banner')).toBeVisible();
      expect((await recheck(page)).stale).toBe(true);
      expect((await page.evaluate(() => window.__stabileo.resultProvenance()) as { stale: boolean }).stale).toBe(true);

      await page.getByTestId('recheck-banner-rerun').click();
      await expect(page.getByTestId('recheck-stale-banner')).toBeHidden({ timeout: 45_000 });
      const r = await recheck(page);
      expect(r.stale).toBe(false);
      expect(r.stampVersion).toBeGreaterThan(0);
    });

    test('a concrete project is told about CIRSOC 201, not about steel tension', async ({ pro: page }) => {
      expect(await page.evaluate((f) => window.__stabileoActions.loadProject(f), oldProject(2, 'frame'))).toBe(true);
      const notice = page.getByTestId('recheck-notice');
      await expect(notice).toBeVisible();
      await expect(notice.locator('[data-change-id="cirsoc201-strain-compatibility"]')).toBeVisible();
      await expect(notice.locator('[data-change-id="cirsoc301-tension-needs-connection"]')).toHaveCount(0);
      // Re-run from the notice itself.
      await expect(page.getByTestId('recheck-later')).toBeDisabled();
      await expect(page.getByTestId('recheck-rerun')).toBeDisabled();
      await page.getByTestId('recheck-ack').check();
      await page.getByTestId('recheck-rerun').click();
      await expect(notice).toBeHidden();
      await expect.poll(async () => (await recheck(page)).stale, { timeout: 45_000 }).toBe(false);
    });

    test('a project stamped with this version opens silently', async ({ pro: page }) => {
      const f = oldProject(1, 'frame');
      const stamp = await page.evaluate(() => window.__stabileo.recheck().stampVersion);
      (f.snapshot as Record<string, unknown>).solvedWith = { id: 'e2e', resultsVersion: stamp, analyses: ['linear'] };
      expect(await page.evaluate((x) => window.__stabileoActions.loadProject(x), f)).toBe(true);
      await expect(page.getByTestId('recheck-notice')).toHaveCount(0);
      expect((await recheck(page)).noticeOpen).toBe(false);
    });
  });

  const CHECKING = 'Checking this project against the result changes in this version';
  const CHANGED = 'Results have changed since this project was last solved';
  const STEEL_CHANGE = 'cirsoc301-tension-needs-connection';

  function watchNotice() {
    const w = window as unknown as { __recheckTitles: string[] };
    w.__recheckTitles = [];
    new MutationObserver(() => {
      const title = document.querySelector('[data-testid="recheck-overlay"] #rc-title');
      if (title) w.__recheckTitles.push(title.textContent ?? '');
    }).observe(document, { childList: true, subtree: true, characterData: true });
  }

  const titlesSeen = (page: Page) => page.evaluate(() => (window as unknown as { __recheckTitles: string[] }).__recheckTitles);

  async function slowNoticeChunk(page: Page, ms: number) {
    await page.route(NOTICE_CHUNK, async route => {
      await new Promise(r => setTimeout(r, ms));
      await route.continue();
    });
  }

  /** Older than this build, and touched by none of the changes since: supports and a nodal load, no members. */
  async function olderUntouchedProject(page: Page) {
    const f = oldProject(1, 'truss');
    f.snapshot.elements = [];
    const current = (await recheck(page)).stampVersion!;
    (f.snapshot as Record<string, unknown>).solvedWith = { id: 'e2e-1418', resultsVersion: current - 1, analyses: ['linear'] };
    return { f, solved: current - 1 };
  }

  async function assessed(page: Page) {
    await expect.poll(async () => (await recheck(page)).pending, { timeout: 30_000 }).toBe(false);
    return recheck(page);
  }

  for (const viewport of [{ width: 1280, height: 800 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
    test.describe(`@smoke every state of the re-check notice ${viewport.width}x${viewport.height}`, () => {
      test('an older project that no change concerns opens without the notice', async ({ pro: page }) => {
        await page.setViewportSize(viewport);
        await slowNoticeChunk(page, 300);
        await page.evaluate(watchNotice);
        const { f, solved } = await olderUntouchedProject(page);
        expect(await page.evaluate(x => window.__stabileoActions.loadProject(x), f)).toBe(true);
        const r = await assessed(page);
        expect(r.solvedVersion).toBe(solved);
        expect(r.changes, 'pick a model no registered change concerns').toEqual([]);
        expect(r.noticeOpen).toBe(false);
        expect(await titlesSeen(page)).not.toContain(CHANGED);
        await expect(page.getByTestId('recheck-stale-banner')).toHaveCount(0);
      });

      test('restoring its autosave opens without the notice', async ({ pro: page }) => {
        await page.setViewportSize(viewport);
        const { f, solved } = await olderUntouchedProject(page);
        expect(await page.evaluate(x => window.__stabileoActions.loadProject(x), f)).toBe(true);
        await assessed(page);
        await page.evaluate(() => window.__stabileoActions.autosaveNow());
        await page.addInitScript(watchNotice);
        await slowNoticeChunk(page, 300);
        await page.reload();
        const banner = page.getByTestId('autosave-prompt');
        await expect(banner).toBeVisible({ timeout: 30_000 });
        await banner.locator('button.restore').click();
        const r = await assessed(page);
        expect(r.solvedVersion).toBe(solved);
        expect(r.changes).toEqual([]);
        expect(await titlesSeen(page)).not.toContain(CHANGED);
        await expect(page.getByTestId('recheck-stale-banner')).toHaveCount(0);
      });

      test('pending: after a moment it says it is checking, with every action held', async ({ pro: page }) => {
        await page.setViewportSize(viewport);
        let release!: () => void;
        const held = new Promise<void>(r => { release = r; });
        await page.route(NOTICE_CHUNK, async route => { await held; await route.continue(); });
        await page.evaluate(watchNotice);
        try {
          expect(await page.evaluate(x => window.__stabileoActions.loadProject(x), oldProject(1, 'frame'))).toBe(true);
          await expect(page.locator('#rc-title')).toHaveText(CHECKING);
          const r = await recheck(page);
          expect(r.pending).toBe(true);
          expect(r.stale).toBe(true);
          for (const id of ['recheck-later', 'recheck-rerun']) await expect(page.getByTestId(id)).toBeDisabled();
          await expect(page.getByTestId('recheck-stale-banner')).toHaveCount(0);
        } finally {
          release();
        }
        await expect(page.locator(`[data-change-id="${STEEL_CHANGE}"]`)).toBeVisible();
        await expect(page.locator('#rc-title')).toHaveText(CHANGED);
        await expect(page.getByTestId('recheck-later')).toBeDisabled();
        await page.getByTestId('recheck-ack').check();
        await expect(page.getByTestId('recheck-later')).toBeEnabled();
        expect(new Set(await titlesSeen(page))).toEqual(new Set([CHECKING, CHANGED]));
      });

      test('a change applies: it holds until acknowledged, stays stale, and reopening the file in this browser does not ask again', async ({ pro: page }) => {
        await page.setViewportSize(viewport);
        const f = oldProject(1, 'frame');
        const fresh = JSON.parse(await page.evaluate(() => window.__stabileo.serializeProject())).snapshot.solvedWith;
        (f.snapshot as Record<string, unknown>).solvedWith = { ...fresh, id: `older-solve-${viewport.width}`, resultsVersion: 0, analyses: ['linear'] };
        expect(await page.evaluate(x => window.__stabileoActions.loadProject(x), f)).toBe(true);
        const notice = page.getByTestId('recheck-notice');
        await expect(notice.locator(`[data-change-id="${STEEL_CHANGE}"]`)).toBeVisible();
        expect((await assessed(page)).noticeOpen).toBe(true);
        await page.keyboard.press('Escape');
        await expect(notice).toBeVisible();
        await expect(page.getByTestId('recheck-later')).toBeDisabled();
        await expect(page.getByTestId('recheck-rerun')).toBeDisabled();
        await page.getByTestId('recheck-ack').check();
        await expect(page.getByTestId('recheck-later')).toBeEnabled();
        await expect(page.getByTestId('recheck-rerun')).toBeEnabled();
        await page.getByTestId('recheck-later').click();
        await expect(notice).toBeHidden();
        await openBoard(page);
      await expect(page.getByTestId('recheck-stale-banner')).toBeVisible();
        const acknowledged = await recheck(page);
        expect(acknowledged.noticeOpen).toBe(false);
        expect(acknowledged.stale).toBe(true);

        expect(await page.evaluate(x => window.__stabileoActions.loadProject(x), f)).toBe(true);
        await openBoard(page);
      await expect(page.getByTestId('recheck-stale-banner')).toBeVisible();
        await expect(notice).toBeHidden();
        expect((await recheck(page)).noticeOpen).toBe(false);
        expect((await recheck(page)).stale).toBe(true);
        await page.reload();
        await page.waitForFunction(() => !!window.__stabileoActions);
        expect(await page.evaluate(x => window.__stabileoActions.loadProject(x), f)).toBe(true);
        await openBoard(page);
      await expect(page.getByTestId('recheck-stale-banner')).toBeVisible();
        await expect(notice).toBeHidden();

        // «Continue» covered that solve and its set of changes only: the same model solved by another older build asks again.
        (f.snapshot as Record<string, unknown>).solvedWith = { ...fresh, id: `another-older-solve-${viewport.width}`, resultsVersion: 0, analyses: ['linear'] };
        expect(await page.evaluate(x => window.__stabileoActions.loadProject(x), f)).toBe(true);
        await expect(notice.locator(`[data-change-id="${STEEL_CHANGE}"]`)).toBeVisible();
        expect((await recheck(page)).noticeOpen).toBe(true);
      });

      test('the change list fails to load: it says so at once, Retry keeps it open, and reloading brings the changes', async ({ page }) => {
        await bootPro(page);
        await page.setViewportSize(viewport);
        await page.route(NOTICE_CHUNK, route => route.abort());
        expect(await page.evaluate(x => window.__stabileoActions.loadProject(x), oldProject(1, 'frame'))).toBe(true);
        await expect(page.getByTestId('recheck-retry')).toBeVisible();
        await expect(page.locator('#rc-title')).toHaveText(CHECKING);
        await expect(page.getByTestId('recheck-later')).toBeDisabled();
        expect((await recheck(page)).stale).toBe(true);
        await page.getByTestId('recheck-retry').click();
        await expect(page.getByTestId('recheck-retry')).toBeVisible();
        await expect(page.getByTestId('recheck-later')).toBeDisabled();
        expect((await recheck(page)).noticeOpen).toBe(true);
        await page.unroute(NOTICE_CHUNK);
        await Promise.all([page.waitForEvent('load'), page.getByTestId('recheck-reload').click()]);
        await expect(page.locator(`[data-change-id="${STEEL_CHANGE}"]`)).toBeVisible();
        await expect(page.locator('#rc-title')).toHaveText(CHANGED);
        await expect(page.getByTestId('recheck-later')).toBeDisabled();
        await page.getByTestId('recheck-ack').check();
        await page.getByTestId('recheck-later').click();
        await expect(page.getByTestId('recheck-notice')).toBeHidden();
        await openBoard(page);
      await expect(page.getByTestId('recheck-stale-banner')).toBeVisible();
      });
    });
  }

  test.describe('@smoke reproducible results', () => {
    test('worker and main thread, and two solves, give the same bits; reproduce confirms it', async ({ pro: page }) => {
      // A model without combinations: with them, "all loads" is the sum of the case solves (another
      // computation than one direct solve), so the thread comparison would compare two algorithms.
      const f = oldProject(1, 'frame');
      const stamp = await page.evaluate(() => window.__stabileo.recheck().stampVersion);
      (f.snapshot as Record<string, unknown>).solvedWith = { id: 'e2e', resultsVersion: stamp, analyses: ['linear'] };
      expect(await page.evaluate((x) => window.__stabileoActions.loadProject(x), f)).toBe(true);
      await page.evaluate(() => window.__stabileoActions.solve());
      // The base solve's hash, whatever result the view settled on after the solve.
      const baseHash = () => page.evaluate(() => {
        const p = window.__stabileo.resultProvenance() as { scope: string; resultsHash: string | null; baseResultsHash: string | null };
        return p.scope === 'single' ? p.resultsHash : p.baseResultsHash;
      });
      const worker = await baseHash();
      expect(worker).toMatch(/^[0-9a-f]{64}$/);
      const main = await page.evaluate(() => window.__stabileoActions.solveOnMainThread());
      expect(main).toBe(worker);
      await page.evaluate(() => window.__stabileoActions.solve());
      const again = await baseHash();
      expect(again).toBe(worker);

      const record = await page.evaluate(() => JSON.stringify(window.__stabileo.resultProvenance()));
      await page.evaluate(() => window.dispatchEvent(new Event('stabileo-reproduce')));
      await page.getByTestId('reproduce-input').fill(record);
      await page.getByTestId('reproduce-run').click();
      await expect(page.getByTestId('reproduce-verdict')).toHaveAttribute('data-reproduced', 'true', { timeout: 45_000 });
    });
  });

  test.describe('@slow provenance on a PRO model with combinations (the common path)', () => {
    test('engine hashes, the solver input, a combination report reproduced', async ({ pro: page }) => {
      await loadModel(page, 'rc-design-qa-8');
      await solveModel(page);
      // The base result is the sum of the case solves here; the record still names the engine input.
      const p = await page.evaluate(() => window.__stabileo.exportProvenance()) as { engineInputSha256: string | null; engineResultsSha256: string | null; scopeRef: { kind: string } };
      expect(p.engineInputSha256).toMatch(/^[0-9a-f]{64}$/);
      expect(p.engineResultsSha256).toMatch(/^[0-9a-f]{64}$/);

      await page.evaluate(() => window.dispatchEvent(new Event('stabileo-reproduce')));
      await page.getByTestId('reproduce-input').fill(JSON.stringify(p));
      await page.getByTestId('reproduce-run').click();
      await expect(page.getByTestId('reproduce-verdict')).toHaveAttribute('data-status', 'reproduced', { timeout: 120_000 });

      // The solver input for the CLI reproduce downloads.
      const download = page.waitForEvent('download');
      await page.getByTestId('reproduce-download-input').click();
      const file = await download;
      expect(file.suggestedFilename()).toBe('solver-input-3d.json');
    });
  });

  for (const width of [390, 810]) {
    for (const locale of ['es', 'pt']) {
      test.describe(`@smoke re-check layout ${width}px ${locale}`, () => {
        test.use({ viewport: { width, height: 844 }, appLocale: locale });

        test('keeps controls visible above a scrolling history and sizes touch targets', async ({ pro: page }) => {
          expect(await page.evaluate(f => window.__stabileoActions.loadProject(f), oldProject(1, 'frame'))).toBe(true);
          await expect(page.getByTestId('recheck-later')).toBeDisabled();
          await page.getByTestId('recheck-ack').check();
          await expect(page.getByTestId('recheck-later')).toBeEnabled();
          const notice = page.getByTestId('recheck-notice');
          // bootPro opens the design desk. The notice must own the modal top layer
          // even if another navigation request opens that workspace while it is pending.
          await page.evaluate(() => window.__stabileoActions.openDesignTab());
          await expect(page.getByTestId('recheck-overlay')).toHaveJSProperty('open', true);
          expect(await page.getByTestId('recheck-overlay').evaluate(el => el.matches(':modal'))).toBe(true);
          await page.keyboard.press('Escape');
          await expect(notice).toBeVisible();
          expect(await page.getByTestId('recheck-later').evaluate(el => {
            const r = el.getBoundingClientRect();
            return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
          })).toBe(true);
          const list = page.getByTestId('recheck-changes');
          expect(await list.locator('li').count()).toBeGreaterThan(3);
          expect(await list.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
          const footer = notice.locator('footer');
          await expect(footer).toBeInViewport({ ratio: 1 });
          const before = await footer.boundingBox();
          await list.evaluate(el => { el.scrollTop = el.scrollHeight; });
          expect(await footer.boundingBox()).toEqual(before);
          expect(await notice.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
          for (const selector of ['.rc-item-text', '.rc-area', '.rc-link', '.rc-stale', '.rc-btn']) {
            expect(await notice.locator(selector).first().evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(12);
          }
          for (const selector of ['.rc-link', '.rc-btn']) {
            for (const target of await notice.locator(selector).all()) {
              expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
            }
          }
          expect(await notice.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
          await page.getByTestId('recheck-later').click();
          const banner = page.getByTestId('recheck-stale-banner');
          await expect(banner).toBeInViewport({ ratio: 1 });
          expect(await banner.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
          for (const button of await banner.getByRole('button').all()) {
            expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
            expect(await button.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(12);
          }
        });

        // Plain page + bootPro like the other recovery tests: the aborted chunk logs net::ERR_FAILED,
        // which the strict `pro` fixture would count as an unexpected console error.
        test('sizes recovery buttons for touch', async ({ page, appLocale }) => {
          await bootPro(page, appLocale);
          await page.route(NOTICE_CHUNK, route => route.abort());
          expect(await page.evaluate(f => window.__stabileoActions.loadProject(f), oldProject(1, 'frame'))).toBe(true);
          await expect(page.getByTestId('recheck-reload')).toBeVisible();
          for (const button of await page.getByTestId('recheck-notice').getByRole('button').all()) {
            expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
          }
          await expect(page.getByTestId('recheck-notice').locator('footer')).toBeInViewport({ ratio: 1 });
        });
      });
    }
  }


  for (const viewport of [{ width: 390, height: 667 }, { width: 844, height: 390 }, { width: 568, height: 320 }]) {
    for (const locale of BUILD_OFFERED_LOCALES) {
      test.describe(`@smoke re-check notice on a short screen ${viewport.width}x${viewport.height} ${locale}`, () => {
        test.use({ viewport, appLocale: locale });

        test('shows the change list and reaches the acknowledgement and actions inside the notice', async ({ pro: page }) => {
          expect(await page.evaluate(f => window.__stabileoActions.loadProject(f), oldProject(1, 'frame'))).toBe(true);
          await expect(page.getByTestId('recheck-later')).toBeDisabled();
          await page.getByTestId('recheck-ack').check();
          await expect(page.getByTestId('recheck-later')).toBeEnabled();
          const notice = page.getByTestId('recheck-notice');
          await expect(notice).toBeInViewport({ ratio: 1 });
          expect(await notice.evaluate(el => getComputedStyle(el).overflowY)).toBe('auto');
          expect(await page.getByTestId('recheck-changes').evaluate(el => el.clientHeight)).toBeGreaterThanOrEqual(64);
          expect(await notice.evaluate(el => [el, el.querySelector('.rc-list')!].filter(s => s.scrollHeight > s.clientHeight && getComputedStyle(s).overflowY === 'auto').length)).toBeLessThanOrEqual(1);
          for (const target of [page.getByTestId('recheck-later'), page.getByTestId('recheck-rerun')]) {
            const placement = () => target.evaluate(el => {
              const r = el.getBoundingClientRect();
              const container = el.closest<HTMLElement>('.rc')!;
              const top = container.getBoundingClientRect().top + container.clientTop;
              return { inside: r.top >= top && r.bottom <= top + container.clientHeight, delta: r.bottom - (top + container.clientHeight) };
            });
            if (!(await placement()).inside) {
              await page.getByTestId('recheck-changes').hover();
              await page.mouse.wheel(0, (await placement()).delta + 1);
            }
            await expect.poll(async () => (await placement()).inside).toBe(true);
            await expect(target).toBeInViewport({ ratio: 1 });
            expect(await target.evaluate(el => {
              const r = el.getBoundingClientRect();
              return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
            })).toBe(true);
          }
          expect(await notice.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
          await expect(page.getByTestId('recheck-later')).toBeEnabled();
        });
      });
    }
  }

  for (const viewport of [{ width: 390, height: 667 }, { width: 810, height: 390 }]) {
    for (const locale of BUILD_OFFERED_LOCALES) {
      test(`@smoke scrolls recovery after download and storage failure at ${viewport.width}x${viewport.height} ${locale}`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await bootPro(page, locale);
        await page.route(NOTICE_CHUNK, route => route.abort());
        expect(await page.evaluate(f => window.__stabileoActions.loadProject(f), oldProject(1, 'frame'))).toBe(true);
        const notice = page.getByTestId('recheck-notice');
        await expect(page.getByTestId('recheck-reload')).toBeVisible();
        await page.evaluate(() => {
          Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
        });
        await page.getByTestId('recheck-reload').click();
        await expect(notice.getByRole('alert')).toBeVisible();
        // Hidden overflow can be scrolled programmatically, but not by touch/wheel.
        expect(await notice.evaluate(el => getComputedStyle(el).overflowY)).toBe('auto');
        await expect(notice).toBeInViewport({ ratio: 1 });
        const overflow = await notice.evaluate(el => el.scrollHeight - el.clientHeight);
        // Portrait may fit all recovery content. Landscape must exercise real scrolling.
        if (viewport.height === 390) expect(overflow).toBeGreaterThan(0);
        if (overflow > 0) {
          await notice.hover();
          // A wheel sent while the previous one still animates is pulled back by it.
          await expect(async () => {
            await page.mouse.wheel(0, -overflow - 1);
            expect(await notice.evaluate(el => el.scrollTop)).toBe(0);
          }).toPass();
          await expect(async () => {
            await page.mouse.wheel(0, overflow + 1);
            // scrollHeight/clientHeight are integers; scrollTop can be fractional.
            expect(await notice.evaluate(el =>
              Math.abs(el.scrollHeight - el.clientHeight - el.scrollTop))).toBeLessThanOrEqual(1);
          }).toPass();
        }

        // Use wheel input inside the notice for each target: scrollIntoViewIfNeeded
        // could mask clipping by scrolling an overflow:hidden ancestor or the page.
        async function reachInsideNotice(target: Locator) {
          const geometry = () => target.evaluate(el => {
            const r = el.getBoundingClientRect();
            const container = el.closest<HTMLElement>('.rc')!;
            const c = container.getBoundingClientRect();
            const top = c.top + container.clientTop;
            const bottom = top + container.clientHeight;
            const left = c.left + container.clientLeft;
            return {
              contained: r.top >= top && r.bottom <= bottom
                && r.left >= left && r.right <= left + container.clientWidth,
              delta: (r.top + r.bottom - top - bottom) / 2,
            };
          });
          const { contained, delta } = await geometry();
          if (!contained) {
            await notice.hover();
            await page.mouse.wheel(0, delta);
          }
          await expect.poll(async () => (await geometry()).contained).toBe(true);
          await expect(target).toBeInViewport({ ratio: 1 });
        }

        const buttons = notice.getByRole('button');
        expect(await buttons.count()).toBe(5); // Three recovery actions and two footer actions.
        for (const button of await buttons.all()) {
          await reachInsideNotice(button);
          await expect(button).toBeVisible();
          await expect(button).toBeInViewport({ ratio: 1 });
          const bounds = (await button.boundingBox())!;
          expect(bounds.height).toBeGreaterThanOrEqual(44);
          expect(bounds.width).toBeGreaterThanOrEqual(44);
          // Also detect clipping by the dialog itself, which viewport checks alone miss.
          expect(await button.evaluate(el => {
            const r = el.getBoundingClientRect();
            const container = el.closest('.rc')!;
            const c = container.getBoundingClientRect();
            return r.top >= c.top && r.bottom <= c.bottom
              && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
          })).toBe(true);
        }
        for (const content of [notice.locator('.rc-intro').last(), notice.getByRole('alert'), notice.locator('footer')]) {
          await reachInsideNotice(content);
          await expect(content).toBeInViewport({ ratio: 1 });
          expect(await content.evaluate(el => {
            const r = el.getBoundingClientRect();
            const c = el.closest('.rc')!.getBoundingClientRect();
            return r.top >= c.top && r.bottom <= c.bottom;
          })).toBe(true);
        }
        expect(await notice.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        await expect(page.getByTestId('recheck-later')).toBeDisabled();
      });
    }
  }

  for (const width of [390, 810]) {
    test(`@smoke downloads an unread session backup after storage failure at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await bootPro(page);
      await page.route(NOTICE_CHUNK, route => route.abort());
      expect(await page.evaluate(f => window.__stabileoActions.loadProject(f), oldProject(1, 'frame'))).toBe(true);
      await expect(page.getByTestId('recheck-backup')).toBeVisible();
      const before = await page.evaluate(() => JSON.parse(window.__stabileo.serializeProject()).snapshot);
      await page.evaluate(() => {
        Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
      });
      await page.getByTestId('recheck-reload').click();
      await expect(page.getByTestId('recheck-notice').getByRole('alert')).toBeVisible();
      const notice = page.getByTestId('recheck-notice');
      await expect(notice.locator('footer')).toBeInViewport({ ratio: 1 });
      expect(await notice.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      for (const button of await notice.getByRole('button').all()) {
        const bounds = (await button.boundingBox())!;
        expect(bounds.height).toBeGreaterThanOrEqual(44);
        expect(bounds.width).toBeGreaterThanOrEqual(44);
        expect(await button.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(12);
      }
      const downloadPromise = page.waitForEvent('download');
      await page.getByTestId('recheck-backup').click();
      const download = await downloadPromise;
      const stream = await download.createReadStream();
      const chunks: Buffer[] = [];
      for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
      const session = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      expect(session.type).toBe('session');
      const active = session.tabs.find((tab: { id: string }) => tab.id === session.activeTabId);
      expect(active.modelSnapshot).toEqual(before);
      expect(active.modelSnapshot.pendingRecheckNotice.stamp.resultsVersion).toBe(0);
      await expect(page.getByTestId('recheck-later')).toBeDisabled();
      await expect(page.getByTestId('recheck-notice')).toBeVisible();
    });
  }
}
