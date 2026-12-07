<script lang="ts">
  import { t } from '../../lib/i18n';
  import type { Acquisition } from '../../lib/api/marketing-admin';
  import { costEach, count, money, percent, ratio } from './ads-format';

  let { data }: { data: Acquisition } = $props();

  const ads = $derived(data.totals.ads ?? data.totals);

  const cells = $derived([
    { key: 'spend', value: money(ads.spend) },
    { key: 'impressions', value: count(ads.impressions) },
    { key: 'clicks', value: count(ads.clicks) },
    { key: 'ctr', value: percent(ratio(ads.clicks, ads.impressions)) },
    { key: 'cpc', value: costEach(ads.spend, ads.clicks) },
    { key: 'signups', value: count(ads.accounts) },
    { key: 'clickToSignup', value: percent(ratio(ads.accounts, ads.clicks)) },
    { key: 'cps', value: costEach(ads.spend, ads.accounts), strong: true },
    { key: 'cpsave', value: costEach(ads.spend, ads.saved), strong: true },
  ]);
</script>

<dl class="kpis" title={t('admin.ads.kpi.help')} data-testid="ads-kpis">
  {#each cells as c (c.key)}
    <div class="kpi" class:strong={c.strong}>
      <dt>{t(`admin.ads.kpi.${c.key}`)}</dt>
      <dd data-testid={`ads-kpi-${c.key}`}>{c.value}</dd>
    </div>
  {/each}
</dl>

<style>
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(104px, 1fr)); gap: 1px; margin: 0; background: var(--st-hair); border: 1px solid var(--st-hair); border-radius: var(--st-radius-lg); overflow: hidden; }
  .kpi { display: flex; flex-direction: column; gap: 2px; padding: 8px 10px; background: var(--st-surface); }
  .kpi dt { font-size: 0.66rem; color: var(--st-text-2); white-space: nowrap; }
  .kpi dd { margin: 0; font-family: var(--st-display); font-size: 1.05rem; font-weight: 600; color: var(--st-text); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .kpi.strong dd { color: var(--st-accent); }
</style>
