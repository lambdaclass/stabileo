<script lang="ts">
  import type { Snippet } from 'svelte';
  import { arrowPath, dimensionPath, linePath, loadPath, supportPath, type Pt } from '../kit/draw';
  import { clamp, fitFrame, type Frame } from '../kit/frame';
  import Handle from '../kit/Handle.svelte';
  import { tc, tf } from '../kit/i18n';
  import { fixed, force, metres, millimetres, moment } from '../kit/units';
  import { corners, type PortalResult } from './solve';
  import { LIMITS, widen, type PortalState } from './state';

  export type View = 'moment' | 'moved';
  let { s, r, view, badge, onset, onhold, onrest }: {
    s: PortalState; r: PortalResult | null; view: View; badge: Snippet; onset: (patch: Partial<PortalState>) => void; onhold: () => void; onrest: () => void;
  } = $props();

  let width = $state(800);
  let kept = $state.raw<Frame | null>(null);
  const small = $derived(width < 560);
  const pad = $derived({ l: small ? 76 : 120, r: small ? 58 : 100, t: small ? 146 : 128, b: 84 });
  const height = $derived(clamp((width - pad.l - pad.r) * (s.height + s.rise) / s.span + pad.t + pad.b, small ? 370 : 410, small ? 460 : 550));
  const f = $derived(kept ?? fitFrame({ x0: 0, x1: s.span, z0: 0, z1: s.height + s.rise }, width, height, pad));
  const at = $derived(([x, z]: readonly [number, number]): Pt => [f.x(x), f.z(z)]);
  const line = $derived(corners(s).map(at));

  const reach = $derived(small ? 34 : 52);
  const most = $derived(r ? Math.max(Math.abs(r.peak.m), 1e-9) : 1);
  /** Moments are drawn on the side they stretch: a positive one inside the frame. */
  const ribbons = $derived(r && view === 'moment' ? r.members.map(m => {
    const axis = m.stations.map((p): Pt => at([p.x, p.z])), offset = m.stations.map((p, k): Pt => { const d = -reach * p.m / most; return [axis[k][0] + m.out[0] * d, axis[k][1] - m.out[1] * d]; });
    return { area: `${linePath(axis)}${linePath([...offset].reverse()).replace('M', 'L')}Z`, offset };
  }) : []);
  const marks = $derived.by(() => {
    if (!r || view !== 'moment') return [];
    const all = r.members.flatMap((m, j) => m.stations.map((p, k) => ({ p, at: ribbons[j].offset[k], j })));
    const chosen: typeof all = [], far = (a: Pt) => chosen.every(c => Math.hypot(c.at[0] - a[0], c.at[1] - a[1]) > (small ? 64 : 84));
    for (const c of [...all].sort((a, b) => Math.abs(b.p.m) - Math.abs(a.p.m))) if (Math.abs(c.p.m) > 0.12 * most && chosen.length < 5 && peaks(c.j, c.p.m) && far(c.at)) chosen.push(c);
    return chosen;
  });
  /** Beside the top of the left column, over the arrow of the push. */
  const byPush = (c: { at: Pt; j: number }) => c.j === 0 && Math.abs(c.at[1] - eave[1]) < 24;
  const below = (c: { at: Pt; p: { m: number }; j: number }) => (c.j > 0 && c.j < r!.members.length - 1 ? c.p.m > 0 : c.at[1] > eave[1] + 8);
  /** Whether a moment is the largest of its sign in its member. */
  function peaks(j: number, m: number) { const all = r!.members[j].stations.map(p => p.m); return m > 0 ? m >= Math.max(...all) - 1e-9 * most : m <= Math.min(...all) + 1e-9 * most; }
  const bent = $derived.by(() => {
    if (!r || view !== 'moved') return null;
    const all = r.members.flatMap(m => m.stations), far = Math.max(...all.map(p => Math.hypot(p.dx, p.dz)), 1e-12), k = reach / far;
    return all.map((p): Pt => { const [x, y] = at([p.x, p.z]); return [x + p.dx * k, y - p.dz * k]; });
  });

  const q = $derived(s.dead + s.live);
  /** Over the highest the moments reach, which is at the top of the columns. */
  const deck = $derived(f.z(s.height + s.rise) - Math.max(26, reach + 22 - f.s * s.rise));
  const ground = $derived(f.z(0));
  const foot = $derived(supportPath(s.bases === 'fixed' ? 'fixedBottom' : 'pinned', 0, 0));
  const eave = $derived(at([0, s.height]));
  const PX = 0.35, blow = $derived(s.wind > 0 ? clamp(16 + PX * s.wind, 16, small ? 44 : 78) : 0);

  const tidy = (v: number, [min, max, step]: readonly [number, number, number]) => clamp(Number((Math.round(v / step) * step).toFixed(6)), min, max);
  const start = () => { kept = f; onhold(); }, end = () => { kept = null; onrest(); };
  const roof = (v: number) => clamp(Math.abs(v) < 0.02 * s.span ? 0 : Number((Math.round(v * 20) / 20).toFixed(2)), 0, LIMITS.rise[1] * s.span);
</script>

