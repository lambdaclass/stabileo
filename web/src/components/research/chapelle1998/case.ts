import shared from '../../../../../engine/tests/benchmarks/chapelle_1998.json';
import validation from '../../../../../research/benchmarks/chapelle-1998/VALIDATION.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export const THICKNESSES = shared.thicknesses as number[];
export const MESHES = [8, 16, 32];
export type Family = 'curved' | 'mitc4';
type V3 = [number, number, number];
type Restraint = [boolean, boolean, boolean, boolean, boolean, boolean];
const HALF = Math.PI / 2;

/** Port of the native test's octant: x along the axis from midspan (0) to the end (1), theta from 0 to 90 degrees. */
export function octant(family: Family, n: number, t: number, clamped: boolean) {
  const lattice: number[][] = [];
  const nodes: Record<string, unknown> = {};
  const xyz: V3[] = [];
  let id = 1;
  for (let i = 0; i <= n; i++) {
    lattice.push([]);
    for (let j = 0; j <= n; j++) {
      const th = (j / n) * HALF;
      const p: V3 = [i / n, Math.cos(th), Math.sin(th)];
      nodes[id] = { id, x: p[0], y: p[1], z: p[2] };
      xyz.push(p);
      lattice[i].push(id++);
    }
  }
  const quads: Record<string, unknown> = {};
  const curved: Record<string, unknown> = {};
  const loads: unknown[] = [];
  const cells: number[] = [];
  let eid = 1;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const corners: [number, number][] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      const c = corners.map(([a, b]) => lattice[a][b]);
      if (family === 'mitc4') quads[eid] = { id: eid, nodes: c, materialId: 1, thickness: t };
      else curved[eid] = { id: eid, nodes: c, materialId: 1, thickness: t, normals: corners.map(([, b]) => [0, Math.cos((b / n) * HALF), Math.sin((b / n) * HALF)]) };
      loads.push({ type: family === 'mitc4' ? 'quadPressure' : 'curvedShellPressure', data: { elementId: eid, pressure: Math.cos(2 * ((j + 0.5) / n) * HALF) } });
      cells.push(...c.map((v) => v - 1));
      eid++;
    }
  }
  const supports: Record<string, unknown> = {};
  const restraint = (i: number, j: number): Restraint | null => {
    let f: Restraint = [false, false, false, false, false, false];
    if (i === 0) { f[0] = true; f[4] = true; f[5] = true; }
    if (j === 0) { f[2] = true; f[3] = true; f[4] = true; }
    if (j === n) { f[1] = true; f[3] = true; f[5] = true; }
    if (clamped && i === n) f = [true, true, true, true, true, true];
    return f.some(Boolean) ? f : null;
  };
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const f = restraint(i, j);
    if (f) supports[lattice[i][j]] = { nodeId: lattice[i][j], rx: f[0], ry: f[1], rz: f[2], rrx: f[3], rry: f[4], rrz: f[5] };
  }
  const probe = clamped ? lattice[0][0] : lattice[n][0];
  return { wire: { nodes, materials: { 1: { id: 1, e: shared.e, nu: shared.nu } }, sections: {}, elements: {}, supports, loads, quads, curvedShells: curved }, xyz, cells, probe, lattice, restraint };
}

export type Solved = { family: Family; n: number; clamped: boolean; t: number; w: number; u: number[] };
type Raw = { displacements: { nodeId: number; ux: number; uy: number; uz: number }[] };

/** The engine's WebAssembly `solve_3d`, as the other shell pages call it. */
export async function solve(family: Family, n: number, t: number, clamped: boolean): Promise<Solved> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  const wasm = await import('../../../lib/wasm/dedaliano_engine.js');
  const o = octant(family, n, t, clamped);
  const raw = wasm.solve_3d(o.wire) as Raw;
  const d = [...raw.displacements].sort((a, b) => a.nodeId - b.nodeId);
  const u = d.flatMap((x) => [x.ux, x.uy, x.uz]);
  if (d.length !== o.xyz.length || !u.every(Number.isFinite)) throw new Error('shell solve failed');
  return { family, n, clamped, t, w: -d.find((x) => x.nodeId === o.probe)!.uy, u };
}

