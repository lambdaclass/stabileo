<script lang="ts" module>
  export type PlotLine = { points: readonly (readonly [number, number])[]; tone: string; name: string; /** Paints what is under it. */ area?: boolean; dashed?: boolean };
</script>
<script lang="ts">
  import { areaPath, linePath, type Pt } from './draw';
  import { clamp } from './frame';
  import Handle from './Handle.svelte';
  import { fixed } from './units';

  let { title, width, height = 210, xs, ys, xUnit, yUnit, lines, limit, at, grip, testid }: {
    title: string; width: number; height?: number; xs: readonly [number, number]; ys: readonly [number, number]; xUnit: string; yUnit: string;
    lines: readonly PlotLine[];
    /** A level with its wrong side painted. */
    limit?: { v: number; text: string; wrong: 'above' | 'below' };
    at: { x: number; y: number; text: string; tone: string; /** Writes the text under the point, where a rising curve leaves room. */ under?: boolean } | null;
    /** Lets the reader drag the point; `place` gets where it is dragged to, in the units of the axes. */
    grip?: { label: string; text: string; axis: 'x' | 'both'; start: () => void; end: () => void; place: (x: number, y: number) => void; nudge: (dx: number, dy: number, large: boolean) => void };
    testid?: string;
  } = $props();
  const uid = $props.id();

  const left = $derived(width < 560 ? 40 : 52), right = 18, top = 12, bottom = 26;
  const x = $derived((v: number) => left + (width - left - right) * (v - xs[0]) / (xs[1] - xs[0]));
  const y = $derived((v: number) => height - bottom - (height - top - bottom) * (v - ys[0]) / (ys[1] - ys[0]));
  const back = $derived((px: number, py: number) => [xs[0] + (px - left) / (width - left - right) * (xs[1] - xs[0]), ys[0] + (height - bottom - py) / (height - top - bottom) * (ys[1] - ys[0])] as const);
  function ticks(from: number, to: number, count: number): number[] {
    const raw = (to - from) / count, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(k => k * p).find(v => v >= raw * (1 - 1e-9))!;
    const first = Math.ceil(from / step - 1e-9);
    return Array.from({ length: Math.floor(to / step + 1e-9) - first + 1 }, (_, k) => Number(((first + k) * step).toPrecision(12)));
  }
  const drawn = $derived(lines.map(l => ({ ...l, path: l.points.map(([a, b]): Pt => [x(a), y(clamp(b, ys[0] - (ys[1] - ys[0]), ys[1] + 3 * (ys[1] - ys[0])))]) })));
  const spot = $derived(at ? { x: clamp(x(at.x), left, width - right), y: clamp(y(at.y), top, height - bottom) } : null);
</script>

{#snippet dot()}
  <circle r="7" style:fill={at!.tone} class="dot" />
  <text x={spot!.x > width * 0.72 ? -12 : 12} y={at!.under || spot!.y < 34 ? 20 : -10} text-anchor={spot!.x > width * 0.72 ? 'end' : 'start'} class="strong">{at!.text}</text>
{/snippet}

<div class="plot">
  <p class="legend"><b>{title}</b>{#each lines as l (l.name)}<span><i style:--c={l.tone} class:dashed={l.dashed}></i>{l.name}</span>{/each}</p>
  <svg class="stage" viewBox="0 0 {width} {height}" {height} role="group" aria-label={title} data-testid={testid}>
    <defs><clipPath id={uid}><rect x={left} y={top} width={Math.max(0, width - left - right)} height={height - top - bottom} /></clipPath></defs>
    {#each ticks(xs[0], xs[1], width < 560 ? 5 : 8) as v (v)}<path class="grid" d="M{x(v)} {top}V{height - bottom}" />{@const last = x(v) > width - right - 14}<text x={last ? width - 6 : x(v)} y={height - bottom + 16} text-anchor={last ? 'end' : 'middle'}>{fixed(v, 2)}{last ? ` ${xUnit}` : ''}</text>{/each}
    {#each ticks(ys[0], ys[1], 4) as v (v)}<path class="grid" d="M{left} {y(v)}H{width - right}" /><text x={left - 6} y={y(v) + 4} text-anchor="end">{fixed(v, 2)}</text>{/each}
    <text x={left - 6} y={top + 17} text-anchor="end">{yUnit}</text>
    <g clip-path="url(#{uid})">
      {#if limit}{@const edge = y(limit.v)}<rect class="wrong" x={left} y={limit.wrong === 'above' ? top : edge} width={Math.max(0, width - left - right)} height={Math.max(0, limit.wrong === 'above' ? edge - top : height - bottom - edge)} /><path class="limit" d="M{left} {edge}H{width - right}" />{/if}
      {#each drawn as l (l.name)}
        {#if l.area}<path class="under" style:fill={l.tone} d={areaPath(l.path, height - bottom)} />{/if}
        <path class="line" class:dashed={l.dashed} style:stroke={l.tone} d={linePath(l.path)} />
      {/each}
    </g>
    {#if limit}<text x={width - right - 4} y={y(limit.v) + (limit.wrong === 'above' ? 14 : -6)} text-anchor="end" class="strong">{limit.text}</text>{/if}
    {#if at && spot}
      <path class="drop" d="M{spot.x} {spot.y}V{height - bottom}" />
      {#if grip}
        <Handle x={spot.x} y={spot.y} axis={grip.axis} hit={22} label={grip.label} value={at.x} min={xs[0]} max={xs[1]} valuetext={grip.text} testid={testid ? `${testid}-point` : undefined}
          start={grip.start} end={grip.end} move={to => { const [a, b] = back(to.x, to.y); grip.place(clamp(a, xs[0], xs[1]), clamp(b, ys[0], ys[1])); }} nudge={grip.nudge}>{@render dot()}</Handle>
      {:else}<g transform="translate({spot.x} {spot.y})">{@render dot()}</g>{/if}
    {/if}
  </svg>
</div>

<style>
  .plot { border-top: 1px solid var(--hair); }
  .legend { margin: 0; padding: .5rem .8rem .1rem; }
  .legend b { color: var(--fg); font-weight: 500; }
  .legend i.dashed { background: repeating-linear-gradient(90deg, var(--c) 0 5px, transparent 5px 8px); }
  .grid { stroke: var(--fg-2); opacity: .16; fill: none; }
  .line { fill: none; stroke-width: 2.2; stroke-linejoin: round; }
  .line.dashed { stroke-dasharray: 6 5; stroke-width: 1.6; }
  .under { opacity: .16; }
  .wrong { fill: var(--st-danger); opacity: .13; }
  .limit { stroke: var(--st-danger); stroke-width: 1.4; stroke-dasharray: 5 4; fill: none; }
  .drop { stroke: var(--fg-2); stroke-dasharray: 3 3; fill: none; }
  .dot { stroke: var(--stage-bg); stroke-width: 2; }
</style>
