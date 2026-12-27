/**
 * Stabileo's viewer inside the chat (MCP Apps, io.modelcontextprotocol/ui). It talks to the host
 * over postMessage JSON-RPC: initialize, take the tool's result, follow the host's theme, open the
 * model in the app, ask the assistant about a member, go full screen. It shows what the server's
 * `view.ts` sends: the app's own figures of the model and of each result, the model in space with
 * each member's displaced curve, mode shapes, and a parametric study's chart.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

type FigureKey = 'model' | 'reactions' | 'moment' | 'shear' | 'axial' | 'plates' | 'deformed';
type ViewDir = 'front' | 'side' | 'top' | 'iso' | 'screen';
interface Scope { key: string; name: string; kind: string; certified: boolean | null; invalid?: string; figures: Partial<Record<FigureKey, string>>; curves: number[][]; moves?: number[]; maxDisplacementMm: number; view?: ViewDir }
interface Mode { n: number; label: string; value: number; dir?: string; character?: string; figure: string | null; curves: number[][]; moves?: number[]; view?: ViewDir }
interface ModeSet { kind: 'modal' | 'buckling'; items: Mode[]; loads?: string; verified?: boolean | null }
interface View {
  format: number; model: { id: string; name: string }; view: ViewDir;
  nodes: number[][]; members: number[][]; sections: string[]; shells?: number[][]; shellNodes?: number[]; supports: Array<[number, string]>;
  loads: { nodal: number[][]; line: number[][]; point: number[][] };
  figure?: string | null; kinds?: FigureKey[]; scopes?: Scope[]; active?: string; modes?: ModeSet; link?: string; note?: string;
  sweep?: { param: string; rows: Array<Record<string, unknown>> };
}

const METRICS = {
  en: { vertical_mm: 'Vertical deflection [mm]', largest_displacement_mm: 'Largest displacement [mm]', max_moment_kNm: 'Largest moment [kN·m]', max_axial_kN: 'Largest axial force [kN]', weight_kg: 'Weight [kg]', freq_z: 'First vertical frequency [Hz]', freq_y: 'First lateral frequency [Hz]', buckling: 'First buckling factor' },
  es: { vertical_mm: 'Flecha vertical [mm]', largest_displacement_mm: 'Mayor desplazamiento [mm]', max_moment_kNm: 'Mayor momento [kN·m]', max_axial_kN: 'Mayor axil [kN]', weight_kg: 'Peso [kg]', freq_z: 'Primera frecuencia vertical [Hz]', freq_y: 'Primera frecuencia lateral [Hz]', buckling: 'Primer factor de pandeo' },
  pt: { vertical_mm: 'Flecha vertical [mm]', largest_displacement_mm: 'Maior deslocamento [mm]', max_moment_kNm: 'Maior momento [kN·m]', max_axial_kN: 'Maior axial [kN]', weight_kg: 'Peso [kg]', freq_z: 'Primeira frequência vertical [Hz]', freq_y: 'Primeira frequência lateral [Hz]', buckling: 'Primeiro fator de flambagem' },
};
const WORDS = {
  en: { twistNote: 'the members turn about their own axes: a drawing of their axes cannot show it', characters: { flexural: 'bending', torsional: 'torsion', 'flexural-torsional': 'bending and torsion' } as Record<string, string>, plates: 'Plates', model: 'Structure', reactions: 'Reactions', moment: 'M', shear: 'V', axial: 'N', deformed: 'Deformed', space: '3D', figure: 'Figure', loads: 'Loads', deform: 'Deformed', scale: 'Scale', open: 'Open in Stabileo', ask: 'Ask about it', full: 'Full screen', waiting: 'Waiting for a result from Stabileo…', certified: 'certified', uncertified: 'not certified', member: 'Member', node: 'Node', mode: 'Mode', animate: 'Animate', noModel: 'No model in this result.', loading: 'Loading the drawing…', notDrawn: 'The drawing is no longer available: ask for the result again.', noEquilibrium: 'not an equilibrium of the model', ids: 'Numbers', idsTooMany: 'Too many members to number: click one to identify it', under: 'under', bucklesBelowOne: 'λ < 1: it buckles under these loads', maxDisp: 'largest displacement', envNoFigure: 'The envelope has bending moments, shear and axial forces: pick a combination for its reactions and deformed shape.', noFigure: 'This figure was left out to keep the answer small (a large model). The 3D tab shows the result; the figure tool draws it, or open the model in Stabileo.', exaggerated: 'shape exaggerated', ask_text: (id: number, sec: string, model: string, scope: string) => `Tell me about member ${id} (${sec}) of model ${model} under ${scope}: its forces, what governs it and whether it looks right.` },
  es: { twistNote: 'las barras giran sobre su propio eje: el dibujo de los ejes no lo muestra', characters: { flexural: 'flexión', torsional: 'torsión', 'flexural-torsional': 'flexo-torsión' } as Record<string, string>, plates: 'Placas', model: 'Estructura', reactions: 'Reacciones', moment: 'M', shear: 'V', axial: 'N', deformed: 'Deformada', space: '3D', figure: 'Figura', loads: 'Cargas', deform: 'Deformada', scale: 'Escala', open: 'Abrir en Stabileo', ask: 'Preguntar', full: 'Pantalla completa', waiting: 'Esperando un resultado de Stabileo…', certified: 'certificado', uncertified: 'sin certificar', member: 'Barra', node: 'Nudo', mode: 'Modo', animate: 'Animar', noModel: 'Este resultado no trae un modelo.', loading: 'Cargando el dibujo…', notDrawn: 'El dibujo ya no está disponible: volvé a pedir el resultado.', noEquilibrium: 'no es un equilibrio del modelo', ids: 'Números', idsTooMany: 'Demasiadas barras para numerar: hacé clic en una para identificarla', under: 'con', bucklesBelowOne: 'λ < 1: pandea con estas cargas', maxDisp: 'desplazamiento máximo', envNoFigure: 'La envolvente muestra momentos, cortes y axiles: elegí una combinación para ver sus reacciones y su deformada.', noFigure: 'Esta figura quedó afuera para que la respuesta no pese demasiado (modelo grande). La pestaña 3D muestra el resultado; la herramienta figure la dibuja, o abrí el modelo en Stabileo.', exaggerated: 'forma exagerada', ask_text: (id: number, sec: string, model: string, scope: string) => `Contame de la barra ${id} (${sec}) del modelo ${model} con ${scope}: sus esfuerzos, qué la gobierna y si se ve bien.` },
  pt: { twistNote: 'as barras giram em torno do próprio eixo: o desenho dos eixos não o mostra', characters: { flexural: 'flexão', torsional: 'torção', 'flexural-torsional': 'flexo-torção' } as Record<string, string>, plates: 'Placas', model: 'Estrutura', reactions: 'Reações', moment: 'M', shear: 'V', axial: 'N', deformed: 'Deformada', space: '3D', figure: 'Figura', loads: 'Cargas', deform: 'Deformada', scale: 'Escala', open: 'Abrir no Stabileo', ask: 'Perguntar', full: 'Tela cheia', waiting: 'Aguardando um resultado do Stabileo…', certified: 'certificado', uncertified: 'não certificado', member: 'Barra', node: 'Nó', mode: 'Modo', animate: 'Animar', noModel: 'Este resultado não traz um modelo.', loading: 'Carregando o desenho…', notDrawn: 'O desenho não está mais disponível: peça o resultado de novo.', noEquilibrium: 'não é um equilíbrio do modelo', ids: 'Números', idsTooMany: 'Barras demais para numerar: clique numa para identificá-la', under: 'com', bucklesBelowOne: 'λ < 1: flamba com estas cargas', maxDisp: 'deslocamento máximo', envNoFigure: 'A envoltória mostra momentos, cortantes e axiais: escolha uma combinação para ver suas reações e sua deformada.', noFigure: 'Esta figura ficou de fora para a resposta não pesar demais (modelo grande). A aba 3D mostra o resultado; a ferramenta figure a desenha, ou abra o modelo no Stabileo.', exaggerated: 'forma exagerada', ask_text: (id: number, sec: string, model: string, scope: string) => `Fale da barra ${id} (${sec}) do modelo ${model} com ${scope}: seus esforços, o que a governa e se parece certa.` },
};
type Lang = keyof typeof WORDS;
let lang: Lang = (navigator.language || 'en').slice(0, 2) as Lang;
if (!WORDS[lang]) lang = 'en';
const w = () => WORDS[lang];

const host = window.parent !== window ? window.parent : null;
let rpcId = 0;
const pending = new Map<number, (v: unknown) => void>();
function request(method: string, params: unknown, waitMs = 8000): Promise<any> {
  if (!host) return Promise.resolve(null);
  const id = ++rpcId;
  host.postMessage({ jsonrpc: '2.0', id, method, params }, '*');
  return new Promise((resolve) => { pending.set(id, resolve); setTimeout(() => { if (pending.delete(id)) resolve(null); }, waitMs); });
}
function notify(method: string, params: unknown) { host?.postMessage({ jsonrpc: '2.0', method, params }, '*'); }

window.addEventListener('message', (e) => {
  if (e.source !== window.parent) return;
  const msg = e.data;
  if (!msg || msg.jsonrpc !== '2.0') return;
  if (msg.id !== undefined && pending.has(msg.id)) { const r = pending.get(msg.id)!; pending.delete(msg.id); r(msg.result ?? null); return; }
  if (msg.method === 'ui/notifications/tool-result') void takeResult(msg.params);
  else if (msg.id !== undefined && msg.method === 'ui/resource-teardown') host?.postMessage({ jsonrpc: '2.0', id: msg.id, result: {} }, '*');
  else if (msg.method === 'ui/notifications/host-context-changed') applyContext(msg.params);
  else if (msg.method === 'ui/notifications/tool-cancelled') status.textContent = '—';
  else if (msg.id !== undefined && msg.method === 'ping') host?.postMessage({ jsonrpc: '2.0', id: msg.id, result: {} }, '*');
});

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvasBox = $('scene');
const figBox = $('fig');
const status = $('status');
const title = $('title');
const scopeSel = $<HTMLSelectElement>('scope');
const modeSel = $<HTMLSelectElement>('modeSel');
const tabsBox = $('tabs');
const scaleIn = $<HTMLInputElement>('scale');
const loadsIn = $<HTMLInputElement>('loads3d');
const deformIn = $<HTMLInputElement>('deform3d');
const animIn = $<HTMLInputElement>('animate');
const idsIn = $<HTMLInputElement>('ids');
const info = $('info');
const legend = $('legend');
const chart = $('chart');
const openBtn = $<HTMLButtonElement>('open');
const fullBtn = $<HTMLButtonElement>('full');
const tags = $('tags');
const MAX_TAGGED = 300;
const SPACE_CONTROLS = ['sep3d', 'loadsBox', 'deformBox', 'scaleBox', 'idsBox'];

type Tab = FigureKey | 'space' | 'figure';
let view: View | null = null;
let tab: Tab = 'model';
let modeIndex = 0;
let selected: { kind: 'member' | 'node'; id: number } | null = null;

function tabsFor(v: View): Tab[] {
  if (v.modes?.items.length) return ['figure', 'space'];
  if (v.scopes?.length) return [...(['model', 'reactions', 'moment', 'shear', 'axial', 'plates', 'deformed'] as FigureKey[]).filter((k) => !v.kinds || v.kinds.includes(k)), 'space'];
  return ['model', 'space'];
}

function drawTabs() {
  tabsBox.innerHTML = '';
  if (!view || view.sweep) return;
  for (const t of tabsFor(view)) {
    const b = document.createElement('button');
    b.textContent = (w() as Record<string, any>)[t] ?? t;
    b.className = t === tab ? 'on' : '';
    b.dataset.tab = t;
    b.onclick = () => { tab = t; drawTabs(); show(); };
    tabsBox.appendChild(b);
  }
}

function labels() {
  const t = w();
  openBtn.textContent = t.open;
  fullBtn.title = t.full;
  $('scaleLabel').textContent = t.scale;
  $('animLabel').textContent = t.animate;
  $('idsLabel').textContent = t.ids;
  $('loadsLabel').textContent = t.loads;
  $('deformLabel').textContent = t.deform;
  if (!view) status.textContent = t.waiting;
  drawTabs();
}

function applyContext(ctx: any) {
  const room = ctx?.containerDimensions;
  const limit = Number(room?.height ?? room?.maxHeight);
  if (limit > 0) document.documentElement.style.setProperty('--room', `${limit}px`);
  if (!ctx) return;
  if (ctx.locale) { const l = String(ctx.locale).slice(0, 2) as Lang; if (WORDS[l]) lang = l; }
  if (ctx.theme) document.documentElement.dataset.theme = ctx.theme;
  const vars = ctx.styles?.variables as Record<string, string> | undefined;
  if (vars) for (const [k, v] of Object.entries(vars)) if (v) document.documentElement.style.setProperty(k, v);
  if (ctx.displayMode) document.documentElement.dataset.mode = ctx.displayMode;
  labels();
  if (view) show();
}

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.autoClear = false;
canvasBox.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 1e6);
camera.up.set(0, 0, 1);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
scene.add(new THREE.AmbientLight(0xffffff, 0.75));
const sun = new THREE.DirectionalLight(0xffffff, 0.9);
sun.position.set(1, -2, 3);
scene.add(sun);
const group = new THREE.Group();
scene.add(group);
const memberMat = new LineMaterial({ color: 0x5b6270, linewidth: 2.2, worldUnits: false });
const ghostMat = new LineMaterial({ color: 0x9aa0a8, linewidth: 1, worldUnits: false, transparent: true, opacity: 0.55, dashed: false });
const deformMat = new LineMaterial({ color: 0xe5482a, linewidth: 2.6, worldUnits: false });
const pickedMat = new LineMaterial({ color: 0xf5b400, linewidth: 3.2, worldUnits: false });

const axesScene = new THREE.Scene();
const axesCam = new THREE.OrthographicCamera(-1.5, 1.5, 1.5, -1.5, 0.1, 10);
axesCam.up.set(0, 0, 1);
const AXES = [[new THREE.Vector3(1, 0, 0), 0xd0331f, 'X', 'ax-x'], [new THREE.Vector3(0, 1, 0), 0x2f7d32, 'Y', 'ax-y'], [new THREE.Vector3(0, 0, 1), 0x1f6fd0, 'Z', 'ax-z']] as const;
for (const [dir, color] of AXES) axesScene.add(new THREE.ArrowHelper(dir, new THREE.Vector3(), 1, color, 0.3, 0.16));
const GIZMO = 84;

let size = 1;
let nodeIndex = new Map<number, number>();
let positions: THREE.Vector3[] = [];
let width = 300, height = 300;

function resize() {
  const r = canvasBox.getBoundingClientRect();
  width = Math.max(200, r.width); height = Math.max(200, r.height);
  renderer.setSize(width, height, false);
  renderer.domElement.style.width = `${width}px`;
  renderer.domElement.style.height = `${height}px`;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  for (const m of [memberMat, ghostMat, deformMat, pickedMat]) m.resolution.set(width, height);
}
new ResizeObserver(() => { resize(); if (!figBox.hidden) fitFigure(); sendSize(); }).observe(document.body);

let lastSize = '';
let ready = !host;
function sendSize() {
  if (!ready) return;
  const rect = document.documentElement.getBoundingClientRect();
  const k = `${Math.ceil(rect.width)}x${Math.ceil(rect.height)}`;
  if (k === lastSize) return;
  lastSize = k;
  notify('ui/notifications/size-changed', { width: Math.ceil(rect.width), height: Math.ceil(rect.height) });
}

let framedAs: ViewDir | null = null;
function frameModel() {
  const want = mode()?.view ?? scope()?.view ?? view?.view ?? 'iso';
  framedAs = want;
  const box = new THREE.Box3();
  for (const p of positions) box.expandByPoint(p);
  const center = box.getCenter(new THREE.Vector3());
  size = Math.max(box.getSize(new THREE.Vector3()).length(), 1e-3);
  const dir = want === 'front' ? new THREE.Vector3(0, -1, 0.12)
    : want === 'side' ? new THREE.Vector3(1, 0, 0.12)
    : new THREE.Vector3(1.1, -1.6, 0.9);
  const fov = (camera.fov * Math.PI) / 180;
  const fit = (size / 2) / Math.sin(Math.min(fov, fov * camera.aspect) / 2);
  camera.position.copy(center.clone().add(dir.normalize().multiplyScalar(fit * 1.05)));
  camera.near = size / 1000; camera.far = size * 100;
  camera.updateProjectionMatrix();
  controls.target.copy(center);
  controls.update();
}

const scope = (): Scope | undefined => view?.scopes?.find((s) => s.key === scopeSel.value) ?? view?.scopes?.[0];
const mode = (): Mode | undefined => view?.modes?.items[modeIndex];

function clear() {
  for (const c of [...group.children]) { group.remove(c); (c as THREE.Mesh).geometry?.dispose?.(); }
}

function lines(seg: number[], mat: LineMaterial) {
  if (!seg.length) return;
  const g = new LineSegmentsGeometry();
  g.setPositions(seg);
  group.add(new LineSegments2(g, mat));
}

const plateMat = new THREE.MeshLambertMaterial({ color: 0x8fa3b3, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
const plateBentMat = new THREE.MeshLambertMaterial({ color: 0xe5482a, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
const meshMat = new THREE.LineBasicMaterial({ color: 0x8fa3b3, transparent: true, opacity: 0.6 });
const meshBentMat = new THREE.LineBasicMaterial({ color: 0xe5482a, transparent: true, opacity: 0.7 });

function plates(moves: number[] | null, times: number) {
  if (!view?.shells || !view.shellNodes) return;
  const at: number[] = [];
  view.shellNodes.forEach((id, k) => {
    const p = positions[nodeIndex.get(id)!]!;
    at.push(p.x + (moves?.[3 * k] ?? 0) * times, p.y + (moves?.[3 * k + 1] ?? 0) * times, p.z + (moves?.[3 * k + 2] ?? 0) * times);
  });
  const faces: number[] = [], edges: number[] = [];
  for (const s of view.shells) {
    for (let i = 1; i + 1 < s.length; i++) faces.push(s[0]!, s[i]!, s[i + 1]!);
    s.forEach((a, i) => edges.push(a, s[(i + 1) % s.length]!));
  }
  const points = new THREE.Float32BufferAttribute(at, 3);
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', points); skin.setIndex(faces); skin.computeVertexNormals();
  group.add(new THREE.Mesh(skin, moves ? plateBentMat : plateMat));
  const net = new THREE.BufferGeometry();
  net.setAttribute('position', points); net.setIndex(edges);
  group.add(new THREE.LineSegments(net, moves ? meshBentMat : meshMat));
}

function movesNow(): number[] | null {
  if (tab !== 'space') return null;
  const m = mode();
  return (m ? m.moves : deformIn.checked ? scope()?.moves : null) ?? null;
}

function supportMesh(type: string): THREE.Object3D {
  const s = size * 0.018;
  const mat = new THREE.MeshLambertMaterial({ color: 0x8fa3b3 });
  const g = new THREE.Group();
  if (type.startsWith('fixed')) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(s * 2.2, s * 2.2, s * 0.7), mat);
    box.position.z = -s * 0.35;
    g.add(box);
    return g;
  }
  const cone = new THREE.Mesh(new THREE.ConeGeometry(s, s * 1.6, 4), mat);
  cone.rotation.x = Math.PI / 2;
  cone.rotation.y = Math.PI / 4;
  cone.position.z = -s * 0.8;
  g.add(cone);
  if (type.startsWith('roller')) {
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.28, s * 0.28, s * 1.8, 12), mat);
    roll.rotation.z = Math.PI / 2;
    roll.position.z = -s * 1.9;
    g.add(roll);
  }
  return g;
}

function arrow(from: THREE.Vector3, vec: THREE.Vector3, len: number, color: number) {
  if (!(len > 0)) return;
  const dir = vec.clone().normalize();
  group.add(new THREE.ArrowHelper(dir, from.clone().sub(dir.clone().multiplyScalar(len)), len, color, len * 0.3, len * 0.18));
}

function drawLoads(s: Scope | undefined) {
  if (!view) return;
  const caseId = s?.kind === 'case' ? Number(s.key.slice(1)) : null;
  const pick = (c: number) => caseId === null || c === caseId;
  const color = 0xa8741a;
  const nodal = view.loads.nodal.filter((l) => pick(l[4]!));
  const line = view.loads.line.filter((l) => pick(l[9]!));
  const point = view.loads.point.filter((l) => pick(l[5]!));
  const fmax = Math.max(1e-9, ...nodal.map((l) => Math.hypot(l[1]!, l[2]!, l[3]!)), ...point.map((l) => Math.hypot(l[2]!, l[3]!, l[4]!)));
  const qmax = Math.max(1e-9, ...line.map((l) => Math.max(Math.hypot(l[3]!, l[4]!, l[5]!), Math.hypot(l[6]!, l[7]!, l[8]!))));
  for (const l of nodal) {
    const k = nodeIndex.get(l[0]!); if (k === undefined) continue;
    const v = new THREE.Vector3(l[1], l[2], l[3]);
    arrow(positions[k]!, v, (v.length() / fmax) * size * 0.09, color);
  }
  const endsOf = (id: number) => {
    const m = view!.members.find((x) => x[0] === id); if (!m) return null;
    const a = nodeIndex.get(m[1]!), b = nodeIndex.get(m[2]!);
    return a === undefined || b === undefined ? null : [positions[a]!, positions[b]!] as const;
  };
  for (const l of point) {
    const e = endsOf(l[0]!); if (!e) continue;
    const v = new THREE.Vector3(l[2], l[3], l[4]);
    arrow(e[0].clone().lerp(e[1], l[1]!), v, (v.length() / fmax) * size * 0.09, color);
  }
  for (const l of line) {
    const e = endsOf(l[0]!); if (!e) continue;
    const qI = new THREE.Vector3(l[3], l[4], l[5]), qJ = new THREE.Vector3(l[6], l[7], l[8]);
    const n = Math.max(3, Math.round(((l[2]! - l[1]!) * e[0].distanceTo(e[1])) / (size * 0.05)));
    for (let i = 0; i <= n; i++) {
      const t = l[1]! + ((l[2]! - l[1]!) * i) / n;
      const q = qI.clone().lerp(qJ, i / n);
      arrow(e[0].clone().lerp(e[1], t), q, (q.length() / qmax) * size * 0.06, color);
    }
  }
}

function curvesNow(): number[][] | null {
  if (tab !== 'space') return null;
  const m = mode();
  if (m) return m.curves;
  const s = scope();
  return s && deformIn.checked && s.curves.length ? s.curves : null;
}

let factor = 0;
function render(t = 0) {
  if (!view) return;
  clear();
  const curves = curvesNow();
  const moves = movesNow();
  const s = scope();
  const m = mode();
  let peak = 0;
  if (curves) for (const c of curves) for (let i = 0; i < c.length; i += 6) peak = Math.max(peak, Math.hypot(c[i + 3]!, c[i + 4]!, c[i + 5]!));
  if (moves) for (let i = 0; i < moves.length; i += 3) peak = Math.max(peak, Math.hypot(moves[i]!, moves[i + 1]!, moves[i + 2]!));
  factor = (curves || moves) && peak > 0 ? (size * (m ? 0.1 : 0.06) * Number(scaleIn.value)) / peak * (m && animIn.checked ? Math.sin(t / 380) : 1) : 0;
  const base: number[] = [], picked: number[] = [], bent: number[] = [];
  view.members.forEach((mem, k) => {
    const a = nodeIndex.get(mem[1]!), b = nodeIndex.get(mem[2]!);
    if (a === undefined || b === undefined) return;
    const pa = positions[a]!, pb = positions[b]!;
    const seg = selected?.kind === 'member' && selected.id === mem[0] ? picked : base;
    seg.push(pa.x, pa.y, pa.z, pb.x, pb.y, pb.z);
    const c = curves?.[k];
    if (c && c.length >= 12) {
      for (let i = 0; i + 6 < c.length; i += 6) {
        bent.push(c[i]! + c[i + 3]! * factor, c[i + 1]! + c[i + 4]! * factor, c[i + 2]! + c[i + 5]! * factor,
          c[i + 6]! + c[i + 9]! * factor, c[i + 7]! + c[i + 10]! * factor, c[i + 8]! + c[i + 11]! * factor);
      }
    }
  });
  plates(null, 0);
  if (moves) plates(moves, factor);
  lines(base, bent.length ? ghostMat : memberMat);
  lines(picked, pickedMat);
  lines(bent, deformMat);
  for (const [nid, type] of view.supports) {
    const k = nodeIndex.get(nid); if (k === undefined) continue;
    const g = supportMesh(type); g.position.copy(positions[k]!); group.add(g);
  }
  if (loadsIn.checked && !m) drawLoads(s);
  legendFor();
}

function legendFor() {
  const t = w();
  const m = mode();
  if (m && view?.modes) {
    const set = view.modes;
    const verified = set.verified === undefined || set.verified === null ? '' : ` · <span class="${set.verified ? 'ok' : 'warn'}">${set.verified ? t.certified : t.uncertified}</span>`;
    const warn = set.kind === 'buckling' && m.value < 1 ? ` · <span class="warn">${t.bucklesBelowOne}</span>` : '';
    legend.innerHTML = `<b>${t.mode} ${m.n}</b> · ${esc(m.label)}${m.character ? ` · ${t.characters[m.character] ?? m.character}` : ''}${m.dir ? ` · ${esc(m.dir)}` : ''}${set.loads ? ` · ${t.under} ${esc(set.loads)}` : ''}${verified}${warn} · ${m.character === 'torsional' ? t.twistNote : t.exaggerated}`;
    return;
  }
  const s = scope();
  if (!s) { legend.innerHTML = `${view!.nodes.length} ${t.node.toLowerCase()}s · ${view!.members.length} ${t.member.toLowerCase()}s`; return; }
  const cert = s.invalid ? `<span class="warn">${t.noEquilibrium}</span>` : s.certified === null ? '' : `<span class="${s.certified ? 'ok' : 'warn'}">${s.certified ? t.certified : t.uncertified}</span>`;
  const disp = tab === 'deformed' || (tab === 'space' && deformIn.checked) ? `${t.maxDisp} ${fmt(s.maxDisplacementMm)} mm` : '';
  legend.innerHTML = [esc(s.name), disp, cert].filter(Boolean).join(' · ');
}

function esc(v: string) { return v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!); }
function fmt(v: number) { return Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2); }

const unpacked = new Map<string, Promise<string>>();
async function unpack(packed: string): Promise<string> {
  if (!packed.startsWith('z:')) return packed;
  let p = unpacked.get(packed);
  if (!p) {
    const bytes = Uint8Array.from(atob(packed.slice(2)), (c) => c.charCodeAt(0));
    p = new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    unpacked.set(packed, p);
  }
  return p;
}

let shownFigure = 0;
function showFigure(packed: string | null | undefined) {
  figBox.hidden = false; canvasBox.hidden = true; tags.hidden = true; info.hidden = true;
  const ticket = ++shownFigure;
  if (!packed) { figBox.innerHTML = `<p>${w().noFigure}</p>`; return; }
  void unpack(packed).then((svg) => {
    if (ticket !== shownFigure) return;
    figBox.innerHTML = svg.replace(/^<\?xml[^>]*>\s*/, '');
    fitFigure();
    sendSize();
  }, () => { if (ticket === shownFigure) figBox.innerHTML = `<p>${w().noFigure}</p>`; });
}

