<script lang="ts">
  import type { Snippet } from 'svelte';
  import { dimensionPath, curvePath, supportPath, type Pt } from '../kit/draw';
  import { clamp } from '../kit/frame';
  import Handle from '../kit/Handle.svelte';
  import { tb, tv } from '../kit/i18n';
  import { fixed, metres } from '../kit/units';
  import type { Mode } from './solve';
  import { LIMITS, type VibrationState } from './state';

  let { s, mode, seconds, moving, badge, onset, onhold, onrest }: {
    s: VibrationState; mode: Mode | null; /** How long one cycle lasts on the screen. */ seconds: number; moving: boolean; badge: Snippet;
    onset: (patch: Partial<VibrationState>) => void; onhold: () => void; onrest: () => void;
  } = $props();
  let width = $state(800);
  let frozen = $state<number | null>(null);
  const small = $derived(width < 560);
  const left = $derived(small ? 34 : 60), right = $derived(small ? 46 : 70);
  const length = $derived(frozen ?? Math.max(s.length, 0.35 * LIMITS.length[1]));
  const k = $derived((width - left - right) / length), x = $derived((m: number) => left + k * m);
  const y = $derived(small ? 104 : 116), swing = $derived(small ? 40 : 52), height = $derived(y + 108);
  const shape = $derived(mode?.shape.map(([m, v]): Pt => [x(m), -v * swing]) ?? [[x(0), 0], [x(s.length), 0]] as Pt[]);
  const still = $derived(mode ? mode.shape.flatMap(([m, v], j) => { const before = mode.shape[j - 1]; return before && j < mode.shape.length - 1 && before[0] > 0 && Math.sign(before[1]) !== Math.sign(v) && Math.abs(before[1]) > 1e-9 ? [before[0] + (m - before[0]) * before[1] / (before[1] - v)] : []; }) : []);
  const feet = $derived([s.ends === 'simple' ? 'pinned' as const : 'fixedLeft' as const, ...(s.ends === 'cantilever' ? [] : [s.ends === 'bothFixed' ? 'fixedRight' as const : 'roller' as const])]);
  const tidy = (v: number) => clamp(Number((Math.round(v / LIMITS.length[2]) * LIMITS.length[2]).toFixed(6)), LIMITS.length[0], LIMITS.length[1]);
</script>

<div class="canvas" bind:clientWidth={width}>
  {@render badge()}
  <svg class="stage" viewBox="0 0 {width} {height}" {height} role="group" aria-label={tv('drawing')} data-testid="vibration-stage">
    <path class="rest" d="M{x(0)} {y}H{x(s.length)}" />
    {#each feet as kind, side}{@const path = supportPath(kind, 0, 3)}<g transform="translate({x(side * s.length)} {y})"><path class="ground" d={path.ground} /><path class="support" d={path.outline} /></g>{/each}
    <g transform="translate(0 {y})">
      <path class="ghost" d={curvePath(shape)} /><path class="ghost" d={curvePath(shape.map(([a, b]): Pt => [a, -b]))} />
      <g class="swing" class:moving style:animation-duration="{seconds.toFixed(2)}s" data-testid="vibration-shape"><path class="beam" d={curvePath(shape)} /></g>
      {#each still as m}<circle class="still" cx={x(m)} cy="0" r="4" />{/each}
    </g>
    {#if mode}<text x="10" y="22" class="strong">{fixed(mode.frequency, 1)} Hz</text>{/if}
    <path class="dimension" d={dimensionPath(x(0), y + 84, x(s.length), y + 84)} />
    <text x={x(s.length / 2)} y={y + 78} text-anchor="middle" class="strong">{metres(s.length)}</text>
    <Handle x={x(s.length)} y={y + 84} axis="x" r={6} hit={20} label={tb('length')} value={s.length} min={LIMITS.length[0]} max={LIMITS.length[1]} valuetext={metres(s.length)} testid="length-handle"
      start={() => { frozen = length; onhold(); }} end={() => { frozen = null; onrest(); }} move={at => onset({ length: tidy(Math.min((at.x - left) / k, (width - 24 - left) / k)) })} nudge={(dx, dz, large) => onset({ length: tidy(s.length + (dx || dz) * (large ? 1 : 0.1)) })} />
  </svg>
</div>

<style>
  .rest { stroke: var(--fg-2); stroke-dasharray: 4 4; fill: none; }
  .beam { stroke: var(--lp-accent); stroke-width: 5; fill: none; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
  .ghost { stroke: var(--lp-accent); stroke-width: 1.4; opacity: .4; fill: none; stroke-dasharray: 3 4; }
  .still { fill: var(--stage-bg); stroke: var(--fg-2); stroke-width: 2; }
  .swing { transform-origin: 0 0; transform-box: view-box; }
  .moving { animation: swing 1s infinite alternate ease-in-out; }
  @keyframes swing { from { transform: scaleY(1); } to { transform: scaleY(-1); } }
  @media (prefers-reduced-motion: reduce) { .moving { animation: none; } }
</style>
