import shared from '../../../../../engine/tests/benchmarks/jakobsen_1994.json';
import handData from '../../../../../research/case-studies/jakobsen-1994/reference-results/hand-statics.json';
import paperData from '../../../../../research/case-studies/jakobsen-1994/reference-results/paper-data.json';
import replayData from '../../../../../research/case-studies/jakobsen-1994/results/stabileo_results.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export const hand = handData;
export const paper = paperData;
export const replay = replayData;
export const MESHES: number[] = shared.meshes;
export const SKEWS: number[] = shared.skewsDeg;
export const REPLAY_MESHES: number[] = shared.replayMeshes;
export const SECTION = shared.section;
export const WATER = shared.water;
export type Field = 'tau' | 'error';

/** n elements per edge of every block of NAFEMS's basic mesh, the joint-wall boundary skewed by `skew` degrees, `head` metres of water. */
export type Params = { n: number; skew: number; head: number };
export const defaults = (): Params => ({ n: 1, skew: 0, head: WATER.failureHeadM });

/** Pressure on the tricell faces (kPa) for a head of sea water (m). */
export const pressureAt = (head: number) => (WATER.densityKgM3 * WATER.g * head) / 1000;

type Sub = { block: number; i: number; q: [number, number, number, number] };
export type Mesh = { xy: number[]; triangles: number[]; subs: Sub[] };

