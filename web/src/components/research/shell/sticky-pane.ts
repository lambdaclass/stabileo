const GAP = 12;

/**
 * Sticks the experiment pane while the article scrolls. A pane taller than the window follows the
 * scroll until its far edge shows and sticks there, so scrolling down reaches the plots below the
 * model and scrolling up brings the model back; nothing inside the pane scrolls on its own.
 */
export function stickyPane(node: HTMLElement) {
  const scroller = node.closest<HTMLElement>('.landing') ?? (document.scrollingElement as HTMLElement | null);
  if (!scroller) return {};
  const target: EventTarget = scroller === document.scrollingElement ? window : scroller;
  let last = scroller.scrollTop;
  let top = GAP;
  const place = () => {
    if (getComputedStyle(node).position !== 'sticky') {
      node.style.removeProperty('top');
      last = scroller.scrollTop;
      return;
    }
    const lowest = Math.min(GAP, scroller.clientHeight - node.offsetHeight - GAP);
    const y = scroller.scrollTop;
    top = Math.max(lowest, Math.min(GAP, top - (y - last)));
    last = y;
    node.style.top = `${top}px`;
  };
  const resize = new ResizeObserver(place);
  resize.observe(node);
  resize.observe(scroller);
  target.addEventListener('scroll', place, { passive: true });
  place();
  return {
    destroy() {
      resize.disconnect();
      target.removeEventListener('scroll', place);
    },
  };
}
