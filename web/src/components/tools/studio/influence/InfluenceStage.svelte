<script lang="ts">
  import type { Snippet } from 'svelte';
  import { areaPath, arrowPath, dimensionPath, linePath, supportPath, type Pt } from '../kit/draw';
  import type { DragHandlers } from '../kit/drag';
  import { clamp, gridStep, snap } from '../kit/frame';
  import Handle from '../kit/Handle.svelte';
  import { tb, ti } from '../kit/i18n';
  import { fixed, force, metres, moment } from '../kit/units';
  import type { Envelope } from './envelope';
  import { valueIn, type Line } from './line';
  import { LIMITS, MIN_GAP, axles, stretch, track, type InfluenceState } from './state';

  let { s, line, front, now, worst, envelope, badge, onset, onhold, onrest }: {
    s: InfluenceState; line: Line | null; /** The front axle now, which moves by itself while it drives across. */ front: number; /** The effect it has there. */ now: string; worst: number | null; envelope: Envelope | null; badge: Snippet;
    onset: (patch: Partial<InfluenceState>) => void; onhold: () => void; onrest: () => void;
  } = $props();
  let width = $state(800);
  let frozen = $state<number | null>(null);
  const small = $derived(width < 560);
  const side = $derived(small ? 30 : 56);
  const length = $derived(frozen ?? s.length), k = $derived((width - 2 * side) / length);
  const x = $derived((m: number) => side + k * m), back = $derived((px: number) => (px - side) / k);
  const step = $derived(gridStep({ s: k }, 4));
  /** Below this width of the window the figure that stays in sight takes the first line of the drawing. */
  let screen = $state(1440);
  const road = $derived(screen < 960 ? 84 : 46), y = $derived(road + 58), lineTop = $derived(y + 80), lineHeight = $derived(small ? 128 : 144), envTop = $derived(lineTop + lineHeight + 12), envHeight = $derived(small ? 116 : 128), height = $derived(envTop + envHeight);

  const samples = $derived(line?.flatMap(p => Array.from({ length: 13 }, (_, j): [number, number] => { const m = p.from + (p.to - p.from) * j / 12; return [m, valueIn(p, m)]; })) ?? []);
  const span = $derived({ high: Math.max(0, ...samples.map(p => p[1])), low: Math.min(0, ...samples.map(p => p[1])) });
  const zoom = $derived((lineHeight - 56) / Math.max(span.high - span.low, 1e-9));
  const zero = $derived(lineTop + 38 + span.high * zoom);
  const curve = $derived(samples.map(([m, v]): Pt => [x(m), zero - v * zoom]));
  const wheels = $derived(axles(s, front));
  const heaviest = $derived(Math.max(...wheels.map(w => w.p)));
  const value = $derived((m: number) => { if (!line || m < 0 || m > s.length) return null; const p = line.find(p => m <= p.to + 1e-9) ?? line[line.length - 1]; return valueIn(p, m); });
  const peakPlace = $derived(samples.reduce((best, p) => (Math.abs(p[1]) > Math.abs(best[1]) ? p : best), [0, 0]));

  const envZoom = $derived(envelope ? (envHeight - 60) / Math.max(envelope.high.v - envelope.low.v, 1e-9) : 0);
  const envZero = $derived(envelope ? envTop + 42 - envelope.low.v * envZoom : 0);
  const envPath = $derived(envelope ? [1, 2].map(i => envelope.points.map((p): Pt => [x(p[0]), envZero + p[i] * envZoom])) : []);

  const grip = (from: () => number, place: (m: number) => void): DragHandlers => ({
    start: () => { frozen = s.length; onhold(); }, end: () => { frozen = null; onrest(); },
    move: at => place(back(at.x)), nudge: (dx, dz, large) => place(from() + (dx || dz) * (large ? 5 : 1) * Math.max(step, 0.005 * s.length)),
  });
  function support(i: number, to: number) {
    const gap = MIN_GAP * s.length, from = i ? s.supports[i - 1] + gap : 0, until = i < s.supports.length - 1 ? s.supports[i + 1] - gap : s.length;
    onset({ supports: s.supports.map((v, j) => (j === i ? clamp(snap(to, step, [0, s.length], 1.6 * step), from, until) : v)) });
  }
  const long = (m: number) => clamp(Number((Math.round(m / LIMITS.length[2]) * LIMITS.length[2]).toFixed(6)), LIMITS.length[0], LIMITS.length[1]);
  const limits = $derived(track(s));
  /** A vehicle still off the beam is held where the reader can reach it. */
  const lead = $derived(clamp(x(front), 12, width - 12));
</script>

