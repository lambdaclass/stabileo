<script module lang="ts">
  let viewerCount = 0;
</script>

<script lang="ts">
  import './scalar-viewer-i18n';
  import { t as appT, i18n } from '../../lib/i18n';
  import { tAt } from '../../lib/i18n/store.svelte';
  import { navigateScalarField, SCALAR_FIELD_SHORTCUTS } from './scalar-field-navigation';
  import { formatLocalizedContourLabel } from './scalar-field-labels';
  import { scalarFieldScale } from './scalar-field-scale';
  import { fitScalarFieldCamera, pickingPlane, planeRotationX, projectedDataAxes, worldToPlane, type ScalarFieldPlane } from './scalar-field-plane';
  /**
   * The 3D viewport's look and navigation showing one scalar field on a 2D mesh, for views that
   * have a mesh and a field but no editor model (research experiments). Shares the app's scene
   * setup, orbit controls, shell contour colours and legend, axis triad, camera menu and status
   * bar styles.
   *
   * Navigation as in the app: left drag orbits (in 3D), right drag pans, the wheel zooms to the
   * pointer. "2D" looks straight at the model's plane (down at a plan, along Y at an elevation),
   * orbit locked. With the canvas focused, arrows pan, Shift+arrows orbit in 3D, + and - zoom,
   * 0 or Home fits.
   */
  import { onDestroy, onMount, tick, untrack, type Snippet } from 'svelte';
  import * as THREE from 'three';
  import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
  import '../../styles/viewer-chrome.css';
  import {
    addViewerLights,
    applyDefaultNavigation,
    createViewerControls,
    createViewerPerspectiveCamera,
    createViewerRenderer,
    createViewerScene,
  } from '../../lib/viewport3d/scene-setup';
  import { createFrameCoalescer } from '../../lib/viewport3d/frame-coalesce';
  import { drawAxisGizmoOn } from '../../lib/viewport3d/axis-gizmo';
  import { sceneBackground } from '../../lib/three/selection-helpers';
  import { setInkTheme } from '../../lib/theme/ink';
  import { type ScalarFieldMesh } from '../../lib/three/scalar-field-mesh';
  import { ScalarFieldScene } from '../../lib/three/scalar-field-scene';
  import type { ColourMap } from '../../lib/three/colour-maps';
  import Icon from '../ribbon/Icon.svelte';
  import ContourLegend from './ContourLegend.svelte';

  type Props = {
    locale?: string;
    /** Node coordinates [x0, y0, x1, y1, ...]. */
    xy: ArrayLike<number>;
    /** Cell connectivity, `cellSize` nodes per cell (counter-clockwise). */
    cells: ArrayLike<number>;
    /** 4 quads, 3 triangles, 2 line elements (bars, springs). */
    cellSize?: 2 | 3 | 4;
    /** Width in pixels of line elements. */
    lineWidth?: number;
    /** Per-node offset out of the plane for line elements (world −Y at an elevation, +Z at a plan), for frames that are not planar. */
    depth?: ArrayLike<number> | null;
    /** The field: one value per node, or per cell with `perCell`. */
    values: ArrayLike<number> | null;
    /** Default hides missing fields; geometry draws a neutral mesh without a legend. */
    displayMode?: 'field' | 'geometry';
    /** Expose actual draw statistics and geometry bounds for rendering regression checks. */
    renderDiagnostics?: boolean;
    perCell?: boolean;
    range: { min: number; max: number };
    title: string;
    unit?: string;
    legendFooter?: string;
    bands?: number;
    /** 'shell' (the app's contours), 'sequential' (viridis) or 'diverging' (symmetric about 0). */
    colourMap?: ColourMap;
    /** Nodal displacements [ux0, uy0, ...] drawn at `deformScale`; null for the undeformed mesh. */
    displacement?: ArrayLike<number> | null;
    /** With `depth`: one displacement per node out of the plane, drawn at `deformScale`. */
    depthDisplacement?: ArrayLike<number> | null;
    deformScale?: number;
    showMesh?: boolean;
    /** Cells to leave out (for instance fully broken elements). */
    hideCell?: ((cell: number) => boolean) | null;
    /** The region [xmin, ymin, xmax, ymax] the camera fits when it changes. */
    view?: [number, number, number, number] | null;
    height?: string;
    ariaLabel?: string;
    /** Items for the status bar under the canvas, after position and zoom. */
    status?: { label: string; value: string }[];
    /** A control row above the canvas (the experiment's results buttons). */
    toolbar?: Snippet;
    /** What "Open in the editor" does; absent shows it as coming. */
    onOpenEditor?: (() => void) | null;
    openEditorNote?: string;
    /** Show the status bar's "Open in the editor" button (false when the page offers its own editor). */
    editorButton?: boolean;
    /** Geometry overlays use colour categories, not a physical scalar field: no legend, and surfaces are unlit so the categories keep their exact colours. */
    geometryOnly?: boolean;
    /** Length unit of the coordinates, for the zoom readout. */
    lengthUnit?: string;
    /** The global plane the data's (x, y) lies in, Z up: 'plan' is XY, 'elevation' is XZ (y becomes Z). */
    plane?: ScalarFieldPlane;
    showAxes?: boolean;
    /** The camera a page opens with: 'plan' looks straight at the plane, 'orbit' obliquely (3D frames whose depth matters). */
    initialProjection?: 'plan' | 'orbit';
    /** False drops the camera buttons, the viewer mark and the status bar; drag, wheel and keys still navigate. */
    chrome?: boolean;
  };
  let {
    locale,
    xy,
    cells,
    cellSize = 4,
    lineWidth = 3,
    depth = null,
    values,
    displayMode = 'field',
    renderDiagnostics = import.meta.env.VITE_E2E === '1',
    perCell = false,
    range,
    title,
    unit = '',
    legendFooter = '',
    bands = 0,
    colourMap = 'shell',
    displacement = null,
    depthDisplacement = null,
    deformScale = 1,
    showMesh = true,
    hideCell = null,
    view = null,
    height = '28rem',
    ariaLabel = title,
    status = [],
    toolbar,
    onOpenEditor = null,
    openEditorNote,
    editorButton = true,
    geometryOnly = false,
    lengthUnit,
    plane = 'plan',
    showAxes = true,
    chrome = true,
    initialProjection = 'plan',
  }: Props = $props();

  const t = (key: string) => locale ? tAt(key, locale) : appT(key);
  const tp = (key: string, params: Record<string, string | number>) => t(key).replace(/\{(\w+)\}/g, (match, key) => String(params[key] ?? match));
  let menuTrigger: HTMLButtonElement;
  function closeMenu() { menuOpen = false; menuTrigger?.focus(); }
  let container: HTMLDivElement;
  let gizmo: HTMLCanvasElement;
  let renderer: THREE.WebGLRenderer | null = null;
  let camera: THREE.PerspectiveCamera;
  let controls: OrbitControls;
  let scene: THREE.Scene;
  let meshScene: ScalarFieldScene;
  let field = $state.raw<ScalarFieldMesh | null>(null);
  let mounted = $state(false);
  let ro: ResizeObserver | null = null;
  let themeWatch: MutationObserver | null = null;
  let damping = 0;
  let pendingFit = true;
  let projection = $state<'plan' | 'orbit'>(untrack(() => initialProjection));
  let menuOpen = $state(false);
  let pointer = $state<string | null>(null);
  let zoomText = $state<string>('—');
  const frame = createFrameCoalescer<void>(() => render());

  function render() {
    if (!renderer) return;
    controls.update();
    renderer.render(scene, camera);
    if (renderDiagnostics) {
      const canvas = renderer.domElement;
      canvas.dataset.renderedTriangles = String(renderer.info.render.triangles);
      const box = field ? new THREE.Box3().setFromObject(field.group) : new THREE.Box3();
      if (field) box.applyMatrix4(field.group.matrixWorld.clone().invert());
      canvas.dataset.geometryBounds = JSON.stringify([box.min.toArray(), box.max.toArray()]);
      canvas.dataset.plane = plane;
      canvas.dataset.projection = projection;
      canvas.dataset.axes = JSON.stringify(projectedDataAxes(plane, camera, bounds(), container.clientWidth, container.clientHeight));
    }
    drawAxisGizmoOn(gizmo, camera);
    if (damping > 0) {
      damping -= 1;
      frame.schedule();
    }
  }
  function invalidate() {
    damping = 12;
    frame.schedule();
  }

  function bounds(): [number, number, number, number] {
    if (view) return view;
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < xy.length; i += 2) {
      const x = xy[i] + deformScale * (displacement?.[i] ?? 0);
      const y = xy[i + 1] + deformScale * (displacement?.[i + 1] ?? 0);
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    return [x0, y0, x1, y1];
  }

  /** Fit the region: in 2D looking straight at the model's plane, in 3D an oblique view. */
  export function fit() {
    if (!renderer) return;
    pendingFit = true;
    if (container.clientWidth <= 0 || container.clientHeight <= 0) return;
    pendingFit = false;
    const aspect = container.clientWidth / Math.max(1, container.clientHeight);
    const { position, target, near, far } = fitScalarFieldCamera(plane, projection, bounds(), aspect, camera.fov);
    camera.position.copy(position);
    camera.near = near;
    camera.far = far;
    camera.updateProjectionMatrix();
    controls.target.copy(target);
    controls.enableRotate = projection === 'orbit';
    camera.lookAt(target);
    updateZoom();
    invalidate();
  }

  function setProjection(m: 'plan' | 'orbit') {
    projection = m;
    closeMenu();
    fit();
  }

  let menu = $state<HTMLDivElement>();
  async function toggleMenu() {
    menuOpen = !menuOpen;
    if (!menuOpen) return;
    await tick();
    menu?.querySelector<HTMLButtonElement>('.cam-item')?.focus();
  }

  function resize() {
    if (!renderer) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    field?.setResolution(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (pendingFit) fit();
    updateZoom();
    invalidate();
  }

  const ray = new THREE.Raycaster();
  const picking = $derived(pickingPlane(plane));
  function onPointerMove(e: PointerEvent) {
    if (!renderer) return;
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const p = new THREE.Vector3();
    if (!ray.ray.intersectPlane(picking, p)) return;
    const f = new Intl.NumberFormat(locale ?? i18n.locale, { minimumFractionDigits: 4, maximumFractionDigits: 4 });
    const [x, y] = worldToPlane(plane, p);
    pointer = `(${f.format(x)}; ${f.format(y)})`;
  }

  function onKey(e: KeyboardEvent) {
    if (!renderer) return;
    const action = navigateScalarField(e, camera, controls);
    if (action === 'fit') fit();
    else if (action === 'moved') { updateZoom(); invalidate(); }
  }

  function updateZoom() {
    if (!renderer) return;
    const d = camera.position.distanceTo(controls.target);
    zoomText = scalarFieldScale(container.clientHeight, d, camera.fov, lengthUnit);
  }

  onMount(() => {
    scene = createViewerScene();
    meshScene = new ScalarFieldScene(scene);
    addViewerLights(scene);
    camera = createViewerPerspectiveCamera();
    renderer = createViewerRenderer(container);
    controls = createViewerControls(camera, renderer.domElement);
    applyDefaultNavigation(controls);
    controls.addEventListener('change', () => {
      const d = camera.position.distanceTo(controls.target);
      camera.near = Math.max(1e-9, d / 1000);
      camera.far = d * 100;
      camera.updateProjectionMatrix();
      updateZoom();
      frame.schedule();
    });
    controls.addEventListener('start', invalidate);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    mounted = true;
    const root = container.ownerDocument.documentElement;
    const paintTheme = () => {
      const light = root.dataset.theme === 'light';
      setInkTheme(light);
      scene.background = new THREE.Color(sceneBackground(light, 'public'));
      invalidate();
    };
    paintTheme();
    themeWatch = new MutationObserver(paintTheme);
    themeWatch.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    ro = new ResizeObserver(resize);
    ro.observe(container);
    resize();
    fit();
    updateZoom();
  });

  onDestroy(() => {
    ro?.disconnect();
    themeWatch?.disconnect();
    controls?.dispose();
    renderer?.dispose();
    renderer?.domElement.remove();
    renderer = null;
  });

  $effect(() => {
    if (!mounted) return;
    field = meshScene.rebuild(xy, cells, cellSize, lineWidth, depth);
    untrack(() => { resize(); fit(); });
    return () => meshScene.dispose();
  });

  $effect(() => {
    if (!field) return;
    field.group.visible = displayMode === 'geometry' || values !== null;
    if (displayMode === 'geometry') field.setUncoloured();
    else if (values) field.setField(values, range, { perCell, bands, colourMap });
    invalidate();
  });
  $effect(() => {
    if (!field) return;
    field.setLit(!geometryOnly);
    invalidate();
  });
  $effect(() => {
    if (!field) return;
    field.setDisplacement(displacement, deformScale, depthDisplacement);
    invalidate();
  });
  $effect(() => {
    if (!field) return;
    field.setHidden(hideCell);
    invalidate();
  });
  $effect(() => {
    if (!field) return;
    field.setEdgesVisible(showMesh);
    invalidate();
  });
  $effect(() => {
    if (!field) return;
    field.group.rotation.x = planeRotationX(plane);
    invalidate();
  });
  $effect(() => {
    void view;
    fit();
  });

  const keysId = `sfv-keys-${++viewerCount}`;
  const legendFormat = (value: number, min: number, max: number, bands = 0) => formatLocalizedContourLabel(value, min, max, bands, locale ?? i18n.locale);
  const nodeCount = $derived(xy.length / 2);
  const cellCount = $derived(cells.length / cellSize);
</script>

<svelte:window onkeydown={event => { if (event.key === 'Escape' && menuOpen) { event.preventDefault(); closeMenu(); } }} />
<div class="sfv-wrap">
  {#if toolbar}<div class="sfv-toolbar">{@render toolbar()}</div>{/if}
  <div class="sfv viewport-container" style:height>
    {#if chrome}
    <div class="sfv-navigation">
      <div class="camera-controls">
        <div class="cam-menu-wrap">
          <button bind:this={menuTrigger} class="cam-btn cam-cube" class:on={menuOpen} onclick={toggleMenu} title={t('scalarViewer.view')} aria-label={t('scalarViewer.viewOptions')} aria-expanded={menuOpen}>
            <Icon name="viewCube" size={17} />
            <span class="cam-caret" aria-hidden="true"></span>
          </button>
          {#if menuOpen}
            <button class="cam-backdrop" onclick={closeMenu} aria-label={t('scalarViewer.close')} tabindex="-1"></button>
            <div class="cam-menu" bind:this={menu}>
              <button class="cam-item" onclick={() => { closeMenu(); fit(); }}><span class="cam-glyph" aria-hidden="true"><Icon name="fit" size={14} /></span><span>{t('scalarViewer.fit')}</span></button>
              <div class="cam-sep"></div>
              <button class="cam-item" class:on={projection === 'plan'} onclick={() => setProjection('plan')}><span class="cam-glyph" aria-hidden="true">⊤</span><span>{t('scalarViewer.plan')}</span></button>
              <button class="cam-item" class:on={projection === 'orbit'} onclick={() => setProjection('orbit')}><span class="cam-glyph" aria-hidden="true">◇</span><span>{t('scalarViewer.orbit')}</span></button>
            </div>
          {/if}
        </div>
        <button class="sfv-mode" onclick={() => setProjection(projection === 'plan' ? 'orbit' : 'plan')} title={t('scalarViewer.switchProjection')} aria-label={t(projection === 'plan' ? 'scalarViewer.orbit' : 'scalarViewer.plan')}>{projection === 'plan' ? '2D' : '3D'}</button>
        <button class="sfv-mode" onclick={() => fit()} title={t('scalarViewer.fit')} aria-label={t('scalarViewer.fit')}><Icon name="fit" size={16} /></button>
      </div>
    </div>
    {/if}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div class="sfv-canvas" bind:this={container} role="application" tabindex="0" onkeydown={onKey} aria-label={ariaLabel} title={t('scalarViewer.keyboard')} aria-describedby={keysId} aria-keyshortcuts={SCALAR_FIELD_SHORTCUTS}></div>
    <span id={keysId} hidden>{t('scalarViewer.keyboard')}</span>
    <canvas bind:this={gizmo} class="axis-gizmo" class:sfv-hidden={!showAxes} width="80" height="80" aria-hidden="true"></canvas>
    {#if displayMode === 'field' && values && !geometryOnly}
      <ContourLegend {title} {unit} min={range.min} max={range.max} {bands} footer={legendFooter} {colourMap} format={legendFormat} ariaLabel={`${title}${unit ? ` [${unit}]` : ''}: ${legendFormat(range.min, range.min, range.max, bands)} – ${legendFormat(range.max, range.min, range.max, bands)}`} />
    {/if}
    {#if chrome}<span class="sfv-mark">{t('scalarViewer.viewer')}</span>{/if}
  </div>
  {#if chrome}
  <div class="status-bar sfv-status">
    {#if pointer}<div class="status-item" data-testid="sfv-position"><span class="status-label">{t('scalarViewer.position')}</span><span class="status-value">{pointer}</span></div>{/if}
    <div class="status-item" data-testid="sfv-zoom"><span class="status-label">{t('scalarViewer.zoom')}</span><span class="status-value">{zoomText}</span></div>
    {#if !geometryOnly}<div class="status-item"><span class="status-label">{t('scalarViewer.model')}</span><span class="status-value">{tp(cellSize === 2 ? 'scalarViewer.bars' : 'scalarViewer.elements', { nodes: nodeCount, cells: cellCount })}</span></div>{/if}
    {#each status as s (s.label)}
      <div class="status-item"><span class="status-label">{s.label}:</span><span class="status-value">{s.value}</span></div>
    {/each}
    {#if editorButton}<button class="sfv-editor" disabled={!onOpenEditor} onclick={() => onOpenEditor?.()} title={onOpenEditor ? t('scalarViewer.openEditor') : (openEditorNote ?? t('scalarViewer.editorNote'))}>{t('scalarViewer.openEditor')}{onOpenEditor ? '' : t('scalarViewer.soon')}</button>{/if}
  </div>
  {/if}
</div>

<style>
  .sfv-wrap :global(.cam-btn) { width: 44px; height: 44px; }
  .sfv-wrap :global(.cam-glyph) { font-size: 12px; }
  .sfv-wrap :global(.cam-item) { min-height: 44px; font-size: 12px; }
  .sfv-wrap :global(.status-item), .sfv-wrap :global(.status-value) { font-size: 12px; }
  .sfv-editor { min-height: 44px; }

  .sfv button { min-width: 44px; min-height: 44px; }
  .sfv :global(.shell-legend), .sfv :global(.legend-unit-inline) { font-size: 12px; }
  .sfv .cam-item { min-height: 44px; font-size: 12px; }
  .sfv-status :global(.status-value) { font-size: 12px; }
  .sfv-wrap {
    width: 100%;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong, rgba(143, 163, 179, 0.38));
    border-radius: var(--st-radius-lg, 6px);
    overflow: hidden;
  }
  .sfv-navigation {
    position: absolute;
    top: 6px;
    right: 6px;
    z-index: 10;
  }
  .sfv-navigation .camera-controls { position: relative; inset: auto; flex-direction: row; right: auto; }
  .sfv-navigation :global(button) { min-width: 44px; min-height: 44px; }
  .sfv-mode { display: inline-flex; align-items: center; justify-content: center; padding: 0; }
  .sfv-toolbar {
    padding: 0.4rem 0.5rem;
    border-bottom: 1px solid var(--st-hair, rgba(143, 163, 179, 0.22));
  }
  .sfv {
    position: relative;
    width: 100%;
  }
  .sfv-canvas {
    position: absolute;
    inset: 0;
  }
  .sfv-canvas:focus-visible {
    outline: 2px solid var(--st-accent, #4ea1ff);
    outline-offset: -2px;
  }
  .sfv-canvas :global(canvas) {
    display: block;
    max-width: 100%;
    touch-action: none;
  }
  .sfv :global(.shell-legend) {
    bottom: 12px;
    max-width: calc(100% - 24px);
    overflow-wrap: anywhere;
    font-size: 12px;
  }
  .sfv :global(.legend-unit-inline) { font-size: 12px; }
  .sfv-mode {
    width: 44px;
    height: 44px;
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    background: color-mix(in srgb, var(--st-surface) 90%, transparent);
    color: var(--st-text-2);
    font: 600 12px var(--st-sans);
    cursor: pointer;
  }
  .sfv-mode:hover {
    background: var(--st-surface-3);
    color: var(--st-text);
  }
  .sfv-mark {
    position: absolute;
    top: 10px;
    left: 10px;
    font: 600 12px var(--st-sans);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--st-text-2);
    pointer-events: none;
  }
  .sfv-wrap :global(.status-item), .sfv-wrap :global(.status-value) { font-size: 12px; }
  .sfv-hidden { display: none !important; }
  .sfv-wrap :global(.cam-item) { min-height: 44px; font-size: 12px; }
  .sfv-wrap :global(.cam-group-title),
  .sfv-wrap :global(.cam-two small),
  .sfv-wrap :global(.status-bar),
  .sfv-wrap :global(.status-label) { font-size: 12px; }
  .sfv-wrap :global(.cam-btn), .sfv-wrap :global(.cam-item) { min-width: 44px; min-height: 44px; font-size: 12px; }
  .sfv-wrap :global(.shell-legend), .sfv-wrap :global(.legend-unit-inline) { font-size: 12px; }
  .sfv-status :global(.status-value) {
    font-size: 12px;
    font-family: var(--st-sans);
    font-variant-numeric: tabular-nums;
  }
  .sfv-status :global(.status-label) {
    color: var(--st-text-2);
    font-size: max(12px, 0.75rem);
  }
  .sfv-status :global(.status-value) { font-size: 12px; }
  .sfv-status {
    font-size: 0.75rem;
    flex-wrap: wrap;
    row-gap: 0.2rem;
    border-top: 1px solid var(--st-hair, rgba(143, 163, 179, 0.22));
    color: var(--st-text-2);
  }
  .sfv-editor {
    margin-left: auto;
    background: none;
    border: 1px solid var(--st-hair-strong);
    border-radius: 4px;
    color: var(--st-text-2);
    min-height: 44px;
    font: 12px var(--st-sans);
    padding: 0.1rem 0.5rem;
    cursor: pointer;
  }
  .sfv-editor:disabled {
    cursor: not-allowed;
    opacity: 0.85;
    color: var(--st-text-3);
  }
</style>
