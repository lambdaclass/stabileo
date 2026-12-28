/** The bar at the foot of a phone: its height, as `--st-phone-bar-h`, is what the page and the sheets leave free for it. */
export function phoneBar(node: HTMLElement) {
  const root = document.documentElement.style;
  const set = () => root.setProperty('--st-phone-bar-h', `${Math.ceil(node.getBoundingClientRect().height)}px`);
  set();
  const watch = new ResizeObserver(set);
  watch.observe(node, { box: 'border-box' });
  return { destroy() { watch.disconnect(); root.removeProperty('--st-phone-bar-h'); } };
}
