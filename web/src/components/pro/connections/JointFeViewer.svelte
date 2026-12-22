<script lang="ts">
  /**
   * A joint's finite element model in 3D with the app's scene, navigation and contour legend: the
   * joint as assembled before the analysis, and a field over its deformed plates after it.
   */
  import { onDestroy, onMount, untrack } from 'svelte';
  import * as THREE from 'three';
  import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
  import '../../../styles/viewer-chrome.css';
  import { addViewerLights, applyDefaultNavigation, createViewerControls, createViewerPerspectiveCamera, createViewerRenderer, createViewerScene } from '../../../lib/viewport3d/scene-setup';
  import { createFrameCoalescer } from '../../../lib/viewport3d/frame-coalesce';
  import { drawAxisGizmoOn } from '../../../lib/viewport3d/axis-gizmo';
  import { sceneBackground } from '../../../lib/three/selection-helpers';
  import { buildJointPreview, buildJointResult, disposeJointGroup, fieldMap, focusJointGroup, type JointResultView } from '../../../lib/three/joint-fe-meshes';
  import { showCutFacing } from '../../../lib/three/joint-fe-block';
  import type { FeCaseResult, FeJointGeometry, FeJointInput } from '../../../lib/connection/fe/types';
  import { buildJointLoads, declutterLabels, jointSize } from '../../../lib/three/joint-fe-loads';
  import ContourLegend from '../../viewport/ContourLegend.svelte';
  import { t } from '../../../lib/i18n';
  import { ink } from '../../../lib/theme/ink';

  let { geometry, result = null, view, legendTitle = '', legendUnit = '', fitLabel, ariaLabel, height = '24rem', focus = null, loads = null, onkeep, picking = false, onpick, marker = null }: {
    /** A click on a plate tells which, where and on which face; the view waits for one while `picking`. */
    picking?: boolean;
    onpick?: (hit: { plate: string; point: [number, number, number]; normal: [number, number, number] }) => void;
    /** A point marked on the view, such as the first of two clicks; null for none. */
    marker?: [number, number, number] | null;
    /** Keep the view as it is framed now, for the report; no button when not given. */
    onkeep?: (view: { from: [number, number, number]; target: [number, number, number]; span: number }) => void;
    geometry: FeJointGeometry;
    /** The forces of one combination on the members' ends, drawn as arrows; null for none. */
    loads?: { input: Pick<FeJointInput, 'members'>; forces: ReadonlyMap<string, [number, number, number, number, number, number]>; reaction?: { member: string; force: [number, number, number] } | null } | null;
    result?: FeCaseResult | null;
    view: JointResultView;
    legendTitle?: string;
    legendUnit?: string;
    fitLabel: string;
    ariaLabel: string;
    height?: string;
    /** The parts drawn in full, the rest faint; null for all in full. */
    focus?: ((id: string) => boolean) | null;
  } = $props();

  let container: HTMLDivElement;
  let gizmo: HTMLCanvasElement;
  let renderer: THREE.WebGLRenderer | null = null;
  let camera: THREE.PerspectiveCamera;
  let controls: OrbitControls;
  let scene: THREE.Scene;
  let group: THREE.Group | null = null;
  let fitted: FeJointGeometry | null = null;
  let mounted = $state(false);
  let theme = $state(0);
  let resizeWatch: ResizeObserver | null = null;
  let themeWatch: MutationObserver | null = null;
  let damping = 0;
  const frame = createFrameCoalescer<void>(() => render());

  function render() {
    if (!renderer) return;
    controls.update();
    if (group) showCutFacing(group, camera.position);
    if (arrows) declutterLabels(arrows, camera, container.clientWidth, container.clientHeight);
    renderer.render(scene, camera);
    drawAxisGizmoOn(gizmo, camera);
    if (damping > 0) { damping -= 1; frame.schedule(); }
  }
  function invalidate() { damping = 12; frame.schedule(); }

  let pressed: { x: number; y: number } | null = null;
  const caster = new THREE.Raycaster();
  /** The plate under a point of the canvas: the group named after it that holds the mesh hit. */
  function pick(event: PointerEvent) {
    if (!renderer || !group || !onpick) return;
    const box = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
    caster.setFromCamera(ndc, camera);
    const meshes: THREE.Object3D[] = [];
    group.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.parent?.name && geometry.plates.some((p) => p.id === o.parent!.name)) meshes.push(o); });
    const hit = caster.intersectObjects(meshes, false)[0];
    if (!hit || !hit.face) return;
    const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    onpick({ plate: hit.object.parent!.name, point: [hit.point.x, hit.point.y, hit.point.z], normal: [normal.x, normal.y, normal.z] });
  }
  /** The weld under the pointer, named by how it is laid, and where to show it. */
  const keyColours = $derived.by(() => { void theme; return { fillet: ink('#e0a030'), butt: ink('#c2702e') }; });
  let hovered = $state<{ text: string; x: number; y: number } | null>(null);
  let hovering = 0;
  function describeWeld(id: string): string | null {
    const fillet = geometry.welds.find((w) => w.id === id);
    if (fillet) return `${t('jointStudy.weld.fillet')} · ${t('jointStudy.weld.leg')} ${Math.round(fillet.throat * Math.SQRT2 * 1000)} mm · ${t(fillet.sides === 'both' ? 'jointStudy.weld.bothSides' : 'jointStudy.weld.oneSide')}`;
    return geometry.butts?.some((w) => w.id === id) ? t('jointStudy.weld.butt') : null;
  }
  function hover(event: PointerEvent) {
    if (pressed || event.buttons || !renderer || !group) { hovered = null; return; }
    const { clientX, clientY } = event;
    cancelAnimationFrame(hovering);
    hovering = requestAnimationFrame(() => {
      if (!renderer || !group) return;
      const box = renderer.domElement.getBoundingClientRect();
      caster.setFromCamera(new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, -((clientY - box.top) / box.height) * 2 + 1), camera);
      const hit = caster.intersectObjects(group.children, true).find((h) => (h.object as THREE.Mesh).isMesh && (h.object as THREE.Mesh).material && ((h.object as THREE.Mesh).material as THREE.Material).opacity > 0.5);
      const weld = hit?.object.parent?.userData.weld ? hit.object.parent.name : null;
      const text = weld ? describeWeld(weld) : null;
      hovered = text ? { text, x: clientX - box.left, y: clientY - box.top } : null;
    });
  }
  function leave() { cancelAnimationFrame(hovering); hovered = null; }
  function down(event: PointerEvent) { pressed = { x: event.clientX, y: event.clientY }; hovered = null; }
  function up(event: PointerEvent) {
    const was = pressed;
    pressed = null;
    if (!picking || !was || Math.hypot(event.clientX - was.x, event.clientY - was.y) > 5) return;
    pick(event);
  }

  /** Where each view looks from, towards the joint: plan tipped a little so Z stays a valid up. */
  const VIEWS = { iso: [1, -1.3, 0.75], front: [0, -1, 0], top: [0, -0.018, 1], right: [1, 0, 0] } as const;
  type View = keyof typeof VIEWS;
  let looking: View = 'iso';

  /** The view as framed now: where the camera looks from (towards the target), at what, and the height it frames. */
  export function viewpoint(): { from: [number, number, number]; target: [number, number, number]; span: number } | null {
    if (!renderer) return null;
    const d = camera.position.clone().sub(controls.target);
    const distance = d.length();
    if (!(distance > 0)) return null;
    d.divideScalar(distance);
    return { from: [d.x, d.y, d.z], target: [controls.target.x, controls.target.y, controls.target.z], span: 2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) };
  }

  export function fit(from: View = looking) {
    looking = from;
    if (!renderer || !group) return;
    const sphere = new THREE.Box3().setFromObject(group).getBoundingSphere(new THREE.Sphere());
    if (!(sphere.radius > 0)) return;
    const aspect = container.clientWidth / Math.max(1, container.clientHeight);
    const half = THREE.MathUtils.degToRad(camera.fov / 2) * Math.min(1, aspect);
    const distance = (1.15 * sphere.radius) / Math.sin(half);
    camera.position.copy(sphere.center).addScaledVector(new THREE.Vector3(...VIEWS[from]).normalize(), distance);
    camera.up.set(0, 0, 1);
    camera.near = distance / 1000;
    camera.far = distance * 100;
    camera.updateProjectionMatrix();
    controls.target.copy(sphere.center);
    camera.lookAt(sphere.center);
    invalidate();
  }

  function resize() {
    if (!renderer) return;
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (!fitted && group) { fitted = geometry; fit(); }
    invalidate();
  }

  onMount(() => {
    scene = createViewerScene();
    addViewerLights(scene);
    camera = createViewerPerspectiveCamera();
    renderer = createViewerRenderer(container);
    controls = createViewerControls(camera, renderer.domElement);
    applyDefaultNavigation(controls);
    controls.addEventListener('change', () => {
      const d = camera.position.distanceTo(controls.target);
      camera.near = Math.max(1e-6, d / 1000);
      camera.far = d * 100;
      camera.updateProjectionMatrix();
      frame.schedule();
    });
    controls.addEventListener('start', invalidate);
    const root = container.ownerDocument.documentElement;
    const paint = () => { scene.background = new THREE.Color(sceneBackground(root.dataset.theme === 'light', 'editor')); };
    paint();
    themeWatch = new MutationObserver(() => { paint(); requestAnimationFrame(() => { theme += 1; }); });
    themeWatch.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    resizeWatch = new ResizeObserver(resize);
    resizeWatch.observe(container);
    renderer.domElement.addEventListener('pointerdown', down);
    renderer.domElement.addEventListener('pointerup', up);
    renderer.domElement.addEventListener('pointermove', hover);
    renderer.domElement.addEventListener('pointerleave', leave);
    mounted = true;
  });

  onDestroy(() => {
    frame.cancel();
    resizeWatch?.disconnect();
    themeWatch?.disconnect();
    renderer?.domElement.removeEventListener('pointerdown', down);
    renderer?.domElement.removeEventListener('pointerup', up);
    renderer?.domElement.removeEventListener('pointermove', hover);
    renderer?.domElement.removeEventListener('pointerleave', leave);
    cancelAnimationFrame(hovering);
    if (group) disposeJointGroup(group);
    if (mark) { mark.geometry.dispose(); (mark.material as THREE.Material).dispose(); }
    controls?.dispose();
    renderer?.dispose();
    renderer?.domElement.remove();
    renderer = null;
  });

  $effect(() => {
    if (!mounted) return;
    void theme;
    const next = result ? buildJointResult(geometry, result, view) : buildJointPreview(geometry);
    if (group) { scene.remove(group); disposeJointGroup(group); }
    group = next;
    focusJointGroup(next, untrack(() => focus));
    scene.add(next);
    if (fitted !== geometry && container.clientWidth > 0 && container.clientHeight > 0) { fitted = geometry; resize(); fit(); }
    invalidate();
  });

  let arrows: THREE.Group | null = null;
  $effect(() => {
    if (!mounted) return;
    void theme;
    const next = loads ? buildJointLoads(geometry, loads.input, loads.forces, jointSize(geometry), loads.reaction ?? null) : null;
    if (arrows) { scene.remove(arrows); disposeJointGroup(arrows); }
    arrows = next;
    if (next) scene.add(next);
    invalidate();
  });

  let mark: THREE.Mesh | null = null;
  $effect(() => {
    if (!mounted) return;
    if (mark) { scene.remove(mark); mark.geometry.dispose(); (mark.material as THREE.Material).dispose(); mark = null; }
    if (marker) {
      const accent = getComputedStyle(container).getPropertyValue('--st-accent').trim() || '#e8613c';
      mark = new THREE.Mesh(new THREE.SphereGeometry(0.012 * jointSize(geometry), 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(accent), depthTest: false }));
      mark.renderOrder = 10;
      mark.position.set(...marker);
      mark.name = 'marker';
      scene.add(mark);
    }
    invalidate();
  });

  $effect(() => {
    const f = focus;
    if (!mounted || !group) return;
    focusJointGroup(group, f);
    invalidate();
  });
