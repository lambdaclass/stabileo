/**
 * Stabileo's viewer inside the chat (MCP Apps, io.modelcontextprotocol/ui). It talks to the host
 * over postMessage JSON-RPC: initialize, take the tool's result, follow the host's theme, open the
 * model in the app, ask the assistant about a member, go full screen. It draws what the server's
 * `view.ts` sends: the model, its deformed shape, axial forces and moments per case or
 * combination, mode shapes, and a parametric study's chart.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

interface Scope { key: string; name: string; kind: string; certified: boolean | null; invalid?: string; d: number[][]; n: number[]; m: number[] }
interface Mode { n: number; label: string; value: number; dir?: string; shape: number[][] }
interface ModeSet { kind: 'modal' | 'buckling'; items: Mode[]; loads?: string; verified?: boolean | null }
interface View {
  format: number; model: { id: string; name: string };
  nodes: number[][]; members: number[][]; sections: string[]; supports: Array<[number, string]>;
  loads: { nodal: number[][]; line: number[][] };
  scopes?: Scope[]; active?: string; modes?: ModeSet; link?: string; note?: string;
  sweep?: { param: string; rows: Array<Record<string, unknown>> };
}

const WORDS = {
  en: { metrics: { vertical_mm: 'Vertical deflection [mm]', largest_displacement_mm: 'Largest displacement [mm]', max_moment_kNm: 'Largest moment [kN·m]', max_axial_kN: 'Largest axial force [kN]', weight_kg: 'Weight [kg]', freq_z: 'First vertical frequency [Hz]', freq_y: 'First lateral frequency [Hz]', buckling: 'First buckling factor' }, model: 'Model', deformed: 'Deformed', axial: 'Axial N', moment: 'Moment M', loads: 'Loads', scale: 'Scale', open: 'Open in Stabileo', ask: 'Ask about it', full: 'Full screen', waiting: 'Waiting for a result from Stabileo…', certified: 'certified', uncertified: 'not certified', tension: 'tension', compression: 'compression', member: 'Member', node: 'Node', section: 'Section', mode: 'Mode', animate: 'Animate', metric: 'Show', noModel: 'No model in this result.', noEquilibrium: 'not an equilibrium: the iteration did not converge', ids: 'Ids', idsTooMany: 'Too many members to label: click a member to identify it', exaggerated: 'exaggerated ×', under: 'under', bucklesBelowOne: 'λ < 1: it buckles under these loads', weight: 'Weight [kg]', ask_text: (id: number, sec: string, model: string, scope: string) => `Tell me about member ${id} (${sec}) of model ${model} under ${scope}: its forces, what governs it and whether it looks right.` },
  es: { metrics: { vertical_mm: 'Flecha vertical [mm]', largest_displacement_mm: 'Mayor desplazamiento [mm]', max_moment_kNm: 'Mayor momento [kN·m]', max_axial_kN: 'Mayor axil [kN]', weight_kg: 'Peso [kg]', freq_z: 'Primera frecuencia vertical [Hz]', freq_y: 'Primera frecuencia lateral [Hz]', buckling: 'Primer factor de pandeo' }, model: 'Modelo', deformed: 'Deformada', axial: 'Axil N', moment: 'Momento M', loads: 'Cargas', scale: 'Escala', open: 'Abrir en Stabileo', ask: 'Preguntar', full: 'Pantalla completa', waiting: 'Esperando un resultado de Stabileo…', certified: 'certificado', uncertified: 'sin certificar', tension: 'tracción', compression: 'compresión', member: 'Barra', node: 'Nudo', section: 'Sección', mode: 'Modo', animate: 'Animar', metric: 'Mostrar', noModel: 'Este resultado no trae un modelo.', noEquilibrium: 'sin equilibrio: la iteración no convergió', ids: 'Ids', idsTooMany: 'Demasiadas barras para rotular: hacé clic en una para identificarla', exaggerated: 'exagerada ×', under: 'con', bucklesBelowOne: 'λ < 1: pandea con estas cargas', weight: 'Peso [kg]', ask_text: (id: number, sec: string, model: string, scope: string) => `Contame de la barra ${id} (${sec}) del modelo ${model} con ${scope}: sus esfuerzos, qué la gobierna y si se ve bien.` },
  pt: { metrics: { vertical_mm: 'Flecha vertical [mm]', largest_displacement_mm: 'Maior deslocamento [mm]', max_moment_kNm: 'Maior momento [kN·m]', max_axial_kN: 'Maior axial [kN]', weight_kg: 'Peso [kg]', freq_z: 'Primeira frequência vertical [Hz]', freq_y: 'Primeira frequência lateral [Hz]', buckling: 'Primeiro fator de flambagem' }, model: 'Modelo', deformed: 'Deformada', axial: 'Axial N', moment: 'Momento M', loads: 'Cargas', scale: 'Escala', open: 'Abrir no Stabileo', ask: 'Perguntar', full: 'Tela cheia', waiting: 'Aguardando um resultado do Stabileo…', certified: 'certificado', uncertified: 'não certificado', tension: 'tração', compression: 'compressão', member: 'Barra', node: 'Nó', section: 'Seção', mode: 'Modo', animate: 'Animar', metric: 'Mostrar', noModel: 'Este resultado não traz um modelo.', noEquilibrium: 'sem equilíbrio: a iteração não convergiu', ids: 'Ids', idsTooMany: 'Barras demais para rotular: clique numa para identificá-la', exaggerated: 'exagerada ×', under: 'com', bucklesBelowOne: 'λ < 1: flamba com estas cargas', weight: 'Peso [kg]', ask_text: (id: number, sec: string, model: string, scope: string) => `Fale da barra ${id} (${sec}) do modelo ${model} com ${scope}: seus esforços, o que a governa e se parece certa.` },
};
type Lang = keyof typeof WORDS;
let lang: Lang = (navigator.language || 'en').slice(0, 2) as Lang;
if (!WORDS[lang]) lang = 'en';
const w = () => WORDS[lang];

/* ── Host bridge (JSON-RPC over postMessage) ─────────────────────────── */
const host = window.parent !== window ? window.parent : null;
let rpcId = 0;
const pending = new Map<number, (v: unknown) => void>();
function request(method: string, params: unknown): Promise<any> {
  if (!host) return Promise.resolve(null);
  const id = ++rpcId;
  host.postMessage({ jsonrpc: '2.0', id, method, params }, '*');
  return new Promise((resolve) => { pending.set(id, resolve); setTimeout(() => { if (pending.delete(id)) resolve(null); }, 8000); });
}
function notify(method: string, params: unknown) { host?.postMessage({ jsonrpc: '2.0', method, params }, '*'); }

