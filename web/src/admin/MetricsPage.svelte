<script lang="ts">
  import { onMount } from 'svelte';
  import { acquisitionPeriod, adminMetrics, type MetricsPeriod } from './admin-insights.svelte';
  import { adminRoute } from './admin-route.svelte';
  import { adminErrorText } from './error-text';
  import { metricLabel } from './metric-labels';
  import { countryName } from './format';
  import { t, tp, i18n } from '../lib/i18n';
  import { adminApi, type Count, type Segment, type UsageBreakdown } from '../lib/api/admin';
  import { acquisition } from './admin-marketing.svelte';
  import { adminAuth } from './admin-auth.svelte';
  import AcquisitionPanel from './ads/AcquisitionPanel.svelte';
  import { adminSettings } from './admin-settings.svelte';
  import UsageOffNotice from './UsageOffNotice.svelte';
  import PeriodPicker from './PeriodPicker.svelte';
  import InstitutionPicker from './InstitutionPicker.svelte';

  const SEGMENTS: Segment[] = ['basic-2d', 'basic-3d', 'pro', 'edu'];
  const DAY_MS = 86_400_000;
  const WEEKLY_AFTER = 120;

  const USE_GROUPS: { key: string; panels: { kind: UsageBreakdown; help?: string }[] }[] = [
    { key: 'model', panels: [{ kind: 'tools' }, { kind: 'examples', help: 'admin.metrics.examplesHelp' }] },
    { key: 'results', panels: [{ kind: 'diagrams' }, { kind: 'solve_outcomes', help: 'admin.metrics.countsSolves' }, { kind: 'solve_dims', help: 'admin.metrics.countsSolves' }] },
    { key: 'analysis', panels: [{ kind: 'advanced' }, { kind: 'step_methods' }] },
    { key: 'output', panels: [{ kind: 'exports' }] },
    { key: 'context', panels: [{ kind: 'locales' }, { kind: 'versions' }] },
  ];

  let institutions = $state<{ id: string; name: string }[]>([]);

  onMount(() => {
    if (!adminSettings.settings) void adminSettings.load();
    void adminMetrics.load();
    void acquisition.load(acquisitionPeriod(adminMetrics.period));
    void adminAuth.call(() => adminApi.institutionOptions()).then((list) => (institutions = list)).catch(() => {});
  });

  function setPeriod(p: MetricsPeriod) {
    void adminMetrics.load({ period: p });
    void acquisition.load(acquisitionPeriod(p));
  }

  function setSegment(value: string) {
    void adminMetrics.load({ segment: (value || null) as Segment | null });
  }

  function setInstitution(value: string | null) {
    void adminMetrics.load({ institution: value || null });
  }

  const s = $derived(adminMetrics.summary);

  function dayOf(iso: string): string {
    return iso.slice(0, 10);
  }

  function lastDay(until: string): string {
    return adminMetrics.period.kind === 'range' ? adminMetrics.period.to : dayOf(new Date(Date.parse(until) - 1).toISOString());
  }

  const chart = $derived.by(() => {
    if (!s) return { buckets: [], weekly: false };
    const byDay = new Map(s.visitors.daily.map((d) => [d.day.slice(0, 10), d]));
    const first = s.since ? dayOf(s.since) : (s.visitors.daily[0]?.day.slice(0, 10) ?? dayOf(new Date().toISOString()));
    const last = s.until ? lastDay(s.until) : dayOf(new Date().toISOString());
    const start = Date.parse(`${first}T00:00:00Z`);
    const n = Math.max(1, Math.round((Date.parse(`${last}T00:00:00Z`) - start) / DAY_MS) + 1);
    const all = Array.from({ length: n }, (_, i) => {
      const day = new Date(start + i * DAY_MS).toISOString().slice(0, 10);
      const d = byDay.get(day);
      return { day, visits: d?.visits ?? 0, solving: d?.solving ?? 0 };
    });
    if (all.length <= WEEKLY_AFTER) return { buckets: all, weekly: false };
    const weeks: typeof all = [];
    for (let i = 0; i < all.length; i += 7) {
      const chunk = all.slice(i, i + 7);
      weeks.push({ day: chunk[0].day, visits: chunk.reduce((a, d) => a + d.visits, 0), solving: chunk.reduce((a, d) => a + d.solving, 0) });
    }
    return { buckets: weeks, weekly: true };
  });
  const days = $derived(chart.buckets);
  const weekly = $derived(chart.weekly);
  const peak = $derived(Math.max(1, ...days.map((d) => d.visits)));

  function pct(part: number, whole: number): string {
    return whole > 0 ? `${Math.round((part / whole) * 100)} %` : '—';
  }

  function shortDay(day: string): string {
    return new Date(`${day}T12:00:00Z`).toLocaleDateString(i18n.locale, { day: 'numeric', month: 'short', year: s && s.days > 330 ? '2-digit' : undefined });
  }

  function max(list: Count[]) {
    return Math.max(1, ...list.map((c) => c.count));
  }

  const scope = $derived.by(() => {
    if (!s) return '';
    const from = s.since ? shortDay(dayOf(s.since)) : t('admin.period.start');
    const to = shortDay(lastDay(s.until ?? new Date().toISOString()));
    return tp('admin.metrics.scope', { from, to, n: s.days });
  });
