<script lang="ts">
  /**
   * Lines on one shared y axis. Reference series are drawn first as a wide translucent underlay and
   * ours on top as a thin line, so agreement reads as a line inside a halo. A legend and a data table
   * sit below the plot; a crosshair tooltip reads every series at the nearest x.
   */
  import { tick, type Snippet } from 'svelte';
  import { chartReadout } from './chart-readout';
  import { chartStrings } from '../shell/chart-strings';
  import type { Series } from './protocol';
  import { num, tickDecimals } from '../shell/format';

  type Label = { x: number; y: number; text: string; anchor?: 'start' | 'middle' | 'end'; dy?: number };
  let {
    series,
    scatter,
    xLabel,
    yLabel,
    height = 260,
    marker = null,
    markerLabel = '',
    labels = [],
    log = false,
    rules = [],
    ariaLabel = null,
    point = null,
    nearest = 'x',
    dataTable = false,
    scrubber = false,
    xFrom = 0,
    xExact = false,
  }: {
    series: Series[];
    scatter?: Snippet<[Series, (v: number) => number, (v: number) => number]>;
    xLabel: string;
    yLabel: string;
    height?: number;
    /** An x to mark with a vertical rule (the step shown in the viewer). */
    marker?: number | null;
    markerLabel?: string;
    labels?: Label[];
    /** A log10 y axis (for differences spanning orders of magnitude). */
    log?: boolean;
    /** Horizontal reference rules (tolerances), drawn dashed with their label. */
    rules?: { y: number; text: string }[];
    ariaLabel?: string | null;
    /** A point to mark on the curve itself, for paths that turn back in x. */
    point?: [number, number] | null;
    /** 'xy' reads the point nearest the pointer in both directions, so a path that turns back in x reads one branch. */
    nearest?: 'x' | 'xy';
    /** A legend and a data table below the plot. */
    dataTable?: boolean;
    /** A range input that moves the readout along the first series from the keyboard or by touch. */
    scrubber?: boolean;
    /** Where the x axis starts; the default keeps the origin in view. */
    xFrom?: number;
    /** Ends the x axis where the data end instead of at the next round tick. */
    xExact?: boolean;
  } = $props();

  const strings = $derived(chartStrings());
  let width = $state(600);
  let readIndex = $state(0);
  let hoverX = $state<number | null>(null);
  let hoverY = $state(0);
  function readAt(index: number) {
    const p = series[0]?.points[index];
    hoverX = p?.[0] ?? null;
    if (p) hoverY = sy(p[1]);
  }
  const M = { l: 48, r: 28, t: 22, b: 36 };

  function inside(node: SVGTextElement, _layout: unknown) {
    const fit = () => {
      node.setAttribute('dx', '0');
      const box = node.getBBox();
      node.setAttribute('dx', String(box.x < 0 ? -box.x : Math.min(0, width - box.x - box.width)));
    };
    tick().then(fit);
    return { update: () => tick().then(fit) };
  }

  function niceTicks(lo: number, hi: number, n = 5): { ticks: number[]; step: number } {
    if (!(hi > lo)) return { ticks: [lo, lo + 1], step: 1 };
    const raw = (hi - lo) / n;
    const p = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw) ?? raw;
    const first = Math.floor(lo / step + 1e-9) * step;
    const last = Math.ceil(hi / step - 1e-9) * step;
    const out: number[] = [];
    for (let v = first; v <= last + step * 1e-6; v += step) out.push(Number(v.toPrecision(12)));
    return { ticks: out, step };
  }

  const ty = (v: number) => (log ? Math.log10(Math.max(v, 1e-300)) : v);
  const all = $derived(series.flatMap((s) => s.points).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]) && (!log || p[1] > 0)));
  const xHi = $derived(Math.max(-Infinity, ...all.map((p) => p[0])));
  const xRound = $derived(niceTicks(xFrom, xHi > xFrom ? xHi : xFrom + 1));
  const cut = $derived(xExact && xHi > xFrom);
  const xt = $derived(cut ? { ...xRound, ticks: xRound.ticks.filter((t) => t <= xHi * (1 + 1e-9)) } : xRound);
  const yVals = $derived([...all.map((p) => ty(p[1])), ...rules.map((r) => ty(r.y))]);
  const yLo = $derived(log ? Math.floor(Math.min(...yVals)) : Math.min(0, ...yVals));
  const yHi = $derived(log ? Math.ceil(Math.max(...yVals)) : Math.max(1e-12, ...yVals));
  /* Plain numbers on the ticks; a common power of ten goes into the axis title. */
  const yExp = $derived(log ? 0 : (() => { const m = Math.max(Math.abs(yLo), Math.abs(yHi)); return m > 0 && (m < 1e-2 || m >= 1e4) ? Math.floor(Math.log10(m)) : 0; })());
  const yt = $derived(log ? { ticks: Array.from({ length: yHi - yLo + 1 }, (_, i) => yLo + i).filter((_, i, a) => a.length <= 6 || i % 2 === 0), step: 1 } : niceTicks(yLo / 10 ** yExp, (yHi + 0.04 * (yHi - yLo)) / 10 ** yExp));
  const x0 = $derived(xt.ticks[0]);
  const x1 = $derived(cut ? xHi : xt.ticks[xt.ticks.length - 1]);
  const y0 = $derived(log ? yt.ticks[0] : yt.ticks[0] * 10 ** yExp);
  const y1 = $derived(log ? Math.max(yHi, yt.ticks[yt.ticks.length - 1]) : yt.ticks[yt.ticks.length - 1] * 10 ** yExp);
  const sx = (x: number) => M.l + ((x - x0) / (x1 - x0 || 1)) * (width - M.l - M.r);
  const sy = (y: number) => M.t + (1 - (ty(y) - y0) / (y1 - y0 || 1)) * (height - M.t - M.b);
  const syRaw = (v: number) => M.t + (1 - (v - y0) / (y1 - y0 || 1)) * (height - M.t - M.b);
  const uid = $props.id();
  const clipId = `clip-${uid}`;

  /** A non-finite point breaks the line, so a series can leave a gap where it has no value. */
  function path(points: [number, number][]) {
    let move = true;
    let d = '';
    for (const p of points) {
      if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) { move = true; continue; }
      if (log && p[1] <= 0) continue;
      d += `${move ? 'M' : 'L'}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`;
      move = false;
    }
    return d;
  }
  const ordered = $derived([...series].sort((a, b) => Number(!!b.dashed) - Number(!!a.dashed)));

  const readout = $derived(chartReadout(series, hoverX, nearest === 'xy' ? (p) => Math.hypot(sx(p[0]) - sx(hoverX!), sy(p[1]) - hoverY) : undefined));
  const atMarker = $derived(
    marker === null ? [] : series.filter((s) => !s.dashed).map((s) => ({ s, p: s.points.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])).reduce<[number, number] | null>((b, p) => (!b || Math.abs(p[0] - marker!) < Math.abs(b[0] - marker!) ? p : b), null) })),
  );

  function onMove(e: PointerEvent) {
    const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    const px = e.clientX - r.left;
    hoverY = e.clientY - r.top;
    hoverX = px < M.l || px > width - M.r ? null : x0 + ((px - M.l) / (width - M.l - M.r)) * (x1 - x0);
  }
  const fmtX = (v: number) => num(v, { dp: tickDecimals(xt.step) });
  const fmtY = (t: number) => (log ? '' : num(t, { dp: tickDecimals(yt.step) }));
  const fmtVal = (v: number) => num(v, { sig: 4 });