export const exponent = (a: Solved, b: Solved) => Math.log10(b.w / a.w) / Math.log10(a.t / b.t);

export function native(clamped: boolean, family: Family, n: number): number[] | null {
  const row = validation.observations.runs.find((r) => r.clamped === clamped && r.element === family && r.divisions === n);
  return row ? row.displacement : null;
}

/** Inextensional ring in plane strain, p R^4 / (9 D): what the free cylinder tends to as it thins. */
export function ring(t: number): number {
  const d = (shared.e * 1000 * t ** 3) / (12 * (1 - shared.nu * shared.nu));
  return shared.radius ** 4 / (9 * d);
}

/** Springs this many times stiffer than the shell's own membrane (E t) and bending (E t^3 / 12) stiffness. */
export const PENALTY = 1e4;

/**
 * The octant in PRO as four-node shells: its symmetry restraints travel as stiff springs, scaled to the
 * shell so the system stays well conditioned at every thickness, and
 * the pressure as consistent nodal forces along each node's normal, a quarter of each element's
 * pressure times its area.
 */
export function editorModel(n: number, t: number, clamped: boolean, label: string, loadCase: string) {
  const o = octant('mitc4', n, t, clamped);
  const force = o.xyz.map(() => [0, 0, 0]);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const p = Math.cos(2 * ((j + 0.5) / n) * HALF);
    const area = (1 / n) * 2 * Math.sin(HALF / n / 2);
    for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) {
      const k = o.lattice[a][b] - 1;
      const th = (b / n) * HALF;
      force[k][1] -= (p * area * Math.cos(th)) / 4;
      force[k][2] -= (p * area * Math.sin(th)) / 4;
    }
  }
  const supports = Object.values(o.wire.supports as Record<string, { nodeId: number; rx: boolean; ry: boolean; rz: boolean; rrx: boolean; rry: boolean; rrz: boolean }>);
  const loaded = force.map((f, k) => ({ f, k })).filter(({ f }) => f.some((v) => Math.abs(v) > 1e-15));
  return {
    m: 'pro', nm: label, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: o.xyz.map((p, k) => [k + 1, ...p]),
    mt: [[1, label, shared.e, shared.nu, 0]],
    sc: [], e: [],
    qu: Object.values(o.wire.quads as Record<string, { id: number; nodes: number[] }>).map((q) => [q.id, q.nodes, 1, t]),
    s: supports.map((f, k) => {
      const opt: Record<string, number> = {};
      const [membrane, bending] = [PENALTY * shared.e * 1000 * t, (PENALTY * shared.e * 1000 * t ** 3) / 12];
      for (const [key, on, k] of [['kx', f.rx, membrane], ['ky', f.ry, membrane], ['kz', f.rz, membrane], ['Rx', f.rrx, bending], ['Ry', f.rry, bending], ['Rz', f.rrz, bending]] as const) if (on) opt[key] = k;
      return [k + 1, f.nodeId, 'spring3d', opt];
    }),
    l: loaded.map(({ f, k }, i) => ({ type: 'nodal3d', data: { id: i + 1, nodeId: k + 1, fx: 0, fy: f[1], fz: f[2], mx: 0, my: 0, mz: 0, caseId: 1 } })),
    lc: [{ id: 1, name: loadCase, type: 'live' }],
    ni: [o.xyz.length + 1, 2, 1, 1, supports.length + 1, loaded.length + 1, 2, 1, 1, n * n + 1],
    _: { autoSolve: true },
  };
}

const AZ = (145 * Math.PI) / 180;
const EL = (35 * Math.PI) / 180;
export function project(p: V3): [number, number] {
  const [x, y, z] = p;
  return [x * Math.cos(AZ) - y * Math.sin(AZ), z * Math.cos(EL) + (x * Math.sin(AZ) + y * Math.cos(AZ)) * Math.sin(EL)];
}
