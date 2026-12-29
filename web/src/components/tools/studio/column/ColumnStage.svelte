<script lang="ts">
  import { arrowPath, curvePath, dimensionPath, supportPath, type Pt } from '../kit/draw';
  import { clamp } from '../kit/frame';
  import Handle from '../kit/Handle.svelte';
  import { tl } from '../kit/i18n';
  import { force, metres } from '../kit/units';
  import type { Buckled } from './solve';
  import { LIMITS, topBrace, type ColumnState } from './state';

  let { s, shape, n, width, height, holds, onset, onhold, onrest }: {
    s: ColumnState; shape: Buckled['shape'] | null; n: number; width: number; height: number; holds: boolean;
    onset: (patch: Partial<ColumnState>) => void; onhold: () => void; onrest: () => void;
  } = $props();
  const TOP = 78, BOTTOM = 46;
  let frozen = $state<number | null>(null);
  /** A tall column fills the drawing and a short one is short beside it. */
  const scale = $derived(frozen ?? (height - TOP - BOTTOM) / Math.max(s.height, 0.55 * LIMITS.height[1]));
  const x = $derived(width / 2 + 6), base = $derived(height - BOTTOM), z = $derived((share: number) => base - share * s.height * scale);
  const swing = $derived(Math.min(34, width * 0.16));
  const bent = $derived(shape?.map(([h, u]): Pt => [x + u * swing, z(h)]) ?? []);
  const tall = (v: number) => clamp(Number((Math.round(v / LIMITS.height[2]) * LIMITS.height[2]).toFixed(6)), LIMITS.height[0], LIMITS.height[1]);
  const held = (v: number) => clamp(Math.abs(v - 0.5) < 0.03 ? 0.5 : Math.round(v / LIMITS.brace[2]) * LIMITS.brace[2], LIMITS.brace[0], topBrace(s.ends));
  const foot = $derived(supportPath(s.ends === 'pinned' ? 'pinned' : 'fixedBottom', 0, 0, 14));
  const top = $derived(z(1));
  const start = () => { frozen = scale; onhold(); }, end = () => { frozen = null; onrest(); };
</script>

{#snippet wall(side: number)}<path class="ground" d={[-10, -4, 2, 8].map(k => `M${side * 20} ${k}l${side * 6} -6`).join('')} /><path class="support" d="M{side * 20} -13V13" />{/snippet}

<svg class="stage" viewBox="0 0 {width} {height}" {height} role="group" aria-label={tl('drawing')} data-testid="column-stage">
  <path class="load" d={arrowPath(x, 26, x, top - 5, 12)} style:stroke-width="3" />
  <text {x} y="18" text-anchor="middle" class="strong">{force(n)}</text>
  <path class="rest" d="M{x} {base}V{top}" />
  <path class="column" class:over={!holds} d={curvePath(bent.length ? bent : [[x, base], [x, top]])} data-testid="column-shape" />
  <g transform="translate({x} {base})"><path class="ground" d={foot.ground} /><path class="support" d={foot.outline} /></g>
  {#if s.ends !== 'flagpole'}<g transform="translate({x} {top})">
    {@render wall(-1)}{@render wall(1)}
    {#if s.ends === 'fixed'}<path class="support" d="M-20 -7H20M-20 7H20" />{:else}<path class="support" d="M-20 0H-5M5 0H20" /><circle class="support" r="5" />{/if}
  </g>{/if}
  <path class="dimension" d={dimensionPath(18, base, 18, top)} />
  <text x="24" y={(base + top) / 2 + 4} class="strong">{metres(s.height)}</text>
  {#if s.brace > 0}
    <Handle {x} y={z(s.brace)} axis="y" hit={22} label={tl('brace')} value={s.brace * s.height} min={LIMITS.brace[0] * s.height} max={topBrace(s.ends) * s.height} valuetext={metres(s.brace * s.height)} testid="brace-handle"
      {start} {end} move={at => onset({ brace: held((base - at.y) / (s.height * scale)) })} nudge={(dx, dz, large) => onset({ brace: clamp(s.brace + (dz || dx) * (large ? 0.1 : 0.01), LIMITS.brace[0], topBrace(s.ends)) })}>
      {@render wall(-1)}{@render wall(1)}<path class="support" d="M-20 0H-4M4 0H20" /><circle class="grip" r="6" /><text x="30" y="4" class="strong">{metres(s.brace * s.height)}</text>
    </Handle>
  {/if}
  <Handle {x} y={top} axis="y" hit={24} label={tl('height')} value={s.height} min={LIMITS.height[0]} max={LIMITS.height[1]} valuetext={metres(s.height)} testid="height-handle"
    {start} {end} move={at => onset({ height: tall((base - at.y) / scale) })} nudge={(dx, dz, large) => onset({ height: tall(s.height + (dz || dx) * (large ? 0.5 : 0.1)) })} />
</svg>

<style>
  .rest { stroke: var(--fg-2); stroke-dasharray: 4 4; fill: none; }
  .column { stroke: var(--fg); stroke-width: 6; fill: none; stroke-linecap: round; stroke-linejoin: round; }
  .over { stroke: var(--st-danger); }
  .grip { fill: var(--stage-bg); stroke: var(--lp-accent); stroke-width: 2.5; }
</style>
