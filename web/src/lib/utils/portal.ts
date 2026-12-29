/**
 * Move a node to `document.body` while it is mounted: a Svelte action.
 *
 * A z-index is only compared inside the stacking context that holds it. The right panel opens one
 * (`.pro-sidebar`, z-index 40), so anything drawn inside it with a higher number still stays
 * under whatever the page stacks above the panel, and under the panel's own resize handle. A
 * full-screen dialog left the app's "?" button over its zoom controls; a hover tip opening to the
 * left went under the viewport; the example gallery let the resize handle light up through it.
 * Raising the number does not fix any of these. Escaping the context does.
 *
 * Svelte removes a block's nodes before it tears its actions down, so a node still in the body at
 * teardown belongs to a block an ancestor removed: putting it back in its old parent, which stays
 * in the page, would leave the dialog open.
 */
export function portal(node: HTMLElement) {
  document.body.appendChild(node);
  return {
    destroy() {
      if (node.parentNode === document.body) node.remove();
    },
  };
}

export function modalPortal(node: HTMLDialogElement) {
  const move = portal(node);
  node.showModal();
  return {
    destroy() {
      node.close();
      move.destroy();
    },
  };
}
