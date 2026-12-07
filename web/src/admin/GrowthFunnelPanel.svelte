<script lang="ts" module>
  import type { InsightsSummary } from '../lib/api/admin';
  import type { Acquisition } from '../lib/api/marketing-admin';

  export interface GrowthVelocity {
    last7: number;
    prev7: number;
    wowPct: number | null;
    perDay: number;
    doublingDays: number | null;
  }

  const DAY_MS = 86_400_000;

  function parseUtcDayMs(day: string): number | null {
    const iso = day.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const ms = Date.parse(`${iso}T00:00:00Z`);
    return Number.isFinite(ms) ? ms : null;
  }

  /**
   * Compute true calendar 7-day vs prior 7-day signup velocity, even when zero-signup
   * days are omitted from the daily series or when the window is shorter than 14 days.
   */
  export function computeGrowthVelocity(summary: InsightsSummary): GrowthVelocity {
    const dated = summary.accounts.sign_ups
      .map((d) => ({ ms: parseUtcDayMs(d.day), count: d.count }))
      .filter((d): d is { ms: number; count: number } => d.ms !== null)
      .sort((a, b) => a.ms - b.ms);

    const anchorMs = (() => {
      if (summary.until) {
        const untilMs = Date.parse(summary.until);
        if (Number.isFinite(untilMs)) {
          const endDay = new Date(untilMs - 1).toISOString().slice(0, 10);
          const parsed = parseUtcDayMs(endDay);
          if (parsed !== null) return parsed;
        }
      }
      return dated.length > 0 ? dated[dated.length - 1]!.ms : null;
    })();

    let last7 = 0;
    let prev7 = 0;
    if (anchorMs !== null) {
      const last7Start = anchorMs - 6 * DAY_MS;
      const prev7Start = anchorMs - 13 * DAY_MS;
      for (const row of dated) {
        if (row.ms >= last7Start && row.ms <= anchorMs) {
          last7 += row.count;
        } else if (row.ms >= prev7Start && row.ms < last7Start) {
          prev7 += row.count;
        }
      }
    }

    const spanDays =
      dated.length >= 2 ? Math.round((dated[dated.length - 1]!.ms - dated[0]!.ms) / DAY_MS) + 1 : dated.length;
    const hasFullTwoWeeks = (summary.days ?? 0) >= 14 || spanDays >= 14;
    const wowPct = hasFullTwoWeeks && prev7 > 0 ? Math.round(((last7 - prev7) / prev7) * 100) : null;

    const days = Math.max(1, summary.days || spanDays || 1);
    const perDay = summary.accounts.new / days;

    // Exponential doubling time estimate based on recent period growth rate: ln(2) / ln(total / base) * days
    const base = summary.accounts.total - summary.accounts.new;
    let doublingDays: number | null = null;
    if (base > 0 && summary.accounts.new > 0 && days > 0) {
      const ratio = summary.accounts.total / base;
      if (ratio > 1.001) {
        const est = Math.round((Math.LN2 / Math.log(ratio)) * days);
        if (est >= 1 && est <= 3650) doublingDays = est;
      }
    }

    return { last7, prev7, wowPct, perDay, doublingDays };
  }

  export function acquisitionMatchesSummary(summary: InsightsSummary, acquisition: Acquisition | null): boolean {
    if (!acquisition) return false;
    if (summary.segment) return false;
    if (!summary.since || !summary.until) return false;
    const sFrom = parseUtcDayMs(summary.since);
    const aFrom = parseUtcDayMs(acquisition.period.from);
    const untilMs = Date.parse(summary.until);
    const sTo = Number.isFinite(untilMs)
      ? parseUtcDayMs(new Date(untilMs - 1).toISOString().slice(0, 10))
      : null;
    const aTo = parseUtcDayMs(acquisition.period.to);
    if (sFrom === null || aFrom === null || sTo === null || aTo === null) return false;
    return Math.abs(sFrom - aFrom) <= DAY_MS && Math.abs(sTo - aTo) <= DAY_MS;
  }
</script>

