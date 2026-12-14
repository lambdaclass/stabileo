import shared from '../../../../../engine/tests/benchmarks/bucalem_1993.json';
import closed from '../../../../../research/benchmarks/bucalem-1993/reference-results/closed-form.json';
import validation from '../../../../../research/benchmarks/bucalem-1993/VALIDATION.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export const MESHES = shared.shellMeshes as number[];
export type Family = 'mitc9' | 'mitc4';
export type Problem = 'plate' | 'roof' | 'cylinder';
export const PROBLEMS: Problem[] = ['plate', 'roof', 'cylinder'];
type V3 = [number, number, number];
type Restraint = [boolean, boolean, boolean, boolean, boolean, boolean];

/** Elements per side for a family: MITC4 gets twice as many, so both have the same nodes. */
export const elementsFor = (family: Family, n: number) => (family === 'mitc9' ? n : 2 * n);

type Wire = Record<string, unknown>;
export type Shell = { wire: Wire; xyz: V3[]; cells: number[]; probe: number; probeAxis: 'uz' | 'uy'; side: number };

/** Port of the native test's `shell_surfaces::surface`, operation for operation. */
function surface(family: Family, n: number, t: number, eMpa: number, nu: number, map: (u: number, v: number) => V3, bc: (i: number, j: number, m: number) => Restraint | null, load: { pressure?: number; weight?: V3 }) {
  const nx = elementsFor(family, n);
  const k = family === 'mitc9' ? 2 : 1;
  const m = k * nx;
  const lattice: number[][] = [];
  const nodes: Record<string, unknown> = {};
  const xyz: V3[] = [];
  let id = 1;
  for (let i = 0; i <= m; i++) {
    lattice.push([]);
    for (let j = 0; j <= m; j++) {
      const p = map(i / m, j / m);
      nodes[id] = { id, x: p[0], y: p[1], z: p[2] };
      xyz.push(p);
      lattice[i].push(id);
      id++;
    }
  }
  const quads: Record<string, unknown> = {};
  const quad9s: Record<string, unknown> = {};
  const ids: number[] = [];
  const cells: number[] = [];
  let eid = 1;
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nx; j++) {
      if (family === 'mitc4') {
        const c = [lattice[i][j], lattice[i + 1][j], lattice[i + 1][j + 1], lattice[i][j + 1]];
        quads[eid] = { id: eid, nodes: c, materialId: 1, thickness: t };
        cells.push(...c.map((v) => v - 1));
      } else {
        const [a, b] = [2 * i, 2 * j];
        const at = (di: number, dj: number) => lattice[a + di][b + dj];
        quad9s[eid] = { id: eid, nodes: [at(0, 0), at(2, 0), at(2, 2), at(0, 2), at(1, 0), at(2, 1), at(1, 2), at(0, 1), at(1, 1)], materialId: 1, thickness: t };
        for (const [di, dj] of [[0, 0], [1, 0], [1, 1], [0, 1]]) cells.push(at(di, dj) - 1, at(di + 1, dj) - 1, at(di + 1, dj + 1) - 1, at(di, dj + 1) - 1);
      }
      ids.push(eid);
      eid++;
    }
  }
  const supports: Record<string, unknown> = {};
  for (let i = 0; i <= m; i++) {
    for (let j = 0; j <= m; j++) {
      const f = bc(i, j, m);
      if (!f) continue;
      const node = lattice[i][j];
      supports[node] = { nodeId: node, rx: f[0], ry: f[1], rz: f[2], rrx: f[3], rry: f[4], rrz: f[5] };
    }
  }
  const prefix = family === 'mitc4' ? 'quad' : 'quad9';
  const loads = ids.flatMap((e): { type: string; data: Record<string, number> }[] => (load.pressure !== undefined
    ? [{ type: `${prefix}Pressure`, data: { elementId: e, pressure: load.pressure } }]
    : load.weight ? [{ type: `${prefix}SelfWeight`, data: { elementId: e, density: 1000 / t, gx: load.weight[0], gy: load.weight[1], gz: load.weight[2] } }] : []));
  const wire: Wire = { nodes, materials: { 1: { id: 1, e: eMpa, nu } }, sections: {}, elements: {}, supports, loads, quads, quad9s };
  const grid = (i: number, j: number) => lattice[k * i][k * j];
  return { wire, xyz, cells, grid, nx };
}

export function build(problem: Problem, family: Family, n: number, ratio = shared.ratios[0]): Shell {
  if (problem === 'plate') {
    const { side: a, e, nu, pressure } = shared.plate;
    const s = surface(family, n, ratio * a, e, nu, (u, v) => [a * u, a * v, 0], (i, j, m) => {
      const xe = i === 0 || i === m;
      const ye = j === 0 || j === m;
      return xe || ye ? [i === 0 && j === 0, (i === 0 || i === m) && j === 0, true, xe, ye, false] : null;
    }, { pressure: -pressure });
    return { wire: s.wire, xyz: s.xyz, cells: s.cells, probe: s.grid(s.nx / 2, s.nx / 2), probeAxis: 'uz', side: a };
  }
  if (problem === 'roof') {
    const [r, halfL, th] = [25, 25, (40 * Math.PI) / 180];
    const s = surface(family, n, 0.25, 4.32e8 / 1000, 0, (u, v) => [u * halfL, r * Math.sin(v * th), r * Math.cos(v * th) - r], (i, j, m) => {
      const f: Restraint = [false, false, false, false, false, false];
      if (i === 0) { f[0] = true; f[4] = true; f[5] = true; }
      if (i === m) { f[1] = true; f[2] = true; }
      if (j === 0) { f[1] = true; f[3] = true; f[5] = true; }
      return f.some(Boolean) ? f : null;
    }, { weight: [0, 0, -90] });
    return { wire: s.wire, xyz: s.xyz, cells: s.cells, probe: s.grid(0, s.nx), probeAxis: 'uz', side: 25 };
  }
  const [r, halfL] = [300, 300];
  const s = surface(family, n, 3, 3000, 0.3, (u, v) => [u * halfL, r * Math.cos((v * Math.PI) / 2), r * Math.sin((v * Math.PI) / 2)], (i, j, m) => {
    const f: Restraint = [false, false, false, false, false, false];
    if (i === 0) { f[0] = true; f[4] = true; f[5] = true; }
    if (i === m) { f[1] = true; f[2] = true; }
    if (j === 0) { f[2] = true; f[3] = true; f[4] = true; }
    if (j === m) { f[1] = true; f[3] = true; f[5] = true; }
    return f.some(Boolean) ? f : null;
  }, {});
  const loaded = s.grid(0, 0);
  (s.wire.loads as unknown[]).push({ type: 'nodal', data: { nodeId: loaded, fx: 0, fy: -0.25, fz: 0, mx: 0, my: 0, mz: 0 } });
  return { wire: s.wire, xyz: s.xyz, cells: s.cells, probe: loaded, probeAxis: 'uy', side: 300 };
}