window.addEventListener('message', (e) => {
  const msg = e.data;
  if (!msg || msg.jsonrpc !== '2.0') return;
  if (msg.id !== undefined && pending.has(msg.id)) { const r = pending.get(msg.id)!; pending.delete(msg.id); r(msg.result ?? null); return; }
  if (msg.method === 'ui/notifications/tool-result') takeResult(msg.params);
  else if (msg.method === 'ui/notifications/host-context-changed') applyContext(msg.params);
  else if (msg.method === 'ui/notifications/tool-cancelled') status.textContent = '—';
  else if (msg.id !== undefined && msg.method === 'ping') host?.postMessage({ jsonrpc: '2.0', id: msg.id, result: {} }, '*');
});

/* ── DOM ─────────────────────────────────────────────────────────────── */
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvasBox = $('scene');
const status = $('status');
const title = $('title');
const scopeSel = $<HTMLSelectElement>('scope');
const modeSel = $<HTMLSelectElement>('modeSel');
const scaleIn = $<HTMLInputElement>('scale');
const info = $('info');
const legend = $('legend');
const chart = $('chart');
const openBtn = $<HTMLButtonElement>('open');
const fullBtn = $<HTMLButtonElement>('full');
const tabs = [...document.querySelectorAll<HTMLButtonElement>('[data-show]')];
const tags = $('tags');
const idsIn = $<HTMLInputElement>('ids');
const MAX_TAGGED = 300;

function labels() {
  const t = w();
  for (const b of tabs) b.textContent = (t as Record<string, any>)[b.dataset.show!] ?? b.dataset.show!;
  openBtn.textContent = t.open;
  fullBtn.title = t.full;
  $('scaleLabel').textContent = t.scale;
  $('animLabel').textContent = t.animate;
  $('idsLabel').textContent = t.ids;
  if (!view) status.textContent = t.waiting;
}