<script lang="ts">
  import { i18n } from '../lib/i18n';
  import { downloadCsv } from './csv';
  import { fmtOps, opsCopy } from './admin-ops-copy';

  let {
    summary,
    acquisition = null,
  }: {
    summary: InsightsSummary;
    acquisition?: Acquisition | null;
  } = $props();

  const copy = $derived(opsCopy(i18n.locale));
  const velocity = $derived(computeGrowthVelocity(summary));
  const matchedAcquisition = $derived(acquisitionMatchesSummary(summary, acquisition) ? acquisition : null);

  interface FunnelStep {
    key: string;
    label: string;
    count: number;
    pct: number;
    meta: string;
  }

  const steps = $derived.by((): FunnelStep[] => {
    const visits = summary.visitors.visits;
    const solving = summary.visitors.visits_with_solve;
    const totals = matchedAcquisition?.totals ?? null;
    const signups = totals ? totals.accounts : summary.accounts.new;

    const solvePct = visits > 0 ? Math.min(100, Math.round((solving / visits) * 100)) : 0;

    const out: FunnelStep[] = [
      {
        key: 'visits',
        label: copy.stepVisits,
        count: visits,
        pct: visits > 0 ? 100 : 0,
        meta: visits > 0 ? '100%' : '—',
      },
      {
        key: 'solving',
        label: copy.stepSolving,
        count: solving,
        pct: solvePct,
        meta: visits > 0 ? `${solvePct}%` : '—',
      },
      {
        key: 'signups',
        label: copy.stepSignups,
        count: signups,
        pct: signups > 0 ? 100 : 0,
        meta: copy.stepCohortBase,
      },
    ];

    if (totals) {
      const sDenom = Math.max(1, totals.accounts);
      const rate = (n: number, denom: number) => (denom > 0 ? Math.min(100, Math.round((n / denom) * 100)) : 0);
      const analyzedPct = rate(totals.analyzed, sDenom);
      const savedPct = rate(totals.saved, sDenom);
      const exportedPct = rate(totals.exported, sDenom);
      const retPct = rate(totals.returned, totals.return_eligible);

      out.push(
        {
          key: 'analyzed',
          label: copy.stepAnalyzed,
          count: totals.analyzed,
          pct: analyzedPct,
          meta: totals.accounts > 0 ? `${analyzedPct}%` : '—',
        },
        {
          key: 'saved',
          label: copy.stepSaved,
          count: totals.saved,
          pct: savedPct,
          meta: totals.accounts > 0 ? `${savedPct}%` : '—',
        },
        {
          key: 'exported',
          label: copy.stepExported,
          count: totals.exported,
          pct: exportedPct,
          meta: totals.accounts > 0 ? `${exportedPct}%` : '—',
        },
        {
          key: 'returned',
          label: copy.stepReturned,
          count: totals.returned,
          pct: totals.return_eligible > 0 ? retPct : 0,
          meta:
            totals.return_eligible > 0
              ? `${retPct}% (${fmtOps(copy.stepRetentionMeta, { ret: totals.returned, elig: totals.return_eligible })})`
              : '—',
        },
      );
    }
    return out;
  });

  const formatNum = (n: number) => new Intl.NumberFormat(i18n.locale).format(n);
  const formatDec = (n: number) =>
    new Intl.NumberFormat(i18n.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n);

  function exportMetricsCsv() {
    const rows: (string | number)[][] = steps.map((st) => ['funnel', st.label, st.count, st.meta]);
    for (const d of summary.accounts.sign_ups) {
      rows.push(['daily_signups', d.day.slice(0, 10), d.count, '']);
    }
    for (const inst of summary.institutions ?? []) {
      rows.push(['institution', inst.name, inst.accounts, `new=${inst.new};active=${inst.active};projects=${inst.projects}`]);
    }
    downloadCsv(`stabileo-metrics-${summary.days}d.csv`, ['section', 'label', 'value', 'detail'], rows);
  }
</script>

