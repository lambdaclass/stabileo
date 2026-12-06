<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import type { MissingData } from '../../../lib/steel-sheets/missing';
  import Tip from './Tip.svelte';

  let { missing, ondeclare }: { missing: MissingData; ondeclare?: () => void } = $props();
</script>

{#if missing.joints || missing.angles || missing.firstOrder}
  <ul class="smd" data-testid="steel-missing-data">
    {#if missing.joints}
      <li data-testid="steel-missing-joints"><span>{tp('steelSheet.missing.joints', { n: missing.joints })}</span><Tip text={t('steelSheet.dd.jointsHint')} />
        {#if ondeclare}<button type="button" onclick={ondeclare} data-testid="steel-missing-declare">{t('steelSheet.missing.declare')}</button>{/if}</li>
    {/if}
    {#if missing.angles}
      <li data-testid="steel-missing-angles"><span>{tp('steelSheet.missing.angles', { n: missing.angles })}</span><Tip text={t('steelSheet.dd.anglesHint')} />
        {#if ondeclare}<button type="button" onclick={ondeclare}>{t('steelSheet.missing.declare')}</button>{/if}</li>
    {/if}
    {#if missing.firstOrder}
      <li data-testid="steel-missing-first-order"><span>{tp('steelSheet.missing.firstOrder', { n: missing.firstOrder })}</span><Tip text={t('steelSheet.missing.firstOrderHint')} /></li>
    {/if}
  </ul>
{/if}

<style>
  .smd { list-style: none; margin: 0; padding: 6px 8px; display: flex; flex-direction: column; gap: 4px; border-radius: 4px; background: color-mix(in srgb, var(--st-warn) 10%, transparent); font-size: 0.72rem; color: var(--st-text); }
  li { display: flex; align-items: center; gap: 6px; }
  li > span { flex: 1; }
  button { font: inherit; font-size: 0.7rem; border: 1px solid var(--st-hair-strong); background: var(--st-surface); color: var(--st-text); border-radius: 4px; padding: 2px 8px; cursor: pointer; white-space: nowrap; }
  button:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
</style>