</script>

<section class="ins" aria-labelledby="ins-metrics-title" data-testid="admin-metrics">
  <div class="ins-head">
    <h1 id="ins-metrics-title" class="ins-h1">{t('admin.metrics.title')}</h1>
  </div>
  <p class="ins-lede">{t('admin.metrics.lede')}</p>

  <div class="ins-filters" data-testid="admin-metrics-filters">
    <PeriodPicker value={adminMetrics.period} onchange={setPeriod} />
    <div class="ins-selects">
      <label>
        <span>{t('admin.metrics.mode')}</span>
        <select value={adminMetrics.segment ?? ''} onchange={(e) => setSegment(e.currentTarget.value)} data-testid="admin-metrics-segment">
          <option value="">{t('admin.metrics.allModes')}</option>
          {#each SEGMENTS as seg (seg)}<option value={seg}>{metricLabel('modes', seg)}</option>{/each}
        </select>
      </label>
      <div class="ins-picker">
        <span>{t('admin.metrics.institution')}</span>
        <InstitutionPicker
          options={institutions}
          extras={[{ value: '', label: t('admin.metrics.allInstitutions') }]}
          value={adminMetrics.institution ?? ''}
          onchange={setInstitution}
          label={t('admin.metrics.institution')}
          testid="admin-metrics-institution"
        />
      </div>
    </div>
    {#if s}<p class="ins-scope" data-testid="admin-metrics-scope">{scope}</p>{/if}
  </div>

  <UsageOffNotice />

  {#if adminMetrics.error}
    <div class="ins-banner" role="alert">{adminErrorText(adminMetrics.error)}</div>
  {/if}

  {#if !s}
    {#if adminMetrics.loading}<p class="ins-muted">{t('admin.loading')}</p>{/if}
  {:else}
    <div class="ins-body" class:busy={adminMetrics.loading}>
      <div class="ins-section-head">
        <h2 class="ins-section">{t('admin.metrics.sec.visits')}</h2>
        <span class="ins-applies">{s.segment ? tp('admin.metrics.appliesMode', { mode: metricLabel('modes', s.segment) }) : t('admin.metrics.appliesPeriod')}</span>
      </div>
      <div class="ins-cards">
        {@render card(s.visitors.visits, t('admin.metrics.visits'), t('admin.metrics.visitsHelp'), 'metric-visits')}
        {@render card(s.visitors.visits_with_solve, t('admin.metrics.solving'), tp('admin.metrics.solvingHelp', { pct: pct(s.visitors.visits_with_solve, s.visitors.visits) }), 'metric-solving')}
        {@render card(s.visitors.solves, t('admin.metrics.solves'), t('admin.metrics.solvesHelp'), 'metric-solves')}
        {@render card(s.visitors.browsers, t('admin.metrics.browsers'), t('admin.metrics.browsersHelp'), 'metric-browsers')}
      </div>

      <div class="ins-panel">
        <h2>{weekly ? t('admin.metrics.weekly') : t('admin.metrics.daily')}</h2>
        <p class="ins-panel-help">{t('admin.metrics.dailyHelp')}</p>
        <div class="chart" data-testid="metric-chart">
          <span class="chart-peak">{peak}</span>
          <div class="chart-cols">
            {#each days as d (d.day)}
              <div class="chart-col" title={tp('admin.metrics.dayTip', { day: shortDay(d.day), visits: d.visits, solving: d.solving })}>
                <span class="bar all" style={`height:${(d.visits / peak) * 100}%`}></span>
                <span class="bar solve" style={`height:${(d.solving / peak) * 100}%`}></span>
              </div>
            {/each}
          </div>
        </div>
        <div class="ins-legend">
          <span><span class="sw all"></span>{t('admin.metrics.visits')}</span>
          <span><span class="sw solve"></span>{t('admin.metrics.solving')}</span>
          {#if days.length}<span class="range">{shortDay(days[0].day)} – {shortDay(days[days.length - 1].day)}</span>{/if}
        </div>
      </div>

      <div class="ins-section-head">
        <h2 class="ins-section">{t('admin.metrics.sec.use')}</h2>
        <span class="ins-applies">{s.segment ? tp('admin.metrics.appliesMode', { mode: metricLabel('modes', s.segment) }) : t('admin.metrics.appliesPeriod')}</span>
      </div>
      <p class="ins-lede">{t('admin.metrics.useHelp')}</p>

      <div class="ins-modes" data-testid="metric-modes">
        <h3>{t('admin.metrics.b.modes')}</h3>
        <p class="ins-panel-help">{t('admin.metrics.modesHelp')}</p>
        <div class="ins-mode-row">
          {#each s.usage.modes as m (m.label)}
            <button
              type="button"
              class="ins-mode"
              class:on={s.segment === m.label}
              disabled={m.label === 'basic'}
              onclick={() => setSegment(s.segment === m.label ? '' : m.label)}
              title={m.label === 'basic' ? t('admin.metrics.modeUnknownHelp') : t('admin.metrics.modeFilterHelp')}
            >
              <span class="ins-mode-n">{m.count}</span>
              <span>{metricLabel('modes', m.label)}</span>
            </button>
          {:else}
            <p class="ins-muted">{t('admin.metrics.noData')}</p>
          {/each}
        </div>
      </div>

      {#each USE_GROUPS as group (group.key)}
        <h3 class="ins-group">{t(`admin.metrics.group.${group.key}`)}</h3>
        <div class="ins-grid">
          {#each group.panels as p (p.kind)}
            {@render bars(p.kind, t(`admin.metrics.b.${p.kind}`), p.help ? t(p.help) : null, s.usage[p.kind] ?? [])}
          {/each}
        </div>
      {/each}

      <div class="ins-section-head">
        <h2 class="ins-section">{t('admin.metrics.sec.accounts')}</h2>
        <span class="ins-applies">{s.institution ? tp('admin.metrics.appliesInstitution', { name: s.institution.name ?? '—' }) : t('admin.metrics.appliesPeriod')}</span>
      </div>
      <div class="ins-cards">
        {@render card(s.accounts.total, t('admin.metrics.accounts'), t('admin.metrics.accountsHelp'), 'metric-accounts')}
        {@render card(s.accounts.new, t('admin.metrics.newAccounts'), t('admin.metrics.newInPeriodHelp'), 'metric-new-accounts')}
        {#if s.accounts.active_period !== undefined}{@render card(s.accounts.active_period, t('admin.metrics.activePeriod'), t('admin.metrics.activePeriodHelp'), 'metric-active-period')}{/if}
      </div>
      <p class="ins-sub">{t('admin.metrics.now')}</p>
      <div class="ins-cards">
        {#if s.accounts.active_1d !== undefined}{@render card(s.accounts.active_1d, t('admin.metrics.active1d'), t('admin.metrics.activeHelp'), 'metric-active-1d')}{/if}
        {@render card(s.accounts.active_7d, t('admin.metrics.active7d'), t('admin.metrics.active7dHelp'), 'metric-active')}
        {#if s.accounts.active_30d !== undefined}{@render card(s.accounts.active_30d, t('admin.metrics.active30d'), t('admin.metrics.activeHelp'), 'metric-active-30d')}{/if}
        {@render card(s.accounts.consents.usage_analytics, t('admin.metrics.consentUsage'), t('admin.metrics.consentUsageHelp'), 'metric-consent-usage')}
        {@render card(s.accounts.consents.model_research, t('admin.metrics.consentResearch'), t('admin.metrics.consentResearchHelp'), 'metric-consent-research')}
      </div>

      {#if s.institutions}
        <div class="ins-section-head">
          <h2 class="ins-section">{t('admin.metrics.sec.institutions')}</h2>
          <span class="ins-applies">{t('admin.metrics.appliesPeriod')}</span>
        </div>
        <div class="ins-panel" data-testid="metric-institutions">
          <p class="ins-panel-help">{t('admin.metrics.institutionsHelp')}</p>
          {#if s.institutions.length === 0}
            <p class="ins-muted">{t('admin.metrics.noInstitutions')} <button type="button" class="ins-link" onclick={() => adminRoute.navigate('institutions')}>{t('admin.metrics.defineInstitutions')}</button></p>
          {:else}
            <div class="ins-table-wrap">
              <table class="ins-table">
                <thead>
                  <tr>
                    <th scope="col">{t('admin.institutions.name')}</th>
                    <th scope="col" class="num">{t('admin.metrics.accounts')}</th>
                    <th scope="col" class="num">{t('admin.metrics.newAccounts')}</th>
                    <th scope="col" class="num">{t('admin.metrics.activePeriod')}</th>
                    <th scope="col" class="num">{t('admin.metrics.inst.solved')}</th>
                    <th scope="col" class="num">{t('admin.metrics.inst.saved')}</th>
                    <th scope="col" class="num">{t('admin.metrics.inst.exported')}</th>
                    <th scope="col" class="num">{t('admin.col.projects')}</th>
                  </tr>
                </thead>
                <tbody>
                  {#each s.institutions as row (row.id)}
                    <tr class:sel={adminMetrics.institution === row.id}>
                      <td>
                        <button type="button" class="ins-rowlink" onclick={() => setInstitution(adminMetrics.institution === row.id ? null : row.id)} title={t('admin.metrics.filterInstitution')}>{row.name}</button>
                        <span class="ins-kind">{t(`admin.institutions.kind.${row.kind}`)}{row.country ? ` · ${countryName(row.country)}` : ''}</span>
                      </td>
                      <td class="num">{row.accounts}</td>
                      <td class="num">{row.new}</td>
                      <td class="num">{row.active}</td>
                      <td class="num">{row.solved}</td>
                      <td class="num">{row.saved}</td>
                      <td class="num">{row.exported}</td>
                      <td class="num">{row.projects}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          {/if}
        </div>
      {/if}

      <div class="ins-section-head">
        <h2 class="ins-section">{t('admin.metrics.sec.acquisition')}</h2>
        <span class="ins-applies">{t('admin.metrics.appliesPeriod')}</span>
      </div>
      {#if acquisition.data}<AcquisitionPanel data={acquisition.data} />{/if}

      <div class="ins-grid">
        <div class="ins-panel" data-testid="metric-gate">
          <h2>{t('admin.metrics.gate')}</h2>
          <p class="ins-panel-help">{t('admin.metrics.gateHelp')}</p>
          <p class="funnel">
            <strong>{s.gate.asked}</strong> {t('admin.metrics.gateAsked')} →
            <strong>{s.gate.passed}</strong> {t('admin.metrics.gatePassed')}
            <span class="ins-muted">({pct(s.gate.passed, s.gate.asked)})</span>
          </p>
          {@render list('gate_actions', s.usage.gate_actions)}
        </div>
        <div class="ins-panel">
          <h2>{t('admin.metrics.projects')}</h2>
          <p class="ins-panel-help">{tp('admin.metrics.projectsHelp', { limit: s.projects.limit })}</p>
          <p class="funnel">
            <strong>{s.projects.total}</strong> {t('admin.metrics.projectsSaved')} ·
            <strong>{s.projects.accounts}</strong> {t('admin.metrics.projectsAccounts')}
          </p>
          {@render list('modes', s.projects.by_mode)}
          <button type="button" class="ins-link" onclick={() => adminRoute.navigate('projects')}>{t('admin.metrics.seeProjects')}</button>
        </div>
        <div class="ins-panel">
          <h2>{t('admin.metrics.feedbackNew')}</h2>
          <p class="funnel"><strong>{s.feedback.new}</strong></p>
          <button type="button" class="ins-link" onclick={() => adminRoute.navigate('feedback')}>{t('admin.metrics.seeFeedback')}</button>
        </div>
      </div>
    </div>
  {/if}
</section>

{#snippet card(value: number, label: string, help: string, testid: string)}
  <div class="ins-card">
    <span class="ins-card-value" data-testid={testid}>{value}</span>
    <span class="ins-card-label">{label}</span>
    <span class="ins-card-help">{help}</span>
  </div>
{/snippet}

{#snippet bars(kind: UsageBreakdown, title: string, help: string | null, items: Count[])}
  <div class="ins-panel" data-testid={`metric-${kind}`}>
    <h2>{title}</h2>
    <p class="ins-panel-help">{help ?? t('admin.metrics.countsVisits')}</p>
    {@render list(kind, items)}
  </div>
{/snippet}

{#snippet list(kind: UsageBreakdown, items: Count[])}
  {#if items.length === 0}
    <p class="ins-muted">{t('admin.metrics.noData')}</p>
  {:else}
    <ul class="ins-bars">
      {#each items as c (c.label)}
        <li class="ins-bar">
          <span class="ins-bar-label" title={c.label}>{metricLabel(kind, c.label)}</span>
          <span class="ins-bar-track"><span class="ins-bar-fill" style={`display:block;width:${(c.count / max(items)) * 100}%`}></span></span>
          <span class="ins-bar-n">{c.count}</span>
        </li>
      {/each}
    </ul>
  {/if}
{/snippet}

<style>
  .ins-section { margin: 8px 0 0; font-size: 0.95rem; font-weight: 600; color: var(--st-text); }
  .ins-section-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-top: 10px; padding-top: 12px; border-top: 1px solid var(--st-hair); }
  .ins-section-head .ins-section { margin: 0; }
  .ins-applies { font-size: 0.7rem; color: var(--st-text-2); white-space: nowrap; }
  .ins-lede { margin: -6px 0 0; font-size: 0.78rem; line-height: 1.5; color: var(--st-text-2); max-width: 70ch; }
  .ins-body { display: flex; flex-direction: column; gap: 12px; transition: opacity 0.12s; }
  .ins-body.busy { opacity: 0.6; }
  .ins-group { margin: 6px 0 -4px; font-size: 0.78rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--st-text-2); }
  .ins-sub { margin: 0 0 -4px; font-size: 0.72rem; font-weight: 600; color: var(--st-text-2); }

  .ins-filters {
    position: sticky;
    top: 49px;
    z-index: 5;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 16px;
    padding: 10px 12px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius-lg);
  }

  .ins-selects { display: flex; flex-wrap: wrap; gap: 10px; }
  .ins-selects label, .ins-picker { display: inline-flex; align-items: center; gap: 6px; font-size: 0.76rem; color: var(--st-text-2); }

  .ins-selects select {
    max-width: 16rem;
    padding: 6px 8px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text);
    font-size: 0.78rem;
  }

  .ins-scope { flex-basis: 100%; margin: 0; font-size: 0.72rem; color: var(--st-text-2); }

  .ins-modes { padding: 12px; background: var(--st-surface); border: 1px solid var(--st-hair); border-radius: var(--st-radius-lg); }
  .ins-modes h3 { margin: 0 0 8px; font-size: 0.85rem; font-weight: 600; color: var(--st-text); }
  .ins-mode-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 8px; }

  .ins-mode {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    padding: 8px 10px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    font-size: 0.74rem;
    text-align: left;
    cursor: pointer;
  }

  .ins-mode:hover:not(:disabled) { background: var(--st-surface-3); color: var(--st-text); }
  .ins-mode:disabled { cursor: default; }
  .ins-mode.on { border-color: var(--st-accent); box-shadow: inset 0 -2px 0 var(--st-accent); color: var(--st-text); }
  .ins-mode-n { font-family: var(--st-display); font-size: 1.15rem; font-weight: 600; color: var(--st-text); font-variant-numeric: tabular-nums; }

  .ins-table tr.sel td { background: var(--st-selected-bg); }
  .ins-rowlink { padding: 0; background: none; border: none; color: var(--st-text); font: inherit; font-weight: 600; cursor: pointer; text-align: left; }
  .ins-rowlink:hover { color: var(--st-interactive, var(--st-accent)); }
  .ins-kind { margin-left: 6px; color: var(--st-text-2); font-size: 0.68rem; }

  .ins-card-help { font-size: 0.68rem; line-height: 1.4; color: var(--st-text-3, var(--st-text-2)); }
  .ins-panel-help { margin: -6px 0 10px; font-size: 0.7rem; line-height: 1.4; color: var(--st-text-2); }
  .chart { display: grid; grid-template-columns: auto 1fr; gap: 6px; height: 150px; }
  .chart-peak { font-family: var(--st-mono); font-size: 0.66rem; color: var(--st-text-2); align-self: start; }
  .chart-cols { display: flex; align-items: flex-end; gap: 2px; border-bottom: 1px solid var(--st-hair-strong); border-left: 1px solid var(--st-hair-strong); padding-left: 2px; }
  .chart-col { position: relative; flex: 1; height: 100%; min-width: 0; }
  .chart-col:hover { background: var(--st-surface-2); }
  .bar { position: absolute; left: 12%; right: 12%; bottom: 0; border-radius: 2px 2px 0 0; }
  .bar.all { background: color-mix(in srgb, var(--st-accent) 30%, var(--st-surface-3)); }
  .bar.solve { background: var(--st-accent); left: 30%; right: 30%; }
  .sw { display: inline-block; width: 9px; height: 9px; margin-right: 5px; border-radius: 2px; vertical-align: -1px; }
  .sw.all { background: color-mix(in srgb, var(--st-accent) 30%, var(--st-surface-3)); }
  .sw.solve { background: var(--st-accent); }
  .range { margin-left: auto; font-family: var(--st-mono); }
  .funnel { margin: 0 0 10px; font-size: 0.82rem; color: var(--st-text); }
  .funnel strong { font-family: var(--st-display); font-size: 1.1rem; }
  .ins-link { margin-top: 10px; padding: 0; background: none; border: none; color: var(--st-interactive, var(--st-accent)); font: inherit; font-size: 0.74rem; cursor: pointer; text-decoration: underline; }
</style>
