<script lang="ts">
  import { num } from '../../../lib/steel-sheets/format';
  import { t, tp } from '../../../lib/i18n';
  import type { FixRun } from '../../../lib/steel-sheets/fix';

  let { run }: { run: FixRun } = $props();
  const total = $derived(run.changes.reduce((s, c) => s + c.deltaKg, 0));
</script>

<div class="sfr" data-testid="steel-fix-report">
  <p class="sfr-h" data-testid="steel-fix-stopped">{tp(`steelSheet.fix.stopped.${run.stopped}`, { rounds: run.rounds, n: run.changes.length })}</p>
  {#if run.changes.length}
    <table>
      <thead><tr><th>{t('steelSheet.fix.round')}</th><th>{t('steelSheet.fix.from')}</th><th>{t('steelSheet.fix.to')}</th><th class="num">{t('steelSheet.fix.members')}</th><th class="num">Δ kg</th></tr></thead>
      <tbody>
        {#each run.changes as c, i (i)}
          <tr data-testid="steel-fix-change-{i}"><td>{c.round}</td><td>{c.from}</td><td>{c.to}</td><td class="num">{c.elementIds.length}</td><td class="num">{c.deltaKg >= 0 ? '+' : ''}{num(c.deltaKg, 0)}</td></tr>
        {/each}
      </tbody>
      <tfoot><tr><td colspan="4">{t('steelSheet.fix.total')}</td><td class="num">{total >= 0 ? '+' : ''}{num(total, 0)}</td></tr></tfoot>
    </table>
    <p class="sfr-n">{t('steelSheet.fix.undoHint')}</p>
  {/if}
</div>

<style>
  .sfr { border: 1px solid var(--st-hair); border-radius: 4px; padding: 8px 10px; background: var(--st-surface); font-size: 0.74rem; }
  .sfr-h { margin: 0 0 6px; color: var(--st-text); }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-weight: 500; font-size: 0.74rem; text-transform: uppercase; color: var(--st-text-3); padding: 3px 6px; }
  td { padding: 3px 6px; border-top: 1px solid var(--st-hair); font-variant-numeric: tabular-nums; }
  .num { text-align: right; }
  tfoot td { font-weight: 600; }
  .sfr-n { margin: 6px 0 0; color: var(--st-text-3); font-size: 0.74rem; }
</style>
