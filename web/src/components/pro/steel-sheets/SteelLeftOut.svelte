<script lang="ts">
  import { t, tp, tpn } from '../../../lib/i18n';
  import { steelSheets } from '../../../lib/store/steel-sheets.svelte';
  import { steelLeftOut, type SteelLeftOutReason } from '../../../lib/steel-sheets/sheet';

  const left = $derived.by(() => { void steelSheets.sheet; return steelLeftOut(); });
  const byReason = $derived.by(() => {
    const out = new Map<SteelLeftOutReason, number[]>();
    for (const x of left) out.set(x.reason, [...(out.get(x.reason) ?? []), x.elementId]);
    return [...out];
  });
</script>

{#if left.length}
  <details class="sslo" data-testid="steel-left-out">
    <summary data-testid="steel-left-out-summary">{tpn('steelSheet.leftOut.summary', left.length)}</summary>
    <ul>
      {#each byReason as [reason, ids] (reason)}<li data-testid="steel-left-out-row" data-reason={reason}>{tp(`steelSheet.leftOut.${reason}`, { ids: ids.map((id) => `#${id}`).join(', ') })}</li>{/each}
    </ul>
    <p>{t('steelSheet.leftOut.note')}</p>
  </details>
{/if}

<style>
  .sslo { margin: 0; font-size: 0.72rem; line-height: 1.45; color: var(--st-text); border: 1px solid var(--st-warn); border-radius: 4px; padding: 4px 8px; }
  summary { cursor: pointer; color: var(--st-warn); font-weight: 600; }
  ul { margin: 4px 0 0; padding-left: 1.2em; }
  p { margin: 4px 0 0; color: var(--st-text-2); }
</style>
