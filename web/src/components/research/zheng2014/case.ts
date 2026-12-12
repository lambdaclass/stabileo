import shared from '../../../../../engine/tests/benchmarks/zheng_2014.json';
import validation from '../../../../../research/benchmarks/zheng-2014/VALIDATION.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export type Kind = 'octet' | 'kelvin';
export const KINDS: Kind[] = ['octet', 'kelvin'];
export const BLOCKS = shared.blocks;
export const RADII = shared.radii;
export const E_MPA = 200000;
type V3 = [number, number, number];
export type Lattice = { nodes: V3[]; struts: [number, number][]; size: number };

const key = (p: V3) => p.map((c) => Math.round(c * 1e6)).join(',');

function build(points: V3[], length: number, size: number): Lattice {
  const index = new Map<string, number>();
  const nodes: V3[] = [];
  for (const p of points) {
    if (p.some((c) => c < -1e-9 || c > size + 1e-9)) continue;
    const k = key(p);
    if (!index.has(k)) { index.set(k, nodes.length); nodes.push(p); }
  }
  const struts: [number, number][] = [];
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    const d = Math.hypot(nodes[i][0] - nodes[j][0], nodes[i][1] - nodes[j][1], nodes[i][2] - nodes[j][2]);
    if (Math.abs(d - length) < 1e-6) struts.push([i, j]);
  }
  return { nodes, struts, size };
}

/** n³ octet cells of side 1: FCC points, struts between nearest neighbours (port of the native test). */
export function octet(n: number): Lattice {
  const pts: V3[] = [];
  for (let i = 0; i <= 2 * n; i++) for (let j = 0; j <= 2 * n; j++) for (let k = 0; k <= 2 * n; k++) if ((i + j + k) % 2 === 0) pts.push([i / 2, j / 2, k / 2]);
  return build(pts, Math.SQRT1_2, n);
}

/** n³ cubic cells filled with Kelvin's truncated octahedra on a BCC packing (port of the native test). */
export function kelvin(n: number): Lattice {
  const perm: V3[] = [];
  for (const a of [-1, 1]) for (const b of [-2, 2]) {
    for (const [x, y, z] of [[0, a, b], [0, b, a], [a, 0, b], [b, 0, a], [a, b, 0], [b, a, 0]]) perm.push([x / 4, y / 4, z / 4]);
  }
  const pts: V3[] = [];
  for (let i = -1; i <= n; i++) for (let j = -1; j <= n; j++) for (let k = -1; k <= n; k++) {
    for (const c of [[i, j, k], [i + 0.5, j + 0.5, k + 0.5]]) for (const v of perm) pts.push([c[0] + v[0], c[1] + v[1], c[2] + v[2]]);
  }
  return build(pts, Math.SQRT2 / 4, n);
}

export const lattice = (kind: Kind, n: number) => (kind === 'octet' ? octet(n) : kelvin(n));

export function relativeDensity(l: Lattice, r: number): number {
  const total = l.struts.reduce((s, [i, j]) => s + Math.hypot(l.nodes[i][0] - l.nodes[j][0], l.nodes[i][1] - l.nodes[j][1], l.nodes[i][2] - l.nodes[j][2]), 0);
  return (Math.PI * r * r * total) / l.size ** 3;
}

function faces(l: Lattice) {
  const bottom = l.nodes.map((_, k) => k).filter((k) => Math.abs(l.nodes[k][2]) < 1e-9);
  const top = l.nodes.map((_, k) => k).filter((k) => Math.abs(l.nodes[k][2] - l.size) < 1e-9);
  const origin = bottom[0];
  const across = bottom.reduce((b, k) => (l.nodes[k][0] > l.nodes[b][0] || (l.nodes[k][0] === l.nodes[b][0] && l.nodes[k][1] < l.nodes[b][1]) ? k : b), bottom[0]);
  return { bottom, top, origin, across };
}

export const STRAIN = 1e-4;