const at = (xy: number[], k: number): [number, number] => [xy[2 * k], xy[2 * k + 1]];
function area(xy: number[], poly: number[]): number {
  let a = 0;
  for (let k = 0; k < poly.length; k++) {
    const [p, q] = [at(xy, poly[k]), at(xy, poly[(k + 1) % poly.length])];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

/** The mesh of engine/tests/benchmarks/jakobsen_1994.rs: the blocks refined n × n by bilinear maps, point 4 moved by thickness × tan(skew), shared nodes merged, every small quadrilateral split along its first diagonal. */
export function mesh(n: number, skew: number): Mesh {
  const points: Record<string, [number, number]> = Object.fromEntries(Object.entries(shared.points).map(([k, v]) => [k, [v[0], v[1]]]));
  points[String(shared.movable)][0] += SECTION.thickness * Math.tan((skew * Math.PI) / 180);
  const xy: number[] = [];
  const key = new Map<string, number>();
  const subs: Sub[] = [];
  shared.blocks.forEach((block, b) => {
    const c = block.map((p) => points[String(p)]);
    const ids: number[][] = [];
    for (let i = 0; i <= n; i++) {
      ids.push([]);
      for (let j = 0; j <= n; j++) {
        const [u, v] = [i / n, j / n];
        const w = [(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v];
        const p = [0, 1].map((a) => w.reduce((s, wk, k) => s + wk * c[k][a], 0));
        const k = `${Math.round(p[0] * 1e8)},${Math.round(p[1] * 1e8)}`;
        let id = key.get(k);
        if (id === undefined) {
          id = xy.length / 2;
          xy.push(p[0], p[1]);
          key.set(k, id);
        }
        ids[i].push(id);
      }
    }
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        let q: Sub['q'] = [ids[i][j], ids[i + 1][j], ids[i + 1][j + 1], ids[i][j + 1]];
        if (area(xy, q) < 0) q = [q[0], q[3], q[2], q[1]];
        subs.push({ block: b, i, q });
      }
    }
  });
  const triangles = subs.flatMap(({ q }) => [q[0], q[1], q[2], q[0], q[2], q[3]]);
  return { xy, triangles, subs };
}

function onSegment(p: [number, number], a: number[], b: number[]): boolean {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l2 = dx * dx + dy * dy;
  const cross = dx * (p[1] - a[1]) - dy * (p[0] - a[0]);
  const along = dx * (p[0] - a[0]) + dy * (p[1] - a[1]);
  return Math.abs(cross) <= 1e-9 * Math.max(Math.sqrt(l2), 1) && along >= -1e-9 * l2 && along <= l2 * (1 + 1e-9);
}

const point = (k: number) => (shared.points as Record<string, number[]>)[String(k)];
const FACES = shared.pressureFaces.map(([a, b]) => [point(a), point(b)]);

/** Consistent nodal forces (kN per metre of wall height) of `p` kPa on the tricell faces, per node. */
export function pressureForces(m: Mesh, p: number): [number, number][] {
  const f: [number, number][] = Array.from({ length: m.xy.length / 2 }, () => [0, 0]);
  for (const { q } of m.subs) {
    for (let k = 0; k < 4; k++) {
      const [a, b] = [q[k], q[(k + 1) % 4]];
      if (!FACES.some(([fa, fb]) => onSegment(at(m.xy, a), fa, fb) && onSegment(at(m.xy, b), fa, fb))) continue;
      const [dx, dy] = [m.xy[2 * b] - m.xy[2 * a], m.xy[2 * b + 1] - m.xy[2 * a + 1]];
      for (const node of [a, b]) {
        f[node][0] += (-p * dy) / 2;
        f[node][1] += (p * dx) / 2;
      }
    }
  }
  return f;
}

type Hold = { kind: 'free' | 'mid' | 'fixed' } | { kind: 'normal'; normal: [number, number] };
const SYM = shared.symmetry;
export function holds(m: Mesh): Hold[] {
  const on = (line: typeof SYM.inclined, [x, y]: [number, number]) => Math.abs((x - line.through[0]) * line.normal[0] + (y - line.through[1]) * line.normal[1]) < SYM.tolerance;
  return Array.from({ length: m.xy.length / 2 }, (_, k): Hold => {
    const p = at(m.xy, k);
    const [inclined, end] = [on(SYM.inclined, p), on(SYM.end, p)];
    if (inclined && end) return { kind: 'fixed' };
    if (inclined) return { kind: 'normal', normal: SYM.inclined.normal as [number, number] };
    if (end) return { kind: 'normal', normal: SYM.end.normal as [number, number] };
    return { kind: Math.abs(p[0] - SYM.midspanX) < 1e-6 ? 'mid' : 'free' };
  });
}

/** The native test's plane-stress model: the engine's DKT+CST shell triangles (their membrane is the constant-strain triangle), out-of-plane translation and rotations held, 1 kPa. */
export function wire(m: Mesh) {
  const nodes: Record<string, { id: number; x: number; y: number; z: number }> = {};
  const supports: Record<string, Record<string, number | boolean>> = {};
  const constraints: { type: 'linearMPC'; terms: { nodeId: number; dof: number; coefficient: number }[] }[] = [];
  holds(m).forEach((h, k) => {
    nodes[k + 1] = { id: k + 1, x: m.xy[2 * k], y: m.xy[2 * k + 1], z: 0 };
    supports[k + 1] = { nodeId: k + 1, rx: h.kind === 'mid' || h.kind === 'fixed', ry: h.kind === 'fixed', rz: true, rrx: true, rry: true, rrz: false };
    if (h.kind === 'normal') constraints.push({ type: 'linearMPC', terms: [{ nodeId: k + 1, dof: 0, coefficient: h.normal[0] }, { nodeId: k + 1, dof: 1, coefficient: h.normal[1] }] });
  });
  const plates: Record<string, { id: number; nodes: number[]; materialId: number; thickness: number }> = {};
  for (let e = 0; e < m.triangles.length / 3; e++) plates[e + 1] = { id: e + 1, nodes: m.triangles.slice(3 * e, 3 * e + 3).map((v) => v + 1), materialId: 1, thickness: shared.thickness };
  const loads = pressureForces(m, 1).flatMap(([fx, fy], k) => (fx !== 0 || fy !== 0 ? [{ type: 'nodal' as const, data: { nodeId: k + 1, fx, fy, fz: 0, mx: 0, my: 0, mz: 0 } }] : []));
  return { nodes, materials: { 1: { id: 1, e: shared.material.e, nu: shared.material.nu } }, sections: {}, elements: {}, supports, plates, loads, constraints };
}

/** What a run gives for 1 kPa (kN and kN·m per metre of wall height): the first and second columns' readings and centres, the wall-end resultants from the reactions, the estimate, and per triangle the global τxy and the local indicator (%). */
export type Run = {
  first: number; firstX: number; second: number | null; secondX: number | null;
  axial: number; moment: number; eta: number | null; tau: number[]; local: (number | null)[];
};

type RawSolve = { reactions: { nodeId: number; fx: number }[]; plateStresses: { elementId: number; sigmaXx: number; sigmaYy: number; tauXy: number }[] };
type RawEstimate = { relativeError: number | null; elements: { elementId: number; localPercent: number | null }[] };

/** Global τxy of a triangle from the engine's stresses in its own axes (x along its first edge). */
export function globalShear(m: Mesh, e: number, s: { sigmaXx: number; sigmaYy: number; tauXy: number }): number {
  const [a, b] = [at(m.xy, m.triangles[3 * e]), at(m.xy, m.triangles[3 * e + 1])];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [c, sn] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  return (s.sigmaXx - s.sigmaYy) * sn * c + s.tauXy * (c * c - sn * sn);
}

/** A column of wall elements: each small quadrilateral's area-averaged τxy times its share of the thickness, summed (sign: shear carried towards the joint is positive), and its area-weighted centre. */
export function column(m: Mesh, tau: number[], col: number): { shear: number; x: number } {
  let [shear, ax, aa] = [0, 0, 0];
  m.subs.forEach((s, k) => {
    if (s.block !== shared.wallBlock || s.i !== col) return;
    let [ta, at2] = [0, 0];
    for (const e of [2 * k, 2 * k + 1]) {
      const tri = m.triangles.slice(3 * e, 3 * e + 3);
      const a = area(m.xy, tri);
      ta += tau[e] * a;
      at2 += a;
      ax += (a * tri.reduce((sum, v) => sum + m.xy[2 * v], 0)) / 3;
    }
    aa += at2;
    const ys = s.q.map((v) => m.xy[2 * v + 1]);
    shear += (ta / at2) * (Math.max(...ys) - Math.min(...ys));
  });
  return { shear: -shear, x: ax / aa };
}

export function readRun(m: Mesh, n: number, raw: RawSolve, est: RawEstimate): Run {
  const count = m.triangles.length / 3;
  const byId = new Map(raw.plateStresses.map((s) => [s.elementId, s]));
  const tau = Array.from({ length: count }, (_, e) => globalShear(m, e, byId.get(e + 1)!));
  const local = new Array<number | null>(count).fill(null);
  for (const e of est.elements) local[e.elementId - 1] = e.localPercent;
  const first = column(m, tau, 0);
  const second = n > 1 ? column(m, tau, 1) : null;
  const yc = (SECTION.top + SECTION.bottom) / 2;
  let [axial, moment] = [0, (SECTION.halfSpan * SECTION.halfSpan) / 2];
  for (const r of raw.reactions) {
    const [x, y] = at(m.xy, r.nodeId - 1);
    if (Math.abs(x - SECTION.midspanX) < 1e-6) {
      axial += r.fx;
      moment += r.fx * (y - yc);
    }
  }
  const run = { first: first.shear, firstX: first.x, second: second?.shear ?? null, secondX: second?.x ?? null, axial, moment, eta: est.relativeError, tau, local };
  if (![run.first, run.axial, run.moment, ...tau].every(Number.isFinite)) throw new Error('tricell solve failed');
  return run;
}

type Wasm = { solve_3d(input: unknown): unknown; estimate_discretization_3d(input: unknown): unknown };
let engine: Promise<Wasm> | null = null;
async function wasm(): Promise<Wasm> {
  engine ??= (async () => {
    const solver = await import('../../../lib/engine/wasm-solver');
    await solver.initSolver();
    return (await import('../../../lib/wasm/dedaliano_engine.js')) as unknown as Wasm;
  })().catch((error) => {
    engine = null;
    throw error;
  });
  return engine;
}

/** One live run: the engine solves, then estimates its discretization error (Zienkiewicz–Zhu recovery). */
export async function solve(n: number, skew: number): Promise<{ mesh: Mesh; run: Run }> {
  const m = mesh(n, skew);
  const w = await wasm();
  const input = wire(m);
  const raw = w.solve_3d(input) as RawSolve;
  const est = w.estimate_discretization_3d(input) as RawEstimate;
  return { mesh: m, run: readRun(m, n, raw, est) };
}

/** A summary of the native grid (1 kPa): every mesh at every skew. */
export type Summary = { n: number; first: number; firstX: number; second: number | null; secondX: number | null; axial: number; moment: number; eta: number | null };
export function gridRow(skew: number): Summary[] {
  const row = replay.grid.find((g) => g.skewDeg === skew);
  if (!row) throw new Error(`no native row at ${skew}°`);
  return row.runs;
}

/** A precomputed frame: the native run at `n` elements per edge, unskewed. */
export function replayRun(n: number): Run {
  const frame = replay.replay.find((f) => f.n === n);
  if (!frame) throw new Error(`no replay frame at ${n}`);
  return { ...gridRow(0).find((r) => r.n === n)!, tau: frame.tau, local: frame.local };
}

/** The tricell in Professional: the triangles as plates, every node's out-of-plane translation and rotations on stiff springs, the symmetry lines as linear constraints, the pressure at `head` as nodal forces. */
export function editorModel(p: Params, names: { model: string; load: string; material: string }) {
  const m = mesh(p.n, p.skew);
  const input = wire(m);
  const scale = pressureAt(p.head);
  const k = 1e4 * shared.material.e * 1000 * shared.thickness;
  const loads = input.loads.map((l, i) => ({ type: 'nodal3d', data: { ...l.data, fx: l.data.fx * scale, fy: l.data.fy * scale, id: i + 1, caseId: 1 } }));
  const count = m.xy.length / 2;
  const plates = Object.values(input.plates);
  return {
    m: 'pro', nm: names.model, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: Object.values(input.nodes).map((n) => [n.id, n.x, n.y, 0]),
    mt: [[1, names.material, shared.material.e, shared.material.nu, 0]],
    sc: [], e: [],
    pl: plates.map((pl) => [pl.id, pl.nodes, 1, pl.thickness]),
    s: Object.values(input.supports).map((s, i) => {
      const opt: Record<string, number> = { kz: k, Rx: k, Ry: k };
      if (s.rx) opt.kx = k;
      if (s.ry) opt.ky = k;
      return [i + 1, s.nodeId, 'spring3d', opt];
    }),
    l: loads,
    lc: [{ id: 1, name: names.load, type: 'live' }],
    cn: input.constraints,
    ni: [count + 1, 2, 1, 1, count + 1, loads.length + 1, 2, 1, plates.length + 1],
    _: { autoSolve: true },
  };
}
