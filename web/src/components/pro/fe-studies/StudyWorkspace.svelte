<script lang="ts">
  /**
   * A workspace that takes the whole window, as the reinforcement sheets do: a bar with its name,
   * what is open in it and its tools, and the work under it. Escape closes it.
   */
  import type { Snippet } from 'svelte';
  import { t } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { fullScreenWorkspace } from '../../../lib/store/fullscreen-workspace.svelte';

  let { title, testid, onclose, items, tools, children }: {
    title: string;
    testid: string;
    onclose: () => void;
    /** What is open in the workspace: its studies, as tabs. */
    items?: Snippet;
    tools?: Snippet;
    children: Snippet;
  } = $props();

  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return { destroy() { node.remove(); } };
  }
  function onkey(e: KeyboardEvent) {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    const el = e.target as HTMLElement | null;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) { el.blur(); return; }
    onclose();
  }
  $effect(() => fullScreenWorkspace.enter(onclose));
</script>

<svelte:window onkeydown={onkey} />

<div class="sw st-pro-surface" class:st-panel-scrollbars={uiStore.panelScrollbars && !uiStore.isMobile} use:portal role="dialog" aria-modal="true" aria-label={title} data-testid={testid}>
  <header class="sw-head">
    <strong class="sw-name">{title}</strong>
    <div class="sw-items">{@render items?.()}</div>
    <div class="sw-tools">{@render tools?.()}</div>
    <button type="button" class="sw-close" onclick={onclose} aria-label={t('feStudy.close')} title={t('feStudy.close')} data-testid="{testid}-close">✕</button>
  </header>
  <div class="sw-body">{@render children()}</div>
</div>

<style>
  .sw { position: fixed; inset: 0; z-index: 1000; display: flex; flex-direction: column; background: var(--st-surface); color: var(--st-text); font-size: 0.78rem; }
  .sw-head { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-bottom: 1px solid var(--st-hair); min-height: 44px; }
  .sw-name { flex: none; font-family: var(--st-display); font-size: 0.9rem; white-space: nowrap; }
  .sw-items { flex: 1 1 0; min-width: 0; display: flex; align-items: center; gap: 4px; overflow-x: auto; scrollbar-width: thin; }
  .sw-tools { flex: none; display: flex; align-items: center; gap: 8px; }
  .sw-close { flex: none; min-width: 30px; min-height: 28px; border: 1px solid var(--st-hair); border-radius: 4px; background: var(--st-surface-2); color: var(--st-text); font-size: 0.85rem; cursor: pointer; }
  .sw-close:hover { border-color: var(--st-accent); }
  .sw-close:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 2px; }
  .sw-body { flex: 1; min-height: 0; display: flex; }
  @media (max-width: 760px) { .sw-head { flex-wrap: wrap; } .sw-items { order: 3; flex-basis: 100%; } }
</style>