<svelte:window bind:innerWidth={screen} />
<div class="canvas" bind:clientWidth={width}>
  {@render badge()}
  <svg class="stage" viewBox="0 0 {width} {height}" {height} role="group" aria-label={ti('drawing')} data-testid="influence-stage">
    {#if worst !== null}<path class="worst" d="M{x(worst)} {y - 5}l-7 -12h14Z" data-testid="worst-place" />{/if}
    {#if s.vehicle !== 'axle'}<path class="body" d="M{x(wheels[0].x)} {road}H{x(wheels[wheels.length - 1].x)}" />{/if}
    {#each wheels as w}<path class="load" class:off={w.x < 0 || w.x > s.length} d={arrowPath(x(w.x), road, x(w.x), y - 6, 9)} style:stroke-width={(1.6 + 1.6 * w.p / heaviest).toFixed(1)} />{#if k * s.base > 74 || s.vehicle === 'axle'}<text x={x(w.x)} y={road - 12} text-anchor="middle">{force(w.p)}</text>{/if}{/each}

    <path class="beam" d="M{x(0)} {y}H{x(s.length)}" />
    {#each s.supports as at, i}
      {@const path = supportPath(i ? 'roller' : 'pinned', 0, 0)}
      <Handle x={x(at)} y={y + 12} axis="x" hit={20} label={tb('support', { n: i + 1, x: metres(at) })} value={at} min={0} max={s.length} valuetext={metres(at)} testid={`support-${i}`} {...grip(() => at, m => support(i, m))} tap={() => { if (s.effect === 'reaction') { onset({ support: i }); onrest(); } }}>
        <g transform="translate(0 -9)" class="movable" class:focus={s.effect === 'reaction' && s.support === i}><path class="ground" d={path.ground} /><path class="support" d={path.outline} /></g>
      </Handle>
    {/each}
    {#if s.effect !== 'reaction'}
      <path class="cut" d="M{x(s.at)} {y - 13}V{lineTop + lineHeight - 6}" />
      <Handle x={x(s.at)} y={y} axis="x" r={6} hit={18} label={ti('at')} value={s.at} min={0} max={s.length} valuetext={metres(s.at)} testid="section-handle" {...grip(() => s.at, m => onset({ at: clamp(snap(m, step, s.supports, 1.2 * step), 0, s.length) }))} />
      <text x={clamp(x(s.at) + 7, 0, width - 60)} y={lineTop - 8} class="strong">{metres(s.at)}</text>
    {/if}
    <path class="dimension" d={dimensionPath(x(0), y + 52, x(s.length), y + 52)} />
    <Handle x={x(s.length)} y={y + 52} axis="x" r={5} hit={15} label={tb('length')} value={s.length} min={LIMITS.length[0]} max={LIMITS.length[1]} valuetext={metres(s.length)} testid="length-handle" {...grip(() => s.length, m => onset(stretch(s, long(m))))} nudge={(dx, dz, large) => onset(stretch(s, long(s.length + (dx || dz) * (large ? 2 : 0.5))))} />
    <text x={x(s.length) - 14} y={y + 47} text-anchor="end" class="strong">{metres(s.length)}</text>

    <text x="8" y={lineTop + 12}>{ti('line')}</text>
    {#if line}
      <path class="area" d={areaPath(curve, zero)} /><path class="axis" d="M{x(0)} {zero}H{x(s.length)}" /><path class="curve" d={linePath(curve)} data-testid="influence-curve" />
      <text x={clamp(x(peakPlace[0]), 40, width - 40)} y={zero - peakPlace[1] * zoom + (peakPlace[1] < 0 ? 15 : -7)} text-anchor="middle" class="strong">{fixed(peakPlace[1], 2)}{s.effect === 'moment' ? ' m' : ''}</text>
      {#each wheels as w}{@const v = value(w.x)}{#if v !== null}<path class="ordinate" d="M{x(w.x)} {zero}V{zero - v * zoom}" /><circle class="touch" cx={x(w.x)} cy={zero - v * zoom} r="4" />{/if}{/each}
    {/if}

    <text x="8" y={envTop + 12}>{ti('envelope')}</text>
    {#if envelope && envPath.length}
      <path class="band" d="{linePath(envPath[0])}{linePath([...envPath[1]].reverse()).replace('M', 'L')}Z" /><path class="axis" d="M{x(0)} {envZero}H{x(s.length)}" />
      <path class="edge" d={linePath(envPath[0])} /><path class="edge" d={linePath(envPath[1])} />
      {#each [envelope.high, envelope.low] as e}{#if Math.abs(e.v) * envZoom > 12}<text x={clamp(x(e.x), 44, width - 44)} y={envZero + e.v * envZoom + (e.v > 0 ? 14 : -6)} text-anchor="middle" class="strong">{moment(Math.abs(e.v))}</text>{/if}{/each}
    {/if}

    <Handle x={lead} y={road} axis="x" hit={24} label={ti('vehicle')} value={front} min={limits[0]} max={limits[1]} valuetext={metres(front)} testid="vehicle-handle" {...grip(() => front, m => onset({ front: clamp(snap(m, step), limits[0], limits[1]) }))}>
      <circle r="8" class="wheel" /><path class="nose" d={s.back ? 'M3 -4L-4 0L3 4Z' : 'M-3 -4L4 0L-3 4Z'} />
    </Handle>
    {#if line}<text x={clamp(lead, 40, width - 40)} y={road - 30} text-anchor="middle" class="strong">{now}</text>{/if}
  </svg>
</div>

<style>
  .beam { stroke: var(--fg); stroke-width: 6; stroke-linecap: round; fill: none; }
  .body { stroke: var(--load); stroke-width: 9; stroke-linecap: round; opacity: .35; fill: none; }
  .off { opacity: .35; }
  .movable .support { stroke: var(--lp-accent); stroke-width: 2.2; }
  .focus .support { fill: color-mix(in srgb, var(--lp-accent) 55%, var(--stage-bg)); }
  .cut { stroke: var(--lp-accent); stroke-dasharray: 3 4; fill: none; }
  .area { fill: var(--st-provisional); opacity: .2; } .curve { fill: none; stroke: var(--st-provisional); stroke-width: 2.2; stroke-linejoin: round; }
  .axis { stroke: var(--fg-2); stroke-width: 1; fill: none; }
  .ordinate { stroke: var(--load); stroke-width: 2; fill: none; } .touch { fill: var(--load); }
  .worst { fill: var(--st-danger); }
  .band { fill: var(--st-tension); opacity: .2; } .edge { fill: none; stroke: var(--st-tension); stroke-width: 1.8; stroke-linejoin: round; }
  .wheel { fill: var(--load); } .nose { fill: var(--stage-bg); }
</style>
