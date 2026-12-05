import type { Page } from '@playwright/test';

export type PrerenderSwap = { transitions: string[]; focused: boolean | null };

type SwapWindow = { __prerenderSwap?: PrerenderSwap };

/** Records the page as it is in the task that removes `#prerender`, before any frame renders the live copy. */
export async function recordPrerenderSwap(page: Page, focusSelector: string | null = null): Promise<void> {
  await page.addInitScript(selector => {
    let seen = false;
    const observer = new MutationObserver(() => {
      if (document.getElementById('prerender')) { seen = true; return; }
      if (!seen) return;
      observer.disconnect();
      const transitions = document.getAnimations()
        .filter((a): a is CSSTransition => a instanceof CSSTransition && a.effect instanceof KeyframeEffect && !!(a.effect.target as Element | null)?.closest('#app'))
        .map(a => `${(a.effect as KeyframeEffect).target!.nodeName.toLowerCase()}.${a.transitionProperty}`);
      let focused: boolean | null = null;
      if (selector) {
        const control = document.querySelector<HTMLElement>(selector);
        control?.focus();
        focused = !!control && document.activeElement === control;
      }
      (window as SwapWindow).__prerenderSwap = { transitions: [...new Set(transitions)].sort(), focused };
    });
    observer.observe(document, { childList: true, subtree: true });
  }, focusSelector);
}

export async function readPrerenderSwap(page: Page): Promise<PrerenderSwap> {
  const swap = await page.waitForFunction(() => (window as SwapWindow).__prerenderSwap);
  return await swap.jsonValue() as PrerenderSwap;
}
