<script lang="ts">
  import { arrowPath, linePath, type Pt } from '../kit/draw';
  import { clamp } from '../kit/frame';
  import Handle from '../kit/Handle.svelte';
  import { fixed, force, moment } from '../kit/units';
  import { tc } from '../kit/i18n';
  import type { ColumnDesign } from './column-design';
  import { COLUMN_LIMITS, type RcColumnState } from './state';

  let { s, d, width, height, onset, onhold, onrest }: {
    s: RcColumnState; d: ColumnDesign | null; width: number; height: number; onset: (patch: Partial<RcColumnState>) => void; onhold: () => void; onrest: () => void;
  } = $props();

  const PAD = $derived({ l: 56, r: 18, t: width < 560 ? 58 : 28, b: 40 });
  const STEPS = [1, 1.5, 2, 3, 4, 5, 6, 8, 10];
  /** A round number a little over `v`, so the axes stay still while the section changes under them. */
  const round = (v: number) => { const p = 10 ** Math.floor(Math.log10(Math.max(v, 1e-9))); return p * STEPS.find((q) => q * p >= v * (1 - 1e-9))!; };
  type View = { m: number; low: number; high: number };
  const fit = $derived.by((): View => {
    const curve = d?.curve ?? [];
    const m = Math.max(s.m, d?.needed ?? 0, ...curve.map((p) => p.m), 10), high = Math.max(s.n, curve[curve.length - 1]?.n ?? 0, 100);
    return { m: round(m * 1.12), high: round(high * 1.06), low: -round(Math.max(-(curve[0]?.n ?? 0), 0.04 * high)) };
  });
  let held = $state.raw<View | null>(null);
  const view = $derived(held ?? fit);
  const w = $derived(width - PAD.l - PAD.r), hh = $derived(height - PAD.t - PAD.b);
  const X = $derived((m: number) => PAD.l + (w * m) / view.m);
  const Y = $derived((n: number) => PAD.t + (hh * (view.high - n)) / (view.high - view.low));
  const curve = $derived((d?.curve ?? []).map((p): Pt => [X(p.m), Y(p.n)]));
  const inside = $derived(curve.length ? `${linePath(curve)}L${X(0)} ${curve[curve.length - 1][1]}L${X(0)} ${curve[0][1]}Z` : '');
  const ticks = $derived.by(() => {
    const step = round(view.high / 5);
    return Array.from({ length: Math.floor(view.high / step) + 1 }, (_, k) => k * step);
  });
  const across = $derived.by(() => { const step = round(view.m / 4); return Array.from({ length: Math.floor(view.m / step + 1e-9) }, (_, k) => (k + 1) * step); });
  const needed = $derived(d?.needed ?? null);
  const grows = $derived(needed !== null && X(needed) - X(s.m) > 14);
  const says = $derived(`${force(s.n)}, ${moment(s.m)}`);
  const place = (m: number, n: number) => onset({ m: clamp(Math.round(m), COLUMN_LIMITS.m[0], COLUMN_LIMITS.m[1]), n: clamp(Math.round(n / 10) * 10, COLUMN_LIMITS.n[0], COLUMN_LIMITS.n[1]) });
</script>

<svg class="stage" viewBox="0 0 {width} {height}" {width} {height} role="group" aria-label={tc('diagram')} data-testid="rc-interaction">
  {#each ticks as n}<path class="grid" d="M{X(0)} {Y(n)}H{X(view.m)}" /><text x={PAD.l - 6} y={Y(n) + 4} text-anchor="end">{fixed(n, 0)}</text>{/each}
  {#each across as m}<path class="grid" d="M{X(m)} {PAD.t}V{PAD.t + hh}" /><text x={X(m)} y={PAD.t + hh + 16} text-anchor="middle">{fixed(m, 0)}</text>{/each}
  <text x={PAD.l - 48} y={PAD.t - 12} class="name">{tc('axial')} (kN)</text>
  <text x={PAD.l + w} y={height - 7} text-anchor="end" class="name">{tc('moment')} (kN·m)</text>
  <path class="holds" class:over={d && !d.ok} d={inside} />
  <path class="edge" d={linePath(curve)} data-testid="rc-curve" />
  <path class="axis" d="M{X(0)} {PAD.t}V{PAD.t + hh}M{X(0)} {Y(0)}H{X(view.m)}" />
  {#if grows}
    <path class="second" d={arrowPath(X(s.m) + 9, Y(s.n), X(needed!), Y(s.n), 8)} data-testid="rc-second-order" />
    <text x={clamp(X(needed!), 60, width - 60)} y={Y(s.n) + 18} text-anchor="middle">{tc('slender')}</text>
  {/if}
  <Handle x={X(s.m)} y={Y(s.n)} label={tc('forcePoint')} value={s.n} min={COLUMN_LIMITS.n[0]} max={COLUMN_LIMITS.n[1]} valuetext={says} testid="force-handle" r={8}
    start={() => { held = fit; onhold(); }} end={() => { held = null; onrest(); }}
    move={(at) => place((view.m * (at.x - PAD.l)) / w, view.high - ((at.y - PAD.t) * (view.high - view.low)) / hh)}
    nudge={(dx, dz, large) => place(s.m + dx * (large ? 20 : 5), s.n + dz * (large ? 200 : 50))} />
  <text x={clamp(X(s.m), 78, width - 78)} y={Math.max(Y(s.n) - 15, 30)} text-anchor="middle" class="strong" pointer-events="none">{says}</text>
</svg>

<style>
  .grid { stroke: var(--hair); stroke-width: 1; fill: none; }
  .axis { stroke: var(--fg-2); stroke-width: 1.2; fill: none; }
  .holds { fill: color-mix(in srgb, var(--st-ok) 16%, transparent); }
  .holds.over { fill: color-mix(in srgb, var(--st-danger) 12%, transparent); }
  .edge { fill: none; stroke: var(--st-ok); stroke-width: 2.2; stroke-linejoin: round; }
  .second { stroke: var(--st-warn); fill: var(--st-warn); stroke-width: 2; }
</style>
