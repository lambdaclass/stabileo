<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { adminUsers } from './admin-users.svelte';
  import { adminErrorText } from './error-text';
  import { formatAgo, formatDateTime, placeLabel, placeShort } from './format';
  import { CATEGORIES, CHANNELS, PAGE_SIZE, pageCount, parseQuery, toSearch, toggleSort, type ListQuery } from './list-query';
  import ActivityFilter from './ActivityFilter.svelte';
  import ActiveDefinitionEditor from './ActiveDefinitionEditor.svelte';
  import { activeDefinition } from './active-definition.svelte';
  import { mapSearch } from './map-query';
  import { adminInstitutions } from './admin-institutions.svelte';
  import InstitutionPicker from './InstitutionPicker.svelte';
  import { PAGE_PATHS, adminRoute } from './admin-route.svelte';
  import { channelLabel } from './ads/ads-format';
  import type { SortBy, StatusFilter } from '../lib/api/admin';
  import { i18n, t, tp } from '../lib/i18n';
  import UserDrawer from './UserDrawer.svelte';
  import ChampionsPanel from './ChampionsPanel.svelte';
  import { downloadCsv } from './csv';
  import { opsCopy } from './admin-ops-copy';

  const SEARCH_DEBOUNCE_MS = 300;

  const initial = parseQuery(location.search);
  let query = $state<ListQuery>(initial);
  let searchInput = $state(initial.search);
  let debounce: ReturnType<typeof setTimeout> | undefined;

  const listKey = $derived(JSON.stringify([query.search, query.status, query.channel, query.activeWithin, query.inactiveFor, query.institution, query.category, activeDefinition.params, query.sortBy, query.sortDir, query.page]));
  const mapHref = $derived(`${PAGE_PATHS.map}${mapSearch({ ...query, basis: 'last' })}`);
  const userId = $derived(query.user);
  const pages = $derived(pageCount(adminUsers.total));
  const from = $derived(adminUsers.total === 0 ? 0 : (query.page - 1) * PAGE_SIZE + 1);
  const to = $derived(Math.min(query.page * PAGE_SIZE, adminUsers.total));
  const copy = $derived(opsCopy(i18n.locale));

  function exportUsersCsv() {
    const rows = adminUsers.rows.map((u) => [
      u.name ?? '',
      u.email,
      u.is_active ? 'active' : 'disabled',
      u.category ?? '',
      u.institution?.name ?? '',
      u.signup_place?.country ?? u.country ?? '',
      u.project_count ?? 0,
      u.signup_source?.channel ?? '',
      u.inserted_at,
      u.last_active_at ?? '',
    ]);
    downloadCsv(
      `stabileo-users-p${query.page}.csv`,
      ['name', 'email', 'status', 'category', 'institution', 'country', 'projects', 'channel', 'created_at', 'last_active_at'],
      rows,
    );
  }

  const columns: { key: SortBy | null; label: string; numeric?: boolean }[] = [
    { key: 'name', label: 'admin.col.name' },
    { key: 'email', label: 'admin.col.email' },
    { key: null, label: 'admin.col.status' },
    { key: null, label: 'admin.life.category' },
    { key: 'last_active_at', label: 'admin.col.lastActive' },
    { key: null, label: 'admin.col.place' },
    { key: null, label: 'admin.col.institution' },
    { key: 'inserted_at', label: 'admin.col.created' },
    { key: null, label: 'admin.col.projects', numeric: true },
    { key: null, label: 'admin.col.origin' },
  ];

  function openMap(e: MouseEvent) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    adminRoute.open(mapHref);
  }

  function setQuery(next: ListQuery, replace = false) {
    query = next;
    const url = `${location.pathname}${toSearch(next)}${location.hash}`;
    if (replace) history.replaceState(history.state, '', url);
    else history.pushState(history.state, '', url);
  }

  function onSearchInput() {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      if (searchInput.trim() !== query.search.trim()) setQuery({ ...query, search: searchInput, page: 1 }, true);
    }, SEARCH_DEBOUNCE_MS);
  }

  function setStatus(status: StatusFilter) {
    setQuery({ ...query, status, page: 1 });
  }

  function sortBy(column: SortBy) {
    setQuery(toggleSort(query, column));
  }

  function goTo(page: number) {
    setQuery({ ...query, page: Math.min(Math.max(1, page), pages) });
  }

  function openUser(id: string) {
    setQuery({ ...query, user: id });
  }

  function closeUser() {
    setQuery({ ...query, user: null });
  }

  function reload() {
    void adminUsers.load(query);
  }

  function ariaSort(key: SortBy | null): 'ascending' | 'descending' | undefined {
    if (!key || query.sortBy !== key) return undefined;
    return query.sortDir === 'asc' ? 'ascending' : 'descending';
  }

  $effect(() => {
    void listKey;
    untrack(() => adminUsers.load(query));
  });

  $effect(() => {
    const id = userId;
    untrack(() => (id ? adminUsers.open(id) : adminUsers.close()));
  });

  $effect(() => {
    if (!adminUsers.loading && !adminUsers.listError && adminUsers.total > 0 && query.page > pages) {
      untrack(() => setQuery({ ...query, page: pages }, true));
    }
  });

  onMount(() => {
    void adminInstitutions.refreshOptions();
    const onPop = () => {
      query = parseQuery(location.search);
      searchInput = query.search;
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      clearTimeout(debounce);
    };
  });