function fitFigure() {
  const el = figBox.querySelector('svg');
  if (!el) return;
  const natural = Number(el.getAttribute('width')) || 600;
  const naturalH = Number(el.getAttribute('height')) || 400;
  const room = figBox.clientWidth - 16, roomH = figBox.clientHeight - 42;
  const byWidth = Math.min(1.25, room / natural);
  const k = Math.max(Math.min(byWidth, roomH / naturalH), Math.min(byWidth, 0.6));
  el.style.width = `${Math.floor(natural * k)}px`;
}

function show() {
  if (!view || view.sweep) return;
  for (const id of SPACE_CONTROLS) $(id).hidden = tab !== 'space';
  $('anim').hidden = !(tab === 'space' && view.modes?.items.length);
  $('deformBox').hidden = tab !== 'space' || !!view.modes?.items.length || !view.scopes?.length;
  $('loadsBox').hidden = tab !== 'space' || !!view.modes?.items.length;
  $('idsBox').hidden = tab !== 'space' || view.members.length > MAX_TAGGED;
  if (tab === 'space') {
    figBox.hidden = true; canvasBox.hidden = false; tags.hidden = false;
    resize();
    if ((mode()?.view ?? scope()?.view ?? view.view) !== framedAs) frameModel();
    render(); infoFor();
  } else if (tab === 'figure') showFigure(mode()?.figure);
  else if (view.scopes?.length && scope()?.kind === 'envelope' && !['moment', 'shear', 'axial'].includes(tab)) { showFigure(null); figBox.innerHTML = `<p>${w().envNoFigure}</p>`; }
  else if (view.scopes?.length) showFigure(scope()?.figures[tab as FigureKey]);
  else showFigure(view.figure);
  legendFor();
  sendSize();
}

