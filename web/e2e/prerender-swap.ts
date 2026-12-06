import type { Page } from '@playwright/test';

export type PrerenderSwap = {
  transitions: string[];
  visibility: { app: string; control: string; controlName: string; box: boolean; focusable: boolean; hiddenOnlyAtSwap: string[] };
  carried: { seededBeforeSwap: boolean; before: boolean; active: string } | null;
};

type SwapWindow = { __prerenderSwap?: PrerenderSwap; __atPrerenderSwap?: () => void; __atFirstLiveFrame?: () => void };

/**
 * Records the page as it is in the task that removes `#prerender`, before any frame renders the live copy.
 * Elements hidden then are checked again two frames later.
 * The representative control is checked for a layout box and for taking focus; focus is then put back.
 * `carryFocus` removes `inert` from the prerendered control it names and focuses it as soon as the observer sees it inside `#prerender`.
 * A page's `window.__atPrerenderSwap` runs in the removal task, after the record is taken.
 * The application restores focus after the observer callback of the removal, so `carried.active` is read in the first animation frame callback, before the live page is painted; `window.__atFirstLiveFrame` runs right after that read.
 */
export async function recordPrerenderSwap(page: Page, carryFocus: string | null = null): Promise<void> {
  await page.addInitScript(selector => {
    const name = (el: Element | null) => el ? `${el.closest('#app') ? '#app ' : el.closest('#prerender') ? '#prerender ' : ''}${el.nodeName.toLowerCase()}${el.id ? `#${el.id}` : ''}` : 'none';
    let seen = false;
    let before: boolean | null = null;
    const observer = new MutationObserver(() => {
      if (document.getElementById('prerender')) {
        seen = true;
        const control = selector && before !== true ? document.querySelector<HTMLElement>(`#prerender ${selector}`) : null;
        if (control) {
          control.removeAttribute('inert');
          control.focus();
          before = document.activeElement === control;
        }
        return;
      }
      if (!seen) return;
      observer.disconnect();
      const transitions = document.getAnimations()
        .filter((a): a is CSSTransition => a instanceof CSSTransition && a.effect instanceof KeyframeEffect && !!(a.effect.target as Element | null)?.closest('#app'))
        .map(a => `${(a.effect as KeyframeEffect).target!.nodeName.toLowerCase()}.${a.transitionProperty}`);
      const app = document.getElementById('app')!;
      const control = app.querySelector<HTMLElement>('.landing :is(a[href], button, input, summary)');
      const rect = control?.getBoundingClientRect();
      const box = !!control && rect!.width > 0 && rect!.height > 0 && control.getClientRects().length > 0;
      const active = document.activeElement;
      control?.focus({ preventScroll: true });
      const focusable = !!control && document.activeElement === control;
      if (active instanceof HTMLElement && active !== document.body) active.focus({ preventScroll: true });
      else control?.blur();
      const hidden = [...app.querySelectorAll('*')].filter(el => getComputedStyle(el).visibility === 'hidden');
      const swap: PrerenderSwap = {
        transitions: [...new Set(transitions)].sort(),
        visibility: { app: getComputedStyle(app).visibility, control: control ? getComputedStyle(control).visibility : 'none', controlName: name(control), box, focusable, hiddenOnlyAtSwap: [] },
        carried: selector ? { seededBeforeSwap: before !== null, before: before === true, active: 'none' } : null,
      };
      (window as SwapWindow).__atPrerenderSwap?.();
      requestAnimationFrame(() => {
        if (swap.carried) swap.carried.active = name(document.activeElement);
        (window as SwapWindow).__atFirstLiveFrame?.();
        requestAnimationFrame(() => {
          swap.visibility.hiddenOnlyAtSwap = [...new Set(hidden.filter(el => el.isConnected && getComputedStyle(el).visibility !== 'hidden').map(name))].sort();
          (window as SwapWindow).__prerenderSwap = swap;
        });
      });
    });
    observer.observe(document, { childList: true, subtree: true });
  }, carryFocus);
}

export async function readPrerenderSwap(page: Page): Promise<PrerenderSwap> {
  const swap = await page.waitForFunction(() => (window as SwapWindow).__prerenderSwap);
  return await swap.jsonValue() as PrerenderSwap;
}
