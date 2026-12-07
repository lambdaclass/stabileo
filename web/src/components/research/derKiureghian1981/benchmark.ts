import type { SolverInput3D } from '../../../lib/engine/types-3d';
import shared from '../../../../../engine/tests/benchmarks/der_kiureghian_1981.json';
import table from '../../../../../research/benchmarks/der-kiureghian-1981/reference-results/paper-table-1.json';
import { calibrateG0, combine, meanSpectrum, type Combination } from '../spectra/rv';

export const benchmark = shared;
export const paperTable = table;
export type Kind = 'displacement' | 'rotation' | 'pseudoAcceleration' | 'angularPseudoAcceleration' | 'storeyShear' | 'storeyTorque';
export const KINDS = shared.responses as Kind[];
export const STOREYS = shared.paper.storeys;
export const DAMPING = [0.02, 0.05, 0.1];
export const ECCENTRICITIES = [0, 0.15, 0.3, 0.6, 1.2];

type NodeDisplacement = { nodeId: number; ux: number; rz: number };
export type Mode = { frequency: number; omega: number; effectiveMassX: number; displacements: NodeDisplacement[] };
export type Modal = { modes: Mode[] };

export type Analysis = {
  omega: number[];
  gamma: number[];
  spectrum: number[];
  peak: number[];
  G0: number;
  responses: Record<Kind, Combination[]>;
};

const p = shared.paper;
const input = { omegaG: p.omegaG, zetaG: p.zetaG, tau: p.tau, cutoffHz: p.cutoffHz, meanPga: p.meanPga, gravity: p.gravity };
const floorNode = (storey: number) => 10 * (storey + 1);
const onXWall = (id: number) => id === 100 || (id < 100 && id % 10 === 1);

/** Mass-normalized floor translations and rotations of each mode, and its participation factor. */
export function floorShapes(modal: Modal): { ux: number[]; rz: number[]; gamma: number; omega: number }[] {
  return modal.modes.map(mode => {
    const at = (s: number) => mode.displacements.find(d => d.nodeId === floorNode(s))!;
    const ux = Array.from({ length: STOREYS }, (_, s) => at(s).ux);
    const rz = Array.from({ length: STOREYS }, (_, s) => at(s).rz);
    const norm = Math.sqrt(ux.reduce((t, v, s) => t + p.mass * v * v + p.mass * p.radiusOfGyration ** 2 * rz[s] ** 2, 0));
    const scaledUx = ux.map(v => v / norm);
    return { ux: scaledUx, rz: rz.map(v => v / norm), gamma: scaledUx.reduce((t, v) => t + p.mass * v, 0), omega: mode.omega };
  });
}

/** Modal maxima R̄_i of one response at one storey (0 = first). */
export function modalResponses(shapes: ReturnType<typeof floorShapes>, spectrum: number[], kind: Kind, storey: number): number[] {
  return shapes.map((mode, i) => {
    const scale = mode.gamma * spectrum[i];
    const w2 = mode.omega ** 2;
    const above = (values: number[]) => values.slice(storey).reduce((t, v) => t + v, 0);
    switch (kind) {
      case 'displacement': return 100 * mode.ux[storey] * scale;
      case 'rotation': return 100 * mode.rz[storey] * scale;
      case 'pseudoAcceleration': return mode.ux[storey] * scale * w2 / p.gravity;
      case 'angularPseudoAcceleration': return mode.rz[storey] * scale * w2;
      case 'storeyShear': return p.mass * above(mode.ux) * scale * w2;
      case 'storeyTorque': return p.mass * p.radiusOfGyration ** 2 * above(mode.rz) * scale * w2;
    }
  });
}

export function analyse(modal: Modal, xi = p.xi): Analysis {
  const shapes = floorShapes(modal);
  const { G0 } = calibrateG0(input);
  const omega = shapes.map(s => s.omega);
  const modal_ = omega.map(w => meanSpectrum(w, xi, input, G0));
  const spectrum = modal_.map(s => s.sd);
  const peak = modal_.map(s => s.p);
  const zeta = omega.map(() => xi);
  const responses = Object.fromEntries(KINDS.map(kind => [kind, Array.from({ length: STOREYS }, (_, s) =>
    combine(modalResponses(shapes, spectrum, kind, s), omega, zeta, peak, p.tau))])) as Record<Kind, Combination[]>;
  return { omega, gamma: shapes.map(s => Math.abs(s.gamma)), spectrum, peak, G0, responses };
}

