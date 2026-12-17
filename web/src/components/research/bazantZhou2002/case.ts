import { dropStepsPerPeriod, g, impact as IMPACT, page, tower as TOWER } from '../../../../../engine/tests/benchmarks/bazant_zhou_2002.json';
import paperData from '../../../../../research/case-studies/bazant-zhou-2002/reference-results/paper-data.json';
import replayData from '../../../../../research/case-studies/bazant-zhou-2002/results/stabileo_results.json';

export const replay = replayData;
export const G = g;
export const PRINTED = paperData.printed;
export const RANGES = page.ranges as { massT: [number, number]; fallM: [number, number]; stiffnessGNm: [number, number]; nFloors: [number, number] };
export const FRAMES = page.frames;
export const DEFORM_SCALE = page.deformScale;
export const IMPACT_NODE = TOWER.impactNode;
export const TOTAL_MASS = TOWER.totalMassKg;
export const IMPULSE = TOWER.impulseKNs;
export const TOWER_SOLVER = TOWER.solver;
export const NODE_COUNT = Object.keys(TOWER.solver.nodes).length;
export const HEIGHTS = Array.from({ length: NODE_COUNT }, (_, i) => (TOWER.solver.nodes as Record<string, { y: number }>)[String(i + 1)].y);
export const IMPACT_DT = IMPACT.timeStep;
export const IMPACT_STEPS = IMPACT.nSteps;
export const FIRST_SWING_S = TOWER.firstSwingS;
/** Bending stiffness of the tower, kN·m² (E in MPa times I). */
export const EI = TOWER.solver.materials['1'].e * 1000 * TOWER.solver.sections['1'].iz;

export type Settings = { massT: number; fallM: number; stiffnessGNm: number; node: number };
export const DEFAULT: Settings = {
  massT: PRINTED.impact.massKg / 1000,
  fallM: PRINTED.impact.fallM,
  stiffnessGNm: PRINTED.impact.stiffnessNPerM / 1e9,
  node: IMPACT_NODE,
};

const sig10 = (v: number) => Number(v.toPrecision(10)) + 0;

/** model.py's fall: a truss of axial stiffness C under a mass, a pulse 2 m v / dt at t = 0 and the weight throughout. */
export function dropInput(massKg: number, fallM: number, stiffness: number) {
  const massT = massKg / 1000;
  const k = stiffness / 1000;
  const v = Math.sqrt(2 * G * fallM);
  const period = 2 * Math.PI * Math.sqrt(massKg / stiffness);
  const dt = sig10(period / dropStepsPerPeriod);
  const steps = Math.floor((dropStepsPerPeriod * 3) / 5);
  const weight = -massT * G;
  const pulse = (-2 * massT * v) / dt;
  return {
    solver: {
      nodes: { 1: { id: 1, x: 0, y: 0 }, 2: { id: 2, x: 0, y: 1 } },
      materials: { 1: { id: 1, e: k / 1000, nu: 0.3 } },
      sections: { 1: { id: 1, a: 1, iz: 1 } },
      elements: { 1: { id: 1, type: 'truss', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false } },
      supports: { 1: { id: 1, nodeId: 1, type: 'pinned' }, 2: { id: 2, nodeId: 2, type: 'rollerY' } },
      loads: [],
      masses: { nodal: [{ nodeId: 2, mass: massT }] },
    },
    densities: { 1: 0 },
    timeStep: dt,
    nSteps: steps,
    method: 'newmark',
    forceHistory: [
      { time: 0, loads: [{ nodeId: 2, fx: 0, fy: sig10(weight + pulse), mz: 0 }] },
      { time: dt, loads: [{ nodeId: 2, fx: 0, fy: sig10(weight), mz: 0 }] },
    ],
  };
}

export function impactInput(node: number) {
  return {
    ...IMPACT,
    forceHistory: [
      { time: 0, loads: [{ nodeId: node, fx: sig10((2 * IMPULSE) / IMPACT_DT), fy: 0, mz: 0 }] },
      { time: IMPACT_DT, loads: [{ nodeId: node, fx: 0, fy: 0, mz: 0 }] },
    ],
  };
}

