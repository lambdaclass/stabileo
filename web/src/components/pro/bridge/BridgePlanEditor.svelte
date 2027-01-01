<script lang="ts">
  import { planValue } from '../../../lib/axes/plan-names';
  /**
   * The plan drawn the way a road is drawn in CAD: a polyline of vertices whose corners are
   * rounded by arcs. Vertices drag; a click on a leg adds one there, a double click on an inner one
   * takes it off. In draw mode each click adds the next vertex (Shift holds the angle to steps of
   * 15°), with the leg's length and bearing shown, and Enter or Esc ends it. The table below takes
   * exact coordinates and radii.
   */
  import { t, tp } from '../../../lib/i18n';
  import { bridgeUi } from '../../../lib/store/bridge.svelte';
  import { axisAt, legLengths, planLength, vertexRadii, verticesFromPlan, type PlanVertex } from '../../../lib/bridge/alignment';
  import { setPlanVertices, totalLength } from '../../../lib/bridge/spec';
  import BridgeDim from './BridgeDim.svelte';
  import BridgeDimsToggle from './BridgeDimsToggle.svelte';

  const W = 300, H = 190, PAD = 16;
  const a = $derived(bridgeUi.draft.alignment);
  const verts = $derived<PlanVertex[]>(a.vertices ?? verticesFromPlan(a));
  const total = $derived(totalLength(bridgeUi.draft));
  const len = $derived(planLength(a));
  const radii = $derived(vertexRadii(verts));
  const legs = $derived(legLengths(verts));
  const cut = (i: number) => i > 0 && i < verts.length - 1 && verts[i]!.r > 0 && radii[i]! > 0 && radii[i]! < verts[i]!.r - 0.05;

  let drawing = $state(false);
  let dragging = $state<number | null>(null);
  let cursor = $state<{ x: number; y: number } | null>(null);
  let frozen = $state<{ cx: number; cy: number; k: number } | null>(null);

  const fit = $derived.by(() => {
    if (frozen) return frozen;
    const n = 60, axis = Array.from({ length: n + 1 }, (_, i) => axisAt(a, (Math.max(total, len) * i) / n));
    const xs = [...verts.map((v) => v.x), ...axis.map((p) => p.x)], ys = [...verts.map((v) => v.y), ...axis.map((p) => p.y)];
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const k = Math.min((W - 2 * PAD) / Math.max(maxX - minX, 1), (H - 2 * PAD) / Math.max(maxY - minY, 1));
    return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, k };
  });
  const X = (x: number) => W / 2 + (x - fit.cx) * fit.k;
  const Y = (y: number) => H / 2 - (y - fit.cy) * fit.k;
  const world = (sx: number, sy: number) => ({ x: fit.cx + (sx - W / 2) / fit.k, y: fit.cy - (sy - H / 2) / fit.k });

  const axisLine = $derived.by(() => {
    const L = Math.max(total, len), n = 120;
    return Array.from({ length: n + 1 }, (_, i) => { const p = axisAt(a, (L * i) / n); return `${X(p.x)},${Y(p.y)}`; }).join(' ');
  });
  const supports = $derived.by(() => {
    let s = 0;
    return [0, ...bridgeUi.draft.spans.map((l) => (s += l))].map((v) => {
      const p = axisAt(a, v), dx = -Math.sin(p.heading) * 6, dy = Math.cos(p.heading) * 6;
      return { x1: X(p.x) - dx, y1: Y(p.y) + dy, x2: X(p.x) + dx, y2: Y(p.y) - dy };
    });
  });

  function set(v: PlanVertex[]) { bridgeUi.edit((s) => setPlanVertices(s, v)); }
  const snap = (v: number) => Math.round(v * 10) / 10;

  function pointer(e: PointerEvent & { currentTarget: SVGSVGElement }) {
    const r = e.currentTarget.getBoundingClientRect();
    let p = world(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H);
    const last = verts[verts.length - 1];
    if (drawing && e.shiftKey && last) {
      const ang = Math.round(Math.atan2(p.y - last.y, p.x - last.x) / (Math.PI / 12)) * (Math.PI / 12), d = Math.hypot(p.x - last.x, p.y - last.y);
      p = { x: last.x + d * Math.cos(ang), y: last.y + d * Math.sin(ang) };
    }
    return { x: snap(p.x), y: snap(p.y) };
  }

  function down(e: PointerEvent & { currentTarget: SVGSVGElement }) {
    if (!drawing) return;
    const p = pointer(e);
    if (verts.length === 0 || bridgeUi.draft.alignment.vertices === undefined) set([{ ...p, r: 0 }]);
    else set([...verts.map((v, i) => (i === verts.length - 1 && i > 0 ? { ...v, r: v.r || 200 } : v)), { ...p, r: 0 }]);
  }
  let before: PlanVertex[] = [];
  function startDraw() {
    drawing = true;
    frozen = { ...fit };
    before = verts.map((v) => ({ ...v }));
    set([]);
  }
  function endDraw() { drawing = false; frozen = null; cursor = null; if (verts.length < 2) set(before); }

  function grab(i: number, e: PointerEvent) {
    if (drawing) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    dragging = i; frozen = { ...fit };
  }
  function move(e: PointerEvent & { currentTarget: SVGSVGElement }) {
    if (drawing) { cursor = pointer(e); return; }
    if (dragging === null) return;
    const p = pointer(e);
    set(verts.map((v, i) => (i === dragging ? { ...v, x: p.x, y: p.y } : v)));
  }
  function up() { dragging = null; frozen = null; }

  function insert(i: number, e: MouseEvent & { currentTarget: SVGLineElement }) {
    if (drawing) return;
    const svg = e.currentTarget.ownerSVGElement!, r = svg.getBoundingClientRect();
    const p = world(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H);
    set([...verts.slice(0, i + 1), { x: snap(p.x), y: snap(p.y), r: 200 }, ...verts.slice(i + 1)]);
  }
  function remove(i: number) { if (i > 0 && i < verts.length - 1) set(verts.filter((_, k) => k !== i)); }

  function key(e: KeyboardEvent) { if (drawing && (e.key === 'Enter' || e.key === 'Escape')) { e.preventDefault(); endDraw(); } }
  function vertexKey(i: number, e: KeyboardEvent) {
    if (e.key !== 'Delete' && e.key !== 'Backspace') return;
    e.preventDefault(); e.stopPropagation();
    remove(i);
  }

  const rubber = $derived.by(() => {
    const last = verts[verts.length - 1];
    if (!drawing || !cursor || !last) return null;
    const d = Math.hypot(cursor.x - last.x, cursor.y - last.y), ang = (Math.atan2(cursor.y - last.y, cursor.x - last.x) * 180) / Math.PI;
    return { x1: X(last.x), y1: Y(last.y), x2: X(cursor.x), y2: Y(cursor.y), d, ang: (ang + 360) % 360 };
  });
  const segments = $derived(a.plan.map((s) => (s.kind === 'arc' ? tp('bridge.plan.arcSeg', { r: Math.abs(s.radius ?? 0).toFixed(0), l: s.length.toFixed(1), side: t((s.radius ?? 0) > 0 ? 'bridge.plan.left' : 'bridge.plan.right') }) : tp('bridge.plan.tanSeg', { l: s.length.toFixed(1) }))));

  function field(i: number, k: 'x' | 'y' | 'r', value: string) {
    const v = Number(value.replace(',', '.'));
    if (!Number.isFinite(v)) return;
    set(verts.map((p, j) => (j === i ? { ...p, [k]: k === 'r' ? Math.max(0, v) : planValue(k, v) } : p)));
  }
