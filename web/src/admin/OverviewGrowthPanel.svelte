<script module lang="ts">
  export interface GrowthPoint {
    date: string;
    total: number;
    delta: number;
  }
</script>

<script lang="ts">
  import { i18n, t } from '../lib/i18n';
  import { activeDefinition, panelDefinition, sameDefinition } from './active-definition.svelte';
  import { activeHistory, activeNow } from './overview-active.svelte';
  import { definitionCopy } from './definition-copy';
  import { adminErrorText } from './error-text';
  import { fmtOverview, overviewCopy } from './overview-copy';
  import ActiveDefinitionEditor from './ActiveDefinitionEditor.svelte';

  type Mode = 'active' | 'signups';
  const MODES: Mode[] = ['active', 'signups'];

  let { signups }: { signups: GrowthPoint[] } = $props();

  let mode = $state<Mode>('active');
  let growthRange = $state<'30d' | '90d' | 'all'>('all');
  let hoverIdx = $state<number | null>(null);

  const copy = $derived(overviewCopy(i18n.locale));
  const definition = $derived(definitionCopy(i18n.locale));
  const title = $derived(mode === 'active' ? copy.activeTitle : copy.growthTitle);
  const labels = $derived({ active: copy.growthModeActive, signups: copy.growthModeSignups });

  const formatNum = (n: number) => new Intl.NumberFormat(i18n.locale).format(n);
  const formatChange = (n: number) => new Intl.NumberFormat(i18n.locale, { signDisplay: 'exceptZero' }).format(n);
  const formatDay = (iso: string) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString(i18n.locale, { month: 'short', day: 'numeric', timeZone: 'UTC' });

  const points = $derived.by((): GrowthPoint[] =>
    mode === 'signups'
      ? signups
      : activeHistory.daily.map((d, i, all) => ({ date: d.date, total: d.active, delta: d.active - (all[i - 1]?.active ?? d.active) })),
  );

  function show(next: Mode) {
    mode = next;
    hoverIdx = null;
  }

  function useInPanel() {
    panelDefinition.edit(activeDefinition.value);
    void activeNow.load();
  }

  const visibleGrowth = $derived.by((): GrowthPoint[] => {
    if (points.length === 0 || growthRange === 'all') return points;
    const days = growthRange === '30d' ? 30 : 90;
    const lastMs = Date.parse(`${points[points.length - 1]!.date}T00:00:00Z`);
    const cutoff = lastMs - days * 86_400_000;
    let idx = points.findIndex((p) => Date.parse(`${p.date}T00:00:00Z`) >= cutoff);
    if (idx < 0) idx = 0;
    if (points.length >= 2) idx = Math.min(idx, points.length - 2);
    return points.slice(idx);
  });

  const GW = 620;
  const GH = 176;
  const GPAD = { l: 6, r: 8, t: 10, b: 8 };
  const gPlotW = GW - GPAD.l - GPAD.r;
  const gPlotH = GH - GPAD.t - GPAD.b;

  const gYMax = $derived.by(() => {
    const raw = Math.max(2, ...visibleGrowth.map((p) => p.total));
    const padded = Math.ceil(raw * 1.08);
    const mag = 10 ** Math.floor(Math.log10(padded));
    const step = padded / mag <= 2 ? Math.max(2, mag / 2) : padded / mag <= 5 ? Math.max(2, mag) : mag * 2;
    const rounded = Math.ceil(padded / step) * step;
    return rounded % 2 === 0 ? rounded : rounded + 1;
  });

  const gYTicks = $derived([gYMax, Math.round(gYMax / 2), 0]);

  const gCoords = $derived.by(() => {
    const n = visibleGrowth.length;
    if (n === 0) return [];
    const times = visibleGrowth.map((p) => Date.parse(`${p.date}T00:00:00Z`));
    const t0 = times[0]!;
    const tSpan = Math.max(1, times[n - 1]! - t0);
    return visibleGrowth.map((pt, i) => ({
      x: GPAD.l + ((times[i]! - t0) / tSpan) * gPlotW,
      y: GPAD.t + gPlotH - (pt.total / gYMax) * gPlotH,
      pt,
    }));
  });

  const gLine = $derived(
    gCoords.length >= 2 ? gCoords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ') : '',
  );
  const gArea = $derived(
    gCoords.length >= 2
      ? `${gLine} L${gCoords[gCoords.length - 1]!.x.toFixed(1)},${(GPAD.t + gPlotH).toFixed(1)} L${gCoords[0]!.x.toFixed(1)},${(GPAD.t + gPlotH).toFixed(1)} Z`
      : '',
  );

  const focusedGrowth = $derived(
    hoverIdx !== null && gCoords[hoverIdx] ? gCoords[hoverIdx]! : gCoords[gCoords.length - 1] ?? null,
  );

  function scrubGrowth(e: PointerEvent) {
    if (gCoords.length < 2) return;
    const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * GW;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < gCoords.length; i++) {
      const dist = Math.abs(gCoords[i]!.x - svgX);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    hoverIdx = best;
  }
</script>

