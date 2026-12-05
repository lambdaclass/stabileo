import type { Page } from '@playwright/test';

export type PrerenderSwap = {
  transitions: string[];
  visibility: { app: string; control: string; controlName: string; hiddenOnlyAtSwap: string[] };
  carried: { before: boolean; active: string } | null;
};

type SwapWindow = { __prerenderSwap?: PrerenderSwap; __atPrerenderSwap?: () => void };

/**
 * Records the page as it is in the task that removes `#prerender`, before any frame renders the live copy.
 * Elements hidden then are checked again two frames later.
 * `carryFocus` removes `inert` from the prerendered control it names and focuses it before the swap.
 * A page's `window.__atPrerenderSwap` runs in the removal task, after the record is taken.
 */
export async function recordPrerenderSwap(page: Page, carryFocus: string | null = null): Promise<void> {
  await page.addInitScript(selector => {
    const name = (el: Element | null) => el ? `${el.closest('#app') ? '#app ' : el.closest('#prerender') ? '#prerender ' : ''}${el.nodeName.toLowerCase()}${el.id ? `#${el.id}` : ''}` : 'none';
    let seen = false;
    let before: boolean | null = null;
    const focusPrerendered = () => {
      if (!selector || before !== null) return;
      const control = document.querySelector<HTMLElement>(`#prerender ${selector}`);
      if (!control) return;
      control.removeAttribute('inert');
      control.focus();
      before = document.activeElement === control;
    };
    document.addEventListener('DOMContentLoaded', focusPrerendered);
    const observer = new MutationObserver(() => {
      if (document.getElementById('prerender')) { seen = true; return; }
      if (!seen) return;
      observer.disconnect();
      const transitions = document.getAnimations()
        .filter((a): a is CSSTransition => a instanceof CSSTransition && a.effect instanceof KeyframeEffect && !!(a.effect.target as Element | null)?.closest('#app'))
        .map(a => `${(a.effect as KeyframeEffect).target!.nodeName.toLowerCase()}.${a.transitionProperty}`);
      const app = document.getElementById('app')!;
      const control = app.querySelector('.landing :is(a[href], button, input, summary)');
      const hidden = [...app.querySelectorAll('*')].filter(el => getComputedStyle(el).visibility === 'hidden');
      const swap: PrerenderSwap = {
        transitions: [...new Set(transitions)].sort(),
        visibility: { app: getComputedStyle(app).visibility, control: control ? getComputedStyle(control).visibility : 'none', controlName: name(control), hiddenOnlyAtSwap: [] },
        carried: selector ? { before: before === true, active: name(document.activeElement) } : null,
      };
      (window as SwapWindow).__atPrerenderSwap?.();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        swap.visibility.hiddenOnlyAtSwap = [...new Set(hidden.filter(el => el.isConnected && getComputedStyle(el).visibility !== 'hidden').map(name))].sort();
        (window as SwapWindow).__prerenderSwap = swap;
      }));
    });
    observer.observe(document, { childList: true, subtree: true });
  }, carryFocus);
}

export async function readPrerenderSwap(page: Page): Promise<PrerenderSwap> {
  const swap = await page.waitForFunction(() => (window as SwapWindow).__prerenderSwap);
  return await swap.jsonValue() as PrerenderSwap;
}
