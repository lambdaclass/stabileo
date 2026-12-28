<script lang="ts">
  import { i18n } from '../../../lib/i18n';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { extent, roundTicks, tickDecimals, type Plot } from '../../../lib/rc-sheets/interaction-view';

  let { plot, title, selected, names, onpick, onhover }: {
    plot: Plot; title: string; selected: number; names: (at: number) => string;
    onpick: (at: number) => void; onhover: (at: number | null) => void;
  } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const W = 270, H = 230, L = 44, R = 10, T = 18, B = 28;
  const e = $derived(extent(plot));
  const xs = $derived(roundTicks(e.x0, e.x1, 4)), ys = $derived(roundTicks(e.y0, e.y1, 5));
  const X = (x: number) => L + ((x - e.x0) / (e.x1 - e.x0)) * (W - L - R);
  const Y = (y: number) => T + ((e.y1 - y) / (e.y1 - e.y0)) * (H - T - B);
  const path = $derived(plot.line.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(''));
  const area = $derived(plot.line.length ? `${path}${plot.key === 'ring' && e.x0 === 0 && e.y0 === 0 ? `L${X(0)},${Y(0)}` : ''}Z` : '');
  const yUnit = $derived(plot.key === 'ring' ? 'kN·m' : 'kN');
  /** The chosen one last, over the others. */
  const points = $derived([...plot.points].sort((a, b) => Number(a.at === selected) - Number(b.at === selected)));
</script>

<figure class="rip" data-testid="rc-interaction-plot" data-plot={plot.key}>
  <figcaption>{title}</figcaption>
  <svg viewBox="0 0 {W} {H}" width={W} height={H} role="img" aria-label={title}>
    {#each xs as v (v)}
      <line x1={X(v)} y1={T} x2={X(v)} y2={H - B} class="grid" class:zero={v === 0} />
      <text x={X(v)} y={H - B + 12} class="tick mid">{fmt(v, tickDecimals(xs))}</text>
    {/each}
    {#each ys as v (v)}
      <line x1={L} y1={Y(v)} x2={W - R} y2={Y(v)} class="grid" class:zero={v === 0} />
      <text x={L - 5} y={Y(v) + 3} class="tick end">{fmt(v, tickDecimals(ys))}</text>
    {/each}
    <text x={L - 5} y={11} class="axis end">{plot.y}</text>
    <text x={L} y={11} class="unit">{yUnit}</text>
    <text x={W - R} y={H - 3} class="axis end">{plot.x} <tspan class="unit">kN·m</tspan></text>
    <path d={area} class="fill" />
    <path d={path} class="curve" data-testid="rc-interaction-curve" />
    {#each points as p (p.at)}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <g class="pt" class:bad={!p.ok} class:on={p.at === selected} onclick={() => onpick(p.at)} onpointerenter={() => onhover(p.at)} onpointerleave={() => onhover(null)} data-testid="rc-interaction-point" data-at={p.at}>
        <title>{names(p.at)}</title>
        <circle cx={X(p.x)} cy={Y(p.y)} r="9" class="hit" />
        <circle cx={X(p.x)} cy={Y(p.y)} r={p.at === selected ? 5 : 3} class="dot" />
      </g>
    {/each}
  </svg>
</figure>

<style>
  .rip { margin: 0; min-width: 0; }
  figcaption { font-size: 0.74rem; font-weight: 600; color: var(--st-text-2); padding-left: 4px; }
  svg { display: block; max-width: 100%; height: auto; }
  .grid { stroke: var(--st-hair); stroke-width: 1; }
  .grid.zero { stroke: var(--st-text-3); }
  .tick, .axis, .unit { font-size: 9.5px; fill: var(--st-text-3); font-family: var(--st-mono); }
  .axis { font-weight: 600; fill: var(--st-text-2); }
  .unit { font-weight: 400; fill: var(--st-text-3); }
  .mid { text-anchor: middle; }
  .end { text-anchor: end; }
  .fill { fill: color-mix(in srgb, var(--st-text-2) 9%, transparent); }
  .curve { fill: none; stroke: var(--st-text-2); stroke-width: 2; stroke-linejoin: round; }
  .pt { cursor: pointer; }
  .hit { fill: transparent; }
  .dot { fill: var(--st-interactive); stroke: var(--st-surface-2); stroke-width: 1; }
  .pt:hover .dot { stroke: var(--st-text); }
  .pt.bad .dot { fill: var(--st-danger); }
  .pt.on .dot { stroke: var(--st-text); stroke-width: 2; }
</style>
