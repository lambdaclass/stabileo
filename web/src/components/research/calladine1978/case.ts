import type { SolverInput3D } from '../../../lib/engine/types-3d';
import shared from '../../../../../engine/tests/benchmarks/calladine_1978.json';
import replay from '../../../../../research/benchmarks/calladine-1978/results/stabileo_results.json';
import { nullSpace } from '../maxwell1864/case';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export const precomputed = replay;
export const EQUILIBRIUM = shared.geometry.equilibriumTwist;
export type Bar = [number, number, 'strut' | 'cable'];
export type Prism = { nodes: [number, number, number][]; bars: Bar[] };

export function prism(twistDeg: number): Prism {
  const { radius: r, height: h } = shared.geometry;
  const twist = (twistDeg * Math.PI) / 180;
  const third = (2 * Math.PI) / 3;
  const nodes: [number, number, number][] = [];
  for (let i = 0; i < 3; i++) nodes.push([r * Math.cos(third * i), r * Math.sin(third * i), 0]);
  for (let i = 0; i < 3; i++) nodes.push([r * Math.cos(third * i + twist), r * Math.sin(third * i + twist), h]);
  const bars: Bar[] = [];
  for (let i = 0; i < 3; i++) bars.push([i, 3 + i, 'strut']);
  for (let i = 0; i < 3; i++) bars.push([i, (i + 1) % 3, 'cable']);
  for (let i = 0; i < 3; i++) bars.push([3 + i, 3 + ((i + 1) % 3), 'cable']);
  for (let i = 0; i < 3; i++) bars.push([i, 3 + ((i + 2) % 3), 'cable']);
  return { nodes, bars };
}

const held = shared.supports.flatMap(([n, dirs]) => (dirs as boolean[]).flatMap((on, d) => (on ? [[n as number, d]] : [])));
const freeDofs = (): [number, number][] =>
  Array.from({ length: 18 }, (_, k) => [Math.floor(k / 3), k % 3] as [number, number]).filter(([n, d]) => !held.some(([hn, hd]) => hn === n && hd === d));

export function equilibrium(p: Prism): number[][] {
  const dofs = freeDofs();
  const a = dofs.map(() => new Array(p.bars.length).fill(0));
  p.bars.forEach(([i, j], k) => {
    const d = [0, 1, 2].map((c) => p.nodes[j][c] - p.nodes[i][c]);
    const l = Math.hypot(...d);
    dofs.forEach(([n, c], r) => {
      if (n === i) a[r][k] += d[c] / l;
      if (n === j) a[r][k] -= d[c] / l;
    });
  });
  return a;
}

export type Count = { joints: number; bars: number; dof: number; rank: number; s: number; m: number; selfStress: number[] | null; mechanism: number[] | null };

export function count(p: Prism): Count {
  const a = equilibrium(p);
  const dofs = freeDofs();
  const { rank, basis } = nullSpace(a, p.bars.length);
  const { basis: modes } = nullSpace(p.bars.map((_, k) => a.map((row) => row[k])), dofs.length);
  let selfStress: number[] | null = null;
  if (basis.length) {
    const t = basis[0];
    selfStress = t.map((x) => x / t[3]);
  }
  const mechanism = modes.length ? p.nodes.flatMap((_, n) => [0, 1, 2].map((d) => { const r = dofs.findIndex(([nn, dd]) => nn === n && dd === d); return r < 0 ? 0 : modes[0][r]; })) : null;
  return { joints: 6, bars: p.bars.length, dof: dofs.length, rank, s: p.bars.length - rank, m: dofs.length - rank, selfStress, mechanism };
}

export function closedFormSelfStress(): number[] {
  const { radius: r, height: h } = shared.geometry;
  const strut = -Math.sqrt(r * r * (2 + Math.sqrt(3)) + h * h) / r;
  const vertical = Math.sqrt(r * r * (2 - Math.sqrt(3)) + h * h) / r;
  return [strut, strut, strut, 1, 1, 1, 1, 1, 1, vertical, vertical, vertical];
}

export function torqueLoads(p: Prism) {
  return [3, 4, 5].map((n) => {
    const [x, y] = p.nodes[n];
    const r = Math.hypot(x, y);
    return { nodeId: n + 1, fx: (-shared.torque * y) / r, fy: (shared.torque * x) / r, fz: 0, mx: 0, my: 0, mz: 0 };
  });
}

