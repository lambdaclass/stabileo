<script lang="ts">
  import { onMount } from 'svelte';
  import * as THREE from 'three';
  import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
  import type { BuildingElement } from '../../lib/building/building';
  import { boundsOf, prism, triangulate, type Vec3 } from '../../lib/building/solids';
  import { drawnSurface, outlineOf } from '../../lib/building/seams';
  import { toneOf, type Tone } from '../../lib/building/views';
  import { t } from '../../lib/i18n';
  import type { SteelLook } from '../../lib/building/steel/mesh';
  import type { SteelJoint, SteelModel } from '../../lib/building/steel/types';
  import { steelLayer, type SteelLayer } from '../../lib/building/steel/layer';
  import { theme } from '../../lib/store/theme.svelte';

  interface Props {
    elements: readonly BuildingElement[];
    selected: ReadonlySet<string>;
    /** Changes when another building is shown, which is framed anew. */
    frame: string;
    paint?: (uid: string) => string | undefined;
    /** What is seen through, to look at the rest behind it. */
    faint?: (uid: string) => boolean;
    onpick?: (uid: string | null, add: boolean) => void;
    steel?: { model: SteelModel; look: SteelLook; shown: (j: SteelJoint) => boolean } | null;
    onsteel?: (id: string) => void;
    label: string;
  }
  let { elements, selected, frame, paint, faint, onpick, steel = null, onsteel, label }: Props = $props();

  let host = $state<HTMLDivElement>();
  let failed = $state(false);
  let view: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls: OrbitControls; group: THREE.Group; built: THREE.Group } | null = null;
  let layer = $state.raw<SteelLayer | null>(null);
  let ready = $state(0);
  let asked = 0;

  const TONES: Record<Tone, [dark: number, light: number, opacity?: number]> = {
    concrete: [0x9aa7b2, 0x8d98a3], masonry: [0xd8d3ca, 0xe4dfd5], light: [0xe6e6e2, 0xf0efea], steel: [0x5d86b3, 0x4d78a8], finish: [0xb58f6a, 0xc7a27c], room: [0x4a8fd4, 0x4a8fd4, 0.12], seen: [0xaaaaaa, 0xaaaaaa], glass: [0x8ec5e8, 0x9fd0ee, 0.45],
  };
  const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const colour = (c: string): THREE.Color => { const probe = document.createElement('span'); probe.style.color = c; document.body.append(probe); const v = getComputedStyle(probe).color; probe.remove(); const m = /color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/.exec(v); return m ? new THREE.Color(+m[1]!, +m[2]!, +m[3]!) : new THREE.Color(v.replace(/rgba\(([^,]+),([^,]+),([^,]+),.*/, 'rgb($1,$2,$3)')); };

  function draw() { if (asked) return; asked = requestAnimationFrame(() => { asked = 0; if (view) layer?.near(view.camera.position); if (view) view.renderer.render(view.scene, view.camera); }); }

  function geometryOf(e: BuildingElement): { mesh: THREE.BufferGeometry; edges: THREE.BufferGeometry } {
    const pos: number[] = [], line: number[] = [], body = drawnSurface(e.solids);
    const tri = (a: Vec3, b: Vec3, c: Vec3) => pos.push(...a, ...b, ...c);
    const sides = (r: readonly Vec3[], up: (p: Vec3) => Vec3, foot?: number) => r.forEach((a, i) => { const b = r[(i + 1) % r.length]!; if (a[2] === foot && b[2] === foot) return; tri(a, b, up(b)); tri(a, up(b), up(a)); });
    for (const c of body.caps) { const { points, triangles } = triangulate(prism(c.polygon, c.z, c.z + 1)); for (const [i, j, k] of triangles as Array<[number, number, number]>) if (c.up) tri(points[i]!, points[j]!, points[k]!); else tri(points[i]!, points[k]!, points[j]!); }
    for (const l of body.layers) for (const p of l.polygons) for (const r of [p.outer, ...p.holes]) sides(r.map((q): Vec3 => [q[0], q[1], l.z0]), (q) => [q[0], q[1], l.z1]);
    for (const s of body.sweeps) {
      const { points, triangles } = triangulate(s), up = (p: Vec3): Vec3 => [p[0] + s.extrude[0], p[1] + s.extrude[1], p[2] + s.extrude[2]];
      for (const [i, j, k] of triangles as Array<[number, number, number]>) { tri(points[i]!, points[k]!, points[j]!); tri(up(points[i]!), up(points[j]!), up(points[k]!)); }
      for (const r of [s.base, ...s.holes]) sides(r, up, s.foot);
    }
    for (const [a, b] of outlineOf(e.solids)) line.push(...a, ...b);
    const mesh = new THREE.BufferGeometry(), edges = new THREE.BufferGeometry();
    mesh.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    mesh.computeVertexNormals();
    edges.setAttribute('position', new THREE.Float32BufferAttribute(line, 3));
    return { mesh, edges };
  }

  const dispose = (o: THREE.Object3D) => o.traverse((x) => { const m = x as THREE.Mesh; m.geometry?.dispose(); (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []).forEach((k) => k.dispose()); });

  /** Brings the eye to a place, from the side it was looking from. */
  export function look(at: Vec3, radius: number, side?: Vec3): void {
    if (!view) return;
    const to = new THREE.Vector3(...at), from = (side ? new THREE.Vector3(...side) : view.camera.position.clone().sub(view.controls.target)).normalize(), far = radius / Math.tan((view.camera.fov * Math.PI) / 360);
    view.controls.target.copy(to); view.camera.position.copy(to).add(from.multiplyScalar(far)); view.camera.near = Math.max(0.01, far / 200); view.camera.far = Math.max(500, far * 50); view.camera.updateProjectionMatrix(); view.controls.update(); draw();
  }

  export function fit(): void {
    if (!view) return;
    const solid = boundsOf(elements.flatMap((e) => e.solids)), box = new THREE.Box3();
    if (solid) box.set(new THREE.Vector3(...solid.min), new THREE.Vector3(...solid.max));
    if (layer) box.union(new THREE.Box3().setFromObject(layer.body));
    const b = !box.isEmpty() ? { min: box.min.toArray() as Vec3, max: box.max.toArray() as Vec3 } : { min: [0, 0, 0] as Vec3, max: [10, 8, 3] as Vec3 };
    const lo = new THREE.Vector3(...b.min), hi = new THREE.Vector3(...b.max), c = lo.clone().add(hi).multiplyScalar(0.5);
    const back = new THREE.Vector3(-0.62, -0.78, 0.55).normalize(), right = new THREE.Vector3(0, 0, 1).cross(back).normalize(), up = back.clone().cross(right);
    const v = Math.tan((view.camera.fov * Math.PI) / 360), h = v * view.camera.aspect;
    const corners = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(i & 1 ? hi.x : lo.x, i & 2 ? hi.y : lo.y, i & 4 ? hi.z : lo.z));
    let far = 2;
    for (let turn = 0; turn < 6; turn++) {
      far = 2;
      for (const q of corners) { const p = q.clone().sub(c); far = Math.max(far, p.dot(back) + 1.08 * Math.max(Math.abs(p.dot(right)) / h, Math.abs(p.dot(up)) / v)); }
      const middle = (way: THREE.Vector3) => { const on = corners.map((q) => { const p = q.clone().sub(c); return p.dot(way) / (far - p.dot(back)); }); return ((Math.min(...on) + Math.max(...on)) / 2) * far; };
      c.addScaledVector(right, middle(right)).addScaledVector(up, middle(up));
    }
    view.camera.position.copy(c).add(back.multiplyScalar(far));
    view.camera.near = far / 200; view.camera.far = far * 20; view.camera.updateProjectionMatrix();
    view.controls.target.copy(c); view.controls.update();
    draw();
  }

  onMount(() => {
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' }); } catch { failed = true; return; }
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    host!.append(renderer.domElement);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.1, 1000), group = new THREE.Group(), built = new THREE.Group();
    camera.up.set(0, 0, 1);
    const sun = new THREE.DirectionalLight(0xffffff, 1.9), fill = new THREE.DirectionalLight(0xffffff, 0.5);
    sun.position.set(-3, -5, 8); fill.position.set(5, 4, 2);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.5), sun, fill, group, built);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.addEventListener('change', draw);
    view = { renderer, scene, camera, controls, group, built };
    const resize = () => { const r = host!.getBoundingClientRect(); if (!r.width || !r.height) return; renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix(); draw(); };
    const seen = new ResizeObserver(resize); seen.observe(host!); resize();
    let at: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => { at = { x: e.clientX, y: e.clientY }; };
    const up = (e: PointerEvent) => {
      if (!at || Math.hypot(e.clientX - at.x, e.clientY - at.y) > 5) return;
      const r = renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hit = ray.intersectObjects([...group.children, ...(layer ? [layer.body] : [])], false).find((h) => h.object.userData.uid || h.object === layer?.body);
      if (hit && hit.object === layer?.body) { onsteel?.(layer.ownerOf(hit.faceIndex ?? 0) ?? ''); return; }
      if (steel) onsteel?.('');
      onpick?.((hit?.object.userData.uid as string | undefined) ?? null, e.shiftKey || e.metaKey || e.ctrlKey);
    };
    renderer.domElement.addEventListener('pointerdown', down); renderer.domElement.addEventListener('pointerup', up);
    renderer.domElement.addEventListener('touchend', (e) => e.preventDefault(), { passive: false });
    if (import.meta.env.DEV) (window as unknown as { __space: unknown }).__space = { look };
    ready++;
    return () => { seen.disconnect(); cancelAnimationFrame(asked); controls.dispose(); dispose(scene); renderer.dispose(); renderer.forceContextLoss(); view = null; };
  });

  let drawnOf: SteelModel | null = null, drawnShown: unknown = null, drawnTheme = '';
  $effect(() => {
    void ready;
    if (!view) return;
    const mode = theme.current;
    if (steel && steel.model === drawnOf && steel.shown === drawnShown && mode === drawnTheme && layer) { layer.tint(steel.look); draw(); return; }
    dispose(view.built); view.built.clear();
    drawnOf = steel?.model ?? null; drawnShown = steel?.shown; drawnTheme = mode;
    layer = steel ? steelLayer(steel.model, steel.look, steel.shown, mode === 'light') : null;
    if (layer) view.built.add(layer.group);
    draw();
  });

  let framed = '';
  $effect(() => {
    void ready;
    if (!view) return;
    const light = theme.current === 'light';
    view.scene.background = colour(css('--st-bg') || '#0c1620');
    dispose(view.group); view.group.clear();
    const chosen = colour(css('--st-selected') || '#e5482a');
    for (const e of elements) {
      if (!e.solids.length) continue;
      const tone = TONES[toneOf(e)], stated = paint?.(e.uid), on = selected.has(e.uid), g = geometryOf(e), through = !on && !!faint?.(e.uid), opacity = through ? 0.1 : stated || on ? 1 : tone[2] ?? 1;
      const material = new THREE.MeshStandardMaterial({ color: on ? chosen : stated ? colour(stated) : tone[light ? 1 : 0], roughness: 0.85, metalness: 0, side: THREE.DoubleSide, transparent: opacity < 1, opacity, depthWrite: !through, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      const mesh = new THREE.Mesh(g.mesh, material);
      if (!through) mesh.userData.uid = e.uid;
      const edges = new THREE.LineSegments(g.edges, new THREE.LineBasicMaterial({ color: light ? 0x33424e : 0x0c1620, transparent: true, opacity: through || e.kind === 'run' ? 0.12 : 0.45 }));
      edges.raycast = () => {};
      view.group.add(mesh, edges);
    }
    void layer;
    if (framed !== frame) { framed = frame; fit(); }
    draw();
  });
</script>

<div class="space" bind:this={host} role="application" aria-label={label} data-testid="building-space" data-steel={steel ? steel.model.bars.size : 0} data-solids={elements.reduce((n, e) => n + e.solids.length, 0)}>
  {#if failed}<p>{t('bim.noWebgl')}</p>{/if}
  <button onclick={fit} aria-label="⤢">⤢</button>
</div>

<style>
  .space { position: relative; flex: 1; min-width: 0; min-height: 0; overflow: hidden; }
  .space :global(canvas) { display: block; width: 100%; height: 100%; touch-action: none; }
  p { padding: 2rem; color: var(--st-text-2); }
  button { position: absolute; right: 10px; top: 10px; width: 32px; height: 32px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: var(--st-surface); color: var(--st-text-2); cursor: pointer; }
  button:hover { background: var(--st-surface-3); color: var(--st-text); }
</style>