<div class="canvas" bind:clientWidth={width}>
  {@render badge()}
  <svg class="stage" viewBox="0 0 {f.width} {f.height}" height={f.height} role="group" aria-label={tf('drawing')} data-testid="portal-stage">
    {#if q > 0}<path class="load" d={loadPath(f.x(0), f.x(s.span), deck, 14 + 16 * Math.min(1, q / 40), small ? 22 : 28)} /><text x={f.x(s.span / 2)} y={deck - 38} text-anchor="middle" class="strong">{fixed(q, 1)} kN/m</text>{/if}
    {#each ribbons as m}<path class="ribbon" d={m.area} />{/each}
    <path class="frame" class:faint={!!bent} d={linePath(line)} />
    {#if bent}<path class="bent" d={linePath(bent)} data-testid="portal-moved" />{/if}
    {#each marks as c}<circle cx={c.at[0]} cy={c.at[1]} r="2.6" class="peak" /><text x={byPush(c) ? eave[0] - 5 : clamp(c.at[0], 34, f.width - 34)} y={byPush(c) ? eave[1] - 14 : c.at[1] + (below(c) ? 14 : -7)} text-anchor={byPush(c) ? 'end' : 'middle'} class="strong">{moment(Math.abs(c.p.m))}</text>{/each}
    {#if bent && r}<text x={f.x(s.span) + 10} y={f.z(s.height) - 10} class="strong">{millimetres(Math.abs(r.sway))}</text>{/if}

    {#each [0, 1] as side}
      {@const x = f.x(side * s.span)}
      <g transform="translate({x} {ground})"><path class="ground" d={foot.ground} /><path class="support" d={foot.outline} /></g>
      {#if r}{@const b = r.bases[side]}
        <text {x} y={ground + 38} text-anchor="middle" class:up={b.up < 0}>{b.up < 0 ? '↓' : '↑'} {force(Math.abs(b.up))}</text>
        <text {x} y={ground + 52} text-anchor="middle">{(b.push >= 0) === (side === 0) ? '→' : '←'} {force(Math.abs(b.push))}</text>
      {/if}
    {/each}
    <path class="dimension" d={dimensionPath(f.x(0), ground + 66, f.x(s.span), ground + 66)} />
    <text x={f.x(s.span / 2)} y={ground + 60} text-anchor="middle" class="strong">{metres(s.span)}</text>
    <text x={f.x(s.span) + 8} y={(ground + f.z(s.height)) / 2 + 4} class="strong">{metres(s.height)}</text>
    {#if s.rise > 0}<path class="dimension" d={dimensionPath(f.x(s.span / 2), f.z(s.height), f.x(s.span / 2), f.z(s.height + s.rise))} stroke-dasharray="3 4" /><text x={f.x(s.span / 2) + 8} y={f.z(s.height + s.rise / 2) + 4}>{metres(s.rise)}</text>{/if}

    {#if s.wind > 0}<path class="load" d={arrowPath(eave[0] - blow - 6, eave[1], eave[0] - 6, eave[1], 11)} style:stroke-width="3" />{/if}
    <Handle x={eave[0] - blow - 10} y={eave[1]} axis="x" r={5.5} hit={18} label={tf('wind')} value={s.wind} min={LIMITS.wind[0]} max={LIMITS.wind[1]} valuetext={force(s.wind)} testid="wind-handle"
      {start} {end} move={p => onset({ wind: tidy((eave[0] - 10 - p.x - 16) / PX, LIMITS.wind) })} nudge={(dx, dz, large) => onset({ wind: tidy(s.wind + (dx || dz) * (large ? 10 : 1), LIMITS.wind) })}>
      <circle r="6" class="weight" /><text x={Math.max(6, 60 - (eave[0] - blow))} y="21" text-anchor="end" class="strong">{force(s.wind)}</text>
    </Handle>
    <Handle x={f.x(s.span)} y={f.z(s.height)} axis="y" label={tf('height')} value={s.height} min={LIMITS.height[0]} max={LIMITS.height[1]} valuetext={metres(s.height)} testid="height-handle"
      {start} {end} move={p => onset({ height: tidy(f.mz(p.y), LIMITS.height) })} nudge={(dx, dz, large) => onset({ height: tidy(s.height + (dz || dx) * (large ? 0.5 : 0.1), LIMITS.height) })} />
    <Handle x={f.x(s.span / 2)} y={f.z(s.height + s.rise)} axis="y" label={tf('rise')} value={s.rise} min={0} max={LIMITS.rise[1] * s.span} valuetext={metres(s.rise)} testid="rise-handle"
      {start} {end} move={p => onset({ rise: roof(f.mz(p.y) - s.height) })} nudge={(dx, dz, large) => { const up = dz || dx, step = large ? 0.5 : 0.1, floor = Math.ceil(0.02 * s.span * 20) / 20; onset({ rise: roof(s.rise === 0 && up > 0 ? Math.max(floor, step) : s.rise + up * step) }); }} />
    <Handle x={f.x(s.span)} y={ground + 66} axis="x" r={5.5} hit={16} label={tc('span')} value={s.span} min={LIMITS.span[0]} max={LIMITS.span[1]} valuetext={metres(s.span)} testid="span-handle"
      {start} {end} move={p => onset(widen(s, tidy(f.mx(p.x), LIMITS.span)))} nudge={(dx, dz, large) => onset(widen(s, tidy(s.span + (dx || dz) * (large ? 2 : 0.5), LIMITS.span)))} />
  </svg>
</div>

<style>
  .frame { fill: none; stroke: var(--fg); stroke-width: 5; stroke-linecap: round; stroke-linejoin: round; }
  .faint { opacity: .35; stroke-width: 2.5; }
  .ribbon { fill: color-mix(in srgb, var(--st-tension) 22%, transparent); stroke: var(--st-tension); stroke-width: 1.5; stroke-linejoin: round; }
  .bent { fill: none; stroke: var(--st-ok); stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; }
  .peak { fill: var(--st-tension); }
  .weight { fill: var(--load); }
  text.up { fill: var(--st-danger) !important; }
</style>
