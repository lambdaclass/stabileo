import shared from '../../../../../engine/tests/benchmarks/bathe_dvorkin_1986.json';
import validation from '../../../../../research/benchmarks/bathe-dvorkin-1986/VALIDATION.json';
import { refusedKnownIssues } from '../../../lib/engine/known-issues';
import { freshStamp } from '../shell/editor-link';

const WITHHELD_ISSUE = 798;

export const benchmark = shared;
export const MESHES = shared.meshes as number[];
export type Family = 'curved' | 'mitc4';
export type Problem = 'roof' | 'cylinder' | 'hemisphere';
export const PROBLEMS: Problem[] = ['roof', 'cylinder', 'hemisphere'];
type V3 = [number, number, number];
type Restraint = [boolean, boolean, boolean, boolean, boolean, boolean];
type Wire = Record<string, unknown>;
export type Shell = { wire: Wire; xyz: V3[]; cells: number[]; probe: number; axis: 0 | 1 | 2; sign: 1 | -1; side: number };

/** Port of the native test's `shell_surfaces::surface` for the curved and flat four-node shells. */
function surface(family: Family, n: number, t: number, eMpa: number, nu: number, map: (u: number, v: number) => [V3, V3], bc: (i: number, j: number, m: number) => Restraint | null, weight?: V3) {
  const lattice: number[][] = [];
  const nodes: Record<string, unknown> = {};
  const xyz: V3[] = [];
  let id = 1;
  for (let i = 0; i <= n; i++) {
    lattice.push([]);
    for (let j = 0; j <= n; j++) {
      const [p] = map(i / n, j / n);
      nodes[id] = { id, x: p[0], y: p[1], z: p[2] };
      xyz.push(p);
      lattice[i].push(id);
      id++;
    }
  }
  const quads: Record<string, unknown> = {};
  const curved: Record<string, unknown> = {};
  const cells: number[] = [];
  const ids: number[] = [];
  let eid = 1;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const corners: [number, number][] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      const c = corners.map(([a, b]) => lattice[a][b]);
      if (family === 'mitc4') quads[eid] = { id: eid, nodes: c, materialId: 1, thickness: t };
      else curved[eid] = { id: eid, nodes: c, materialId: 1, thickness: t, normals: corners.map(([a, b]) => map(a / n, b / n)[1]) };
      cells.push(...c.map((v) => v - 1));
      ids.push(eid);
      eid++;
    }
  }
  const supports: Record<string, unknown> = {};
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= n; j++) {
      const f = bc(i, j, n);
      if (!f) continue;
      const node = lattice[i][j];
      supports[node] = { nodeId: node, rx: f[0], ry: f[1], rz: f[2], rrx: f[3], rry: f[4], rrz: f[5] };
    }
  }
  const prefix = family === 'mitc4' ? 'quad' : 'curvedShell';
  const loads: { type: string; data: Record<string, number> }[] = weight ? ids.map((e) => ({ type: `${prefix}SelfWeight`, data: { elementId: e, density: 1000 / t, gx: weight[0], gy: weight[1], gz: weight[2] } })) : [];
  return { wire: { nodes, materials: { 1: { id: 1, e: eMpa, nu } }, sections: {}, elements: {}, supports, loads, quads, curvedShells: curved } as Wire, xyz, cells, lattice };
}

const nodal = (nodeId: number, f: V3) => ({ type: 'nodal', data: { nodeId, fx: f[0], fy: f[1], fz: f[2], mx: 0, my: 0, mz: 0 } });

export function build(problem: Problem, family: Family, n: number): Shell {
  if (problem === 'roof') {
    const [r, halfL, th] = [25, 25, (40 * Math.PI) / 180];
    const s = surface(family, n, 0.25, 4.32e8 / 1000, 0, (u, v) => [[u * halfL, r * Math.sin(v * th), r * Math.cos(v * th) - r], [0, Math.sin(v * th), Math.cos(v * th)]], (i, j, m) => {
      const f: Restraint = [false, false, false, false, false, false];
      if (i === 0) { f[0] = true; f[4] = true; f[5] = true; }
      if (i === m) { f[1] = true; f[2] = true; }
      if (j === 0) { f[1] = true; f[3] = true; f[5] = true; }
      return f.some(Boolean) ? f : null;
    }, [0, 0, -90]);
    return { wire: s.wire, xyz: s.xyz, cells: s.cells, probe: s.lattice[0][n], axis: 2, sign: -1, side: 25 };
  }
  if (problem === 'cylinder') {
    const [r, halfL] = [300, 300];
    const s = surface(family, n, 3, 3000, 0.3, (u, v) => { const a = (v * Math.PI) / 2; return [[u * halfL, r * Math.cos(a), r * Math.sin(a)], [0, Math.cos(a), Math.sin(a)]]; }, (i, j, m) => {
      const f: Restraint = [false, false, false, false, false, false];
      if (i === 0) { f[0] = true; f[4] = true; f[5] = true; }
      if (i === m) { f[1] = true; f[2] = true; }
      if (j === 0) { f[2] = true; f[3] = true; f[4] = true; }
      if (j === m) { f[1] = true; f[3] = true; f[5] = true; }
      return f.some(Boolean) ? f : null;
    });
    const loaded = s.lattice[0][0];
    (s.wire.loads as unknown[]).push(nodal(loaded, [0, -0.25, 0]));
    return { wire: s.wire, xyz: s.xyz, cells: s.cells, probe: loaded, axis: 1, sign: -1, side: 300 };
  }
  const r = 10;
  const s = surface(family, n, 0.04, 68250, 0.3, (u, v) => {
    const [phi, th] = [u * (72 * Math.PI) / 180, (v * Math.PI) / 2];
    const nrm: V3 = [Math.cos(phi) * Math.cos(th), Math.cos(phi) * Math.sin(th), Math.sin(phi)];
    return [[r * nrm[0], r * nrm[1], r * nrm[2]], nrm];
  }, (i, j, m) => {
    const f: Restraint = [false, false, false, false, false, false];
    if (j === 0) { f[1] = true; f[3] = true; f[5] = true; }
    if (j === m) { f[0] = true; f[4] = true; f[5] = true; }
    if (i === m && j === 0) f[2] = true;
    return f.some(Boolean) ? f : null;
  });
  const [a, b] = [s.lattice[0][0], s.lattice[0][n]];
  (s.wire.loads as unknown[]).push(nodal(a, [1, 0, 0]), nodal(b, [0, -1, 0]));
  return { wire: s.wire, xyz: s.xyz, cells: s.cells, probe: a, axis: 0, sign: 1, side: 10 };
}

