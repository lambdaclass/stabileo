<script lang="ts">
  import { onMount } from 'svelte';
  import { adminAuth } from './admin-auth.svelte';
  import { adminRoute, PAGE_PATHS } from './admin-route.svelte';
  import { auditSentence } from './audit-text';
  import { adminErrorText } from './error-text';
  import { panelDefinition } from './active-definition.svelte';
  import { definitionCopy, definitionRule } from './definition-copy';
  import { activeHistory, activeNow } from './overview-active.svelte';
  import ActiveCriterionPanel from './ActiveCriterionPanel.svelte';
  import OverviewGrowthPanel, { type GrowthPoint } from './OverviewGrowthPanel.svelte';
  import { countryName, formatDateTime } from './format';
  import { overviewCopy, fmtOverview } from './overview-copy';
  import {
    adminApi,
    type AdminAccount,
    type AdminFeedback,
    type AuditEntry,
    type AutoresearchOverview,
    type AutoresearchRun,
    type InsightsSummary,
    type UserMap,
  } from '../lib/api/admin';
  import { i18n } from '../lib/i18n';

  const copy = $derived(overviewCopy(i18n.locale));

  let loading = $state(false);
  let error = $state<unknown>(null);
  let summary30 = $state<InsightsSummary | null>(null);
  let summaryAll = $state<InsightsSummary | null>(null);
  let userMap = $state<UserMap | null>(null);
  let arOverview = $state<AutoresearchOverview | null>(null);
  let activeArRuns = $state<AutoresearchRun[]>([]);
  let recentUsers = $state<AdminAccount[]>([]);
  let unreadFeedback = $state<AdminFeedback[]>([]);
  let recentAudit = $state<AuditEntry[]>([]);

  let loadSeq = 0;

  async function loadAll() {
    const seq = ++loadSeq;
    void panelDefinition.load();
    void activeNow.load();
    void activeHistory.load();
    loading = true;
    error = null;
    try {
      const results = await Promise.allSettled([
        adminAuth.call(() => adminApi.insightsSummary({ days: 30 })),
        adminAuth.call(() => adminApi.insightsSummary({ period: 'all' })),
        adminAuth.call(() => adminApi.userMap({})),
        adminAuth.call(() => adminApi.getAutoresearch()),
        adminAuth.call(() => adminApi.listAutoresearchRuns({ status: 'running', limit: 5, offset: 0 })),
        adminAuth.call(() => adminApi.listAutoresearchRuns({ status: 'queued', limit: 5, offset: 0 })),
        adminAuth.call(() => adminApi.listUsers({ limit: 6, sort_by: 'inserted_at', sort_dir: 'desc' })),
        adminAuth.call(() => adminApi.listFeedback({ status: 'new', limit: 4 })),
        adminAuth.call(() => adminApi.listAuditLog({ limit: 5 })),
      ]);
      if (seq !== loadSeq) return;
      if (results[0].status === 'fulfilled') summary30 = results[0].value;
      else error = results[0].reason;
      if (results[1].status === 'fulfilled') summaryAll = results[1].value;
      if (results[2].status === 'fulfilled') userMap = results[2].value;
      if (results[3].status === 'fulfilled') arOverview = results[3].value;
      const running = results[4].status === 'fulfilled' ? results[4].value.data : [];
      const queued = results[5].status === 'fulfilled' ? results[5].value.data : [];
      activeArRuns = [...running, ...queued].slice(0, 5);
      if (results[6].status === 'fulfilled') recentUsers = results[6].value.data;
      if (results[7].status === 'fulfilled') unreadFeedback = results[7].value.data;
      if (results[8].status === 'fulfilled') recentAudit = results[8].value.data;
    } finally {
      if (seq === loadSeq) loading = false;
    }
  }

  onMount(() => {
    void loadAll();
  });

  const formatNum = (n: number) => new Intl.NumberFormat(i18n.locale).format(n);
  const fmtUsd = (n: number) => (n < 0.01 && n > 0 ? n.toFixed(4) : n.toFixed(2));

  const signupPoints = $derived.by((): GrowthPoint[] => {
    const daily = summaryAll?.accounts.sign_ups ?? summary30?.accounts.sign_ups ?? [];
    if (daily.length === 0) return [];
    const sorted = [...daily].sort((a, b) => a.day.localeCompare(b.day));
    const totalNow = summary30?.accounts.total ?? summaryAll?.accounts.total ?? 0;
    const sumCounts = sorted.reduce((acc, d) => acc + d.count, 0);
    let running = Math.max(0, totalNow - sumCounts);
    return sorted.map((d) => {
      running += d.count;
      return { date: d.day.slice(0, 10), total: running, delta: d.count };
    });
  });

  const totalUsers = $derived(summary30?.accounts.total ?? 0);
  const new30d = $derived(summary30?.accounts.new ?? 0);
  const definition = $derived(definitionCopy(i18n.locale));
  const activePct = $derived(activeNow.count !== null && activeNow.accounts > 0 ? `${Math.round((activeNow.count / activeNow.accounts) * 100)}%` : '—');
  const activeChange = $derived(
    activeNow.count === null || activeNow.monthAgo === null
      ? '—'
      : new Intl.NumberFormat(i18n.locale, { signDisplay: 'exceptZero' }).format(activeNow.count - activeNow.monthAgo),
  );
  const countryCount = $derived(userMap?.countries.length ?? 0);
  const locatedCount = $derived(userMap?.located ?? 0);
  const unreadCount = $derived(summary30?.feedback.new ?? unreadFeedback.length);
  const onlineWorkers = $derived((arOverview?.workers ?? []).filter((w) => w.status === 'online').length);
  const arDaily = $derived(arOverview?.daily_series ?? []);
  const arMaxUsd = $derived(Math.max(0.1, ...arDaily.map((d) => d.usd)));
