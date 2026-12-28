<script lang="ts">
  import { areaPath, linePath, type Pt } from './draw';

  type Mark = { x: number; v: number; text: string; /** Writes the text on the axis side of the curve. */ inner?: boolean };
  let { points, x, top, height, width, title, tone, marks = [], down = false, cursor = null }: {
    /** Position along the beam and value, in the same units as `x`. */
    points: readonly (readonly [number, number])[]; x: (m: number) => number;
    top: number; height: number; width: number; title: string; tone: string; marks?: readonly Mark[];
    /** Draws positive values under the axis: moments on the side in tension. */
    down?: boolean; cursor?: number | null;
  } = $props();

  const LABEL = 17;
  const span = $derived.by(() => {
    let low = 0, high = 0;
    for (const [, v] of points) { low = Math.min(low, down ? -v : v); high = Math.max(high, down ? -v : v); }
    return { low, high };
  });
  const scale = $derived((height - 2 * LABEL - 12) / Math.max(span.high - span.low, 1e-12));
  const flat = $derived(span.high - span.low < 1e-12);
  const base = $derived(flat ? top + height / 2 : top + LABEL + 12 + span.high * scale);
  const y = $derived((v: number) => (flat ? base : base - (down ? -v : v) * scale));
  const drawn = $derived(points.map(([m, v]): Pt => [x(m), y(v)]));
  const inside = (px: number) => Math.min(width - 34, Math.max(34, px));
  /** East Asian characters take the width of two others. */
  const named = $derived(7.3 * [...title].reduce((sum, c) => sum + (c >= '\u1100' ? 1.7 : 1), 0));
  /** A mark written over the title moves to its right. */
  const clear = $derived((px: number, py: number) => (py < top + 26 && inside(px) - 30 < 14 + named ? 8 + named + 40 : inside(px)));
  const under = $derived((v: number) => (down ? v > 0 : v < 0));
</script>

<g class="strip" style:--strip={tone}>
  <text x="8" y={top + 12} class="name">{title}</text>
  <path d={areaPath(drawn, base)} class="area" />
  <path d={linePath([[x(points[0]?.[0] ?? 0), base], [x(points[points.length - 1]?.[0] ?? 0), base]])} class="axis" />
  <path d={linePath(drawn)} class="curve" />
  {#if cursor !== null}<path d="M{x(cursor)} {top + 14}V{top + height - 2}" class="cursor" />{/if}
  {#each marks as mark}
    <circle cx={x(mark.x)} cy={y(mark.v)} r="3.2" class="dot" />
    {@const at = y(mark.v) + (under(mark.v) !== !!mark.inner ? 15 : -7)}
    <text x={clear(x(mark.x), at)} y={at} text-anchor="middle" class="strong">{mark.text}</text>
  {/each}
</g>

<style>
  .area { fill: var(--strip); opacity: .22; }
  .curve { fill: none; stroke: var(--strip); stroke-width: 2; stroke-linejoin: round; }
  .axis { stroke: var(--fg-2); stroke-width: 1; fill: none; }
  .dot { fill: var(--strip); }
  .cursor { stroke: var(--fg-2); stroke-dasharray: 3 3; fill: none; }
</style>
