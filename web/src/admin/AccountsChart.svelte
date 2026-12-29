<script lang="ts">
  import { t, tp, i18n } from '../lib/i18n';
  import { LIFECYCLE_CATEGORIES, type Lifecycle, type LifecycleCategory } from '../lib/api/marketing-admin';
  import { adminRoute, PAGE_PATHS } from './admin-route.svelte';
  import ActiveDefinitionEditor from './ActiveDefinitionEditor.svelte';
  import { fromApi } from './active-definition.svelte';
  import { definitionRule } from './definition-copy';
  import { chartBuckets, fillDays, type DayCounts } from './chart-buckets';
  import { DEFAULT_QUERY, toSearch } from './list-query';

  type Mode = 'signups' | 'active' | 'visits';
  const MODES: Mode[] = ['signups', 'active', 'visits'];

  let {
    data,
    visits,
    institution = null,
    busy = false,
    ondefinition,
  }: {
    data: Lifecycle | null;
    /** The same span's visits, per day; null where the summary has not arrived. */
    visits: { first: string; last: string; daily: { day: string; visits: number; solving: number }[]; total: number } | null;
    /** The institution the counts are narrowed to, carried to the users list a category opens. */
    institution?: string | null;
    busy?: boolean;
    ondefinition: () => void;
  } = $props();

  let mode = $state<Mode>('signups');

  const days = $derived.by((): DayCounts[] => {
    const known = new Map<string, Partial<DayCounts>>();
    for (const d of data?.daily ?? []) known.set(d.date, { signups: d.signups, active: d.active });
    for (const d of visits?.daily ?? []) known.set(d.day.slice(0, 10), { ...known.get(d.day.slice(0, 10)), visits: d.visits, solving: d.solving });
    const first = mode === 'visits' ? visits?.first : data?.period.from;
    const last = mode === 'visits' ? visits?.last : data?.period.to;
    return first && last ? fillDays(first, last, known) : [];
  });
  const chart = $derived(chartBuckets(days));
  const peak = $derived(Math.max(1, ...chart.buckets.map((d) => d[mode])));
  const long = $derived(days.length > 330);

  const total = $derived.by(() => {
    if (mode === 'visits') return visits?.total ?? null;
    if (!data) return null;
    return mode === 'signups' ? data.daily.reduce((a, d) => a + d.signups, 0) : data.categories.active;
  });

  const shown = $derived(LIFECYCLE_CATEGORIES.filter((c) => c !== 'untracked' || (data?.categories.untracked ?? 0) > 0));

  function shortDay(day: string): string {
    return new Date(`${day}T12:00:00Z`).toLocaleDateString(i18n.locale, { day: 'numeric', month: 'short', year: long ? '2-digit' : undefined });
  }

  function tip(d: DayCounts): string {
    if (mode === 'visits') return tp('admin.metrics.dayTip', { day: shortDay(d.day), visits: d.visits, solving: d.solving });
    return tp(`admin.life.tip.${mode}`, { day: shortDay(d.day), n: d[mode] });
  }

  function share(c: LifecycleCategory): number {
    return data && data.accounts > 0 ? (data.categories[c] / data.accounts) * 100 : 0;
  }

  function help(c: LifecycleCategory): string {
    if (!data) return '';
    if (c === 'active' && data.definition.weeks) return definitionRule(fromApi(data.definition));
    return tp(`admin.life.catHelp.${c}`, { days: data.definition.min_days, window: data.definition.window });
  }

  function openCategory(c: LifecycleCategory) {
    adminRoute.open(`${PAGE_PATHS.users}${toSearch({ ...DEFAULT_QUERY, category: c, institution })}`);
  }
</script>

