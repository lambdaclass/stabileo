<script lang="ts">
  import { onMount, untrack, type Snippet } from 'svelte';
  import type { Drawing } from '../../lib/building/views';
  import { arcPath, areaPath, drawingBox, pathOf, type Box2 } from '../../lib/building/views';
  import type { P2 } from '../../lib/building/wall-bodies';
  import { heightValue } from '../../lib/axes/plan-names';
  import { sayArea, sayLength } from '../../lib/building/format';

  interface Props {
    drawing: Drawing;
    selected: ReadonlySet<string>;
    /** Changes when another drawing is shown, which is framed anew. */
    frame: string;
    paint?: (uid: string) => string | undefined;
    axes?: ReadonlyArray<{ name: string; axis: 'x' | 'y'; at: number }>;
    background?: string;
    pictures?: ReadonlyArray<{ id: string; image: string; x: number; y: number; width: number; height: number }>;
    extent?: Box2 | null;
    /** Room to leave around the drawing for what is drawn over it, m. */
    margin?: number;
    cursor?: string;
    panOnDrag?: boolean;
    over?: Snippet<[number]>;
    onpress?: (p: P2, uid: string | null, e: PointerEvent, reach: number) => void;
    onhover?: (p: P2 | null, uid: string | null, e: PointerEvent, reach: number) => void;
    onrelease?: (p: P2, uid: string | null, e: PointerEvent, moved: boolean) => void;
    ondouble?: (p: P2) => void;
    label: string;
  }
  let { drawing, selected, frame, paint, axes = [], background = '', pictures = [], extent = null, margin = 0, cursor = 'default', panOnDrag = true, over, onpress, onhover, onrelease, ondouble, label }: Props = $props();

  let host = $state<HTMLDivElement>();
  let size = $state({ w: 800, h: 600 });
  let scale = $state(60);
  let centre = $state<P2>({ x: 0, y: 0 });
  const px = $derived(1 / scale);

  const around = (): Box2 | null => [drawingBox(drawing), ...pictures.map((p) => ({ x0: p.x, x1: p.x + p.width, y0: p.y - p.height, y1: p.y }))].reduce<Box2 | null>((a, b) => (a && b ? { x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1) } : a ?? b), null);
  export function fit(): void {
    const b = around() ?? extent ?? { x0: -1, y0: -1, x1: 11, y1: 9 };
    const w = Math.max(b.x1 - b.x0, 1) + 2 * margin, h = Math.max(b.y1 - b.y0, 1) + 2 * margin, edge = size.w < 600 ? 44 : 150;
    const said = Math.max(0, ...drawing.labels.filter((l) => l.kind === 'level').map((l) => l.text.length + 9)) * 6.2, aside = Math.max(0, said - edge / 2 + 8);
    scale = Math.max(4, Math.min(400, Math.min((size.w - edge - aside) / w, (size.h - edge) / h)));
    centre = { x: (b.x0 + b.x1) / 2 + aside / 2 / scale, y: (b.y0 + b.y1) / 2 };
  }
  export function zoom(k: number, at?: P2): void {
    const next = Math.max(4, Math.min(800, scale * k)), c = at ?? centre;
    centre = { x: c.x + ((centre.x - c.x) * scale) / next, y: c.y + ((centre.y - c.y) * scale) / next };
    scale = next;
  }

  let framed = '';
  $effect(() => { void size; if (frame !== framed && size.w > 0) { framed = frame; untrack(fit); } });
  onMount(() => {
    const seen = new ResizeObserver(() => { if (host) { const r = host.getBoundingClientRect(); const first = framed === frame && size.w === 800; size = { w: r.width, h: r.height }; if (first) fit(); } });
    seen.observe(host!);
    const wheel = (e: WheelEvent) => { e.preventDefault(); if (e.ctrlKey || !e.shiftKey) zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), world(e)); else centre = { x: centre.x + (e.deltaX || e.deltaY) * px, y: centre.y }; };
    host!.addEventListener('wheel', wheel, { passive: false });
    // The click a touch leaves behind would land on whatever the touch just opened.
    const touched = (e: TouchEvent) => { if (!(e.target as Element).closest('button')) e.preventDefault(); };
    host!.addEventListener('touchend', touched, { passive: false });
    return () => { seen.disconnect(); host?.removeEventListener('wheel', wheel); host?.removeEventListener('touchend', touched); };
  });

  function world(e: { clientX: number; clientY: number }): P2 {
    const r = host!.getBoundingClientRect();
    return { x: centre.x + (e.clientX - r.left - r.width / 2) / scale, y: centre.y - (e.clientY - r.top - r.height / 2) / scale };
  }
  const uidOf = (e: PointerEvent): string | null => (document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-uid]') as HTMLElement | null)?.dataset.uid ?? null;

  const fingers = new Map<number, { x: number; y: number }>();
  let pan: { x: number; y: number; cx: number; cy: number; on: boolean } | null = null;
  let pinch: { d: number; scale: number } | null = null;
  let start: { x: number; y: number } | null = null, moved = false;
  const reachOf = (e: PointerEvent) => (e.pointerType === 'touch' ? 22 : 11) / scale;

  function down(e: PointerEvent) {
    host!.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2) { const [a, b] = [...fingers.values()] as [P2, P2]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), scale }; pan = null; moved = true; return; }
    start = { x: e.clientX, y: e.clientY }; moved = false;
    if (e.button === 1 || e.button === 2) { pan = { x: e.clientX, y: e.clientY, cx: centre.x, cy: centre.y, on: true }; e.preventDefault(); return; }
    if (panOnDrag) pan = { x: e.clientX, y: e.clientY, cx: centre.x, cy: centre.y, on: false };
    onpress?.(world(e), uidOf(e), e, reachOf(e));
  }
  function move(e: PointerEvent) {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && fingers.size >= 2) { const [a, b] = [...fingers.values()] as [P2, P2]; const d = Math.hypot(a.x - b.x, a.y - b.y); zoom((pinch.scale * d) / pinch.d / scale, world({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 })); return; }
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > (e.pointerType === 'touch' ? 8 : 4)) { moved = true; if (pan) pan.on = true; }
    if (pan?.on) { centre = { x: pan.cx - (e.clientX - pan.x) * px, y: pan.cy + (e.clientY - pan.y) * px }; return; }
    onhover?.(world(e), uidOf(e), e, reachOf(e));
  }
  function up(e: PointerEvent) {
    fingers.delete(e.pointerId);
    if (pinch) { if (!fingers.size) { pinch = null; start = null; } return; }
    const panned = pan?.on; pan = null;
    if (!start) return;
    start = null;
    if (!panned || !panOnDrag) onrelease?.(world(e), uidOf(e), e, moved);
  }

  const view = $derived(`${centre.x - size.w / 2 / scale} ${-centre.y - size.h / 2 / scale} ${size.w / scale} ${size.h / scale}`);
  const box = $derived(drawingBox(drawing) ?? extent);
  const roomSize = $derived(Math.min(0.32, 13 * px));
  /** A room's name in the width it has: whole, its number over it, or smaller. */
  function named(l: { text: string; area?: number; wide?: number; tall?: [number, number] }): { lines: string[]; size: number; up: number } {
    const fits = (lines: string[]) => (l.wide ? (l.wide * 0.94) / (0.58 * Math.max(...lines.map((x) => x.length))) : Infinity), gap = l.text.indexOf(' ');
    const sized = (lines: string[]) => {
      const high = lines.length * 1.15 + (l.area === undefined ? 0 : 1.1), size = Math.min(roomSize, fits(lines), l.tall ? ((l.tall[0] + l.tall[1]) * 0.94) / high : Infinity), half = (high * size) / 2;
      if (!l.tall) return { lines, size, up: 0 };
      return { lines, size, up: Math.max(half - l.tall[0], Math.min(l.tall[1] - half, 0)) + half - size * (0.575 + (lines.length - 1) * 1.15) };
    };
    if (fits([l.text]) >= roomSize || gap < 1 || !/^\d/.test(l.text)) return sized([l.text]);
    return sized([l.text.slice(0, gap), l.text.slice(gap + 1)]);
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="plan" bind:this={host} style:cursor role="application" aria-label={label} data-testid="building-plan"
  onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onpointerleave={(e) => { if (!fingers.size) onhover?.(null, null, e, 0); }} oncontextmenu={(e) => e.preventDefault()} ondblclick={(e) => ondouble?.(world(e))}>
  <svg viewBox={view} width="100%" height="100%" aria-hidden="true">
    {#each pictures as p (p.id)}<image class="picture" href={p.image} x={p.x} y={-p.y} width={p.width} height={p.height} preserveAspectRatio="none" data-testid="plan-picture" />{/each}
    {#if background}<path class="under" d={background} />{/if}
    {#if box}
      {#each axes as a (a.axis + a.name + a.at)}
        {@const at = a.axis === 'x' ? [a.at, box.y1 + 34 * px] : [box.x0 - 34 * px, a.at]}
        <path class="axis" d={a.axis === 'x' ? pathOf([[a.at, box.y0 - 14 * px], [a.at, box.y1 + 22 * px]]) : pathOf([[box.x0 - 22 * px, a.at], [box.x1 + 14 * px, a.at]])} />
        <circle class="bubble" cx={at[0]} cy={-at[1]!} r={11 * px} />
        <text class="bubble-t" x={at[0]} y={-at[1]!} font-size={11 * px}>{a.name}</text>
      {/each}
    {/if}
    {#each drawing.areas as a, i (i)}
      <path class="area {a.tone}" class:on={selected.has(a.uid)} class:edged={a.outlined === 'seen'} class:painted={!!paint?.(a.uid)} style:fill={paint?.(a.uid)} d={areaPath(a.polygons)} data-uid={a.uid} />
    {/each}
    {#each drawing.lines as l, i (i)}
      <path class="line {l.stroke}" class:on={l.uid !== undefined && selected.has(l.uid)} d={pathOf(l.points, l.closed)} data-uid={l.stroke === 'over' || l.stroke === 'symbol' ? l.uid : undefined} />
    {/each}
    {#each drawing.arcs as a, i (i)}<path class="line symbol" class:on={a.uid !== undefined && selected.has(a.uid)} d={arcPath(a)} />{/each}
    {#each drawing.labels as l, i (i)}
      {#if l.kind === 'level'}
        <text class="level-t" x={l.at[0]} y={-l.at[1]} font-size={11 * px}>{l.text} · {sayLength(heightValue(l.area ?? 0))}</text>
      {:else if l.kind === 'mark'}
        <text class="mark-t" x={l.at[0]} y={-l.at[1]} font-size={Math.min(0.34, 12 * px)}>{l.text}</text>
      {:else}
        {@const n = named(l)}
        {#each n.lines as line, k (k)}<text class="room-t" x={l.at[0]} y={-l.at[1] - n.up + (k - n.lines.length + 1) * n.size * 1.15} font-size={n.size}>{line}</text>{/each}
        {#if l.area !== undefined}<text class="room-a" x={l.at[0]} y={-l.at[1] - n.up + n.size * 1.2} font-size={n.size * 0.85}>{sayArea(l.area)}</text>{/if}
      {/if}
    {/each}
    {@render over?.(px)}
  </svg>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="zoom" onpointerdown={(e) => e.stopPropagation()} onpointerup={(e) => e.stopPropagation()} ondblclick={(e) => e.stopPropagation()}>
    <button onclick={() => zoom(1.35)} aria-label="+">+</button>
    <button onclick={() => zoom(1 / 1.35)} aria-label="−">−</button>
    <button onclick={fit} aria-label="⤢" data-testid="plan-fit">⤢</button>
  </div>
</div>

<style>
  .plan { position: relative; flex: 1; min-width: 0; min-height: 0; overflow: hidden; touch-action: none; user-select: none; background: var(--st-bg); outline: none; }
  svg { display: block; }
  path { vector-effect: non-scaling-stroke; }
  .picture { opacity: 0.55; pointer-events: none; } :global(html[data-theme='dark']) .picture { filter: invert(1); opacity: 0.45; }
  .under { fill: none; stroke: var(--st-text-3); stroke-width: 0.8; opacity: 0.55; pointer-events: none; }
  .axis { stroke: var(--st-canvas-axis); stroke-width: 1; stroke-dasharray: 14 4 2 4; fill: none; pointer-events: none; }
  .bubble { fill: var(--st-bg); stroke: var(--st-canvas-axis); stroke-width: 1; vector-effect: non-scaling-stroke; }
  .bubble-t, .room-t, .room-a { text-anchor: middle; dominant-baseline: central; fill: var(--st-text-2); pointer-events: none; font-family: var(--st-sans); }
  .room-t { fill: var(--st-text); font-weight: 600; }
  .mark-t { text-anchor: middle; dominant-baseline: central; fill: var(--st-text); font-weight: 600; font-family: var(--st-mono); paint-order: stroke; stroke: color-mix(in srgb, var(--st-bg) 75%, transparent); stroke-width: 3px; vector-effect: non-scaling-stroke; pointer-events: none; }
  .level-t { fill: var(--st-text-2); dominant-baseline: central; font-family: var(--st-sans); }
  .area { fill-rule: evenodd; stroke: transparent; stroke-width: 7; }
  .area.concrete { fill: color-mix(in srgb, var(--st-text) 62%, var(--st-bg)); }
  .area.masonry { fill: color-mix(in srgb, var(--st-text) 30%, var(--st-bg)); }
  .area.light { fill: color-mix(in srgb, var(--st-text) 18%, var(--st-bg)); }
  .area.steel { fill: color-mix(in srgb, var(--st-info) 65%, var(--st-bg)); }
  .area.glass { fill: var(--st-bg); }
  .area.finish { fill: color-mix(in srgb, var(--st-info) 7%, transparent); stroke-width: 0; }
  .area.room { fill: color-mix(in srgb, var(--st-text) 4%, transparent); stroke-width: 0; }
  .area.seen { fill: color-mix(in srgb, var(--st-text) 9%, var(--st-bg)); stroke: var(--st-text-3); stroke-width: 0.8; }
  .area.glass.edged { fill: color-mix(in srgb, var(--st-info) 18%, var(--st-bg)); stroke: var(--st-text-3); stroke-width: 0.8; }
  .area.on { fill: color-mix(in srgb, var(--st-selected) 55%, var(--st-bg)); }
  .area.room.on, .area.finish.on { fill: var(--st-selected-bg); }
  .line { fill: none; stroke-linejoin: round; }
  .line.cut { stroke: var(--st-text); stroke-width: 1.7; pointer-events: none; }
  .line.symbol { stroke: var(--st-text-2); stroke-width: 1.1; }
  .line.thin { stroke: var(--st-text-3); stroke-width: 0.8; pointer-events: none; }
  .line.over { stroke: var(--st-text-2); stroke-width: 1; stroke-dasharray: 6 4; }
  .line.axis { stroke: var(--st-canvas-axis); stroke-width: 1; stroke-dasharray: 14 4 2 4; pointer-events: none; }
  .line.on { stroke: var(--st-selected); stroke-width: 2; }
  .zoom { position: absolute; right: 10px; top: 10px; display: flex; flex-direction: column; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); overflow: hidden; background: var(--st-surface); }
  .zoom button { width: 32px; height: 32px; border: none; background: transparent; color: var(--st-text-2); font-size: 1rem; line-height: 1; cursor: pointer; }
  .zoom button + button { border-top: 1px solid var(--st-hair); }
  .zoom button:hover { background: var(--st-surface-3); color: var(--st-text); }
</style>
