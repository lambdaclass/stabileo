<script lang="ts">
  import { tPublic as t, tpPublic as tp, publicI18n } from '../../../lib/i18n/store.svelte';
  import { fromOpening, sliceGrowth, type CommunityGrowthPoint, type GrowthRange } from '../../../lib/community';

  let {
    points,
    variant = 'full',
  }: {
    points: readonly CommunityGrowthPoint[];
    variant?: 'compact' | 'full';
  } = $props();

  let range = $state<GrowthRange>('all');
  let activeIdx = $state<number | null>(null);

  const fullSpanDays = $derived(fromOpening(sliceGrowth(points, 'all')).spanDays);
  const slice = $derived(fromOpening(sliceGrowth(points, variant === 'compact' ? (fullSpanDays >= 35 ? '30d' : 'all') : range)));
  const visible = $derived(slice.points);
  const canFilter = $derived(variant === 'full' && slice.spanDays >= 35);
  const show90 = $derived(slice.spanDays >= 95);

  const gradId = $derived(`cg-area-${variant}`);

  const formatNum = (n: number) => new Intl.NumberFormat(publicI18n.locale).format(n);
  const formatDate = (iso: string, includeYear = false) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString(publicI18n.locale, {
      month: 'short',
      day: 'numeric',
      year: includeYear ? 'numeric' : undefined,
      timeZone: 'UTC',
    });
  const formatMonth = (iso: string) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString(publicI18n.locale, {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });

  // Pure SVG plot geometry (axis text lives in CSS-sized HTML so mobile text stays >= 12px).
  const W = $derived(variant === 'compact' ? 320 : 680);
  const H = $derived(variant === 'compact' ? 84 : 196);
  const PAD_L = $derived(variant === 'compact' ? 4 : 6);
  const PAD_R = $derived(variant === 'compact' ? 10 : 10);
  const PAD_T = $derived(variant === 'compact' ? 10 : 10);
  const PAD_B = $derived(variant === 'compact' ? 4 : 8);

  const plotW = $derived(W - PAD_L - PAD_R);
  const plotH = $derived(H - PAD_T - PAD_B);

  const yMax = $derived.by(() => {
    const rawMax = Math.max(1, ...visible.map((p) => p.total));
    if (variant === 'compact') return rawMax * 1.08;
    // Nice even integer ceiling so [0, top/2, top] are exact integers inside [0, yMax].
    const padded = Math.max(2, Math.ceil(rawMax * 1.08));
    const mag = 10 ** Math.floor(Math.log10(padded));
    const step = padded / mag <= 2 ? Math.max(2, mag / 2) : padded / mag <= 5 ? Math.max(2, mag) : mag * 2;
    const rounded = Math.ceil(padded / step) * step;
    return rounded % 2 === 0 ? rounded : rounded + 1;
  });

  const yTicks = $derived.by(() => {
    if (variant === 'compact') return [];
    const top = Math.round(yMax);
    return [top, Math.round(top / 2), 0];
  });

  // Plot horizontally by actual UTC elapsed time so downsampled older weeks and recent daily points keep true slope.
  const coords = $derived.by(() => {
    const n = visible.length;
    if (n === 0) return [];
    const times = visible.map((p) => Date.parse(`${p.date}T00:00:00Z`));
    const t0 = times[0]!;
    const tSpan = Math.max(1, times[n - 1]! - t0);
    return visible.map((pt, i) => ({
      x: PAD_L + ((times[i]! - t0) / tSpan) * plotW,
      y: PAD_T + plotH - (pt.total / yMax) * plotH,
      pt,
      delta: slice.deltas[i] ?? 0,
    }));
  });

  const linePath = $derived.by(() => {
    if (coords.length < 2) return '';
    return coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  });

  const areaPath = $derived.by(() => {
    if (coords.length < 2) return '';
    const first = coords[0]!;
    const last = coords[coords.length - 1]!;
    const baseY = (PAD_T + plotH).toFixed(1);
    return `${linePath} L${last.x.toFixed(1)},${baseY} L${first.x.toFixed(1)},${baseY} Z`;
  });

  const firstPt = $derived(visible[0] ?? null);
  const midPt = $derived(visible.length > (variant === 'compact' ? 2 : 4) ? visible[Math.floor((visible.length - 1) / 2)] ?? null : null);
  const lastPt = $derived(visible[visible.length - 1] ?? null);
  const clampedActive = $derived(
    activeIdx !== null && coords.length > 0 ? Math.min(Math.max(0, activeIdx), coords.length - 1) : null,
  );
  const focusCoord = $derived(clampedActive !== null ? coords[clampedActive] ?? null : null);

  const recentBadge = $derived.by(() => {
    if (slice.recentAdded <= 0) return '';
    if (slice.recentWindow === '30d') return tp('landing.growthRecent30', { count: formatNum(slice.recentAdded) });
    if (slice.recentWindow === '7d') return tp('landing.growthRecent7', { count: formatNum(slice.recentAdded) });
    // In `full` mode `.cg-since` already renders `landing.growthSince`, so avoid duplicating it on <7d spans.
    return variant === 'compact'
      ? tp('landing.growthSince', { date: firstPt ? formatMonth(firstPt.date) : '' })
      : '';
  });

  const ariaSummary = $derived(
    firstPt && lastPt
      ? tp('landing.growthAria', {
          from: formatDate(firstPt.date, true),
          to: formatDate(lastPt.date, true),
          total: formatNum(lastPt.total),
        })
      : t('landing.growthHeading'),
  );

  const focusLabel = $derived.by(() => {
    if (!focusCoord) return '';
    const date = formatDate(focusCoord.pt.date, true);
    const total = formatNum(focusCoord.pt.total);
    return focusCoord.delta > 0
      ? tp('landing.growthPointTip', { date, total, added: formatNum(focusCoord.delta) })
      : tp('landing.growthPointTipFlat', { date, total });
  });

  function setRange(next: GrowthRange) {
    range = next;
    activeIdx = null;
  }

  function scrubFromClientX(clientX: number, el: SVGSVGElement) {
    if (coords.length < 2) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * W;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < coords.length; i++) {
      const dist = Math.abs(coords[i]!.x - svgX);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    activeIdx = bestIdx;
  }

  function onPointerScrub(e: PointerEvent) {
    if (variant !== 'full') return;
    scrubFromClientX(e.clientX, e.currentTarget as SVGSVGElement);
  }

  function onKeyDown(e: KeyboardEvent) {
    if (variant !== 'full' || coords.length < 2) return;
    const current = clampedActive ?? coords.length - 1;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = Math.max(0, current - 1);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = Math.min(coords.length - 1, current + 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      activeIdx = 0;
    } else if (e.key === 'End') {
      e.preventDefault();
      activeIdx = coords.length - 1;
    } else if (e.key === 'Escape') {
      activeIdx = null;
    }
  }