function applyContext(ctx: any) {
  if (!ctx) return;
  if (ctx.locale) { const l = String(ctx.locale).slice(0, 2) as Lang; if (WORDS[l]) lang = l; }
  if (ctx.theme) document.documentElement.dataset.theme = ctx.theme;
  const vars = ctx.styles?.variables as Record<string, string> | undefined;
  if (vars) for (const [k, v] of Object.entries(vars)) if (v) document.documentElement.style.setProperty(k, v);
  const dim = ctx.containerDimensions;
  if (dim && 'height' in dim) document.documentElement.style.height = '100vh';
  if (ctx.displayMode) document.documentElement.dataset.mode = ctx.displayMode;
  labels();
  if (view) render();
}

/* ── Scene ───────────────────────────────────────────────────────────── */
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
canvasBox.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 1e6);
camera.up.set(0, 0, 1);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
scene.add(new THREE.AmbientLight(0xffffff, 1));
const group = new THREE.Group();
scene.add(group);
const lineMat = new LineMaterial({ vertexColors: true, linewidth: 2.2, worldUnits: false });
const ghostMat = new LineMaterial({ color: 0x9aa0a8, linewidth: 1, worldUnits: false, transparent: true, opacity: 0.45 });

let view: View | null = null;
let show: 'model' | 'deformed' | 'axial' | 'moment' | 'loads' = 'model';
let modeIndex = 0;
let animate = false;
let selected: { kind: 'member' | 'node'; id: number } | null = null;
let size = 1;
let nodeIndex = new Map<number, number>();
let positions: THREE.Vector3[] = [];

function resize() {
  const r = canvasBox.getBoundingClientRect();
  const width = Math.max(200, r.width), height = Math.max(200, r.height);
  renderer.setSize(width, height, false);
  renderer.domElement.style.width = `${width}px`;
  renderer.domElement.style.height = `${height}px`;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  lineMat.resolution.set(width, height);
  ghostMat.resolution.set(width, height);
}
new ResizeObserver(() => { resize(); sendSize(); }).observe(document.body);

let lastSize = '';
let ready = !host;
function sendSize() {
  if (!ready) return;
  const h = Math.ceil(document.documentElement.getBoundingClientRect().height), wd = Math.ceil(document.documentElement.getBoundingClientRect().width);
  const k = `${wd}x${h}`;
  if (k === lastSize) return;
  lastSize = k;
  notify('ui/notifications/size-changed', { width: wd, height: h });
}

function frameModel() {
  const box = new THREE.Box3();
  for (const p of positions) box.expandByPoint(p);
  const center = box.getCenter(new THREE.Vector3());
  size = Math.max(box.getSize(new THREE.Vector3()).length(), 1e-3);
  const flat = box.max.y - box.min.y < 1e-6;
  const dir = flat ? new THREE.Vector3(0, -1, 0.15) : new THREE.Vector3(1.1, -1.6, 0.9);
  const radius = size / 2;
  const fov = (camera.fov * Math.PI) / 180;
  const fit = radius / Math.sin(Math.min(fov, fov * camera.aspect) / 2);
  camera.position.copy(center.clone().add(dir.normalize().multiplyScalar(fit * 1.08)));
  camera.near = size / 1000; camera.far = size * 100;
  camera.updateProjectionMatrix();
  controls.target.copy(center);
  controls.update();
}

const scope = (): Scope | undefined => view?.scopes?.find((s) => s.key === scopeSel.value) ?? view?.scopes?.[0];

function colorFor(v: number, max: number, diverging: boolean): THREE.Color {
  const s = Math.min(1, Math.abs(v) / (max || 1));
  if (diverging) return v >= 0 ? new THREE.Color().setRGB(0.55 + 0.4 * s, 0.55 - 0.4 * s, 0.58 - 0.45 * s) : new THREE.Color().setRGB(0.55 - 0.45 * s, 0.58 - 0.3 * s, 0.62 + 0.35 * s);
  return new THREE.Color().setRGB(0.6 + 0.35 * s, 0.6 - 0.25 * s, 0.62 - 0.55 * s);
}

function clear() {
  for (const c of [...group.children]) { group.remove(c); (c as THREE.Mesh).geometry?.dispose?.(); }
}