/** Eq. 1: the elastic overload of the fall, P/P0 = 1 + sqrt(1 + 2 C h / (m g)). */
export const overload = (massKg: number, fallM: number, stiffness: number) => 1 + Math.sqrt(1 + (2 * stiffness * fallM) / (massKg * G));
/** Energy released by a fall through one storey and by the buckle of the next (Eq. 3), GN·m. */
export const release = (massKg: number, fallM: number) => (2 * massKg * G * fallM) / 1e9;
export const freeFall = (topM: number, heapM: number) => Math.sqrt((2 * (topM - heapM)) / G);
/** Appendix II: the horizontal reaction of the pivoting upper part, 3/8 m g sin 2θ (MN). */
export const pivotForce = (massKg: number, thetaDeg: number) => ((3 / 8) * massKg * G * Math.sin((2 * thetaDeg * Math.PI) / 180)) / 1e6;
export const plasticShear = (columns: number, mpMNm: number, h1: number) => (columns * 2 * mpMNm) / h1;

export type Wasm = {
  solve_2d: (input: unknown) => unknown;
  solve_modal_2d: (json: string, n: number) => string;
  solve_time_history_2d: (json: string) => string;
};

export async function wasm(): Promise<Wasm> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  return (await import('../../../lib/wasm/dedaliano_engine.js')) as unknown as Wasm;
}

type History = { nodeHistories: { nodeId: number; ux: number[]; uz: number[] }[]; timeSteps: number[] };

export type Drop = { overload: number; uz: number[]; dt: number; peak: number };

export function runDrop(w: Wasm, massKg: number, fallM: number, stiffness: number): Drop {
  const input = dropInput(massKg, fallM, stiffness);
  const r = JSON.parse(w.solve_time_history_2d(JSON.stringify(input))) as History;
  const uz = r.nodeHistories.find((h) => h.nodeId === 2)?.uz;
  if (!uz?.length) throw new Error('fall: no history');
  const peak = Math.min(0, ...uz);
  return { overload: (-peak * (stiffness / 1000)) / ((massKg / 1000) * G), uz, dt: input.timeStep, peak };
}

export type Impact = { node: number; period: number; stiffness: number; meqFraction: number; nodeUx: number[]; topUx: number[]; frames: number[][]; firstSwing: number };

export function runImpact(w: Wasm, node: number): Impact {
  const modal = JSON.parse(w.solve_modal_2d(JSON.stringify({ solver: TOWER_SOLVER, densities: TOWER.densities }), 1)) as { modes: { period: number }[] };
  const period = modal.modes?.[0]?.period;
  if (!(period > 0)) throw new Error('tower: no modes');
  const s = w.solve_2d({ ...TOWER_SOLVER, loads: [{ type: 'nodal', data: { nodeId: node, fx: 1, fy: 0, mz: 0 } }] }) as { displacements: { nodeId: number; ux: number }[] };
  const ux = s.displacements?.find((d) => d.nodeId === node)?.ux;
  if (!ux) throw new Error('tower: no static solution');
  const stiffness = 1000 / ux;
  const omega = (2 * Math.PI) / period;
  const r = JSON.parse(w.solve_time_history_2d(JSON.stringify(impactInput(node)))) as History;
  const all = Array.from({ length: NODE_COUNT }, (_, i) => r.nodeHistories.find((h) => h.nodeId === i + 1)?.ux ?? new Array<number>(r.timeSteps.length).fill(0));
  const steps = r.timeSteps.length - 1;
  const frames = Array.from({ length: FRAMES + 1 }, (_, k) => all.map((h) => h[Math.floor((k * steps) / FRAMES)]));
  const first = Math.round(FIRST_SWING_S / IMPACT_DT);
  const nodeUx = all[node - 1];
  return {
    node, period, stiffness, meqFraction: stiffness / (omega * omega) / TOTAL_MASS, nodeUx, topUx: all[NODE_COUNT - 1], frames,
    firstSwing: Math.max(...nodeUx.slice(0, first + 1).map(Math.abs)),
  };
}

export function replayImpact(): Impact {
  const t = replay.tower;
  const frames = t.frames as number[][];
  return { node: IMPACT_NODE, period: t.periods[0], stiffness: t.stiffness, meqFraction: t.meqFraction, nodeUx: frames.map((f) => f[IMPACT_NODE - 1]), topUx: frames.map((f) => f[NODE_COUNT - 1]), frames, firstSwing: t.firstSwing };
}

export function replayDrop(): Drop {
  const d = replay.drop;
  const input = dropInput(DEFAULT.massT * 1000, DEFAULT.fallM, DEFAULT.stiffnessGNm * 1e9);
  return { overload: d.overload, uz: d.uz, dt: input.timeStep * d.stride, peak: Math.min(...d.uz) };
}

export const clamp = (v: unknown, [lo, hi]: [number, number]) => {
  const x = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : null;
};
