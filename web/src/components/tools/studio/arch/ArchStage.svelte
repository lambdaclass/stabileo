<script lang="ts">
  import type { Snippet } from 'svelte';
  import Handle from '../kit/Handle.svelte';
  import { arrowPath, dimensionPath, linePath, loadPath, stretches, supportPath, type Pt } from '../kit/draw';
  import { clamp, fitFrame, type Frame } from '../kit/frame';
  import { fixed, force, metres, millimetres, moment } from '../kit/units';
  import type { ArchResult } from './solve';
  import { axis } from './shape';
  import { LIMITS, type ArchState } from './state';
  import { ta } from '../kit/i18n';

  export type View = 'thrust' | 'moment' | 'axial' | 'moved';
  let { s, r, view, badge, onset, onhold, onrest }: {
    s: ArchState; r: ArchResult | null; view: View; badge: Snippet; onset: (patch: Partial<ArchState>) => void; onhold: () => void; onrest: () => void;
  } = $props();

  let width = $state(800);
  let held = $state.raw<Frame | null>(null);
  const small = $derived(width < 560);
  const pad = $derived({ l: small ? 54 : 92, r: small ? 54 : 92, t: small ? 96 : 92, b: 74 });
  const height = $derived(clamp((width - pad.l - pad.r) * s.rise / s.span + pad.t + pad.b, small ? 270 : 340, small ? 350 : 520));
  const f = $derived(held ?? fitFrame({ x0: 0, x1: s.span, z0: 0, z1: s.rise }, width, height, pad));
  const z = $derived(axis(s.curve, s.span, s.rise));
  const points = $derived(r?.stations ?? Array.from({ length: 33 }, (_, k) => ({ x: s.span * k / 32, z: k === 0 || k === 32 ? 0 : z(s.span * k / 32), n: 0, m: 0, v: 0 })));
  const line = $derived(points.map((p): Pt => [f.x(p.x), f.z(p.z)]));
  /** Unit normals of the axis on the screen, pointing outward. */
  const normals = $derived(line.map((_, k) => {
    const a = line[Math.max(0, k - 1)], b = line[Math.min(line.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l] as const;
  }));
  const beside = (offsets: readonly number[]) => line.map((p, k): Pt => [p[0] + normals[k][0] * offsets[k], p[1] + normals[k][1] * offsets[k]]);
  const band = $derived((half: number) => `${linePath(beside(line.map(() => half)))}${linePath(beside(line.map(() => -half)).reverse()).replace('M', 'L')}Z`);
  const ribbon = (offsets: readonly number[]) => `${linePath(line)}${linePath(beside(offsets).reverse()).replace('M', 'L')}Z`;

  const ring = $derived(s.build === 'masonry' ? s.thickness * f.s : 0);
  const reach = $derived(small ? 30 : 46);
  const drawn = $derived.by(() => {
    if (!r) return null;
    if (view === 'moment') { const most = Math.max(Math.abs(r.bending.m), 0.04 * r.beamMoment, 1e-9); return points.map(p => -reach * p.m / most); }
    if (view === 'axial') { const most = Math.max(r.axial.n, 1e-9); return points.map(p => reach * p.n / most); }
    return null;
  });
  const bent = $derived.by(() => {
    if (!r || view !== 'moved') return null;
    const most = Math.max(...r.moved.map(d => Math.hypot(d.ux, d.uz)), 1e-12), k = reach / most;
    return points.map((p, j): Pt => [f.x(p.x) + r.moved[j].ux * k, f.z(p.z) - r.moved[j].uz * k]);
  });
  const thrust = $derived(stretches(r?.thrust ?? [], ([, h]) => h < 2.2 * s.rise + 1 && h > -s.rise - 1).filter(run => run.length > 1).map(run => linePath(run.map(([m, h]): Pt => [f.x(m), f.z(h)]))).join(''));
  const mark = $derived.by(() => {
    if (!r || view === 'thrust') return null;
    const of = view === 'axial' ? r.axial : r.bending, k = points.findIndex(p => p.x === of.x);
    if (view === 'moved') { const j = r.moved.reduce((best, d, i) => (Math.abs(d.uz) > Math.abs(r.moved[best].uz) ? i : best), 0); return { at: bent![j], text: millimetres(r.sag) }; }
    if (view === 'moment' && Math.abs(of.m) < 0.005 * r.beamMoment) return null;
    return { at: beside(drawn!)[k], text: view === 'axial' ? force(of.n) : moment(Math.abs(of.m)) };
  });

  const deckY = $derived(Math.max(small ? 74 : 62, f.z(s.rise) - 26));
  const most = $derived(Math.max(s.load + s.half, 1e-9));
  const loads = $derived([[0, s.load + s.half], [0.5, s.load]].map(([from, q]) => (q > 0 ? loadPath(f.x(from * s.span), f.x((from + 0.5) * s.span), deckY, 10 + 18 * q / most, small ? 18 : 24) : '')).join(''));
  const pointX = $derived(s.at * s.span);
  const ground = $derived(f.z(0));
  const support = $derived(supportPath(s.ends === 'fixed' ? 'fixedBottom' : 'pinned', 0, 0));
  const roller = $derived(supportPath('roller', 0, 0));
  const pushes = $derived(r ? clamp(18 + 26 * r.horizontal / Math.max(r.total, 1e-9), 18, small ? 34 : 60) : 0);

  const freeze = () => { held = f; onhold(); };
  const thaw = () => { held = null; onrest(); };
  const rise = (v: number) => clamp(Math.round(v / 0.05) * 0.05, LIMITS.rise[0] * s.span, LIMITS.rise[1] * s.span);
  const wide = (v: number) => { const span = clamp(Math.round(v / LIMITS.span[2]) * LIMITS.span[2], LIMITS.span[0], LIMITS.span[1]); return { span, rise: s.rise * span / s.span }; };
</script>

<div class="canvas" bind:clientWidth={width}>
  {@render badge()}
  <svg class="stage" viewBox="0 0 {f.width} {f.height}" height={f.height} role="group" aria-label={ta('drawing')} data-testid="arch-stage">
    <path class="load" d={loads} />
    {#if s.load + s.half > 0}<text x={f.x(0)} y={deckY - 34} class="strong">{fixed(s.load + s.half, 1)} kN/m</text>{/if}
    {#if s.half > 0 && s.load > 0}<text x={f.x(s.span)} y={deckY - 34} text-anchor="end" class="strong">{fixed(s.load, 1)} kN/m</text>{/if}

    {#if s.build === 'masonry'}
      <path class="stone" d={band(ring / 2)} />
      <path class="third" d={band(ring / 6)} />
    {/if}
    {#if s.ends === 'tied' && r?.tie}<path class="tie" d="M{f.x(0)} {ground}H{f.x(s.span)}" /><text x={f.x(s.span / 2)} y={ground - 8} text-anchor="middle" class="strong">{force(r.tie.force)}</text>{/if}
    {#if drawn}<path class="ribbon {view}" d={ribbon(drawn)} />{/if}
    <path class="arch" class:thin={s.build === 'masonry'} d={linePath(line)} />
    {#if bent}<path class="bent" d={linePath(bent)} />{/if}
    {#if thrust}<path class="thrust" d={thrust} data-testid="arch-thrust" />{/if}
    {#if mark}<circle class="peak" cx={mark.at[0]} cy={mark.at[1]} r="3" /><text x={clamp(mark.at[0], 40, f.width - 40)} y={mark.at[1] - 8} text-anchor="middle" class="strong">{mark.text}</text>{/if}

    {#each [0, 1] as end}
      {@const path = end === 1 && s.ends === 'tied' ? roller : support}
      <g transform="translate({f.x(end * s.span)} {ground})"><path class="ground" d={path.ground} /><path class="support" d={path.outline} /></g>
      {#if r && s.ends !== 'tied' && r.horizontal > 0}
        {@const x0 = f.x(end * s.span) + (end ? 1 : -1) * (12 + pushes)}
        <path class="push" d={arrowPath(f.x(end * s.span) + (end ? 12 : -12), ground, x0, ground, 9)} />
        <text x={clamp(x0, 34, f.width - 34)} y={ground - 9} text-anchor="middle" class="strong">{force(r.horizontal)}</text>
      {/if}
      {#if r}<text x={f.x(end * s.span)} y={ground + 38} text-anchor="middle">↑ {force(r.vertical[end])}</text>{/if}
    {/each}
    {#if s.ends === 'three'}<circle class="hinge" cx={f.x(s.span / 2)} cy={f.z(s.rise)} r="4.5" />{/if}

    <path class="dimension" d={dimensionPath(f.x(0), ground + 56, f.x(s.span), ground + 56)} />
    <text x={f.x(s.span / 2)} y={ground + 50} text-anchor="middle" class="strong">{metres(s.span)}</text>
    <path class="dimension" d={dimensionPath(f.x(s.span / 2), ground, f.x(s.span / 2), f.z(s.rise))} stroke-dasharray="3 4" />
    <text x={f.x(s.span / 2) + 8} y={(ground + f.z(s.rise)) / 2 + 4} class="strong">{metres(s.rise)}</text>

    {#if s.point > 0}
      <path class="load" d={arrowPath(f.x(pointX), deckY - 28, f.x(pointX), f.z(z(pointX)) - ring / 2 - 3, 10)} style:stroke-width="2.6" />
      <Handle x={f.x(pointX)} y={deckY - 32} axis="x" label={ta('pointAt', { x: metres(pointX) })} value={s.at} min={0} max={1} valuetext={`${force(s.point)}, ${metres(pointX)}`} testid="point-handle"
        start={freeze} end={thaw} move={at => onset({ at: clamp(Math.round(f.mx(at.x) / s.span * 200) / 200, 0, 1) })} nudge={(dx, dz, large) => onset({ at: clamp(s.at + (dx || dz) * (large ? 0.05 : 0.01), 0, 1) })}>
        <circle r="6" class="weight" /><text x="11" y="1" class="strong">{force(s.point)}</text>
      </Handle>
    {/if}
    <Handle x={f.x(s.span / 2)} y={f.z(s.rise)} axis="y" label={ta('rise')} value={s.rise} min={LIMITS.rise[0] * s.span} max={LIMITS.rise[1] * s.span} valuetext={metres(s.rise)} testid="rise-handle"
      start={freeze} end={thaw} move={at => onset({ rise: rise(f.mz(at.y)) })} nudge={(dx, dz, large) => onset({ rise: rise(s.rise + (dz || dx) * (large ? 0.5 : 0.1)) })} />
    <Handle x={f.x(s.span)} y={ground + 56} axis="x" r={5.5} hit={16} label={ta('span')} value={s.span} min={LIMITS.span[0]} max={LIMITS.span[1]} valuetext={metres(s.span)} testid="span-handle"
      start={freeze} end={thaw} move={at => onset(wide(f.mx(at.x)))} nudge={(dx, dz, large) => onset(wide(s.span + (dx || dz) * (large ? 2 : 0.5)))} />
  </svg>
</div>

<style>
  .arch { fill: none; stroke: var(--fg); stroke-width: 5; stroke-linecap: round; stroke-linejoin: round; }
  .thin { stroke-width: 1.2; stroke-dasharray: 5 4; }
  .stone { fill: color-mix(in srgb, var(--fg-2) 30%, transparent); stroke: var(--fg-2); }
  .third { fill: color-mix(in srgb, var(--st-ok) 26%, transparent); }
  .ribbon { stroke-width: 1.5; stroke-linejoin: round; }
  .moment { fill: color-mix(in srgb, var(--st-tension) 22%, transparent); stroke: var(--st-tension); }
  .axial { fill: color-mix(in srgb, var(--dev) 22%, transparent); stroke: var(--dev); }
  .bent { fill: none; stroke: var(--st-ok); stroke-width: 2.5; }
  .thrust { fill: none; stroke: var(--st-provisional); stroke-width: 2.4; stroke-dasharray: 7 4; }
  .tie { stroke: var(--st-tension); stroke-width: 3; fill: none; }
  .push { stroke: var(--dev); fill: var(--dev); stroke-width: 2.4; }
  .hinge { fill: var(--stage-bg); stroke: var(--fg); stroke-width: 2; }
  .peak { fill: var(--fg); }
  .weight { fill: var(--load); }
</style>