/** The shared case with the X wall moved to eccentricity e (m). */
export function model(e = p.eccentricity): SolverInput3D {
  const map = <T>(data: Record<string, T>) => new Map(Object.entries(data).map(([id, value]) => [Number(id), structuredClone(value)]));
  const nodes = map(shared.solver.nodes);
  for (const node of nodes.values()) if (onXWall(node.id)) node.y = -e;
  return {
    nodes, materials: map(shared.solver.materials), sections: map(shared.solver.sections),
    elements: new Map(Object.values(shared.solver.elements).map(el => [el.id, {
      ...el, type: el.type as 'frame',
      releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false,
    }])),
    supports: map(shared.solver.supports), loads: [],
    constraints: structuredClone(shared.solver.constraints) as SolverInput3D['constraints'],
    masses: structuredClone(shared.solver.masses),
  };
}

export class BenchmarkFailure extends Error {}

export async function recompute(e: number): Promise<Modal> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  const modal = engine.solveModal3D(model(e), new Map([[1, 0]]), shared.numModes) as unknown as Modal;
  if (modal.modes.length !== shared.numModes || !modal.modes.every((m, i) => Number.isFinite(m.frequency) && m.frequency > (i ? modal.modes[i - 1].frequency : 0))) {
    throw new BenchmarkFailure('modal');
  }
  return modal;
}

/** Oblique view of the walls and floors; values are the CQC (Eq. 31) envelope of each node's X displacement, in cm. */
export function projection(modal: Modal, analysis: Analysis, e: number, amplitude = 1) {
  const shapes = floorShapes(modal);
  const nodes = Object.values(shared.solver.nodes).map(n => ({ ...n, y: onXWall(n.id) ? -e : n.y }));
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  const envelope = (id: number, y: number) => {
    if (id < 10 || id >= 100) return 0;
    const s = Math.floor(id / 10) - 1;
    const r = shapes.map((mode, i) => (mode.ux[s] - y * mode.rz[s]) * mode.gamma * analysis.spectrum[i]);
    return combine(r, analysis.omega, analysis.omega.map(() => p.xi), analysis.peak, p.tau).eq31;
  };
  const cells = Object.values(shared.solver.elements).flatMap(el => [index.get(el.nodeI)!, index.get(el.nodeJ)!]);
  for (let s = 0; s < STOREYS; s++) {
    const f = floorNode(s);
    cells.push(index.get(f + 2)!, index.get(f + 3)!, index.get(f)!, index.get(f + 1)!);
  }
  const u = nodes.map(n => envelope(n.id, n.y));
  return {
    xy: nodes.flatMap(n => [n.x + 0.45 * n.y, n.z + 0.25 * n.y]),
    cells,
    displacement: nodes.flatMap((_, i) => [amplitude * u[i], 0]),
    values: nodes.map((_, i) => 100 * u[i]),
  };
}

export type PublishedRow = {
  id: string; name: string; source: string; unit: string; reference: number; computed: number;
  metric: string; observed: number; tolerance: number; passed: boolean;
};

export const RESPONSE_TOLERANCE = 0.1;
export const FREQUENCY_TOLERANCE = 0.05;
const COLUMN = { eq28: 1, eq31: 2, eq33: 3 } as const;

/** Every number of the paper's Figure 6 and Table I that this page computes, against ours. */
export function publishedRows(modal: Modal, analysis = analyse(modal)): PublishedRow[] {
  const row = (id: string, name: string, source: string, unit: string, reference: number, computed: number, metric: string, tolerance: number): PublishedRow => {
    const observed = metric === 'absolute difference' ? Math.abs(computed - reference) : Math.abs(computed - reference) / Math.abs(reference);
    return { id, name, source, unit, reference, computed, metric, observed, tolerance, passed: observed <= tolerance };
  };
  const rows = table.figure6.frequenciesHz.map((f, i) => row(`f${i + 1}`, `frequency ${i + 1}`, table.figure6.source, 'Hz', f,
    modal.modes[i].frequency, 'absolute difference', FREQUENCY_TOLERANCE));
  const source = `${table.source}; Eqs. (28), (31) and (33) printed as ratios to the simulated mean`;
  for (const kind of KINDS) {
    const { unit, rows: published } = table.responses[kind];
    table.levels.forEach((level, r) => {
      const ours = analysis.responses[kind][level - 1];
      const simulated = published[r][0];
      for (const eq of ['eq28', 'eq31', 'eq33'] as const) {
        rows.push(row(`${kind}-${level}-${eq}`, `${kind} ${level} ${eq}`, source, unit,
          published[r][COLUMN[eq]] * simulated, ours[eq], 'relative difference', RESPONSE_TOLERANCE));
      }
      rows.push(row(`${kind}-${level}-eq26`, `${kind} ${level} eq26`, source, unit, published[r][6],
        ours.eq26, 'relative difference', RESPONSE_TOLERANCE));
    });
  }
  return rows;
}
