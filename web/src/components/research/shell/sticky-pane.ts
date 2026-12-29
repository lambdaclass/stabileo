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
  let sticky = false;
  let frame = 0;
  const place = () => {
    frame = 0;
    const y = scroller.scrollTop;
    if (!sticky) {
      last = y;
      return;
    }
    const lowest = Math.min(GAP, scroller.clientHeight - node.offsetHeight - GAP);
    top = Math.max(lowest, Math.min(GAP, top - (y - last)));
    last = y;
    node.style.top = `${top}px`;
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(place); };
  const measure = () => {
    sticky = getComputedStyle(node).position === 'sticky';
    if (!sticky) node.style.removeProperty('top');
    place();
  };
  const resize = new ResizeObserver(measure);
  resize.observe(node);
  resize.observe(scroller);
  target.addEventListener('scroll', schedule, { passive: true });
  measure();
  return {
    destroy() {
      resize.disconnect();
      target.removeEventListener('scroll', schedule);
      if (frame) cancelAnimationFrame(frame);
    },
  };
}
