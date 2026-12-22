<script lang="ts">
  import { i18n, tp } from '../../lib/i18n';
  import type { Acquisition, AdAccountsSummary } from '../../lib/api/marketing-admin';
  import InfoTip from '../../components/InfoTip.svelte';
  import { count } from './ads-format';
  import { adAccountsCopy, fill } from './ad-accounts-copy';
  import { funnelStages, type FunnelStage } from './ad-funnel';
  import { adView } from './ad-view.svelte';

  let { data, accounts }: { data: Acquisition; accounts: AdAccountsSummary | null } = $props();

  const c = $derived(adAccountsCopy(i18n.locale).funnel);
  const stages = $derived(funnelStages(data.totals.ads ?? data.totals, accounts));
  const lanes = $derived({ ads: stages.filter((s) => s.lane === 'ads'), stabileo: stages.filter((s) => s.lane === 'stabileo') });

  function hours(h: number | null): string {
    if (h === null) return '—';
    return h < 48 ? tp('admin.ads.acq.hours', { n: Math.round(h) }) : tp('admin.ads.acq.days', { n: Math.round(h / 24) });
  }

  function notes(s: FunnelStage): string[] {
    if (!accounts) return [];
    if (s.key === 'accounts' && accounts.outcomes.untracked > 0) return [fill(c.untracked, { n: count(accounts.outcomes.untracked) })];
    if (s.key === 'first') {
      return [
        fill(c.solved, { n: count(accounts.outcomes.solved) }),
        fill(c.tutorialOnly, { n: count(accounts.outcomes.tutorial) }),
        ...(accounts.median_hours_to_first_result === null ? [] : [fill(c.median, { time: hours(accounts.median_hours_to_first_result) })]),
      ];
    }
    if (s.key === 'stayed') return [fill(c.activeNow, { n: count(accounts.active_now) })];
    return [];
  }
</script>

<section class="fn" aria-labelledby="ads-funnel-title" data-testid="ads-funnel">
  <h2 id="ads-funnel-title" class="fn-title">{c.title} <InfoTip text={c.help} /></h2>
  <div class="fn-lanes">
    {#each (['ads', 'stabileo'] as const) as lane (lane)}
      <div class="fn-lane-box {lane}">
        <span class="fn-lane">{c.lanes[lane]}</span>
        <div class="fn-row" style:--fn-cols={lanes[lane].length}>
          {#each lanes[lane] as s (s.key)}
            {#if s.view && accounts}
              <button type="button" class="fn-stage go" class:ok={s.ok} class:on={s.view !== 'all' && adView.value === s.view} title={c.open} onclick={() => adView.show(s.view!)} data-testid={`fn-${s.key}`}>
                {@render stage(s)}
              </button>
            {:else}
              <div class="fn-stage" class:ok={s.ok} data-testid={`fn-${s.key}`}>{@render stage(s)}</div>
            {/if}
          {/each}
        </div>
      </div>
    {/each}
  </div>
</section>

{#snippet stage(s: FunnelStage)}
  {#if s.link && s.lane === 'ads'}
    <span class="fn-link" title={c.link[s.key]} data-testid={`fn-link-${s.key}`}>{s.link}</span>
  {/if}
  <span class="fn-label">{c.stages[s.key]}</span>
  <strong class="fn-value" data-testid={`fn-value-${s.key}`}>{s.value}</strong>
  {#if s.link && s.lane === 'stabileo'}
    <span class="fn-note" data-testid={`fn-link-${s.key}`}>{s.link} {c.link[s.key]}</span>
  {/if}
  {#if s.share}
    <span class="fn-note">{fill(c.share[s.key] ?? '', { pct: s.share.pct, count: count(s.share.count), of: count(s.share.of) })}</span>
  {/if}
  {#each notes(s) as note (note)}<span class="fn-note">{note}</span>{/each}
  {#if s.cost && c.cost[s.key]}
    <span class="fn-cost" data-testid={`fn-cost-${s.key}`}>{fill(c.cost[s.key] ?? '', { v: s.cost.value })}</span>
  {/if}
{/snippet}

<style>
  .fn { margin: 0; container-type: inline-size; }
  .fn-title { display: flex; align-items: center; gap: 6px; margin: 0 0 8px; font-size: 0.86rem; }
  .fn-lanes { display: grid; grid-template-columns: 3fr 4fr; column-gap: 18px; row-gap: 14px; }
  .fn-lane-box { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .fn-row { display: grid; grid-template-columns: repeat(var(--fn-cols), minmax(0, 1fr)); gap: 18px; flex: 1; }
  .fn-lane { padding: 0 2px 4px; border-bottom: 2px solid var(--st-hair-strong); font-size: 0.64rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--st-text-2); }
  .fn-lane-box.stabileo .fn-lane { border-bottom-color: var(--st-ok); }
  .fn-stage { position: relative; display: flex; flex-direction: column; gap: 2px; min-width: 0; padding: 9px 11px 10px; background: var(--st-surface); border: 1px solid var(--st-hair); border-radius: var(--st-radius-lg); }
  .fn-stage.go { font: inherit; text-align: left; color: inherit; cursor: pointer; }
  .fn-stage.go:hover { border-color: var(--st-ok); }
  .fn-stage.go:focus-visible { outline: 2px solid var(--st-ok); outline-offset: 2px; }
  .fn-stage.go.on { border-color: var(--st-ok); box-shadow: inset 0 -2px 0 var(--st-ok); }
  .fn-row > .fn-stage + .fn-stage::before,
  .fn-lane-box.stabileo .fn-row > .fn-stage:first-child::before { content: ''; position: absolute; left: -18px; top: 50%; width: 18px; height: 1px; background: var(--st-hair-strong); }
  .fn-link { position: absolute; left: -9px; top: 50%; transform: translate(-50%, -50%); z-index: 1; padding: 1px 5px; border: 1px solid var(--st-hair-strong); border-radius: 999px; background: var(--st-surface-2, var(--st-surface)); font-size: 0.6rem; font-variant-numeric: tabular-nums; color: var(--st-text-2); white-space: nowrap; cursor: help; }
  .fn-label { font-size: 0.66rem; color: var(--st-text-2); }
  .fn-value { font-family: var(--st-display); font-size: 1.2rem; font-weight: 600; color: var(--st-text); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .fn-stage.ok .fn-value { color: var(--st-ok); }
  .fn-note { font-size: 0.62rem; color: var(--st-text-2); }
  .fn-cost { margin-top: auto; padding-top: 4px; font-size: 0.66rem; font-variant-numeric: tabular-nums; color: var(--st-text); }
  @container (max-width: 1180px) {
    .fn-lanes { grid-template-columns: 1fr; }
    .fn-lane-box.stabileo .fn-row > .fn-stage:first-child::before { content: none; }
  }
</style>
