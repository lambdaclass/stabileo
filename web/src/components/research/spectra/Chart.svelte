<script lang="ts">
  import { num } from '../shell/format';

  type Series = { points: [number, number][]; label: string; tone: 'accent' | 'muted' | 'warn' | 'good'; dashed?: boolean };
  type Props = { series: Series[]; xLabel: string; yLabel: string; equal?: boolean; height?: number; testid?: string };
  let { series, xLabel, yLabel, equal = false, height = 220, testid }: Props = $props();
  let measured = $state(360);
  const W = $derived(Math.max(240, measured || 360));
  const pad = { l: 52, r: 10, t: 10, b: 34 };
  const all = $derived(series.flatMap(s => s.points));
  const box = $derived.by(() => {
    let [x0, x1] = [Math.min(...all.map(p => p[0])), Math.max(...all.map(p => p[0]))];
    let [y0, y1] = [Math.min(0, ...all.map(p => p[1])), Math.max(...all.map(p => p[1]))];
    if (equal) {
      const m = Math.max(Math.abs(x0), Math.abs(x1), Math.abs(y0), Math.abs(y1)) * 1.05;
      [x0, x1, y0, y1] = [-m, m, -m, m];
    }
    if (x1 === x0) x1 = x0 + 1;
    if (y1 === y0) y1 = y0 + 1;
    return { x0, x1, y0, y1 };
  });
  const sx = (x: number) => pad.l + (x - box.x0) / (box.x1 - box.x0) * (W - pad.l - pad.r);
  const sy = (y: number) => height - pad.b - (y - box.y0) / (box.y1 - box.y0) * (height - pad.t - pad.b);
  const ticks = (a: number, b: number) => Array.from({ length: 5 }, (_, i) => a + (b - a) * i / 4);
  const fmt = (v: number) => num(v, { sig: 3 });
</script>

<figure class="chart" data-testid={testid} bind:clientWidth={measured}>
  <svg viewBox="0 0 {W} {height}" role="img" aria-label="{yLabel} / {xLabel}">
    {#each ticks(box.y0, box.y1) as y}<line class="grid" x1={pad.l} x2={W - pad.r} y1={sy(y)} y2={sy(y)} /><text class="tick" x={pad.l - 4} y={sy(y) + 4} text-anchor="end">{fmt(y)}</text>{/each}
    {#each ticks(box.x0, box.x1) as x}<text class="tick" x={sx(x)} y={height - pad.b + 14} text-anchor="middle">{fmt(x)}</text>{/each}
    {#each series as s}
      <polyline class="line {s.tone}" class:dashed={s.dashed} points={s.points.map(p => `${sx(p[0])},${sy(p[1])}`).join(' ')} />
    {/each}
    <text class="label" x={(pad.l + W - pad.r) / 2} y={height - 4} text-anchor="middle">{xLabel}</text>
  </svg>
  <figcaption>{yLabel} · {#each series as s, i}<span class="key {s.tone}" class:dashed={s.dashed}>{s.label}</span>{i < series.length - 1 ? ' · ' : ''}{/each}</figcaption>
</figure>

<style>
  .chart { margin: 0; }
  svg { width: 100%; height: auto; display: block; }
  .grid { stroke: var(--hair); stroke-width: 1; }
  .tick, .label { fill: var(--fg-2); font-size: 12px; }
  .line { fill: none; stroke-width: 2; }
  .accent { stroke: var(--accent, #f59e0b); color: var(--accent, #f59e0b); }
  .muted { stroke: var(--fg-2); color: var(--fg-2); }
  .warn { stroke: var(--st-red-text); color: var(--st-red-text); }
  .good { stroke: var(--st-green-text); color: var(--st-green-text); }
  .dashed { stroke-dasharray: 5 4; }
  figcaption { font-size: max(12px, .8rem); color: var(--fg-2); }
  .key { font-weight: 600; }
</style>