function placeTags() {
  if (!view || view.sweep || tab !== 'space') { tags.innerHTML = ''; return; }
  const r = renderer.domElement.getBoundingClientRect();
  const out: string[] = [];
  const put = (x: number, y: number, text: string, cls: string) => out.push(`<span class="tag ${cls}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px">${text}</span>`);
  const at = (p: THREE.Vector3) => { const v = p.clone().project(camera); return v.z > 1 ? null : [(v.x + 1) / 2 * r.width, (1 - v.y) / 2 * r.height] as const; };
  for (const [dir, , letter, cls] of AXES) {
    const v = dir.clone().multiplyScalar(1.3).project(axesCam);
    put(10 + (v.x + 1) / 2 * GIZMO, r.height - 10 - (v.y + 1) / 2 * GIZMO, letter, `axis ${cls}`);
  }
  if (idsIn.checked && view.members.length <= MAX_TAGGED) {
    view.members.forEach((m) => {
      const a = nodeIndex.get(m[1]!), b = nodeIndex.get(m[2]!);
      if (a === undefined || b === undefined) return;
      const q = at(positions[a]!.clone().add(positions[b]!).multiplyScalar(0.5)); if (q) put(q[0], q[1], String(m[0]), 'member');
    });
    if (view.nodes.length <= MAX_TAGGED) view.nodes.forEach((n, k) => { const q = at(positions[k]!); if (q) put(q[0], q[1], `n${n[0]}`, 'node'); });
  }
  tags.innerHTML = out.join('');
}

