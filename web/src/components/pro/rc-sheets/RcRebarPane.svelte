<script lang="ts">
  import * as THREE from 'three';
  import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
  import { onMount, untrack } from 'svelte';
  import { t, tpn } from '../../../lib/i18n';
  import { theme } from '../../../lib/store/theme.svelte';
  import { byDiameter, createRebarLayer, diameterColours, tokenColour } from '../../../lib/three/rebar-3d-layer';
  import { createGhostLayer } from '../../../lib/three/rebar-ghost-layer';
  import { barBounds } from '../../../lib/rc-sheets/rebar-view';
  import { rebarView, sheetBars3d, sheetGhosts3d, shownBars, shownGhosts } from '../../../lib/store/rc-rebar-3d.svelte';
  import type { SheetRows } from '../../../lib/store/rc-sheets.svelte';

  let { rows, row, storey }: { rows: SheetRows; row: { key: string; name: string; keys?: readonly string[] } | null; storey: string } = $props();
  let whole = $state(false);
  let host = $state<HTMLDivElement | null>(null);
  let canvas = $state<HTMLCanvasElement | null>(null);
  let ready = $state(false), failed = $state(false);

  const only = $derived(whole ? null : row);
  const filter = $derived({ row: only as typeof rebarView.row, level: storey, families: rebarView.families });
  const all = $derived(sheetBars3d(rows));
  const bars = $derived(shownBars(all, filter));
  const ghosts = $derived(shownGhosts(sheetGhosts3d(rows), bars, filter));
  const colours = $derived(diameterColours(all.map((b) => b.dia), theme.current === 'dark'));
  const used = $derived([...new Set(bars.map((b) => b.dia))].sort((p, q) => p - q));

  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight('#ffffff', 1.6);
  sun.position.set(4, -7, 10);
  scene.add(new THREE.HemisphereLight('#ffffff', '#8d8d8d', 1.7), sun);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 1e5);
  camera.up.set(0, 0, 1);
  let renderer: THREE.WebGLRenderer | null = null;
  let controls: OrbitControls | null = null;
  let frame = 0;
  const draw = () => { frame = 0; if (renderer) renderer.render(scene, camera); };
  const redraw = () => { if (!frame && renderer) frame = requestAnimationFrame(draw); };
  const stage = { scene, redraw };
  const layer = createRebarLayer(() => byDiameter(colours)), ghost = createGhostLayer();

  function frameAll() {
    const b = untrack(() => (bars.length ? barBounds(bars) : null));
    if (!b || !controls) return;
    const box = new THREE.Box3(new THREE.Vector3(...b.min), new THREE.Vector3(...b.max));
    const c = box.getCenter(new THREE.Vector3()), r = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 0.2);
    const d = (r / Math.sin((camera.fov * Math.PI) / 360)) * Math.max(1, 1 / camera.aspect);
    camera.near = d / 200; camera.far = d * 20;
    camera.position.copy(c).add(new THREE.Vector3(0.62, -0.68, 0.4).normalize().multiplyScalar(d));
    camera.updateProjectionMatrix();
    controls.target.copy(c);
    controls.update();
    redraw();
  }

  onMount(() => {
    try { renderer = new THREE.WebGLRenderer({ canvas: canvas!, antialias: true, alpha: true }); } catch { failed = true; return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    controls = new OrbitControls(camera, canvas!);
    controls.addEventListener('change', redraw);
    const fit = () => {
      if (!host || !renderer || !host.clientWidth || !host.clientHeight) return;
      renderer.setSize(host.clientWidth, host.clientHeight, false);
      camera.aspect = host.clientWidth / host.clientHeight;
      camera.updateProjectionMatrix();
      redraw();
    };
    const ro = new ResizeObserver(fit);
    ro.observe(host!);
    fit();
    ready = true;
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame);
      layer.clear(stage); ghost.clear(stage);
      controls?.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
      renderer = null;
    };
  });

  $effect(() => {
    if (!ready) return;
    void theme.current;
    scene.background = tokenColour('--st-surface', '#101820');
    layer.show(stage, bars);
    ghost.show(stage, ghosts);
  });
  const framed = $derived(`${only?.key ?? ''}|${storey}|${bars.length > 0}`);
  $effect(() => { void framed; if (ready) untrack(frameAll); });
</script>

<div class="rp3" bind:this={host} data-testid="rc-pane-3d" data-bars={bars.length}>
  <canvas bind:this={canvas} aria-label={t('rcSheets.r3d.title')}></canvas>
  <div class="top">
    {#if row}
      <div class="seg" role="group">
        <button type="button" class:on={!whole} aria-pressed={!whole} onclick={() => (whole = false)}>{row.name}</button>
        <button type="button" class:on={whole} aria-pressed={whole} onclick={() => (whole = true)} data-testid="rc-pane-3d-all">{t('rcSheets.r3d.showAll')}</button>
      </div>
    {/if}
    <button type="button" class="fit" onclick={frameAll} title={t('rcSheets.pane.fit')} aria-label={t('rcSheets.pane.fit')}>⤢</button>
  </div>
  <div class="keys">{#each used as d (d)}<span><i style="background: {colours.get(d)}"></i>Ø{d}</span>{/each}<span class="n">{tpn('rcSheets.r3d.bars', bars.length)}</span></div>
  {#if failed || (ready && !bars.length)}<p>{t(failed ? 'rcSheets.pane.no3d' : 'rcSheets.pane.empty')}</p>{/if}
</div>

<style>
  .rp3 { position: relative; width: 100%; height: 100%; min-height: 0; overflow: hidden; background: var(--st-surface); }
  canvas { display: block; position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; }
  .top { position: absolute; top: 8px; left: 8px; right: 8px; display: flex; justify-content: space-between; gap: 6px; pointer-events: none; }
  .top > * { pointer-events: auto; }
  .seg { display: flex; border: 1px solid var(--st-hair); border-radius: 5px; overflow: hidden; }
  .top button { border: 0; background: var(--st-surface-2); color: var(--st-text); font-size: 0.7rem; padding: 4px 9px; cursor: pointer; }
  .top button.on { background: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .top .fit { margin-left: auto; width: 28px; height: 28px; padding: 0; border: 1px solid var(--st-hair); border-radius: 5px; font-size: 0.9rem; }
  .keys { position: absolute; left: 8px; bottom: 8px; display: flex; flex-wrap: wrap; gap: 3px 10px; font: 0.66rem var(--st-mono); color: var(--st-text); pointer-events: none; }
  .keys span { display: inline-flex; align-items: center; gap: 4px; }
  .keys i { width: 10px; height: 10px; border-radius: 50%; }
  .keys .n { color: var(--st-text-2); }
  p { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; padding: 20px; font-size: 0.74rem; color: var(--st-text-2); pointer-events: none; text-align: center; }
</style>
