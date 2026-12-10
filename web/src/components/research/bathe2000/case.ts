import shared from '../../../../../engine/tests/benchmarks/bathe_2000.json';
import validation from '../../../../../research/benchmarks/bathe-2000/VALIDATION.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export const THICKNESSES = shared.thicknesses as number[];
export type Family = 'curved' | 'mitc4' | 'mitc9';
export const FAMILIES: Family[] = ['curved', 'mitc4', 'mitc9'];
/** Live meshes per element; MITC9 gets half the elements, so the nodes match. */
export const LIVE: Record<Family, number[]> = { curved: [8, 16, 32], mitc4: [8, 16, 32], mitc9: [4, 8, 16] };
type V3 = [number, number, number];
const HALF = Math.PI / 2;

/** A point of the hyperboloid x^2 + z^2 = 1 + y^2 and its unit normal. */
export function surfacePoint(y: number, th: number): [V3, V3] {
  const r = Math.sqrt(1 + y * y);
  const p: V3 = [r * Math.cos(th), y, r * Math.sin(th)];
  const g = [p[0], -p[1], p[2]];
  const len = Math.hypot(...g);
  return [p, [g[0] / len, g[1] / len, g[2] / len]];
}

/** Port of the native test's octant, clamped at y = 1. */
export function octant(family: Family, n: number, t: number) {
  const k = family === 'mitc9' ? 2 : 1;
  const m = k * n;
  const lattice: number[][] = [];
  const nodes: Record<string, unknown> = {};
  const xyz: V3[] = [];
  let id = 1;
  for (let i = 0; i <= m; i++) {
    lattice.push([]);
    for (let j = 0; j <= m; j++) {
      const [p] = surfacePoint(i / m, (j / m) * HALF);
      nodes[id] = { id, x: p[0], y: p[1], z: p[2] };
      xyz.push(p);
      lattice[i].push(id++);
    }
  }
  const quads: Record<string, unknown> = {};
  const quad9s: Record<string, unknown> = {};
  const curved: Record<string, unknown> = {};
  const loads: unknown[] = [];
  const cells: number[] = [];
  let eid = 1;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (family === 'mitc9') {
        const [a, b] = [2 * i, 2 * j];
        const at = (di: number, dj: number) => lattice[a + di][b + dj];
        quad9s[eid] = { id: eid, nodes: [at(0, 0), at(2, 0), at(2, 2), at(0, 2), at(1, 0), at(2, 1), at(1, 2), at(0, 1), at(1, 1)], materialId: 1, thickness: t };
        for (const [di, dj] of [[0, 0], [1, 0], [1, 1], [0, 1]]) cells.push(at(di, dj) - 1, at(di + 1, dj) - 1, at(di + 1, dj + 1) - 1, at(di, dj + 1) - 1);
      } else {
        const corners: [number, number][] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
        const c = corners.map(([a, b]) => lattice[a][b]);
        if (family === 'mitc4') quads[eid] = { id: eid, nodes: c, materialId: 1, thickness: t };
        else curved[eid] = { id: eid, nodes: c, materialId: 1, thickness: t, normals: corners.map(([a, b]) => surfacePoint(a / n, (b / n) * HALF)[1]) };
        cells.push(...c.map((v) => v - 1));
      }
      const prefix = family === 'mitc4' ? 'quad' : family === 'mitc9' ? 'quad9' : 'curvedShell';
      loads.push({ type: `${prefix}Pressure`, data: { elementId: eid, pressure: Math.cos(2 * ((j + 0.5) / n) * HALF) } });
      eid++;
    }
  }
  const supports: Record<string, unknown> = {};
  for (let i = 0; i <= m; i++) for (let j = 0; j <= m; j++) {
    let f = [false, false, false, false, false, false];
    if (i === 0) { f[1] = true; f[3] = true; f[5] = true; }
    if (j === 0) { f[2] = true; f[3] = true; f[4] = true; }
    if (j === m) { f[0] = true; f[4] = true; f[5] = true; }
    if (i === m) f = [true, true, true, true, true, true];
    if (f.some(Boolean)) supports[lattice[i][j]] = { nodeId: lattice[i][j], rx: f[0], ry: f[1], rz: f[2], rrx: f[3], rry: f[4], rrz: f[5] };
  }
  return { wire: { nodes, materials: { 1: { id: 1, e: shared.e, nu: shared.nu } }, sections: {}, elements: {}, supports, loads, quads, quad9s, curvedShells: curved }, xyz, cells, lattice, probe: lattice[0][0] };
}

