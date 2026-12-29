<script lang="ts">
  import { arrowPath, areaPath, dimensionPath, linePath, loadPath, supportPath, type Pt } from '../kit/draw';
  import { clamp } from '../kit/frame';
  import Handle from '../kit/Handle.svelte';
  import { fixed, force, metres, moment } from '../kit/units';
  import { tc } from '../kit/i18n';
  import { topReach, type BeamDesign } from './beam-design';
  import { RC } from './codes';
  import { PARTS, UNIT_WEIGHT, combosOf, curvesOf, type Responses } from './forces';
  import { BEAM_LIMITS, type RcBeamState } from './state';

  let { s, d, r, width, height, onset, onhold, onrest }: {
    s: RcBeamState; d: BeamDesign | null; r: Responses | null; width: number; height: number; onset: (patch: Partial<RcBeamState>) => void; onhold: () => void; onrest: () => void;
  } = $props();

  let frozen = $state<number | null>(null);
  const small = $derived(width < 460);
  const side = $derived(small ? 34 : 46);
  const span = $derived(frozen ?? s.span);
  const k = $derived((width - 2 * side) / span);
  const x = $derived((m: number) => side + k * m);
  const top = 74;
  const deep = $derived(clamp(s.h * k, 20, 58));
  const foot = $derived(top + deep);
  const stripTop = $derived(foot + 62);

  const total = $derived(s.dead + s.live);
  const load = $derived(total > 0 ? loadPath(x(0), x(s.span), top - 5, 14 + 14 * total / (total + 20), small ? 20 : 26) : '');
  const reach = $derived(d && r ? topReach(d, r) : { start: 0, end: 0 });
  const inset = $derived(Math.max(4, deep * 0.12));
  const stirrups = $derived.by(() => {
    if (!d || !(d.bars.stirrups.spacing > 0)) return '';
    const gap = d.bars.stirrups.spacing * k, every = Math.max(1, Math.ceil(3.5 / gap)) * gap;
    const count = Math.floor((k * s.span - 8) / every);
    return Array.from({ length: count + 1 }, (_, j) => `M${(x(0) + 4 + j * every).toFixed(1)} ${(top + inset - 1).toFixed(1)}V${(foot - inset + 1).toFixed(1)}`).join('');
  });

  const curve = $derived.by(() => {
    if (!r) return null;
    const loads = { dead: s.dead + UNIT_WEIGHT * s.b * s.h, live: s.live, point: s.point };
    const most = (c: [number, number][]) => Math.max(...c.map(([, m]) => Math.abs(m)));
    return combosOf(loads, RC[s.code].factors).map((c) => curvesOf(r, c).moment).reduce((a, b) => (most(b) > most(a) ? b : a));
  });
  const sagging = $derived(curve ? curve.reduce((a, b) => (b[1] > a[1] ? b : a)) : null);
  const hogging = $derived(curve ? curve.reduce((a, b) => (b[1] < a[1] ? b : a)) : null);
  const holds = $derived({ sagging: d && Number.isFinite(d.capacity.sagging) ? d.capacity.sagging : 0, hogging: d && Number.isFinite(d.capacity.hogging) ? d.capacity.hogging : 0 });
  const range = $derived({ up: Math.max(-(hogging?.[1] ?? 0), holds.hogging, 0), down: Math.max(sagging?.[1] ?? 0, holds.sagging, 0) });
  const room = $derived(height - stripTop - 40);
  const scale = $derived(room / Math.max(range.up + range.down, 1e-9));
  const zero = $derived(stripTop + 20 + range.up * scale);
  const drawn = $derived((curve ?? []).map(([m, v]): Pt => [x(m), zero + v * scale]));
  const peaks = $derived([sagging, hogging].filter((p): p is [number, number] => !!p && Math.abs(p[1]) > 0.03 * Math.max(range.up, range.down)));

  const long = (m: number) => ({ span: Number(clamp(Math.round(m / 0.1) * 0.1, BEAM_LIMITS.span[0], BEAM_LIMITS.span[1]).toFixed(2)) });
  const place = (at: number) => onset({ at: clamp(Math.round(at * PARTS) / PARTS, 0, 1) });
  const freeze = () => { frozen = s.span; onhold(); };
  const thaw = () => { frozen = null; onrest(); };
  const fixedEnd = $derived({ left: s.ends !== 'simple', right: s.ends === 'both' });
  const pointX = $derived(s.at * s.span);
</script>

