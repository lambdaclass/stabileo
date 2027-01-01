export type PhoneBarSide = 'top' | 'bottom';

let standing: HTMLElement | null = null;

/** The bar of a phone: its height is what the page and the sheets leave free, as `--st-phone-bar-h` at the foot and `--st-phone-bar-top-h` at the head. */
export function phoneBar(node: HTMLElement, side: PhoneBarSide) {
  standing = node;
  let at = side;
  const root = document.documentElement.style;
  const clear = () => { root.removeProperty('--st-phone-bar-h'); root.removeProperty('--st-phone-bar-top-h'); };
  const set = () => {
    if (standing !== node) return;
    clear();
    root.setProperty(at === 'bottom' ? '--st-phone-bar-h' : '--st-phone-bar-top-h', `${Math.ceil(node.getBoundingClientRect().height)}px`);
  };
  set();
  const watch = new ResizeObserver(set);
  watch.observe(node, { box: 'border-box' });
  return {
    update(next: PhoneBarSide) { at = next; set(); },
    destroy() { watch.disconnect(); if (standing !== node) return; standing = null; clear(); },
  };
}
