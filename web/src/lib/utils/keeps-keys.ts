/**
 * Panels marked `data-keeps-keys` (the bridge panel and its workbench) keep Delete and Backspace
 * from the model's delete shortcut: while focus is in one, or after a click in one left focus on
 * the page itself.
 */
let clickedInKeeper = false;
const inKeeper = (el: EventTarget | null) => !!(el as HTMLElement | null)?.closest?.('[data-keeps-keys]');

if (typeof window !== 'undefined') window.addEventListener('pointerdown', (e) => { clickedInKeeper = inKeeper(e.target); }, true);

export function keyKeptByPanel(e: KeyboardEvent): boolean {
  if (inKeeper(e.target)) return true;
  const onPage = e.target === document.body || e.target === document.documentElement;
  return onPage && clickedInKeeper;
}
