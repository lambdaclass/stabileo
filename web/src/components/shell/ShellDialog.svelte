<script lang="ts">
  import { modalFocus } from '../../lib/utils/modal-focus';
  import type { Snippet } from 'svelte';

  /** A modal over the editor: backdrop and Escape both close it. */
  let { title, closeLabel, testid, width = 520, onClose, children }: {
    title: string; closeLabel: string; testid: string; width?: number; onClose: () => void; children: Snippet;
  } = $props();
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') onClose(); }} />

<div class="sd-overlay" role="dialog" aria-modal="true" aria-label={title} data-testid={testid}>
  <button class="sd-backdrop" aria-label={closeLabel} onclick={onClose}></button>
  <div class="sd-sheet" use:modalFocus style:width="min({width}px, calc(100vw - 32px))">
    <h3>{title}</h3>
    {@render children()}
  </div>
</div>

<style>
  .sd-overlay { position: fixed; inset: 0; z-index: 900; display: flex; align-items: center; justify-content: center; }
  .sd-backdrop { position: absolute; inset: 0; background: rgba(0, 0, 0, 0.5); border: none; cursor: default; }
  .sd-sheet {
    position: relative;
    max-height: calc(100vh - 64px);
    overflow-y: auto;
    padding: 16px 18px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: 10px;
    box-shadow: 0 16px 48px rgba(0, 0, 0, 0.45);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  h3 { margin: 0 0 4px; font-family: var(--st-display); font-size: 1.05rem; color: var(--st-text); }
  .sd-sheet :global(.sd-actions) { display: flex; justify-content: flex-end; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
  .sd-sheet :global(.sd-btn) {
    padding: 6px 12px;
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    background: var(--st-surface-2);
    color: var(--st-text);
    font: inherit;
    font-size: 0.8rem;
    cursor: pointer;
  }
  .sd-sheet :global(.sd-btn:hover) { background: var(--st-surface-3); }
  .sd-sheet :global(.sd-go) { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .sd-sheet :global(.sd-go:hover) { background: var(--st-accent-fill-hover); }
</style>
