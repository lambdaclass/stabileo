import shared from '../../../../../engine/tests/benchmarks/schek_1974.json';
import validation from '../../../../../research/benchmarks/schek-1974/VALIDATION.json';
import reference from '../../../../../research/benchmarks/schek-1974/reference-results/forms.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export type Problem = 'hypar' | 'membrane' | 'edges';
export const PROBLEMS: Problem[] = ['hypar', 'membrane', 'edges'];
export const CELLS = [8, 12, 16];
export const EDGE_DENSITIES = shared.freeEdges.edgeDensities;
export const MEMBRANE = reference.membraneCentre;
type V3 = [number, number, number];
export type Net = { n: number; fixed: (V3 | null)[]; edges: [number, number, number][]; load: number };

/** Port of the native test's net: the boundary nodes (or only the corners) fixed, q inside, q_edge on the boundary cables. */
export function net(n: number, q: number, qEdge: number, p: number, cornersOnly: boolean, edge: (x: number, y: number) => number): Net {
  const id = (i: number, j: number) => j * (n + 1) + i;
  const fixed: (V3 | null)[] = new Array((n + 1) ** 2).fill(null);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const boundary = i === 0 || j === 0 || i === n || j === n;
    const corner = (i === 0 || i === n) && (j === 0 || j === n);
    if (cornersOnly ? corner : boundary) fixed[id(i, j)] = [i / n, j / n, edge(i / n, j / n)];
  }
  const edges: [number, number, number][] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    if (i < n) edges.push([id(i, j), id(i + 1, j), j === 0 || j === n ? qEdge : q]);
    if (j < n) edges.push([id(i, j), id(i, j + 1), i === 0 || i === n ? qEdge : q]);
  }
  return { n, fixed, edges: edges.filter(([a, b]) => !fixed[a] || !fixed[b]), load: p };
}

export const hyparZ = (x: number, y: number) => shared.hypar.rise * 4 * (x - 0.5) * (y - 0.5);
export const cornerZ = (x: number, y: number) => shared.freeEdges.rise * 4 * (x - 0.5) * (y - 0.5);

export function problemNet(problem: Problem, n: number, qEdge: number): Net {
  if (problem === 'hypar') return net(n, 1, 1, 0, false, hyparZ);
  if (problem === 'membrane') return net(n, 1, 1, shared.membrane.load / (n * n), false, () => 0);
  return net(n, 1, qEdge, 0, true, cornerZ);
}

/** Schek's method as the native test runs it: every node at the origin, cables as zero-length connectors of stiffness q. */
export function wire(net: Net) {
  const supports: Record<string, unknown> = {};
  const loads: unknown[] = [];
  net.fixed.forEach((f, k) => {
    if (f) supports[k + 1] = { nodeId: k + 1, rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true, dx: f[0], dy: f[1], dz: f[2] };
    else {
      supports[k + 1] = { nodeId: k + 1, rx: false, ry: false, rz: false, rrx: true, rry: true, rrz: true };
      if (net.load !== 0) loads.push({ type: 'nodal', data: { nodeId: k + 1, fx: 0, fy: 0, fz: -net.load, mx: 0, my: 0, mz: 0 } });
    }
  });
  return {
    nodes: Object.fromEntries(net.fixed.map((_, k) => [k + 1, { id: k + 1, x: 0, y: 0, z: 0 }])),
    materials: { 1: { id: 1, e: 1, nu: 0.3 } }, sections: {}, elements: {}, supports, loads,
    connectors: Object.fromEntries(net.edges.map(([a, b, q], c) => [c + 1, { id: c + 1, nodeI: a + 1, nodeJ: b + 1, kAxial: q, kShear: q, kShearZ: q }])),
  };
}

type Raw = { displacements: { nodeId: number; ux: number; uy: number; uz: number }[] };

export async function findForm(net: Net): Promise<V3[]> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  const wasm = await import('../../../lib/wasm/dedaliano_engine.js');
  const raw = wasm.solve_3d(wire(net)) as Raw;
  const x: V3[] = net.fixed.map(() => [0, 0, 0]);
  for (const d of raw.displacements) x[d.nodeId - 1] = [d.ux, d.uy, d.uz];
  if (raw.displacements.length !== net.fixed.length || !x.flat().every(Number.isFinite)) throw new Error('form finding failed');
  return x;
}

export const cableForce = (net: Net, x: V3[]) => net.edges.map(([a, b, q]) => q * Math.hypot(x[b][0] - x[a][0], x[b][1] - x[a][1], x[b][2] - x[a][2]));

const AZ = (30 * Math.PI) / 180;
const EL = (28 * Math.PI) / 180;
export function project(p: V3): [number, number] {
  const [x, y, z] = [p[0] - 0.5, p[1] - 0.5, p[2]];
  return [x * Math.cos(AZ) - y * Math.sin(AZ), z * Math.cos(EL) + (x * Math.sin(AZ) + y * Math.cos(AZ)) * Math.sin(EL)];
}

export const bows = validation.observations.freeEdges.bows;
export const sags = validation.observations.membrane;

/** The found form in Basic 3D as a gridshell of 60 × 3 mm steel tubes with rigid joints, the fixed nodes pinned and every free node loaded down. */
export function editorModel(net: Net, x: V3[], label: string, loadCase: string, scaleM = 10) {
  const pinned = net.fixed.map((f, k) => (f ? k : -1)).filter((k) => k >= 0);
  const free = net.fixed.map((f, k) => (f ? -1 : k)).filter((k) => k >= 0);
  const [a, iz] = [Math.PI * (0.03 ** 2 - 0.027 ** 2), (Math.PI * (0.03 ** 4 - 0.027 ** 4)) / 4];
  return {
    m: '3d', nm: label, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: x.map((q, k) => [k + 1, q[0] * scaleM, q[1] * scaleM, q[2] * scaleM]),
    mt: [[1, label, 200000, 0.3, 78.5]],
    sc: [[1, 'CHS 60 × 3', a, iz, { iy: iz, j: 2 * iz }]],
    e: net.edges.map(([u, v], c) => [c + 1, 0, u + 1, v + 1, 1, 1]),
    s: pinned.map((k, i) => [i + 1, k + 1, 'pinned3d']),
    l: free.map((k, i) => ({ type: 'nodal3d', data: { id: i + 1, nodeId: k + 1, fx: 0, fy: 0, fz: -1, mx: 0, my: 0, mz: 0, caseId: 1 } })),
    lc: [{ id: 1, name: loadCase, type: 'live' }],
    ni: [x.length + 1, 2, 2, net.edges.length + 1, pinned.length + 1, free.length + 1, 2, 1],
    _: { autoSolve: true },
  };
}
