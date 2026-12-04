<script lang="ts">
  /** `validated`: the code is benchmarked (`steel-sheets/maturity.ts`); a pass is green only then. */
  let { ratio, validated = false, testid }: { ratio: number | null; validated?: boolean; testid?: string } = $props();
  const tone = $derived(ratio === null ? 'none' : ratio > 1 ? 'fail' : ratio > 0.95 ? 'warn' : validated ? 'ok' : 'provisional');
</script>

<span class="srb {tone}" data-testid={testid} title={ratio === null ? '—' : ratio.toFixed(3)}>
  {#if ratio === null}<span class="srb-n">—</span>{:else}
    <span class="srb-track"><span class="srb-fill" style:width="{Math.min(ratio, 1) * 100}%"></span></span>
    <span class="srb-n">{ratio.toFixed(2)}</span>
  {/if}
</span>

<style>
  .srb { display: inline-flex; align-items: center; gap: 5px; min-width: 64px; font-variant-numeric: tabular-nums; }
  .srb-track { flex: 1; height: 5px; min-width: 28px; background: var(--st-hair); border-radius: 3px; overflow: hidden; }
  .srb-fill { display: block; height: 100%; background: var(--st-provisional-text); }
  .ok .srb-fill { background: var(--st-ok); }
  .warn .srb-fill { background: var(--st-warn); }
  .fail .srb-fill { background: var(--st-danger); }
  .srb-n { font-size: 0.72rem; color: var(--st-text-2); }
  .fail .srb-n { color: var(--st-danger); font-weight: 600; }
  .none .srb-n { color: var(--st-text-3); }
</style>
