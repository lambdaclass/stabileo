import shared from '../../../../../engine/tests/benchmarks/menun_der_kiureghian_2000b.json';
import validation from '../../../../../research/benchmarks/menun-der-kiureghian-2000b/VALIDATION.json';
import type { SolverInput3D } from '../../../lib/engine/types-3d';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export const native = validation.observations;
export const G = 9.81;
export type Vec3 = [number, number, number];
type Displacement = { nodeId: number; ux: number; uy: number; uz: number; rx: number; ry: number; rz: number };
type Mode = { omega: number; period: number; participationX: number; participationY: number; massRatioX: number; massRatioY: number; displacements: Displacement[] };
type Engine = typeof import('../../../lib/engine/wasm-solver');

export function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Port of the native generator: Clough–Penzien noise as cosines with random phases under a Jennings envelope. */
export function records(): [Float64Array, Float64Array][] {
  const r = shared.records;
  const fr = r.frequencies;
  const df = (fr.to - fr.from) / (fr.count - 1);
  const omegas = Array.from({ length: fr.count }, (_, k) => 2 * Math.PI * (fr.from + df * k));
  const [wg, zg, wf, zf] = [2 * Math.PI * r.groundFrequencyHz, r.groundDamping, 2 * Math.PI * r.highPassHz, r.highPassDamping];
  const amp = omegas.map((w) => {
    const [g, h] = [(w / wg) ** 2, (w / wf) ** 2];
    return Math.sqrt((1 + 4 * zg * zg * g) / ((1 - g) ** 2 + 4 * zg * zg * g) * h * h / ((1 - h) ** 2 + 4 * zf * zf * h));
  });
  const variance = amp.reduce((s, a) => s + a * a, 0) / 2;
  const e = r.envelope;
  const envelope = (t: number) => (t < e.rise ? (t / e.rise) ** 2 : t <= e.strongEnd ? 1 : Math.exp(-e.decay * (t - e.strongEnd)));
  const next = mulberry32(r.seed);
  const one = (rms: number) => {
    const scale = (rms * G) / Math.sqrt(variance);
    const phases = omegas.map(() => 2 * Math.PI * next());
    const out = new Float64Array(r.steps + 1);
    for (let n = 0; n <= r.steps; n++) {
      const t = n * r.dt;
      let s = 0;
      for (let k = 0; k < omegas.length; k++) s += amp[k] * Math.cos(omegas[k] * t + phases[k]);
      out[n] = envelope(t) * scale * s;
    }
    return out;
  };
  return Array.from({ length: r.count }, () => { const x = one(r.rmsG); const y = one(r.rmsG * r.minorRatio); return [x, y] as [Float64Array, Float64Array]; });
}

/** Newmark average acceleration on a unit-mass oscillator under −a_g, as the engine integrates. */
export function oscillator(ag: Float64Array, omega: number, xi: number, dt: number): Float64Array {
  const [k, c] = [omega * omega, 2 * xi * omega];
  let [u, v, a] = [0, 0, -ag[0]];
  const out = new Float64Array(ag.length);
  for (let n = 1; n < ag.length; n++) {
    const us = u + dt * v + dt * dt * 0.25 * a;
    const vs = v + dt * 0.5 * a;
    const an = (-ag[n] - c * vs - k * us) / (1 + c * 0.5 * dt + k * 0.25 * dt * dt);
    u = us + 0.25 * dt * dt * an;
    v = vs + 0.5 * dt * an;
    a = an;
    out[n] = u;
  }
  return out;
}

export const peak = (v: ArrayLike<number>) => { let p = 0; for (let i = 0; i < v.length; i++) p = Math.max(p, Math.abs(v[i])); return p; };

export function rho(wi: number, wj: number, xi: number, xj: number) {
  const r = wj / wi;
  return (8 * Math.sqrt(xi * xj) * (xi + r * xj) * r ** 1.5) / ((1 - r * r) ** 2 + 4 * xi * xj * r * (1 + r * r) + 4 * (xi * xi + xj * xj) * r * r);
}

export type Modes = { omega: number[]; period: number[]; xi: number[]; gamma: [number[], number[]]; forces: Vec3[]; massRatio: [number, number]; shapes: Displacement[][] };

export function rayleigh(omega: number[]) {
  const a1 = (2 * shared.damping) / (omega[0] + omega[1]);
  const a0 = a1 * omega[0] * omega[1];
  return omega.map((w) => a0 / (2 * w) + (a1 * w) / 2);
}

const asMap = <T>(data: Record<string, T>) => new Map(Object.entries(data).map(([id, v]) => [Number(id), structuredClone(v)]));