</script>

<svelte:window onkeydown={key} />

<div class="pe">
  <div class="pk-row pe-tools">
    {#if drawing}
      <button class="pk-btn pk-btn-primary" onclick={endDraw} data-testid="bridge-plan-finish">{t('bridge.plan.finish')}</button>
      <span class="pk-hint">{t('bridge.plan.drawHint')}</span>
    {:else}
      <button class="pk-btn" onclick={startDraw} data-testid="bridge-plan-draw">{t('bridge.plan.draw')}</button>
      <span class="pk-hint">{t('bridge.plan.editHint')}</span>
    {/if}
    <BridgeDimsToggle />
  </div>
  <svg class="pe-svg" class:drawing viewBox="0 0 {W} {H}" role="application" aria-label={t('bridge.axis.plan')} data-testid="bridge-plan-canvas"
       onpointerdown={down} onpointermove={move} onpointerup={up} onpointerleave={() => (cursor = null)}>
    {#each verts.slice(1) as v, i (i)}
      <line x1={X(verts[i]!.x)} y1={Y(verts[i]!.y)} x2={X(v.x)} y2={Y(v.y)} class="pe-leg" role="presentation" ondblclick={(e) => insert(i, e)} />
    {/each}
    <polyline points={axisLine} class="pe-axis" />
    {#each supports as s, i (i)}<line {...s} class="pe-sup" />{/each}
    {#if rubber}
      <line x1={rubber.x1} y1={rubber.y1} x2={rubber.x2} y2={rubber.y2} class="pe-rubber" />
      <text x={rubber.x2 + 6} y={rubber.y2 - 6} class="pe-read">{rubber.d.toFixed(1)} m · {rubber.ang.toFixed(1)}°</text>
    {/if}
    {#if bridgeUi.dims && !drawing}
      {#each verts.slice(1) as v, i (i)}
        <BridgeDim x1={X(verts[i]!.x)} y1={Y(verts[i]!.y)} x2={X(v.x)} y2={Y(v.y)} off={-7} size={6} label={`${legs[i]!.toFixed(1)}`} dim="leg{i}" />
      {/each}
      {#each verts as v, i (i)}
        <text x={X(v.x) + 6} y={Y(v.y) + 11} class="pe-tag" class:warn={cut(i)} class:hot={bridgeUi.hot === `vx${i}`}>V{i + 1}{#if i > 0 && i < verts.length - 1 && radii[i]! > 0} · R {radii[i]!.toFixed(radii[i]! < 20 ? 1 : 0)}{/if}</text>
      {/each}
    {/if}
    {#each verts as v, i (i)}
      <rect x={X(v.x) - 4} y={Y(v.y) - 4} width="8" height="8" class="pe-v" class:end={i === 0 || i === verts.length - 1}
            role="button" tabindex="0" aria-label={`V${i + 1}`} onpointerdown={(e) => grab(i, e)} ondblclick={() => remove(i)} onkeydown={(e) => vertexKey(i, e)} data-testid="bridge-plan-vertex-{i}" />
    {/each}
  </svg>
  <p class="pk-hint" data-testid="bridge-plan-segments">{segments.join(' · ')}</p>
  {#if len + 1e-6 < total}<p class="pk-warn">{tp('bridge.plan.short', { a: len.toFixed(1), b: total.toFixed(1) })}</p>{/if}
  <table class="pe-t" data-testid="bridge-plan-vertices">
    <thead><tr><th>#</th><th>{t('bridge.plan.x')}</th><th>{t('bridge.plan.y')}</th><th>{t('bridge.plan.r')}</th><th></th></tr></thead>
    <tbody>
      {#each verts as v, i (i)}
        <tr onpointerenter={() => (bridgeUi.hot = `vx${i}`)} onpointerleave={() => (bridgeUi.hot = null)}>
          <td>V{i + 1}</td>
          <td><input type="number" value={Number(planValue('x', v.x).toFixed(2))} onchange={(e) => field(i, 'x', e.currentTarget.value)} data-testid="bridge-vertex-x-{i}" /></td>
          <td><input type="number" value={Number(planValue('y', v.y).toFixed(2))} onchange={(e) => field(i, 'y', e.currentTarget.value)} data-testid="bridge-vertex-y-{i}" /></td>
          <td>{#if i > 0 && i < verts.length - 1}<input type="number" value={Number(v.r.toFixed(1))} onchange={(e) => field(i, 'r', e.currentTarget.value)} data-testid="bridge-vertex-r-{i}" />{#if cut(i)}<span class="pe-cut" data-testid="bridge-vertex-cut-{i}">{tp('bridge.plan.cut', { r: radii[i]!.toFixed(1) })}</span>{/if}{:else}—{/if}</td>
          <td>{#if i > 0 && i < verts.length - 1}<button class="pk-btn pk-btn-icon" onclick={() => remove(i)} aria-label={t('bridge.remove')}>×</button>{/if}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <button class="pk-btn" onclick={() => { const l = verts[verts.length - 1]!, p = verts[verts.length - 2] ?? { x: l.x - 1, y: l.y }; const d = Math.atan2(l.y - p.y, l.x - p.x); set([...verts.slice(0, -1), { ...l, r: l.r || 200 }, { x: snap(l.x + 30 * Math.cos(d)), y: snap(l.y + 30 * Math.sin(d)), r: 0 }]); }} data-testid="bridge-plan-add">{t('bridge.plan.addVertex')}</button>
</div>

<style>
  .pe-tools { margin-bottom: 4px; }
  .pe-svg { width: 100%; height: auto; background: var(--st-surface-2); border-radius: var(--st-radius); touch-action: none; user-select: none; }
  .pe-svg.drawing { cursor: crosshair; }
  .pe-leg { stroke: var(--st-text-3); stroke-width: 6; stroke-opacity: 0.18; cursor: copy; }
  .pe-leg:hover { stroke-opacity: 0.35; }
  .pe-axis { fill: none; stroke: var(--st-accent); stroke-width: 2; pointer-events: none; }
  .pe-sup { stroke: var(--st-text); stroke-width: 1.4; pointer-events: none; }
  .pe-v { fill: var(--st-surface); stroke: var(--st-accent); stroke-width: 1.4; cursor: grab; }
  .pe-v.end { fill: var(--st-accent); }
  .pe-rubber { stroke: var(--st-accent); stroke-dasharray: 4 3; stroke-width: 1.2; pointer-events: none; }
  .pe-read { font-size: 8px; fill: var(--st-text); pointer-events: none; }
  .pe-t { width: 100%; border-collapse: collapse; font-size: 0.68rem; margin: 4px 0; }
  .pe-t th { text-align: left; font-weight: 500; color: var(--st-text-3); padding: 2px; }
  .pe-t input { width: 100%; min-width: 0; font-size: 0.7rem; }
  .pe-tag { font-size: 6px; fill: var(--st-text-2); font-family: var(--st-mono); pointer-events: none; }
  .pe-tag.warn { fill: var(--st-warn); font-weight: 600; }
  .pe-tag.hot { fill: var(--st-accent); font-weight: 600; }
  .pe-cut { display: block; font-size: 0.62rem; color: var(--st-warn); }
  .pe-v:focus-visible { outline: none; stroke-width: 2.4; }
</style>