export function reference(problem: Problem): number {
  return shared.references[problem];
}

export type Solved = { problem: Problem; family: Family; n: number; value: number | null; u: number[] | null };
type Raw = { displacements: { nodeId: number; ux: number; uy: number; uz: number }[] };

/** The engine's WebAssembly `solve_3d`; a result the engine withholds comes back as null. */
export async function solve(problem: Problem, family: Family, n: number): Promise<Solved> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  const wasm = await import('../../../lib/wasm/dedaliano_engine.js');
  await new Promise((resolve) => setTimeout(resolve));
  const shell = build(problem, family, n);
  let raw: Raw;
  try {
    raw = wasm.solve_3d(shell.wire) as Raw;
  } catch (e) {
    if (!refusedKnownIssues(e).some((d) => d.value === WITHHELD_ISSUE)) throw e;
    return { problem, family, n, value: null, u: null };
  }
  const d = [...raw.displacements].sort((p, q) => p.nodeId - q.nodeId);
  const u = d.flatMap((x) => [x.ux, x.uy, x.uz]);
  if (d.length !== shell.xyz.length || !u.every(Number.isFinite)) throw new Error('shell solve failed');
  const probe = d.find((x) => x.nodeId === shell.probe)!;
  return { problem, family, n, value: shell.sign * [probe.ux, probe.uy, probe.uz][shell.axis], u };
}

export function native(problem: Problem, family: Family): (number | null)[] {
  return validation.observations.shells[problem][family === 'curved' ? 'curved' : 'flat'];
}

/** Stiffness of the springs that stand for rigid restraints in the exported roof: the share link carries no per-axis restraint. */
export const RIGID = 1e12;

/**
 * The quarter Scordelis-Lo roof in PRO as four-node shells on the page's mesh: PRO has no curved
 * element. Its symmetry and diaphragm restraints travel as very stiff springs on free supports,
 * which is the only way a link can hold one axis and free another.
 */
export function editorModel(n: number, label: string, loadCase: string) {
  const shell = build('roof', 'mitc4', n);
  const supports = Object.values(shell.wire.supports as Record<string, { nodeId: number; rx: boolean; ry: boolean; rz: boolean; rrx: boolean; rry: boolean; rrz: boolean }>);
  const spring = (on: boolean) => (on ? RIGID : 0);
  return {
    m: 'pro', nm: label, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: shell.xyz.map((p, k) => [k + 1, ...p]),
    mt: [[1, label, 4.32e8 / 1000, 0, 0]],
    sc: [], e: [],
    qu: Object.values(shell.wire.quads as Record<string, { id: number; nodes: number[] }>).map((q) => [q.id, q.nodes, 1, 0.25]),
    s: supports.map((f, k) => {
      const opt: Record<string, number> = {};
      for (const [key, on] of [['kx', f.rx], ['ky', f.ry], ['kz', f.rz], ['Rx', f.rrx], ['Ry', f.rry], ['Rz', f.rrz]] as const) if (on) opt[key] = spring(on);
      return [k + 1, f.nodeId, 'spring3d', opt];
    }),
    l: Object.keys(shell.wire.quads as object).map((id, k) => ({ type: 'surface3d', data: { id: k + 1, quadId: Number(id), q: 90, caseId: 1 } })),
    lc: [{ id: 1, name: loadCase, type: 'dead' }],
    ni: [shell.xyz.length + 1, 2, 1, 1, supports.length + 1, n * n + 1, 2, 1, 1, n * n + 1],
    _: { autoSolve: true },
  };
}

/** The free-edge sag at midspan of the exported roof, for comparing with the editor. */
export const editorProbe = (n: number) => build('roof', 'mitc4', n).probe;

const AZ = (30 * Math.PI) / 180;
const ELEVATION: Record<Problem, number> = { roof: (62 * Math.PI) / 180, cylinder: (25 * Math.PI) / 180, hemisphere: (20 * Math.PI) / 180 };
export function project(problem: Problem, p: V3, side: number): [number, number] {
  const [x, y, z] = p.map((c) => c / side) as V3;
  const el = ELEVATION[problem];
  return [x * Math.cos(AZ) - y * Math.sin(AZ), z * Math.cos(el) + (x * Math.sin(AZ) + y * Math.cos(AZ)) * Math.sin(el)];
}