function displaced(k: number, factor: number, shape?: number[][]): THREE.Vector3 {
  const p = positions[k]!;
  if (shape) { const d = shape[k]; return d ? new THREE.Vector3(p.x + d[0]! * factor, p.y + d[1]! * factor, p.z + d[2]! * factor) : p.clone(); }
  const s = scope();
  if (!s || !factor) return p.clone();
  const d = s.d[k];
  return d ? new THREE.Vector3(p.x + d[0]! * factor, p.y + d[1]! * factor, p.z + d[2]! * factor) : p.clone();
}

function render(t = 0) {
  if (!view) return;
  clear();
  const s = scope();
  const modes = view.modes?.items ?? [];
  const mode = modes[modeIndex];
  const scale = Number(scaleIn.value);
  let factor = 0;
  let shape: number[][] | undefined;
  if (mode) { shape = mode.shape; factor = size * 0.08 * scale * (animate ? Math.sin(t / 380) : 1); }
  else if (s && show === 'deformed') {
    const maxD = Math.max(1e-12, ...s.d.map((d) => Math.hypot(d[0]!, d[1]!, d[2]!)));
    factor = (size * 0.06 * scale) / maxD;
  }
  const seg: number[] = [], col: number[] = [];
  const nmax = s ? Math.max(1e-9, ...s.n.map(Math.abs)) : 1;
  const mmax = s ? Math.max(1e-9, ...s.m.map(Math.abs)) : 1;
  const base = new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue('--member').trim() || '#5b6270');
  const accent = new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#c4471c');
  const deformedOn = !!shape || (show === 'deformed' && !!s);
  const ghost: number[] = [];
  view.members.forEach((m, k) => {
    const a = nodeIndex.get(m[1]!), b = nodeIndex.get(m[2]!);
    if (a === undefined || b === undefined) return;
    const pa = displaced(a, factor, shape), pb = displaced(b, factor, shape);
    seg.push(pa.x, pa.y, pa.z, pb.x, pb.y, pb.z);
    let c = base;
    if (s && show === 'axial' && !shape) c = colorFor(s.n[k] ?? 0, nmax, true);
    else if (s && show === 'moment' && !shape) c = colorFor(s.m[k] ?? 0, mmax, false);
    else if (deformedOn) c = accent;
    if (selected?.kind === 'member' && selected.id === m[0]) c = new THREE.Color('#f5b400');
    col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    if (deformedOn) { const o = positions[a]!, q = positions[b]!; ghost.push(o.x, o.y, o.z, q.x, q.y, q.z); }
  });
  if (ghost.length) { const g = new LineSegmentsGeometry(); g.setPositions(ghost); group.add(new LineSegments2(g, ghostMat)); }
  if (seg.length) { const g = new LineSegmentsGeometry(); g.setPositions(seg); g.setColors(col); group.add(new LineSegments2(g, lineMat)); }
  const supportGeo = new THREE.ConeGeometry(size * 0.012, size * 0.024, 4);
  supportGeo.rotateX(Math.PI / 2); supportGeo.translate(0, 0, -size * 0.012);
  const supportMat = new THREE.MeshBasicMaterial({ color: accent });
  for (const [nid] of view.supports) { const k = nodeIndex.get(nid); if (k === undefined) continue; const mesh = new THREE.Mesh(supportGeo, supportMat); mesh.position.copy(positions[k]!); group.add(mesh); }
  if (show === 'loads') drawLoads();
  drawAxes();
  lastFactor = factor;
  legendFor(s, mode, nmax, mmax);
  infoFor();
}

let lastFactor = 0;

/** A small triad at the model's lowest corner, so the reader knows which way X, Y and Z run (Z up). */
function drawAxes() {
  if (!positions.length) return;
  const box = new THREE.Box3();
  for (const p of positions) box.expandByPoint(p);
  const o = box.min.clone().sub(new THREE.Vector3(size * 0.04, size * 0.04, 0));
  const len = size * 0.08;
  for (const [dir, color] of [[new THREE.Vector3(1, 0, 0), 0xd0331f], [new THREE.Vector3(0, 1, 0), 0x2f7d32], [new THREE.Vector3(0, 0, 1), 0x1f6fd0]] as const) {
    group.add(new THREE.ArrowHelper(dir, o, len, color, len * 0.25, len * 0.15));
  }
  axesOrigin = o; axesLength = len;
}
let axesOrigin = new THREE.Vector3();
let axesLength = 0;