<svg class="stage" viewBox="0 0 {width} {height}" {width} {height} role="group" aria-label={tc('drawing.beam')} data-testid="rc-elevation">
  <path class="load" d={load} />
  {#if total > 0}<text x={x(0)} y="22" class="strong">{fixed(total, 1)} kN/m</text>{/if}
  <rect class="concrete" x={x(0)} y={top} width={k * s.span} height={deep} />
  <path class="stirrups" d={stirrups} />
  <path class="bars" d="M{x(0) + 4} {foot - inset}H{x(s.span) - 4}M{x(0) + 4} {top + inset}H{x(s.span) - 4}" />
  {#if reach.start > 0}<path class="bars extra" d="M{x(0) + 4} {top + inset}H{Math.min(x(reach.start), x(s.span) - 4)}" />{/if}
  {#if reach.end > 0}<path class="bars extra" d="M{Math.max(x(s.span - reach.end), x(0) + 4)} {top + inset}H{x(s.span) - 4}" />{/if}
  {#if fixedEnd.left}{@const p = supportPath('fixedLeft', x(0), top + deep / 2, deep * 0.7)}<path class="ground" d={p.ground} /><path class="support" d={p.outline} />
  {:else}{@const p = supportPath('pinned', x(0), foot)}<path class="ground" d={p.ground} /><path class="support" d={p.outline} />{/if}
  {#if fixedEnd.right}{@const p = supportPath('fixedRight', x(s.span), top + deep / 2, deep * 0.7)}<path class="ground" d={p.ground} /><path class="support" d={p.outline} />
  {:else if s.ends !== 'cantilever'}{@const p = supportPath('roller', x(s.span), foot)}<path class="ground" d={p.ground} /><path class="support" d={p.outline} />{/if}
  <path class="dimension" d={dimensionPath(x(0), foot + 42, x(s.span), foot + 42)} />
  <text x={x(s.span / 2)} y={foot + 36} text-anchor="middle" class="strong">{metres(s.span)}</text>

  {#if s.point > 0}
    <path class="load" d={arrowPath(x(pointX), 34, x(pointX), top - 3, 10)} style:stroke-width="2.6" />
    <Handle x={x(pointX)} y={30} axis="x" label={tc('pointAt', { x: metres(pointX) })} value={s.at} min={0} max={1} valuetext={`${force(s.point)}, ${metres(pointX)}`} testid="point-handle"
      start={freeze} end={thaw} move={(at) => place((at.x - side) / k / s.span)} nudge={(dx, dz, large) => place(s.at + (dx || dz) * (large ? 4 : 1) / PARTS)}>
      <circle r="6" class="weight" /><text x={s.at > 0.7 ? -11 : 11} y="-6" text-anchor={s.at > 0.7 ? 'end' : 'start'} class="strong">{force(s.point)}</text>
    </Handle>
  {/if}
  <Handle x={x(s.span)} y={foot + 42} axis="x" r={5.5} hit={18} label={tc('span')} value={s.span} min={BEAM_LIMITS.span[0]} max={BEAM_LIMITS.span[1]} valuetext={metres(s.span)} testid="span-handle"
    start={freeze} end={thaw} move={(at) => onset(long((at.x - side) / k))} nudge={(dx, dz, large) => onset(long(s.span + (dx || dz) * (large ? 0.5 : 0.1)))} />

  <text x={side} y={stripTop + 10} class="name">{tc('momentLine')}</text>
  {#if curve}
    <path class="area" d={areaPath(drawn, zero)} />
    <path class="axis" d="M{x(0)} {zero}H{x(s.span)}" />
    <path class="curve" d={linePath(drawn)} data-testid="rc-moment" />
    {#if holds.sagging > 0}<path class="holds" class:short={holds.sagging < (sagging?.[1] ?? 0)} d="M{x(0)} {zero + holds.sagging * scale}H{x(s.span)}" data-testid="rc-holds-sagging" />{/if}
    {#if holds.hogging > 0}
      {@const y = zero - holds.hogging * scale}
      <path class="holds" class:short={holds.hogging < -(hogging?.[1] ?? 0)} d="{reach.start > 0 ? `M${x(0)} ${y}H${x(Math.min(reach.start, s.span))}` : ''}{reach.end > 0 ? `M${x(Math.max(0, s.span - reach.end))} ${y}H${x(s.span)}` : ''}" data-testid="rc-holds-hogging" />
    {/if}
    {#each peaks as [m, v]}
      <circle class="dot" cx={x(m)} cy={zero + v * scale} r="3.2" />
      {@const end = m < 0.1 * s.span ? 'start' : m > 0.9 * s.span ? 'end' : 'middle'}
      <text x={end === 'middle' ? x(m) : x(m) + (end === 'start' ? 9 : -9)} y={zero + v * scale + (end !== 'middle' ? 4 : v > 0 ? -8 : 16)} text-anchor={end} class="strong">{moment(Math.abs(v))}</text>
    {/each}
  {/if}
</svg>

<style>
  .concrete { fill: color-mix(in srgb, var(--fg-2) 24%, transparent); stroke: var(--fg-2); stroke-width: 1.2; }
  .stirrups { stroke: var(--st-ok); stroke-width: 1.2; fill: none; opacity: .85; }
  .bars { stroke: var(--st-tension); stroke-width: 2; fill: none; }
  .extra { stroke-width: 4; }
  .weight { fill: var(--load); }
  .area { fill: var(--st-tension); opacity: .2; }
  .curve { fill: none; stroke: var(--st-tension); stroke-width: 2; }
  .axis { stroke: var(--fg-2); stroke-width: 1; }
  .dot { fill: var(--st-tension); }
  .holds { stroke: var(--st-ok); stroke-width: 2; stroke-dasharray: 6 4; fill: none; }
  .holds.short { stroke: var(--st-danger); }
</style>
