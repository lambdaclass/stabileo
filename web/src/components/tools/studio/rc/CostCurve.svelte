<script lang="ts">
  import { linePath, type Pt } from '../kit/draw';
  import { fixed } from '../kit/units';
  import { tc } from '../kit/i18n';
  import type { Sweep } from './sweep';

  let { sweep, h, cost, ok, width, onpick }: { sweep: Sweep | null; h: number; cost: number | null; ok: boolean; width: number; onpick: (h: number) => void } = $props();
  const HEIGHT = 96, PAD = { l: 12, r: 12, t: 24, b: 22 };
  const depths = $derived(sweep?.depths ?? []);
  const holding = $derived(depths.filter((d) => d.ok));
  const from = $derived(Math.min(h, depths[0]?.h ?? h)), to = $derived(Math.max(h, depths[depths.length - 1]?.h ?? h, from + 0.05));
  const costs = $derived([...holding.map((d) => d.cost), ...(cost !== null && ok ? [cost] : [])]);
  const low = $derived(Math.min(...costs) * 0.9), high = $derived(Math.max(...costs, low * 1.05));
  const X = $derived((m: number) => PAD.l + ((width - PAD.l - PAD.r) * (m - from)) / (to - from));
  const Y = $derived((c: number) => HEIGHT - PAD.b - ((HEIGHT - PAD.t - PAD.b) * (Math.min(c, high) - low)) / Math.max(high - low, 1e-9));
  const line = $derived(holding.map((d): Pt => [X(d.h), Y(d.cost)]));
  const cm = (m: number) => `${fixed(m * 100, 0)} cm`;
  const best = $derived(sweep?.best ?? null);
</script>

<svg class="stage costs" viewBox="0 0 {width} {HEIGHT}" {width} height={HEIGHT} role="img" aria-label={tc('curve')} data-testid="rc-costs">
  <text x={PAD.l} y="13" class="name">{tc('curve')}</text>
  {#each depths.filter((d) => !d.ok) as d (d.h)}<path class="fails" d="M{X(d.h) - 3} {HEIGHT - PAD.b - 7}l6 6m0 -6l-6 6" />{/each}
  <path class="axis" d="M{PAD.l} {HEIGHT - PAD.b}H{width - PAD.r}" />
  {#if line.length > 1}<path class="curve" d={linePath(line)} />{/if}
  {#each holding as d (d.h)}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <circle class="pick" cx={X(d.h)} cy={Y(d.cost)} r="11" onclick={() => onpick(d.h)} />
    <circle class="step" class:best={d === best} cx={X(d.h)} cy={Y(d.cost)} r={d === best ? 5 : 2.6} />
  {/each}
  {#if cost !== null && ok && costs.length}<circle class="now" cx={X(h)} cy={Y(cost)} r="7" />{/if}
  {#if best}<text x={Math.min(width - 40, Math.max(40, X(best.h)))} y={HEIGHT - 6} text-anchor="middle" class="strong">{cm(best.h)}</text>{/if}
  {#if Math.abs(X(h) - X(best?.h ?? -9)) > 46}<text x={Math.min(width - 26, Math.max(26, X(h)))} y={HEIGHT - 6} text-anchor="middle">{cm(h)}</text>{/if}
</svg>

<style>
  .costs { border-top: 1px solid var(--hair); }
  .axis { stroke: var(--fg-2); opacity: .5; }
  .curve { fill: none; stroke: var(--fg-2); stroke-width: 1.6; }
  .step { fill: var(--fg-2); pointer-events: none; }
  .step.best { fill: var(--st-ok); }
  .pick { fill: transparent; cursor: pointer; }
  .now { fill: none; stroke: var(--lp-accent); stroke-width: 2.5; pointer-events: none; }
  .fails { stroke: var(--st-danger); stroke-width: 1.3; fill: none; opacity: .7; }
</style>