function infoFor() {
  if (!view || !selected || tab !== 'space') { info.hidden = true; return; }
  const t = w();
  const s = scope();
  info.hidden = false;
  if (selected.kind === 'member') {
    const m = view.members.find((x) => x[0] === selected!.id)!;
    const sec = view.sections[m[3]!] ?? '';
    info.innerHTML = `<b>${t.member} ${m[0]}</b> · ${esc(sec)}<br><button id="ask">${t.ask}</button>`;
    $('ask').onclick = () => {
      const text = t.ask_text(m[0]!, sec, view!.model.id, s?.name ?? '');
      void request('ui/message', { role: 'user', content: [{ type: 'text', text }] });
    };
  } else info.innerHTML = `<b>${t.node} ${selected.id}</b>`;
}

function pick(ev: MouseEvent) {
  if (!view) return;
  const r = renderer.domElement.getBoundingClientRect();
  const mx = ev.clientX - r.left, my = ev.clientY - r.top;
  const toScreen = (p: THREE.Vector3) => { const v = p.clone().project(camera); return [(v.x + 1) / 2 * r.width, (1 - v.y) / 2 * r.height, v.z] as const; };
  let best: { kind: 'member' | 'node'; id: number; d: number } | null = null;
  for (const [id] of view.nodes) {
    const [x, y, z] = toScreen(positions[nodeIndex.get(id!)!]!);
    if (z > 1) continue;
    const d = Math.hypot(x - mx, y - my);
    if (d < 7 && (!best || d < best.d)) best = { kind: 'node', id: id!, d };
  }
  if (!best) for (const m of view.members) {
    const a = nodeIndex.get(m[1]!), b = nodeIndex.get(m[2]!); if (a === undefined || b === undefined) continue;
    const [x1, y1] = toScreen(positions[a]!), [x2, y2] = toScreen(positions[b]!);
    const L2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
    const u = L2 ? Math.max(0, Math.min(1, ((mx - x1) * (x2 - x1) + (my - y1) * (y2 - y1)) / L2)) : 0;
    const d = Math.hypot(x1 + u * (x2 - x1) - mx, y1 + u * (y2 - y1) - my);
    if (d < 6 && (!best || d < best.d)) best = { kind: 'member', id: m[0]!, d };
  }
  selected = best ? { kind: best.kind, id: best.id } : null;
  render(); infoFor();
}
let down = { x: 0, y: 0 };
renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
renderer.domElement.addEventListener('pointerup', (e) => { if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) pick(e); });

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
  canvasBox.hidden = true; figBox.hidden = true; tags.hidden = true;
  chart.hidden = false;
  for (const el of [scopeSel, modeSel, ...SPACE_CONTROLS.map((id) => $(id)), $('anim')]) el.hidden = true;
  tabsBox.innerHTML = '';
  openBtn.hidden = true;
  legend.innerHTML = '';
  const keys = ['vertical_mm', 'largest_displacement_mm', 'max_moment_kNm', 'max_axial_kN', 'weight_kg', 'freq_z', 'freq_y', 'buckling'].filter((k) => sw.rows.some((r) => metricOf(r, k) !== null));
  const sel = (document.getElementById('metric') as HTMLSelectElement | null) ?? (() => {
    const s = document.createElement('select'); s.id = 'metric'; $('controls').prepend(s); s.onchange = drawSweep; return s;
  })();
  if (!sel.options.length) for (const k of keys) sel.add(new Option((METRICS[lang] as Record<string, string>)[k] ?? k, k));
  const key = sel.value || keys[0]!;
  const pts = sw.rows.map((r) => [Number(r[sw.param]), metricOf(r, key)] as const).filter((p): p is readonly [number, number] => Number.isFinite(p[0]) && p[1] !== null);
  const W = chart.clientWidth || 600, H = 300, pad = 46;
  if (!pts.length) { chart.innerHTML = '<p>—</p>'; return; }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)], [y0, y1] = [Math.min(0, ...ys), Math.max(...ys)];
  const X = (x: number) => pad + ((x - x0) / Math.max(x1 - x0, 1e-9)) * (W - 2 * pad), Y = (y: number) => H - pad + 10 - ((y - y0) / Math.max(y1 - y0, 1e-9)) * (H - 2 * pad);
  chart.innerHTML = `<svg width="${W}" height="${H}" role="img"><g class="axis"><line x1="${pad}" y1="${H - pad + 10}" x2="${W - pad}" y2="${H - pad + 10}"/><line x1="${pad}" y1="${pad - 10}" x2="${pad}" y2="${H - pad + 10}"/>
    <text x="${W / 2}" y="${H - 6}" text-anchor="middle">${esc(sw.param)}</text><text x="${pad - 6}" y="${pad - 16}" text-anchor="start">${(METRICS[lang] as Record<string, string>)[key] ?? key}</text>
    ${xs.map((x) => `<text x="${X(x)}" y="${H - pad + 24}" text-anchor="middle">${fmt(x)}</text>`).join('')}
    <text x="${pad - 6}" y="${Y(y1) + 4}" text-anchor="end">${fmt(y1)}</text><text x="${pad - 6}" y="${Y(y0) + 4}" text-anchor="end">${fmt(y0)}</text></g>
    <polyline class="series" points="${pts.map((p) => `${X(p[0])},${Y(p[1])}`).join(' ')}"/>${pts.map((p) => `<circle class="dot" cx="${X(p[0])}" cy="${Y(p[1])}" r="4"><title>${p[0]}: ${fmt(p[1])}</title></circle>`).join('')}</svg>`;
  title.textContent = view!.model.name;
  status.textContent = `${sw.rows.length} × ${sw.param}`;
  sendSize();
}

