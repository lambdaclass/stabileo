import shared from '../../../../../engine/tests/benchmarks/zienkiewicz_zhu_1987.json';
import validation from '../../../../../research/benchmarks/zienkiewicz-zhu-1987/VALIDATION.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export type Problem = 'beam' | 'corner';
export const PROBLEMS: Problem[] = ['beam', 'corner'];
export const BEAM_MESHES = shared.beamMeshes;
export const L_MESHES = shared.lMeshes;
export const GRADES = shared.grades;
export const CHOSEN = validation.observations.chosenGrade;
const B = shared.beam;
const E = shared.e * 1000;
const NU = shared.nu;

type Support = { nodeId: number; rx: boolean; ry: boolean; rz: boolean; rrx: boolean; rry: boolean; rrz: boolean; dx?: number; dy?: number };
type Nodal = { nodeId: number; fx: number; fy: number };
export type Mesh = { xy: number[]; cells: number[]; supports: Support[]; loads: Nodal[]; thickness: number; corner?: number; farX?: number };

const L_THICKNESS = 1;

const inertia = () => (2 * B.thickness * B.halfDepth ** 3) / 3;

/** Timoshenko–Goodier stresses (σxx, σyy, σxy), x from the loaded end. */
export function beamStress(x: number, y: number): [number, number, number] {
  const i = inertia();
  return [(-B.load * x * y) / i, 0, (-B.load / (2 * i)) * (B.halfDepth ** 2 - y * y)];
}

export function beamDisplacement(x: number, y: number): [number, number] {
  const [p, i, l, c] = [B.load, inertia(), B.length, B.halfDepth];
  const g = E / (2 * (1 + NU));
  const u = (-p * x * x * y) / (2 * E * i) - (NU * p * y ** 3) / (6 * E * i) + (p * y ** 3) / (6 * i * g) + ((p * l * l) / (2 * E * i) - (p * c * c) / (2 * i * g)) * y;
  const v = (NU * p * x * y * y) / (2 * E * i) + (p * x ** 3) / (6 * E * i) - (p * l * l * x) / (2 * E * i) + (p * l ** 3) / (3 * E * i);
  return [u, v];
}

const GAUSS: [number, number][] = [[-Math.sqrt(0.6), 5 / 9], [0, 8 / 9], [Math.sqrt(0.6), 5 / 9]];
const free = (nodeId: number): Support => ({ nodeId, rx: false, ry: false, rz: true, rrx: true, rry: true, rrz: false });

/** Port of the native test's cantilever: 5n × n shells, exact displacements held at x = L, parabolic shear at x = 0. */
export function cantilever(n: number): Mesh {
  const [nx, ny] = [5 * n, n];
  const xy: number[] = [];
  const lat: number[][] = [];
  let id = 1;
  for (let i = 0; i <= nx; i++) {
    lat.push([]);
    for (let j = 0; j <= ny; j++) {
      xy.push(B.length * (i / nx), B.halfDepth * (2 * (j / ny) - 1));
      lat[i].push(id++);
    }
  }
  const cells: number[] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) cells.push(lat[i][j] - 1, lat[i + 1][j] - 1, lat[i + 1][j + 1] - 1, lat[i][j + 1] - 1);
  const supports: Support[] = [];
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
    const k = lat[i][j];
    const s = free(k);
    if (i === nx) {
      const [u, v] = beamDisplacement(xy[2 * k - 2], xy[2 * k - 1]);
      Object.assign(s, { rx: true, ry: true, dx: u, dy: v });
    }
    supports.push(s);
  }
  const loads: Nodal[] = [];
  for (let j = 0; j < ny; j++) {
    const [ya, yb] = [B.halfDepth * ((2 * j) / ny - 1), B.halfDepth * ((2 * (j + 1)) / ny - 1)];
    let [fa, fb] = [0, 0];
    for (const [s, w] of GAUSS) {
      const y = 0.5 * (ya + yb) + 0.5 * (yb - ya) * s;
      const q = -beamStress(0, y)[2] * B.thickness * w * 0.5 * (yb - ya);
      fa += q * 0.5 * (1 - s);
      fb += q * 0.5 * (1 + s);
    }
    loads.push({ nodeId: lat[0][j], fx: 0, fy: fa }, { nodeId: lat[0][j + 1], fx: 0, fy: fb });
  }
  return { xy, cells, supports, loads, thickness: B.thickness };
}