</script>

{#if coords.length >= 2 && firstPt && lastPt}
  {#if variant === 'compact'}
    <span class="cg-compact" data-testid="landing-community-growth" aria-label={ariaSummary}>
      <span class="cg-compact-head">
        <span class="cg-compact-title">{t('landing.growthHeading')}</span>
        {#if recentBadge}
          <span class="cg-badge" data-testid="landing-growth-delta">{recentBadge}</span>
        {/if}
      </span>
      <svg class="cg-svg" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--lp-accent)" stop-opacity="0.32" />
            <stop offset="100%" stop-color="var(--lp-accent)" stop-opacity="0.02" />
          </linearGradient>
        </defs>
        <line class="cg-grid" x1={PAD_L} y1={PAD_T + plotH / 2} x2={W - PAD_R} y2={PAD_T + plotH / 2} />
        <line class="cg-base" x1={PAD_L} y1={PAD_T + plotH} x2={W - PAD_R} y2={PAD_T + plotH} />
        <path class="cg-area" d={areaPath} fill={`url(#${gradId})`} />
        <path class="cg-line" d={linePath} />
        <circle class="cg-halo" cx={coords[coords.length - 1]!.x} cy={coords[coords.length - 1]!.y} r="5.5" />
        <circle class="cg-dot" cx={coords[coords.length - 1]!.x} cy={coords[coords.length - 1]!.y} r="3" />
      </svg>
      <span class="cg-compact-axis">
        <span>{formatDate(firstPt.date)}</span>
        {#if midPt}<span>{formatDate(midPt.date)}</span>{/if}
        <span>{formatDate(lastPt.date)}</span>
      </span>
    </span>
  {:else}
    <section class="cg-full" data-testid="community-growth" aria-labelledby="community-growth-title">
      <div class="cg-full-head">
        <div class="cg-full-meta">
          <h2 id="community-growth-title" class="cg-full-title">{t('landing.growthHeading')}</h2>
          <div class="cg-pills">
            {#if recentBadge}
              <span class="cg-badge" data-testid="community-growth-delta">{recentBadge}</span>
            {/if}
            <span class="cg-since">{tp('landing.growthSince', { date: formatMonth(points[0]!.date) })}</span>
          </div>
        </div>

        {#if canFilter}
          <div class="cg-ranges" role="group" aria-label={t('landing.growthHeading')}>
            <button
              type="button"
              class="cg-range-btn"
              class:is-active={range === 'all'}
              aria-pressed={range === 'all'}
              onclick={() => setRange('all')}
              data-testid="growth-range-all"
            >{t('landing.growthRangeAll')}</button>
            {#if show90}
              <button
                type="button"
                class="cg-range-btn"
                class:is-active={range === '90d'}
                aria-pressed={range === '90d'}
                onclick={() => setRange('90d')}
                data-testid="growth-range-90d"
              >{t('landing.growthRange90')}</button>
            {/if}
            <button
              type="button"
              class="cg-range-btn"
              class:is-active={range === '30d'}
              aria-pressed={range === '30d'}
              onclick={() => setRange('30d')}
              data-testid="growth-range-30d"
            >{t('landing.growthRange30')}</button>
          </div>
        {/if}
      </div>

      <p class="cg-readout" role="status" aria-live="polite" data-testid="community-growth-readout">
        {#if focusLabel}
          {focusLabel}
        {:else}
          {ariaSummary}
        {/if}
      </p>

      <div class="cg-plot-frame">
        <div class="cg-y-axis" aria-hidden="true">
          {#each yTicks as tick (tick)}
            <span>{formatNum(tick)}</span>
          {/each}
        </div>

        <div class="cg-plot-body">
          <svg
            class="cg-svg cg-svg-full"
            viewBox={`0 0 ${W} ${H}`}
            role="slider"
            aria-label={t('landing.growthHeading')}
            aria-valuemin={0}
            aria-valuemax={coords.length - 1}
            aria-valuenow={clampedActive ?? coords.length - 1}
            aria-valuetext={focusLabel || ariaSummary}
            tabindex="0"
            onpointerdown={onPointerScrub}
            onpointermove={onPointerScrub}
            onpointerleave={() => (activeIdx = null)}
            onkeydown={onKeyDown}
            onblur={() => (activeIdx = null)}
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="var(--lp-accent)" stop-opacity="0.26" />
                <stop offset="100%" stop-color="var(--lp-accent)" stop-opacity="0.02" />
              </linearGradient>
            </defs>

            {#each yTicks as tick (tick)}
              {@const ty = PAD_T + plotH - (tick / yMax) * plotH}
              <line class="cg-grid" x1={PAD_L} y1={ty} x2={W - PAD_R} y2={ty} />
            {/each}

            <path class="cg-area" d={areaPath} fill={`url(#${gradId})`} />
            <path class="cg-line cg-line-full" d={linePath} />

            {#if focusCoord}
              <line class="cg-scrub" x1={focusCoord.x} y1={PAD_T} x2={focusCoord.x} y2={PAD_T + plotH} />
              <circle class="cg-halo" cx={focusCoord.x} cy={focusCoord.y} r="7" />
              <circle class="cg-dot" cx={focusCoord.x} cy={focusCoord.y} r="4" />
            {:else}
              <circle class="cg-halo" cx={coords[coords.length - 1]!.x} cy={coords[coords.length - 1]!.y} r="6.5" />
              <circle class="cg-dot" cx={coords[coords.length - 1]!.x} cy={coords[coords.length - 1]!.y} r="3.5" />
            {/if}
          </svg>

          <div class="cg-x-axis" aria-hidden="true">
            <span>{formatDate(firstPt.date)}</span>
            {#if midPt}<span>{formatDate(midPt.date)}</span>{/if}
            <span>{formatDate(lastPt.date)}</span>
          </div>
        </div>
      </div>
    </section>
  {/if}
{/if}

<style>
  .cg-compact {
    display: grid;
    gap: 0.5rem;
    width: min(100%, 30rem);
    margin-top: 0.75rem;
    padding: 0.75rem 0.95rem 0.65rem;
    border: 1px solid var(--hair);
    border-radius: 6px;
    background: color-mix(in oklab, var(--fg) 4%, transparent);
    transition: border-color 0.15s ease;
  }
  :global(.hero-community-link:hover) .cg-compact,
  :global(.hero-community-link:focus-visible) .cg-compact {
    border-color: var(--lp-accent);
  }
  .cg-compact-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.35rem 0.75rem;
  }
  .cg-compact-head .cg-badge {
    margin-left: auto;
    white-space: nowrap;
  }
  .cg-compact-title {
    font-family: var(--lp-mono);
    font-size: 0.76rem;
    font-weight: 500;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .cg-compact-axis {
    display: flex;
    justify-content: space-between;
    font-family: var(--lp-mono);
    font-size: 0.76rem;
    color: var(--fg-2);
    font-variant-numeric: tabular-nums;
  }
  .cg-badge {
    display: inline-flex;
    align-items: center;
    padding: 0.12rem 0.5rem;
    border-radius: 999px;
    border: 1px solid color-mix(in oklab, var(--lp-accent) 45%, var(--hair));
    background: color-mix(in oklab, var(--lp-accent) 14%, transparent);
    font-family: var(--lp-mono);
    font-size: 0.76rem;
    font-weight: 600;
    color: var(--fg);
    font-variant-numeric: tabular-nums;
  }
  .cg-svg {
    width: 100%;
    height: auto;
    display: block;
    overflow: visible;
  }
  .cg-line {
    fill: none;
    stroke: var(--lp-accent);
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .cg-line-full {
    stroke-width: 2.5;
  }
  .cg-halo {
    fill: var(--lp-accent);
    fill-opacity: 0.24;
  }
  .cg-dot {
    fill: var(--lp-accent);
  }
  .cg-full {
    margin-top: 1.75rem;
    padding: clamp(0.95rem, 2.2vw, 1.5rem);
    background: var(--card);
    border: 1px solid var(--hair);
    display: grid;
    gap: 0.75rem;
  }
  .cg-full-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem 1rem;
  }
  .cg-full-meta {
    display: grid;
    gap: 0.35rem;
  }
  .cg-full-title {
    margin: 0;
    font-family: var(--lp-mono);
    font-size: 0.8rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--fg);
  }
  .cg-pills {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.75rem;
  }
  .cg-since {
    font-family: var(--lp-mono);
    font-size: 0.78rem;
    color: var(--fg-2);
  }
  .cg-ranges {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }
  .cg-range-btn {
    min-height: 44px;
    min-width: 44px;
    padding: 0.3rem 0.75rem;
    border: 1px solid var(--hair);
    border-radius: 999px;
    background: transparent;
    color: var(--fg-2);
    font-family: var(--lp-mono);
    font-size: 0.78rem;
    font-weight: 500;
    cursor: pointer;
    transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;
  }
  .cg-range-btn:hover {
    border-color: var(--lp-accent);
    color: var(--fg);
  }
  .cg-range-btn.is-active {
    border-color: var(--lp-accent);
    background: color-mix(in oklab, var(--lp-accent) 14%, transparent);
    color: var(--fg);
    font-weight: 600;
  }
  .cg-range-btn:focus-visible,
  .cg-svg-full:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .cg-readout {
    margin: 0;
    font-family: var(--lp-mono);
    font-size: 0.8rem;
    color: var(--fg-2);
    font-variant-numeric: tabular-nums;
  }
  .cg-plot-frame {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 0.55rem;
    align-items: stretch;
  }
  .cg-y-axis {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 0.2rem 0 1.65rem;
    text-align: right;
    font-family: var(--lp-mono);
    font-size: 0.76rem;
    line-height: 1;
    color: var(--fg-2);
    font-variant-numeric: tabular-nums;
  }
  .cg-plot-body {
    display: grid;
    gap: 0.45rem;
    min-width: 0;
  }
  .cg-x-axis {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    font-family: var(--lp-mono);
    font-size: 0.76rem;
    line-height: 1.2;
    color: var(--fg-2);
    font-variant-numeric: tabular-nums;
  }
  .cg-svg-full {
    cursor: crosshair;
    touch-action: pan-y;
  }
  .cg-base {
    stroke: var(--hair);
    stroke-width: 1;
  }
  .cg-grid {
    stroke: var(--hair);
    stroke-dasharray: 3 4;
    stroke-width: 1;
  }
  .cg-scrub {
    stroke: var(--fg-2);
    stroke-opacity: 0.55;
    stroke-dasharray: 3 3;
    stroke-width: 1;
  }
  @media (prefers-reduced-motion: reduce) {
    .cg-compact,
    .cg-range-btn {
      transition: none;
    }
  }
</style>
