<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { DragHandlers } from '../kit/drag';
  import Handle from '../kit/Handle.svelte';
  import Strip from '../kit/Strip.svelte';
  import { arrowPath, dimensionPath, linePath, loadPath, supportPath, type Pt } from '../kit/draw';
  import { clamp, gridStep, snap } from '../kit/frame';
  import { fixed, force, metres, millimetres, moment } from '../kit/units';
  import type { BeamResult } from './solve';
  import type { Sweep } from './sweep';
  import { LIMITS, reach, stretch, type BeamState } from './state';
  import { tb } from '../kit/i18n';

  let { s, r, sweep, scale, focus = $bindable(), badge, locked = false, lengths = LIMITS.length, onset, onhold, onrest }: {
    s: BeamState; r: BeamResult | null; sweep: Sweep | null; /** What a swept value is multiplied by to read it for the profile shown. */ scale: number;
    focus: number; badge: Snippet; /** The supports stay where they are. */ locked?: boolean; lengths?: readonly [min: number, max: number, step: number]; onset: (patch: Partial<BeamState>) => void; onhold: () => void; onrest: () => void;
  } = $props();

  let width = $state(800);
  let frozen = $state<number | null>(null);
  const small = $derived(width < 560);
  const left = $derived(small ? 30 : 56), right = $derived(small ? 30 : 56);
  const length = $derived(frozen ?? s.length);
  const k = $derived((width - left - right) / length);
  const x = $derived((m: number) => left + k * m);
  const back = $derived((px: number) => (px - left) / k);
  const step = $derived(gridStep({ s: k }, 4));

  const beamY = $derived(small ? 116 : 108);
  const strips = $derived(small ? 88 : 98);
  const sweepTop = $derived(beamY + 80);
  const sweepHeight = $derived(sweep ? strips + 8 : 0);
  const momentTop = $derived(sweepTop + sweepHeight + 6);
  const height = $derived(momentTop + strips + 2);
  const near = $derived(s.supports.reduce<number[]>((rows, at, i) => [...rows, i && x(at) - x(s.supports[i - 1]) < 66 ? 1 - rows[i - 1] : 0], []));

  const bays = $derived([0, ...s.supports, s.length].slice(1).map((to, i) => ({ i, from: [0, ...s.supports][i], to, q: s.dead + (s.on[i] ? s.live : 0) })).filter(b => b.to - b.from > 1e-9));
  const most = $derived(Math.max(s.dead + s.live, 1e-9));
  const sag = $derived(r && Math.abs(r.sag.v) > 0 ? (small ? 9 : 12) / Math.abs(r.sag.v) : 0);
  const bent = $derived(r ? r.deflection.map(([m, v]): Pt => [x(m), beamY - v * sag]) : [[x(0), beamY], [x(s.length), beamY]] as Pt[]);

  const curve = $derived(sweep ? sweep.points.map(([m, v]) => [m, v * scale] as const) : []);
  const say = $derived((v: number) => (sweep?.goal === 'deflection' ? millimetres(v) : moment(v)));
  const here = $derived.by(() => {
    if (!sweep || !r) return null;
    const v = Math.abs(sweep.goal === 'moment' ? r.peak.v : r.sag.v);
    return { x: s.supports[sweep.support], v, text: '' };
  });
  const isBest = $derived(!!here && !!sweep && Math.abs(here.x - sweep.best.x) < 0.02 * s.length);
  const sweepMarks = $derived(sweep && here ? [{ x: sweep.best.x, v: sweep.best.v * scale, text: '' }, here] : []);
  const momentMarks = $derived(r ? [r.sagging, r.hogging].filter(e => Math.abs(e.v) > 0.03 * Math.abs(r.peak.v) && Math.abs(e.v) > 0).map(e => ({ ...e, text: moment(Math.abs(e.v)) })) : []);

  function support(i: number): DragHandlers {
    const place = (to: number, snaps: boolean) => {
      const [from, until] = reach(s, i), even = i > 0 && i < s.supports.length - 1 ? [(s.supports[i - 1] + s.supports[i + 1]) / 2] : [0, s.length];
      const targets = snaps ? [...even, ...(sweep?.support === i ? [sweep.best.x] : [])] : [];
      const at = clamp(snaps ? snap(to, step, targets, 1.6 * step) : to, from, until);
      onset({ supports: s.supports.map((v, j) => (j === i ? at : v)) });
    };
    return {
      start: () => { focus = i; frozen = s.length; onhold(); },
      move: at => place(back(at.x), true),
      end: () => { frozen = null; onrest(); },
      nudge: (dx, dz, large) => { focus = i; place(s.supports[i] + (dx || dz) * (large ? 5 : 1) * Math.max(step, 0.01 * s.length), false); },
      tap: () => { focus = i; },
    };
  }
  function weight(i: number): DragHandlers {
    const place = (to: number) => onset({ points: s.points.map((p, j) => (j === i ? { ...p, x: clamp(snap(to, step), 0, s.length) } : p)) });
    return {
      start: () => { frozen = s.length; onhold(); }, move: at => place(back(at.x)), end: () => { frozen = null; onrest(); },
      nudge: (dx, dz, large) => place(s.points[i].x + (dx || dz) * (large ? 5 : 1) * Math.max(step, 0.01 * s.length)),
    };
  }
  const kind = (i: number) => (i === 0 && s.left === 'fixed' ? 'fixedLeft' : i === s.supports.length - 1 && s.right === 'fixed' ? 'fixedRight' : i === 0 ? 'pinned' : 'roller');
  const toggle = (i: number) => { onset({ on: s.on.map((v, j) => (j === i ? !v : v)) }); onrest(); };
  const long = (m: number) => clamp(Number((Math.round(m / lengths[2]) * lengths[2]).toFixed(6)), lengths[0], lengths[1]);
