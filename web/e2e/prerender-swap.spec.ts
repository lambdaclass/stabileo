import { expect, test } from '@playwright/test';
import { readPrerenderSwap, recordPrerenderSwap } from './prerender-swap';

const pages = ['/en/research/', '/en/research/mechanics/biggins-2026/', '/en/research/fracture/shauer-2025/', '/en/tools/', '/en/blog/'];

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  for (const path of pages) {
    test(`@smoke ${path} shows its live page in the task that removes the prerendered copy, motion ${reducedMotion}`, async ({ page }) => {
      await recordPrerenderSwap(page);
      await page.emulateMedia({ reducedMotion });
      await page.goto(path);
      const { transitions, visibility } = await readPrerenderSwap(page);
      expect({ transitions, visibility }).toEqual({ transitions: [], visibility: { app: 'visible', control: 'visible', controlName: expect.stringMatching(/^#app /), box: true, focusable: true, hiddenOnlyAtSwap: [] } });
    });
  }
}

type DelayedAnimation = { name: string; playState: string; delay: number; duration: number; opacity: string } | null;

for (const [reducedMotion, expected] of [
  ['reduce', { name: 'swap-probe', playState: 'finished', delay: 0, duration: 0, opacity: '0.75' }],
  ['no-preference', { name: 'swap-probe', playState: 'running', delay: 2000, duration: 1000, opacity: '0.25' }],
] as const) {
  test(`@smoke a delayed animation on the live landing is at its end state in the swap task only when motion is ${reducedMotion}`, async ({ page }) => {
    await recordPrerenderSwap(page);
    await page.addInitScript(() => {
      const style = document.createElement('style');
      style.textContent = '@keyframes swap-probe { from { opacity: 0.25 } to { opacity: 0.75 } } #app .landing { animation: swap-probe 1s linear 2s both; }';
      new MutationObserver((_, observer) => {
        if (!document.head) return;
        document.head.append(style);
        observer.disconnect();
      }).observe(document, { childList: true, subtree: true });
      const w = window as { __atPrerenderSwap?: () => void; __delayedAnimation?: DelayedAnimation };
      w.__atPrerenderSwap = () => {
        const landing = document.querySelector('#app .landing');
        const animation = landing?.getAnimations().find((a): a is CSSAnimation => a instanceof CSSAnimation && a.animationName === 'swap-probe');
        const timing = animation?.effect?.getComputedTiming();
        w.__delayedAnimation = animation && landing ? { name: animation.animationName, playState: animation.playState, delay: timing!.delay!, duration: Number(timing!.duration), opacity: getComputedStyle(landing).opacity } : null;
      };
    });
    await page.emulateMedia({ reducedMotion });
    await page.goto('/en/research/');
    await readPrerenderSwap(page);
    expect(await page.evaluate(() => (window as { __delayedAnimation?: DelayedAnimation }).__delayedAnimation)).toEqual(expected);
  });
}
