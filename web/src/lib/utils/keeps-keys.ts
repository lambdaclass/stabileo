/**
 * Panels marked `data-keeps-keys` (the bridge panel and its workbench) keep Delete and Backspace
 * from the model's delete shortcut: while focus is in one, or after a click in one left focus on
 * the page itself, for as long as that panel is still there.
 */
let clicked: Element | null = null;
const keeperOf = (el: EventTarget | null) => (el as HTMLElement | null)?.closest?.('[data-keeps-keys]') ?? null;

if (typeof window !== 'undefined') window.addEventListener('pointerdown', (e) => { clicked = keeperOf(e.target); }, true);

export function keyKeptByPanel(e: KeyboardEvent): boolean {
  if (keeperOf(e.target)) return true;
  const onPage = e.target === document.body || e.target === document.documentElement;
  return onPage && !!clicked?.isConnected;
}