/** Ids of members and nodes, and the axes' letters, placed over the drawing on every frame. */
function placeTags() {
  if (!view || view.sweep) { tags.innerHTML = ''; return; }
  const r = renderer.domElement.getBoundingClientRect();
  const at = (p: THREE.Vector3) => { const v = p.clone().project(camera); return v.z > 1 ? null : [(v.x + 1) / 2 * r.width, (1 - v.y) / 2 * r.height] as const; };
  const out: string[] = [];
  const put = (p: THREE.Vector3, text: string, cls: string) => { const q = at(p); if (q) out.push(`<span class="tag ${cls}" style="left:${q[0].toFixed(1)}px;top:${q[1].toFixed(1)}px">${text}</span>`); };
  if (axesLength) for (const [d, l] of [[new THREE.Vector3(1, 0, 0), 'X'], [new THREE.Vector3(0, 1, 0), 'Y'], [new THREE.Vector3(0, 0, 1), 'Z']] as const) put(axesOrigin.clone().add(d.clone().multiplyScalar(axesLength * 1.25)), l, 'axis');
  if (idsIn.checked && view.members.length <= MAX_TAGGED && !view.sweep) {
    const shape = view.modes?.items[modeIndex]?.shape;
    view.members.forEach((m) => {
      const a = nodeIndex.get(m[1]!), b = nodeIndex.get(m[2]!);
      if (a === undefined || b === undefined) return;
      put(displaced(a, lastFactor, shape).add(displaced(b, lastFactor, shape)).multiplyScalar(0.5), String(m[0]), 'member');
    });
    if (view.nodes.length <= MAX_TAGGED) view.nodes.forEach((n, k) => put(displaced(k, lastFactor, shape), `n${n[0]}`, 'node'));
  }
  tags.innerHTML = out.join('');
}

function drawLoads() {
  if (!view) return;
  const s = scope();
  const caseId = s?.kind === 'case' ? Number(s.key.slice(1)) : null;
  const pick = (c: number) => caseId === null || c === caseId;
  const nodal = view.loads.nodal.filter((l) => pick(l[4]!));
  const line = view.loads.line.filter((l) => pick(l[4]!));
  const fmax = Math.max(1e-9, ...nodal.map((l) => Math.hypot(l[1]!, l[2]!, l[3]!)));
  const qmax = Math.max(1e-9, ...line.map((l) => Math.max(Math.abs(l[1]!), Math.abs(l[2]!))));
  const color = new THREE.Color('#2f7d32');
  for (const l of nodal) {
    const k = nodeIndex.get(l[0]!); if (k === undefined) continue;
    const v = new THREE.Vector3(l[1], l[2], l[3]); const len = (v.length() / fmax) * size * 0.08; if (!len) continue;
    const dir = v.clone().normalize();
    group.add(new THREE.ArrowHelper(dir, positions[k]!.clone().sub(dir.clone().multiplyScalar(len)), len, color, len * 0.3, len * 0.18));
  }
  for (const l of line) {
    const m = view.members.find((x) => x[0] === l[0]); if (!m) continue;
    const a = nodeIndex.get(m[1]!), b = nodeIndex.get(m[2]!); if (a === undefined || b === undefined) continue;
    const global = l[3] === 1;
    for (let i = 0; i <= 4; i++) {
      const t = i / 4, q = l[1]! + (l[2]! - l[1]!) * t;
      const len = (Math.abs(q) / qmax) * size * 0.05; if (!len) continue;
      const dir = global ? new THREE.Vector3(0, 0, Math.sign(q)) : new THREE.Vector3(0, 0, Math.sign(q));
      const at = positions[a]!.clone().lerp(positions[b]!, t);
      group.add(new THREE.ArrowHelper(dir, at.clone().sub(dir.clone().multiplyScalar(len)), len, color, len * 0.35, len * 0.2));
    }
  }
}

