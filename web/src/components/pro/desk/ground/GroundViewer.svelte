<script lang="ts">
  /**
   * A section through the ground, drawn: its regions by layer or coloured by a field in bands,
   * deformed when asked, with the water level, the loads, the plates with their diagram and the
   * anchors; over the layers, the points that are yielding. Drag pans, the wheel zooms to the pointer, a
   * double click fits.
   */
  import { onDestroy, onMount } from 'svelte';
  import { t } from '../../../../lib/i18n';
  import { colourFor } from '../../../../lib/three/colour-maps';
  import { plainContext } from '../../../../lib/theme/ink';
  import { bandValue } from '../../../../lib/engine/contour-scale';
  import ContourLegend from '../../../viewport/ContourLegend.svelte';
  import type { Point, SoilInput, SoilMesh, SoilStageResult } from '../../../../lib/ground/engine-types';
  import { GROUND_FIELD_UNITS, bandOf, deformationScale, fieldRange, fieldValues, type GroundField } from '../../../../lib/ground/fields';

  export type GroundDiagram = 'none' | 'moment' | 'shear' | 'axial';

  let { mesh, input, stage = null, field = 'none', deform = false, showMesh = true, diagram = 'none', layerOf }: {
    mesh: SoilMesh;
    input: SoilInput;
    stage?: SoilStageResult | null;
    field?: GroundField;
    deform?: boolean;
    showMesh?: boolean;
    diagram?: GroundDiagram;
    /** The place in the study's layers of the material of each region. */
    layerOf: (region: number) => number;
  } = $props();

  const BANDS = 12;
  const LAYER_TOKENS = ['--st-amber', '--st-slate-2', '--st-vermillion-dim', '--st-section-grey', '--st-blue'];

  let canvas: HTMLCanvasElement;
  let host: HTMLDivElement;
  let size = $state({ w: 600, h: 400 });
  let view = $state({ scale: 1, x: 0, y: 0 });
  let fittedFor = '';
  let pointer = $state<Point | null>(null);
  let drag: { x: number; y: number } | null = null;
  let observer: ResizeObserver | null = null;
  let themeWatch: MutationObserver | null = null;
  let theme = $state(0);

  const values = $derived(stage ? fieldValues(mesh, stage, field) : null);
  const range = $derived(values && stage ? fieldRange(values, stage.active) : null);
  const scale = $derived(deform && stage?.ran ? deformationScale(mesh, stage) : 0);
  const bounds = $derived.by(() => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of mesh.nodes) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    return { x0, y0, x1, y1 };
  });
  const stageInput = $derived(stage ? input.stages.find((s) => s.id === stage.id) ?? null : input.stages[0] ?? null);
  /** A safety stage lists nothing: what is there is what the stage it starts from had. */
  const shown = $derived.by(() => {
    let s = stageInput;
    while (s && s.kind === 'safety') {
      const k = input.stages.indexOf(s);
      s = input.stages.find((o) => o.id === s!.from) ?? input.stages.slice(0, k).reverse().find((o) => o.kind !== 'safety') ?? null;
    }
    return s;
  });

  function fit() {
    const [w, h] = [bounds.x1 - bounds.x0, bounds.y1 - bounds.y0];
    if (!(w > 0) || !(h > 0)) return;
    const s = 0.86 * Math.min(size.w / w, size.h / h);
    view = { scale: s, x: size.w / 2 - s * (bounds.x0 + w / 2), y: size.h / 2 + s * (bounds.y0 + h / 2) };
  }

  const place = (p: Point, k?: number): Point => {
    const u = scale && stage && k !== undefined ? stage.displacements[k] : undefined;
    const [x, y] = u ? [p[0] + scale * u[0], p[1] + scale * u[1]] : p;
    return [view.x + view.scale * x, view.y - view.scale * y];
  };
  const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

  function draw() {
    void theme;
    const ctx = canvas ? plainContext(canvas) : null;
    if (!ctx) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(size.w * ratio);
    canvas.height = Math.round(size.h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    const style = getComputedStyle(canvas);
    const token = (name: string) => style.getPropertyValue(name).trim() || style.color;
    const there = (k: number) => (stage?.ran ? stage.active[k]! : shown ? shown.regions?.includes(input.regions[mesh.regions[k]!]!.id) ?? true : true);

    mesh.triangles.forEach((tri, k) => {
      if (!there(k)) return;
      const pts = tri.map((n) => place(mesh.nodes[n]!, n)) as [Point, Point, Point];
      if (values && range) {
        const corners = pts.map((p, c) => [p[0], p[1], values[3 * k + c]!]) as [[number, number, number], [number, number, number], [number, number, number]];
        const [low, high] = [Math.min(corners[0][2], corners[1][2], corners[2][2]), Math.max(corners[0][2], corners[1][2], corners[2][2])];
        const step = (range.max - range.min) / BANDS;
        for (let b = Math.max(0, Math.floor((low - range.min) / step)); b < BANDS && range.min + b * step <= high; b++) {
          const band = bandOf(corners, b === 0 ? -Infinity : range.min + b * step, b === BANDS - 1 ? Infinity : range.min + (b + 1) * step);
          if (band.length < 3) continue;
          ctx.fillStyle = hex(colourFor('shell', bandValue(range.min + (b + 0.5) * step, range.min, range.max, BANDS), range.min, range.max));
          ctx.beginPath();
          band.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = ctx.fillStyle;
          ctx.lineWidth = 0.6;
          ctx.stroke();
        }
      } else {
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = token(LAYER_TOKENS[((layerOf(mesh.regions[k]!) % LAYER_TOKENS.length) + LAYER_TOKENS.length) % LAYER_TOKENS.length]!);
        if (layerOf(mesh.regions[k]!) < 0) { ctx.globalAlpha = 0.8; ctx.fillStyle = token('--st-text-3'); }
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (showMesh) {
        ctx.strokeStyle = token('--st-hair-strong');
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        ctx.closePath();
        ctx.stroke();
      }
    });

    const waterId = shown?.water ?? null;
    const level = waterId ? input.water?.find((w) => w.id === waterId)?.level : undefined;
    if (level?.length) {
      const course: Point[] = [[bounds.x0, level[0]![1]], ...level, [bounds.x1, level[level.length - 1]![1]]];
      ctx.strokeStyle = token('--st-blue');
      ctx.lineWidth = 1.5;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      course.forEach((p, i) => { const q = place(p); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const arrow = (from: Point, to: Point) => {
      const a = Math.atan2(to[1] - from[1], to[0] - from[0]);
      ctx.beginPath();
      ctx.moveTo(from[0], from[1]);
      ctx.lineTo(to[0], to[1]);
      ctx.lineTo(to[0] - 6 * Math.cos(a - 0.4), to[1] - 6 * Math.sin(a - 0.4));
      ctx.moveTo(to[0], to[1]);
      ctx.lineTo(to[0] - 6 * Math.cos(a + 0.4), to[1] - 6 * Math.sin(a + 0.4));
      ctx.stroke();
    };
    ctx.strokeStyle = token('--st-vermillion');
    ctx.lineWidth = 1.3;
    for (const active of shown?.loads ?? []) {
      const load = input.loads?.find((l) => l.id === active.id);
      if (!load) continue;
      const push = (at: Point, force: Point) => {
        const n = Math.hypot(force[0], force[1]);
        if (!(n > 0)) return;
        const tip = place(at);
        arrow([tip[0] - (26 * force[0]) / n, tip[1] + (26 * force[1]) / n], tip);
      };
      if (load.kind === 'point') push(load.at, load.force);
      else {
        const count = Math.max(2, Math.min(9, Math.round((view.scale * Math.hypot(load.to[0] - load.from[0], load.to[1] - load.from[1])) / 16)));
        for (let i = 0; i <= count; i++) {
          const s = i / count;
          const at: Point = [load.from[0] + s * (load.to[0] - load.from[0]), load.from[1] + s * (load.to[1] - load.from[1])];
          if (load.kind === 'line') { const end = load.end ?? load.start; push(at, [load.start[0] + s * (end[0] - load.start[0]), load.start[1] + s * (end[1] - load.start[1])]); }
          else push(at, [load.x ?? 0, load.y ?? 0]);
        }
      }
    }

    const platesThere = new Set(stage?.ran ? stage.plates.filter((p) => p.beams.length).map((p) => p.id) : shown?.plates ?? []);
    for (const plate of mesh.plates) {
      if (!platesThere.has(plate.id)) continue;
      ctx.strokeStyle = token('--st-text');
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (const [a, b] of plate.beams) { const [p, q] = [place(mesh.nodes[a]!, a), place(mesh.nodes[b]!, b)]; ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); }
      ctx.stroke();
      const forces = stage?.plates.find((p) => p.id === plate.id)?.beams;
      if (diagram !== 'none' && forces?.length === plate.beams.length) {
        const peak = forces.reduce((m, f) => Math.max(m, Math.abs(f.start[diagram]), Math.abs(f.end[diagram])), 0);
        if (peak > 0) {
          const reach = (0.12 * Math.min(size.w, size.h)) / peak;
          ctx.fillStyle = token('--st-accent');
          ctx.strokeStyle = token('--st-accent');
          ctx.lineWidth = 1;
          plate.beams.forEach(([a, b], k) => {
            const [p, q] = [place(mesh.nodes[a]!, a), place(mesh.nodes[b]!, b)];
            const length = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
            const normal: Point = [(q[1] - p[1]) / length, -(q[0] - p[0]) / length];
            const [s, e] = [reach * forces[k]!.start[diagram], reach * forces[k]!.end[diagram]];
            ctx.globalAlpha = 0.35;
            ctx.beginPath();
            ctx.moveTo(p[0], p[1]);
            ctx.lineTo(p[0] + s * normal[0], p[1] + s * normal[1]);
            ctx.lineTo(q[0] + e * normal[0], q[1] + e * normal[1]);
            ctx.lineTo(q[0], q[1]);
            ctx.closePath();
            ctx.fill();
            ctx.globalAlpha = 1;
            ctx.beginPath();
            ctx.moveTo(p[0] + s * normal[0], p[1] + s * normal[1]);
            ctx.lineTo(q[0] + e * normal[0], q[1] + e * normal[1]);
            ctx.stroke();
          });
        }
      }
    }

    const anchorsThere = new Set(stage?.ran ? stage.anchors.filter((a) => a.active).map((a) => a.id) : (shown?.anchors ?? []).map((a) => a.id));
    ctx.font = '11px ' + (style.getPropertyValue('--st-sans') || 'sans-serif');
    for (const anchor of mesh.anchors) {
      if (!anchorsThere.has(anchor.id)) continue;
      const [p, q] = [place(anchor.from), place(anchor.to)];
      ctx.strokeStyle = token('--st-green-text');
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo(q[0], q[1]);
      ctx.stroke();
      const force = stage?.anchors.find((a) => a.id === anchor.id)?.force;
      if (force !== undefined) {
        ctx.fillStyle = token('--st-text');
        ctx.fillText(`${force.toFixed(0)} kN`, (p[0] + q[0]) / 2 + 4, (p[1] + q[1]) / 2 - 4);
      }
    }

    if (stage?.ran && field === 'none') {
      ctx.fillStyle = token('--st-red');
      for (const point of stage.plasticPoints) {
        const p = place(point.at);
        if (point.mode === 'yielding') ctx.fillRect(p[0] - 1.2, p[1] - 1.2, 2.4, 2.4);
      }
    }
  }

  $effect(() => {
    void mesh; void stage; void field; void deform; void showMesh; void diagram; void size.w; void size.h; void view.scale; void view.x; void view.y; void values; void scale; void shown;
    const extent = `${bounds.x0} ${bounds.y0} ${bounds.x1} ${bounds.y1} ${size.w} ${size.h}`;
    if (extent !== fittedFor && size.w > 0) {
      fittedFor = extent;
      fit();
    }
    draw();
  });

  onMount(() => {
    observer = new ResizeObserver(() => { size = { w: host.clientWidth, h: host.clientHeight }; });
    observer.observe(host);
    size = { w: host.clientWidth, h: host.clientHeight };
    themeWatch = new MutationObserver(() => { theme++; });
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  });
  onDestroy(() => { observer?.disconnect(); themeWatch?.disconnect(); });

  function wheel(e: WheelEvent) {
    e.preventDefault();
    const box = canvas.getBoundingClientRect();
    const [mx, my] = [e.clientX - box.left, e.clientY - box.top];
    const factor = Math.exp(-0.0015 * e.deltaY);
    view = { scale: view.scale * factor, x: mx - factor * (mx - view.x), y: my - factor * (my - view.y) };
  }
  function move(e: PointerEvent) {
    const box = canvas.getBoundingClientRect();
    pointer = [(e.clientX - box.left - view.x) / view.scale, -(e.clientY - box.top - view.y) / view.scale];
    if (drag) {
      view = { ...view, x: view.x + e.clientX - drag.x, y: view.y + e.clientY - drag.y };
      drag = { x: e.clientX, y: e.clientY };
    }
  }
</script>

<div class="gv" bind:this={host} data-testid="ground-viewer">
  <canvas
    bind:this={canvas}
    style:width="{size.w}px"
    style:height="{size.h}px"
    onwheel={wheel}
    onpointerdown={(e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); }}
    onpointermove={move}
    onpointerup={() => (drag = null)}
    onpointerleave={() => (pointer = null)}
    ondblclick={fit}
    aria-label={t('ground.viewer.label')}
  ></canvas>
  {#if values && range}
    <div class="gv-legend"><ContourLegend title={t(`ground.field.${field}`)} unit={GROUND_FIELD_UNITS[field]} min={range.min} max={range.max} bands={BANDS} /></div>
  {/if}
  <p class="gv-status">
    {#if pointer}<span>x {pointer[0].toFixed(2)} m · y {pointer[1].toFixed(2)} m</span>{/if}
    {#if scale > 0}<span data-testid="ground-viewer-scale">{t('ground.viewer.deformed')} ×{scale}</span>{/if}
    <span>{mesh.triangles.length} {t('ground.viewer.triangles')}</span>
  </p>
</div>

<style>
  .gv { position: relative; width: 100%; height: 100%; min-height: 12rem; overflow: hidden; border: 1px solid var(--st-hair); border-radius: 4px; background: var(--st-surface); color: var(--st-text); }
  canvas { display: block; touch-action: none; cursor: grab; }
  canvas:active { cursor: grabbing; }
  .gv-legend { position: absolute; top: 8px; right: 8px; }
  .gv-status { position: absolute; left: 8px; bottom: 4px; margin: 0; display: flex; gap: 12px; font-size: 0.68rem; color: var(--st-text-2); font-variant-numeric: tabular-nums; pointer-events: none; }
</style>
