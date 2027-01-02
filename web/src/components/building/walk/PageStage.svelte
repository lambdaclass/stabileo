<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { drawPart } from '../../../lib/building/walk/page-file';
  import { fileOf } from '../../../lib/building/walk/files';
  import { themedContext } from '../../../lib/theme/ink';
  import type { Pt } from '../../../lib/building/walk/types';

  export interface Pin { id: string; n: string; at: Pt; tone: string; on: boolean; look: boolean; held: boolean; label: string }
  interface Props {
    ratio: number; frame: string; label: string;
    svg?: string; picture?: string; pdf?: { file: string; page: number } | null;
    pins?: readonly Pin[]; inks?: ReadonlyArray<{ id: string; tone: string; closed: boolean; points: readonly Pt[] }>;
    squares?: ReadonlyArray<{ x: number; y: number; side: number }>; picks?: readonly Pt[];
    draw?: 'cloud' | 'pencil' | null; cursor?: string; missing?: string; /** What a panel covers from the bottom of the screen, px. */ covered?: number;
    ontap?: (p: Pt) => void; ondraw?: (kind: 'cloud' | 'pencil', points: Pt[]) => void; onpin?: (id: string) => void;
  }
  let { ratio, frame, label, svg = '', picture = '', pdf = null, pins = [], inks = [], squares = [], picks = [], draw = null, cursor = 'default', missing = '', covered = 0, ontap, ondraw, onpin }: Props = $props();

  let host = $state<HTMLDivElement>(), sharp = $state<HTMLCanvasElement>();
  let size = $state({ w: 0, h: 0 }), wide = $state(600), corner = $state<Pt>({ x: 0, y: 0 });
  let url = $state(''), lost = $state(false), sharpAt = $state('');
  const MOST = 9000, PICTURE = 2400;

  export function fit(): void { const edge = size.w < 600 ? 12 : 40; wide = Math.max(60, Math.min(size.w - edge, (size.h - edge) / ratio)); corner = { x: (size.w - wide) / 2, y: (size.h - wide * ratio) / 2 }; }
  function zoom(k: number, at: Pt = { x: size.w / 2, y: size.h / 2 }): void {
    const next = Math.max(Math.min(200, size.w / 2), Math.min(MOST, wide * k)), q = next / wide;
    corner = { x: at.x - (at.x - corner.x) * q, y: at.y - (at.y - corner.y) * q }; wide = next;
  }
  /** Brings a point of the page to the middle, close enough to read round it. */
  export function show(p: Pt): void { wide = Math.max(wide, Math.min(MOST, size.w * 2)); corner = { x: size.w / 2 - p.x * wide, y: size.h / 2 - p.y * wide }; }

  let lifted: { from: Pt; to: Pt } | null = null;
  const chosen = $derived(pins.find((p) => p.on));
  $effect(() => {
    const p = covered ? chosen?.at : undefined, h = size.h;
    untrack(() => {
      if (!p) { if (lifted && corner.x === lifted.to.x) corner = { x: corner.x, y: corner.y + lifted.from.y - lifted.to.y }; lifted = null; return; }
      const free = window.innerHeight - covered - (host?.getBoundingClientRect().top ?? 0), y = corner.y + p.y * wide;
      if (!h || free < 60 || (y > 50 && y < free - 12)) return;
      const to = { x: corner.x, y: corner.y + Math.max(50, free * 0.6) - y };
      lifted = { from: lifted?.from ?? corner, to }; corner = to;
    });
  });

  let framed = '';
  $effect(() => { if (frame !== framed && size.w > 0) { framed = frame; untrack(fit); } });
  $effect(() => {
    const id = picture; lost = false; url = '';
    if (!id) return;
    let mine = '', gone = false;
    void fileOf(id).then((b) => { if (gone) return; if (b) url = mine = URL.createObjectURL(b); else lost = true; });
    return () => { gone = true; if (mine) URL.revokeObjectURL(mine); };
  });
  const key = $derived(`${pdf?.file ?? ''}|${pdf?.page ?? 0}|${wide}|${corner.x}|${corner.y}|${size.w}|${size.h}`);
  $effect(() => {
    const k = key, dpr = Math.min(3, window.devicePixelRatio || 1), p = pdf;
    if (!p?.page || lost || wide * dpr < PICTURE) return;
    const wait = setTimeout(async () => {
      const c = document.createElement('canvas'); c.width = Math.round(size.w * dpr); c.height = Math.round(size.h * dpr);
      try { if (!(await drawPart(c, p.file, p.page, { wide: wide * dpr, left: -corner.x * dpr, top: -corner.y * dpr })) || k !== key || !sharp) return; } catch { return; }
      sharp.width = c.width; sharp.height = c.height; themedContext(sharp)!.drawImage(c, 0, 0); sharpAt = k;
    }, 180);
    return () => clearTimeout(wait);
  });
  onMount(() => {
    const seen = new ResizeObserver(() => { const r = host!.getBoundingClientRect(), old = size; size = { w: r.width, h: r.height }; if (old.w && framed === frame) corner = { x: corner.x + (r.width - old.w) / 2, y: corner.y + (r.height - old.h) / 2 }; });
    seen.observe(host!);
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), local(e)); };
    const touched = (e: TouchEvent) => { if (!(e.target as Element).closest('button')) e.preventDefault(); };
    host!.addEventListener('wheel', wheel, { passive: false }); host!.addEventListener('touchend', touched, { passive: false });
    return () => { seen.disconnect(); host?.removeEventListener('wheel', wheel); host?.removeEventListener('touchend', touched); };
  });

  const local = (e: { clientX: number; clientY: number }): Pt => { const r = host!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const onPage = (q: Pt): Pt => ({ x: (q.x - corner.x) / wide, y: (q.y - corner.y) / wide });
  const inside = (p: Pt) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= ratio;
  const fingers = new Map<number, Pt>();
  let pinch: { d: number; mid: Pt } | null = null, from: { at: Pt; corner: Pt } | null = null, moved = false, line = $state.raw<Pt[]>([]);
  function down(e: PointerEvent) {
    host!.setPointerCapture(e.pointerId); fingers.set(e.pointerId, local(e));
    if (fingers.size === 2) { const [a, b] = [...fingers.values()] as [Pt, Pt]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; line = []; from = null; return; }
    if (pinch) return;
    from = { at: local(e), corner }; moved = false;
    if (draw && e.button === 0) line = [onPage(local(e))];
  }
  function move(e: PointerEvent) {
    if (!fingers.has(e.pointerId)) return;
    const q = local(e); fingers.set(e.pointerId, q);
    if (pinch && fingers.size >= 2) { const [a, b] = [...fingers.values()] as [Pt, Pt], d = Math.hypot(a.x - b.x, a.y - b.y), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; corner = { x: corner.x + mid.x - pinch.mid.x, y: corner.y + mid.y - pinch.mid.y }; zoom(d / pinch.d, mid); pinch = { d, mid }; return; }
    if (!from) return;
    if (!moved && Math.hypot(q.x - from.at.x, q.y - from.at.y) < (e.pointerType === 'touch' ? 9 : 4)) return;
    moved = true;
    if (line.length) { const p = onPage(q); line = draw === 'cloud' ? [line[0]!, p] : [...line, p]; } else corner = { x: from.corner.x + q.x - from.at.x, y: from.corner.y + q.y - from.at.y };
  }
  function up(e: PointerEvent) {
    const q = local(e); fingers.delete(e.pointerId);
    if (pinch) { if (!fingers.size) pinch = null; return; }
    if (!from) return;
    from = null;
    const drawn = line; line = [];
    if (e.type === 'pointercancel') return;
    if (drawn.length && moved && draw) { const ps = draw === 'cloud' ? boxed(drawn[0]!, drawn[1]!) : thinned(drawn); if (ps.every(inside)) ondraw?.(draw, ps); return; }
    if (!moved && e.button === 0 && inside(onPage(q))) ontap?.(onPage(q));
  }
  const boxed = (a: Pt, b: Pt): Pt[] => [{ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) }, { x: Math.max(a.x, b.x), y: Math.min(a.y, b.y) }, { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y) }, { x: Math.min(a.x, b.x), y: Math.max(a.y, b.y) }];
  function thinned(ps: readonly Pt[]): Pt[] { const step = Math.max(0.0015, 3 / wide), out = [ps[0]!]; for (const p of ps) if (Math.hypot(p.x - out.at(-1)!.x, p.y - out.at(-1)!.y) >= step) out.push(p); return out.slice(0, 400); }

  const xy = (p: Pt) => `${(p.x * wide).toFixed(1)} ${(p.y * wide).toFixed(1)}`;
  const stroke = (ps: readonly Pt[], closed: boolean) => `M${ps.map(xy).join('L')}${closed ? 'Z' : ''}`;
  /** A cloud: bumps outwards along each side of the box. */
  function cloud(ps: readonly Pt[]): string {
    const q = ps.map((p) => ({ x: p.x * wide, y: p.y * wide }));
    return `M${q[0]!.x} ${q[0]!.y}${q.map((a, i) => { const b = q[(i + 1) % q.length]!, L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.round(L / 16)), r = L / n / 2; return Array.from({ length: n }, (_, k) => `A${r} ${r} 0 0 1 ${a.x + ((b.x - a.x) * (k + 1)) / n} ${a.y + ((b.y - a.y) * (k + 1)) / n}`).join(''); }).join('')}Z`;
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="stage" bind:this={host} style:cursor={draw ? 'crosshair' : cursor} role="application" aria-label={label} data-testid="page-stage" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} oncontextmenu={(e) => e.preventDefault()}>
  <div class="page" style:left="{corner.x}px" style:top="{corner.y}px" style:width="{wide}px" style:height="{wide * ratio}px" data-testid="stage-page">
    {#if svg}{@html svg}{:else if url}<img src={url} alt="" draggable="false" />{:else if lost}<p class="lost">{missing}</p>{/if}
  </div>
  <canvas bind:this={sharp} class:live={sharpAt === key} aria-hidden="true"></canvas>
  <svg class="over" style:left="{corner.x}px" style:top="{corner.y}px" width={wide} height={wide * ratio} aria-hidden="true">
    {#each squares as s (`${s.x},${s.y}`)}<rect class="diff" x={s.x * wide} y={s.y * wide} width={s.side * wide} height={s.side * wide} />{/each}
    {#each inks as i (i.id)}{#if i.points.length > 1}<path class="ink" style:stroke={i.tone} d={i.closed ? cloud(i.points) : stroke(i.points, false)} />{/if}{/each}
    {#if line.length > 1}<path class="ink now" d={draw === 'cloud' ? stroke(boxed(line[0]!, line[1]!), true) : stroke(line, false)} />{/if}
    {#each picks as p, i (i)}<g class="pick"><circle cx={p.x * wide} cy={p.y * wide} r="9" /><circle class="dot" cx={p.x * wide} cy={p.y * wide} r="2" /><text x={p.x * wide + 13} y={p.y * wide - 9}>{i + 1}</text></g>{/each}
  </svg>
  {#each pins as p (p.id)}<button class="pin mini" class:on={p.on} class:loose={!p.held} style:--tone={p.tone} style:left="{corner.x + p.at.x * wide}px" style:top="{corner.y + p.at.y * wide}px" onpointerdown={(e) => e.stopPropagation()} onclick={() => onpin?.(p.id)} aria-label={p.label} title={p.label} data-testid="pin"><span>{p.n}</span>{#if p.look}<i>!</i>{/if}</button>{/each}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="zoom" onpointerdown={(e) => e.stopPropagation()}><button class="mini" onclick={() => zoom(1.5)} aria-label="+">+</button><button class="mini" onclick={() => zoom(1 / 1.5)} aria-label="−">−</button><button class="mini" onclick={fit} aria-label="⤢" data-testid="stage-fit">⤢</button></div>
</div>

<style>
  .stage { position: relative; flex: 1; min-width: 0; min-height: 0; overflow: hidden; touch-action: none; user-select: none; -webkit-user-select: none; background: var(--st-surface-3); }
  .page { position: absolute; background: white; box-shadow: 0 2px 14px rgba(0, 0, 0, 0.25); } .page :global(svg), .page img { display: block; width: 100%; height: 100%; pointer-events: none; }
  .lost { margin: 0; padding: 24px; color: black; font-size: 0.86rem; line-height: 1.5; text-align: center; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; visibility: hidden; } canvas.live { visibility: visible; }
  .over { position: absolute; overflow: visible; pointer-events: none; } .ink { fill: none; stroke-width: 3; stroke-linejoin: round; stroke-linecap: round; } .now { stroke: var(--st-danger); }
  .diff { fill: color-mix(in srgb, var(--st-warn) 30%, transparent); } .pick circle { fill: none; stroke: var(--st-info); stroke-width: 2; } .pick .dot { fill: var(--st-info); } .pick text { fill: var(--st-info); font-size: 14px; font-weight: 700; }
  .pin { position: absolute; width: 44px; height: 44px; margin: -44px 0 0 -22px; padding: 0; border: none; background: none; cursor: pointer; display: grid; place-items: end center; }
  .pin span { display: grid; place-items: center; min-width: 26px; height: 26px; margin-bottom: 7px; padding: 0 4px; box-sizing: border-box; border-radius: 14px; background: var(--tone); color: var(--st-surface); border: 2px solid white; font: 700 0.72rem var(--st-sans); box-shadow: 0 1px 5px rgba(0, 0, 0, 0.45); position: relative; }
  .pin span::after { content: ''; position: absolute; left: 50%; bottom: -9px; margin-left: -5px; border: 5px solid transparent; border-top-color: var(--tone); }
  .pin.on span { outline: 3px solid var(--st-selected); } .pin.loose span { border-style: dashed; } .pin i { position: absolute; right: 1px; top: 2px; width: 16px; height: 16px; border-radius: 50%; background: var(--st-warn); color: var(--st-bg); font: 800 0.68rem/16px var(--st-sans); text-align: center; }
  .pin:focus-visible span { outline: 3px solid var(--st-interactive); }
  .zoom { position: absolute; right: 10px; top: 10px; display: flex; flex-direction: column; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); overflow: hidden; background: var(--st-surface); } .zoom button { width: 34px; height: 34px; border: none; background: none; color: var(--st-text-2); font-size: 1rem; cursor: pointer; } .zoom button + button { border-top: 1px solid var(--st-hair); }
  @media (max-width: 767px) { .zoom button { width: 44px; height: 44px; } }
</style>
