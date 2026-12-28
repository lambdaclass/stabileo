<script lang="ts">
  import { t, tp } from '../../lib/i18n';
  import type { Acquisition, AcquisitionSummary, CountrySummary } from '../../lib/api/marketing-admin';
  import { COST_BASES, campaignLabel, channelLabel, costPer, count, countryLabel, money, percent, unattributedShare } from './ads-format';
  import { costBasis } from './cost-basis.svelte';

  let { data }: { data: Acquisition } = $props();

  const rate = (part: number, whole: number) => (whole > 0 ? part / whole : null);
  const unattributed = $derived(unattributedShare(data.channels));

  function mix(c: CountrySummary): string {
    return c.channels.map((ch) => `${channelLabel(ch.channel)} ${count(ch.accounts)}`).join(' · ');
  }

  function topCampaign(c: CountrySummary): string {
    const first = c.campaigns[0];
    return first ? `${campaignLabel(first.channel, first.campaign)} (${count(first.accounts)} → ${count(first.activated)})` : '—';
  }

  function hours(h: number | null): string {
    if (h === null) return '—';
    return h < 48 ? tp('admin.ads.acq.hours', { n: Math.round(h) }) : tp('admin.ads.acq.days', { n: Math.round(h / 24) });
  }
</script>

<div class="ins-panel" data-testid="acquisition">
  <h2>{t('admin.ads.acq.title')}</h2>
  <p class="acq-help">{t('admin.ads.acq.help')} {t('admin.ads.acq.activationHelp')}</p>
  <p class="acq-funnel" data-testid="acquisition-totals">
    <strong>{count(data.totals.accounts)}</strong> {t('admin.ads.acq.accounts')} →
    <strong data-testid="acquisition-activated">{count(data.totals.activated ?? 0)}</strong> {t('admin.ads.acq.activated')} →
    <strong>{count(data.totals.analyzed)}</strong> {t('admin.ads.acq.analyzed')} →
    <strong>{count(data.totals.saved)}</strong> {t('admin.ads.acq.saved')} →
    <strong>{count(data.totals.exported)}</strong> {t('admin.ads.acq.exported')}
    <span class="ins-muted">· {tp('admin.ads.acq.returnedOf', { returned: data.totals.returned, eligible: data.totals.return_eligible })}</span>
  </p>
  <div class="acq-cost">
    <p class="acq-spend" data-testid="acquisition-spend">
      {t('admin.ads.cost.spent')} <strong>{money(data.totals.spend)}</strong>
      · {tp('admin.ads.cost.per', { what: t(`admin.ads.cost.basis.${costBasis.value}`) })} <strong data-testid="acquisition-cost">{costPer(data.totals.spend, data.totals[costBasis.value] ?? 0)}</strong>
    </p>
    <div class="acq-basis" role="radiogroup" aria-label={t('admin.ads.cost.basisLabel')}>
      <span>{t('admin.ads.cost.basisLabel')}</span>
      {#each COST_BASES as b (b)}
        <button type="button" role="radio" class="ins-btn" class:on={costBasis.value === b} aria-checked={costBasis.value === b} onclick={() => costBasis.set(b)} data-testid={`cost-basis-${b}`}>{t(`admin.ads.cost.basis.${b}`)}</button>
      {/each}
    </div>
  </div>
  {#if !data.totals.spend?.length}<p class="ins-muted acq-nospend">{t('admin.ads.cost.noSpend')}</p>{/if}

  {#if unattributed !== null}
    <p class="acq-unattributed" data-testid="acquisition-unattributed">{tp('admin.ads.acq.unattributed', { share: percent(unattributed) })}</p>
  {/if}

  {@render table('channel', t('admin.ads.acq.byChannel'), data.channels.map((c) => ({ label: channelLabel(c.channel), row: c })))}

  {#if data.countries}
    {@render table('country', t('admin.ads.acq.byCountry'), data.countries.map((c) => ({ label: countryLabel(c.country), row: c })))}
    {#if data.countries.length > 0}
      <div class="ins-table-wrap">
        <table class="ins-table acq-mix" data-testid="acquisition-country-mix">
          <thead>
            <tr><th></th><th>{t('admin.ads.acq.countryChannels')}</th><th>{t('admin.ads.acq.countryTopCampaign')}</th></tr>
          </thead>
          <tbody>
            {#each data.countries as c (c.country)}
              <tr><td>{countryLabel(c.country)}</td><td>{mix(c)}</td><td>{topCampaign(c)}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  {/if}
</div>

{#snippet table(kind: string, title: string, rows: { label: string; row: AcquisitionSummary }[])}
  <h3 class="acq-h3">{title}</h3>
  {#if rows.length === 0}
    <p class="ins-muted">{t('admin.metrics.noData')}</p>
  {:else}
    <div class="ins-table-wrap">
      <table class="ins-table" data-testid={`acquisition-${kind}`}>
        <thead>
          <tr>
            <th></th>
            <th>{t('admin.ads.acq.accounts')}</th>
            <th>{t('admin.ads.acq.paid')}</th>
            <th>{t('admin.ads.acq.activatedRate')}</th>
            <th>{t('admin.ads.acq.analyzedRate')}</th>
            <th>{t('admin.ads.acq.savedRate')}</th>
            <th>{t('admin.ads.acq.returnedRate')}</th>
            <th>{t('admin.ads.acq.timeToActivation')}</th>
            <th>{t('admin.ads.acq.timeToSave')}</th>
            <th>{t('admin.ads.cost.spentCol')}</th>
            <th>{tp('admin.ads.cost.perCol', { what: t(`admin.ads.cost.basis.${costBasis.value}`) })}</th>
          </tr>
        </thead>
        <tbody>
          {#each rows as { label, row }, i (i)}
            <tr>
              <td>{label}</td>
              <td class="ins-mono">{count(row.accounts)}</td>
              <td class="ins-mono">{count(row.paid)}</td>
              <td class="ins-mono strong">{percent(rate(row.activated ?? 0, row.accounts))}</td>
              <td class="ins-mono">{percent(rate(row.analyzed, row.accounts))}</td>
              <td class="ins-mono">{percent(rate(row.saved, row.accounts))}</td>
              <td class="ins-mono">{percent(rate(row.returned, row.return_eligible))}</td>
              <td class="ins-mono">{hours(row.median_hours_to_activation ?? null)}</td>
              <td class="ins-mono">{hours(row.median_hours_to_save)}</td>
              <td class="ins-mono">{money(row.spend)}</td>
              <td class="ins-mono strong">{costPer(row.spend, row[costBasis.value] ?? 0)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
{/snippet}

<style>
  .acq-help { margin: -6px 0 10px; font-size: 0.7rem; color: var(--st-text-2); max-width: 90ch; }
  .acq-funnel { margin: 0 0 12px; font-size: 0.82rem; }
  .acq-funnel strong { font-family: var(--st-display); font-size: 1.05rem; }
  .acq-h3 { margin: 14px 0 6px; font-size: 0.8rem; }
  .acq-cost { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; margin: 0 0 6px; }
  .acq-spend { margin: 0; font-size: 0.82rem; }
  .acq-spend strong { font-family: var(--st-display); font-size: 1.05rem; }
  .acq-basis { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px; font-size: 0.72rem; color: var(--st-text-2); }
  .acq-basis span { margin-right: 4px; }
  .acq-unattributed { margin: 0 0 6px; font-size: 0.72rem; color: var(--st-text-2); }
  .acq-mix { margin-top: 8px; }
  .acq-mix td { font-size: 0.72rem; }
  .acq-nospend { margin: 0 0 6px; font-size: 0.72rem; }
  .ins-panel :global(.ins-mono) { white-space: nowrap; }
</style>