<div class="ins-panel ov-growth-panel" class:active={mode === 'active'} data-testid="overview-growth-panel" data-mode={mode}>
  <div class="ov-panel-head">
    <div>
      <h2>{title}</h2>
      {#if focusedGrowth}
        <p class="ov-readout" data-testid="overview-growth-readout">
          {fmtOverview(mode === 'active' ? copy.activeReadout : copy.growthTotalLabel, {
            total: formatNum(focusedGrowth.pt.total),
            date: formatDay(focusedGrowth.pt.date),
            delta: mode === 'active' ? formatChange(focusedGrowth.pt.delta) : formatNum(focusedGrowth.pt.delta),
          })}
        </p>
      {/if}
    </div>
    <div class="ov-ranges" role="radiogroup" aria-label={copy.growthShow}>
      {#each MODES as m (m)}
        <button type="button" role="radio" class="ins-btn" class:on={mode === m} aria-checked={mode === m} onclick={() => show(m)} data-testid={`overview-growth-mode-${m}`}>{labels[m]}</button>
      {/each}
    </div>
    <div class="ov-ranges" role="group" aria-label={title}>
      {#each [['all', copy.growthRangeAll], ['90d', copy.growthRange90], ['30d', copy.growthRange30]] as [key, lbl] (key)}
        <button
          type="button"
          class="ins-btn"
          class:on={growthRange === key}
          onclick={() => { growthRange = key as '30d' | '90d' | 'all'; hoverIdx = null; }}
          data-testid={`overview-growth-${key}`}
        >{lbl}</button>
      {/each}
    </div>
  </div>

  {#if mode === 'active'}
    <div class="ov-definition">
      <ActiveDefinitionEditor onchange={() => void activeHistory.load()}>
        {#if panelDefinition.saved && !activeDefinition.isPanel && !sameDefinition(activeDefinition.value, panelDefinition.value)}
          <button type="button" class="ov-use" disabled={panelDefinition.saving} onclick={useInPanel} title={definition.useInPanelHelp} data-testid="overview-use-in-panel">{definition.useInPanel}</button>
        {/if}
      </ActiveDefinitionEditor>
    </div>
    {#if activeHistory.error}<div class="ins-banner" role="alert">{adminErrorText(activeHistory.error)}</div>{/if}
  {/if}

  {#if gCoords.length >= 2}
    <div class="ov-chart-frame" class:busy={mode === 'active' && activeHistory.loading}>
      <div class="ov-y-axis" aria-hidden="true">
        {#each gYTicks as tick (tick)}
          <span>{formatNum(tick)}</span>
        {/each}
      </div>
      <div class="ov-chart-body">
        <svg
          class="ov-svg"
          viewBox={`0 0 ${GW} ${GH}`}
          role="img"
          aria-label={title}
          onpointermove={scrubGrowth}
          onpointerdown={scrubGrowth}
          onpointerleave={() => (hoverIdx = null)}
        >
          <defs>
            <linearGradient id="ov-growth-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="var(--ov-series)" stop-opacity="0.28" />
              <stop offset="100%" stop-color="var(--ov-series)" stop-opacity="0.02" />
            </linearGradient>
          </defs>
          {#each gYTicks as tick (tick)}
            {@const ty = GPAD.t + gPlotH - (tick / gYMax) * gPlotH}
            <line class="ov-grid" x1={GPAD.l} y1={ty} x2={GW - GPAD.r} y2={ty} />
          {/each}
          <path d={gArea} fill="url(#ov-growth-grad)" />
          <path class="ov-line" d={gLine} />
          {#if focusedGrowth}
            <circle class="ov-dot" cx={focusedGrowth.x} cy={focusedGrowth.y} r="4" />
          {/if}
        </svg>
        <div class="ov-x-axis" aria-hidden="true">
          <span>{formatDay(visibleGrowth[0]!.date)}</span>
          <span>{formatDay(visibleGrowth[Math.floor(visibleGrowth.length / 2)]!.date)}</span>
          <span>{formatDay(visibleGrowth[visibleGrowth.length - 1]!.date)}</span>
        </div>
      </div>
    </div>
  {:else}
    <p class="ins-muted">{mode === 'signups' ? copy.growthEmpty : activeHistory.loading ? t('admin.loading') : copy.activeEmpty}</p>
  {/if}
</div>

<style>
  .ov-growth-panel { --ov-series: var(--st-accent); }
  .ov-growth-panel.active { --ov-series: #3fa66b; }
  .ov-panel-head { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 10px; flex-wrap: wrap; }
  .ov-panel-head > div:first-child { margin-right: auto; }
  .ov-panel-head h2 { margin: 0; font-size: 0.88rem; font-weight: 600; color: var(--st-text); }
  .ov-definition { margin-bottom: 10px; }
  .ov-use { padding: 0; background: none; border: none; color: var(--st-accent); font: inherit; cursor: pointer; }
  .ov-use:hover { text-decoration: underline; }
  .ov-chart-frame.busy { opacity: 0.6; }
  .ov-readout { margin: 3px 0 0; font-size: 0.76rem; color: var(--st-text-2); font-variant-numeric: tabular-nums; }
  .ov-ranges { display: flex; gap: 4px; }
  .ov-chart-frame {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 8px;
    align-items: stretch;
  }
  .ov-y-axis {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 4px 0 22px;
    font-family: var(--st-mono);
    font-size: 0.76rem;
    color: var(--st-text-2);
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .ov-chart-body { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .ov-svg { width: 100%; height: auto; display: block; cursor: crosshair; }
  .ov-grid { stroke: var(--st-hair); stroke-dasharray: 3 3; stroke-width: 1; }
  .ov-line { fill: none; stroke: var(--ov-series); stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
  .ov-dot { fill: var(--ov-series); stroke: var(--st-surface); stroke-width: 2; }
  .ov-x-axis {
    display: flex;
    justify-content: space-between;
    font-family: var(--st-mono);
    font-size: 0.76rem;
    color: var(--st-text-2);
  }
</style>
