/** Each step gives up one more label in the header (`App.svelte`, `[data-fit]`), until the row fits. */
export const HEADER_FIT_STEPS = 10;

/** Narrower than this, the tab switcher no longer shows the tab's name beside its mode and count. */
export const TAB_SWITCHER_MIN = 168;

function tight(header: HTMLElement): boolean {
  if (header.scrollWidth > header.clientWidth + 1) return true;
  const switcher = header.querySelector<HTMLElement>('[data-testid="tab-switcher"]');
  return !!switcher && switcher.getBoundingClientRect().width < TAB_SWITCHER_MIN;
}

/** The fewest steps at which the header fits, written to its `data-fit`. */
export function fitHeader(header: HTMLElement): number {
  let level = 0;
  header.dataset.fit = '0';
  while (level < HEADER_FIT_STEPS && tight(header)) header.dataset.fit = String(++level);
  return level;
}

/** Refits when the header or what it holds changes size: a window, a name signed in, a language, a font arriving. */
export function watchHeaderFit(header: HTMLElement): () => void {
  let frame = 0;
  let disposed = false;
  const schedule = () => {
    if (frame || disposed) return;
    frame = requestAnimationFrame(() => { frame = 0; fitHeader(header); });
  };
  const ro = new ResizeObserver(schedule);
  const mo = new MutationObserver(schedule);
  ro.observe(header);
  for (const part of header.querySelectorAll('.header-actions, .logo')) ro.observe(part);
  mo.observe(header, { childList: true, subtree: true, characterData: true });
  void document.fonts?.ready.then(schedule);
  window.addEventListener('resize', schedule);
  fitHeader(header);
  return () => { disposed = true; ro.disconnect(); mo.disconnect(); window.removeEventListener('resize', schedule); if (frame) cancelAnimationFrame(frame); };
}
