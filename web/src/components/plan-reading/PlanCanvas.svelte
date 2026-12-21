<script module lang="ts">
  const paths = new WeakMap<number[], string>();
  const boxes = new WeakMap<number[], [number, number, number, number] | null>();

  /** A DXF's line work as one SVG path, y up turned to the screen's y down; built once per drawing, not per edit. */
  export function linesPath(l: number[]): string {
    let d = paths.get(l);
    if (d !== undefined) return d;
    const parts: string[] = [];
    for (let i = 0; i + 3 < l.length; i += 4) parts.push(`M${l[i]} ${-l[i + 1]!}L${l[i + 2]} ${-l[i + 3]!}`);
    d = parts.join('');
    paths.set(l, d);
    return d;
  }

  function linesBox(l: number[]): [number, number, number, number] | null {
    if (boxes.has(l)) return boxes.get(l)!;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < l.length; i += 2) { x0 = Math.min(x0, l[i]!); x1 = Math.max(x1, l[i]!); y0 = Math.min(y0, l[i + 1]!); y1 = Math.max(y1, l[i + 1]!); }
    const b: [number, number, number, number] | null = x0 <= x1 ? [x0, y0, x1, y1] : null;
    boxes.set(l, b);
    return b;
  }
</script>

<script lang="ts">
  import { t, tp, i18n } from '../../lib/i18n';
  import { area, bbox, centroid, dist } from '../../lib/plan-reading/geometry';
  import { laidLayout } from '../../lib/plan-reading/stair-study';
  import type { PlanItem, PlanSheet, Pt, RegionItem, RegionKind } from '../../lib/plan-reading/types';
  import PlanStairMarks from './PlanStairMarks.svelte';

  export type CanvasTool = 'select' | 'wall' | 'column' | 'calibrate' | RegionKind;
  export type CanvasLayer = 'rooms' | 'walls' | 'openings' | 'regions' | 'columns' | 'dimensions' | 'grids';

  let {
    sheet,
    selection,
    tool,
    layers,
    opacity,
    view,
    onSelect,
    onMoveVertex,
    onCreate,
    onCalibrate,
  }: {
    sheet: PlanSheet;
    selection: string[];
    tool: CanvasTool;
    layers: Record<CanvasLayer, boolean>;
    opacity: number;
    view: 'overlay' | 'drawing' | 'reading';
    onSelect: (ids: string[]) => void;
    onMoveVertex: (id: string, index: number, to: Pt) => void;
    onCreate: (item: { kind: CanvasTool; points: Pt[] }) => void;
    onCalibrate: (a: Pt, b: Pt) => void;
  } = $props();

  // A DXF is drawn y up; the screen and a page image, y down.
  const yUp = $derived(sheet.source.kind === 'dxf');
  const toView = (p: Pt): Pt => (yUp ? [p[0], -p[1]] : p);
  const fromView = (p: Pt): Pt => (yUp ? [p[0], -p[1]] : p);

  function extent() {
    if (sheet.source.widthPx && sheet.source.heightPx) return { x: 0, y: 0, w: sheet.source.widthPx, h: sheet.source.heightPx };
    const pts: Pt[] = sheet.items.flatMap((it) => pointsOf(it).map(toView));
    const lb = sheet.source.lines ? linesBox(sheet.source.lines) : null;
    if (lb) pts.push(toView([lb[0], lb[1]]), toView([lb[2], lb[3]]));
    if (!pts.length) return { x: 0, y: -10, w: 10, h: 10 };
    const b = bbox(pts);
    const pad = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1]) * 0.05 || 1;
    return { x: b.min[0] - pad, y: b.min[1] - pad, w: b.max[0] - b.min[0] + 2 * pad, h: b.max[1] - b.min[1] + 2 * pad };
  }

  let box = $state({ x: 0, y: 0, w: 1, h: 1 });
  let fittedFor = '';
  $effect(() => {
    if (fittedFor === sheet.id) return;
    fittedFor = sheet.id;
    box = extent();
  });

  let svg = $state<SVGSVGElement>();
  let cw = $state(1000), ch = $state(700);
  /** View units per screen pixel, with the viewBox fitted inside the element as `meet` does. */
  const px = $derived(Math.max(box.w / Math.max(1, cw), box.h / Math.max(1, ch)));
  /** A label's halo, screen pixels: in the drawing's units, as a CSS width would be, it covers metres of the drawing. */
  const HALO = 2.5;

  function pointsOf(it: PlanItem): Pt[] {
    if ('outline' in it) return it.outline;
    if (it.kind === 'column') return [it.at];
    return [it.a, it.b];
  }

  const dxfPath = $derived.by(() => {
    const { lines, lineLayers, layerNames, hiddenLayers } = sheet.source;
    if (!lines) return '';
    if (!hiddenLayers?.length || !lineLayers || !layerNames) return linesPath(lines);
    const off = new Set(hiddenLayers);
    const parts: string[] = [];
    for (let i = 0; i + 3 < lines.length; i += 4) {
      if (off.has(layerNames[lineLayers[i / 4]!] ?? '')) continue;
      parts.push(`M${lines[i]} ${-lines[i + 1]!}L${lines[i + 2]} ${-lines[i + 3]!}`);
    }
    return parts.join('');
  });

  const USE_HUE: Record<string, number> = { living: 205, bedroom: 265, kitchen: 35, bathroom: 185, office: 225, circulation: 0, stair: 0, garage: 95, storage: 55, balcony: 150, terrace: 150, patio: 120, commercial: 320, technical: 15, other: 240, unknown: 0 };
  const fillOf = (r: RegionItem) => {
    if (r.kind === 'void') return 'transparent';
    if (r.kind === 'noColumn') return 'url(#pr-hatch-red)';
    if (r.kind === 'stair') return 'url(#pr-hatch)';
    if (r.kind === 'elevator') return 'hsl(0 0% 50% / 0.18)';
    if (r.kind === 'step') return 'hsl(45 90% 55% / 0.2)';
    const h = USE_HUE[r.use ?? 'unknown'] ?? 0;
    return r.use === 'unknown' || r.use === 'circulation' ? 'hsl(210 10% 60% / 0.16)' : `hsl(${h} 70% 55% / 0.22)`;
  };
  const poly = (o: Pt[]) => o.map((p) => toView(p).join(',')).join(' ');
  const k = $derived(sheet.scale.metresPerUnit);
  const m2 = (r: RegionItem) => (k ? `${(area(r.outline) * k * k).toLocaleString(i18n.locale, { maximumFractionDigits: 1 })} m²` : '');
  const metres = (a: Pt, b: Pt) => (k ? `${(dist(a, b) * k).toLocaleString(i18n.locale, { maximumFractionDigits: 2 })} m` : '');

  // Zones over the rooms they lie in, so a stair or a shaft inside a room can be picked.
  const regions = $derived(sheet.items.filter((i): i is RegionItem => 'outline' in i).sort((a, b) => Number(a.kind !== 'room') - Number(b.kind !== 'room')));
  const stairs = $derived(new Map(regions.flatMap((r) => { const l = r.kind === 'stair' ? laidLayout(sheet, r) : null; return l ? [[r.id, l] as const] : []; })));
  /** The outline of what was read, in view coordinates: the overall dimensions are drawn on it. */
  const readExtent = $derived.by(() => {
    const pts = sheet.items.flatMap((i) => (i.kind === 'wall' ? [toView(i.a), toView(i.b)] : []));
    return pts.length ? bbox(pts) : null;
  });
  const selected = $derived(new Set(selection));

  let draft = $state<Pt[]>([]);
  let hover = $state<Pt | null>(null);
  let drag: { id: string; index: number; at: Pt } | null = $state(null);
  let pan: { x: number; y: number; box: typeof box } | null = null;

  function svgPoint(e: { clientX: number; clientY: number }): Pt {
    const m = svg?.getScreenCTM();
    if (!svg || !m) return [0, 0];
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return [p.x, p.y];
  }

  function snapped(v: Pt, from?: Pt): Pt {
    const r = 8 * px;
    for (const it of sheet.items) for (const p of pointsOf(it)) { const q = toView(p); if (dist(q, v) <= r) return q; }
    if (from) {
      const dx = v[0] - from[0], dy = v[1] - from[1];
      const ang = (Math.atan2(Math.abs(dy), Math.abs(dx)) * 180) / Math.PI;
      if (ang < 5) return [v[0], from[1]];
      if (ang > 85) return [from[0], v[1]];
    }
    return v;
  }

  function pick(v: Pt): string | null {
    const r = 6 * px;
    const near = (a: Pt, b: Pt) => {
      const [p, q] = [toView(a), toView(b)];
      const dx = q[0] - p[0], dy = q[1] - p[1], L2 = dx * dx + dy * dy || 1;
      const tt = Math.max(0, Math.min(1, ((v[0] - p[0]) * dx + (v[1] - p[1]) * dy) / L2));
      return dist(v, [p[0] + tt * dx, p[1] + tt * dy]) <= r;
    };
    for (const it of [...sheet.items].reverse()) {
      if (!visible(it)) continue;
      if (it.kind === 'column' && dist(toView(it.at), v) <= 2 * r) return it.id;
      if ('a' in it && near(it.a, it.b)) return it.id;
    }
    for (const it of [...regions].reverse()) {
      if (!visible(it)) continue;
      const o = it.outline.map(toView);
      let inside = false;
      for (let i = 0, j = o.length - 1; i < o.length; j = i++) {
        const [xi, yi] = o[i]!, [xj, yj] = o[j]!;
        if ((yi > v[1]) !== (yj > v[1]) && v[0] < ((xj - xi) * (v[1] - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) return it.id;
    }
    return null;
  }

  function visible(it: PlanItem): boolean {
    if (view === 'drawing') return false;
    if (it.kind === 'room') return layers.rooms;
    if (it.kind === 'wall') return layers.walls;
    if (it.kind === 'door' || it.kind === 'window') return layers.openings;
    if (it.kind === 'column') return layers.columns;
    if (it.kind === 'dimension') return layers.dimensions;
    if (it.kind === 'grid') return layers.grids;
    return layers.regions;
  }

  function down(e: PointerEvent) {
    if (e.button === 1 || (e.button === 0 && e.altKey) || (e.button === 0 && tool === 'select' && !(e.target as Element).closest('[data-pick]'))) {
      if (tool === 'select' && e.button === 0 && !e.altKey) {
        const hit = pick(svgPoint(e));
        if (hit) { onSelect(e.shiftKey ? [...new Set([...selection, hit])] : [hit]); return; }
        if (!e.shiftKey) onSelect([]);
      }
      pan = { x: e.clientX, y: e.clientY, box: { ...box } };
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      return;
    }
    if (e.button !== 0) return;
    const v = snapped(svgPoint(e), draft.at(-1));
    if (tool === 'select') {
      const hit = pick(v);
      onSelect(hit ? (e.shiftKey ? [...new Set([...selection, hit])] : [hit]) : []);
      return;
    }
    if (tool === 'column') { onCreate({ kind: 'column', points: [fromView(v)] }); return; }
    if (tool === 'wall' || tool === 'calibrate') {
      if (draft.length === 0) { draft = [v]; return; }
      const a = fromView(draft[0]!), b = fromView(v);
      draft = [];
      if (dist(a, b) === 0) return;
      if (tool === 'wall') onCreate({ kind: 'wall', points: [a, b] });
      else onCalibrate(a, b);
      return;
    }
    if (draft.length >= 3 && dist(v, draft[0]!) <= 10 * px) { closeRegion(); return; }
    draft = [...draft, v];
  }

  function closeRegion() {
    const pts = draft.filter((p, i) => i === 0 || dist(p, draft[i - 1]!) > 2 * px);
    if (pts.length >= 3) onCreate({ kind: tool, points: pts.map(fromView) });
    draft = [];
  }

  function move(e: PointerEvent) {
    if (pan) {
      box = { ...pan.box, x: pan.box.x - (e.clientX - pan.x) * px, y: pan.box.y - (e.clientY - pan.y) * px };
      return;
    }
    const v = svgPoint(e);
    if (drag) { drag = { ...drag, at: snapped(v) }; return; }
    hover = draft.length ? snapped(v, draft.at(-1)) : v;
  }

  function up() {
    pan = null;
    if (drag) {
      const from = handles.find((h) => h.id === drag!.id && h.index === drag!.index)?.p;
      if (!from || dist(from, drag.at) > 0) onMoveVertex(drag.id, drag.index, fromView(drag.at));
      drag = null;
    }
  }

  function wheel(e: WheelEvent) {
    e.preventDefault();
    const v = svgPoint(e);
    const f = Math.exp(e.deltaY * 0.0015);
    box = { x: v[0] - (v[0] - box.x) * f, y: v[1] - (v[1] - box.y) * f, w: box.w * f, h: box.h * f };
  }

  export function fit() { box = extent(); }
  export function cancel() { draft = []; drag = null; }

  const handles = $derived(sheet.items.filter((i) => selected.has(i.id)).flatMap((i) => pointsOf(i).map((p, index) => ({ id: i.id, index, p: toView(p) }))));
</script>

<div class="pr-wrap" bind:clientWidth={cw} bind:clientHeight={ch}>
<svg
  bind:this={svg}
  class="pr-canvas"
  class:drawing={tool !== 'select'}
  viewBox="{box.x} {box.y} {box.w} {box.h}"
  preserveAspectRatio="xMidYMid meet"
  role="application"
  aria-label={t('planRead.canvas')}
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointerleave={() => (hover = null)}
  ondblclick={() => { if (draft.length >= 3) closeRegion(); }}
  onwheel={wheel}
  data-testid="plan-canvas"
>
  <defs>
    <pattern id="pr-hatch" width={8 * px} height={8 * px} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2={8 * px} stroke="var(--st-text-3)" stroke-width={px} />
    </pattern>
    <pattern id="pr-hatch-red" width={10 * px} height={10 * px} patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
      <line x1="0" y1="0" x2="0" y2={10 * px} stroke="var(--st-danger)" stroke-width={1.2 * px} stroke-opacity="0.7" />
    </pattern>
  </defs>

  {#if view !== 'reading'}
    <g opacity={opacity}>
      {#if sheet.source.image}
        <image href={sheet.source.image} x="0" y="0" width={sheet.source.widthPx} height={sheet.source.heightPx} preserveAspectRatio="none" />
      {:else if dxfPath}
        <path d={dxfPath} stroke="var(--st-text-2)" stroke-width="1" fill="none" vector-effect="non-scaling-stroke" />
      {/if}
    </g>
  {/if}

  {#each regions as r (r.id)}
    {#if visible(r)}
      <polygon
        data-pick
        data-kind={r.kind}
        points={poly(r.outline)}
        fill={fillOf(r)}
        stroke={r.certainty === 'uncertain' ? 'var(--st-warn)' : r.kind === 'noColumn' ? 'var(--st-danger)' : 'var(--st-interactive)'}
        stroke-width={(selected.has(r.id) ? 2.5 : 1) * px}
        stroke-dasharray={r.kind === 'void' || r.kind === 'step' || r.certainty === 'uncertain' ? `${6 * px} ${4 * px}` : undefined}
        class:sel={selected.has(r.id)}
      />
      {#if r.kind === 'room' || r.kind === 'stair' || r.kind === 'elevator' || r.kind === 'step'}
        {@const c = toView(centroid(r.outline))}
        <text x={c[0]} y={c[1]} font-size={12 * px} text-anchor="middle" class="pr-label" stroke-width={HALO * px}>{r.name ?? (r.kind === 'room' && r.use && r.use !== 'unknown' ? t(`planRead.use.${r.use}`) : t(`planRead.kind.${r.kind}`))}</text>
        {#if r.kind === 'room' && k}<text x={c[0]} y={c[1] + 14 * px} font-size={10 * px} text-anchor="middle" class="pr-sub" stroke-width={HALO * px}>{m2(r)}</text>{/if}
        {#if r.kind === 'step' && r.dropM !== undefined}<text x={c[0]} y={c[1] + 14 * px} font-size={10 * px} text-anchor="middle" class="pr-sub" stroke-width={HALO * px}>{r.dropM >= 0 ? '−' : '+'}{Math.abs(r.dropM).toLocaleString(i18n.locale, { maximumFractionDigits: 2 })} m</text>{/if}
      {/if}
      {#if r.kind === 'stair' && k && stairs.get(r.id) && view !== 'drawing'}
        <PlanStairMarks layout={stairs.get(r.id)!} {k} {px} halo={HALO} {toView} />
      {/if}
      {#if r.kind === 'elevator'}
        {@const b = bbox(r.outline.map(toView))}
        <path d="M{b.min[0]} {b.min[1]}L{b.max[0]} {b.max[1]}M{b.max[0]} {b.min[1]}L{b.min[0]} {b.max[1]}" stroke="var(--st-text-3)" stroke-width={px} />
      {/if}
    {/if}
  {/each}

  {#each sheet.items as it (it.id)}
    {#if visible(it)}
      {#if it.kind === 'wall'}
        {@const a = toView(it.a)}{@const b = toView(it.b)}
        <line data-pick data-kind="wall" x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]}
          stroke={selected.has(it.id) ? 'var(--st-selected)' : it.bearing === 'bearing' ? 'var(--st-text)' : it.certainty === 'uncertain' ? 'var(--st-warn)' : 'var(--st-interactive)'}
          stroke-width={(it.bearing === 'bearing' ? 5 : 3) * px} stroke-linecap="round" stroke-opacity={view === 'overlay' && !selected.has(it.id) ? 0.7 : 1} />
      {:else if it.kind === 'door' || it.kind === 'window'}
        {@const a = toView(it.a)}{@const b = toView(it.b)}
        {@const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1}
        {@const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]}
        {@const n = [-u[1]!, u[0]!]}
        {@const color = selected.has(it.id) ? 'var(--st-selected)' : it.certainty === 'uncertain' ? 'var(--st-warn)' : it.kind === 'door' ? 'var(--st-value)' : 'var(--st-interactive)'}
        <line data-pick data-kind={it.kind} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} stroke-width={(selected.has(it.id) ? 3 : 1.5) * px}
          stroke-dasharray={it.certainty === 'uncertain' ? `${4 * px} ${3 * px}` : undefined} />
        {#if it.kind === 'door'}
          {@const tip = [a[0] + n[0]! * len, a[1] + n[1]! * len]}
          <path d="M{a[0]} {a[1]}L{tip[0]} {tip[1]}A{len} {len} 0 0 0 {b[0]} {b[1]}" fill="none" stroke={color} stroke-width={1.5 * px} stroke-opacity="0.85" />
        {:else}
          {@const w = k ? 0.07 / k : 3 * px}
          {#each [-w, w] as off (off)}
            <line x1={a[0] + n[0]! * off} y1={a[1] + n[1]! * off} x2={b[0] + n[0]! * off} y2={b[1] + n[1]! * off} stroke={color} stroke-width={1.5 * px} />
          {/each}
        {/if}
      {:else if it.kind === 'column'}
        {@const c = toView(it.at)}
        <rect data-pick x={c[0] - 5 * px} y={c[1] - 5 * px} width={10 * px} height={10 * px} fill={selected.has(it.id) ? 'var(--st-selected)' : 'var(--st-text)'} />
      {:else if it.kind === 'dimension'}
        {@const a = toView(it.a)}{@const b = toView(it.b)}
        <line data-pick x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={selected.has(it.id) ? 'var(--st-selected)' : 'var(--st-warn)'} stroke-width={px} />
        <text x={(a[0] + b[0]) / 2} y={(a[1] + b[1]) / 2 - 4 * px} font-size={10 * px} text-anchor="middle" class="pr-dim" stroke-width={HALO * px}>{it.valueM.toLocaleString(i18n.locale)} m</text>
      {:else if it.kind === 'grid'}
        {@const a = toView(it.a)}{@const b = toView(it.b)}
        <line data-pick x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--st-text-3)" stroke-opacity="0.45" stroke-width={px} stroke-dasharray={`${12 * px} ${4 * px} ${2 * px} ${4 * px}`} />
        {#if it.label}<text x={a[0]} y={a[1]} font-size={11 * px} class="pr-sub" stroke-width={HALO * px}>{it.label}</text>{/if}
      {/if}
    {/if}
  {/each}

  {#if layers.dimensions && view !== 'drawing' && k}
    <g class="model-dims" data-testid="plan-model-dims">
      {#each sheet.items as it (it.id)}
        {#if it.kind === 'wall' && dist(it.a, it.b) * k >= 0.5}
          {@const a = toView(it.a)}{@const b = toView(it.b)}
          {@const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1}
          {@const n = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len]}
          <text x={(a[0] + b[0]) / 2 + n[0]! * 9 * px} y={(a[1] + b[1]) / 2 + n[1]! * 9 * px + 3 * px} font-size={9 * px} text-anchor="middle" class="pr-dim" stroke-width={HALO * px}>{metres(it.a, it.b)}</text>
        {/if}
      {/each}
      {#if readExtent}
        {@const lo = readExtent.min}{@const hi = readExtent.max}
        {@const yb = hi[1] + 22 * px}{@const xl = lo[0] - 22 * px}
        <path d="M{lo[0]} {yb}H{hi[0]}M{lo[0]} {yb - 5 * px}V{yb + 5 * px}M{hi[0]} {yb - 5 * px}V{yb + 5 * px}M{xl} {lo[1]}V{hi[1]}M{xl - 5 * px} {lo[1]}H{xl + 5 * px}M{xl - 5 * px} {hi[1]}H{xl + 5 * px}" stroke="var(--st-text-2)" stroke-width={px} fill="none" />
        <text x={(lo[0] + hi[0]) / 2} y={yb + 14 * px} font-size={11 * px} text-anchor="middle" class="pr-dim" stroke-width={HALO * px}>{((hi[0] - lo[0]) * k).toLocaleString(i18n.locale, { maximumFractionDigits: 2 })} m</text>
        <text x={xl - 8 * px} y={(lo[1] + hi[1]) / 2} font-size={11 * px} text-anchor="middle" class="pr-dim" stroke-width={HALO * px} transform="rotate(-90 {xl - 8 * px} {(lo[1] + hi[1]) / 2})">{((hi[1] - lo[1]) * k).toLocaleString(i18n.locale, { maximumFractionDigits: 2 })} m</text>
      {/if}
    </g>
  {/if}

  {#each handles as h (`${h.id}:${h.index}`)}
    {@const at = drag && drag.id === h.id && drag.index === h.index ? drag.at : h.p}
    <circle
      cx={at[0]} cy={at[1]} r={5 * px}
      class="pr-handle"
      role="presentation"
      onpointerdown={(e) => { e.stopPropagation(); if (tool === 'select') { drag = { id: h.id, index: h.index, at: h.p }; svg?.setPointerCapture(e.pointerId); } }}
    />
  {/each}

  {#if draft.length}
    {@const pts = [...draft, ...(hover ? [hover] : [])]}
    <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--st-accent)" stroke-width={2 * px} stroke-dasharray={`${5 * px} ${3 * px}`} />
    {#if hover && (tool === 'wall' || tool === 'calibrate') && k}
      <text x={hover[0] + 8 * px} y={hover[1] - 8 * px} font-size={11 * px} class="pr-dim" stroke-width={HALO * px}>{metres(fromView(draft[0]!), fromView(hover))}</text>
    {/if}
    {#each draft as p, i (i)}<circle cx={p[0]} cy={p[1]} r={3 * px} fill="var(--st-accent)" />{/each}
  {/if}
</svg>
</div>
<span class="pr-zoom-hint">{tp('planRead.canvasHint', { tool: t(`planRead.toolHint.${tool}`) })}</span>

<style>
  .pr-wrap { position: absolute; inset: 0; }
  .pr-canvas { width: 100%; height: 100%; display: block; background: var(--st-surface-2); touch-action: none; user-select: none; cursor: grab; }
  .pr-canvas.drawing { cursor: crosshair; }
  .pr-canvas :global(.sel) { filter: drop-shadow(0 0 2px var(--st-selected)); }
  .pr-label { fill: var(--st-text); font-family: inherit; font-weight: 600; pointer-events: none; paint-order: stroke; stroke: var(--st-surface-2); stroke-linejoin: round; }
  .pr-sub { fill: var(--st-text-2); font-family: inherit; pointer-events: none; paint-order: stroke; stroke: var(--st-surface-2); stroke-linejoin: round; }
  .pr-dim { fill: var(--st-warn); font-family: var(--st-mono); pointer-events: none; paint-order: stroke; stroke: var(--st-surface-2); stroke-linejoin: round; }
  .pr-handle { fill: var(--st-surface); stroke: var(--st-selected); stroke-width: 2px; vector-effect: non-scaling-stroke; cursor: move; }
  .pr-zoom-hint { position: absolute; left: 10px; bottom: 8px; font-size: 0.62rem; color: var(--st-text-3); pointer-events: none; }
</style>