export function input(p: Prism): SolverInput3D {
  return {
    nodes: new Map(p.nodes.map(([x, y, z], k) => [k + 1, { id: k + 1, x, y, z }])),
    materials: new Map([[1, { id: 1, e: shared.material.e, nu: shared.material.nu }]]),
    sections: new Map([
      [1, { id: 1, a: shared.areas.strut, iy: 1e-10, iz: 1e-10, j: 1e-10 }],
      [2, { id: 2, a: shared.areas.cable, iy: 1e-10, iz: 1e-10, j: 1e-10 }],
    ]),
    elements: new Map(p.bars.map(([i, j, kind], k) => [k + 1, { id: k + 1, type: 'truss' as const, nodeI: i + 1, nodeJ: j + 1, materialId: 1, sectionId: kind === 'strut' ? 1 : 2,
      releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false }])),
    supports: new Map(shared.supports.map(([n, dirs], k) => {
      const [rx, ry, rz] = dirs as boolean[];
      return [k + 1, { nodeId: (n as number) + 1, rx, ry, rz, rrx: false, rry: false, rrz: false }];
    })),
    loads: torqueLoads(p).map((data) => ({ type: 'nodal' as const, data })),
  } as unknown as SolverInput3D;
}

export type Solved = { ok: true; axial: number[]; u: number[]; twist: number; engineMechanisms: number } | { ok: false; engineMechanisms: number };

type Wire = { displacements: { nodeId: number; ux: number; uy: number; uz: number }[]; elementForces: { elementId: number; nStart: number }[] };

export function twistOf(p: Prism, u: number[]): number {
  return Math.max(...[3, 4, 5].map((n) => {
    const [x, y] = p.nodes[n];
    return Math.abs((x * u[3 * n + 1] - y * u[3 * n]) / Math.hypot(x, y));
  }));
}

export async function solve(p: Prism): Promise<Solved> {
  let engine: typeof import('../../../lib/engine/wasm-solver');
  let engineMechanisms: number;
  try {
    engine = await import('../../../lib/engine/wasm-solver');
    await engine.initSolver();
    engineMechanisms = (engine.analyzeKinematics3D(input(p)) as { mechanismModes: number }).mechanismModes;
  } catch {
    return { ok: false, engineMechanisms: NaN };
  }
  let r: Wire;
  try {
    r = engine.solve3D(input(p)) as unknown as Wire;
  } catch {
    return { ok: false, engineMechanisms };
  }
  if (!r?.displacements?.length) return { ok: false, engineMechanisms };
  const d = [...r.displacements].sort((a, b) => a.nodeId - b.nodeId);
  const u = d.flatMap((x) => [x.ux, x.uy, x.uz]);
  const axial = [...r.elementForces].sort((a, b) => a.elementId - b.elementId).map((x) => x.nStart);
  if (![...u, ...axial].every(Number.isFinite)) return { ok: false, engineMechanisms };
  return { ok: true, axial, u, twist: twistOf(p, u), engineMechanisms };
}

const AZ = (25 * Math.PI) / 180;
const EL = (28 * Math.PI) / 180;
/** An oblique view of the prism: x across, z up, the y axis receding. */
export function project([x, y, z]: [number, number, number]): [number, number] {
  return [x * Math.cos(AZ) - y * Math.sin(AZ), z * Math.cos(EL) + (x * Math.sin(AZ) + y * Math.cos(AZ)) * Math.sin(EL)];
}

export function editorModel(p: Prism, label: string, loadCase: string) {
  return {
    m: '3d', nm: label, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: p.nodes.map(([x, y, z], k) => [k + 1, x, y, z]),
    mt: [[1, label, shared.material.e, shared.material.nu, 78.5]],
    sc: [[1, `${label} · strut`, shared.areas.strut, 1e-10, { iy: 1e-10, j: 1e-10 }], [2, `${label} · cable`, shared.areas.cable, 1e-10, { iy: 1e-10, j: 1e-10 }]],
    e: p.bars.map(([i, j, kind], k) => [k + 1, 1, i + 1, j + 1, 1, kind === 'strut' ? 1 : 2]),
    s: [0, 1, 2].map((n) => [n + 1, n + 1, 'pinned']),
    l: torqueLoads(p).map((data, k) => ({ type: 'nodal3d', data: { ...data, id: k + 1, caseId: 1 } })),
    lc: [{ id: 1, name: loadCase, type: 'live' }],
    ni: [7, 2, 3, 13, 4, 4, 2, 1],
    _: { autoSolve: true, diagramType: 'axialColor' },
  };
}
