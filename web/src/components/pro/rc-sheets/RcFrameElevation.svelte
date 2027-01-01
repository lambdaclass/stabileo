<script lang="ts">
  import { planAxis, planValue } from '../../../lib/axes/plan-names';
  import { i18n, t, tp } from '../../../lib/i18n';
  import { heldStatus } from '../../../lib/store/combination-gaps.svelte';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { fitView } from '../../../lib/rc-sheets/plan-view';
  import { levelCard } from '../../../lib/rc-sheets/level-card';
  import { framesOf } from '../../../lib/store/rc-frames';
  import { scaleBarLength, type Pt } from '../../../lib/rc-sheets/structure-plan';
  import type { FrameItem, FrameLine } from '../../../lib/rc-sheets/frame-elevation';
  import type { SheetRows } from '../../../lib/store/rc-sheets.svelte';
  import type { SheetFamily } from '../../../lib/rc-sheets/types';
  import RcMapCard from './RcMapCard.svelte';
  import { planGestures } from './plan-gestures.svelte';

  let { rows, selected, onopen }: { rows: SheetRows; selected: ReadonlySet<string>; onopen: (family: SheetFamily | 'line', key: string) => void } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const DIM_ROW = 22, NAMES_FROM = 14, BARS_FROM = 46, MOMENT_M = 0.9;

  let w = $state(0), h = $state(0);
  let picked = $state('');
  let moments = $state(true);
  let hover = $state.raw<FrameItem | null>(null);
  const frames = $derived(framesOf(rows));
  const holds = (id: string) => frames.elevation(id)?.items.some((i) => selected.has(i.key)) ?? false;
  const line = $derived(frames.lines.find((l) => l.id === picked) ?? (selected.size ? frames.lines.find((l) => holds(l.id)) : undefined) ?? frames.lines[0]);
  const e = $derived(line ? frames.elevation(line.id) : null);
  const home = $derived(fitView(e?.bounds ?? { x0: 0, y0: 0, x1: 1, y1: 1 }, w, h, 72));
  const g = planGestures(() => home, () => [w, h]);
  const v = $derived(g.view);
  $effect(() => { void line?.id; g.fit(); hover = null; });

  const X = (x: number) => x * v.k, Y = (y: number) => -y * v.k;
  const pts = (p: readonly Pt[]) => p.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(' ');
  const unit = $derived(e && e.mMax > 0 ? MOMENT_M / e.mMax : 0);
  const side = (points: ReadonlyArray<{ s: number; z: number; pos: number; neg: number }>, which: 'pos' | 'neg') => {
    if (!points.length) return '';
    const at = (p: (typeof points)[number], m: number) => `${p.s.toFixed(3)} ${(p.z + (which === 'pos' ? -1 : 1) * m * unit).toFixed(3)}`;
    return `M${at(points[0]!, 0)}${points.map((p) => `L${at(p, p[which])}`).join('')}L${at(points[points.length - 1]!, 0)}Z`;
  };
  const named = (l: FrameLine) => (l.name !== null ? tp('rcSheets.frame.axis', { name: l.name }) : `${planAxis(l.dir)} = ${fmt(planValue(l.dir, l.at), 2)} m`);
  const gaps = $derived((e?.posts ?? []).slice(1).map((b, i) => ({ mid: (e!.posts[i]! + b) / 2, len: b - e!.posts[i]! })));
  const text = (i: FrameItem) => (v.k < BARS_FROM ? i.name : `${i.name} · ${i.bars}`);
  const card = $derived(hover ? levelCard(rows, [{ key: hover.key, bars: hover.bars }], hover.kind === 'beam' ? 'line' : hover.kind, hover.key) : null);
  const open = (i: FrameItem) => onopen(i.kind === 'beam' ? 'line' : i.kind, i.key);
  const bar = $derived(scaleBarLength(v.k, 70));
</script>

