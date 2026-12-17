<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../../lib/i18n';

  let { title, label, tone = 'info', testid, state, role = 'region', info, children, actions, onclose, closeLabel, closeTestid }: {
    title?: string; label?: string; tone?: 'info' | 'ok' | 'warning' | 'danger'; testid: string; state?: string; role?: 'region' | 'alert' | 'status' | 'dialog';
    /** Beside the title: the ⓘ that holds what need not be on the page. */
    info?: Snippet; children?: Snippet; actions?: Snippet;
    onclose?: () => void; closeLabel?: string; closeTestid?: string;
  } = $props();
</script>

<div class="notice-card tone-{tone}" class:closable={!!onclose} {role} aria-label={label ?? title} data-testid={testid} data-state={state}>
  {#if title}<div class="nc-head"><strong>{title}</strong>{@render info?.()}</div>{/if}
  {#if children}<div class="nc-body">{@render children()}</div>{/if}
  {#if actions}<div class="nc-actions">{@render actions()}</div>{/if}
  {#if onclose}<button type="button" class="nc-close" onclick={onclose} aria-label={closeLabel ?? t('toast.dismiss')} title={closeLabel ?? t('toast.dismiss')} data-testid={closeTestid}>×</button>{/if}
</div>

<style>
  .notice-card {
    position: relative; pointer-events: auto; box-sizing: border-box; width: 100%;
    display: flex; flex-direction: column; gap: 6px; padding: 10px 12px;
    background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-left: 3px solid var(--st-info);
    border-radius: var(--st-radius); box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4); font-size: 0.78rem; line-height: 1.45;
  }
  .closable > :is(.nc-head, .nc-body) { padding-right: 22px; }
  .tone-ok { border-left-color: var(--st-ok); }
  .tone-warning { border-left-color: var(--st-warn); }
  .tone-danger { border-left-color: var(--st-danger); }
  .nc-head { font-size: 0.8rem; line-height: 1.4; }
  .nc-head strong { font-weight: 600; }
  .nc-body { color: var(--st-text-2); overflow-wrap: anywhere; }
  .nc-body :global(p) { margin: 0; }
  .nc-body :global(p + p) { margin-top: 4px; }
  .nc-body :global(a) { color: var(--st-interactive); }
  .nc-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 6px; margin-top: 2px; }
  .nc-actions :global(:is(a, button)) {
    display: inline-flex; align-items: center; min-height: 28px; padding: 0 10px; box-sizing: border-box;
    border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: transparent; color: var(--st-text);
    font: inherit; font-size: 0.75rem; text-decoration: none; cursor: pointer;
  }
  .nc-actions :global(:is(a, button):hover) { background: var(--st-surface-3); }
  .nc-actions :global(.primary) { border-color: var(--st-text-3); background: var(--st-surface-3); font-weight: 600; }
  .nc-actions :global(.quiet) { margin-right: auto; padding: 0; border: none; color: var(--st-text-3); text-decoration: underline; }
  .nc-close {
    position: absolute; top: 2px; right: 2px; width: 28px; height: 28px; padding: 0; border: none; background: none;
    color: var(--st-text-3); font-size: 1.1rem; line-height: 1; cursor: pointer;
  }
  .nc-close:hover { color: var(--st-text); }
  @media (pointer: coarse) {
    .closable > :is(.nc-head, .nc-body) { padding-right: 34px; }
    .nc-actions :global(:is(a, button)) { min-height: 44px; min-width: 44px; padding: 0 14px; justify-content: center; }
    .nc-close { width: 44px; height: 44px; top: 0; right: 0; }
  }
</style>
