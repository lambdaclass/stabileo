import {
  baseOverHeight, bulkModulus, defaults as DEFAULTS, densityConcrete, eMpa, gammaConcrete, gammaWater, mesh as MESH, nu, page, terms, units,
} from '../../../../../engine/tests/benchmarks/westergaard_1933.json';
import replayData from '../../../../../research/benchmarks/westergaard-1933/results/stabileo_results.json';

export const replay = replayData;
export const FT = units.ft;
export const G = units.g;
export const GAMMA_W = gammaWater;
export const GAMMA_C = gammaConcrete;
export const RHO_C = densityConcrete;
export const BULK = bulkModulus;
export const SOUND = Math.sqrt((G * BULK) / GAMMA_W);
export const ROWS = MESH.rows;
export const COLUMNS = MESH.columns;
export const TERMS = terms;
export const MODES = page.modes;
export const DEFORM_SCALE = page.deformScale;
export const RANGES = page.ranges as { depthM: [number, number]; period: [number, number]; alpha: [number, number] };
export const PRESETS_FT = page.presetsFt;
export const DEFAULT = { depth: DEFAULTS.depthFt * FT, period: DEFAULTS.period, alpha: DEFAULTS.alpha };
export const FRAMES = 25;
export const LOADS = ['gravity', 'hydrostatic', 'inertia', 'water'] as const;
export type LoadKey = (typeof LOADS)[number];
export type Settings = { depth: number; period: number; alpha: number };

export type Mesh = { xy: number[]; tris: number[]; ids: number[][] };

/** model.py's slice: row j at height H j / N with M + 1 nodes across, a fan of triangles to the crest; node k is index k - 1. */
export function mesh(height: number, rows = ROWS, columns = COLUMNS): Mesh {
  const base = baseOverHeight * height;
  const xy: number[] = [];
  const ids: number[][] = [];
  let nid = 0;
  for (let j = 0; j <= rows; j++) {
    const y = (height * j) / rows;
    const width = base * (1 - j / rows);
    const count = j === rows ? 1 : columns + 1;
    const row: number[] = [];
    for (let i = 0; i < count; i++) {
      nid++;
      xy.push(count > 1 ? (width * i) / columns : 0, y);
      row.push(nid);
    }
    ids.push(row);
  }
  const tris: number[] = [];
  for (let j = 0; j < rows - 1; j++) {
    const [a, b] = [ids[j], ids[j + 1]];
    for (let i = 0; i < columns; i++) tris.push(a[i], a[i + 1], b[i + 1], b[i + 1], b[i], a[i]);
  }
  const last = ids[rows - 1];
  for (let i = 0; i < columns; i++) tris.push(last[i], last[i + 1], ids[rows][0]);
  return { xy, tris, ids };
}

export function solverFor(height: number) {
  const m = mesh(height);
  const base = new Set(m.ids[0]);
  const nodes: Record<string, { id: number; x: number; y: number; z: number }> = {};
  const supports: Record<string, { nodeId: number; rx: boolean; ry: boolean; rz: boolean; rrx: boolean; rry: boolean; rrz: boolean }> = {};
  for (let k = 1; k <= m.xy.length / 2; k++) {
    nodes[k] = { id: k, x: m.xy[2 * k - 2] + 0, y: m.xy[2 * k - 1] + 0, z: 0 };
    const fixed = base.has(k);
    supports[k] = { nodeId: k, rx: fixed, ry: fixed, rz: true, rrx: true, rry: true, rrz: fixed };
  }
  const plates: Record<string, { id: number; nodes: number[]; materialId: number; thickness: number }> = {};
  for (let e = 0; e < m.tris.length / 3; e++) plates[e + 1] = { id: e + 1, nodes: m.tris.slice(3 * e, 3 * e + 3), materialId: 1, thickness: 1 };
  return { nodes, materials: { 1: { id: 1, e: eMpa, nu } }, sections: {}, elements: {}, supports, plates, loads: [] as Nodal[] };
}

export type Nodal = { type: 'nodal'; data: { nodeId: number; fx: number; fy: number; fz: number; mx: number; my: number; mz: number } };

/** The up-stream face, base to crest: [node id, depth below the water surface]. */
export function face(m: Mesh, height: number, rows = ROWS): [number, number][] {
  return Array.from({ length: rows + 1 }, (_, j) => [m.ids[j][0], height - (height * j) / rows] as [number, number]);
}