</script>

<div class="jfv viewport-container" style:height>
  <div class="jfv-canvas" class:picking bind:this={container} role="img" aria-label={ariaLabel} data-testid="joint-fe-view" data-mode={result ? 'result' : 'preview'} data-plates={geometry.plates.length} data-bolts={geometry.bolts.length} data-welds={geometry.welds.length}></div>
  <canvas bind:this={gizmo} class="axis-gizmo" width="80" height="80" aria-hidden="true"></canvas>
  <button class="jfv-fit" onclick={() => fit()} title={fitLabel} aria-label={fitLabel}>⤢</button>
  <div class="jfv-views" role="group" aria-label={t('view.presets')}>
    {#each Object.keys(VIEWS) as View[] as v (v)}<button type="button" onclick={() => fit(v)} title={t(`view.preset.${v}`)} data-testid="joint-fe-view-{v}">{t(`view.preset.${v}`)}</button>{/each}
    {#if onkeep}<button type="button" class="jfv-keep" onclick={() => { const v = viewpoint(); if (v) onkeep(v); }} title={t('jointReport.keepView.hint')} data-testid="joint-fe-keep">◉ {t('jointReport.keepView')}</button>{/if}
  </div>
  {#if hovered}<div class="jfv-tip" style:left="{hovered.x + 12}px" style:top="{hovered.y + 12}px" data-testid="joint-fe-weld-tip">{hovered.text}</div>{/if}
  {#if !result && (geometry.welds.length || geometry.butts?.length)}
    <div class="jfv-key" data-testid="joint-fe-weld-key">
      {#if geometry.welds.length}<span><i style:background={keyColours.fillet}></i>{t('jointStudy.weld.fillet')}</span>{/if}
      {#if geometry.butts?.length}<span><i style:background={keyColours.butt}></i>{t('jointStudy.weld.butt')}</span>{/if}
    </div>
  {/if}
  {#if result}
    <ContourLegend title={legendTitle} unit={legendUnit} min={view.range.min} max={view.range.max} colourMap={fieldMap(view.field)} />
  {/if}
</div>

<style>
  .jfv-canvas.picking :global(canvas) { cursor: crosshair; }
  .jfv {
    position: relative;
    width: 100%;
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius-lg, 6px);
    overflow: hidden;
  }
  .jfv-canvas { position: absolute; inset: 0; }
  .jfv-canvas :global(canvas) { display: block; max-width: 100%; touch-action: none; }
  .jfv :global(.shell-legend) { bottom: 12px; }
  .jfv-fit {
    position: absolute;
    top: 8px;
    right: 8px;
    width: 32px;
    height: 32px;
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    background: color-mix(in srgb, var(--st-surface) 90%, transparent);
    color: var(--st-text-2);
    font-size: 14px;
    cursor: pointer;
    z-index: 10;
  }
  .jfv-fit:hover { background: var(--st-surface-3); color: var(--st-text); }
  .jfv-views { position: absolute; top: 8px; left: 8px; display: flex; gap: 4px; z-index: 10; }
  .jfv-views button { font: inherit; font-size: 0.7rem; padding: 3px 8px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: color-mix(in srgb, var(--st-surface) 90%, transparent); color: var(--st-text-2); cursor: pointer; }
  .jfv-views button:hover { background: var(--st-surface-3); color: var(--st-text); }
  .jfv-views .jfv-keep { margin-left: 6px; }
  .jfv-key { position: absolute; right: 8px; bottom: 8px; z-index: 10; display: flex; gap: 10px; padding: 3px 8px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: color-mix(in srgb, var(--st-surface) 90%, transparent); color: var(--st-text-2); font-size: 0.7rem; pointer-events: none; }
  .jfv-key span { display: inline-flex; align-items: center; gap: 5px; }
  .jfv-key i { width: 10px; height: 10px; border-radius: 2px; border: 1px solid rgba(0, 0, 0, 0.35); }
  .jfv-tip { position: absolute; z-index: 11; pointer-events: none; padding: 3px 8px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: color-mix(in srgb, var(--st-surface) 94%, transparent); color: var(--st-text); font-size: 0.72rem; white-space: nowrap; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18); }
  .jfv-views button:focus-visible, .jfv-fit:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
</style>
