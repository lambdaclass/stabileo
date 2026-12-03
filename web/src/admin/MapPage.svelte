<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { adminMap } from './admin-map.svelte';
  import { adminErrorText } from './error-text';
  import { countryName } from './format';
  import { activityParams, activitySearch, parseQuery, type ListQuery } from './list-query';
  import { PAGE_PATHS, adminRoute } from './admin-route.svelte';
  import ActivityFilter from './ActivityFilter.svelte';
  import WorldMap from './map/WorldMap.svelte';
  import type { MapBasis } from '../lib/api/admin';
  import { t, tp } from '../lib/i18n';

  const TOP = 15;
  const DBIP = { href: 'https://db-ip.com', text: 'IP Geolocation by DB-IP' };

  type MapQuery = Pick<ListQuery, 'search' | 'status' | 'channel' | 'activeWithin' | 'inactiveFor'> & { basis: MapBasis };

  function read(search: string): MapQuery {
    const q = parseQuery(search);
    const basis = new URLSearchParams(search).get('basis') === 'signup' ? 'signup' : 'last';
    return { search: q.search, status: q.status, channel: q.channel, activeWithin: q.activeWithin, inactiveFor: q.inactiveFor, basis };
  }

  function write(q: MapQuery): string {
    const qs = new URLSearchParams();
    if (q.search.trim()) qs.set('q', q.search.trim());
    if (q.status !== 'all') qs.set('status', q.status);
    if (q.channel !== 'all') qs.set('channel', q.channel);
    activitySearch(q, qs);
    if (q.basis === 'signup') qs.set('basis', 'signup');
    const out = qs.toString();
    return out ? `?${out}` : '';
  }

  let query = $state<MapQuery>(read(location.search));
  let allCountries = $state(false);
  let allCities = $state(false);

  const key = $derived(JSON.stringify(query));
  const listFilters = $derived(query.search.trim() !== '' || query.status !== 'all' || query.channel !== 'all');
  const d = $derived(adminMap.data);
  const countries = $derived(d ? (allCountries ? d.countries : d.countries.slice(0, TOP)) : []);
  const cities = $derived(d ? (allCities ? d.cities : d.cities.slice(0, TOP)) : []);

  function setQuery(next: MapQuery) {
    query = next;
    history.pushState(history.state, '', `${location.pathname}${write(next)}`);
  }

  function pct(n: number, whole: number): string {
    return whole > 0 ? `${Math.round((n / whole) * 100)} %` : '—';
  }

  function toUsers(e: MouseEvent) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    adminRoute.open(usersHref);
  }

  const usersHref = $derived.by(() => {
    const out = write({ ...query, basis: 'last' });
    return `${PAGE_PATHS.users}${out}`;
  });

  $effect(() => {
    void key;
    untrack(() =>
      adminMap.load({
        search: query.search.trim() || undefined,
        status: query.status,
        channel: query.channel === 'all' ? undefined : query.channel,
        basis: query.basis,
        ...activityParams(query),
      }),
    );
  });

  onMount(() => {
    const onPop = () => (query = read(location.search));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  });
</script>