const LAMBDA = validation.observations.lambda;
const ALPHA = 0.75 * Math.PI;
const C2 = -Math.cos((LAMBDA + 1) * ALPHA) / Math.cos((LAMBDA - 1) * ALPHA);

/** Williams' symmetric field of the 270° corner, global (σxx, σyy, σxy). */
export function cornerStress(x: number, y: number): [number, number, number] {
  const l = LAMBDA;
  const r = Math.max(Math.hypot(x, y), 1e-300);
  let th = Math.atan2(y, x);
  if (th < -0.5 * Math.PI) th += 2 * Math.PI;
  const t = th - 0.25 * Math.PI;
  const rl = r ** (l - 1);
  const [a, b] = [(l + 1) * t, (l - 1) * t];
  const st = l * (l + 1) * rl * (Math.cos(a) + C2 * Math.cos(b));
  const srt = l * rl * ((l + 1) * Math.sin(a) + C2 * (l - 1) * Math.sin(b));
  const sr = rl * ((l + 1 - (l + 1) ** 2) * Math.cos(a) + (l + 1 - (l - 1) ** 2) * C2 * Math.cos(b));
  const [c, s] = [Math.cos(th), Math.sin(th)];
  return [sr * c * c + st * s * s - 2 * srt * s * c, sr * s * s + st * c * c + 2 * srt * s * c, (sr - st) * s * c + srt * (c * c - s * s)];
}

/** Port of the native test's L-shaped plate: n × n per unit square, graded as s^g toward the corner. */
export function lShape(n: number, grade: number): Mesh {
  const m = 2 * n;
  const coord = (i: number) => { const s = i / n - 1; return Math.sign(s) * Math.abs(s) ** grade; };
  const lat: number[][] = Array.from({ length: m + 1 }, () => new Array(m + 1).fill(0));
  const xy: number[] = [];
  let id = 1;
  for (let i = 0; i <= m; i++) for (let j = 0; j <= m; j++) {
    if (i < n && j < n) continue;
    xy.push(coord(i), coord(j));
    lat[i][j] = id++;
  }
  const cells: number[] = [];
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
    if (i < n && j < n) continue;
    cells.push(lat[i][j] - 1, lat[i + 1][j] - 1, lat[i + 1][j + 1] - 1, lat[i][j + 1] - 1);
  }
  const corner = lat[n][n];
  const farX = lat[m][n];
  const supports: Support[] = [];
  for (let k = 1; k < id; k++) supports.push({ ...free(k), rx: k === corner, ry: k === corner || k === farX });
  const edges: [[number, number], [number, number]][] = [];
  for (let i = 0; i < m; i++) {
    edges.push([[lat[i][m], lat[i + 1][m]], [0, 1]]);
    edges.push([[lat[m][i + 1], lat[m][i]], [1, 0]]);
  }
  for (let i = n; i < m; i++) {
    edges.push([[lat[i + 1][0], lat[i][0]], [0, -1]]);
    edges.push([[lat[0][i], lat[0][i + 1]], [-1, 0]]);
  }
  const f = new Map<number, [number, number]>();
  for (const [[a, b], nrm] of edges) {
    const [xa, ya, xb, yb] = [xy[2 * a - 2], xy[2 * a - 1], xy[2 * b - 2], xy[2 * b - 1]];
    const len = Math.hypot(xb - xa, yb - ya);
    for (const [g, w] of GAUSS) {
      const s = cornerStress(0.5 * (xa + xb) + 0.5 * (xb - xa) * g, 0.5 * (ya + yb) + 0.5 * (yb - ya) * g);
      const tr = [s[0] * nrm[0] + s[2] * nrm[1], s[2] * nrm[0] + s[1] * nrm[1]];
      for (const [node, sh] of [[a, 0.5 * (1 - g)], [b, 0.5 * (1 + g)]] as const) {
        const e = f.get(node) ?? [0, 0];
        e[0] += tr[0] * w * 0.5 * len * sh;
        e[1] += tr[1] * w * 0.5 * len * sh;
        f.set(node, e);
      }
    }
  }
  const loads = [...f.keys()].sort((p, q) => p - q).map((k) => ({ nodeId: k, fx: f.get(k)![0], fy: f.get(k)![1] }));
  return { xy, cells, supports, loads, thickness: L_THICKNESS, corner, farX };
}

