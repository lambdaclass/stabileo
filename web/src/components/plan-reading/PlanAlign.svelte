<script lang="ts">
  import { planValue } from '../../lib/axes/plan-names';
  import { parseDecimal } from '../../lib/utils/numeric-input';
  import { fromQ, headed, localQ, unitQ } from '../../lib/store/display-units.svelte';
  import { t, tp } from '../../lib/i18n';
  import { metresOf, placed, referenceSheet } from '../../lib/plan-reading/align';
  import { bbox } from '../../lib/plan-reading/geometry';
  import type { PlanReading, PlanSheet, Pt, SheetAlign } from '../../lib/plan-reading/types';

  let { reading, selected = $bindable(null), confirmed, onPlace, onKeep, onAgain }: {
    reading: PlanReading;
    selected: string | null;
    confirmed: boolean;
    onPlace: (sheetId: string, place: Pick<SheetAlign, 'dx' | 'dy' | 'quarter'>) => void;
    onKeep: (sheetId: string) => void;
    onAgain: (sheetId?: string) => void;
  } = $props();

  const COLORS = ['var(--st-blue)', 'var(--st-green)', 'var(--st-amber)', 'var(--st-slate)', 'var(--st-red)'];
  const NUDGE_M = 0.05;

  const ref = $derived(referenceSheet(reading));
  const levelsOf = (id: string) => [...reading.levels].sort((a, b) => a.elevationM - b.elevationM).filter((l) => l.sheetId === id).map((l) => l.name);
  const sheets = $derived.by(() => {
    const used = [...reading.levels].sort((a, b) => a.elevationM - b.elevationM).map((l) => l.sheetId);
    const order = [...new Set(used)].flatMap((id) => reading.sheets.filter((s) => s.id === id && s.scale.metresPerUnit));
    return order.map((s, k) => ({ sheet: s, color: s.id === ref?.id ? 'var(--st-text)' : COLORS[(k - 1 + COLORS.length) % COLORS.length]!, levels: levelsOf(s.id) }));
  });
  const movable = $derived(sheets.filter((x) => x.sheet.id !== ref?.id));
  $effect(() => { if (!selected || !movable.some((x) => x.sheet.id === selected)) selected = movable[0]?.sheet.id ?? null; });

  let drag = $state<{ id: string; from: Pt; by: Pt } | null>(null);
  let svg = $state<SVGSVGElement>();

  const frameOf = (s: PlanSheet) => (s.id === ref?.id ? metresOf(s) : placed(s));
  const shown = (s: PlanSheet): ((p: Pt) => Pt) | null => {
    const at = frameOf(s);
    if (!at) return null;
    if (drag?.id !== s.id) return at;
    return (p) => { const q = at(p); return [q[0] + drag!.by[0], q[1] + drag!.by[1]]; };
  };

  const drawn = $derived(sheets.map((x) => {
    const at = shown(x.sheet);
    if (!at) return { ...x, walls: [] as Array<[Pt, Pt]>, cores: [] as Pt[][], grids: [] as Array<[Pt, Pt]> };
    const walls: Array<[Pt, Pt]> = [], cores: Pt[][] = [], grids: Array<[Pt, Pt]> = [];
    for (const i of x.sheet.items) {
      if (i.kind === 'wall') walls.push([at(i.a), at(i.b)]);
      else if (i.kind === 'stair' || i.kind === 'elevator') cores.push(i.outline.map(at));
      else if (i.kind === 'grid') grids.push([at(i.a), at(i.b)]);
    }
    return { ...x, walls, cores, grids };
  }));

  const view = $derived.by(() => {
    const pts = drawn.flatMap((d) => [...d.walls.flat(), ...d.cores.flat()]);
    if (!pts.length) return { x: 0, y: 0, w: 10, h: 10 };
    const b = bbox(pts), pad = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1]) * 0.06 + 1;
    return { x: b.min[0] - pad, y: -(b.max[1] + pad), w: b.max[0] - b.min[0] + 2 * pad, h: b.max[1] - b.min[1] + 2 * pad };
  });
  const px = $derived(svg ? view.w / Math.max(1, svg.clientWidth) : 0.05);

  function toMetres(e: PointerEvent): Pt {
    const m = svg!.getScreenCTM()!.inverse();
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return [p.x, -p.y];
  }

  const current = (s: PlanSheet): Pick<SheetAlign, 'dx' | 'dy' | 'quarter'> => ({ dx: s.align?.dx ?? 0, dy: s.align?.dy ?? 0, quarter: s.align?.quarter ?? 0 });
  const r3 = (v: number) => Math.round(v * 1000) / 1000;

  function move(s: PlanSheet, by: Pt) {
    const c = current(s);
    onPlace(s.id, { ...c, dx: r3(c.dx + by[0]), dy: r3(c.dy + by[1]) });
  }

  function turnQuarter(s: PlanSheet) {
    const m = metresOf(s);
    if (!m) return;
    const c = current(s);
    const pts = s.items.flatMap((i) => (i.kind === 'wall' ? [i.a, i.b] : []));
    if (!pts.length) return;
    const own = bbox(pts.map(m)), mid: Pt = [(own.min[0] + own.max[0]) / 2, (own.min[1] + own.max[1]) / 2];
    const turn = (p: Pt, q: number): Pt => (q === 0 ? p : q === 1 ? [-p[1], p[0]] : q === 2 ? [-p[0], -p[1]] : [p[1], -p[0]]);
    const q = ((c.quarter + 1) % 4) as SheetAlign['quarter'];
    const before = turn(mid, c.quarter), after = turn(mid, q);
    onPlace(s.id, { quarter: q, dx: r3(c.dx + before[0] - after[0]), dy: r3(c.dy + before[1] - after[1]) });
  }

  function down(e: PointerEvent) {
    if (confirmed || !selected) return;
    svg!.setPointerCapture(e.pointerId);
    drag = { id: selected, from: toMetres(e), by: [0, 0] };
  }
  function over(e: PointerEvent) {
    if (!drag) return;
    const p = toMetres(e);
    drag = { ...drag, by: [p[0] - drag.from[0], p[1] - drag.from[1]] };
  }
  function up() {
    if (!drag) return;
    const d = drag;
    drag = null;
    const s = reading.sheets.find((x) => x.id === d.id);
    if (s && Math.hypot(d.by[0], d.by[1]) > 1e-3) move(s, d.by);
  }
  function key(e: KeyboardEvent) {
    const s = reading.sheets.find((x) => x.id === selected);
    if (!s || confirmed) return;
    const step = e.shiftKey ? NUDGE_M * 10 : NUDGE_M;
    const by: Pt | null = e.key === 'ArrowLeft' ? [-step, 0] : e.key === 'ArrowRight' ? [step, 0] : e.key === 'ArrowUp' ? [0, step] : e.key === 'ArrowDown' ? [0, -step] : null;
    if (e.key === 'r' || e.key === 'R') { e.preventDefault(); turnQuarter(s); return; }
    if (!by) return;
    e.preventDefault();
    move(s, by);
  }

  const fmt = (v: number) => localQ(v, 'length', 2, true);
  const num = (v: string) => { const x = parseDecimal(v); return x === null ? null : fromQ(x, 'length'); };
  const pts = (list: Pt[]) => list.map((p) => `${p[0]},${-p[1]}`).join(' ');
  const placement = (a: SheetAlign | undefined) => (!a ? 'none' : a.by === 'user' ? 'user' : a.checked ? 'kept' : a.sure ? 'sure' : 'check');
