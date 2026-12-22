<script lang="ts">
  import { i18n, tp } from '../../lib/i18n';
  import type { AdAccount, AdAccounts, Share } from '../../lib/api/marketing-admin';
  import { PAGE_PATHS, adminRoute } from '../admin-route.svelte';
  import { downloadCsv } from '../csv';
  import { formatAgo } from '../format';
  import { channelLabel, count, percent } from './ads-format';
  import { adAccountsCopy, fill } from './ad-accounts-copy';
  import { AD_VIEWS, CSV_HEADERS, NO_CAMPAIGN, campaignsOf, csvRows, filterAccounts, rate, stayed, viewCounts, week1, type AdView, type Standing } from './ad-accounts';

  const PAGE = 50;

  let { data }: { data: AdAccounts } = $props();

  const c = $derived(adAccountsCopy(i18n.locale));
  const totals = $derived(data.totals);

  let view = $state<AdView>('all');
  let campaign = $state('');
  let search = $state('');
  let shown = $state(PAGE);

  const counts = $derived(viewCounts(data.accounts));
  const campaigns = $derived(campaignsOf(data.accounts));
  const rows = $derived(filterAccounts(data.accounts, { view, campaign, search }));
  const visible = $derived(rows.slice(0, shown));

  const ofTracked = (n: number) => (totals.tracked > 0 ? fill(c.ofTracked, { pct: percent(n / totals.tracked) }) : '');
  const shareText = (s: Share | undefined) => percent(rate(s));
  const shareTitle = (s: Share | undefined) => (s ? fill(c.of, { count: s.count, of: s.of }) : '');

  function hours(h: number | null): string {
    if (h === null) return '—';
    return h < 48 ? tp('admin.ads.acq.hours', { n: Math.round(h) }) : tp('admin.ads.acq.days', { n: Math.round(h / 24) });
  }

  function day(iso: string | null): string {
    if (!iso) return '—';
    const date = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
    return new Intl.DateTimeFormat(i18n.locale, { day: 'numeric', month: 'short' }).format(date);
  }

  function choose(next: AdView) {
    view = next;
    shown = PAGE;
  }

  function userHref(row: AdAccount): string {
    return `${PAGE_PATHS.users}?user=${encodeURIComponent(row.id)}`;
  }

  function openUser(e: MouseEvent, row: AdAccount) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    adminRoute.open(userHref(row));
  }

  function exportCsv() {
    downloadCsv(`stabileo-ad-accounts-${data.period.from}-${data.period.to}.csv`, CSV_HEADERS, csvRows(rows));
  }

  const stay = $derived([
    { key: 'solved', label: c.outcome.solved, share: totals.retained_by_outcome.solved },
    { key: 'tutorial', label: c.outcome.tutorial, share: totals.retained_by_outcome.tutorial },
    { key: 'none', label: c.outcome.none, share: totals.retained_by_outcome.none },
    { key: 'organic', label: c.stayOrganic, share: data.organic.retained },
  ]);
</script>