/** The block between plates, as in the native test: frames or pin-jointed bars of radius r. */
export function wire(l: Lattice, r: number, frame: boolean) {
  const { bottom, top, origin, across } = faces(l);
  const i = (Math.PI * r ** 4) / 4;
  const supports: Record<string, unknown> = {};
  let sid = 0;
  for (const k of bottom) supports[++sid] = { nodeId: k + 1, rx: k === origin, ry: k === origin || k === across, rz: true, rrx: false, rry: false, rrz: false };
  for (const k of top) supports[++sid] = { nodeId: k + 1, rx: false, ry: false, rz: true, rrx: false, rry: false, rrz: false, dz: -STRAIN * l.size };
  return {
    nodes: Object.fromEntries(l.nodes.map((p, k) => [k + 1, { id: k + 1, x: p[0], y: p[1], z: p[2] }])),
    materials: { 1: { id: 1, e: E_MPA, nu: 0.3 } },
    sections: { 1: { id: 1, a: Math.PI * r * r, iy: i, iz: i, j: 2 * i } },
    elements: Object.fromEntries(l.struts.map(([p, q], k) => [k + 1, { id: k + 1, type: frame ? 'frame' : 'truss', nodeI: p + 1, nodeJ: q + 1, materialId: 1, sectionId: 1 }])),
    supports, loads: [],
  };
}

export type Solved = { ok: true; modulus: number; axial: number[] } | { ok: false; mechanisms: number };
type Raw = { reactions: { nodeId: number; fz: number }[]; elementForces: { elementId: number; nStart: number }[] };

export async function solve(l: Lattice, r: number, frame: boolean): Promise<Solved> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  const wasm = await import('../../../lib/wasm/dedaliano_engine.js');
  const w = wire(l, r, frame);
  try {
    const raw = wasm.solve_3d(w) as Raw;
    const top = new Set(faces(l).top.map((k) => k + 1));
    const f = raw.reactions.filter((x) => top.has(x.nodeId)).reduce((s, x) => s + x.fz, 0);
    const axial = [...raw.elementForces].sort((a, b) => a.elementId - b.elementId).map((x) => x.nStart);
    const modulus = Math.abs(f) / l.size ** 2 / STRAIN / (E_MPA * 1000);
    if (!Number.isFinite(modulus) || axial.length !== l.struts.length) throw new Error('solve failed');
    return { ok: true, modulus, axial };
  } catch (err) {
    if (frame) throw err;
    const kin = JSON.parse(wasm.analyze_kinematics_3d(JSON.stringify(w))) as { mechanismModes: number };
    if (!(kin.mechanismModes > 0)) throw err;
    return { ok: false, mechanisms: kin.mechanismModes };
  }
}

const AZ = (35 * Math.PI) / 180;
const EL = (22 * Math.PI) / 180;
export function project(p: V3): [number, number] {
  const [x, y, z] = p;
  return [x * Math.cos(AZ) - y * Math.sin(AZ), z * Math.cos(EL) + (x * Math.sin(AZ) + y * Math.cos(AZ)) * Math.sin(EL)];
}

export const sweep = (kind: Kind) => validation.observations.sweep.find((s) => s.lattice === kind)!;
export const prefactorLimit = validation.observations.octetPrefactorLimit;

/** The block in Basic 3D as frames: the bottom held vertically (and against rigid motion by springs), the top loaded down. */
export function editorModel(l: Lattice, r: number, label: string, loadCase: string) {
  const { bottom, top, origin, across } = faces(l);
  const i = (Math.PI * r ** 4) / 4;
  const k = 1e4 * E_MPA * 1000 * Math.PI * r * r;
  const supports = bottom.map((n, s) => (n === origin ? [s + 1, n + 1, 'pinned3d']
    : n === across ? [s + 1, n + 1, 'spring3d', { ky: k, kz: k }]
    : [s + 1, n + 1, 'rollerXY']));
  const load = 1 / top.length;
  return {
    m: '3d', nm: label, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: l.nodes.map((p, n) => [n + 1, p[0], p[1], p[2]]),
    mt: [[1, label, E_MPA, 0.3, 0]],
    sc: [[1, `r = ${r * 1000} mm`, Math.PI * r * r, i, { iy: i, j: 2 * i }]],
    e: l.struts.map(([p, q], n) => [n + 1, 0, p + 1, q + 1, 1, 1]),
    s: supports,
    l: top.map((n, j) => ({ type: 'nodal3d', data: { id: j + 1, nodeId: n + 1, fx: 0, fy: 0, fz: -load, mx: 0, my: 0, mz: 0, caseId: 1 } })),
    lc: [{ id: 1, name: loadCase, type: 'live' }],
    ni: [l.nodes.length + 1, 2, 2, l.struts.length + 1, supports.length + 1, top.length + 1, 2, 1],
    _: { autoSolve: true },
  };
}
