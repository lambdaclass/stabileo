import type { SolverInput3D } from '../../../lib/engine/types-3d';
import shared from '../../../../../engine/tests/benchmarks/turner_1956.json';
import replay from '../../../../../research/benchmarks/turner-1956/results/stabileo_results.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export const precomputed = replay;
export type Mesh = [number, number];
export type Result = { nx: number; ny: number; ux: number[]; uy: number[]; vonMises: number[] };

const beam = shared.beam;
const e = beam.e * 1000;
const inertia = (beam.thickness * beam.depth ** 3) / 12;

/** Plane-stress elasticity solution of the end-loaded cantilever (Timoshenko and Goodier). */
export function exact(x: number, y: number): [number, number] {
  const { length: l, depth: d, nu } = beam;
  const c = beam.load / (6 * e * inertia);
  return [
    -c * y * ((6 * l - 3 * x) * x + (2 + nu) * (y * y - (d * d) / 4)),
    c * (3 * nu * y * y * (l - x) + ((4 + 5 * nu) * d * d * x) / 4 + (3 * l - x) * x * x),
  ];
}

export const exactTip = exact(beam.length, 0)[1];
export const beamTheoryTip = (beam.load * beam.length ** 3) / (3 * e * inertia);

export function grid([nx, ny]: Mesh) {
  const xy: number[] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) xy.push((i * beam.length) / nx, -beam.depth / 2 + (j * beam.depth) / ny);
  const node = (i: number, j: number) => j * (nx + 1) + i;
  const triangles: number[] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) triangles.push(node(i, j), node(i + 1, j), node(i + 1, j + 1), node(i, j), node(i + 1, j + 1), node(i, j + 1));
  return { xy, triangles, tip: node(nx, ny / 2) };
}

function edgeLoads(ny: number): number[] {
  const hy = beam.depth / ny;
  const shear = (y: number) => (beam.load / (2 * inertia)) * ((beam.depth * beam.depth) / 4 - y * y);
  const f = new Array(ny + 1).fill(0);
  for (let j = 0; j < ny; j++) {
    const y0 = -beam.depth / 2 + j * hy;
    for (const s of [-1 / Math.sqrt(3), 1 / Math.sqrt(3)]) {
      const n1 = (1 - s) / 2;
      const w = (shear(y0 + ((s + 1) / 2) * hy) * beam.thickness * hy) / 2;
      f[j] += w * n1;
      f[j + 1] += w * (1 - n1);
    }
  }
  return f;
}

/** The same model as engine/tests/benchmarks/turner_1956.rs. */
export function input([nx, ny]: Mesh): SolverInput3D {
  const { xy, triangles } = grid([nx, ny]);
  const count = xy.length / 2;
  const nodes = new Map(Array.from({ length: count }, (_, k) => [k + 1, { id: k + 1, x: xy[2 * k], y: xy[2 * k + 1], z: 0 }]));
  const supports = new Map(Array.from({ length: count }, (_, k) => {
    const clamped = k % (nx + 1) === 0;
    const [dx, dy] = exact(xy[2 * k], xy[2 * k + 1]);
    return [k + 1, { nodeId: k + 1, rx: clamped, ry: clamped, rz: true, rrx: true, rry: true, rrz: false, ...(clamped ? { dx, dy } : {}) }];
  }));
  const plates = new Map(Array.from({ length: triangles.length / 3 }, (_, k) => [k + 1, { id: k + 1, nodes: [triangles[3 * k] + 1, triangles[3 * k + 1] + 1, triangles[3 * k + 2] + 1] as [number, number, number], materialId: 1, thickness: beam.thickness }]));
  const loads = edgeLoads(ny).map((fy, j) => ({ type: 'nodal' as const, data: { nodeId: j * (nx + 1) + nx + 1, fx: 0, fy, fz: 0, mx: 0, my: 0, mz: 0 } }));
  return {
    nodes, materials: new Map([[1, { id: 1, e: beam.e, nu: beam.nu }]]), sections: new Map(), elements: new Map(),
    supports, plates, loads,
  } as unknown as SolverInput3D;
}

export class SolveFailure extends Error {}

type Wire = { displacements: { nodeId: number; ux: number; uy: number }[]; plateStresses: { elementId: number; vonMises: number }[] };

export async function solve(mesh: Mesh): Promise<Result> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  const r = engine.solve3D(input(mesh)) as unknown as Wire;
  const d = [...r.displacements].sort((a, b) => a.nodeId - b.nodeId);
  const s = [...r.plateStresses].sort((a, b) => a.elementId - b.elementId);
  const result = { nx: mesh[0], ny: mesh[1], ux: d.map((x) => x.ux), uy: d.map((x) => x.uy), vonMises: s.map((x) => x.vonMises) };
  if (result.uy.length !== (mesh[0] + 1) * (mesh[1] + 1) || result.vonMises.length !== 2 * mesh[0] * mesh[1] || ![...result.uy, ...result.vonMises].every(Number.isFinite)) throw new SolveFailure('solve');
  return result;
}

export function tipOf(r: Result): number {
  return r.uy[grid([r.nx, r.ny]).tip];
}

export function editorModel([nx, ny]: Mesh, label: string, loadCase: string) {
  const { xy, triangles } = grid([nx, ny]);
  const count = xy.length / 2;
  const fy = edgeLoads(ny);
  return {
    m: 'pro', nm: label, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: Array.from({ length: count }, (_, k) => [k + 1, xy[2 * k], xy[2 * k + 1], 0]),
    mt: [[1, label, beam.e, beam.nu, 24]],
    sc: [],
    e: [],
    pl: Array.from({ length: triangles.length / 3 }, (_, k) => [k + 1, [triangles[3 * k] + 1, triangles[3 * k + 1] + 1, triangles[3 * k + 2] + 1], 1, beam.thickness]),
    s: Array.from({ length: ny + 1 }, (_, j) => [j + 1, j * (nx + 1) + 1, 'fixed']),
    l: fy.map((f, j) => ({ type: 'nodal3d', data: { id: j + 1, nodeId: j * (nx + 1) + nx + 1, fx: 0, fy: f, fz: 0, mx: 0, my: 0, mz: 0, caseId: 1 } })),
    lc: [{ id: 1, name: loadCase, type: 'live' }],
    ni: [count + 1, 2, 1, 1, ny + 2, ny + 2, 2, 1, triangles.length / 3 + 1],
    _: { autoSolve: true },
  };
}
