<script lang="ts">
  import type { AutoresearchDailyPoint, AutoresearchModelBreakdown } from '../lib/api/admin';
  import { i18n } from '../lib/i18n';

  let {
    daily = [],
    breakdown = [],
    labels,
  }: {
    daily?: AutoresearchDailyPoint[];
    breakdown?: AutoresearchModelBreakdown[];
    labels: {
      chartsSpendTitle: string;
      chartsModelsTitle: string;
      chartsNoData: string;
      chartsLegendUsd: string;
      chartsLegendProved: string;
      chartsColPreset: string;
      chartsColRuns: string;
      chartsColProved: string;
      chartsColUsd: string;
      chartsColCostPerProof: string;
    };
  } = $props();

  let activeIdx = $state<number | null>(null);

  const W = 560;
  const H = 152;
  const PAD = { l: 8, r: 8, t: 10, b: 8 };
  const plotW = W - PAD.l - PAD.r;
  const plotH = H - PAD.t - PAD.b;

  const maxUsd = $derived.by(() => {
    const raw = Math.max(0.2, ...daily.map((d) => d.usd));
    const padded = raw * 1.15;
    if (padded <= 1) return Math.ceil(padded * 10) / 10;
    if (padded <= 10) return Math.ceil(padded);
    return Math.ceil(padded / 5) * 5;
  });

  const yTicks = $derived([maxUsd, maxUsd / 2, 0]);

  const bars = $derived.by(() => {
    if (daily.length === 0) return [];
    const slot = plotW / daily.length;
    const bw = Math.max(8, Math.min(26, slot * 0.66));
    return daily.map((pt, i) => {
      const h = pt.usd > 0 ? Math.max(4, (pt.usd / maxUsd) * plotH) : 2;
      return {
        x: PAD.l + i * slot + (slot - bw) / 2,
        y: PAD.t + plotH - h,
        w: bw,
        h,
        pt,
      };
    });
  });

  const activePoint = $derived(
    activeIdx !== null && daily[activeIdx] ? daily[activeIdx]! : daily[daily.length - 1] ?? null,
  );

  const fmtUsd = (n: number) => `$${n.toFixed(n > 0 && n < 0.01 ? 4 : 2)}`;
  const fmtDay = (iso: string) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString(i18n.locale, { month: 'short', day: 'numeric', timeZone: 'UTC' });

  const total14dUsd = $derived(daily.reduce((s, d) => s + d.usd, 0));
  const total14dProved = $derived(daily.reduce((s, d) => s + d.proved, 0));
</script>

