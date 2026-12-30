import * as THREE from 'three';
import type { Rebar3d, RebarTone } from '../rc-sheets/rebar-3d';
import { plainContext } from '../theme/ink';

export type Host = { scene: THREE.Scene; redraw: () => void };

/** How the bars are told apart: the group a bar is drawn in, its colour, and the planes that cut them all. */
export interface RebarLook { key(b: Rebar3d): string | number; colour(b: Rebar3d): THREE.Color; planes?: THREE.Plane[] | null; radius?: number }

/** Every tone a colour of its own, none near the concrete ghost's (the text colour): a member's main bars, then its stirrups; foundation members in the footings' warm tones. */
export const REBAR_FIXED: Partial<Record<RebarTone, string>> = {
  continuous: '#6fb3d9', column: '#8f9cf5',
  bent: '#b48cf2', side: '#c3cc5a', bottomX: '#4ecdc4', bottomY: '#5b8def', topX: '#e0a03c', topY: '#d9607a',
  vertical: '#4ecdc4', horizontal: '#5b8def', ubar: '#e0a03c', wallTie: '#d9607a', punching: '#c084fc',
  strapMain: '#b8692e', strapStirrup: '#9c8068',
};
const FIXED = REBAR_FIXED;
export const UNVERIFIED_REBAR = '#ff2bd6';
const TOKENS: Partial<Record<RebarTone, [string, string]>> = {
  support: ['--st-danger', '#e0604a'], span: ['--st-ok', '#4fb37a'],
  stirrup: ['--st-text-2', '#9a968e'], tie: ['--st-text-2', '#9a968e'], dowel: ['--st-danger', '#e0604a'],
  footingX: ['--st-accent', '#e8553a'], footingY: ['--st-warn', '#d9a03c'], footingTop: ['--st-ok', '#4fb37a'], footingPunch: ['--st-danger', '#d6455d'], pileBar: ['--st-accent', '#c2703d'], pileHoop: ['--st-warn', '#b9893a'],
};

let probe: CanvasRenderingContext2D | null | undefined;

export function toneColour(tone: RebarTone): THREE.Color {
  const fixed = FIXED[tone];
  if (fixed) return new THREE.Color(fixed);
  const [token, fallback] = TOKENS[tone] ?? ['', '#9a968e'];
  return tokenColour(token, fallback);
}

export function tokenColour(token: string, fallback: string): THREE.Color {
  if (typeof document === 'undefined' || !token) return new THREE.Color(fallback);
  const raw = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  if (probe === undefined) probe = plainContext(document.createElement('canvas'));
  if (!raw || !probe) return new THREE.Color(fallback);
  probe.fillStyle = fallback;
  probe.fillStyle = raw;
  return new THREE.Color(String(probe.fillStyle).startsWith('#') ? probe.fillStyle : fallback);
}

const UP = new THREE.Vector3(0, 1, 0);

export const BY_TONE: RebarLook = { key: (b) => b.tone, colour: (b) => toneColour(b.tone) };

/** One colour per diameter, thinnest first, in an order whose neighbours stay apart for every kind of colour vision; past the sixth, one neutral. */
const DIAMETER_COLOURS = {
  light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#6a4ce2', '#008a17'],
  dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#9887ef', '#0aac23'],
  rest: '#8a97a6',
};
export function diameterColours(diameters: readonly number[], dark: boolean): Map<number, string> {
  const list = dark ? DIAMETER_COLOURS.dark : DIAMETER_COLOURS.light;
  return new Map([...new Set(diameters)].sort((p, q) => p - q).map((d, i) => [d, list[i] ?? DIAMETER_COLOURS.rest]));
}
export function byDiameter(colours: ReadonlyMap<number, string>): RebarLook {
  return { key: (b) => b.dia, colour: (b) => new THREE.Color(colours.get(b.dia) ?? DIAMETER_COLOURS.rest) };
}

export function buildRebarGroup(bars: readonly Rebar3d[], look: RebarLook = BY_TONE): THREE.Group {
  const group = new THREE.Group();
  group.name = 'sheetRebar';
  group.userData.noPick = true;
  const groups = new Map<string | number, Rebar3d[]>();
  const cut = look.planes ? { clippingPlanes: look.planes, side: THREE.DoubleSide } : {};
  for (const b of bars) { const k = b.unverified ? 'unverified' : look.key(b); let l = groups.get(k); if (!l) groups.set(k, (l = [])); l.push(b); }
  const geometry = new THREE.CylinderGeometry(1, 1, 1, 8, 1, false);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), d = new THREE.Vector3();
  for (const [key, list] of groups) {
    const unverified = key === 'unverified';
    const legs = list.reduce((n, b) => n + b.segments.reduce((k, seg) => k + Math.max(0, seg.length - 1), 0), 0);
    if (!legs) continue;
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial(unverified ? { ...cut, color: UNVERIFIED_REBAR, emissive: UNVERIFIED_REBAR, emissiveIntensity: 0.6, roughness: 0.55, metalness: 0 } : { ...cut, color: look.colour(list[0]!), roughness: 0.55, metalness: 0.25 }), legs);
    mesh.userData.unverified = unverified;
    let i = 0;
    for (const b of list) {
      const r = (b.dia / 2000) * (look.radius ?? 1);
      for (const seg of b.segments) for (let k = 1; k < seg.length; k++) {
        const a = seg[k - 1]!, c = seg[k]!;
        d.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
        const len = d.length();
        p.set((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2);
        q.setFromUnitVectors(UP, len > 1e-12 ? d.normalize() : UP);
        s.set(r, len + r, r);
        mesh.setMatrixAt(i++, m.compose(p, q, s));
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.userData.noPick = true;
    mesh.raycast = () => {};
    group.add(mesh);
  }
  return group;
}

function dispose(group: THREE.Object3D): void {
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.geometry) return;
    m.geometry.dispose();
    if ((m as THREE.InstancedMesh).isInstancedMesh) (m as THREE.InstancedMesh).dispose();
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.dispose();
  });
}

export function createSoloLayer<T>(build: (items: readonly T[], host: Host) => THREE.Group) {
  let group: THREE.Group | null = null;
  let shownOn: Host | null = null;
  const takeOut = (): Host | null => {
    const was = shownOn;
    if (group) { group.parent?.remove(group); dispose(group); }
    group = null;
    shownOn = null;
    return was;
  };
  return {
    show(host: Host | null, items: readonly T[]): void {
      const was = takeOut();
      if (!host || !items.length) { (host ?? was)?.redraw(); return; }
      group = build(items, host);
      group.userData.solo = true;
      group.userData.noPick = true;
      host.scene.add(group);
      shownOn = host;
      host.redraw();
    },
    clear(host: Host | null): void {
      const was = takeOut();
      (host ?? was)?.redraw();
    },
  };
}

export const createRebarLayer = (look: () => RebarLook = () => BY_TONE) => createSoloLayer<Rebar3d>((bars) => buildRebarGroup(bars, look()));