export function wire(mesh: Mesh) {
  const nodes: Record<string, unknown> = {};
  for (let k = 0; k < mesh.xy.length / 2; k++) nodes[k + 1] = { id: k + 1, x: mesh.xy[2 * k], y: mesh.xy[2 * k + 1], z: 0 };
  const quads: Record<string, unknown> = {};
  for (let e = 0; e < mesh.cells.length / 4; e++) quads[e + 1] = { id: e + 1, nodes: mesh.cells.slice(4 * e, 4 * e + 4).map((v) => v + 1), materialId: 1, thickness: mesh.thickness };
  const supports: Record<string, unknown> = {};
  mesh.supports.forEach((s, i) => { supports[i + 1] = s; });
  return {
    nodes, materials: { 1: { id: 1, e: shared.e, nu: NU } }, sections: {}, elements: {}, supports, quads,
    loads: mesh.loads.map((l) => ({ type: 'nodal', data: { nodeId: l.nodeId, fx: l.fx, fy: l.fy, fz: 0, mx: 0, my: 0, mz: 0 } })),
  };
}

export type Estimate = { eta: number; local: (number | null)[] };
type RawEstimate = { errorNorm: number; elements: { elementId: number; localPercent: number | null }[] };

export async function estimate(mesh: Mesh): Promise<Estimate> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  const wasm = await import('../../../lib/wasm/dedaliano_engine.js');
  const raw = wasm.estimate_discretization_3d(wire(mesh)) as RawEstimate;
  if (!Number.isFinite(raw.errorNorm) || raw.elements.length !== mesh.cells.length / 4) throw new Error('estimate failed');
  const local = new Array<number | null>(mesh.cells.length / 4).fill(null);
  for (const e of raw.elements) local[e.elementId - 1] = e.localPercent;
  return { eta: raw.errorNorm, local };
}

export type Row = { elements: number; stressNorm: number; estimated: number; true: number; effectivity: number };

/** The native test's row for a problem, mesh and grading. */
export function native(problem: Problem, n: number, grade = 1): Row {
  const o = validation.observations;
  const run = problem === 'beam' ? o.beam : o.lShape.find((r) => r.grade === grade)!;
  const k = run.meshes.findIndex((m) => m === n);
  if (k < 0) throw new Error(`no native row for ${problem} at ${n}`);
  return run.rows[k];
}

export const PENALTY = 1e4;

/** The L-shaped plate in PRO: four-node shells, out-of-plane and rigid restraints as springs scaled to the plate, the corner tractions as nodal forces. */
export function editorModel(n: number, grade: number, label: string, loadCase: string) {
  const mesh = lShape(n, grade);
  const t = mesh.thickness;
  const [membrane, bending] = [PENALTY * E * t, (PENALTY * E * t ** 3) / 12];
  return {
    m: 'pro', nm: label, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: Array.from({ length: mesh.xy.length / 2 }, (_, k) => [k + 1, mesh.xy[2 * k], mesh.xy[2 * k + 1], 0]),
    mt: [[1, label, shared.e, NU, 0]],
    sc: [], e: [],
    qu: Array.from({ length: mesh.cells.length / 4 }, (_, e) => [e + 1, mesh.cells.slice(4 * e, 4 * e + 4).map((v) => v + 1), 1, t]),
    s: mesh.supports.map((s, i) => {
      const opt: Record<string, number> = { kz: membrane, Rx: bending, Ry: bending };
      if (s.rx) opt.kx = membrane;
      if (s.ry) opt.ky = membrane;
      return [i + 1, s.nodeId, 'spring3d', opt];
    }),
    l: mesh.loads.map((l, i) => ({ type: 'nodal3d', data: { id: i + 1, nodeId: l.nodeId, fx: l.fx, fy: l.fy, fz: 0, mx: 0, my: 0, mz: 0, caseId: 1 } })),
    lc: [{ id: 1, name: loadCase, type: 'live' }],
    ni: [mesh.xy.length / 2 + 1, 2, 1, 1, mesh.supports.length + 1, mesh.loads.length + 1, 2, 1, 1, mesh.cells.length / 4 + 1],
    _: { autoSolve: true },
  };
}