</script>

<section class="adm-users" aria-labelledby="adm-users-title">
  <div class="adm-users-head">
    <h1 id="adm-users-title" class="adm-h1">{t('admin.users.title')}</h1>
    <span class="adm-count" data-testid="admin-users-total">{tp('admin.users.total', { count: adminUsers.total })}</span>
  </div>
  <p class="adm-users-lede">{t('admin.users.what')}</p>

  <div class="adm-toolbar">
    <input
      type="search"
      class="adm-search"
      placeholder={t('admin.users.search')}
      aria-label={t('admin.users.search')}
      bind:value={searchInput}
      oninput={onSearchInput}
      data-testid="admin-users-search"
    />
    <div class="adm-seg" role="radiogroup" aria-label={t('admin.users.status')}>
      {#each ['all', 'active', 'disabled'] as const as status (status)}
        <button
          type="button"
          role="radio"
          class="adm-seg-btn"
          class:on={query.status === status}
          aria-checked={query.status === status}
          onclick={() => setStatus(status)}
          data-testid={`admin-users-status-${status}`}
        >{t(`admin.status.${status}`)}</button>
      {/each}
    </div>
    <label class="adm-channel">
      <span>{t('admin.col.origin')}</span>
      <select value={query.channel} onchange={(e) => setQuery({ ...query, channel: e.currentTarget.value, page: 1 })} data-testid="admin-users-channel">
        {#each CHANNELS as c (c)}<option value={c}>{c === 'all' ? t('admin.ads.channel.all') : channelLabel(c)}</option>{/each}
      </select>
    </label>
    <div class="adm-channel">
      <span>{t('admin.col.institution')}</span>
      <InstitutionPicker
        options={adminInstitutions.options}
        extras={[{ value: '', label: t('admin.ads.channel.all') }, { value: 'none', label: t('admin.users.noInstitution') }]}
        value={query.institution ?? ''}
        onchange={(v) => setQuery({ ...query, institution: v || null, page: 1 })}
        label={t('admin.col.institution')}
        testid="admin-users-institution"
      />
    </div>
    <label class="adm-channel">
      <span>{t('admin.life.category')}</span>
      <select value={query.category} onchange={(e) => setQuery({ ...query, category: e.currentTarget.value, page: 1 })} data-testid="admin-users-category">
        {#each CATEGORIES as c (c)}<option value={c}>{c === 'all' ? t('admin.ads.channel.all') : t(`admin.life.cat.${c}`)}</option>{/each}
      </select>
    </label>
    {#if query.category !== 'all'}<ActiveDefinitionEditor />{/if}
    <ActivityFilter
      value={{ activeWithin: query.activeWithin, inactiveFor: query.inactiveFor }}
      onchange={(a) => setQuery({ ...query, ...a, page: 1 })}
    />
    <a class="adm-btn adm-map-link" href={mapHref} onclick={openMap} data-testid="admin-users-map">{t('admin.users.seeMap')}</a>
    <button
      type="button"
      class="adm-btn"
      disabled={adminUsers.rows.length === 0}
      onclick={exportUsersCsv}
      data-testid="admin-users-export-csv"
    >{copy.exportUsersCsv}</button>
  </div>

  <ChampionsPanel onSelectUser={openUser} />

  {#if adminUsers.listError}
    <div class="adm-banner" role="alert" data-testid="admin-users-error">
      <span>{adminErrorText(adminUsers.listError)}</span>
      <button type="button" class="adm-btn" onclick={reload}>{t('admin.users.retry')}</button>
    </div>
  {/if}

  <div class="adm-table-wrap" class:busy={adminUsers.loading}>
    <table class="adm-table" data-testid="admin-users-table">
      <thead>
        <tr>
          {#each columns as col (col.label)}
            <th scope="col" class:num={col.numeric} aria-sort={ariaSort(col.key)}>
              {#if col.key}
                {@const key = col.key}
                <button
                  type="button"
                  class="adm-sort"
                  class:on={query.sortBy === key}
                  onclick={() => sortBy(key)}
                  data-testid={`admin-sort-${key}`}
                >
                  {t(col.label)}
                  <span class="adm-sort-arrow" aria-hidden="true">
                    {query.sortBy === key ? (query.sortDir === 'asc' ? '▲' : '▼') : '↕'}
                  </span>
                </button>
              {:else}
                {t(col.label)}
              {/if}
            </th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each adminUsers.rows as user (user.id)}
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
          <tr class:sel={user.id === query.user} onclick={() => openUser(user.id)} data-testid="admin-user-row">
            <td>
              <span class="adm-who">
                {#if user.picture_url}
                  <img class="adm-avatar" src={user.picture_url} alt="" referrerpolicy="no-referrer" loading="lazy" />
                {:else}
                  <span class="adm-avatar adm-avatar-empty" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span>
                {/if}
                <button
                  type="button"
                  class="adm-name"
                  onclick={(e) => { e.stopPropagation(); openUser(user.id); }}
                >{user.name}</button>
              </span>
              {#if user.is_admin}<span class="adm-admin-tag">{t('admin.isAdmin')}</span>{/if}
            </td>
            <td class="adm-email">{user.email}</td>
            <td>
              <span class="adm-badge" class:off={!user.is_active} data-testid="admin-user-status">
                {user.is_active ? t('admin.status.active') : t('admin.status.disabled')}
              </span>
            </td>
            <td data-testid="admin-user-category">
              {#if user.category}<span class={`adm-cat adm-cat-${user.category}`}>{t(`admin.life.cat.${user.category}`)}</span>{:else}<span class="adm-muted">—</span>{/if}
            </td>
            <td class="adm-date" title={formatDateTime(user.last_active_at ?? null)} data-testid="admin-user-last-active">{formatAgo(user.last_active_at)}</td>
            <td class="adm-place" title={placeLabel(user.last_place ?? user.signup_place)} data-testid="admin-user-place">{placeShort(user.last_place ?? user.signup_place)}</td>
            <td class="adm-place" data-testid="admin-user-institution">
              {#if user.institution}<span title={user.institution.source === 'manual' ? t('admin.detail.institutionManual') : t('admin.detail.institutionDomain')}>{user.institution.name}</span>{:else}<span class="adm-muted">—</span>{/if}
            </td>
            <td class="adm-date">{formatDateTime(user.inserted_at)}</td>
            <td class="num" data-testid="admin-user-projects">{user.project_count ?? 0}</td>
            <td data-testid="admin-user-origin">
              {#if user.signup_source}
                {channelLabel(user.signup_source.channel)}{#if user.signup_source.paid}<span class="adm-badge">{t('admin.users.paid')}</span>{/if}
              {:else}<span class="adm-muted">—</span>{/if}
            </td>
          </tr>
        {:else}
          <tr>
            <td class="adm-empty" colspan={columns.length}>
              {adminUsers.loading ? t('admin.users.loading') : t('admin.users.empty')}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  <nav class="adm-pager" aria-label={t('admin.users.pagination')}>
    <span class="adm-range" data-testid="admin-users-range">
      {tp('admin.users.range', { from, to, total: adminUsers.total })}
    </span>
    <div class="adm-pager-btns">
      <button type="button" class="adm-btn" disabled={query.page <= 1} onclick={() => goTo(query.page - 1)} data-testid="admin-page-prev">
        {t('admin.users.prev')}
      </button>
      <span class="adm-page">{tp('admin.users.page', { page: query.page, pages })}</span>
      <button type="button" class="adm-btn" disabled={query.page >= pages} onclick={() => goTo(query.page + 1)} data-testid="admin-page-next">
        {t('admin.users.next')}
      </button>
    </div>
  </nav>
</section>

{#if query.user}
  <UserDrawer onclose={closeUser} />
{/if}

<style>
  .adm-users-lede { margin: 0 0 12px; font-size: 0.8rem; line-height: 1.5; color: var(--st-text-2); max-width: 90ch; }
  .adm-users { display: flex; flex-direction: column; gap: 12px; }

  .adm-users-head { display: flex; align-items: baseline; gap: 10px; }
  .adm-h1 { margin: 0; font-family: var(--st-display); font-size: 1.25rem; font-weight: 600; color: var(--st-text); }
  .adm-count { font-size: 0.78rem; color: var(--st-text-2); }

  .adm-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }

  .adm-search {
    flex: 1 1 260px;
    min-width: 0;
    padding: 7px 10px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text);
    font-size: 0.82rem;
  }

  .adm-search:focus { outline: none; border-color: var(--st-accent); }

  .adm-seg {
    display: inline-flex;
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    overflow: hidden;
  }

  .adm-seg-btn {
    padding: 6px 12px;
    background: var(--st-surface-2);
    border: none;
    border-right: 1px solid var(--st-hair);
    color: var(--st-text-2);
    font-size: 0.76rem;
    font-weight: 600;
    cursor: pointer;
  }

  .adm-seg-btn:last-child { border-right: none; }
  .adm-seg-btn:hover { background: var(--st-surface-3); color: var(--st-text); }
  .adm-seg-btn.on { background: var(--st-selected-bg); color: var(--st-text); box-shadow: inset 0 -2px 0 var(--st-accent); }

  .adm-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 10px;
    background: var(--st-danger-bg);
    border-left: 2px solid var(--st-danger);
    font-size: 0.8rem;
    color: var(--st-text);
  }

  .adm-table-wrap {
    overflow-x: auto;
    background: var(--st-surface);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius-lg);
    transition: opacity 0.12s;
  }

  .adm-table-wrap.busy { opacity: 0.6; }

  .adm-table { width: 100%; border-collapse: collapse; font-size: 0.8rem; }

  .adm-table th {
    position: sticky;
    top: 0;
    padding: 8px 10px;
    background: var(--st-surface-2);
    border-bottom: 1px solid var(--st-hair-strong);
    color: var(--st-text-2);
    font-size: 0.66rem;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-align: left;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .adm-table td {
    padding: 8px 10px;
    border-bottom: 1px solid var(--st-hair);
    color: var(--st-text);
    vertical-align: middle;
  }

  .adm-table tbody tr:last-child td { border-bottom: none; }
  .adm-table tbody tr[data-testid] { cursor: pointer; }
  .adm-table tbody tr[data-testid]:hover td { background: var(--st-surface-2); }
  .adm-table tbody tr.sel td { background: var(--st-selected-bg); }

  .num { text-align: right; font-family: var(--st-mono); }
  .adm-table th.num { text-align: right; }

  .adm-sort {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 0;
    background: none;
    border: none;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    text-transform: inherit;
    cursor: pointer;
  }

  .adm-sort:hover, .adm-sort.on { color: var(--st-text); }
  .adm-sort-arrow { font-size: 0.6rem; opacity: 0.7; }

  .adm-name {
    padding: 0;
    background: none;
    border: none;
    color: var(--st-text);
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }

  .adm-name:hover { color: var(--st-accent); }

  .adm-admin-tag {
    margin-left: 6px;
    padding: 0 5px;
    border: 1px solid var(--st-hair-strong);
    border-radius: 999px;
    font-size: 0.6rem;
    font-weight: 600;
    text-transform: uppercase;
    color: var(--st-text-2);
  }

  .adm-email { color: var(--st-text-2); word-break: break-all; }
  .adm-place { color: var(--st-text-2); white-space: nowrap; max-width: 16ch; overflow: hidden; text-overflow: ellipsis; }
  .adm-who { display: inline-flex; align-items: center; gap: 8px; }

  .adm-avatar {
    flex-shrink: 0;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    object-fit: cover;
  }

  .adm-avatar-empty {
    display: inline-grid;
    place-items: center;
    background: var(--st-surface-3);
    color: var(--st-text-2);
    font-size: 0.66rem;
    font-weight: 700;
  }

  .adm-map-link { margin-left: auto; text-decoration: none; }

  .adm-cat { display: inline-flex; align-items: center; gap: 5px; font-size: 0.72rem; white-space: nowrap; }
  .adm-cat::before { content: ''; width: 7px; height: 7px; border-radius: 2px; background: color-mix(in srgb, var(--st-text-2) 35%, transparent); }
  .adm-cat-new::before { background: #4c9be8; }
  .adm-cat-active::before { background: #3fa66b; }
  .adm-cat-occasional::before { background: #d9a441; }
  .adm-cat-dormant::before { background: color-mix(in srgb, var(--st-text-2) 75%, transparent); }
  .adm-cat-untracked::before { background: transparent; box-shadow: inset 0 0 0 1px var(--st-hair-strong); }
  .adm-channel { display: inline-flex; align-items: center; gap: 6px; font-size: 0.76rem; color: var(--st-text-2); }

  .adm-channel select {
    padding: 6px 8px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text);
    font-size: 0.78rem;
  }
  .adm-date { white-space: nowrap; color: var(--st-text-2); font-variant-numeric: tabular-nums; }

  .adm-badge {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, var(--st-ok) 55%, transparent);
    background: color-mix(in srgb, var(--st-ok) 14%, transparent);
    color: var(--st-ok);
    font-size: 0.68rem;
    font-weight: 600;
    white-space: nowrap;
  }

  .adm-badge.off {
    border-color: color-mix(in srgb, var(--st-danger) 55%, transparent);
    background: var(--st-danger-bg);
    color: var(--st-danger);
  }

  .adm-empty { padding: 28px 10px; text-align: center; color: var(--st-text-2); }

  .adm-pager {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 0.78rem;
    color: var(--st-text-2);
  }

  .adm-pager-btns { display: flex; align-items: center; gap: 8px; }
  .adm-range, .adm-page { font-variant-numeric: tabular-nums; }

  .adm-btn {
    padding: 5px 11px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    font-size: 0.76rem;
    cursor: pointer;
  }

  .adm-btn:hover:not(:disabled) { background: var(--st-surface-3); color: var(--st-text); }
  .adm-btn:disabled { opacity: 0.45; cursor: default; }
</style>