function legendFor(s: Scope | undefined, mode: Mode | undefined, nmax: number, mmax: number) {
  const t = w();
  if (mode) {
    const set = view!.modes!;
    const verified = set.verified === undefined || set.verified === null ? '' : ` · <span class="${set.verified ? 'ok' : 'warn'}">${set.verified ? t.certified : t.uncertified}</span>`;
    const warn = set.kind === 'buckling' && mode.value < 1 ? ` · <span class="warn">${t.bucklesBelowOne}</span>` : '';
    legend.innerHTML = `<b>${t.mode} ${mode.n}</b> · ${escapeHtml(mode.label)}${mode.dir ? ` · ${escapeHtml(mode.dir)}` : ''}${set.loads ? ` · ${t.under} ${escapeHtml(set.loads)}` : ''}${verified}${warn}`;
    return;
  }
  if (s && show === 'axial') legend.innerHTML = `<span class="swatch" style="background:linear-gradient(90deg,#1f6fd0,#9aa0a8,#d0331f)"></span> −${fmt(nmax)} kN ${t.compression} · ${t.tension} +${fmt(nmax)} kN`;
  else if (s && show === 'moment') legend.innerHTML = `<span class="swatch" style="background:linear-gradient(90deg,#9aa0a8,#f0a020,#d0331f)"></span> 0 … ${fmt(mmax)} kN·m`;
  else if (s && show === 'deformed') { const maxD = Math.max(0, ...s.d.map((d) => Math.hypot(d[0]!, d[1]!, d[2]!))); legend.innerHTML = `max ${fmt(maxD * 1000)} mm · ${t.exaggerated}${fmt(lastFactor)}`; }
  else legend.innerHTML = `${view!.nodes.length} ${t.node.toLowerCase()}s · ${view!.members.length} ${t.member.toLowerCase()}s`;
  if (s?.invalid && show !== 'model') legend.innerHTML += ` · <span class="warn">${t.noEquilibrium}</span>`;
  else if (s && show !== 'model' && s.certified !== null) legend.innerHTML += ` · <span class="${s.certified ? 'ok' : 'warn'}">${s.certified ? t.certified : t.uncertified}</span>`;
}

function escapeHtml(v: string) { return v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!); }
function fmt(v: number) { return Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2); }

function infoFor() {
  if (!view || !selected) { info.hidden = true; return; }
  const t = w();
  const s = scope();
  info.hidden = false;
  if (selected.kind === 'member') {
    const k = view.members.findIndex((m) => m[0] === selected!.id);
    const m = view.members[k]!;
    const sec = view.sections[m[3]!] ?? '';
    info.innerHTML = `<b>${t.member} ${m[0]}</b> · ${escapeHtml(sec)}${s ? `<br>N ${fmt(s.n[k] ?? 0)} kN · |M| ${fmt(s.m[k] ?? 0)} kN·m` : ''}<br><button id="ask">${t.ask}</button>`;
    $('ask').onclick = () => {
      const text = t.ask_text(m[0]!, sec, view!.model.id, s?.name ?? '');
      void request('ui/message', { role: 'user', content: { type: 'text', text } });
    };
  } else {
    const k = nodeIndex.get(selected.id)!;
    const d = s?.d[k];
    info.innerHTML = `<b>${t.node} ${selected.id}</b>${d ? `<br>ux ${fmt(d[0]! * 1000)} · uy ${fmt(d[1]! * 1000)} · uz ${fmt(d[2]! * 1000)} mm` : ''}`;
  }
}

function pick(ev: MouseEvent) {
  if (!view) return;
  const r = renderer.domElement.getBoundingClientRect();
  const mx = ev.clientX - r.left, my = ev.clientY - r.top;
  const toScreen = (p: THREE.Vector3) => { const v = p.clone().project(camera); return [(v.x + 1) / 2 * r.width, (1 - v.y) / 2 * r.height, v.z] as const; };
  let best: { kind: 'member' | 'node'; id: number; d: number } | null = null;
  for (const [id] of view.nodes) {
    const k = nodeIndex.get(id!)!; const [x, y, z] = toScreen(positions[k]!);
    if (z > 1) continue;
    const d = Math.hypot(x - mx, y - my);
    if (d < 7 && (!best || d < best.d)) best = { kind: 'node', id: id!, d };
  }
  if (!best) for (const m of view.members) {
    const a = nodeIndex.get(m[1]!), b = nodeIndex.get(m[2]!); if (a === undefined || b === undefined) continue;
    const [x1, y1] = toScreen(positions[a]!), [x2, y2] = toScreen(positions[b]!);
    const L2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
    const t = L2 ? Math.max(0, Math.min(1, ((mx - x1) * (x2 - x1) + (my - y1) * (y2 - y1)) / L2)) : 0;
    const d = Math.hypot(x1 + t * (x2 - x1) - mx, y1 + t * (y2 - y1) - my);
    if (d < 6 && (!best || d < best.d)) best = { kind: 'member', id: m[0]!, d };
  }
  selected = best ? { kind: best.kind, id: best.id } : null;
  render();
}
let down = { x: 0, y: 0 };
renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
renderer.domElement.addEventListener('pointerup', (e) => { if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) pick(e); });