<div class="ins-panel" data-testid="ad-accounts">
  <h2>{c.title}</h2>
  <p class="aa-help">{c.help}</p>

  {#if totals.accounts === 0}
    <p class="ins-muted" data-testid="ad-accounts-empty">{c.empty}</p>
  {:else}
    <dl class="aa-tiles" data-testid="ad-accounts-tiles">
      <div class="aa-tile"><dt>{c.tiles.accounts}</dt><dd data-testid="aa-accounts">{count(totals.accounts)}</dd></div>
      <div class="aa-tile ok"><dt>{c.tiles.solved}</dt><dd data-testid="aa-solved">{count(totals.outcomes.solved)}</dd><span>{ofTracked(totals.outcomes.solved)}</span></div>
      <div class="aa-tile ok"><dt>{c.tiles.tutorial}</dt><dd data-testid="aa-tutorial">{count(totals.outcomes.tutorial)}</dd><span>{ofTracked(totals.outcomes.tutorial)}</span></div>
      <div class="aa-tile"><dt>{c.tiles.none}</dt><dd data-testid="aa-none">{count(totals.outcomes.none)}</dd><span>{ofTracked(totals.outcomes.none)}</span></div>
      <div class="aa-tile muted"><dt>{c.tiles.untracked}</dt><dd data-testid="aa-untracked">{count(totals.outcomes.untracked)}</dd></div>
    </dl>
    <dl class="aa-tiles aa-tiles-2">
      <div class="aa-tile"><dt>{c.tiles.returned}</dt><dd data-testid="aa-returned" title={shareTitle(totals.returned_week1)}>{shareText(totals.returned_week1)}</dd><span>{shareTitle(totals.returned_week1)}</span></div>
      <div class="aa-tile ok"><dt>{c.tiles.retained}</dt><dd data-testid="aa-retained" title={shareTitle(totals.retained)}>{shareText(totals.retained)}</dd><span>{shareTitle(totals.retained)}</span></div>
      <div class="aa-tile"><dt>{c.tiles.activeNow}</dt><dd data-testid="aa-active">{count(totals.active_now)}</dd></div>
      <div class="aa-tile"><dt>{c.tiles.firstResult}</dt><dd>{hours(totals.median_hours_to_first_result)}</dd></div>
    </dl>

    <h3 class="aa-h3">{c.stayTitle}</h3>
    <p class="aa-sub">{c.stayHelp}</p>
    {#if totals.retained.of === 0}
      <p class="ins-muted">{c.stayEmpty}</p>
    {:else}
      <div class="aa-bars" data-testid="ad-accounts-stay">
        {#each stay as s (s.key)}
          {@const r = rate(s.share)}
          <div class="aa-bar" class:organic={s.key === 'organic'} data-testid={`aa-stay-${s.key}`}>
            <span class="aa-bar-label">{s.label}</span>
            <span class="aa-bar-track"><span class="aa-bar-fill" style:width={`${Math.round((r ?? 0) * 100)}%`}></span></span>
            <span class="aa-bar-value ins-mono">{percent(r)}</span>
            <span class="aa-bar-of ins-muted">{fill(c.of, { count: s.share.count, of: s.share.of })}</span>
          </div>
        {/each}
      </div>
    {/if}

    <h3 class="aa-h3">{c.cohortsTitle}</h3>
    <p class="aa-sub">{c.cohortsHelp}</p>
    <div class="ins-table-wrap">
      <table class="ins-table" data-testid="ad-accounts-cohorts">
        <thead>
          <tr>
            <th>{c.cohortCols.week}</th>
            <th>{c.cohortCols.accounts}</th>
            <th>{c.cohortCols.tracked}</th>
            <th>{c.cohortCols.firstResult}</th>
            {#each [1, 2, 3, 4] as n (n)}<th>{fill(c.cohortCols.weekN, { n })}</th>{/each}
          </tr>
        </thead>
        <tbody>
          {#each data.cohorts as cohort (cohort.week)}
            <tr>
              <td>{day(cohort.week)}</td>
              <td class="ins-mono">{count(cohort.accounts)}</td>
              <td class="ins-mono">{count(cohort.tracked)}</td>
              <td class="ins-mono strong">{percent(cohort.tracked ? cohort.first_result / cohort.tracked : null)}</td>
              {#each cohort.weeks as w, i (i)}
                <td class="ins-mono aa-heat" style:--aa-heat={rate(w) ?? 0} title={w.of ? fill(c.of, { count: w.count, of: w.of }) : ''}>{w.of ? shareText(w) : '·'}</td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>

    <div class="aa-list-head">
      <h3 class="aa-h3">{c.listTitle}</h3>
      <button type="button" class="ins-btn" onclick={exportCsv} disabled={rows.length === 0} data-testid="ad-accounts-csv">{c.exportCsv}</button>
    </div>
    <div class="aa-filters">
      <div class="aa-views" role="radiogroup" aria-label={c.listTitle}>
        {#each AD_VIEWS as v (v)}
          <button type="button" role="radio" class="ins-btn" class:on={view === v} aria-checked={view === v} onclick={() => choose(v)} data-testid={`aa-view-${v}`}>
            {c.views[v]} <span class="ins-muted">{counts[v]}</span>
          </button>
        {/each}
      </div>
      <select class="ins-select" bind:value={campaign} onchange={() => (shown = PAGE)} aria-label={c.allCampaigns} data-testid="aa-campaign">
        <option value="">{c.allCampaigns}</option>
        {#each campaigns.names as name (name)}<option value={name}>{name}</option>{/each}
        {#if campaigns.unnamed}<option value={NO_CAMPAIGN}>{c.noCampaign}</option>{/if}
      </select>
      <input class="ins-input" type="search" bind:value={search} oninput={() => (shown = PAGE)} placeholder={c.search} aria-label={c.search} data-testid="aa-search" />
    </div>

    {#if data.truncated}<p class="ins-muted aa-note">{c.truncated}</p>{/if}

    {#if rows.length === 0}
      <p class="ins-muted">{c.noMatch}</p>
    {:else}
      <div class="ins-table-wrap">
        <table class="ins-table aa-table" data-testid="ad-accounts-list">
          <thead>
            <tr>
              <th>{c.cols.account}</th>
              <th>{c.cols.signup}</th>
              <th>{c.cols.ad}</th>
              <th>{c.cols.first}</th>
              <th>{c.cols.saved}</th>
              <th>{c.cols.week1}</th>
              <th>{c.cols.stayed}</th>
              <th>{c.cols.days}</th>
              <th>{c.cols.today}</th>
              <th>{c.cols.last}</th>
            </tr>
          </thead>
          <tbody>
            {#each visible as row (row.id)}
              <tr data-testid="aa-row" data-outcome={row.outcome}>
                <td class="aa-who">
                  <a href={userHref(row)} onclick={(e) => openUser(e, row)}>{row.name || row.email}</a>
                  {#if row.name}<span class="ins-muted">{row.email}</span>{/if}
                </td>
                <td class="ins-mono">{day(row.signed_up_at)}</td>
                <td class="aa-ad">
                  <span class="aa-channel">{channelLabel(row.channel)}</span>
                  {[row.campaign, row.ad_set, row.ad].filter(Boolean).join(' › ') || '—'}
                </td>
                <td>
                  <span class="aa-pill {row.outcome}">{c.outcome[row.outcome]}</span>
                  {#if row.hours_to_first_result !== null}<span class="ins-muted aa-after">{fill(c.after, { time: hours(row.hours_to_first_result) })}</span>{/if}
                  {#if row.activated}<span class="aa-reported" title={c.reportedHelp}>{c.reported}</span>{/if}
                </td>
                <td>{@render mark(row.saved_at ? 'yes' : row.tracked ? 'no' : 'pending', !row.tracked)}</td>
                <td>{@render mark(week1(row), !row.tracked)}</td>
                <td>{@render mark(stayed(row), !row.tracked)}</td>
                <td class="ins-mono">{row.tracked ? row.days_active : '—'}</td>
                <td>{row.category ? c.category[row.category] : '—'}</td>
                <td class="ins-mono">{row.last_active_on ? formatAgo(`${row.last_active_on}T12:00:00Z`) : '—'}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class="aa-more">
        <span class="ins-muted">{fill(c.showing, { shown: visible.length, total: rows.length })}</span>
        {#if rows.length > shown}
          <button type="button" class="ins-btn" onclick={() => (shown += PAGE)} data-testid="aa-more">{fill(c.more, { n: Math.min(PAGE, rows.length - shown) })}</button>
        {/if}
      </p>
    {/if}
  {/if}
</div>

{#snippet mark(standing: Standing, unknown: boolean)}
  {#if unknown}<span class="ins-muted">—</span>{:else}<span class="aa-mark {standing}">{c.standing[standing]}</span>{/if}
{/snippet}

<style>
  .aa-help { margin: -6px 0 10px; font-size: 0.7rem; color: var(--st-text-2); max-width: 90ch; }
  .aa-sub { margin: -2px 0 8px; font-size: 0.7rem; color: var(--st-text-2); max-width: 90ch; }
  .aa-h3 { margin: 16px 0 6px; font-size: 0.8rem; }
  .aa-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 1px; margin: 0; background: var(--st-hair); border: 1px solid var(--st-hair); border-radius: var(--st-radius-lg); overflow: hidden; }
  .aa-tiles-2 { margin-top: 8px; }
  .aa-tile { display: flex; flex-direction: column; gap: 2px; padding: 8px 10px; background: var(--st-surface); }
  .aa-tile dt { font-size: 0.66rem; color: var(--st-text-2); }
  .aa-tile dd { margin: 0; font-family: var(--st-display); font-size: 1.15rem; font-weight: 600; color: var(--st-text); font-variant-numeric: tabular-nums; }
  .aa-tile span { font-size: 0.62rem; color: var(--st-text-2); }
  .aa-tile.ok dd { color: var(--st-ok); }
  .aa-tile.muted dd { color: var(--st-text-2); }
  .aa-bars { display: grid; gap: 6px; max-width: 720px; }
  .aa-bar { display: grid; grid-template-columns: minmax(150px, 220px) 1fr 52px auto; align-items: center; gap: 10px; font-size: 0.74rem; }
  .aa-bar-track { height: 10px; border-radius: 5px; background: var(--st-surface-3); overflow: hidden; }
  .aa-bar-fill { display: block; height: 100%; background: var(--st-ok); border-radius: 5px; }
  .aa-bar.organic .aa-bar-fill { background: var(--st-text-2); }
  .aa-bar-value { text-align: right; font-weight: 600; }
  .aa-bar-of { font-size: 0.66rem; white-space: nowrap; }
  .aa-heat { background: color-mix(in srgb, var(--st-ok) calc(var(--aa-heat) * 45%), transparent); }
  .aa-list-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .aa-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 0 0 8px; }
  .aa-views { display: inline-flex; flex-wrap: wrap; gap: 4px; }
  .aa-filters .ins-select { flex: 0 1 220px; }
  .aa-filters .ins-input { flex: 1 1 200px; }
  .aa-note { margin: 0 0 6px; font-size: 0.7rem; }
  .aa-table td { vertical-align: top; }
  .aa-table td.ins-mono, .aa-table td:nth-child(n + 5) { white-space: nowrap; }
  .aa-who { display: flex; flex-direction: column; gap: 1px; min-width: 160px; }
  .aa-who a { color: var(--st-text); font-weight: 600; text-decoration: none; }
  .aa-who a:hover { color: var(--st-accent); text-decoration: underline; }
  .aa-who span { font-size: 0.66rem; }
  .aa-ad { font-size: 0.72rem; min-width: 180px; }
  .aa-channel { display: inline-block; margin-right: 4px; padding: 0 5px; border-radius: 4px; background: var(--st-surface-3); font-size: 0.62rem; color: var(--st-text-2); }
  .aa-pill { display: inline-block; padding: 1px 7px; border-radius: 999px; font-size: 0.68rem; white-space: nowrap; background: var(--st-surface-3); color: var(--st-text-2); }
  .aa-pill.solved, .aa-pill.tutorial { background: var(--st-ok-bg, var(--st-surface-3)); color: var(--st-ok); }
  .aa-pill.solved { font-weight: 600; }
  .aa-after { display: block; font-size: 0.62rem; margin-top: 2px; }
  .aa-reported { display: inline-block; margin-top: 2px; padding: 0 5px; border: 1px solid var(--st-hair-strong); border-radius: 4px; font-size: 0.6rem; color: var(--st-text-2); }
  .aa-mark { font-size: 0.72rem; }
  .aa-mark.yes { color: var(--st-ok); font-weight: 600; }
  .aa-mark.no { color: var(--st-text-2); }
  .aa-mark.pending { color: var(--st-text-2); font-style: italic; }
  .aa-more { display: flex; align-items: center; gap: 10px; margin: 8px 0 0; font-size: 0.7rem; }
</style>