<div class="arc-grid" data-testid="ar-charts">
  <div class="ins-panel">
    <div class="arc-head">
      <div>
        <h2>{labels.chartsSpendTitle}</h2>
        {#if activePoint}
          <p class="arc-readout">
            {fmtDay(activePoint.date)}: <strong>{fmtUsd(activePoint.usd)}</strong>
            · {activePoint.gpu_minutes.toFixed(1)}m GPU · {activePoint.attempts} att · {activePoint.proved} proved
          </p>
        {/if}
      </div>
      <div class="arc-totals">
        <span class="ins-mono">{fmtUsd(total14dUsd)}</span>
        <span class="ins-tag" class:ok={total14dProved > 0}>{total14dProved} proved</span>
      </div>
    </div>

    {#if bars.length > 0}
      <div class="arc-frame">
        <div class="arc-y" aria-hidden="true">
          {#each yTicks as t (t)}
            <span>{fmtUsd(t)}</span>
          {/each}
        </div>
        <div class="arc-body">
          <svg class="arc-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={labels.chartsSpendTitle}>
            {#each yTicks as t (t)}
              {@const ty = PAD.t + plotH - (t / maxUsd) * plotH}
              <line class="arc-gridline" x1={PAD.l} y1={ty} x2={W - PAD.r} y2={ty} />
            {/each}
            {#each bars as b, i (b.pt.date)}
              <rect
                x={b.x}
                y={b.y}
                width={b.w}
                height={b.h}
                rx="3"
                class="arc-bar"
                class:is-proved={b.pt.proved > 0}
                class:is-active={activeIdx === i}
                role="button"
                tabindex="0"
                aria-label={`${b.pt.date}: ${fmtUsd(b.pt.usd)}, ${b.pt.proved} proved`}
                onpointerenter={() => (activeIdx = i)}
                onfocus={() => (activeIdx = i)}
                onclick={() => (activeIdx = i)}
                onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') activeIdx = i; }}
              />
            {/each}
          </svg>
          <div class="arc-x" aria-hidden="true">
            <span>{fmtDay(daily[0]!.date)}</span>
            <span>{fmtDay(daily[Math.floor(daily.length / 2)]!.date)}</span>
            <span>{fmtDay(daily[daily.length - 1]!.date)}</span>
          </div>
        </div>
      </div>
      <div class="arc-legend">
        <span class="arc-leg-item"><span class="arc-swatch"></span>{labels.chartsLegendUsd}</span>
        <span class="arc-leg-item"><span class="arc-swatch is-proved"></span>{labels.chartsLegendProved}</span>
      </div>
    {:else}
      <p class="ins-muted">{labels.chartsNoData}</p>
    {/if}
  </div>

  <div class="ins-panel">
    <h2>{labels.chartsModelsTitle}</h2>
    {#if breakdown.length === 0}
      <p class="ins-muted">{labels.chartsNoData}</p>
    {:else}
      <div class="ins-table-wrap">
        <table class="ins-table">
          <thead>
            <tr>
              <th>{labels.chartsColPreset}</th>
              <th class="num">{labels.chartsColRuns}</th>
              <th class="num">{labels.chartsColProved}</th>
              <th class="num">{labels.chartsColUsd}</th>
              <th class="num">{labels.chartsColCostPerProof}</th>
            </tr>
          </thead>
          <tbody>
            {#each breakdown as row (row.preset)}
              <tr>
                <td>
                  <code class="ins-mono">{row.preset}</code>
                  <div class="arc-sub">{row.provider} · {row.attempts} att</div>
                </td>
                <td class="num">{row.runs}</td>
                <td class="num">
                  <span class="ins-tag" class:ok={row.proved > 0}>{row.proved}</span>
                </td>
                <td class="num">{fmtUsd(row.usd_spent)}</td>
                <td class="num">
                  {row.usd_per_proof !== null ? fmtUsd(row.usd_per_proof) : '—'}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </div>
</div>

<style>
  .arc-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
    gap: 12px;
  }
  .arc-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 10px;
    flex-wrap: wrap;
  }
  .arc-head h2 { margin: 0; font-size: 0.88rem; font-weight: 600; color: var(--st-text); }
  .arc-readout { margin: 3px 0 0; font-size: 0.76rem; color: var(--st-text-2); font-variant-numeric: tabular-nums; }
  .arc-totals { display: flex; align-items: center; gap: 6px; }
  .arc-frame {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 8px;
  }
  .arc-y {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 4px 0 22px;
    font-family: var(--st-mono);
    font-size: 0.75rem;
    color: var(--st-text-2);
    text-align: right;
  }
  .arc-body { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .arc-svg { width: 100%; height: auto; display: block; }
  .arc-gridline { stroke: var(--st-hair); stroke-dasharray: 3 3; stroke-width: 1; }
  .arc-bar {
    fill: color-mix(in srgb, var(--st-accent) 55%, var(--st-surface-3));
    cursor: pointer;
    transition: opacity 100ms ease;
  }
  .arc-bar.is-proved { fill: var(--st-ok); }
  .arc-bar.is-active { stroke: var(--st-text); stroke-width: 1.5; }
  .arc-x {
    display: flex;
    justify-content: space-between;
    font-family: var(--st-mono);
    font-size: 0.75rem;
    color: var(--st-text-2);
  }
  .arc-legend {
    display: flex;
    gap: 14px;
    margin-top: 8px;
    font-size: 0.75rem;
    color: var(--st-text-2);
  }
  .arc-leg-item { display: inline-flex; align-items: center; gap: 6px; }
  .arc-swatch {
    width: 10px;
    height: 10px;
    border-radius: 2px;
    background: color-mix(in srgb, var(--st-accent) 55%, var(--st-surface-3));
  }
  .arc-swatch.is-proved { background: var(--st-ok); }
  .arc-sub { font-size: 0.72rem; color: var(--st-text-2); }

  @media (max-width: 960px) {
    .arc-grid { grid-template-columns: 1fr; }
  }
</style>