<section class="mp" aria-labelledby="mp-title" data-testid="admin-map">
  <div class="mp-head">
    <h1 id="mp-title" class="mp-h1">{t('admin.map.title')}</h1>
    <a class="mp-back" href={usersHref} onclick={toUsers}>{t('admin.map.seeList')}</a>
  </div>
  <p class="mp-lede">{t('admin.map.lede')}</p>

  <div class="mp-toolbar">
    <div class="mp-seg" role="radiogroup" aria-label={t('admin.map.basis')}>
      {#each ['last', 'signup'] as const as b (b)}
        <button
          type="button"
          role="radio"
          class:on={query.basis === b}
          aria-checked={query.basis === b}
          onclick={() => setQuery({ ...query, basis: b })}
          data-testid={`admin-map-basis-${b}`}
        >{t(`admin.map.basis.${b}`)}</button>
      {/each}
    </div>
    <ActivityFilter
      value={{ activeWithin: query.activeWithin, inactiveFor: query.inactiveFor }}
      onchange={(a) => setQuery({ ...query, ...a })}
    />
    {#if listFilters}
      <span class="mp-chip">
        {t('admin.map.listFilters')}
        <button type="button" onclick={() => setQuery({ ...query, search: '', status: 'all', channel: 'all' })}>{t('admin.map.clear')}</button>
      </span>
    {/if}
  </div>

  {#if adminMap.error}
    <div class="mp-banner" role="alert">{adminErrorText(adminMap.error)}</div>
  {/if}

  {#if d && d.geo !== 'ready'}
    <div class="mp-banner mp-info" role="status" data-testid="admin-map-geo">{t(`admin.map.geo.${d.geo}`)}</div>
  {/if}

  {#if d}
    <div class="mp-cards" class:busy={adminMap.loading}>
      <div class="mp-card"><span class="mp-num" data-testid="admin-map-total">{d.total}</span><span>{t('admin.map.total')}</span></div>
      <div class="mp-card"><span class="mp-num" data-testid="admin-map-located">{d.located}</span><span>{tp('admin.map.located', { pct: pct(d.located, d.total) })}</span></div>
      <div class="mp-card"><span class="mp-num">{d.countries.length}</span><span>{t('admin.map.countries')}</span></div>
      <div class="mp-card"><span class="mp-num">{d.cities.length}</span><span>{t('admin.map.cities')}</span></div>
    </div>

    <div class="mp-panel" class:busy={adminMap.loading}>
      <WorldMap countries={d.countries} cities={d.cities} />
    </div>

    <div class="mp-tables">
      <div class="mp-panel">
        <h2>{t('admin.map.byCountry')}</h2>
        {#if d.countries.length}
          <table class="mp-table" data-testid="admin-map-countries">
            <thead><tr><th scope="col">{t('admin.map.country')}</th><th scope="col" class="num">{t('admin.map.count')}</th><th scope="col" class="num">%</th></tr></thead>
            <tbody>
              {#each countries as c (c.country)}
                <tr><td>{countryName(c.country)} <span class="mp-code">{c.country}</span></td><td class="num">{c.count}</td><td class="num">{pct(c.count, d.located)}</td></tr>
              {/each}
            </tbody>
          </table>
          {#if d.countries.length > TOP}
            <button type="button" class="mp-more" onclick={() => (allCountries = !allCountries)}>{allCountries ? t('admin.map.less') : tp('admin.map.more', { n: d.countries.length })}</button>
          {/if}
        {:else}
          <p class="mp-muted">{t('admin.map.empty')}</p>
        {/if}
      </div>

      <div class="mp-panel">
        <h2>{t('admin.map.byCity')}</h2>
        {#if d.cities.length}
          <table class="mp-table" data-testid="admin-map-cities">
            <thead><tr><th scope="col">{t('admin.map.city')}</th><th scope="col" class="num">{t('admin.map.count')}</th></tr></thead>
            <tbody>
              {#each cities as c (`${c.country}|${c.city}|${c.lat}|${c.lon}`)}
                <tr><td>{c.city ?? '—'}{#if c.region && c.region !== c.city}, {c.region}{/if} <span class="mp-code">{c.country}</span></td><td class="num">{c.count}</td></tr>
              {/each}
            </tbody>
          </table>
          {#if d.cities.length > TOP}
            <button type="button" class="mp-more" onclick={() => (allCities = !allCities)}>{allCities ? t('admin.map.less') : tp('admin.map.more', { n: d.cities.length })}</button>
          {/if}
        {:else}
          <p class="mp-muted">{t('admin.map.noCities')}</p>
        {/if}
      </div>
    </div>

    <p class="mp-credit">
      {t('admin.map.credit')}
      <a href={DBIP.href} target="_blank" rel="noopener noreferrer">{DBIP.text}</a>
      · Natural Earth
    </p>
  {:else if adminMap.loading}
    <p class="mp-muted">{t('admin.loading')}</p>
  {/if}
</section>

<style>
  .mp { display: flex; flex-direction: column; gap: 12px; }
  .mp-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
  .mp-h1 { margin: 0; font-family: var(--st-display); font-size: 1.25rem; font-weight: 600; color: var(--st-text); }
  .mp-back { font-size: 0.78rem; color: var(--st-interactive, var(--st-accent)); }
  .mp-lede { margin: 0; max-width: 90ch; font-size: 0.8rem; line-height: 1.5; color: var(--st-text-2); }

  .mp-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }

  .mp-seg { display: inline-flex; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); overflow: hidden; }

  .mp-seg button {
    padding: 6px 12px;
    background: var(--st-surface-2);
    border: none;
    border-right: 1px solid var(--st-hair);
    color: var(--st-text-2);
    font-size: 0.76rem;
    font-weight: 600;
    cursor: pointer;
  }

  .mp-seg button:last-child { border-right: none; }
  .mp-seg button.on { background: var(--st-selected-bg); color: var(--st-text); box-shadow: inset 0 -2px 0 var(--st-accent); }

  .mp-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 4px 3px 10px;
    border: 1px solid var(--st-hair-strong);
    border-radius: 999px;
    font-size: 0.72rem;
    color: var(--st-text-2);
  }

  .mp-chip button { padding: 2px 8px; background: var(--st-surface-3); border: none; border-radius: 999px; color: var(--st-text); font-size: 0.7rem; cursor: pointer; }

  .mp-banner {
    padding: 8px 10px;
    background: var(--st-danger-bg);
    border-left: 2px solid var(--st-danger);
    font-size: 0.8rem;
    color: var(--st-text);
  }

  .mp-info { background: var(--st-surface-2); border-left-color: var(--st-warn); }

  .mp-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }

  .mp-card {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 10px 12px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius-lg);
    font-size: 0.74rem;
    color: var(--st-text-2);
  }

  .mp-num { font-family: var(--st-display); font-size: 1.35rem; font-weight: 600; color: var(--st-text); font-variant-numeric: tabular-nums; }

  .mp-panel {
    padding: 12px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius-lg);
    transition: opacity 0.12s;
  }

  .busy { opacity: 0.6; }
  .mp-panel h2 { margin: 0 0 8px; font-size: 0.85rem; font-weight: 600; color: var(--st-text); }

  .mp-tables { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 12px; }

  .mp-table { width: 100%; border-collapse: collapse; font-size: 0.78rem; }

  .mp-table th {
    padding: 5px 6px;
    border-bottom: 1px solid var(--st-hair-strong);
    color: var(--st-text-2);
    font-size: 0.64rem;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-align: left;
    text-transform: uppercase;
  }

  .mp-table td { padding: 5px 6px; border-bottom: 1px solid var(--st-hair); color: var(--st-text); }
  .mp-table tr:last-child td { border-bottom: none; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .mp-table th.num { text-align: right; }
  .mp-code { margin-left: 4px; color: var(--st-text-2); font-family: var(--st-mono); font-size: 0.66rem; }

  .mp-more { margin-top: 6px; padding: 0; background: none; border: none; color: var(--st-interactive, var(--st-accent)); font-size: 0.74rem; cursor: pointer; text-decoration: underline; }
  .mp-muted { margin: 0; font-size: 0.76rem; color: var(--st-text-2); }
  .mp-credit { margin: 0; font-size: 0.68rem; color: var(--st-text-2); }
  .mp-credit a { color: inherit; }
</style>
