<script lang="ts">
  import { cardTable } from '../../../../lib/ui/card-table';
  import { t } from '../../../../lib/i18n';
  import { figure, inUnit } from '../../../../lib/building/format';
  import { COLOUR } from '../../../../lib/building/network/look';
  import type { networkTally } from '../../../../lib/building/network/tally';

  let { tally, onshow }: { tally: ReturnType<typeof networkTally>; onshow: (runs: string[]) => void } = $props();
</script>

{#if tally.runs.length}
  <table class="st-cards" use:cardTable>
    <thead><tr><th>{t('bim.net.system')}</th><th>{t('bim.net.piece')}</th><th>{t('bim.net.size')}</th><th class="n">{inUnit(t('bim.length'), 'length')}</th><th class="n">{t('bim.count')}</th></tr></thead>
    <tbody>
      {#each tally.runs as r (r.key)}<tr onclick={() => onshow(r.runs)} data-testid="net-row"><td class="nm"><span style:background={COLOUR[r.system.service]}></span>{r.system.name}</td><td>{t('bim.net.run')}</td><td>{r.size}</td><td class="n">{figure(r.length, 'length', 2)}</td><td class="n" data-empty=""></td></tr>{/each}
      {#each tally.fittings as f (f.key)}<tr onclick={() => onshow(f.runs)} data-testid="net-fitting"><td class="nm"><span style:background={COLOUR[f.system.service]}></span>{f.system.name}</td><td>{t(`bim.net.fitting.${f.kind}`)}{f.turn === undefined ? '' : ` ${f.turn}°`}</td><td>{f.size}</td><td class="n" data-empty=""></td><td class="n">{f.count}</td></tr>{/each}
    </tbody>
  </table>
{:else}<p>{t('bim.net.empty')}</p>{/if}

<style>
  table { width: 100%; border-collapse: collapse; font-size: 0.79rem; } th, td { padding: 7px 10px; text-align: left; border-bottom: 1px solid var(--st-hair); } th { color: var(--st-text-2); font-weight: 500; } .n { text-align: right; font-variant-numeric: tabular-nums; } tbody tr { cursor: pointer; } tbody tr:hover { background: var(--st-surface-2); }
  .nm span { display: inline-block; width: 10px; height: 10px; margin-right: 8px; border-radius: 50%; } p { padding: 24px; color: var(--st-text-2); }
</style>