function viewIdOf(result: any): string | null {
  if (typeof result?.structuredContent?.view_id === 'string') return result.structuredContent.view_id;
  try { const d = JSON.parse(result?.content?.[0]?.text ?? ''); return typeof d?.view_id === 'string' ? d.view_id : null; } catch { return null; }
}

/** The drawing fetched from the server in parts, for hosts that drop the result's _meta on the way here. */
async function fetchView(id: string): Promise<View | null> {
  let text = '';
  for (let offset: number | undefined = 0; offset !== undefined;) {
    const r: any = await request('tools/call', { name: 'view_data', arguments: { view: id, offset } }, 60_000);
    let part = r?.structuredContent;
    if (!part) { try { part = JSON.parse(r?.content?.[0]?.text ?? ''); } catch { return null; } }
    if (!r || r.isError || typeof part?.data !== 'string') return null;
    text += part.data;
    offset = part.next_offset;
  }
  try { return JSON.parse(text) as View; } catch { return null; }
}

let taking = 0;
async function takeResult(result: any) {
  const ticket = ++taking;
  let v = (result?._meta?.['stabileo/view'] ?? result?.structuredContent?.view) as View | null | undefined;
  const id = v ? null : viewIdOf(result);
  if (id) {
    status.textContent = w().loading;
    v = await fetchView(id);
    if (ticket !== taking) return;
    if (!v) { status.textContent = w().notDrawn; return; }
  }
  if (!v) { status.textContent = result?.isError ? (result.content?.[0]?.text ?? '') : w().noModel; return; }
  unpacked.clear();
  view = v;
  selected = null;
  modeIndex = 0;
  if (v.sweep) { drawSweep(); return; }
  chart.hidden = true;
  document.getElementById('metric')?.remove();
  nodeIndex = new Map(v.nodes.map((n, k) => [n[0]!, k]));
  positions = v.nodes.map((n) => new THREE.Vector3(n[1], n[2], n[3]));
  title.textContent = v.model.name || v.model.id;
  status.textContent = v.note ?? '';
  scopeSel.innerHTML = '';
  for (const s of v.scopes ?? []) scopeSel.add(new Option(`${s.name}${s.invalid ? ' ⚠' : s.certified ? ' ✓' : ''}`, s.key));
  if (v.active) scopeSel.value = v.active;
  scopeSel.hidden = !(v.scopes && v.scopes.length > 1);
  modeSel.innerHTML = '';
  for (const [k, m] of (v.modes?.items ?? []).entries()) modeSel.add(new Option(`${w().mode} ${m.n}: ${m.label}${m.character ? ` · ${w().characters[m.character] ?? m.character}` : ''}`, String(k)));
  modeSel.hidden = !(v.modes?.items.length);
  animIn.checked = !!v.modes?.items.length;
  tab = v.modes?.items.length ? 'figure' : v.scopes?.length ? ((['plates', 'moment', 'axial', 'deformed'] as FigureKey[]).find((k) => (!v.kinds || v.kinds.includes(k)) && v.scopes!.some((s) => s.figures[k])) ?? 'deformed') : 'model';
  openBtn.hidden = !v.link;
  drawTabs();
  resize();
  frameModel();
  show();
}