</script>

<div class="canvas" bind:clientWidth={width}>
  {@render badge()}
  <svg class="stage" viewBox="0 0 {width} {height}" {height} role="group" aria-label={tb('drawing')} data-testid="beam-stage">
    {#each bays as b (b.i)}
      {#if b.q > 0}{@const h = 12 + 26 * b.q / most}<path class="load" d={loadPath(x(b.from), x(b.to), beamY - 7, h, small ? 20 : 26)} />{/if}
      {#if s.live > 0}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <rect class="bay" x={x(b.from)} y={beamY - 52} width={k * (b.to - b.from)} height="48" onclick={() => toggle(b.i)} data-testid={`bay-${b.i}`} />
      {/if}
      {#if k * (b.to - b.from) > 62}<text x={x(b.from) + 4} y={beamY - 7 - (b.q > 0 ? 18 + 26 * b.q / most : 6)} class="strong" pointer-events="none">{b.q > 0 ? `${fixed(b.q, 1)} kN/m` : ''}</text>{/if}
    {/each}

    <path class="rest" d={linePath([[x(0), beamY], [x(s.length), beamY]])} />
    <path class="beam" d={linePath(bent)} />
    {#each bays as b (b.i)}
      {#if k * (b.to - b.from) > 40}<text x={x((b.from + b.to) / 2)} y={beamY + 27} text-anchor="middle">{metres(b.to - b.from)}</text>{/if}
    {/each}
    <path class="dimension" d={dimensionPath(x(0), beamY + 68, x(s.length), beamY + 68)} />

    {#each s.points as p, i}
      <path class="load" d={arrowPath(x(p.x), beamY - 68, x(p.x), beamY - 7, 10)} style:stroke-width="2.6" />
      <Handle x={x(p.x)} y={beamY - 74} axis="x" label={tb('point', { n: i + 1, x: metres(p.x) })} value={p.x} min={0} max={s.length} valuetext={`${force(p.p)}, ${metres(p.x)}`} testid={`point-${i}`} {...weight(i)}>
        <circle r="6" class="weight" /><text y="-12" text-anchor="middle" class="strong">{force(p.p)}</text>
      </Handle>
    {/each}

    {#each s.supports as at, i}
      {@const path = supportPath(kind(i), 0, 3)}{@const range = reach(s, i)}{@const still = locked || range[1] - range[0] < 1e-9}
      {#if still}
        <g transform="translate({x(at)} {beamY})"><path class="ground" d={path.ground} /><path class="support" d={path.outline} /></g>
      {:else}
        <Handle x={x(at)} y={beamY + 12} axis="x" hit={24} label={tb('support', { n: i + 1, x: metres(at) })} value={at} min={range[0]} max={range[1]} valuetext={metres(at)} testid={`support-${i}`} {...support(i)}>
          <g transform="translate(0 -12)" class="movable" class:focus={focus === i}><path class="ground" d={path.ground} /><path class="support" d={path.outline} /></g>
        </Handle>
      {/if}
      {#if r}<text x={clamp(x(at), 24, width - 24)} y={beamY + 47 + 13 * near[i]} text-anchor="middle" class="strong" class:up={r.reactions[i].r < 0}>{force(r.reactions[i].r)}</text>{/if}
    {/each}
    <Handle x={x(s.length)} y={beamY + 68} axis="x" r={5.5} hit={16} label={tb('length')} value={s.length} min={lengths[0]} max={lengths[1]} valuetext={metres(s.length)} testid="length-handle"
      start={() => { frozen = s.length; onhold(); }} end={() => { frozen = null; onrest(); }} move={at => onset(stretch(s, long(back(at.x))))} nudge={(dx, dz, large) => onset(stretch(s, long(s.length + (dx || dz) * (large ? 4 : 1) * lengths[2])))} />

    {#if sweep && curve.length}
      <Strip points={curve} {x} top={sweepTop} height={sweepHeight} {width} title={tb(`sweep.${sweep.goal}`)} tone="var(--st-provisional)" cursor={here?.x ?? null} marks={isBest ? sweepMarks.slice(1).map(m => ({ ...m, text: say(m.v) })) : sweepMarks.map((m, i) => ({ ...m, inner: i === 0, text: `${tb(i ? 'here' : 'best')}: ${say(m.v)}` }))} />
    {/if}
    {#if r}
      <Strip points={r.moment} {x} top={momentTop} height={strips} {width} title={tb('moment')} tone="var(--st-tension)" marks={momentMarks} down />
    {/if}
  </svg>
</div>
<svg class="stage" viewBox="0 0 {width} {2 * strips + 6}" height={2 * strips + 6} role="group" aria-label={`${tb('shear')}. ${tb('deflection')}`}>
    {#if r}
      <Strip points={r.shear} {x} top={0} height={strips} {width} title={tb('shear')} tone="var(--dev)" marks={Math.abs(r.shearPeak.v) > 0 ? [{ ...r.shearPeak, text: force(Math.abs(r.shearPeak.v)) }] : []} />
      <Strip points={r.deflection} {x} top={strips} height={strips} {width} title={tb('deflection')} tone="var(--st-ok)" marks={Math.abs(r.sag.v) > 0 ? [{ ...r.sag, text: millimetres(Math.abs(r.sag.v)) }] : []} />
    {/if}
</svg>

<style>
  .rest { stroke: var(--fg-2); stroke-dasharray: 4 4; stroke-width: 1; fill: none; }
  .beam { stroke: var(--fg); stroke-width: 5; fill: none; stroke-linecap: round; stroke-linejoin: round; }
  .bay { fill: transparent; cursor: pointer; }
  .bay:hover { fill: color-mix(in srgb, var(--load) 14%, transparent); }
  .weight { fill: var(--load); }
  .movable .support { stroke: var(--lp-accent); stroke-width: 2.4; }
  .focus .support { fill: color-mix(in srgb, var(--lp-accent) 55%, var(--stage-bg)); }
  text.up { fill: var(--st-danger) !important; }
</style>