export function model(opts: { loads?: boolean; imposed?: Displacement[] } = {}): SolverInput3D {
  const supports = asMap(shared.solver.supports) as unknown as Map<number, Record<string, unknown>>;
  if (opts.imposed) {
    supports.clear();
    for (const d of opts.imposed) supports.set(d.nodeId, { nodeId: d.nodeId, rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true, dx: d.ux, dy: d.uy, dz: d.uz, drx: d.rx, dry: d.ry, drz: d.rz });
  }
  return {
    nodes: asMap(shared.solver.nodes), materials: asMap(shared.solver.materials), sections: asMap(shared.solver.sections),
    elements: new Map(Object.values(shared.solver.elements).map((e) => [e.id, { releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false, ...e, type: 'frame' as const }])),
    supports: supports as unknown as SolverInput3D['supports'],
    loads: opts.loads ? structuredClone(shared.solver.loads) : [],
  } as unknown as SolverInput3D;
}

const densities = () => new Map(Object.entries(shared.densities).map(([k, v]) => [Number(k), v]));
const pick = (f: Record<string, number>): Vec3 => [f.nStart, f.myStart, f.mzStart];
const target = () => (shared.solver.elements as Record<string, { nodeI: number; nodeJ: number }>)[String(shared.targetColumn)];

export async function engine(): Promise<Engine> {
  const e = await import('../../../lib/engine/wasm-solver');
  await e.initSolver();
  return e;
}

/** The engine's modes and, per mode, the target column's base forces under the imposed shape. */
export function modes(e: Engine): Modes {
  const modal = e.solveModal3D(model(), densities(), shared.numModes) as unknown as { modes: Mode[] };
  if (modal.modes.length !== shared.numModes) throw new Error('modal');
  const forces = modal.modes.map((m) => {
    const out = e.solve3D(model({ imposed: m.displacements })) as unknown as { elementForces: Record<string, number>[] };
    return pick(out.elementForces.find((f) => f.elementId === shared.targetColumn)!);
  });
  const omega = modal.modes.map((m) => m.omega);
  return {
    omega, period: modal.modes.map((m) => m.period), xi: rayleigh(omega),
    gamma: [modal.modes.map((m) => m.participationX), modal.modes.map((m) => m.participationY)], forces,
    massRatio: [modal.modes.reduce((s, m) => s + m.massRatioX, 0), modal.modes.reduce((s, m) => s + m.massRatioY, 0)],
    shapes: modal.modes.map((m) => m.displacements),
  };
}

export function meanSpectra(m: Modes, recs: [Float64Array, Float64Array][]): [number[], number[]] {
  const dt = shared.records.dt;
  return [0, 1].map((d) => m.omega.map((w, i) => recs.reduce((s, r) => s + peak(oscillator(r[d], w, m.xi[i], dt)), 0) / recs.length)) as [number[], number[]];
}

/** CQC response covariance of (N, My, Mz) with each mode's damping; directions listed in `dirs` are summed. */
export function covariance(m: Modes, sd: [number[], number[]], dirs = [0, 1]): number[][] {
  const n = m.omega.length;
  const x = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const d of dirs) {
    const r = (a: number, i: number) => m.forces[i][a] * m.gamma[d][i] * sd[d][i];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const p = rho(m.omega[i], m.omega[j], m.xi[i], m.xi[j]);
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) x[a][b] += p * r(a, i) * r(b, j);
    }
  }
  return x;
}

/** Base forces of the target column from its top node's motion: the engine's stiffness of that column alone. */
export function columnStiffness(e: Engine): number[][] {
  const el = target();
  const k = [0, 1, 2].map(() => new Array(6).fill(0));
  const nodes = shared.solver.nodes as Record<string, unknown>;
  for (let dof = 0; dof < 6; dof++) {
    const d = [0, 0, 0, 0, 0, 0];
    d[dof] = 1;
    const input = {
      nodes: new Map([[el.nodeI, structuredClone(nodes[el.nodeI])], [el.nodeJ, structuredClone(nodes[el.nodeJ])]]),
      materials: asMap(shared.solver.materials), sections: asMap(shared.solver.sections),
      elements: new Map([[shared.targetColumn, { releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false, ...structuredClone(el), type: 'frame' }]]),
      supports: new Map([
        [el.nodeI, { nodeId: el.nodeI, rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true }],
        [el.nodeJ, { nodeId: el.nodeJ, rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true, dx: d[0], dy: d[1], dz: d[2], drx: d[3], dry: d[4], drz: d[5] }],
      ]),
      loads: [],
    } as unknown as SolverInput3D;
    const out = e.solve3D(input) as unknown as { elementForces: Record<string, number>[] };
    pick(out.elementForces[0]).forEach((v, row) => { k[row][dof] = v; });
  }
  return k;
}

type History = { nodeId: number; ux: number[]; uy: number[]; uz: number[]; rx: number[]; ry: number[]; rz: number[] };

