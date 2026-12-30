<script lang="ts">
  import { t, i18n } from '../../../lib/i18n';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import type { MomentCurvature } from '../../../lib/engine/moment-curvature-types';
  import { roundTicks, tickDecimals } from '../../../lib/rc-sheets/interaction-view';
  import { eventsOf, pointAt, type MarkedPoint } from '../../../lib/rc-sheets/moment-curvature/view';

  let { curve, demand = null, title }: { curve: MomentCurvature; demand?: number | null; title: string } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const W = 420, H = 250, L = 50, R = 12, T = 18, B = 30;
  const events = $derived(eventsOf(curve));
  const ideal = $derived(curve.bilinear);
  const xMax = $derived(Math.max(1e-9, ...curve.points.map((p) => p.curvature)) * 1000 * 1.04);
  const yMax = $derived(Math.max(1e-9, demand ?? 0, ideal?.moment ?? 0, ...curve.points.map((p) => p.moment)) * 1.08);
  const yMin = $derived(Math.min(0, ...curve.points.map((p) => p.moment)));
  const xs = $derived(roundTicks(0, xMax, 6)), ys = $derived(roundTicks(yMin, yMax, 5));
  const X = (k: number) => L + ((k * 1000) / xMax) * (W - L - R);
  const Y = (m: number) => T + ((yMax - m) / (yMax - yMin)) * (H - T - B);
  const line = (pts: ReadonlyArray<readonly [number, number]>) => pts.map(([k, m], i) => `${i ? 'L' : 'M'}${X(k).toFixed(1)},${Y(m).toFixed(1)}`).join('');
  const path = $derived(line(curve.points.map((p) => [p.curvature, p.moment])));
  const straight = $derived(ideal ? line([[0, curve.points[0]?.moment ?? 0], [ideal.yieldCurvature, ideal.moment], [Math.max(ideal.ultimateCurvature, ideal.yieldCurvature), ideal.moment]]) : '');
  /** Their numbers go under the curve, clear of the axis it climbs beside. */
  const rising = (e: MarkedPoint) => e.event === 'cracking' || e.event === 'firstYield';
  let over = $state<number | null>(null);
  const read = $derived(over === null ? null : pointAt(curve.points, over));
  function follow(e: PointerEvent & { currentTarget: SVGSVGElement }) {
    const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W, last = curve.points.at(-1)?.curvature ?? 0;
    over = Math.min(last, Math.max(0, (((x - L) / (W - L - R)) * xMax) / 1000));
  }
</script>

<figure class="rmp">
  <svg viewBox="0 0 {W} {H}" width={W} height={H} role="img" aria-label={title} onpointermove={follow} onpointerleave={() => (over = null)} data-testid="rc-curvature-plot">
    {#each xs as v (v)}
      <line x1={X(v / 1000)} y1={T} x2={X(v / 1000)} y2={H - B} class="grid" class:zero={v === 0} />
      <text x={X(v / 1000)} y={H - B + 12} class="tick mid">{fmt(v, tickDecimals(xs))}</text>
    {/each}
    {#each ys as v (v)}
      <line x1={L} y1={Y(v)} x2={W - R} y2={Y(v)} class="grid" class:zero={v === 0} />
      <text x={L - 5} y={Y(v) + 3} class="tick end">{fmt(v, tickDecimals(ys))}</text>
    {/each}
    <text x={L - 5} y={11} class="axis end">M</text>
    <text x={L} y={11} class="unit">kN·m</text>
    <text x={W - R} y={H - 4} class="axis end">φ <tspan class="unit">10⁻³/m</tspan></text>
    {#if demand}
      <line x1={L} y1={Y(demand)} x2={W - R} y2={Y(demand)} class="demand" data-testid="rc-curvature-demand" />
      <text x={W - R} y={Y(demand) - 4} class="tick end">{t('rcSheets.mc.demand')}</text>
    {/if}
    {#if straight}<path d={straight} class="ideal" data-testid="rc-curvature-ideal" />{/if}
    <path d={path} class="curve" data-testid="rc-curvature-curve" />
    {#each events as e, i (e.event)}
      <g class="pt" data-testid="rc-curvature-event" data-event={e.event}>
        <circle cx={X(e.point.curvature)} cy={Y(e.point.moment)} r="3.5" class="dot" />
        <text x={X(e.point.curvature) + (rising(e) ? 9 : 0)} y={Y(e.point.moment) + (rising(e) ? 9 : -7)} class="tick mid">{i + 1}</text>
      </g>
    {/each}
    {#if read}
      <line x1={X(read.curvature)} y1={T} x2={X(read.curvature)} y2={H - B} class="cross" />
      <circle cx={X(read.curvature)} cy={Y(read.moment)} r="3" class="on" />
    {/if}
  </svg>
  <figcaption>
    {#if read}φ = {fmt(read.curvature * 1000, 2)}·10⁻³/m · M = {fmt(read.moment, 1)} kN·m · εc = {fmt(read.edgeStrain * 1000, 2)} ‰ · εs = {fmt(read.barStrain * 1000, 2)} ‰{:else}{t('rcSheets.mc.legend')}{/if}
  </figcaption>
</figure>

<style>
  .rmp { margin: 0; min-width: 0; }
  svg { display: block; max-width: 100%; height: auto; touch-action: pan-y; }
  figcaption { font-size: 0.68rem; color: var(--st-text-2); padding: 2px 4px 0; min-height: 1.4em; font-family: var(--st-mono); }
  .grid { stroke: var(--st-hair); stroke-width: 1; }
  .grid.zero { stroke: var(--st-text-3); }
  .tick, .axis, .unit { font-size: 9.5px; fill: var(--st-text-3); font-family: var(--st-mono); }
  .axis { font-weight: 600; fill: var(--st-text-2); }
  .unit { font-weight: 400; fill: var(--st-text-3); }
  .mid { text-anchor: middle; }
  .end { text-anchor: end; }
  .curve { fill: none; stroke: var(--st-interactive); stroke-width: 2; stroke-linejoin: round; }
  .ideal { fill: none; stroke: var(--st-text-3); stroke-width: 1.5; stroke-dasharray: 5 4; }
  .demand { stroke: var(--st-text-2); stroke-width: 1; stroke-dasharray: 2 3; }
  .cross { stroke: var(--st-text-3); stroke-width: 1; }
  .dot { fill: var(--st-surface-2); stroke: var(--st-text); stroke-width: 1.5; }
  .on { fill: var(--st-interactive); }
</style>