</script>

<section class="ins ov" aria-labelledby="ov-title" data-testid="admin-overview">
  <div class="ov-head">
    <div>
      <h1 id="ov-title" class="ins-h1">{copy.title}</h1>
      <p class="ins-muted">{copy.lede}</p>
    </div>
    <button type="button" class="ins-btn" onclick={loadAll} disabled={loading} data-testid="overview-refresh">
      {copy.refresh}
    </button>
  </div>

  {#if error}
    <div class="ins-banner" role="alert">{adminErrorText(error)}</div>
  {/if}

  <div class="ov-kpis">
    <button type="button" class="ov-kpi" onclick={() => adminRoute.navigate('users')} data-testid="overview-kpi-users">
      <span class="ov-kpi-label">{copy.kpiUsers}</span>
      <span class="ov-kpi-value">{summary30 ? formatNum(totalUsers) : '—'}</span>
      <span class="ov-kpi-sub is-ok">{fmtOverview(copy.kpiUsersSub, { n: formatNum(new30d) })}</span>
    </button>

    <button
      type="button"
      class="ov-kpi"
      class:is-preview={panelDefinition.changed}
      class:is-busy={activeNow.loading}
      onclick={() => adminRoute.navigate('metrics')}
      title={definitionRule(panelDefinition.value)}
      data-testid="overview-kpi-active"
    >
      <span class="ov-kpi-label">
        {copy.kpiActive}
        {#if panelDefinition.changed}<span class="ov-pill is-preview" data-testid="overview-kpi-active-preview">{definition.preview}</span>{/if}
      </span>
      <span class="ov-kpi-value" data-testid="overview-active-count">{activeNow.count === null ? '—' : formatNum(activeNow.count)}</span>
      <span class="ov-kpi-sub">{fmtOverview(copy.kpiActiveSub, { pct: activePct, change: activeChange })}</span>
    </button>

    <button type="button" class="ov-kpi" onclick={() => adminRoute.navigate('map')} data-testid="overview-kpi-reach">
      <span class="ov-kpi-label">{copy.kpiReach}</span>
      <span class="ov-kpi-value">{userMap ? formatNum(countryCount) : '—'}</span>
      <span class="ov-kpi-sub">{fmtOverview(copy.kpiReachSub, { countries: formatNum(countryCount), located: formatNum(locatedCount) })}</span>
    </button>

    <button
      type="button"
      class="ov-kpi"
      class:is-alert={unreadCount > 0}
      onclick={() => adminRoute.navigate('feedback')}
      data-testid="overview-kpi-feedback"
    >
      <span class="ov-kpi-label">{copy.kpiFeedback}</span>
      <span class="ov-kpi-value">{formatNum(unreadCount)}</span>
      <span class="ov-kpi-sub">{unreadCount > 0 ? copy.kpiFeedbackOpen : copy.kpiFeedbackAllClear}</span>
    </button>

    <button type="button" class="ov-kpi" onclick={() => adminRoute.navigate('autoresearch')} data-testid="overview-kpi-autoresearch">
      <span class="ov-kpi-label">
        {copy.kpiAutoresearch}
        {#if arOverview}
          <span class="ov-pill" class:is-on={arOverview.config.enabled}>
            {arOverview.config.enabled ? copy.statusOn : copy.statusOff}
          </span>
        {/if}
      </span>
      <span class="ov-kpi-value">
        {arOverview ? `${arOverview.summary.proved_count}` : '—'}
      </span>
      <span class="ov-kpi-sub">
        {#if arOverview}
          {fmtOverview(copy.kpiAutoresearchSub, {
            running: arOverview.summary.running_count,
            queued: arOverview.summary.queued_count,
            proved: arOverview.summary.proved_count,
          })}
        {:else}
          —
        {/if}
      </span>
    </button>
  </div>

  <ActiveCriterionPanel />

  <div class="ov-main-grid">
    <OverviewGrowthPanel signups={signupPoints} />

    <div class="ins-panel ov-queue-panel" data-testid="overview-queue-panel">
      <div class="ov-panel-head">
        <h2>{copy.queuePulseTitle}</h2>
        <button type="button" class="ov-link-btn" onclick={() => adminRoute.navigate('autoresearch')}>
          {copy.queuePulseOpen}
        </button>
      </div>

      {#if arOverview}
        <div class="ov-ar-meta">
          <span class="ins-tag" class:ok={onlineWorkers > 0}>
            {fmtOverview(copy.queuePulseOnline, { n: onlineWorkers })}
          </span>
          <span class="ins-mono">
            {fmtOverview(copy.queuePulseSpend, {
              today: fmtUsd(arOverview.summary.usd_today),
              cap: fmtUsd(arOverview.config.max_usd_per_day),
            })}
          </span>
        </div>

        {#if arDaily.length > 0}
          <svg class="ov-bars-svg" viewBox="0 0 280 68" role="img" aria-label={copy.queuePulseTitle}>
            {#each arDaily as pt, i (pt.date)}
              {@const h = Math.max(2, (pt.usd / arMaxUsd) * 54)}
              <rect x={i * 20 + 2} y={62 - h} width="14" height={h} rx="2" class:has-proof={pt.proved > 0}>
                <title>{pt.date}: ${fmtUsd(pt.usd)} · {pt.proved} proved · {pt.attempts} attempts</title>
              </rect>
            {/each}
          </svg>
        {/if}
      {/if}

      {#if activeArRuns.length > 0}
        <ul class="ov-list">
          {#each activeArRuns as run (run.id)}
            <li class="ov-list-row">
              <span class="ins-tag" class:ok={run.status === 'running'} class:accent={run.status === 'queued'}>
                {run.status}
              </span>
              <span class="ov-list-primary">{run.problem} · {run.preset}</span>
              <span class="ins-mono">P{run.priority ?? 0}</span>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="ins-muted">{copy.queuePulseEmpty}</p>
      {/if}
    </div>
  </div>

  <div class="ov-ops-grid">
    <div class="ins-panel">
      <div class="ov-panel-head">
        <h2>{copy.recentSignupsTitle}</h2>
        <button type="button" class="ov-link-btn" onclick={() => adminRoute.navigate('users')}>{copy.recentSignupsAll}</button>
      </div>
      {#if recentUsers.length === 0}
        <p class="ins-muted">{copy.recentSignupsEmpty}</p>
      {:else}
        <ul class="ov-list">
          {#each recentUsers as u (u.id)}
            <li>
              <button
                type="button"
                class="ov-row-btn"
                onclick={() => adminRoute.open(`${PAGE_PATHS.users}?q=${encodeURIComponent(u.email)}`)}
              >
                <span class="ov-list-primary">{u.name || u.email}</span>
                <span class="ov-list-meta">
                  {u.signup_place?.country ? countryName(u.signup_place.country) : (u.country ? countryName(u.country) : '')}
                  {#if u.institution?.name} · {u.institution.name}{/if}
                </span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </div>

    <div class="ins-panel">
      <div class="ov-panel-head">
        <h2>{copy.unreadFeedbackTitle}</h2>
        <button type="button" class="ov-link-btn" onclick={() => adminRoute.navigate('feedback')}>{copy.unreadFeedbackAll}</button>
      </div>
      {#if unreadFeedback.length === 0}
        <p class="ins-muted">{copy.unreadFeedbackEmpty}</p>
      {:else}
        <ul class="ov-list">
          {#each unreadFeedback as fb (fb.id)}
            <li class="ov-fb-row">
              <span class="ins-tag accent">{fb.kind}</span>
              <span class="ov-fb-msg">{fb.message}</span>
            </li>
          {/each}
        </ul>
      {/if}
    </div>

    <div class="ins-panel">
      <div class="ov-panel-head">
        <h2>{copy.recentAuditTitle}</h2>
        <button type="button" class="ov-link-btn" onclick={() => adminRoute.navigate('audit')}>{copy.recentAuditAll}</button>
      </div>
      {#if recentAudit.length === 0}
        <p class="ins-muted">{copy.recentAuditEmpty}</p>
      {:else}
        <ul class="ov-list">
          {#each recentAudit as ev (ev.id)}
            <li class="ov-audit-row">
              <span class="ov-list-primary">{auditSentence(ev)}</span>
              <span class="ov-list-meta">{ev.admin?.email ?? '—'} · {formatDateTime(ev.inserted_at)}</span>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  </div>
</section>

<style>
  .ov { gap: 16px; }
  .ov-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }
  .ov-kpis {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
    gap: 10px;
  }
  .ov-kpi {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 5px;
    padding: 14px 16px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius-lg);
    text-align: left;
    cursor: pointer;
    transition: border-color 120ms ease, background-color 120ms ease;
  }
  .ov-kpi:hover { border-color: var(--st-accent); background: var(--st-surface-2); }
  .ov-kpi.is-alert { border-color: color-mix(in srgb, var(--st-accent) 60%, var(--st-hair)); }
  .ov-kpi-label {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.76rem;
    color: var(--st-text-2);
    font-weight: 500;
  }
  .ov-kpi-value {
    font-family: var(--st-display);
    font-size: 1.65rem;
    font-weight: 700;
    color: var(--st-text);
    font-variant-numeric: tabular-nums;
    line-height: 1.1;
  }
  .ov-kpi-sub { font-size: 0.76rem; color: var(--st-text-2); }
  .ov-kpi-sub.is-ok { color: var(--st-ok); font-weight: 500; }
  .ov-pill {
    padding: 1px 6px;
    border-radius: 999px;
    font-size: 0.68rem;
    font-weight: 600;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    color: var(--st-text-2);
  }
  .ov-kpi.is-preview { border-color: color-mix(in srgb, var(--st-warn, #e0a030) 60%, var(--st-hair)); }
  .ov-kpi.is-busy .ov-kpi-value { opacity: 0.5; }
  .ov-pill.is-preview { border-color: color-mix(in srgb, var(--st-warn, #e0a030) 60%, transparent); color: var(--st-warn, #e0a030); }
  .ov-pill.is-on {
    border-color: color-mix(in srgb, var(--st-ok) 60%, transparent);
    color: var(--st-ok);
  }

  .ov-main-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
    gap: 12px;
  }
  .ov-panel-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 10px;
    flex-wrap: wrap;
  }
  .ov-panel-head h2 { margin: 0; font-size: 0.88rem; font-weight: 600; color: var(--st-text); }
  .ov-link-btn {
    background: none;
    border: none;
    padding: 0;
    color: var(--st-accent);
    font-size: 0.78rem;
    cursor: pointer;
  }
  .ov-link-btn:hover { text-decoration: underline; }

  .ov-ar-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
    flex-wrap: wrap;
  }
  .ov-bars-svg { width: 100%; height: 68px; display: block; margin-bottom: 10px; }
  .ov-bars-svg rect { fill: color-mix(in srgb, var(--st-accent) 45%, var(--st-surface-3)); }
  .ov-bars-svg rect.has-proof { fill: var(--st-ok); }

  .ov-ops-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
    gap: 12px;
  }
  .ov-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .ov-list-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-radius: var(--st-radius);
    background: var(--st-surface-2);
    font-size: 0.78rem;
  }
  .ov-row-btn {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 7px 8px;
    border: 1px solid transparent;
    border-radius: var(--st-radius);
    background: var(--st-surface-2);
    text-align: left;
    cursor: pointer;
  }
  .ov-row-btn:hover { border-color: var(--st-accent); }
  .ov-list-primary {
    font-size: 0.8rem;
    color: var(--st-text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    flex: 1;
    min-width: 0;
  }
  .ov-list-meta { font-size: 0.75rem; color: var(--st-text-2); }
  .ov-fb-row {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 7px 8px;
    border-radius: var(--st-radius);
    background: var(--st-surface-2);
  }
  .ov-fb-msg {
    font-size: 0.78rem;
    color: var(--st-text);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .ov-audit-row {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px 8px;
    border-radius: var(--st-radius);
    background: var(--st-surface-2);
  }

  @media (max-width: 960px) {
    .ov-main-grid { grid-template-columns: 1fr; }
  }
</style>