function shares(column: [number, number][], integrate: (da: number, db: number) => [number, number]): Map<number, number> {
  const out = new Map<number, number>();
  for (let s = 0; s + 1 < column.length; s++) {
    const [na, da] = column[s];
    const [nb, db] = column[s + 1];
    const [toLo, toHi] = integrate(db, da);
    out.set(nb, (out.get(nb) ?? 0) + toLo);
    out.set(na, (out.get(na) ?? 0) + toHi);
  }
  return out;
}

/** Eq. 32: c_n for depth h (m) and period T (s); NaN past resonance of that harmonic. */
export function cn(n: number, h: number, t: number): number {
  return Math.sqrt(1 - (16 * GAMMA_W * h * h) / (n * n * G * BULK * t * t));
}

/** Depth at which c_1 vanishes (Eq. 22: a quarter of the wave length v_s T). */
export const resonanceDepth = (t: number) => (SOUND * t) / 4;

/** Eq. 31 at alpha = 1 (kN per metre of dam), integrated exactly against each face segment's linear shape functions. */
export function waterLoads(column: [number, number][], depth: number, period: number): Map<number, number> {
  const coef = (8 * GAMMA_W * depth) / Math.PI ** 2;
  return shares(column, (da, db) => {
    const length = db - da;
    let a = 0;
    let b = 0;
    for (let k = 0; k < TERMS; k++) {
      const n = 2 * k + 1;
      const kk = (n * Math.PI) / (2 * depth);
      const w = coef / (n * n * cn(n, depth, period));
      const s0 = (Math.cos(kk * da) - Math.cos(kk * db)) / kk;
      const s1 = (-db * Math.cos(kk * db) + da * Math.cos(kk * da)) / kk + (Math.sin(kk * db) - Math.sin(kk * da)) / kk ** 2;
      a += (w * (db * s0 - s1)) / length;
      b += (w * (s1 - da * s0)) / length;
    }
    return [a, b];
  });
}

export function hydrostaticLoads(column: [number, number][]): Map<number, number> {
  return shares(column, (da, db) => {
    const length = db - da;
    return [(GAMMA_W * length * (2 * da + db)) / 6, (GAMMA_W * length * (da + 2 * db)) / 6];
  });
}

/** The body of water of Fig. 3, b = 7/8 sqrt(h y), lumped consistently on the face (tonnes per metre of dam). */
export function addedMass(height: number): { nodeId: number; mass: number; massX: number }[] {
  const m = mesh(height);
  const rho = (GAMMA_W / G) * 0.875 * Math.sqrt(height);
  const out = shares(face(m, height), (da, db) => {
    const length = db - da;
    const i0 = (2 / 3) * (db ** 1.5 - da ** 1.5);
    const i1 = (2 / 5) * (db ** 2.5 - da ** 2.5);
    return [(rho * (db * i0 - i1)) / length, (rho * (i1 - da * i0)) / length];
  });
  return [...out.keys()].sort((p, q) => p - q).filter((k) => out.get(k)! > 0).map((k) => ({ nodeId: k, mass: 0, massX: out.get(k)! }));
}

function weights(m: Mesh): Map<number, number> {
  const out = new Map<number, number>();
  for (let e = 0; e < m.tris.length / 3; e++) {
    const [p, q, r] = [0, 1, 2].map((i) => m.tris[3 * e + i]);
    const [x1, y1, x2, y2, x3, y3] = [m.xy[2 * p - 2], m.xy[2 * p - 1], m.xy[2 * q - 2], m.xy[2 * q - 1], m.xy[2 * r - 2], m.xy[2 * r - 1]];
    const third = (GAMMA_C * 0.5 * Math.abs((x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1))) / 3;
    for (const k of [p, q, r]) out.set(k, (out.get(k) ?? 0) + third);
  }
  return out;
}

function nodal(forces: Map<number, number>, direction: 'x' | 'y'): Nodal[] {
  return [...forces.keys()].sort((p, q) => p - q).map((k) => {
    const v = forces.get(k)! + 0;
    return { type: 'nodal', data: { nodeId: k, fx: direction === 'x' ? v : 0, fy: direction === 'y' ? v : 0, fz: 0, mx: 0, my: 0, mz: 0 } };
  });
}