export type Solved = { family: Family; n: number; t: number; scaled: number; u: number[] };
type Raw = { displacements: { nodeId: number; ux: number; uy: number; uz: number }[] };

export async function solve(family: Family, n: number, t: number): Promise<Solved> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  const wasm = await import('../../../lib/wasm/dedaliano_engine.js');
  const o = octant(family, n, t);
  const raw = wasm.solve_3d(o.wire) as Raw;
  const d = [...raw.displacements].sort((a, b) => a.nodeId - b.nodeId);
  const u = d.flatMap((x) => [x.ux, x.uy, x.uz]);
  if (d.length !== o.xyz.length || !u.every(Number.isFinite)) throw new Error('shell solve failed');
  return { family, n, t, scaled: d.find((x) => x.nodeId === o.probe)!.ux * t, u };
}

/** The native test's reference for a thickness: Richardson of the curved shell on 32 and 64. */
export function reference(t: number): number {
  return validation.observations.runs.find((r) => r.thickness === t)!.reference;
}

export const nodesOf = (family: Family, n: number) => ((family === 'mitc9' ? 2 * n : n) + 1) ** 2;

export const PENALTY = 1e4;

/** The octant in PRO as four-node shells, symmetry as springs scaled to the shell, pressure as nodal forces along the normals. */
export function editorModel(n: number, t: number, label: string, loadCase: string) {
  const o = octant('mitc4', n, t);
  const force = o.xyz.map(() => [0, 0, 0]);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const p = Math.cos(2 * ((j + 0.5) / n) * HALF);
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => o.xyz[o.lattice[a][b] - 1]);
    const cross = (u: number[], v: number[]) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const sub = (u: number[], v: number[]) => u.map((x, k) => x - v[k]);
    const area = (Math.hypot(...cross(sub(c[1], c[0]), sub(c[2], c[0]))) + Math.hypot(...cross(sub(c[2], c[0]), sub(c[3], c[0])))) / 2;
    for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) {
      const [, nrm] = surfacePoint(a / n, (b / n) * HALF);
      const k = o.lattice[a][b] - 1;
      for (let d = 0; d < 3; d++) force[k][d] -= (p * area * nrm[d]) / 4;
    }
  }
  const supports = Object.values(o.wire.supports as Record<string, { nodeId: number; rx: boolean; ry: boolean; rz: boolean; rrx: boolean; rry: boolean; rrz: boolean }>);
  const [membrane, bending] = [PENALTY * shared.e * 1000 * t, (PENALTY * shared.e * 1000 * t ** 3) / 12];
  const loaded = force.map((f, k) => ({ f, k })).filter(({ f }) => f.some((v) => Math.abs(v) > 1e-15));
  return {
    m: 'pro', nm: label, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: o.xyz.map((p, k) => [k + 1, ...p]),
    mt: [[1, label, shared.e, shared.nu, 0]],
    sc: [], e: [],
    qu: Object.values(o.wire.quads as Record<string, { id: number; nodes: number[] }>).map((q) => [q.id, q.nodes, 1, t]),
    s: supports.map((f, k) => {
      const opt: Record<string, number> = {};
      for (const [key, on, s] of [['kx', f.rx, membrane], ['ky', f.ry, membrane], ['kz', f.rz, membrane], ['Rx', f.rrx, bending], ['Ry', f.rry, bending], ['Rz', f.rrz, bending]] as const) if (on) opt[key] = s;
      return [k + 1, f.nodeId, 'spring3d', opt];
    }),
    l: loaded.map(({ f, k }, i) => ({ type: 'nodal3d', data: { id: i + 1, nodeId: k + 1, fx: f[0], fy: f[1], fz: f[2], mx: 0, my: 0, mz: 0, caseId: 1 } })),
    lc: [{ id: 1, name: loadCase, type: 'live' }],
    ni: [o.xyz.length + 1, 2, 1, 1, supports.length + 1, loaded.length + 1, 2, 1, 1, n * n + 1],
    _: { autoSolve: true },
  };
}

const AZ = (215 * Math.PI) / 180;
const EL = (35 * Math.PI) / 180;
export function project(p: V3): [number, number] {
  const [x, y, z] = [p[1], p[0], p[2]];
  return [x * Math.cos(AZ) - y * Math.sin(AZ), z * Math.cos(EL) + (x * Math.sin(AZ) + y * Math.cos(AZ)) * Math.sin(EL)];
}
