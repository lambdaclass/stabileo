<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { steelSheets } from '../../../lib/store/steel-sheets.svelte';

  const p = $derived(steelSheets.progress);
</script>

{#if p}
  <div class="ssg" role="status" aria-live="polite" data-testid="steel-sheet-progress" data-stage={p.stage}>
    <span class="ssg-label">
      {#if p.round}<b>{tp('steelSheet.progress.round', { n: p.round })}</b> · {/if}
      {p.stage === 'solving' || !p.total ? t(`steelSheet.progress.${p.stage}Start`) : tp(`steelSheet.progress.${p.stage}`, { done: p.done, total: p.total })}
    </span>
    {#if p.total && p.stage !== 'solving'}<progress max={p.total} value={p.done}></progress>{:else}<progress></progress>{/if}
    <button type="button" class="ssg-btn" onclick={() => steelSheets.cancel()} data-testid="steel-sheet-cancel">{t('steelSheet.progress.cancel')}</button>
  </div>
{/if}

<style>
  .ssg { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; padding: 6px 10px; border-radius: 6px; background: var(--st-surface-2); border: 1px solid var(--st-hair); font-size: 0.74rem; color: var(--st-text-2); }
  .ssg-label { white-space: nowrap; font-variant-numeric: tabular-nums; }
  .ssg-label b { color: var(--st-text); font-weight: 600; }
  progress { flex: 1; min-width: 120px; height: 6px; accent-color: var(--st-interactive); }
  .ssg-btn { font: inherit; font-size: 0.72rem; border: 1px solid var(--st-hair-strong); background: var(--st-surface); color: var(--st-text); border-radius: 4px; padding: 3px 9px; cursor: pointer; }
  .ssg-btn:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
</style>