</script>

<div class="chart" bind:clientWidth={width}>
  <svg {width} {height} viewBox="0 0 {width} {height}" role="img" aria-label={ariaLabel || strings.axes.replace('{y}', yLabel).replace('{x}', xLabel)} onpointerdown={onMove} onpointermove={onMove} onpointerleave={() => (hoverX = null)}>
    <text x={M.l + 4} y={11} class="label" text-anchor="start">{yLabel}{#if yExp}&#8201;(×10<tspan baseline-shift="super" font-size="12px">{num(yExp, {})}</tspan>){/if}</text>
    {#each yt.ticks as t (t)}
      {@const yy = log ? syRaw(t) : sy(t * 10 ** yExp)}
      <line x1={M.l} x2={width - M.r} y1={yy} y2={yy} class="grid" />
      {#if log}
        <text x={M.l - 6} y={yy} class="tick" text-anchor="end" dominant-baseline="middle">10<tspan baseline-shift="super" font-size="12px">{num(t, {})}</tspan></text>
      {:else}
        <text x={M.l - 6} y={yy} class="tick" text-anchor="end" dominant-baseline="middle">{fmtY(t)}</text>
      {/if}
    {/each}
    {#each xt.ticks as t, i (t)}
      <text x={sx(t)} y={height - M.b + 15} class="tick" text-anchor={i === xt.ticks.length - 1 && width - M.r - sx(t) < 12 ? 'end' : i === 0 ? 'start' : 'middle'}>{fmtX(t)}</text>
    {/each}
    {#if !log}<line x1={M.l} x2={width - M.r} y1={sy(0)} y2={sy(0)} class="axis" />{/if}
    <text x={width - M.r} y={height - 3} class="label" text-anchor="end">{xLabel}</text>
    {#each rules as r (r.text)}
      <line x1={M.l} x2={width - M.r} y1={sy(r.y)} y2={sy(r.y)} class="rule" />
      <text x={width - M.r} y={sy(r.y) - 4} class="tick" text-anchor="end">{r.text}</text>
    {/each}
    <defs><clipPath id={clipId}><rect x={M.l} y={M.t - 6} width={Math.max(0, width - M.l - M.r)} height={Math.max(0, height - M.t - M.b + 12)} /></clipPath></defs>
    <g clip-path="url(#{clipId})">
      {#each ordered as s (s.name)}
        {#if s.markers && scatter}
          {@render scatter(s, sx, sy)}
        {:else if s.dashed}
          <path d={path(s.points)} fill="none" style:stroke={s.color} stroke-width="6" stroke-opacity="0.35" stroke-linecap="round" stroke-linejoin="round" />
        {:else}
          <path d={path(s.points)} fill="none" style:stroke={s.color} stroke-width="1.75" stroke-linejoin="round" />
        {/if}
      {/each}
      {#if marker !== null}
        <line x1={sx(marker)} x2={sx(marker)} y1={M.t} y2={height - M.b} class="marker" data-marker={marker} />
        {#each atMarker as m (m.s.name)}
          {#if m.p}<circle cx={sx(m.p[0])} cy={sy(m.p[1])} r="4" style:fill={m.s.color} stroke="var(--st-surface, #0f1e2b)" stroke-width="2" />{/if}
        {/each}
      {/if}
      {#if readout}
        <line x1={sx(readout.x)} x2={sx(readout.x)} y1={M.t} y2={height - M.b} class="cross" />
      {/if}
    </g>
    {#if point}
      <circle cx={sx(point[0])} cy={sy(point[1])} r="5" style:fill={series.find((s) => !s.dashed)?.color ?? 'var(--fg)'} stroke="var(--st-surface, #0f1e2b)" stroke-width="2" data-testid="chart-point" />
    {/if}
    {#if marker !== null && markerLabel}
      <text x={sx(marker)} y={M.t - 6} class="tick" text-anchor="middle">{markerLabel}</text>
    {/if}
    {#each labels as l (l.text)}
      <text x={sx(l.x)} y={sy(l.y) + (l.dy ?? -8)} class="dlabel" text-anchor={l.anchor ?? 'start'} use:inside={[l.text, l.x, l.y, width]}>{l.text}</text>
    {/each}
  </svg>
  {#if dataTable}
  <ul class="legend">{#each series as s}<li><span class="sw" style:background={s.color}></span>{s.name}</li>{/each}</ul>
  <details><summary>{strings.table}</summary>
    {#each series as s}<table><caption>{s.name}</caption><thead><tr><th>{xLabel}</th><th>{yLabel}</th></tr></thead><tbody>
      {#each s.points as p}<tr><td>{fmtVal(p[0])}</td><td>{fmtVal(p[1])}</td></tr>{/each}
    </tbody></table>{/each}
  </details>
  {/if}
  {#if scrubber}
  <input type="range" min="0" max={Math.max(0, (series[0]?.points.length ?? 1) - 1)} bind:value={readIndex}
    aria-label={xLabel} oninput={(e) => readAt(e.currentTarget.valueAsNumber)}
    onfocus={() => readAt(readIndex)} />
  {/if}
  {#if readout}
    <div aria-live="polite" class="readout" style:left="{Math.max(0, Math.min(sx(readout.x) + 10, width - 230))}px">
      <div class="rx">{xLabel}: {fmtVal(readout.x)}</div>
      {#each readout.rows as r (r.s.name)}
        {#if r.p}<div><span class="sw" style:background={r.s.color}></span>{r.s.name}: {#if readout.ownX}{fmtVal(r.p[0])}, {/if}{fmtVal(r.p[1])}</div>{/if}
      {/each}
    </div>
  {/if}
</div>

<style>
  .legend { list-style: none; padding: 0; font-size: max(12px, var(--rs-micro)); }
  summary { min-height: 44px; cursor: pointer; display: flex; align-items: center; font-size: max(12px, var(--rs-micro)); }
  table { width: 100%; table-layout: fixed; overflow-wrap: anywhere; font-size: max(12px, var(--rs-micro)); }
  .chart {
    position: relative;
    width: 100%;
  }
  input { width: 100%; height: 44px; }
  svg {
    display: block;
    overflow: visible;
  }
  .grid {
    stroke: var(--rs-plot-grid);
    stroke-width: 1;
  }
  .axis {
    stroke: var(--rs-plot-axis);
    stroke-width: 1;
  }
  .rule {
    stroke: var(--st-warn);
    stroke-dasharray: 4 3;
  }
  .marker {
    stroke: var(--fg-2);
    stroke-dasharray: 2 3;
  }
  .cross {
    stroke: var(--fg-2);
  }
  .tick {
    fill: var(--fg-2);
    font: max(12px, var(--rs-micro)) var(--st-sans);
    font-variant-numeric: tabular-nums;
  }
  .label {
    fill: var(--fg-2);
    font: max(12px, var(--rs-micro)) var(--st-sans);
  }
  .dlabel {
    fill: var(--fg);
    font: max(12px, var(--rs-micro)) var(--st-sans);
  }
  .readout {
    position: relative;
    left: 0 !important;
    pointer-events: none;
    background: var(--lp-ground, #0c1620);
    border: 1px solid var(--hair);
    color: var(--fg);
    font: max(12px, var(--rs-micro)) / 1.5 var(--st-sans);
    font-variant-numeric: tabular-nums;
    padding: 0.35rem 0.55rem;
    border-radius: 3px;
    white-space: normal;
    overflow-wrap: anywhere;
    box-sizing: border-box;
    width: 230px;
    max-width: 100%;
  }
  .rx {
    color: var(--fg-2);
  }
  .sw {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    margin-right: 0.4rem;
  }
</style>