scopeSel.onchange = () => show();
modeSel.onchange = () => { modeIndex = Number(modeSel.value); show(); };
scaleIn.oninput = () => render();
loadsIn.onchange = () => render();
deformIn.onchange = () => { render(); legendFor(); };
animIn.onchange = () => render();
idsIn.onchange = () => { if (view && idsIn.checked && view.members.length > MAX_TAGGED) { idsIn.checked = false; status.textContent = w().idsTooMany; } };
openBtn.onclick = () => { if (view?.link) void request('ui/open-link', { url: view.link }).then((r) => { if (r === null && !host) window.open(view!.link, '_blank'); }); };
fullBtn.onclick = () => { void request('ui/request-display-mode', { mode: document.documentElement.dataset.mode === 'fullscreen' ? 'inline' : 'fullscreen' }); };

let frame = 0;
function loop(t: number) {
  requestAnimationFrame(loop);
  if (tab !== 'space' || canvasBox.hidden) return;
  controls.update();
  if (animIn.checked && mode() && view && view.members.length < 6000 && frame++ % 2 === 0) render(t);
  renderer.setViewport(0, 0, width, height);
  renderer.setScissorTest(false);
  renderer.clear();
  renderer.render(scene, camera);
  const d = camera.position.clone().sub(controls.target).normalize().multiplyScalar(4);
  axesCam.position.copy(d);
  axesCam.up.copy(camera.up);
  axesCam.lookAt(0, 0, 0);
  renderer.setScissorTest(true);
  renderer.setScissor(10, 10, GIZMO, GIZMO);
  renderer.setViewport(10, 10, GIZMO, GIZMO);
  renderer.clearDepth();
  renderer.render(axesScene, axesCam);
  renderer.setScissorTest(false);
  placeTags();
}
requestAnimationFrame(loop);
labels();
resize();

void (async () => {
  if (!host) {
    const data = location.hash.startsWith('#view=') ? location.hash.slice(6) : null;
    if (data) void takeResult({ structuredContent: { view: JSON.parse(decodeURIComponent(atob(data))) } });
    return;
  }
  const r = await request('ui/initialize', { protocolVersion: '2026-01-26', appInfo: { name: 'stabileo-viewer', version: '3' }, appCapabilities: { availableDisplayModes: ['inline', 'fullscreen'] } });
  applyContext(r?.hostContext);
  notify('ui/notifications/initialized', {});
  ready = true;
  sendSize();
})();

(window as unknown as { __stabileoViewer: unknown }).__stabileoViewer = { takeResult, canvas: renderer.domElement, setTab: (t: Tab) => { tab = t; drawTabs(); show(); } };
