let standing: HTMLElement | null = null;

/** The bar at the foot of a phone: its height, as `--st-phone-bar-h`, is what the page and the sheets leave free for it. */
export function phoneBar(node: HTMLElement) {
  standing = node;
  const root = document.documentElement.style;
  const set = () => root.setProperty('--st-phone-bar-h', `${Math.ceil(node.getBoundingClientRect().height)}px`);
  set();
  const watch = new ResizeObserver(set);
  watch.observe(node, { box: 'border-box' });
  return { destroy() { watch.disconnect(); if (standing !== node) return; standing = null; root.removeProperty('--st-phone-bar-h'); } };
}
