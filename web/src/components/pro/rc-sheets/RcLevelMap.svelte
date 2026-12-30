<script lang="ts">
  import { i18n, t, tp } from '../../../lib/i18n';
  import { heldStatus } from '../../../lib/store/combination-gaps.svelte';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { fitView, panBy, wheelFactor, zoomAt, type PlanView } from '../../../lib/rc-sheets/plan-view';
  import { cellBands, columnLines, momentField, pressureMap, stripDiagrams, stripOutline, triangleBands, useField, type MapField } from '../../../lib/rc-sheets/level-map';
  import { deflectionTriangles, levelMapOf } from '../../../lib/store/rc-level-map';
  import { scaleBarLength, type PlanItem, type Pt } from '../../../lib/rc-sheets/structure-plan';
  import { placeStructureLabels } from '../../../lib/rc-sheets/structure-plan-labels';
  import { colourFor } from '../../../lib/three/colour-maps';
  import type { SheetRows } from '../../../lib/store/rc-sheets.svelte';
  import type { PaneView } from '../../../lib/store/rc-panes.svelte';
  import type { SheetFamily } from '../../../lib/rc-sheets/types';

  let { rows, storey, view, result = '', selected, onopen }: {
    rows: SheetRows; storey: string; view: PaneView; result?: string; selected: ReadonlySet<string>; onopen: (family: SheetFamily | 'line', key: string) => void;
  } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const BANDS = 10, BUBBLE = 10, DIM_ROW = 22, NAMES_FROM = 14, BARS_FROM = 46;

  let w = $state(0), h = $state(0);
  let moved = $state.raw<PlanView | null>(null);
  let hover = $state<string | null>(null);
  const map = $derived(levelMapOf(storey, rows));
  const home = $derived(fitView(map.bounds, w, h, map.axes.length ? 58 : 40));
  const v = $derived(moved ?? home);
  const limits = $derived([home.k * 0.4, Math.max(home.k * 40, 400)] as const);
  $effect(() => { void storey; moved = null; });

  const face = $derived(view === 'bottomX' || view === 'bottomY' || view === 'topX' || view === 'topY' ? view : null);
  const field = $derived<MapField | null>(face ? momentField(map.slabs, face) : view === 'use' ? useField(map.slabs) : view === 'pressure' ? pressureMap(rows.footing) : null);
  const tris = $derived(view === 'deflection' && result ? deflectionTriangles(map.slabs, result) : []);
  const triRange = $derived.by(() => {
    let lo = Infinity, hi = -Infinity;
    for (const x of tris) for (const q of x.v) { if (q < lo) lo = q; if (q > hi) hi = q; }
    return tris.length ? [lo, hi] as const : null;
  });
  const range = $derived<readonly [number, number] | null>(view === 'use' ? (field?.cells.length ? [0, 1] : null) : field ? (field.max > field.min ? [field.min, field.max] : null) : triRange);
  const bands = $derived.by(() => {
    if (!range) return [];
    if (tris.length) return triangleBands(tris, range[0], range[1], BANDS);
    if (!field) return [];
    return cellBands(view === 'use' ? field.cells.filter((c) => c.v <= 1) : field.cells, range[0], range[1], BANDS);
  });
  const over = $derived(view === 'use' && field ? cellBands(field.cells.filter((c) => c.v > 1), 0, 1, 1)[0]! : '');
  const colour = (i: number) => `#${colourFor('shell', i, 0, BANDS - 1).toString(16).padStart(6, '0')}`;

  const strips = $derived(view === 'stripsX' ? stripDiagrams(map.slabs, 'x') : view === 'stripsY' ? stripDiagrams(map.slabs, 'y') : []);
  const stripMax = $derived(Math.max(0, ...strips.map((s) => s.peak)));
  const stripUnit = $derived(stripMax > 0 ? 0.9 / stripMax : 0);
  const outline = (p: ReadonlyArray<readonly [number, number]>) => p.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(3)} ${y.toFixed(3)}`).join('');

  const X = (x: number) => x * v.k, Y = (y: number) => -y * v.k;
  const pts = (p: readonly Pt[]) => p.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(' ');
  const cm = (m: number) => fmt(m * 100, 0);
  const painted = $derived(view !== 'plan');
  const labelK = $derived(2 ** (Math.round(Math.log2(Math.max(v.k, 1e-6)) * 2) / 2));
  const text = (it: PlanItem) => (painted || labelK < BARS_FROM ? it.name : `${it.name} · ${it.bars}`);
  const labels = $derived.by(() => {
    if (labelK < NAMES_FROM) return [];
    const at = placeStructureLabels(map.items, text, { char: 5.6 / labelK, height: 11 / labelK, gap: 3 / labelK });
    return map.items.flatMap((it) => { const s = at.get(it.key); return s ? [{ key: it.key, text: text(it), at: s.at, rot: s.rot }] : []; });
  });
  const axesX = $derived(map.axes.filter((a) => a.a[0] === a.b[0]).sort((p, q) => p.a[0] - q.a[0]));
  const axesY = $derived(map.axes.filter((a) => a.a[0] !== a.b[0]).sort((p, q) => p.a[1] - q.a[1]));
  const linesX = $derived(axesX.length ? axesX.map((a) => a.a[0]) : columnLines(map.items, 0));
  const linesY = $derived(axesY.length ? axesY.map((a) => a.a[1]) : columnLines(map.items, 1));
  const gaps = (at: number[]) => at.slice(1).map((b, i) => ({ mid: (at[i]! + b) / 2, len: b - at[i]! }));
  const bar = $derived(scaleBarLength(v.k, 70));
  const empty = $derived(!map.items.length && !map.slabs.length && !map.footings.length);
  const nothing = $derived(painted && !empty && !range && !strips.length);

  const unit = $derived(face ? 'kN·m/m' : view === 'pressure' ? 'kPa' : view === 'deflection' ? 'mm' : '');
  const shown = (x: number) => (view === 'use' ? `${fmt(x * 100, 0)} %` : fmt(x, view === 'pressure' ? 0 : 1));
  const peaks = $derived.by(() => {
    if (field) return field.peaks.map((p) => ({ ...p, text: Number.isFinite(p.v) ? shown(p.v) : '∞' }));
    if (!tris.length || !triRange) return [];
    let best = { at: [0, 0] as [number, number], v: -Infinity };
    for (const x of tris) x.v.forEach((q, i) => { if (q > best.v) best = { at: x.p[i]!, v: q }; });
    return [{ ...best, key: 'worst', text: shown(best.v) }];
  });

  type Target = { family: SheetFamily | 'line'; key: string };
  const familyOf = (it: PlanItem): Target['family'] => (it.kind === 'beam' ? 'line' : it.kind);
  const isOn = (key: string) => selected.has(key);
  const open = (x: Target) => { if (!dragged) onopen(x.family, x.key); };
  const enter = (e: KeyboardEvent, x: Target) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onopen(x.family, x.key); } };

  let svg = $state<SVGSVGElement | null>(null);
  let dragged = false;
  const fingers = new Map<number, { x: number; y: number }>();
  const local = (e: { clientX: number; clientY: number }) => { const r = svg!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  function wheel(e: WheelEvent) {
    e.preventDefault();
    const p = local(e);
    moved = zoomAt(v, p.x, p.y, wheelFactor(e.deltaY, e.deltaMode), limits);
  }
  $effect(() => {
    const el = svg;
    if (!el) return;
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });
  function press(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button > 1) return;
    if (!fingers.size) dragged = false;
    fingers.set(e.pointerId, local(e));
  }
  function drag(e: PointerEvent) {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const now = local(e);
    if (fingers.size === 1) {
      if (!dragged && Math.hypot(now.x - was.x, now.y - was.y) < 4) return;
      if (!dragged) svg?.setPointerCapture(e.pointerId);
      dragged = true;
      moved = panBy(v, now.x - was.x, now.y - was.y);
    } else if (fingers.size === 2) {
      const other = [...fingers].find(([id]) => id !== e.pointerId)![1];
      const d0 = Math.hypot(was.x - other.x, was.y - other.y), d1 = Math.hypot(now.x - other.x, now.y - other.y);
      dragged = true;
      if (d0 > 1) moved = zoomAt(panBy(v, (now.x - was.x) / 2, (now.y - was.y) / 2), (now.x + other.x) / 2, (now.y + other.y) / 2, d1 / d0, limits);
    }
    fingers.set(e.pointerId, now);
  }
  const lift = (e: PointerEvent) => { fingers.delete(e.pointerId); };
  const zoomBy = (f: number) => (moved = zoomAt(v, w / 2, h / 2, f, limits));
</script>

{#snippet hit(x: Target, label: string, on: boolean, body: import('svelte').Snippet)}
  <g class="hit" class:on class:hov={hover === x.key} role="button" tabindex="0" aria-label={label} data-testid="rc-map-item" data-key={x.key} data-family={x.family} data-on={on || undefined}
    onclick={() => open(x)} onkeydown={(e) => enter(e, x)} onmouseenter={() => (hover = x.key)} onmouseleave={() => (hover = null)} onfocus={() => (hover = x.key)} onblur={() => (hover = null)}>
    <title>{label}</title>
    {@render body()}
  </g>
{/snippet}

<div class="rlm" class:painted bind:clientWidth={w} bind:clientHeight={h} data-testid="rc-level-map" data-storey={storey} data-view={view} data-zoom={(v.k / home.k).toFixed(3)}>
  {#if w && h && !empty}
    <svg bind:this={svg} width={w} height={h} role="application" aria-label={t(`rcSheets.pane.view.${view}`)} onpointerdown={press} onpointermove={drag} onpointerup={lift} onpointercancel={lift} ondblclick={() => (moved = null)}>
      <g transform="matrix({v.k} 0 0 {-v.k} {v.x} {v.y})">
        {#each map.slabs as r (r.key)}
          {@const b = r.demand.bounds}
          {#if b}{#snippet body()}<rect x={b.x0} y={b.y0} width={b.x1 - b.x0} height={b.y1 - b.y0} class="slab st-{heldStatus(r.status)}" />{/snippet}{@render hit({ family: 'slab', key: r.key }, `${r.name} · h ${cm(r.h)} cm`, isOn(r.key), body)}{/if}
        {/each}
        {#each map.footings as { row: r, box: b } (r.key)}
          {#snippet body()}<rect x={b.x0} y={b.y0} width={b.x1 - b.x0} height={b.y1 - b.y0} class="footing st-{heldStatus(r.status)}" />{/snippet}{@render hit({ family: 'footing', key: r.key }, `${r.name} · ${cm(r.B)}×${cm(r.L)}×${cm(r.h)}`, isOn(r.key), body)}
        {/each}
        <g class="paint" data-testid="rc-map-paint">
          {#each bands as d, i (i)}{#if d}<path {d} fill={colour(i)} data-band={i} />{/if}{/each}
          {#if over}<path d={over} class="over" data-testid="rc-map-over" />{/if}
        </g>
        {#each strips as s, i (i)}<path d="{outline(stripOutline(s, stripUnit * s.width))}Z" class="strip {s.layer}" class:bad={s.ratio > 1} data-testid="rc-map-strip" data-layer={s.layer} />{/each}
        {#each map.axes as a (a.name + a.a.join())}<line x1={a.a[0]} y1={a.a[1]} x2={a.b[0]} y2={a.b[1]} class="axis" />{/each}
        {#each map.items as it (it.key)}
          {#snippet body()}
            {#if it.kind === 'beam'}{#each it.spans as s, j (j)}<line x1={s.a[0]} y1={s.a[1]} x2={s.b[0]} y2={s.b[1]} class="beam st-{heldStatus(it.status)}" stroke-width={Math.max(s.width, 3 / v.k)} />{/each}
            {:else}<polygon points={pts(it.outline)} class="solid st-{heldStatus(it.status)}" />{#if it.kind === 'column' && v.k > 60}{#each it.rebars as r, j (j)}<circle cx={r.at[0]} cy={r.at[1]} r={r.dia / 2000} class="rebar" />{/each}{/if}{/if}
          {/snippet}{@render hit({ family: familyOf(it), key: it.key }, `${it.name} · ${it.bars} · ${t(`rcSheets.status.${heldStatus(it.status)}`)}`, isOn(it.key), body)}
        {/each}
      </g>
      <g transform="translate({v.x} {v.y})" class="texts">
        {#each axesX.length ? [] : linesX as x (x)}<line x1={X(x)} x2={X(x)} y1={Y(map.bounds.y1) - 6} y2={Y(map.bounds.y1) - DIM_ROW + 2} class="lead" />{/each}
        {#each axesY.length ? [] : linesY as y (y)}<line x1={X(map.bounds.x0) - 6} x2={X(map.bounds.x0) - DIM_ROW + 2} y1={Y(y)} y2={Y(y)} class="lead" />{/each}
        {#each axesX as a (a.name)}
          <line x1={X(a.a[0])} x2={X(a.a[0])} y1={Y(map.bounds.y1)} y2={Y(map.bounds.y1) - DIM_ROW - BUBBLE} class="lead" />
          <circle cx={X(a.a[0])} cy={Y(map.bounds.y1) - DIM_ROW - 2 * BUBBLE} r={BUBBLE} class="bubble" /><text x={X(a.a[0])} y={Y(map.bounds.y1) - DIM_ROW - 2 * BUBBLE} class="bname">{a.name}</text>
        {/each}
        {#each gaps(linesX) as g (g.mid)}{#if g.len * v.k > 26}<text x={X(g.mid)} y={Y(map.bounds.y1) - DIM_ROW + 8} class="dim" data-testid="rc-map-dim">{fmt(g.len, 2)}</text>{/if}{/each}
        {#each axesY as a (a.name)}
          <line x1={X(map.bounds.x0)} x2={X(map.bounds.x0) - DIM_ROW - BUBBLE} y1={Y(a.a[1])} y2={Y(a.a[1])} class="lead" />
          <circle cx={X(map.bounds.x0) - DIM_ROW - 2 * BUBBLE} cy={Y(a.a[1])} r={BUBBLE} class="bubble" /><text x={X(map.bounds.x0) - DIM_ROW - 2 * BUBBLE} y={Y(a.a[1])} class="bname">{a.name}</text>
        {/each}
        {#each gaps(linesY) as g (g.mid)}{#if g.len * v.k > 26}<text x={X(map.bounds.x0) - DIM_ROW + 8} y={Y(g.mid)} class="dim" transform="rotate(-90 {X(map.bounds.x0) - DIM_ROW + 8} {Y(g.mid)})">{fmt(g.len, 2)}</text>{/if}{/each}
        {#if v.k >= NAMES_FROM}
          {#each painted ? [] : map.slabs as r (r.key)}{#if r.demand.bounds}<text x={X((r.demand.bounds.x0 + r.demand.bounds.x1) / 2)} y={Y((r.demand.bounds.y0 + r.demand.bounds.y1) / 2)} class="lbl slabn" class:on={isOn(r.key)}>{r.name} · h {cm(r.h)}</text>{/if}{/each}
          {#each map.footings as { row: r, box: b } (r.key)}<text x={X((b.x0 + b.x1) / 2)} y={Y(b.y0) + 11} class="lbl foot" class:on={isOn(r.key)}>{r.name}{v.k >= BARS_FROM * 0.6 ? ` · ${cm(r.B)}×${cm(r.L)}×${cm(r.h)}` : ''}</text>{/each}
        {/if}
        {#each labels as l (l.key)}<text x={X(l.at[0])} y={Y(l.at[1])} class="lbl" class:on={isOn(l.key)} transform={l.rot ? `rotate(${-l.rot} ${X(l.at[0])} ${Y(l.at[1])})` : undefined}>{l.text}</text>{/each}
        {#each peaks as p (p.key)}<text x={X(p.at[0])} y={Y(p.at[1])} class="peak" data-testid="rc-map-peak" data-key={p.key} data-value={p.v}>{p.text}</text>{/each}
        {#each strips as s, i (i)}{#if s.width * v.k > 22}{@const at = s.dir === 'x' ? [s.peakAt, s.at] : [s.at, s.peakAt]}<text x={X(at[0]!)} y={Y(at[1]!) + (s.layer === 'bottom' ? 9 : -3)} class="peak">{fmt(s.peak, 1)}</text>{/if}{/each}
      </g>
    </svg>
    <div class="tools" role="group" aria-label={t('rcSheets.pane.zoom')}>
      <button type="button" onclick={() => zoomBy(1.4)} title={t('rcSheets.pane.zoomIn')} aria-label={t('rcSheets.pane.zoomIn')} data-testid="rc-map-in">+</button>
      <button type="button" onclick={() => zoomBy(1 / 1.4)} title={t('rcSheets.pane.zoomOut')} aria-label={t('rcSheets.pane.zoomOut')} data-testid="rc-map-out">−</button>
      <button type="button" onclick={() => (moved = null)} title={t('rcSheets.pane.fit')} aria-label={t('rcSheets.pane.fit')} disabled={!moved} data-testid="rc-map-fit">⤢</button>
    </div>
    <div class="scale" style="width: {bar * v.k}px">{fmt(bar, bar < 1 ? 1 : 0)} m</div>
    {#if range}
      <div class="ramp" data-testid="rc-map-ramp" data-min={range[0]} data-max={range[1]}>
        <span>{shown(range[1])} {unit}</span>
        <div>{#each { length: BANDS } as _, i (i)}<i style="background: {colour(BANDS - 1 - i)}"></i>{/each}</div>
        <span>{shown(range[0])} {unit}</span>
        {#if over}<span class="past"><i></i>&gt; 100 %</span>{/if}
      </div>
    {:else if strips.length}
      <div class="ramp keys"><span><i class="bottom"></i>{t('rcSheets.col.bottom')}</span><span><i class="top"></i>{t('rcSheets.col.top')}</span><span>{tp('rcSheets.pane.stripMax', { v: fmt(stripMax, 1) })}</span></div>
    {:else if !painted}
      <div class="ramp keys">{#each [...new Set(['ok', 'warn', 'fail'].map(heldStatus))] as s (s)}<span class="st-{s}"><i class="state"></i>{t(`rcSheets.status.${s}`)}</span>{/each}</div>
    {/if}
  {/if}
  {#if empty}<p class="none" data-testid="rc-map-empty">{t('rcSheets.pane.empty')}</p>{:else if nothing}<p class="none" data-testid="rc-map-nothing">{t(view === 'pressure' ? 'rcSheets.pane.noPressure' : view === 'deflection' ? 'rcSheets.pane.noDeflection' : 'rcSheets.pane.noSlabs')}</p>{/if}
</div>

<style>
  .rlm { position: relative; width: 100%; height: 100%; min-height: 0; overflow: hidden; background: var(--st-surface); }
  svg { display: block; position: absolute; inset: 0; touch-action: none; cursor: grab; user-select: none; }
  svg:active { cursor: grabbing; }
  .st-ok { --c: var(--st-ok); }
  .st-held { --c: var(--st-warn); }
  .st-warn { --c: var(--st-text-2); }
  .st-fail { --c: var(--st-danger); }
  .st-none { --c: var(--st-text-3); }
  .painted svg { --c: var(--st-text-3); }
  .painted :is(.beam, .solid, .footing, .slab):is(.st-ok, .st-held, .st-warn, .st-fail, .st-none) { --c: var(--st-text-3); }
  .painted .slab.st-fail { stroke: var(--st-text-3); stroke-width: 0.8; }
  svg :is(rect, line, polygon, path, circle) { vector-effect: non-scaling-stroke; }
  .beam { vector-effect: none !important; stroke: var(--c); opacity: 0.45; }
  .hit { cursor: pointer; outline: none; }
  .slab { fill: var(--st-surface-2); stroke: var(--st-text-3); stroke-width: 0.8; }
  .slab.st-fail { stroke: var(--st-danger); stroke-width: 1.4; }
  .footing { fill: color-mix(in srgb, var(--c) 12%, var(--st-surface-2)); stroke: var(--c); stroke-width: 1.2; }
  .solid { fill: color-mix(in srgb, var(--c) 45%, var(--st-surface)); stroke: var(--c); stroke-width: 1.2; }
  .rebar { fill: var(--st-text); }
  .hov .beam, .hit:focus-visible .beam { opacity: 0.75; }
  .hov :is(.slab, .footing), .hit:focus-visible :is(.slab, .footing) { fill: var(--st-surface-3, var(--st-surface-2)); }
  .on .beam { stroke: var(--st-info); opacity: 0.95; }
  .on .solid { fill: var(--st-info); stroke: var(--st-info); }
  .on :is(.slab, .footing) { stroke: var(--st-info); stroke-width: 2.4; fill: color-mix(in srgb, var(--st-info) 16%, var(--st-surface-2)); }
  .paint { pointer-events: none; opacity: 0.82; }
  .over { fill: var(--st-danger); }
  .strip { pointer-events: none; stroke-width: 0.8; }
  .strip.bottom { fill: color-mix(in srgb, var(--st-rc-plan-bx) 45%, transparent); stroke: var(--st-rc-plan-bx); }
  .strip.top { fill: color-mix(in srgb, var(--st-rc-plan-ty) 45%, transparent); stroke: var(--st-rc-plan-ty); }
  .strip.bad { stroke: var(--st-danger); stroke-width: 2; }
  .axis { stroke: var(--st-text-3); stroke-width: 0.7; stroke-dasharray: 10 3 2 3; opacity: 0.7; pointer-events: none; }
  .texts { pointer-events: none; }
  .lead { stroke: var(--st-text-3); stroke-width: 0.7; }
  .bubble { fill: var(--st-surface); stroke: var(--st-text-2); stroke-width: 0.9; }
  .bname { font-size: 10px; fill: var(--st-text); text-anchor: middle; dominant-baseline: central; font-weight: 600; }
  .dim { font-size: 10px; fill: var(--st-text-2); text-anchor: middle; font-family: var(--st-mono); }
  .lbl { font-size: 10px; fill: var(--st-text); text-anchor: middle; dominant-baseline: central; font-family: var(--st-mono); paint-order: stroke; stroke: var(--st-surface); stroke-width: 2.5px; }
  .lbl.slabn { fill: var(--st-text-3); }
  .lbl.foot { dominant-baseline: auto; }
  .lbl.on { fill: var(--st-info); font-weight: 700; }
  .peak { font-size: 10px; font-weight: 700; fill: var(--st-text); text-anchor: middle; dominant-baseline: central; font-family: var(--st-mono); paint-order: stroke; stroke: var(--st-surface); stroke-width: 3px; }
  .tools { position: absolute; right: 8px; top: 8px; display: flex; flex-direction: column; border: 1px solid var(--st-hair); border-radius: 5px; overflow: hidden; background: var(--st-surface-2); }
  .tools button { width: 28px; height: 28px; border: 0; background: none; color: var(--st-text); font-size: 0.9rem; cursor: pointer; }
  .tools button + button { border-top: 1px solid var(--st-hair); }
  .tools button:hover:not(:disabled) { background: var(--st-surface-3, var(--st-surface)); }
  .tools button:disabled { opacity: 0.4; cursor: default; }
  .scale { position: absolute; left: 10px; bottom: 8px; border: solid var(--st-text-2); border-width: 0 1px 1.5px; font: 0.62rem var(--st-mono); color: var(--st-text-2); text-align: center; line-height: 1.3; pointer-events: none; }
  .ramp { position: absolute; right: 8px; bottom: 8px; padding: 5px 7px; border: 1px solid var(--st-hair); border-radius: 5px; background: color-mix(in srgb, var(--st-surface) 90%, transparent); font: 0.64rem var(--st-mono); color: var(--st-text); display: flex; flex-direction: column; gap: 3px; align-items: flex-end; pointer-events: none; }
  .ramp div { display: flex; flex-direction: column; width: 14px; }
  .ramp div i { height: 9px; }
  .ramp.keys { flex-direction: row; flex-wrap: wrap; gap: 4px 10px; font-family: inherit; }
  .ramp.keys span, .past { display: inline-flex; align-items: center; gap: 4px; }
  .ramp.keys i, .past i { width: 10px; height: 10px; border-radius: 2px; }
  .past i { background: var(--st-danger); }
  i.bottom { background: var(--st-rc-plan-bx); }
  i.top { background: var(--st-rc-plan-ty); }
  i.state { background: var(--c); }
  .none { position: absolute; left: 10px; top: 10px; max-width: calc(100% - 70px); margin: 0; padding: 5px 9px; border: 1px solid var(--st-hair); border-radius: 5px; background: var(--st-surface-2); font-size: 0.72rem; color: var(--st-text-2); pointer-events: none; }
</style>