<div class="ins-panel top" class:busy data-testid="accounts-chart">
  <div class="top-head">
    <div class="top-seg" role="radiogroup" aria-label={t('admin.life.show')}>
      {#each MODES as m (m)}
        <button type="button" role="radio" class="ins-btn" class:on={mode === m} aria-checked={mode === m} onclick={() => (mode = m)} data-testid={`chart-mode-${m}`}>{t(`admin.life.mode.${m}`)}</button>
      {/each}
    </div>
    {#if mode === 'active'}<ActiveDefinitionEditor onchange={ondefinition} />{/if}
    <span class="top-total" data-testid="chart-total">
      <strong>{total ?? '—'}</strong>
      {#if mode === 'active' && data}{tp('admin.life.asOf', { day: shortDay(data.period.to) })}{/if}
    </span>
  </div>

  <p class="top-caption">{t(`admin.life.caption.${mode}`)}</p>

  <div class="chart" class:active={mode === 'active'} data-testid="metric-chart" data-mode={mode}>
    <span class="chart-peak">{peak}</span>
    <div class="chart-cols">
      {#each chart.buckets as d (d.day)}
        <div class="chart-col" title={tip(d)}>
          <span class="bar" class:all={mode === 'visits'} style={`height:${(d[mode] / peak) * 100}%`}></span>
          {#if mode === 'visits'}<span class="bar solve" style={`height:${(d.solving / peak) * 100}%`}></span>{/if}
        </div>
      {/each}
    </div>
  </div>
  <div class="ins-legend">
    {#if mode === 'visits'}
      <span><span class="sw all"></span>{t('admin.metrics.visits')}</span>
      <span><span class="sw solve"></span>{t('admin.metrics.solving')}</span>
    {/if}
    {#if chart.weekly}<span>{t('admin.life.weekly')}</span>{/if}
    {#if chart.buckets.length}<span class="range">{shortDay(chart.buckets[0].day)} – {shortDay(chart.buckets[chart.buckets.length - 1].day)}</span>{/if}
  </div>

  {#if data}
    <div class="cats" data-testid="lifecycle-categories">
      <p class="cats-title">{tp('admin.life.strip', { n: data.accounts, day: shortDay(data.period.to) })}</p>
      <div class="cats-bar" aria-hidden="true">
        {#each shown as c (c)}<span class={`cat-${c}`} style={`width:${share(c)}%`}></span>{/each}
      </div>
      <div class="cats-row">
        {#each shown as c (c)}
          <button type="button" class="cat" class:on={mode === 'active' && c === 'active'} title={help(c)} onclick={() => openCategory(c)} data-testid={`lifecycle-${c}`}>
            <span class={`dot cat-${c}`}></span>{t(`admin.life.cat.${c}`)} <strong>{data.categories[c]}</strong>
          </button>
        {/each}
      </div>
    </div>
  {/if}
</div>

<style>
  .top { display: flex; flex-direction: column; gap: 8px; transition: opacity 0.12s; }
  .top.busy { opacity: 0.6; }
  .top-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; min-height: 28px; }
  .top-seg { display: inline-flex; gap: 4px; }
  .top-total { margin-left: auto; font-size: 0.72rem; color: var(--st-text-2); white-space: nowrap; }
  .top-total strong { margin-right: 4px; font-family: var(--st-display); font-size: 1.3rem; font-weight: 600; color: var(--st-text); font-variant-numeric: tabular-nums; }

  .chart { display: grid; grid-template-columns: auto 1fr; gap: 6px; height: 150px; }
  .chart-peak { font-family: var(--st-mono); font-size: 0.66rem; color: var(--st-text-2); align-self: start; }
  .chart-cols { display: flex; align-items: flex-end; gap: 2px; border-bottom: 1px solid var(--st-hair-strong); border-left: 1px solid var(--st-hair-strong); padding-left: 2px; }
  .chart-col { position: relative; flex: 1; height: 100%; min-width: 0; }
  .chart-col:hover { background: var(--st-surface-2); }
  .bar { position: absolute; left: 12%; right: 12%; bottom: 0; border-radius: 2px 2px 0 0; background: var(--st-accent); }
  .chart.active .bar { background: #3fa66b; }
  .top-caption { margin: -2px 0 0; font-size: 0.7rem; color: var(--st-text-2); }
  .cats-title { margin: 0; font-size: 0.72rem; font-weight: 600; color: var(--st-text); }
  .cat.on { background: var(--st-surface-2); border-color: #3fa66b; color: var(--st-text); }
  .bar.all { background: color-mix(in srgb, var(--st-accent) 30%, var(--st-surface-3)); }
  .bar.solve { left: 30%; right: 30%; }
  .sw { display: inline-block; width: 9px; height: 9px; margin-right: 5px; border-radius: 2px; vertical-align: -1px; }
  .sw.all { background: color-mix(in srgb, var(--st-accent) 30%, var(--st-surface-3)); }
  .sw.solve { background: var(--st-accent); }
  .ins-legend { min-height: 1em; margin-top: 0; }
  .range { margin-left: auto; font-family: var(--st-mono); }

  .cats { display: flex; flex-direction: column; gap: 6px; margin-top: 6px; padding-top: 10px; border-top: 1px solid var(--st-hair); }
  .cats-bar { display: flex; height: 6px; border-radius: 999px; overflow: hidden; background: var(--st-surface-2); }
  .cats-row { display: flex; flex-wrap: wrap; gap: 4px 6px; }
  .cat { display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; background: none; border: 1px solid transparent; border-radius: var(--st-radius); color: var(--st-text-2); font: inherit; font-size: 0.72rem; cursor: pointer; }
  .cat:hover { background: var(--st-surface-2); border-color: var(--st-hair); color: var(--st-text); }
  .cat strong { color: var(--st-text); font-variant-numeric: tabular-nums; }
  .dot { width: 8px; height: 8px; border-radius: 2px; }
  .cat-new { background: #4c9be8; }
  .cat-active { background: #3fa66b; }
  .cat-occasional { background: #d9a441; }
  .cat-dormant { background: color-mix(in srgb, var(--st-text-2) 75%, transparent); }
  .cat-never_returned { background: color-mix(in srgb, var(--st-text-2) 35%, transparent); }
  .cat-untracked { background: transparent; box-shadow: inset 0 0 0 1px var(--st-hair-strong); }
</style>
