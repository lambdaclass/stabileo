import shared from '../../../../../engine/tests/benchmarks/pozzi_der_kiureghian_2015.json';
import type { SolverInput } from '../../../lib/engine/types';
import { compatiblePsd, floorCorrelations, peakFloorAcceleration, pseudoAcceleration, sadek, type Correlations, type FloorSpectrum } from '../spectra/floor';

export const benchmark = shared;
export const spectrum = shared.spectrum as FloorSpectrum;
export const COUNTS = [1, 3, 5, 10, 20, 50];
export const PERIODS = [0.5, 1, 2];
export type Rule = 'cqcRigid' | 'cqc' | 'srssRigid' | 'srss';
export const RULES: Rule[] = ['cqcRigid', 'cqc', 'srssRigid', 'srss'];
type Mode = { omega: number; frequency: number; participationX: number; displacements: { nodeId: number; ux: number }[] };
export type Modal = { modes: Mode[] };
export type Analysis = { corr: Correlations; total: number[]; a: Map<number, number[]> };

const nodes = Object.values(shared.solver.nodes);

export function analyse(modal: Modal, sp: FloorSpectrum = spectrum): Analysis {
  const omega = modal.modes.map(m => m.omega);
  const G = compatiblePsd(sp);
  const corr = floorCorrelations(omega, G, sp.xi);
  const total = omega.map(w => pseudoAcceleration(w, sp) * (1 + sadek(w, sp.xi)));
  const a = new Map(nodes.map(n => [n.id, modal.modes.map(m => (m.displacements.find(d => d.nodeId === n.id)?.ux ?? 0) * m.participationX)]));
  return { corr, total, a };
}

export function pfa(analysis: Analysis, node: number, n: number, rule: Rule, pga = spectrum.pga): number {
  return peakFloorAcceleration(analysis.a.get(node)!, analysis.total, analysis.corr, pga, n, rule.startsWith('cqc'), rule.endsWith('Rigid'));
}

export const stationNode = (fraction: number) => nodes.reduce((best, n) => Math.abs(n.z - fraction * shared.length) < Math.abs(best.z - fraction * shared.length) ? n : best).id;

export function profile(analysis: Analysis, n: number, rule: Rule): [number, number][] {
  return nodes.filter((_, i) => i % 5 === 0).map(node => [pfa(analysis, node.id, n, rule), node.z]);
}

/** EI scaled so that the first period is T1, mass and length unchanged. */
export function model(period = 1): SolverInput {
  const map = <T>(data: Record<string, T>) => new Map(Object.entries(data).map(([id, value]) => [Number(id), structuredClone(value)]));
  const e = shared.solver.materials['1'].e / period ** 2;
  return {
    nodes: map(shared.solver.nodes), materials: new Map([[1, { ...shared.solver.materials['1'], e }]]), sections: map(shared.solver.sections),
    elements: map(shared.solver.elements), supports: map(shared.solver.supports), loads: [], masses: structuredClone(shared.solver.masses),
  } as unknown as SolverInput;
}

export class BenchmarkFailure extends Error {}

export async function recompute(period: number): Promise<Modal> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  const modal = engine.solveModal(model(period), new Map([[1, 0]]), shared.numModes) as unknown as Modal;
  if (modal.modes.length !== shared.numModes) throw new BenchmarkFailure('modal');
  return modal;
}

/** The cantilever in elevation, mode `mode` as displacement, colour the PFA of the chosen rule. */
export function projection(modal: Modal, analysis: Analysis, mode: number, n: number, rule: Rule, amplitude: number) {
  const shape = modal.modes[mode]?.displacements ?? [];
  const peak = Math.max(...shape.map(d => Math.abs(d.ux)), 1e-12);
  return {
    xy: nodes.flatMap(n_ => [n_.x, n_.z]),
    cells: Object.values(shared.solver.elements).flatMap(e => [e.nodeI - 1, e.nodeJ - 1]),
    displacement: nodes.flatMap(n_ => [amplitude * 6 * (shape.find(d => d.nodeId === n_.id)?.ux ?? 0) / peak, 0]),
    values: nodes.map(n_ => n_.id === 1 ? spectrum.pga : pfa(analysis, n_.id, n, rule)),
  };
}