<div class="ins-panel gfp" data-testid="admin-growth-funnel">
  <div class="gfp-head">
    <div>
      <h2>{copy.funnelTitle}</h2>
      <p class="gfp-sub">{copy.funnelSub}</p>
    </div>
    <button type="button" class="ins-btn" onclick={exportMetricsCsv} data-testid="metrics-export-csv">
      {copy.funnelExportCsv}
    </button>
  </div>

  <div class="gfp-vel">
    <div class="gfp-vel-card">
      <span class="gfp-vel-label">{copy.velocityWow}</span>
      <strong class="gfp-vel-val" class:is-pos={velocity.wowPct !== null && velocity.wowPct >= 0} class:is-neg={velocity.wowPct !== null && velocity.wowPct < 0}>
        {#if velocity.wowPct !== null}
          {velocity.wowPct >= 0 ? `+${velocity.wowPct}%` : `${velocity.wowPct}%`}
        {:else}
          —
        {/if}
      </strong>
      <span class="gfp-vel-meta">
        {fmtOps(copy.velocityWowMeta, { last: formatNum(velocity.last7), prev: formatNum(velocity.prev7) })}
      </span>
    </div>

    <div class="gfp-vel-card">
      <span class="gfp-vel-label">{copy.velocityPace}</span>
      <strong class="gfp-vel-val">{fmtOps(copy.velocityDays, { n: formatDec(velocity.perDay) })}</strong>
      <span class="gfp-vel-meta">
        {fmtOps(copy.velocityPaceMeta, { n: formatNum(summary.accounts.new), days: summary.days })}
      </span>
    </div>

    <div class="gfp-vel-card">
      <span class="gfp-vel-label">{copy.velocityDoubling}</span>
      <strong class="gfp-vel-val">
        {velocity.doublingDays !== null ? fmtOps(copy.velocityDoublingVal, { days: formatNum(velocity.doublingDays) }) : '—'}
      </strong>
      <span class="gfp-vel-meta">{fmtOps(copy.velocityTotalMeta, { n: formatNum(summary.accounts.total) })}</span>
    </div>
  </div>

  <ol class="gfp-steps">
    {#each steps as st (st.key)}
      <li class="gfp-step" data-testid={`funnel-step-${st.key}`}>
        <span class="gfp-step-label">{st.label}</span>
        <span class="gfp-track" aria-hidden="true">
          <span class="gfp-fill" style={`width:${Math.max(st.count > 0 ? 3 : 0, st.pct)}%`}></span>
        </span>
        <strong class="gfp-step-n">{formatNum(st.count)}</strong>
        <span class="gfp-step-meta">{st.meta}</span>
      </li>
    {/each}
  </ol>
</div>

<style>
  .gfp { display: flex; flex-direction: column; gap: 12px; }
  .gfp-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }
  .gfp-head h2 { margin: 0 0 3px; font-size: 0.92rem; font-weight: 600; color: var(--st-text); }
  .gfp-sub { margin: 0; font-size: 0.76rem; color: var(--st-text-2); }

  .gfp-vel {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
    gap: 8px;
  }
  .gfp-vel-card {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 10px 12px;
    border-radius: var(--st-radius);
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
  }
  .gfp-vel-label { font-size: 0.74rem; color: var(--st-text-2); }
  .gfp-vel-val {
    font-family: var(--st-display);
    font-size: 1.25rem;
    font-weight: 700;
    color: var(--st-text);
    font-variant-numeric: tabular-nums;
  }
  .gfp-vel-val.is-pos { color: var(--st-ok); }
  .gfp-vel-val.is-neg { color: var(--st-danger); }
  .gfp-vel-meta { font-size: 0.74rem; color: var(--st-text-2); font-variant-numeric: tabular-nums; }

  .gfp-steps {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }
  .gfp-step {
    display: grid;
    grid-template-columns: minmax(120px, 180px) minmax(0, 1fr) 64px minmax(80px, 160px);
    align-items: center;
    gap: 10px;
    font-size: 0.78rem;
  }
  .gfp-step-label { color: var(--st-text); font-weight: 500; }
  .gfp-track {
    height: 10px;
    border-radius: 999px;
    background: var(--st-surface-2);
    overflow: hidden;
  }
  .gfp-fill {
    display: block;
    height: 100%;
    border-radius: 999px;
    background: var(--st-accent);
  }
  .gfp-step-n {
    text-align: right;
    color: var(--st-text);
    font-variant-numeric: tabular-nums;
  }
  .gfp-step-meta {
    color: var(--st-text-2);
    font-size: 0.74rem;
    font-variant-numeric: tabular-nums;
    text-align: right;
  }

  @media (max-width: 680px) {
    .gfp-step { grid-template-columns: 1fr auto; gap: 4px 8px; }
    .gfp-track { grid-column: 1 / -1; }
    .gfp-step-meta { grid-column: 1 / -1; text-align: left; }
  }
</style>
