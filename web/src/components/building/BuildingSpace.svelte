<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import * as THREE from 'three';
  import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
  import type { BuildingElement } from '../../lib/building/building';
  import { boundsOf, type Bounds, type Vec3 } from '../../lib/building/solids';
  import { figure, saySize } from '../../lib/building/format';
  import { Cutter } from '../../lib/building/space/caps';
  import { inside, kept, spanOf, wayOf } from '../../lib/building/space/cut';
  import { closedSoup, soupOf } from '../../lib/building/space/geometry';
  import { faceEdges, measured, snapped, type Mark } from '../../lib/building/space/measure';
  import { RayIndex, type Hit } from '../../lib/building/space/ray';
  import type { SpaceTools } from '../../lib/building/space/tools.svelte';
  import { EYE, lookOf, storey, turnedBy, walked, type Steps } from '../../lib/building/space/walk';
  import { unitQ } from '../../lib/store/display-units.svelte';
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
    /** Cutting, measuring and walking, where the screen has them. */
    tools?: SpaceTools;
    levels?: readonly number[];
    label: string;
  }
  let { elements, selected, frame, paint, faint, onpick, steel = null, onsteel, tools, levels = [], label }: Props = $props();

  let host = $state<HTMLDivElement>();
  let failed = $state(false);
  let view: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls: OrbitControls; group: THREE.Group; built: THREE.Group; cutter: Cutter } | null = null;
  let layer = $state.raw<SteelLayer | null>(null);
  let ready = $state(0);
  let asked = 0;

  const TONES: Record<Tone, [dark: number, light: number, opacity?: number]> = {
    concrete: [0x9aa7b2, 0x8d98a3], masonry: [0xd8d3ca, 0xe4dfd5], light: [0xe6e6e2, 0xf0efea], steel: [0x5d86b3, 0x4d78a8], finish: [0xb58f6a, 0xc7a27c], room: [0x4a8fd4, 0x4a8fd4, 0.12], seen: [0xaaaaaa, 0xaaaaaa], glass: [0x8ec5e8, 0x9fd0ee, 0.45],
  };
  const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const colour = (c: string): THREE.Color => { const probe = document.createElement('span'); probe.style.color = c; document.body.append(probe); const v = getComputedStyle(probe).color; probe.remove(); const m = /color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/.exec(v); return m ? new THREE.Color(+m[1]!, +m[2]!, +m[3]!) : new THREE.Color(v.replace(/rgba\(([^,]+),([^,]+),([^,]+),.*/, 'rgb($1,$2,$3)')); };

  function draw() { if (asked) return; asked = requestAnimationFrame(() => { asked = 0; if (!view) return; layer?.near(view.camera.position); view.renderer.render(view.scene, view.camera); if (tools) over(); }); }

  function geometryOf(e: BuildingElement): { mesh: THREE.BufferGeometry; edges: THREE.BufferGeometry } {
    const mesh = new THREE.BufferGeometry(), edges = new THREE.BufferGeometry(), soup = soupOf(e.solids);
    mesh.setAttribute('position', new THREE.BufferAttribute(soup.position, 3));
    mesh.computeVertexNormals();
    edges.setAttribute('position', new THREE.BufferAttribute(soup.lines, 3));
    return { mesh, edges };
  }

  const dispose = (o: THREE.Object3D) => o.traverse((x) => { const m = x as THREE.Mesh; m.geometry?.dispose(); (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []).forEach((k) => k.dispose()); });

  /** Brings the eye to a place, from the side it was looking from. */
  export function look(at: Vec3, radius: number, side?: Vec3): void {
    if (!view) return;
    if (tools?.walker) { tools.walker = null; stand(); }
    const to = new THREE.Vector3(...at), from = (side ? new THREE.Vector3(...side) : view.camera.position.clone().sub(view.controls.target)).normalize(), far = radius / Math.tan((view.camera.fov * Math.PI) / 360);
    view.controls.target.copy(to); view.camera.position.copy(to).add(from.multiplyScalar(far)); view.camera.near = Math.max(0.01, far / 200); view.camera.far = Math.max(500, far * 50); view.camera.updateProjectionMatrix(); view.controls.update(); draw();
  }

  /** What is drawn, from corner to corner. */
  export function extent(): Bounds | null {
    const solid = boundsOf(elements.flatMap((e) => e.solids)), box = new THREE.Box3();
    if (solid) box.set(new THREE.Vector3(...solid.min), new THREE.Vector3(...solid.max));
    if (layer) box.union(new THREE.Box3().setFromObject(layer.body));
    return box.isEmpty() ? null : { min: box.min.toArray() as Vec3, max: box.max.toArray() as Vec3 };
  }
  export const eye = (): Vec3 => (view ? (view.camera.position.toArray() as Vec3) : [-1, -1, 1]);

  export function fit(): void {
    if (!view) return;
    if (tools?.walker) { tools.walker = null; stand(); }
    const b = extent() ?? { min: [0, 0, 0] as Vec3, max: [10, 8, 3] as Vec3 };
    const lo = new THREE.Vector3(...b.min), hi = new THREE.Vector3(...b.max), c = lo.clone().add(hi).multiplyScalar(0.5);
    const back = new THREE.Vector3(-0.62, -0.78, 0.55).normalize(), right = new THREE.Vector3(0, 0, 1).cross(back).normalize(), up = back.clone().cross(right);
    const v = Math.tan((view.camera.fov * Math.PI) / 360), h = v * view.camera.aspect;
    const seen = index.corners().filter((q) => kept(cuts, q)).map((q) => new THREE.Vector3(...q)), corners = seen.length ? seen : Array.from({ length: 8 }, (_, i) => new THREE.Vector3(i & 1 ? hi.x : lo.x, i & 2 ? hi.y : lo.y, i & 4 ? hi.z : lo.z));
    let far = 2;
    if (seen.length) new THREE.Box3().setFromPoints(seen).getCenter(c);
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
    try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power', stencil: !!tools }); } catch { failed = true; return; }
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.localClippingEnabled = !!tools;
    host!.prepend(renderer.domElement);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.1, 1000), group = new THREE.Group(), built = new THREE.Group(), cutter = new Cutter();
    camera.up.set(0, 0, 1);
    const sun = new THREE.DirectionalLight(0xffffff, 1.9), fill = new THREE.DirectionalLight(0xffffff, 0.5);
    sun.position.set(-3, -5, 8); fill.position.set(5, 4, 2);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.5), sun, fill, group, built, cutter.group);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.addEventListener('change', draw);
    view = { renderer, scene, camera, controls, group, built, cutter };
    const resize = () => { const r = host!.getBoundingClientRect(); if (!r.width || !r.height) return; renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix(); draw(); };
    const seen = new ResizeObserver(resize); seen.observe(host!); resize();
    const canvas = renderer.domElement;
    let at: { x: number; y: number; px: number; py: number } | null = null, hovering = 0;
    const down = (e: PointerEvent) => { at = { x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY }; if (tools?.walker) canvas.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => {
      if (at && tools?.walker) { const k = 0.0035; tools.walker = turnedBy(tools.walker, (e.clientX - at.px) * k, (e.clientY - at.py) * k); at.px = e.clientX; at.py = e.clientY; stand(); return; }
      if (tools?.mode !== 'measure' || e.pointerType !== 'mouse' || e.buttons || hovering) return;
      const { clientX, clientY } = e;
      hovering = requestAnimationFrame(() => { hovering = 0; const h = tools?.mode === 'measure' ? cast(clientX, clientY) : null; hover = h ? markOf(h, 12) : null; over(); });
    };
    const up = (e: PointerEvent) => {
      const from = at; at = null;
      if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 5) return;
      const hit = cast(e.clientX, e.clientY);
      if (tools && tools.mode !== 'select') { if (hit) use(hit, e.pointerType === 'mouse' ? 12 : 22); return; }
      if (hit?.steel) { onsteel?.(hit.id); return; }
      if (steel) onsteel?.('');
      onpick?.(hit?.id ?? null, e.shiftKey || e.metaKey || e.ctrlKey);
    };
    const leave = () => { hover = null; over(); };
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerleave', leave);
    renderer.domElement.addEventListener('touchend', (e) => e.preventDefault(), { passive: false });
    if (import.meta.env.DEV) (window as unknown as { __space: unknown }).__space = { look, cast, screen };
    ready++;
    return () => { seen.disconnect(); cancelAnimationFrame(asked); cancelAnimationFrame(pacing); cancelAnimationFrame(hovering); controls.dispose(); cutter.clear(); dispose(scene); renderer.dispose(); renderer.forceContextLoss(); view = null; };
  });

  let index = new RayIndex(), made = $state(0);
  const reindex = () => {
    index = new RayIndex();
    if (!view) return;
    for (const o of view.group.children as THREE.Mesh[]) if (o.userData.uid) index.add(o.geometry.getAttribute('position').array, o.userData.uid as string, false);
    layer?.pieces((position, id, from, to) => index.add(position, id, true, from, to));
  };
  const screen = (q: Vec3): [number, number] => { const r = host!.getBoundingClientRect(), v = new THREE.Vector3(...q).project(view!.camera); return [((v.x + 1) / 2) * r.width, ((1 - v.y) / 2) * r.height]; };
  const ahead = (q: Vec3) => !!view && new THREE.Vector3(...q).applyMatrix4(view.camera.matrixWorldInverse).z < -view.camera.near;
  const cuts = $derived(tools?.cuts ?? []);
  function cast(x: number, y: number): Hit | null {
    if (!view) return null;
    const r = view.renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), view.camera);
    return index.cast(ray.ray.origin.toArray() as Vec3, ray.ray.direction.toArray() as Vec3, Infinity, (q) => kept(cuts, q.at));
  }
  function markOf(h: Hit, reach: number): Mark {
    const t = h.triangle * 9, p = h.position, tri = [0, 3, 6].map((k): Vec3 => [p[t + k]!, p[t + k + 1]!, p[t + k + 2]!]) as [Vec3, Vec3, Vec3];
    const bolts = h.steel ? steel?.model.joints.filter((j) => steel.shown(j) && Math.hypot(j.at[0] - h.at[0], j.at[1] - h.at[1], j.at[2] - h.at[2]) < 2).flatMap((j) => j.bolts) ?? [] : [];
    return snapped(h.at, h.n, tri, faceEdges(p, h.from, h.to, h.triangle), bolts, screen, reach);
  }
  function use(h: Hit, reach: number): void {
    if (!tools) return;
    if (tools.mode === 'cut') tools.addCut({ p: h.at, n: [-h.n[0], -h.n[1], -h.n[2]] });
    else if (tools.mode === 'measure') { tools.mark(markOf(h, reach)); hover = null; }
    else if (tools.mode === 'walk' && h.n[2] > 0.5) { const way = tools.walker ?? { turn: Math.atan2(h.at[1] - view!.camera.position.y, h.at[0] - view!.camera.position.x), tilt: 0 }; tools.walker = { ...way, at: h.at }; stand(); }
  }

  let orbit: { position: THREE.Vector3; target: THREE.Vector3; fov: number; near: number } | null = null;
  /** Puts the eye where the one who walks is, or back where it was when there is none. */
  function stand(): void {
    if (!view) return;
    const w = tools?.walker, { camera, controls } = view;
    if (!w) { if (!orbit) return; camera.position.copy(orbit.position); camera.fov = orbit.fov; camera.near = orbit.near; controls.target.copy(orbit.target); controls.enabled = true; orbit = null; camera.updateProjectionMatrix(); controls.update(); draw(); return; }
    if (!orbit) { orbit = { position: camera.position.clone(), target: controls.target.clone(), fov: camera.fov, near: camera.near }; controls.enabled = false; camera.fov = 68; camera.near = 0.05; camera.updateProjectionMatrix(); }
    const l = lookOf(w);
    camera.position.set(w.at[0], w.at[1], w.at[2] + EYE); camera.lookAt(w.at[0] + l[0], w.at[1] + l[1], w.at[2] + EYE + l[2]); draw();
  }
  $effect(() => { void ready; void tools?.walker; stand(); });
  export const climb = (up: boolean): void => { if (tools?.walker) { tools.walker = storey(tools.walker, levels, up); stand(); } };

  const held = new Set<string>();
  let pad = $state.raw<Steps | null>(null), pacing = 0, last = 0;
  const doors = $derived(new Set(elements.filter((e) => e.kind === 'door').map((e) => e.uid)));
  const KEYS: Record<string, [number, number]> = { w: [1, 0], arrowup: [1, 0], s: [-1, 0], arrowdown: [-1, 0], a: [0, -1], d: [0, 1] };
  const around = {
    floor: (q: Vec3, from: number) => index.cast([q[0], q[1], from], [0, 0, -1], 50, (h) => kept(cuts, h.at))?.at[2] ?? null,
    wall: (q: Vec3, way: Vec3, reach: number) => index.cast(q, way, reach, (h) => !doors.has(h.id) && kept(cuts, h.at))?.n ?? null,
  };
  function pace(now: number): void {
    pacing = 0;
    if (!tools?.walker) return;
    const s: Steps = pad ? { ...pad } : { ahead: 0, side: 0, fast: held.has('shift') }, dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    for (const k of held) { const v = KEYS[k]; if (v) { s.ahead += v[0]; s.side += v[1]; } }
    const turn = (held.has('arrowleft') ? -1 : 0) + (held.has('arrowright') ? 1 : 0);
    if (turn) tools.walker = turnedBy(tools.walker, turn * dt * 1.6, 0);
    if (s.ahead || s.side) tools.walker = walked(tools.walker, s, dt, around);
    if (held.size || pad) { stand(); go(); }
  }
  const go = () => { if (!pacing) { if (!last || performance.now() - last > 200) last = performance.now(); pacing = requestAnimationFrame(pace); } };
  function key(e: KeyboardEvent, on: boolean): void {
    if (!tools?.walker || e.metaKey || e.ctrlKey || (e.target as HTMLElement).closest?.('input, select, textarea')) return;
    const k = e.key.toLowerCase();
    if (on && (k === 'q' || k === 'e' || k === 'pageup' || k === 'pagedown')) { climb(k === 'e' || k === 'pageup'); e.preventDefault(); return; }
    if (!(k in KEYS) && k !== 'shift' && k !== 'arrowleft' && k !== 'arrowright') return;
    if (on) held.add(k); else held.delete(k);
    if (k !== 'shift') e.preventDefault();
    if (on) go();
  }
  function steer(e: PointerEvent): void {
    const el = e.currentTarget as HTMLElement, r = el.getBoundingClientRect();
    if (e.type === 'pointerdown') el.setPointerCapture(e.pointerId); else if (!pad) return;
    const x = ((e.clientX - r.left) / r.width) * 2 - 1, y = ((e.clientY - r.top) / r.height) * 2 - 1, far = Math.hypot(x, y);
    pad = far < 0.15 ? { ahead: 0, side: 0, fast: false } : { ahead: -y / Math.max(1, far), side: x / Math.max(1, far), fast: far > 1 };
    go();
  }

  let hover = $state.raw<Mark | null>(null);
  interface Line { a: [number, number]; b: [number, number]; text: string; more: string; on: boolean }
  let marks = $state.raw<{ lines: Line[]; dots: Array<[number, number, string]>; grip: { x: number; y: number; turn: number } | null }>({ lines: [], dots: [], grip: null });
  const say = (v: number) => (v < 1 ? saySize(v) : `${figure(v, 'length', 3)} ${unitQ('length')}`);
  /** What is written over the picture: it follows what it is about. */
  function over(): void {
    if (!tools || !view) return;
    view.camera.updateMatrixWorld();
    const line = (a: Mark, b: Mark, on: boolean): Line[] => { if (!ahead(a.at) || !ahead(b.at)) return []; const m = measured({ a, b }); return [{ a: screen(a.at), b: screen(b.at), text: say(m.d), more: m.apart !== undefined && Math.abs(m.apart - m.d) > 5e-4 ? `⊥ ${say(m.apart)}` : m.level > 5e-4 && m.rise > 5e-4 ? `↔ ${say(m.level)}  ↕ ${say(m.rise)}` : '', on }]; };
    const lines = tools.measures.flatMap((m) => line(m.a, m.b, false)), dots = [tools.from, hover].flatMap((m): Array<[number, number, string]> => (m && ahead(m.at) ? [[...screen(m.at), m.snap]] : []));
    if (tools.from && hover && measured({ a: tools.from, b: hover }).d > 5e-4) lines.push(...line(tools.from, hover, true));
    const c = tools.mode === 'cut' ? tools.cuts.find((q) => q.id === tools.cut) : undefined, box = c ? extent() : null;
    let grip: typeof marks.grip = null;
    if (c && box) {
      const m = box.min.map((v, k) => (v + box.max[k]!) / 2) as Vec3, d = inside(c, m), at: Vec3 = [m[0] - d * c.n[0], m[1] - d * c.n[1], m[2] - d * c.n[2]], w = wayOf(c);
      if (ahead(at)) { const p = screen(at), q = screen([at[0] + w[0] * 0.1, at[1] + w[1] * 0.1, at[2] + w[2] * 0.1]); grip = { x: p[0], y: p[1], turn: Math.atan2(q[1] - p[1], q[0] - p[0]) }; }
    }
    marks = { lines, dots, grip };
  }
  let dragging: { x: number; y: number; at: number; ux: number; uy: number } | null = null;
  function drag(e: PointerEvent): void {
    const el = e.currentTarget as HTMLElement, c = tools?.cuts.find((q) => q.id === tools.cut), box = extent();
    if (!c || !box || !tools) return;
    if (e.type === 'pointerdown') {
      const m = box.min.map((v, k) => (v + box.max[k]!) / 2) as Vec3, w = wayOf(c), p = screen(m), q = screen([m[0] + w[0], m[1] + w[1], m[2] + w[2]]), L2 = Math.max(100, (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2);
      el.setPointerCapture(e.pointerId); dragging = { x: e.clientX, y: e.clientY, at: spanOf(c, box).at, ux: (q[0] - p[0]) / L2, uy: (q[1] - p[1]) / L2 };
    } else if (e.type === 'pointerup' || e.type === 'pointercancel') dragging = null;
    else if (dragging) { const s = spanOf(c, box); tools.moveCut(Math.min(s.to, Math.max(s.from, dragging.at + (e.clientX - dragging.x) * dragging.ux + (e.clientY - dragging.y) * dragging.uy))); }
  }
  $effect(() => { void tools?.measures; void tools?.from; void tools?.mode; void tools?.cut; if (tools?.mode !== 'measure') hover = null; if (tools && view) draw(); });
  $effect(() => {
    void ready; void made;
    const list = cuts;
    if (!view || !tools) return;
    const box = extent(), light = theme.current === 'light', v = view;
    if (!box) { v.cutter.set([], '', () => [], [0, 0, 0], 1); v.cutter.apply(v.group, v.built); draw(); return; }
    const size = Math.hypot(...box.max.map((q, k) => q - box.min[k]!));
    const fillings = () => {
      const solid = elements.filter((e) => e.solids.length && !faint?.(e.uid) && toneOf(e) !== 'room').map((e) => closedSoup(e.solids)), all = new Float32Array(solid.reduce((n, q) => n + q.length, 0));
      solid.reduce((n, q) => (all.set(q, n), n + q.length), 0);
      return [{ position: all, colour: light ? 0x4a5661 : 0xc9d2da }, { position: layer ? (layer.body.geometry.getAttribute('position').array as Float32Array) : new Float32Array(), colour: light ? 0x1d4e80 : 0x9fc9f2 }];
    };
    v.cutter.set(list, `${made}|${light}`, fillings, box.min.map((q, k) => (q + box.max[k]!) / 2) as Vec3, size * 2.2);
    v.cutter.apply(v.group, v.built);
    draw();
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
    untrack(() => { reindex(); made++; });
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
    untrack(() => { reindex(); made++; });
    void layer;
    if (framed !== frame) { framed = frame; untrack(fit); }
    draw();
  });
</script>

<svelte:window onkeydown={(e) => key(e, true)} onkeyup={(e) => key(e, false)} onblur={() => held.clear()} />
<div class="space" bind:this={host} role="application" aria-label={label} data-testid="building-space" data-steel={steel ? steel.model.bars.size : 0} data-cuts={cuts.length} data-eye={tools?.walker ? tools.walker.at.map((v) => v.toFixed(2)).join() : undefined} data-solids={elements.reduce((n, e) => n + e.solids.length, 0)}>
  {#if failed}<p>{t('bim.noWebgl')}</p>{/if}
  <button class="fit" onclick={fit} aria-label={t('bim.space.fit')} title={t('bim.space.fit')}>⤢</button>
  {#if tools}
    <svg class="over" aria-hidden="true">
      {#each marks.lines as l, i (i)}<line x1={l.a[0]} y1={l.a[1]} x2={l.b[0]} y2={l.b[1]} class:on={l.on} /><circle cx={l.a[0]} cy={l.a[1]} r="3" /><circle cx={l.b[0]} cy={l.b[1]} r="3" />{/each}
      {#each marks.dots as [x, y, s], i (i)}{#if s === 'corner'}<rect x={x - 6} y={y - 6} width="12" height="12" />{:else if s === 'bolt'}<circle class="ring" cx={x} cy={y} r="8" /><path d="M{x - 11} {y}h22M{x} {y - 11}v22" />{:else if s === 'middle'}<path d="M{x - 7} {y + 6}h14l-7 -12z" />{:else}<path d="M{x - 6} {y - 6}l12 12M{x + 6} {y - 6}l-12 12" />{/if}{/each}
    </svg>
    {#each marks.lines as l, i (i)}<output class="tag" style:left="{(l.a[0] + l.b[0]) / 2}px" style:top="{(l.a[1] + l.b[1]) / 2}px" data-testid="space-length"><b>{l.text}</b>{#if l.more}<small>{l.more}</small>{/if}</output>{/each}
    {#if marks.grip}<button class="grip" style:left="{marks.grip.x}px" style:top="{marks.grip.y}px" style:--turn="{marks.grip.turn}rad" onpointerdown={drag} onpointermove={drag} onpointerup={drag} onpointercancel={drag} aria-label={t('bim.space.moveCut')} data-testid="cut-grip"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12h20M7 7l-5 5 5 5M17 7l5 5-5 5" /></svg></button>{/if}
    {#if tools.walker}<div class="pad" role="application" aria-label={t('bim.space.step')} onpointerdown={steer} onpointermove={steer} onpointerup={() => (pad = null)} onpointercancel={() => (pad = null)} data-testid="walk-pad"><i style:transform="translate({(pad?.side ?? 0) * 26}px, {-(pad?.ahead ?? 0) * 26}px)"></i></div>{/if}
  {/if}
</div>

<style>
  .space { position: relative; flex: 1; min-width: 0; min-height: 0; overflow: hidden; }
  .space :global(canvas) { display: block; width: 100%; height: 100%; touch-action: none; }
  p { padding: 2rem; color: var(--st-text-2); }
  .fit { position: absolute; right: 10px; top: 10px; width: 32px; height: 32px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: var(--st-surface); color: var(--st-text-2); cursor: pointer; }
  .over { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; fill: none; stroke: var(--st-accent); stroke-width: 2; } .over line { stroke-width: 1.8; } .over line.on { stroke-dasharray: 5 4; } .over circle:not(.ring) { fill: var(--st-accent); stroke: none; }
  .tag { position: absolute; transform: translate(-50%, -50%); padding: 3px 7px; display: flex; flex-direction: column; align-items: center; pointer-events: none; white-space: nowrap; font-size: 0.78rem; font-variant-numeric: tabular-nums; color: var(--st-text); background: var(--st-surface); border: 1px solid var(--st-accent); border-radius: var(--st-radius); } .tag small { color: var(--st-text-2); font-size: 0.68rem; }
  .grip { position: absolute; width: 44px; height: 44px; margin: -22px 0 0 -22px; padding: 8px; border: 2px solid var(--st-surface); border-radius: 50%; background: var(--st-accent-fill); color: var(--st-text-on-accent); cursor: grab; touch-action: none; transform: rotate(var(--turn)); box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35); } .grip svg { display: block; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
  .pad { position: absolute; right: 16px; bottom: 16px; width: 112px; height: 112px; border-radius: 50%; border: 1px solid var(--st-hair-strong); background: color-mix(in srgb, var(--st-surface) 70%, transparent); display: grid; place-items: center; touch-action: none; cursor: pointer; } .pad i { width: 44px; height: 44px; border-radius: 50%; background: var(--st-accent-fill); }
  button:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 2px; }
  .fit:hover { background: var(--st-surface-3); color: var(--st-text); }
</style>