<div class="rfe" bind:clientWidth={w} bind:clientHeight={h} data-testid="rc-frame-elevation" data-axis={line?.id} data-zoom={(v.k / home.k).toFixed(3)}>
  {#if w && h && e && line}
    <svg use:g.surface width={w} height={h} role="application" aria-label={t('rcSheets.pane.view.frame')} ondblclick={g.fit}>
      <g transform="matrix({v.k} 0 0 {-v.k} {v.x} {v.y})">
        {#each e.levels as l (l.name)}<line x1={e.bounds.x0 - 60 / v.k} x2={e.bounds.x1 + 20 / v.k} y1={l.z} y2={l.z} class="level" />{/each}
        {#each e.items as i (i.key)}
          <g class="hit st-{heldStatus(i.status)}" class:on={selected.has(i.key)} class:hov={hover?.key === i.key} role="button" tabindex="0" aria-label={`${i.name} · ${i.bars}`} data-testid="rc-frame-item" data-key={i.key} data-kind={i.kind} data-on={selected.has(i.key) || undefined}
            onclick={() => { if (!g.dragged) open(i); }} onkeydown={(k) => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); open(i); } }}
            onmouseenter={() => (hover = i)} onmouseleave={() => (hover = null)} onfocus={() => (hover = i)} onblur={() => (hover = null)}>
            {#each i.outlines as o, j (j)}<polygon points={pts(o)} />{/each}
          </g>
        {/each}
        {#if moments}{#each e.envelopes as m (m.key)}<path d={side(m.points, 'pos')} class="m pos" data-testid="rc-frame-moment" /><path d={side(m.points, 'neg')} class="m neg" />{/each}{/if}
      </g>
      <g transform="translate({v.x} {v.y})" class="texts">
        {#each e.levels as l (l.name)}<text x={X(e.bounds.x0) - 8} y={Y(l.z) - 4} class="lev" data-testid="rc-frame-level">{l.name} {l.z >= 0 ? '+' : '−'}{fmt(Math.abs(l.z), 2)}</text>{/each}
        {#each gaps as d (d.mid)}{#if d.len * v.k > 26}<text x={X(d.mid)} y={Y(e.bounds.y0) + DIM_ROW} class="dim">{fmt(d.len, 2)}</text>{/if}{/each}
        {#each e.posts as s (s)}<line x1={X(s)} x2={X(s)} y1={Y(e.bounds.y0) + 6} y2={Y(e.bounds.y0) + DIM_ROW + 3} class="lead" />{/each}
        {#if v.k >= NAMES_FROM}{#each e.items as i (i.key)}
          {@const x = X(i.label[0]) + (i.upright ? 11 : 0)}{@const y = Y(i.label[1]) + (i.kind === 'beam' ? -7 : 0)}
          <text {x} {y} class="lbl" class:on={selected.has(i.key)} transform={i.upright ? `rotate(-90 ${x} ${y})` : undefined}>{text(i)}</text>
        {/each}{/if}
      </g>
    </svg>
    <div class="pick">
      <select value={line.id} onchange={(x) => (picked = x.currentTarget.value)} aria-label={t('rcSheets.pane.view.frame')} data-testid="rc-frame-axis">{#each frames.lines as l (l.id)}<option value={l.id}>{named(l)}</option>{/each}</select>
      <label><input type="checkbox" bind:checked={moments} data-testid="rc-frame-moments" /> {tp('rcSheets.frame.moments', { v: fmt(e.mMax, 0) })}</label>
    </div>
    <div class="tools" role="group" aria-label={t('rcSheets.pane.zoom')}>
      <button type="button" onclick={() => g.zoomBy(1.4)} title={t('rcSheets.pane.zoomIn')} aria-label={t('rcSheets.pane.zoomIn')}>+</button>
      <button type="button" onclick={() => g.zoomBy(1 / 1.4)} title={t('rcSheets.pane.zoomOut')} aria-label={t('rcSheets.pane.zoomOut')}>−</button>
      <button type="button" onclick={g.fit} title={t('rcSheets.pane.fit')} aria-label={t('rcSheets.pane.fit')} disabled={!g.moved}>⤢</button>
    </div>
    <div class="scale" style="width: {bar * v.k}px">{fmt(bar, bar < 1 ? 1 : 0)} m</div>
    {#if card}<div class="under"><RcMapCard {card} /></div>{/if}
  {:else if w && !e}<p class="none" data-testid="rc-frame-empty">{t('rcSheets.pane.empty')}</p>{/if}
</div>

<style>
  .rfe { position: relative; width: 100%; height: 100%; min-height: 0; overflow: hidden; background: var(--st-surface); }
  svg { display: block; position: absolute; inset: 0; touch-action: none; cursor: grab; user-select: none; }
  svg:active { cursor: grabbing; }
  svg :is(line, polygon, path) { vector-effect: non-scaling-stroke; }
  .st-ok { --c: var(--st-ok); }
  .st-held { --c: var(--st-warn); }
  .st-warn { --c: var(--st-text-2); }
  .st-fail { --c: var(--st-danger); }
  .st-none { --c: var(--st-text-3); }
  .hit { cursor: pointer; outline: none; }
  .hit polygon { fill: color-mix(in srgb, var(--c) 22%, var(--st-surface)); stroke: var(--c); stroke-width: 1.1; }
  .hov polygon, .hit:focus-visible polygon { fill: color-mix(in srgb, var(--c) 40%, var(--st-surface)); }
  .on polygon { stroke: var(--st-info); stroke-width: 2.2; fill: color-mix(in srgb, var(--st-info) 25%, var(--st-surface)); }
  .m { pointer-events: none; stroke-width: 0.9; }
  .m.pos { fill: color-mix(in srgb, var(--st-rc-plan-bx) 30%, transparent); stroke: var(--st-rc-plan-bx); }
  .m.neg { fill: color-mix(in srgb, var(--st-rc-plan-ty) 30%, transparent); stroke: var(--st-rc-plan-ty); }
  .level { stroke: var(--st-text-3); stroke-width: 0.7; stroke-dasharray: 10 3 2 3; }
  .lead { stroke: var(--st-text-3); stroke-width: 0.7; }
  .texts { pointer-events: none; }
  text { font-size: 10px; font-family: var(--st-mono); fill: var(--st-text); text-anchor: middle; paint-order: stroke; stroke: var(--st-surface); stroke-width: 2.5px; }
  .dim { fill: var(--st-text-2); }
  .lev { fill: var(--st-text-2); text-anchor: end; }
  .lbl.on { fill: var(--st-info); font-weight: 700; }
  .pick { position: absolute; left: 8px; top: 8px; display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; max-width: calc(100% - 60px); font-size: 0.72rem; color: var(--st-text); }
  .pick select { font-size: 0.72rem; padding: 2px 4px; background: var(--st-surface-2); color: var(--st-text); border: 1px solid var(--st-hair); border-radius: 4px; }
  .pick label { display: inline-flex; align-items: center; gap: 4px; }
  .under { position: absolute; left: 0; right: 0; top: 30px; pointer-events: none; }
  .tools { position: absolute; right: 8px; top: 8px; display: flex; flex-direction: column; border: 1px solid var(--st-hair); border-radius: 5px; overflow: hidden; background: var(--st-surface-2); }
  .tools button { width: 28px; height: 28px; border: 0; background: none; color: var(--st-text); font-size: 0.9rem; cursor: pointer; }
  .tools button + button { border-top: 1px solid var(--st-hair); }
  .tools button:disabled { opacity: 0.4; cursor: default; }
  .scale { position: absolute; left: 10px; bottom: 8px; border: solid var(--st-text-2); border-width: 0 1px 1.5px; font: 0.62rem var(--st-mono); color: var(--st-text-2); text-align: center; line-height: 1.3; pointer-events: none; }
  .none { padding: 20px; text-align: center; font-size: 0.74rem; color: var(--st-text-2); }
</style>