</script>

<div class="align" data-testid="plan-align">
  <div class="figure">
    <svg
      bind:this={svg}
      viewBox="{view.x} {view.y} {view.w} {view.h}"
      role="application"
      tabindex="0"
      aria-label={t('planRead.align.figure')}
      class:dragging={!!drag}
      onpointerdown={down}
      onpointermove={over}
      onpointerup={up}
      onpointercancel={() => (drag = null)}
      onkeydown={key}
    >
      {#each drawn as d (d.sheet.id)}
        {@const on = d.sheet.id === selected || d.sheet.id === ref?.id}
        <g style:--c={d.color} class:on class:ref={d.sheet.id === ref?.id} data-testid="plan-align-sheet">
          {#each d.grids as g, k (k)}<line class="grid" x1={g[0][0]} y1={-g[0][1]} x2={g[1][0]} y2={-g[1][1]} stroke-width={px} />{/each}
          {#each d.cores as c, k (k)}<polygon class="core" points={pts(c)} stroke-width={px} />{/each}
          {#each d.walls as w, k (k)}<line class="wall" x1={w[0][0]} y1={-w[0][1]} x2={w[1][0]} y2={-w[1][1]} stroke-width={(d.sheet.id === ref?.id ? 4 : 2.5) * px} />{/each}
        </g>
      {/each}
    </svg>
    <p class="pk-hint how">{t(confirmed ? 'planRead.align.readOnly' : 'planRead.align.how')}</p>
  </div>

  <aside class="list">
    <h3 class="pk-heading">{t('planRead.align.title')}</h3>
    <p class="pk-hint">{t('planRead.align.lead')}</p>
    {#if ref}
      <div class="row ref-row">
        <span class="sw" style:background="var(--st-text)"></span>
        <span class="who"><strong>{levelsOf(ref.id).join(', ') || ref.name}</strong><small>{ref.name}</small></span>
        <span class="chip">{t('planRead.align.reference')}</span>
      </div>
    {/if}
    {#each movable as m (m.sheet.id)}
      {@const a = m.sheet.align}
      {@const st = placement(a)}
      <div class="row" class:sel={m.sheet.id === selected} class:check={st === 'check'}>
        <button type="button" class="pick" onclick={() => (selected = m.sheet.id)} aria-pressed={m.sheet.id === selected} data-testid="plan-align-pick">
          <span class="sw" style:background={m.color}></span>
          <span class="who"><strong>{m.levels.join(', ') || m.sheet.name}</strong><small>{m.sheet.name}</small></span>
          <span class="chip {st}" data-testid="plan-align-state">{t(`planRead.align.state.${st}`)}</span>
        </button>
        {#if a}
          <p class="by">{tp(`planRead.align.by.${a.by}`, { pct: Math.round(a.score * 100) })}</p>
        {/if}
        {#if m.sheet.id === selected && !confirmed}
          <div class="edit">
            <label><span>{headed(t('planRead.align.dx'), unitQ('length'))}</span><input inputmode="decimal" value={fmt(planValue('x', a?.dx ?? 0))} onchange={(e) => { const v = num(e.currentTarget.value); if (v !== null) onPlace(m.sheet.id, { ...current(m.sheet), dx: planValue('x', v) }); else e.currentTarget.value = fmt(planValue('x', a?.dx ?? 0)); }} /></label>
            <label><span>{headed(t('planRead.align.dy'), unitQ('length'))}</span><input inputmode="decimal" value={fmt(planValue('y', a?.dy ?? 0))} onchange={(e) => { const v = num(e.currentTarget.value); if (v !== null) onPlace(m.sheet.id, { ...current(m.sheet), dy: planValue('y', v) }); else e.currentTarget.value = fmt(planValue('y', a?.dy ?? 0)); }} /></label>
            <button type="button" class="pk-btn" title={t('planRead.align.turnHint')} onclick={() => turnQuarter(m.sheet)}>{t('planRead.align.turn')}</button>
          </div>
          <div class="pk-row">
            {#if st === 'check' || st === 'sure'}<button type="button" class="pk-btn pk-btn-primary" onclick={() => onKeep(m.sheet.id)} data-testid="plan-align-keep">{t('planRead.align.keep')}</button>{/if}
            <button type="button" class="pk-btn" onclick={() => onAgain(m.sheet.id)} data-testid="plan-align-again">{t('planRead.align.again')}</button>
          </div>
        {/if}
      </div>
    {/each}
    {#if !movable.length}<p class="pk-hint">{t('planRead.align.single')}</p>{/if}
    {#if movable.length > 1 && !confirmed}
      <button type="button" class="pk-btn all" onclick={() => onAgain()}>{t('planRead.align.againAll')}</button>
    {/if}
  </aside>
</div>

<style>
  .align { display: grid; grid-template-columns: minmax(0, 1fr) 260px; height: 100%; min-height: 0; }
  .figure { position: relative; min-width: 0; min-height: 0; background: var(--st-surface); }
  svg { width: 100%; height: 100%; display: block; cursor: grab; outline: none; }
  svg:focus-visible { box-shadow: inset 0 0 0 2px var(--st-focus); }
  svg.dragging { cursor: grabbing; }
  g { opacity: 0.35; }
  g.on { opacity: 1; }
  .wall { stroke: var(--c); stroke-linecap: round; }
  g.ref .wall { stroke-opacity: 0.55; }
  .core { fill: var(--c); fill-opacity: 0.14; stroke: var(--c); }
  .grid { stroke: var(--c); stroke-dasharray: 0.6 0.4; stroke-opacity: 0.5; }
  .how { position: absolute; left: 0.6rem; bottom: 0.4rem; margin: 0; background: var(--st-surface-2); padding: 0.2rem 0.45rem; border-radius: var(--st-radius); }
  .list { border-left: 1px solid var(--st-hair); padding: 0.6rem; overflow: auto; display: flex; flex-direction: column; gap: 0.4rem; background: var(--st-surface-2); }
  .row { display: flex; flex-direction: column; gap: 0.3rem; padding: 0.35rem; border: 1px solid var(--st-hair); border-radius: var(--st-radius); background: var(--st-surface); }
  .ref-row { flex-direction: row; align-items: center; gap: 0.4rem; }
  .row.sel { border-color: var(--st-selected); }
  .row.check { border-color: var(--st-warn); }
  .pick { display: flex; align-items: center; gap: 0.4rem; background: none; border: 0; padding: 0; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .sw { width: 10px; height: 10px; border-radius: 2px; flex: none; }
  .who { display: flex; flex-direction: column; min-width: 0; flex: 1; }
  .who strong { font-size: 0.72rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .who small { font-size: 0.6rem; color: var(--st-text-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .chip { font-size: 0.58rem; padding: 1px 6px; border-radius: 999px; background: var(--st-surface-3); color: var(--st-text-2); white-space: nowrap; }
  .chip.check { background: var(--st-warn-bg); color: var(--st-amber-text); }
  .chip.sure, .chip.kept, .chip.user { color: var(--st-green-text); }
  .by { margin: 0; font-size: 0.62rem; color: var(--st-text-3); }
  .edit { display: grid; grid-template-columns: 1fr 1fr auto; gap: 0.3rem; align-items: end; }
  .edit label { display: flex; flex-direction: column; gap: 1px; }
  .edit span { font-size: 0.58rem; color: var(--st-text-3); }
  .edit input { width: 100%; box-sizing: border-box; font-family: var(--st-mono); font-size: 0.7rem; text-align: right; padding: 0.2rem 0.3rem; background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair); border-radius: var(--st-radius); }
  .all { align-self: flex-start; }
</style>
