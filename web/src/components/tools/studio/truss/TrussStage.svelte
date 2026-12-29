<script lang="ts">
  import Handle from '../kit/Handle.svelte';
  import { arrowPath, dimensionPath, supportPath } from '../kit/draw';
  import { clamp, fitFrame, gridStep, type Frame } from '../kit/frame';
  import { fixed, force, metres, percent } from '../kit/units';
  import type { DragHandlers } from '../kit/drag';
  import { calm } from '../kit/reader';
  import type { Snippet } from 'svelte';
  import { tk, ts } from '../kit/i18n';
  import { hangNode, tributary, type Assessment, type Refusal } from './assess';
  import { addBar, addNode, moveNode, removeBar, removeNode } from './edit';
  import { mechanismOf } from './mechanism';
  import { LIMITS, type TrussState } from './state';
  import type { Geometry } from './shapes';

  export type View = 'forces' | 'use' | 'moved';
  export type Mode = 'move' | 'add' | 'erase';

  let { s, g, a, refusal, view, mode, symmetric, values, picked = $bindable(), badge, onset, ondraw, onhold, onrest }: {
    s: TrussState; g: Geometry; a: Assessment | null; refusal: Refusal | null;
    view: View; mode: Mode; symmetric: boolean; values: boolean; picked: number | null; badge: Snippet;
    onset: (patch: Partial<TrussState>) => void; ondraw: (g: Geometry) => void; onhold: () => void; onrest: () => void;
  } = $props();

  let width = $state(800);
  let held = $state.raw<Frame | null>(null);
  let chosen = $state<number | null>(null);
  let sway = $state(1);

  const box = $derived.by(() => {
    const xs = g.nodes.map(n => n.x), zs = g.nodes.map(n => n.z);
    return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  });
  const small = $derived(width < 560);
  const pad = $derived({ l: small ? 44 : 64, r: small ? 26 : 56, t: small ? 74 : 62, b: s.hang > 0 ? 96 : 66 });
  const height = $derived(clamp((width - pad.l - pad.r) * (box.z1 - box.z0) / Math.max(box.x1 - box.x0, 1e-6) + pad.t + pad.b, small ? 210 : 280, small ? 300 : 470));
  const f = $derived(held ?? fitFrame(box, width, height, pad));
  const step = $derived(gridStep(f));

  const slack = $derived(refusal?.mechanism ? mechanismOf(g) : null);
  $effect(() => {
    if (!(view === 'moved' && a) && !slack) { sway = 1; return; }
    if (calm()) { sway = 1; return; }
    const from = performance.now();
    let frame = requestAnimationFrame(function turn(now) { sway = 0.5 - 0.5 * Math.cos((now - from) / 520); frame = requestAnimationFrame(turn); });
    return () => cancelAnimationFrame(frame);
  });
  $effect(() => { if (mode !== 'add') chosen = null; });

  const amplify = $derived(a && a.sag > 0 ? 0.05 * width / (f.s * a.sag) : 0);
  const spots = $derived(g.nodes.map((n, k) => {
    const d = slack ? slack.move[k] : view === 'moved' && a ? a.nodes[k] : null, scale = slack ? 0.035 * (box.x1 - box.x0) * sway : amplify * sway;
    return { x: f.x(n.x + (d ? d.ux * scale : 0)), y: f.z(n.z + (d ? d.uz * scale : 0)) };
  }));
  const largest = $derived(a ? Math.max(...a.bars.map(b => Math.abs(b.n)), 1e-9) : 1);
  const loose = $derived(new Set(slack?.corners ?? []));

  function look(k: number) {
    const b = a?.bars[k];
    if (!b) return { colour: 'var(--fg-2)', thick: 3 };
    if (view === 'use') return { colour: b.ratio > 1 ? 'var(--st-danger)' : b.ratio > 0.8 ? 'var(--st-ok)' : b.ratio > 0.4 ? 'var(--st-warn)' : 'var(--fg-2)', thick: 2.5 + 5 * Math.min(1, b.ratio) };
    if (b.n === 0) return { colour: 'var(--fg-2)', thick: 1.8 };
    return { colour: b.n > 0 ? 'var(--st-tension)' : 'var(--dev)', thick: 2 + (small ? 4.5 : 7) * Math.abs(b.n) / largest };
  }
  const bars = $derived(g.bars.map((b, k) => ({ ...look(k), p: spots[b.a], q: spots[b.b], length: Math.hypot(spots[b.a].x - spots[b.b].x, spots[b.a].y - spots[b.b].y), zero: a?.bars[k]?.n === 0 })));

  const deck = $derived.by(() => {
    if (s.dead + s.live <= 0) return '';
    const share = tributary(g, s.deck), most = Math.max(...share, 1e-9);
    return g.nodes.map((_, k) => (share[k] > 1e-9 ? arrowPath(spots[k].x, spots[k].y - 14 - 26 * share[k] / most, spots[k].x, spots[k].y - 9, 8) : '')).join('');
  });
  const hung = $derived(s.hang > 0 ? hangNode(g, s.hangAt) : null);
  const name = (k: number) => ts('node', { n: k + 1, x: metres(g.nodes[k].x), z: metres(g.nodes[k].z) });

  const freeze = () => { held = f; onhold(); };
  const thaw = () => { held = null; onrest(); };
  const place = (k: number): DragHandlers => ({
    start: () => { if (mode === 'move') freeze(); },
    move: at => { if (mode === 'move') ondraw(moveNode(g, k, { x: f.mx(at.x), z: f.mz(at.y) }, s.span, symmetric, step)); },
    end: () => { if (mode === 'move') thaw(); },
    nudge: mode === 'move' ? (dx, dz, large) => { const by = large ? 5 * step : step; ondraw(moveNode(g, k, { x: g.nodes[k].x + dx * by, z: g.nodes[k].z + dz * by }, s.span, symmetric, step)); } : undefined,
    tap: () => {
      if (mode === 'erase') ondraw(removeNode(g, k));
      else if (mode === 'add') {
        if (chosen === null || chosen === k) chosen = chosen === k ? null : k;
        else { ondraw(addBar(g, chosen, k)); chosen = k; }
      }
    },
  });
  function blank(e: MouseEvent) {
    if ((e.target as Element).closest('.handle')) return;
    if (mode !== 'add' || chosen === null) { picked = null; return; }
    const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect(), from = chosen;
    chosen = null;
    ondraw(addNode(g, from, { x: f.mx((e.clientX - r.left) * f.width / r.width), z: f.mz((e.clientY - r.top) * f.height / r.height) }, step));
  }
  const press = (k: number) => { if (mode === 'erase') ondraw(removeBar(g, k)); else picked = picked === k ? null : k; };

  const sideX = $derived(f.x(box.x0) - (small ? 24 : 38));
  const baseY = $derived(f.z(box.z0) + (s.hang > 0 ? 74 : 44));
  const tall = $derived(s.drawn ? s.height : box.z1 - box.z0);
  const rise = (v: number) => clamp(Math.round(v / 0.05) * 0.05, LIMITS.height[0], LIMITS.height[1]);
  const wide = (v: number) => clamp(Math.round(v / LIMITS.span[2]) * LIMITS.span[2], LIMITS.span[0], LIMITS.span[1]);