export function reference(problem: Problem): number {
  if (problem === 'plate') return closed['0.01'];
  return problem === 'roof' ? closed.roof : closed.cylinder;
}

/** What the page compares: w D / (q a^4) at the plate's centre, the roof's free-edge sag, the cylinder's pinch. */
export function measure(problem: Problem, shell: Shell, u: { nodeId: number; uy: number; uz: number }[]): number {
  const d = u.find((x) => x.nodeId === shell.probe)!;
  const value = -(shell.probeAxis === 'uz' ? d.uz : d.uy);
  if (problem !== 'plate') return value;
  const { side: a, e, nu, pressure } = shared.plate;
  const t = shared.ratios[0] * a;
  return (value * e * 1000 * t ** 3) / (12 * (1 - nu * nu)) / (pressure * a ** 4);
}

export type Solved = { problem: Problem; family: Family; n: number; value: number; u: number[] };
type Raw = { displacements: { nodeId: number; ux: number; uy: number; uz: number }[] };

/** The engine's WebAssembly `solve_3d` itself: the app's typed wrapper does not carry nine-node shells. */
export async function solve(problem: Problem, family: Family, n: number): Promise<Solved> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  const wasm = await import('../../../lib/wasm/dedaliano_engine.js');
  await new Promise((resolve) => setTimeout(resolve));
  const shell = build(problem, family, n);
  const raw = wasm.solve_3d(shell.wire) as Raw;
  const d = [...raw.displacements].sort((a, b) => a.nodeId - b.nodeId);
  const u = d.flatMap((x) => [x.ux, x.uy, x.uz]);
  if (d.length !== shell.xyz.length || !u.every(Number.isFinite)) throw new Error('shell solve failed');
  return { problem, family, n, value: measure(problem, shell, d), u };
}

export function native(problem: Problem, family: Family): number[] {
  const o = validation.observations;
  if (problem === 'plate') return family === 'mitc9' ? o.plates[0].mitc9 : o.plates[0].mitc4SameNodes;
  const row = problem === 'roof' ? o.roof : o.cylinder;
  return family === 'mitc9' ? row.mitc9 : row.mitc4SameNodes;
}

/** The plate in PRO, on the same nodes, as four-node shells: PRO has no nine-node element. */
export function editorModel(n: number, label: string, loadCase: string) {
  const { side: a, e, nu, pressure } = shared.plate;
  const m = 2 * n;
  const nodes: [number, number][] = [];
  for (let i = 0; i <= m; i++) for (let j = 0; j <= m; j++) nodes.push([(a * i) / m, (a * j) / m]);
  const id = (i: number, j: number) => i * (m + 1) + j + 1;
  const quads: number[][] = [];
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) quads.push([id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)]);
  const edge = nodes.map((_, k) => k).filter((k) => { const i = Math.floor(k / (m + 1)); const j = k % (m + 1); return i === 0 || i === m || j === 0 || j === m; });
  return {
    m: 'pro', nm: label, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: nodes.map(([x, y], k) => [k + 1, x, y, 0]),
    mt: [[1, label, e, nu, 78.5]],
    sc: [], e: [],
    qu: quads.map((q, k) => [k + 1, q, 1, shared.ratios[0] * a]),
    s: edge.map((k, i) => [i + 1, k + 1, 'pinned3d']),
    l: quads.map((_, k) => ({ type: 'surface3d', data: { id: k + 1, quadId: k + 1, q: pressure, caseId: 1 } })),
    lc: [{ id: 1, name: loadCase, type: 'live' }],
    ni: [nodes.length + 1, 2, 1, 1, edge.length + 1, quads.length + 1, 2, 1, 1, quads.length + 1],
    _: { autoSolve: true },
  };
}

const AZ = (30 * Math.PI) / 180;
const ELEVATION: Record<Problem, number> = { plate: 0, roof: (62 * Math.PI) / 180, cylinder: (25 * Math.PI) / 180 };
/** Plan view for the plate, an oblique view for the curved shells, in units of the problem's size. */
export function project(problem: Problem, p: V3, side: number): [number, number] {
  const [x, y, z] = p.map((c) => c / side) as V3;
  if (problem === 'plate') return [x, y];
  const el = ELEVATION[problem];
  return [x * Math.cos(AZ) - y * Math.sin(AZ), z * Math.cos(el) + (x * Math.sin(AZ) + y * Math.cos(AZ)) * Math.sin(el)];
}
