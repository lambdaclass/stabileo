import type { SolverInput } from '../../../lib/engine/types';
import shared from '../../../../../engine/tests/benchmarks/hrennikoff_1941.json';
import replay from '../../../../../research/benchmarks/hrennikoff-1941/results/stabileo_results.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export const precomputed = replay;
export type Mesh = [number, number];
export type Result = { nx: number; ny: number; ux: number[]; uy: number[]; axial: number[] };

const beam = shared.beam;
const e = beam.e * 1000;
const inertia = (beam.thickness * beam.depth ** 3) / 12;

export function exact(x: number, y: number): [number, number] {
  const { length: l, depth: d, nu } = beam;
  const c = beam.load / (6 * e * inertia);
  return [
    -c * y * ((6 * l - 3 * x) * x + (2 + nu) * (y * y - (d * d) / 4)),
    c * (3 * nu * y * y * (l - x) + ((4 + 5 * nu) * d * d * x) / 4 + (3 * l - x) * x * x),
  ];
}

export const exactTip = exact(beam.length, 0)[1];

/** Hrennikoff's square framework: nodes, and bars as [i, j, area] (sides 3at/4, halved on the boundary; diagonals 3√2at/8). */
export function framework([nx, ny]: Mesh) {
  const a = beam.length / nx;
  const t = beam.thickness;
  const node = (i: number, j: number) => j * (nx + 1) + i;
  const xy: number[] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) xy.push(i * a, -beam.depth / 2 + j * a);
  const side = 0.75 * a * t;
  const diagonal = ((3 * Math.SQRT2) / 8) * a * t;
  const bars: [number, number, number][] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i < nx; i++) bars.push([node(i, j), node(i + 1, j), j === 0 || j === ny ? side / 2 : side]);
  for (let i = 0; i <= nx; i++) for (let j = 0; j < ny; j++) bars.push([node(i, j), node(i, j + 1), i === 0 || i === nx ? side / 2 : side]);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) bars.push([node(i, j), node(i + 1, j + 1), diagonal], [node(i + 1, j), node(i, j + 1), diagonal]);
  return { xy, bars, a, tip: node(nx, Math.floor(ny / 2)) };
}

function edgeLoads(ny: number, a: number): number[] {
  const shear = (y: number) => (beam.load / (2 * inertia)) * ((beam.depth * beam.depth) / 4 - y * y);
  const f = new Array(ny + 1).fill(0);
  for (let j = 0; j < ny; j++) {
    const y0 = -beam.depth / 2 + j * a;
    for (const s of [-1 / Math.sqrt(3), 1 / Math.sqrt(3)]) {
      const n1 = (1 - s) / 2;
      const w = (shear(y0 + ((s + 1) / 2) * a) * beam.thickness * a) / 2;
      f[j] += w * n1;
      f[j + 1] += w * (1 - n1);
    }
  }
  return f;
}

function sectionsOf(bars: [number, number, number][]) {
  const areas: number[] = [];
  const ids = bars.map(([, , area]) => {
    let k = areas.findIndex((x) => Math.abs(x - area) < 1e-15);
    if (k < 0) k = areas.push(area) - 1;
    return k + 1;
  });
  return { areas, ids };
}

/** The same model as engine/tests/benchmarks/hrennikoff_1941.rs. */
export function input(mesh: Mesh): SolverInput {
  const [nx, ny] = mesh;
  const { xy, bars, a } = framework(mesh);
  const { areas, ids } = sectionsOf(bars);
  const count = xy.length / 2;
  const fy = edgeLoads(ny, a);
  return {
    nodes: new Map(Array.from({ length: count }, (_, k) => [k + 1, { id: k + 1, x: xy[2 * k], z: xy[2 * k + 1] }])),
    materials: new Map([[1, { id: 1, e: beam.e, nu: beam.nu }]]),
    sections: new Map(areas.map((area, k) => [k + 1, { id: k + 1, a: area, iz: 1e-8 }])),
    elements: new Map(bars.map(([i, j], k) => [k + 1, { id: k + 1, type: 'truss' as const, nodeI: i + 1, nodeJ: j + 1, materialId: 1, sectionId: ids[k], hingeStart: false, hingeEnd: false }])),
    supports: new Map(Array.from({ length: ny + 1 }, (_, j) => {
      const n = j * (nx + 1);
      const [dx, dz] = exact(xy[2 * n], xy[2 * n + 1]);
      return [j + 1, { id: j + 1, nodeId: n + 1, type: 'pinned' as const, dx, dz }];
    })),
    loads: fy.map((f, j) => ({ type: 'nodal' as const, data: { nodeId: j * (nx + 1) + nx + 1, fx: 0, fz: f, my: 0 } })),
  } as unknown as SolverInput;
}

export class SolveFailure extends Error {}

type Wire = { displacements: { nodeId: number; ux: number; uz: number }[]; elementForces: { elementId: number; nStart: number }[] };

export async function solve(mesh: Mesh): Promise<Result> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  const r = engine.solve(input(mesh)) as unknown as Wire;
  const d = [...r.displacements].sort((a, b) => a.nodeId - b.nodeId);
  const f = [...r.elementForces].sort((a, b) => a.elementId - b.elementId);
  const result = { nx: mesh[0], ny: mesh[1], ux: d.map((x) => x.ux), uy: d.map((x) => x.uz), axial: f.map((x) => x.nStart) };
  const { bars } = framework(mesh);
  if (result.uy.length !== (mesh[0] + 1) * (mesh[1] + 1) || result.axial.length !== bars.length || ![...result.uy, ...result.axial].every(Number.isFinite)) throw new SolveFailure('solve');
  return result;
}

export function tipOf(r: Result): number {
  return r.uy[framework([r.nx, r.ny]).tip];
}

export function editorModel(mesh: Mesh, label: string, loadCase: string) {
  const [nx, ny] = mesh;
  const { xy, bars, a } = framework(mesh);
  const { areas, ids } = sectionsOf(bars);
  const count = xy.length / 2;
  const fy = edgeLoads(ny, a);
  return {
    m: '2d', dp: 'xy', nm: label, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: Array.from({ length: count }, (_, k) => [k + 1, xy[2 * k], xy[2 * k + 1]]),
    mt: [[1, label, beam.e, beam.nu, 24]],
    sc: areas.map((area, k) => [k + 1, `A = ${(area * 1e4).toFixed(1)} cm²`, area, 1e-8]),
    e: bars.map(([i, j], k) => [k + 1, 1, i + 1, j + 1, 1, ids[k]]),
    s: Array.from({ length: ny + 1 }, (_, j) => [j + 1, j * (nx + 1) + 1, 'pinned']),
    l: fy.map((f, j) => ({ type: 'nodal', data: { id: j + 1, nodeId: j * (nx + 1) + nx + 1, fx: 0, fy: f, mz: 0, caseId: 1 } })),
    lc: [{ id: 1, name: loadCase, type: 'live' }],
    ni: [count + 1, 2, areas.length + 1, bars.length + 1, ny + 2, ny + 2, 3, 1],
    _: { autoSolve: true, diagramType: 'axialColor' },
  };
}
