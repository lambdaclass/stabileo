import shared from '../../../../../engine/tests/benchmarks/menun_der_kiureghian_1998.json';
import type { SolverInput3D } from '../../../lib/engine/types-3d';
import { terms, type Components, type Terms } from '../spectra/multicomponent';

export const benchmark = shared;
export type Response = 'N' | 'My' | 'Mz';
export const RESPONSES: Response[] = ['N', 'My', 'Mz'];
const COMPONENT: Record<Response, number> = { N: 0, My: 4, Mz: 5 };
export const ABUTMENTS = [5e4, 2e5, 1e6];
export const GAMMAS = [0.5, 0.85, 1];

type Displacement = { nodeId: number; ux: number; uy: number; uz: number; rx: number; ry: number; rz: number };
export type Run = { omega: number[]; period: number[]; participationX: number[]; participationY: number[]; perMode: number[][]; modal: { modes: { displacements: Displacement[] }[] } };

export function spectralAcceleration(period: number): number {
  const points = shared.spectrum.points;
  for (let i = 1; i < points.length; i++) {
    if (period <= points[i].period) {
      const t = (period - points[i - 1].period) / (points[i].period - points[i - 1].period);
      return points[i - 1].sa + t * (points[i].sa - points[i - 1].sa);
    }
  }
  return points[points.length - 1].sa;
}

/** Modal maxima of one base response for unit spectra along the structure axes X (r1) and Y (r2). */
export function components(run: Run, response: Response): Components {
  const sd = run.period.map((T, i) => spectralAcceleration(T) * 9.81 / run.omega[i] ** 2);
  const q = run.perMode.map(m => m[COMPONENT[response]]);
  return { r1: q.map((v, i) => v * run.participationX[i] * sd[i]), r2: q.map((v, i) => v * run.participationY[i] * sd[i]) };
}

export const responseTerms = (run: Run, response: Response): Terms => terms(components(run, response), run.omega, shared.xi);

export function model(abutment = 2e5, imposed?: Displacement[]): SolverInput3D {
  const map = <T>(data: Record<string, T>) => new Map(Object.entries(data).map(([id, value]) => [Number(id), structuredClone(value)]));
  const supports = map(shared.solver.supports) as unknown as Map<number, Record<string, unknown>>;
  for (const s of supports.values()) if ('kx' in s) { s.kx = abutment; s.ky = abutment; }
  if (imposed) {
    supports.clear();
    for (const d of imposed) supports.set(d.nodeId, { nodeId: d.nodeId, rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true, dx: d.ux, dy: d.uy, dz: d.uz, drx: d.rx, dry: d.ry, drz: d.rz });
  }
  return {
    nodes: map(shared.solver.nodes), materials: map(shared.solver.materials), sections: map(shared.solver.sections),
    elements: new Map(Object.values(shared.solver.elements).map(e => [e.id, {
      releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false, ...e, type: 'frame' as const,
    }])),
    supports: supports as unknown as SolverInput3D['supports'], loads: [],
  } as SolverInput3D;
}

export class BenchmarkFailure extends Error {}

/** Production WASM modal solve and one imposed-displacement static solve per mode for the column's end forces. */
export async function recompute(abutment: number): Promise<Run> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  const modal = engine.solveModal3D(model(abutment), new Map([[1, shared.densities['1']]]), shared.numModes) as unknown as { modes: { displacements: Displacement[]; omega: number; period: number; participationX: number; participationY: number }[] };
  if (modal.modes.length !== shared.numModes) throw new BenchmarkFailure('modal');
  const perMode = modal.modes.map(mode => {
    const result = engine.solve3D(model(abutment, mode.displacements)) as unknown as { elementForces: Record<string, number>[] };
    const f = result.elementForces.find(e => e.elementId === shared.targetColumn)!;
    return [f.nStart, f.vyStart, f.vzStart, f.mxStart, f.myStart, f.mzStart, f.nEnd, f.vyEnd, f.vzEnd, f.mxEnd, f.myEnd, f.mzEnd];
  });
  return {
    omega: modal.modes.map(m => m.omega), period: modal.modes.map(m => m.period),
    participationX: modal.modes.map(m => m.participationX), participationY: modal.modes.map(m => m.participationY), perMode, modal,
  };
}

/** Plan view of the bridge with a little vertical exaggeration; displacement is the shape of mode `mode`. */
export function projection(run: Run, mode: number, amplitude: number) {
  const nodes = Object.values(shared.solver.nodes);
  const shape = run.modal.modes[mode]?.displacements ?? [];
  const at = (id: number) => shape.find(d => d.nodeId === id);
  const peak = Math.max(...shape.map(d => Math.hypot(d.ux, d.uy)), 1e-12);
  return {
    xy: nodes.flatMap(n => [n.x, n.y + 0.35 * n.z]),
    cells: Object.values(shared.solver.elements).flatMap(e => [nodes.findIndex(n => n.id === e.nodeI), nodes.findIndex(n => n.id === e.nodeJ)]),
    displacement: nodes.flatMap(n => { const d = at(n.id); return [amplitude * 12 * (d?.ux ?? 0) / peak, amplitude * 12 * (d?.uy ?? 0) / peak]; }),
    values: nodes.map(n => { const d = at(n.id); return d ? Math.hypot(d.ux, d.uy) / peak : 0; }),
  };
}