</script>

<div class="canvas" bind:clientWidth={width}>
  {@render badge()}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <svg class="stage {mode}" viewBox="0 0 {f.width} {f.height}" height={f.height} role="group" aria-label={ts('drawing')} onclick={blank} data-testid="truss-stage">
    {#each g.supports as support}
      {@const wall = s.shape === 'cantilever' && !s.drawn}
      {@const path = supportPath(support.type === 'pinned' ? 'pinned' : 'roller', 0, 0)}
      {@const at = { x: f.x(g.nodes[support.node].x), y: f.z(g.nodes[support.node].z) }}
      <g transform="translate({at.x} {at.y}){wall ? ' rotate(90)' : ''}"><path class="ground" d={path.ground} /><path class="support" d={path.outline} /></g>
    {/each}

    {#if view === 'moved' || slack}<path class="ghost" d={g.bars.map(b => `M${f.x(g.nodes[b.a].x)} ${f.z(g.nodes[b.a].z)}L${f.x(g.nodes[b.b].x)} ${f.z(g.nodes[b.b].z)}`).join('')} />{/if}
    {#each bars as b, k}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions, a11y_mouse_events_have_key_events -->
      <g class="bar" class:picked={picked === k} class:worst={a !== null && k === a.governing && a.utilisation > 1} onclick={e => { e.stopPropagation(); press(k); }}
        onmouseenter={() => { if (mode === 'move' && !held) picked = k; }} data-testid={`bar-${k}`}>
        <path class="halo" d="M{b.p.x} {b.p.y}L{b.q.x} {b.q.y}" stroke-width={b.thick + 9} />
        <path class="member" class:zero={b.zero} d="M{b.p.x} {b.p.y}L{b.q.x} {b.q.y}" style:stroke={b.colour} stroke-width={b.thick} />
      </g>
    {/each}

    <path class="load" d={deck} />
    {#if deck}<text x={f.x((box.x0 + box.x1) / 2)} y={Math.min(...spots.map(p => p.y)) - 48} text-anchor="middle" class="strong">{fixed(s.dead + s.live, 1)} kN/m</text>{/if}
    {#if a && (values || picked !== null || a.utilisation > 1)}
      {#each a.bars as b, k}
        {#if (values && bars[k].length > (small ? 44 : 34)) || picked === k || (a.utilisation > 1 && k === a.governing)}
          <text class="strong" text-anchor="middle" x={(bars[k].p.x + bars[k].q.x) / 2} y={(bars[k].p.y + bars[k].q.y) / 2 + 4} pointer-events="none">{view === 'use' || (k === a.governing && a.utilisation > 1) ? percent(b.ratio) : force(b.n)}</text>
        {/if}
      {/each}
    {/if}

    <path class="dimension" d={dimensionPath(f.x(0), baseY, f.x(s.span), baseY)} />
    <text x={f.x(s.span / 2)} y={baseY - 7} text-anchor="middle" class="strong">{metres(s.span)}</text>
    <path class="dimension" d={dimensionPath(sideX, f.z(box.z0), sideX, f.z(box.z1))} />
    <text transform="translate({sideX - 7} {(f.z(box.z0) + f.z(box.z1)) / 2}) rotate(-90)" text-anchor="middle" class="strong">{metres(tall)}</text>

    {#if hung !== null}
      <path class="load" d={arrowPath(spots[hung].x, spots[hung].y + 10, spots[hung].x, spots[hung].y + 44, 9)} stroke-width="2.4" />
      <Handle x={spots[hung].x} y={spots[hung].y + 50} axis="x" label={ts('hang')} value={s.hangAt} min={0} max={1} valuetext={`${force(s.hang)}, x = ${metres(g.nodes[hung].x)}`} testid="hang-handle"
        start={freeze} end={thaw} move={at => onset({ hangAt: clamp((f.mx(at.x) - box.x0) / (box.x1 - box.x0), 0, 1) })} nudge={dx => onset({ hangAt: clamp(s.hangAt + dx / Math.max(2, s.panels), 0, 1) })}>
        <rect x="-9" y="-6" width="18" height="15" rx="2" class="weight" /><text x="15" y="6" class="strong">{force(s.hang)}</text>
      </Handle>
    {/if}
    {#each g.nodes as _, k}
      <Handle x={spots[k].x} y={spots[k].y} r={small ? 4.5 : 5.5} hit={small ? 15 : 14} label={name(k)} selected={chosen === k} testid={`node-${k}`} {...place(k)}>
        <circle r={small ? 4.5 : 5.5} class="joint" class:loose={loose.has(k)} class:chosen={chosen === k} />
      </Handle>
    {/each}
    {#if mode === 'move'}
      <Handle x={sideX} y={f.z(box.z1)} axis="y" r={6} label={ts('height')} value={s.height} min={LIMITS.height[0]} max={LIMITS.height[1]} valuetext={metres(s.height)} testid="height-handle"
        start={freeze} end={thaw} move={at => onset({ height: rise((s.drawn ? s.height / tall : 1) * (f.mz(at.y) - box.z0)) })} nudge={(dx, dz, large) => onset({ height: rise(s.height + (dz || dx) * (large ? 0.25 : 0.05)) })} />
      <Handle x={f.x(s.span)} y={baseY} axis="x" r={6} label={ts('span')} value={s.span} min={LIMITS.span[0]} max={LIMITS.span[1]} valuetext={metres(s.span)} testid="span-handle"
        start={freeze} end={thaw} move={at => onset({ span: wide(f.mx(at.x)) })} nudge={(dx, dz, large) => onset({ span: wide(s.span + (dx || dz) * (large ? 2 : 0.5)) })} />
    {/if}
  </svg>
</div>
<p class="hint">{#if picked !== null && a?.bars[picked]}{@const b = a.bars[picked]}<b>{ts(`group.${g.bars[picked].group}`)}</b>: {b.n === 0 ? ts('bar.idle') : ts(b.n > 0 ? 'bar.tension' : 'bar.compression', { force: force(Math.abs(b.n)), percent: percent(b.ratio) })}
  {:else}{ts(mode === 'add' ? (chosen === null ? 'hint.add' : 'hint.addNext') : mode === 'erase' ? 'hint.erase' : 'hint.move')}{/if}<span class="sr">{tk('studio.arrows')}</span></p>

<style>
  .halo { stroke: transparent; fill: none; stroke-linecap: round; }
  .bar { cursor: pointer; }
  .picked .halo { stroke: color-mix(in srgb, var(--fg) 22%, transparent); }
  .worst .halo { stroke: color-mix(in srgb, var(--st-danger) 40%, transparent); }
  .erase .bar:hover .member { stroke: var(--st-danger) !important; stroke-dasharray: 6 5; }
  .zero { stroke-dasharray: 2 5; }
  .ghost { stroke: var(--fg-2); stroke-width: 1; stroke-dasharray: 4 4; fill: none; opacity: .6; }
  .joint { fill: var(--stage-bg); stroke: var(--fg); stroke-width: 2; }
  .chosen { fill: var(--lp-accent); stroke: var(--lp-accent); }
  .loose { fill: var(--st-danger); stroke: var(--st-danger); }
  .weight { fill: var(--st-load, #d9a441); }
  svg { cursor: default; }
  svg.add { cursor: crosshair; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
