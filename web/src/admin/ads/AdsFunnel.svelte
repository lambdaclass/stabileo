<script lang="ts">
  import { i18n } from '../../lib/i18n';
  import type { Acquisition, AdAccounts } from '../../lib/api/marketing-admin';
  import InfoTip from '../../components/InfoTip.svelte';
  import { PAGE_PATHS, adminRoute } from '../admin-route.svelte';
  import { fromApi } from '../active-definition.svelte';
  import { definitionRule } from '../definition-copy';
  import { count } from './ads-format';
  import { adAccountsCopy, fill } from './ad-accounts-copy';
  import { funnelStages, type FunnelStage } from './ad-funnel';
  import { adView } from './ad-view.svelte';

  let { data, report }: { data: Acquisition; report: AdAccounts | null } = $props();

  const c = $derived(adAccountsCopy(i18n.locale).funnel);
  const stages = $derived(funnelStages(data.totals.ads ?? data.totals, report?.totals ?? null));
  const lanes = $derived({ ads: stages.filter((s) => s.lane === 'ads'), stabileo: stages.filter((s) => s.lane === 'stabileo') });
  const rule = $derived(report ? definitionRule(fromApi(report.retention.definition)) : '');

  function editCriterion(e: MouseEvent) {
    e.stopPropagation();
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    adminRoute.open(PAGE_PATHS.overview);
  }
</script>

<section class="fn" aria-labelledby="ads-funnel-title" data-testid="ads-funnel">
  <h2 id="ads-funnel-title" class="fn-title">{c.title} <InfoTip text={c.help} /></h2>
  <div class="fn-lanes">
    {#each (['ads', 'stabileo'] as const) as lane (lane)}
      <div class="fn-lane-box {lane}">
        <span class="fn-lane">{c.lanes[lane]}</span>
        <div class="fn-row">
          {#each lanes[lane] as s (s.key)}
            {#if s.view && report}
              <div class="fn-stage go" class:ok={s.ok} class:on={s.view !== 'all' && adView.value === s.view} data-testid={`fn-${s.key}`}>
                <button type="button" class="fn-hit" title={c.open} aria-label={`${c.stages[s.key]}: ${s.value}. ${c.open}`} onclick={() => adView.show(s.view!)} data-testid={`fn-open-${s.key}`}></button>
                {@render stage(s)}
              </div>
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
  {#if s.link && s.link !== '—'}
    <span class="fn-link" title={c.link[s.key]} data-testid={`fn-link-${s.key}`}>{s.link}</span>
  {/if}
  <span class="fn-label">{c.stages[s.key]}</span>
  <strong class="fn-value" data-testid={`fn-value-${s.key}`}>{s.value}</strong>
  {#if s.key === 'first' && report}
    <span class="fn-note">{fill(c.split, { solved: count(report.totals.outcomes.solved), tutorial: count(report.totals.outcomes.tutorial) })}</span>
  {/if}
  {#if s.key === 'stayed' && rule}
    <a class="fn-note fn-rule" href={PAGE_PATHS.overview} title={c.editCriterion} onclick={editCriterion} data-testid="fn-criterion">{fill(c.criterion, { rule })}</a>
  {/if}
  {#if s.cost && c.cost[s.key]}
    <span class="fn-cost" data-testid={`fn-cost-${s.key}`}>{fill(c.cost[s.key] ?? '', { v: s.cost })}</span>
  {/if}
{/snippet}

<style>
  .fn { margin: 0; container-type: inline-size; }
  .fn-title { display: flex; align-items: center; gap: 6px; margin: 0 0 8px; font-size: 0.86rem; }
  .fn-lanes { display: grid; grid-template-columns: 3fr 4fr; column-gap: 18px; row-gap: 14px; }
  .fn-lane-box { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .fn-row { display: grid; grid-auto-columns: minmax(0, 1fr); grid-auto-flow: column; gap: 18px; flex: 1; }
  .fn-lane { padding: 0 2px 4px; border-bottom: 2px solid var(--st-hair-strong); font-size: 0.64rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--st-text-2); }
  .fn-lane-box.stabileo .fn-lane { border-bottom-color: var(--st-ok); }
  .fn-stage { position: relative; display: flex; flex-direction: column; gap: 3px; min-width: 0; min-height: 96px; padding: 9px 11px 10px; background: var(--st-surface); border: 1px solid var(--st-hair); border-radius: var(--st-radius-lg); }
  .fn-hit { position: absolute; inset: 0; z-index: 0; padding: 0; border: 0; border-radius: inherit; background: transparent; cursor: pointer; }
  .fn-hit:focus-visible { outline: 2px solid var(--st-ok); outline-offset: 2px; }
  .fn-stage.go:hover { border-color: var(--st-ok); }
  .fn-stage.go.on { border-color: var(--st-ok); box-shadow: inset 0 -2px 0 var(--st-ok); }
  .fn-stage.go > :not(.fn-hit) { pointer-events: none; }
  .fn-stage.go > .fn-rule { position: relative; z-index: 1; pointer-events: auto; }
  .fn-stage.go > .fn-link { pointer-events: auto; }
  .fn-row > .fn-stage + .fn-stage::before,
  .fn-lane-box.stabileo .fn-row > .fn-stage:first-child::before { content: ''; position: absolute; left: -18px; top: 50%; width: 18px; height: 1px; background: var(--st-hair-strong); }
  .fn-stage > .fn-link { position: absolute; left: -9px; top: 50%; transform: translate(-50%, -50%); z-index: 2; padding: 1px 6px; border: 1px solid var(--st-hair-strong); border-radius: 999px; background: var(--st-surface-2, var(--st-surface)); font-size: 0.64rem; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--st-text); white-space: nowrap; cursor: help; }
  .fn-label { font-size: 0.66rem; color: var(--st-text-2); }
  .fn-value { font-family: var(--st-display); font-size: 1.25rem; font-weight: 600; color: var(--st-text); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .fn-stage.ok .fn-value { color: var(--st-ok); }
  .fn-note { font-size: 0.64rem; color: var(--st-text-2); }
  .fn-rule { align-self: flex-start; text-decoration: underline dotted; text-underline-offset: 2px; }
  .fn-rule:hover { color: var(--st-text); }
  .fn-cost { margin-top: auto; padding-top: 4px; font-size: 0.66rem; font-variant-numeric: tabular-nums; color: var(--st-text-2); }
  @container (max-width: 1180px) {
    .fn-lanes { grid-template-columns: 1fr; }
    .fn-lane-box.stabileo .fn-row > .fn-stage:first-child::before { content: none; }
    .fn-lane-box.stabileo .fn-row > .fn-stage:first-child > .fn-link { top: -11px; left: 50%; }
  }
</style>