/* ── Parametric study chart ───────────────────────────────────────────── */
function metricOf(row: Record<string, unknown>, key: string): number | null {
  if (key === 'weight_kg') return typeof row.weight_kg === 'number' ? row.weight_kg : null;
  if (key === 'buckling') return typeof row.first_buckling_factor === 'number' ? row.first_buckling_factor : null;
  if (key.startsWith('freq_')) { const f = (row.first_frequency_hz as Record<string, { frequency_hz: number } | null> | undefined)?.[key.slice(5)]; return f ? f.frequency_hz : null; }
  const r = (row.results as Array<Record<string, number | null>> | undefined)?.[0];
  if (!r) return null;
  const v = key === 'vertical_mm' ? r.vertical_mm : key === 'max_moment_kNm' ? r.max_moment_kNm : key === 'max_axial_kN' ? r.max_axial_kN : r.largest_displacement_mm;
  return typeof v === 'number' ? Math.abs(v) : null;
}

function drawSweep() {
  const sw = view!.sweep!;
  canvasBox.hidden = true;
  chart.hidden = false;
  for (const el of [...tabs, scopeSel, modeSel, $('anim'), $('scale').parentElement!, $('idsBox')]) el.hidden = true;
  openBtn.hidden = true;
  legend.innerHTML = '';
  const keys = ['vertical_mm', 'largest_displacement_mm', 'max_moment_kNm', 'max_axial_kN', 'weight_kg', 'freq_z', 'freq_y', 'buckling'].filter((k) => sw.rows.some((r) => metricOf(r, k) !== null));
  const sel = (document.getElementById('metric') as HTMLSelectElement | null) ?? (() => {
    const s = document.createElement('select'); s.id = 'metric'; $('controls').prepend(s); s.onchange = drawSweep; return s;
  })();
  if (!sel.options.length) for (const k of keys) sel.add(new Option((w().metrics as Record<string, string>)[k] ?? k, k));
  const key = sel.value || keys[0]!;
  const pts = sw.rows.map((r) => [Number(r[sw.param]), metricOf(r, key)] as const).filter((p): p is readonly [number, number] => Number.isFinite(p[0]) && p[1] !== null);
  const W = chart.clientWidth || 600, H = 300, pad = 46;
  if (!pts.length) { chart.innerHTML = '<p>—</p>'; return; }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)], [y0, y1] = [Math.min(0, ...ys), Math.max(...ys)];
  const X = (x: number) => pad + ((x - x0) / Math.max(x1 - x0, 1e-9)) * (W - 2 * pad), Y = (y: number) => H - pad + 10 - ((y - y0) / Math.max(y1 - y0, 1e-9)) * (H - 2 * pad);
  chart.innerHTML = `<svg width="${W}" height="${H}" role="img"><g class="axis"><line x1="${pad}" y1="${H - pad + 10}" x2="${W - pad}" y2="${H - pad + 10}"/><line x1="${pad}" y1="${pad - 10}" x2="${pad}" y2="${H - pad + 10}"/>
    <text x="${W / 2}" y="${H - 6}" text-anchor="middle">${escapeHtml(sw.param)}</text><text x="${pad - 6}" y="${pad - 16}" text-anchor="start">${(w().metrics as Record<string, string>)[key] ?? key}</text>
    ${xs.map((x) => `<text x="${X(x)}" y="${H - pad + 24}" text-anchor="middle">${fmt(x)}</text>`).join('')}
    <text x="${pad - 6}" y="${Y(y1) + 4}" text-anchor="end">${fmt(y1)}</text><text x="${pad - 6}" y="${Y(y0) + 4}" text-anchor="end">${fmt(y0)}</text></g>
    <polyline class="series" points="${pts.map((p) => `${X(p[0])},${Y(p[1])}`).join(' ')}"/>${pts.map((p) => `<circle class="dot" cx="${X(p[0])}" cy="${Y(p[1])}" r="4"><title>${p[0]}: ${fmt(p[1])}</title></circle>`).join('')}</svg>`;
  title.textContent = view!.model.name;
  status.textContent = `${sw.rows.length} × ${sw.param}`;
  sendSize();
}

