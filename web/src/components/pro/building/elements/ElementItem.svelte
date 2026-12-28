<script lang="ts">
  /**
   * One element of a step's list, folded: its name and what it is on one line, with buttons to pick
   * it in the model and to delete it; opened, its name to change and the properties it was drawn
   * with, to edit (`children`). It opens by itself when the element is picked in the view.
   */
  import type { Snippet } from 'svelte';
  import { t, tp } from '../../../../lib/i18n';
  import { uiStore } from '../../../../lib/store/ui.svelte';
  import { renameElement } from '../../../../lib/model/building/element-edits';

  let { id, name, meta, kind, selected = false, open = false, ontoggle, onselect, ondelete, lead, children }: {
    id: number; name: string; meta: string;
    /** For the test ids: «column», «beam», «slab», «stair»… */
    kind: string;
    selected?: boolean; open?: boolean;
    ontoggle: (open: boolean) => void;
    /** Pick it in the model; without it the line has no button for it. */
    onselect?: () => void;
    ondelete?: () => void;
    lead?: Snippet;
    children?: Snippet;
  } = $props();

  function rename(e: Event & { currentTarget: HTMLInputElement }) {
    const why = renameElement(id, e.currentTarget.value);
    if (why) { uiStore.toast(t(`building.elements.rename.${why}`), 'error'); e.currentTarget.value = name; }
  }
  /** A button on the folded line acts without folding it. */
  const act = (fn: () => void) => (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); fn(); };
</script>

<details class="ei" class:sel={selected} {open} ontoggle={(e) => { if (e.currentTarget.open !== open) ontoggle(e.currentTarget.open); }} data-testid="{kind}-row-{name}">
  <summary class="ei-line" data-testid="{kind}-open-{name}">
    {#if lead}<span class="ei-lead" role="presentation" onclick={(e) => e.stopPropagation()}>{@render lead()}</span>{/if}
    <b class="ei-name">{name}</b>
    <span class="ei-meta">{meta}</span>
    {#if onselect}<button class="ei-btn" onclick={act(onselect)} title={tp('building.elements.selectOf', { name })} aria-label={tp('building.elements.selectOf', { name })} data-testid="{kind}-select-{name}">⌖</button>{/if}
    {#if ondelete}<button class="ei-btn ei-del" onclick={act(ondelete)} title={tp('building.elements.deleteOf', { name })} aria-label={tp('building.elements.deleteOf', { name })} data-testid="{kind}-delete-{name}">×</button>{/if}
  </summary>
  {#if open}
    <div class="ei-body">
      <label class="ei-rename">{t('building.elements.name')}<input value={name} onchange={rename} data-testid="{kind}-name-{name}" /></label>
      {#if children}{@render children()}{/if}
    </div>
  {/if}
</details>

<style>
  .ei { border-top: 1px solid var(--st-hair); }
  .ei:first-child { border-top: none; }
  .ei-line { display: flex; align-items: center; gap: 6px; padding: 3px 2px; cursor: pointer; list-style: none; font-size: 0.68rem; border-radius: 3px; }
  .ei-line::-webkit-details-marker { display: none; }
  .ei-line::before { content: '▸'; color: var(--st-text-3); width: 0.8em; flex: none; }
  .ei[open] > .ei-line::before { content: '▾'; }
  .ei-line:hover { background: var(--st-surface-2); }
  .ei.sel > .ei-line { background: color-mix(in srgb, var(--st-accent) 14%, transparent); }
  .ei-lead { display: inline-flex; }
  .ei-name { color: var(--st-text); font-weight: 600; white-space: nowrap; }
  .ei-meta { flex: 1; min-width: 0; color: var(--st-text-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ei-btn { flex: none; border: none; background: none; color: var(--st-text-3); cursor: pointer; padding: 0 4px; font-size: 0.8rem; line-height: 1; border-radius: 3px; }
  .ei-btn:hover { color: var(--st-text); background: var(--st-surface-3); }
  .ei-del:hover { color: var(--st-danger, var(--st-accent)); }
  .ei-body { display: flex; flex-direction: column; gap: 6px; padding: 4px 4px 8px 16px; }
  .ei-rename { display: flex; align-items: center; gap: 6px; font-size: 0.66rem; color: var(--st-text-2); }
  .ei-rename input { flex: 1; min-width: 0; font-size: 0.72rem; }
  .ei-body :global(.ei-grid) { display: grid; grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr)); gap: 6px; }
  .ei-body :global(.ei-grid label) { display: flex; flex-direction: column; gap: 2px; font-size: 0.66rem; color: var(--st-text-2); min-width: 0; }
  .ei-body :global(.ei-grid input), .ei-body :global(.ei-grid select) { font-size: 0.72rem; min-width: 0; }
  .ei-body :global(.ei-row) { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 0.66rem; color: var(--st-text-2); }
  .ei-body :global(.ei-sub) { margin: 2px 0 0; font-size: 0.62rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--st-text-3); }
  .ei-body :global(.ei-info) { margin: 0; font-size: 0.64rem; color: var(--st-text-3); }
</style>