export function loadCases(height: number, period: number): Record<LoadKey, Nodal[]> {
  const m = mesh(height);
  const column = face(m, height);
  const w = weights(m);
  return {
    gravity: nodal(new Map([...w].map(([k, v]) => [k, -v])), 'y'),
    hydrostatic: nodal(hydrostaticLoads(column), 'x'),
    inertia: nodal(w, 'x'),
    water: nodal(waterLoads(column, height, period), 'x'),
  };
}

/** The paper's closed forms in SI (kN, m, s): pressure, shear and moment at the base per unit alpha. */
export function series(h: number, t: number, count = TERMS) {
  let s1 = 0;
  let q = 0;
  let s4 = 0;
  for (let k = count - 1; k >= 0; k--) {
    const n = 2 * k + 1;
    const c = cn(n, h, t);
    const sign = k % 2 ? -1 : 1;
    s1 += sign / (n * n * c);
    q += 1 / (n ** 3 * c);
    s4 += sign / (n ** 4 * c);
  }
  return {
    p0: ((8 * GAMMA_W * h) / Math.PI ** 2) * s1,
    q0: ((16 * GAMMA_W * h * h) / Math.PI ** 3) * q,
    m0: GAMMA_W * h ** 3 * ((16 * q) / Math.PI ** 3 - (32 / Math.PI ** 4) * s4),
  };
}

/** Eq. 31 over alpha at depth y below the surface (kN/m²). */
export function pressure(h: number, t: number, y: number, count = 4000): number {
  let s = 0;
  for (let k = count - 1; k >= 0; k--) {
    const n = 2 * k + 1;
    s += Math.sin((n * Math.PI * y) / (2 * h)) / (n * n * cn(n, h, t));
  }
  return ((8 * GAMMA_W * h) / Math.PI ** 2) * s;
}

const TON_FT3 = (2000 * units.lbf) / 1000 / FT ** 3;
const root = (h: number, t: number) => Math.sqrt(1 - 0.72 * (h / FT / (1000 * t)) ** 2);
/** Eq. 49 over alpha: the parabola C sqrt(h y), C = 0.0255 ton/ft³ over the root of Eq. 48. */
export const parabola = (h: number, t: number, y: number) => ((0.0255 * TON_FT3) / root(h, t)) * Math.sqrt(h * y);
/** Eq. 50 over alpha: the quadrant of an ellipse, 0.0204 ton/ft³ sqrt(y (2h - y)) over the same root. */
export const ellipse = (h: number, t: number, y: number) => ((0.0204 * TON_FT3) / root(h, t)) * Math.sqrt(y * (2 * h - y));
/** The paper's period of the empty dam, T0 = H² / (2000 B) with feet and seconds (p. 419). */
export const beamPeriod = (h: number) => (h / FT) ** 2 / (2000 * ((baseOverHeight * h) / FT));

export type Static = { ux: number[]; uy: number[]; syy: number[]; reactions: [number, number][]; baseMz: number };
export type Mode = { period: number; ux: number[]; uy: number[] };
export type Run = { depth: number; period: number; statics: Record<LoadKey, Static>; modes: { empty: Mode[]; full: Mode[] } | null };

export type Wasm = { solve_3d: (input: unknown) => unknown; solve_modal_3d: (json: string, n: number) => string };

export async function wasm(): Promise<Wasm> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  return (await import('../../../lib/wasm/dedaliano_engine.js')) as unknown as Wasm;
}

type RawStatic = {
  displacements: { nodeId: number; ux: number; uy: number }[];
  reactions: { nodeId: number; fx: number; fy: number; mz: number }[];
  plateStresses: { elementId: number; sigmaYy: number }[];
};

export function runStatic(w: Wasm, solver: ReturnType<typeof solverFor>, loads: Nodal[]): Static {
  const r = w.solve_3d({ ...solver, loads }) as RawStatic;
  if (!r?.displacements?.length) throw new Error('static solve failed');
  const count = Object.keys(solver.nodes).length;
  const ux = new Array<number>(count).fill(0);
  const uy = new Array<number>(count).fill(0);
  for (const d of r.displacements) { ux[d.nodeId - 1] = d.ux; uy[d.nodeId - 1] = d.uy; }
  const syy = new Array<number>(Object.keys(solver.plates).length).fill(0);
  for (const p of r.plateStresses) syy[p.elementId - 1] = p.sigmaYy;
  const base = Array.from({ length: COLUMNS + 1 }, (_, i) => i + 1);
  const reactions = base.map((k) => { const x = r.reactions.find((y) => y.nodeId === k)!; return [x.fx, x.fy] as [number, number]; });
  const baseMz = r.reactions.filter((x) => x.nodeId <= COLUMNS + 1).reduce((s, x) => s + x.mz, 0);
  return { ux, uy, syy, reactions, baseMz };
}