/* ── Taking a result ──────────────────────────────────────────────────── */
function takeResult(result: any) {
  const v = result?.structuredContent?.view as View | undefined;
  if (!v) { status.textContent = result?.isError ? (result.content?.[0]?.text ?? '') : w().noModel; return; }
  view = v;
  selected = null;
  modeIndex = 0;
  if (v.sweep) { drawSweep(); return; }
  canvasBox.hidden = false; chart.hidden = true;
  document.getElementById('metric')?.remove();
  $('scale').parentElement!.hidden = false;
  $('idsBox').hidden = v.members.length > MAX_TAGGED;
  if (v.members.length > MAX_TAGGED) idsIn.checked = false;
  nodeIndex = new Map(v.nodes.map((n, k) => [n[0]!, k]));
  positions = v.nodes.map((n) => new THREE.Vector3(n[1], n[2], n[3]));
  title.textContent = v.model.name || v.model.id;
  status.textContent = v.note ?? '';
  scopeSel.innerHTML = '';
  for (const s of v.scopes ?? []) scopeSel.add(new Option(`${s.name}${s.invalid ? ' ⚠' : s.certified ? ' ✓' : ''}`, s.key));
  if (v.active) scopeSel.value = v.active;
  scopeSel.hidden = !(v.scopes?.length);
  modeSel.innerHTML = '';
  for (const [k, m] of (v.modes?.items ?? []).entries()) modeSel.add(new Option(`${w().mode} ${m.n}: ${m.label}`, String(k)));
  modeSel.hidden = !(v.modes?.items.length);
  $('anim').hidden = !(v.modes?.items.length);
  for (const b of tabs) b.hidden = !v.scopes?.length && ['deformed', 'axial', 'moment'].includes(b.dataset.show!);
  show = v.modes?.items.length ? 'model' : v.scopes?.length ? 'deformed' : 'model';
  animate = !!v.modes?.items.length;
  ($('animate') as HTMLInputElement).checked = animate;
  for (const b of tabs) b.classList.toggle('on', b.dataset.show === show);
  openBtn.hidden = !v.link;
  resize();
  frameModel();
  render();
  sendSize();
}

for (const b of tabs) b.onclick = () => { show = b.dataset.show as typeof show; for (const x of tabs) x.classList.toggle('on', x === b); render(); };
scopeSel.onchange = () => render();
modeSel.onchange = () => { modeIndex = Number(modeSel.value); render(); };
scaleIn.oninput = () => render();
($('animate') as HTMLInputElement).onchange = (e) => { animate = (e.target as HTMLInputElement).checked; render(); };
openBtn.onclick = () => { if (view?.link) void request('ui/open-link', { url: view.link }).then((r) => { if (r === null && !host) window.open(view!.link, '_blank'); }); };
fullBtn.onclick = () => { void request('ui/request-display-mode', { mode: document.documentElement.dataset.mode === 'fullscreen' ? 'inline' : 'fullscreen' }); };

let frame = 0;
function loop(t: number) {
  controls.update();
  if (animate && view?.modes?.items.length && view.members.length < 6000 && frame++ % 2 === 0) render(t);
  renderer.render(scene, camera);
  placeTags();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
labels();
resize();

void (async () => {
  if (!host) {
    const data = location.hash.startsWith('#view=') ? location.hash.slice(6) : null;
    if (data) takeResult({ structuredContent: { view: JSON.parse(decodeURIComponent(atob(data))) } });
    return;
  }
  const r = await request('ui/initialize', { protocolVersion: '2026-01-26', clientInfo: { name: 'stabileo-viewer', version: '1' }, appCapabilities: { availableDisplayModes: ['inline', 'fullscreen'] } });
  applyContext(r?.hostContext);
  notify('ui/notifications/initialized', {});
  ready = true;
  sendSize();
})();

(window as unknown as { __stabileoViewer: unknown }).__stabileoViewer = { takeResult, canvas: renderer.domElement };

idsIn.onchange = () => {
  if (view && idsIn.checked && view.members.length > MAX_TAGGED) { idsIn.checked = false; status.textContent = w().idsTooMany; }
};