/** The engine's time history under one record pair: every node's motion, and the target column's base forces at every step. */
export function timeHistory(e: Engine, k: number[][], rec: [Float64Array, Float64Array]): { forces: Vec3[]; histories: Map<number, History> } {
  const r = shared.records;
  const out = e.solveTimeHistory3D({ solver: model(), densities: Object.fromEntries(densities()), timeStep: r.dt, nSteps: r.steps, dampingXi: shared.damping, groundAccelX: Array.from(rec[0]), groundAccelY: Array.from(rec[1]) }) as { nodeHistories: History[] };
  const histories = new Map(out.nodeHistories.map((h) => [h.nodeId, h]));
  const h = histories.get(target().nodeJ)!;
  const forces = h.ux.map((_, n) => {
    const u = [h.ux[n], h.uy[n], h.uz[n], h.rx[n], h.ry[n], h.rz[n]];
    return [0, 1, 2].map((row) => u.reduce((s, v, d) => s + k[row][d] * v, 0)) as Vec3;
  });
  return { forces, histories };
}

export function gravityAxial(e: Engine): number {
  const out = e.solve3D(model({ loads: true })) as unknown as { elementForces: Record<string, number>[] };
  return out.elementForces.find((f) => f.elementId === shared.targetColumn)!.nStart;
}

export type SectionCheck = { biaxial(pu: number, mx: number, my: number): Float64Array; free(): void };

export async function section(): Promise<SectionCheck> {
  const { cirsoc201Engine } = await import('../../../lib/engine/codes/argentina/cirsoc201-engine');
  const s = shared.section;
  const [b, h] = [s.width, s.depth];
  const [ex, ey] = [b / 2 - s.cover, h / 2 - s.cover];
  const area = (Math.PI * s.barDiameter ** 2) / 4;
  const per = s.bars / 4;
  const bars: number[] = [];
  for (let k = 0; k < per; k++) {
    const t = k / per;
    bars.push(-ex + 2 * ex * t, -ey, area, ex, -ey + 2 * ey * t, area, ex - 2 * ex * t, ey, area, -ex, ey - 2 * ey * t, area);
  }
  const Section = cirsoc201Engine('Section');
  return new Section(new Float64Array([-b / 2, -h / 2, b / 2, -h / 2, b / 2, h / 2, -b / 2, h / 2]), new Uint32Array([0, 4]), new Float64Array(), new Float64Array(bars), new Float64Array([s.fc, s.fy, 200e9, s.edition, 0, 1]));
}

export function utilisation(sec: SectionCheck, gravity: number, seismic: Vec3) {
  const q = shared.behaviourFactor;
  return sec.biaxial(-(gravity + seismic[0] / q) * 1e3, (seismic[1] / q) * 1e3, (seismic[2] / q) * 1e3)[0];
}

export function sphere(rows: number): Vec3[] {
  const out: Vec3[] = [];
  for (let a = 0; a <= rows; a++) {
    const t = (Math.PI * a) / rows;
    const ring = a === 0 || a === rows ? 1 : 2 * rows;
    for (let b = 0; b < ring; b++) { const p = (2 * Math.PI * b) / ring; out.push([Math.cos(t), Math.sin(t) * Math.cos(p), Math.sin(t) * Math.sin(p)]); }
  }
  return out;
}

export function supportPoint(x: number[][], u: Vec3): Vec3 {
  const xu = [0, 1, 2].map((a) => x[a][0] * u[0] + x[a][1] * u[1] + x[a][2] * u[2]);
  const h = Math.sqrt(u[0] * xu[0] + u[1] * xu[1] + u[2] * xu[2]);
  return xu.map((v) => v / h) as Vec3;
}

export function corners(p: Vec3): Vec3[] {
  return Array.from({ length: 8 }, (_, s) => p.map((v, a) => ((s >> a) & 1 ? -v : v)) as Vec3);
}

/** The building in Basic 3D with its gravity loads, solved on opening; its modal and spectral analyses run there. */
export function editorModel(label: string, loadCase: string) {
  const s = shared.solver;
  const secs = s.sections as Record<string, { id: number; name: string; a: number; iy: number; iz: number; j: number }>;
  return {
    m: '3d', nm: label, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: Object.values(s.nodes).map((p) => [p.id, p.x, p.y, p.z]),
    mt: [[1, `${label} · columns`, 25000, 0.2, (shared.densities['1'] * G) / 1000], [2, `${label} · beams + floor`, 25000, 0.2, (shared.densities['2'] * G) / 1000]],
    sc: Object.values(secs).map((c) => [c.id, c.name, c.a, c.iz, { iy: c.iy, j: c.j }]),
    e: Object.values(s.elements).map((e) => [e.id, 0, e.nodeI, e.nodeJ, e.materialId, e.sectionId]),
    s: Object.values(s.supports).map((p, i) => [i + 1, p.nodeId, 'fixed3d']),
    l: s.loads.map((l, i) => ({ type: 'nodal3d', data: { id: i + 1, nodeId: l.data.nodeId, fx: 0, fy: 0, fz: l.data.fz, mx: 0, my: 0, mz: 0, caseId: 1 } })),
    lc: [{ id: 1, name: loadCase, type: 'dead' }],
    ni: [Math.max(...Object.values(s.nodes).map((p) => p.id)) + 1, 3, 4, Object.keys(s.elements).length + 1, Object.keys(s.supports).length + 1, s.loads.length + 1, 2, 1],
    _: { autoSolve: true },
  };
}
