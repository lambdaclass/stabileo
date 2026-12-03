<script lang="ts">
  import { onMount } from 'svelte';
  import { t, tp } from '../lib/i18n';
  import { acquisition } from './admin-marketing.svelte';
  import { adminErrorText } from './error-text';
  import AdsTree from './ads/AdsTree.svelte';
  import AcquisitionPanel from './ads/AcquisitionPanel.svelte';
  import PeriodPicker from './PeriodPicker.svelte';
  import { acquisitionPeriod, type MetricsPeriod } from './admin-insights.svelte';

  let period = $state<MetricsPeriod>({ kind: 'days', days: 30 });

  function setPeriod(p: MetricsPeriod) {
    period = p;
    void acquisition.load(acquisitionPeriod(p));
  }

  onMount(() => {
    void acquisition.load(acquisitionPeriod(period));
  });
</script>

<section class="ins" aria-labelledby="ads-title" data-testid="admin-ads">
  <div class="ins-head">
    <h1 id="ads-title" class="ins-h1">{t('admin.ads.title')}</h1>
    <PeriodPicker value={period} onchange={setPeriod} />
  </div>
  <p class="ins-lede">{t('admin.ads.lede')}</p>

  {#if acquisition.error}
    <div class="ins-banner" role="alert">{adminErrorText(acquisition.error)}</div>
  {/if}

  {#if acquisition.data}
    <p class="ins-muted">{tp('admin.ads.period', { from: acquisition.data.period.from, to: acquisition.data.period.to })}</p>
    <AdsTree campaigns={acquisition.data.campaigns} />
    <AcquisitionPanel data={acquisition.data} />
  {:else if acquisition.loading}
    <p class="ins-muted">{t('admin.loading')}</p>
  {/if}
</section>

<style>
  .ins-lede { margin: -6px 0 0; font-size: 0.78rem; line-height: 1.5; color: var(--st-text-2); max-width: 80ch; }
</style>