export function runModes(w: Wasm, solver: ReturnType<typeof solverFor>, added: { nodeId: number; mass: number; massX: number }[] | null): Mode[] {
  const input = { solver: added ? { ...solver, masses: { nodal: added } } : solver, densities: { 1: RHO_C } };
  const r = JSON.parse(w.solve_modal_3d(JSON.stringify(input), MODES)) as { modes: { period: number; displacements: { nodeId: number; ux: number; uy: number }[] }[] };
  const count = Object.keys(solver.nodes).length;
  return r.modes.map((m) => {
    const ux = new Array<number>(count).fill(0);
    const uy = new Array<number>(count).fill(0);
    for (const d of m.displacements) { ux[d.nodeId - 1] = d.ux; uy[d.nodeId - 1] = d.uy; }
    const crest = ux[count - 1] || 1;
    return { period: m.period, ux: ux.map((v) => v / crest), uy: uy.map((v) => v / crest) };
  });
}

/** Everything the page shows for one depth and period: four static solves and the modes with and without the water. */
export function live(w: Wasm, depth: number, period: number, withModes = true): Run {
  const solver = solverFor(depth);
  const cases = loadCases(depth, period);
  const statics = Object.fromEntries(LOADS.map((k) => [k, runStatic(w, solver, cases[k])])) as Record<LoadKey, Static>;
  const modes = withModes ? { empty: runModes(w, solver, null), full: runModes(w, solver, addedMass(depth)) } : null;
  return { depth, period, statics, modes };
}

export function replayRun(): Run {
  const statics = Object.fromEntries(LOADS.map((k) => {
    const s = replay.statics[k];
    return [k, { ux: s.ux, uy: s.uy, syy: s.syy, reactions: s.reactions as [number, number][], baseMz: s.baseMz }];
  })) as Record<LoadKey, Static>;
  return { depth: DEFAULT.depth, period: DEFAULT.period, statics, modes: null };
}

/** Factor of the earthquake loads at frame k: half a cycle, from the up-stream extreme (-1) to the down-stream one (+1). */
export const phase = (k: number, frames = FRAMES) => -Math.cos((Math.PI * k) / (frames - 1));

/** Weight and hydrostatic pressure, plus the dam's inertia and Westergaard's pressure scaled by alpha times the phase. */
export function combine(run: Run, alpha: number, factor: number): Static {
  const s = run.statics;
  const q = alpha * factor;
  const mix = (f: (x: Static) => number[]) => f(s.gravity).map((v, i) => v + f(s.hydrostatic)[i] + q * (f(s.inertia)[i] + f(s.water)[i]));
  return {
    ux: mix((x) => x.ux),
    uy: mix((x) => x.uy),
    syy: mix((x) => x.syy),
    reactions: s.gravity.reactions.map((r, i) => [0, 1].map((j) => r[j] + s.hydrostatic.reactions[i][j] + q * (s.inertia.reactions[i][j] + s.water.reactions[i][j])) as [number, number]),
    baseMz: s.gravity.baseMz + s.hydrostatic.baseMz + q * (s.inertia.baseMz + s.water.baseMz),
  };
}

/** Vertical stress at the base nodes from their reactions over their share of the base (kN/m², compression negative). */
export function baseStress(state: Static, depth: number): { x: number; s: number }[] {
  const b = baseOverHeight * depth;
  const step = b / COLUMNS;
  return state.reactions.map(([, ry], i) => ({ x: i * step, s: -ry / (i === 0 || i === COLUMNS ? step / 2 : step) }));
}

/** The gravity method: the same resultant on the base read as a linear stress, N / B and 6 M / B² about the base's centre. */
export function linearBase(state: Static, depth: number): { heel: number; toe: number } {
  const b = baseOverHeight * depth;
  const step = b / COLUMNS;
  const n = state.reactions.reduce((s, r) => s + r[1], 0);
  const m = state.reactions.reduce((s, r, i) => s + r[1] * (i * step - b / 2), 0) + state.baseMz;
  return { heel: -n / b + (6 * m) / (b * b), toe: -n / b - (6 * m) / (b * b) };
}

export const clamp = (v: unknown, [lo, hi]: [number, number]) => {
  const x = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : null;
};
