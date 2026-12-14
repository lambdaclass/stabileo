import shared from '../../../../../engine/tests/benchmarks/ormondroyd_1928.json';
import paperData from '../../../../../research/benchmarks/ormondroyd-1928/reference-results/paper-data.json';
import replayData from '../../../../../research/benchmarks/ormondroyd-1928/results/stabileo_results.json';

export const benchmark = shared;
export const paper = paperData;
export const replay = replayData;

export type Location = 'relative' | 'absolute';
export type Absorber = 'damped' | 'none' | 'locked';
/** The paper's system: weight W (lb) of the main mass, w1 = sqrt(K/M), p = M/m, tuning f = wa/w1, c and C in lb s/in. */
export type System = { weight: number; omega1: number; p: number; tuning: number; c: number; C: number; location: Location; absorber: Absorber };

const G: number = shared.g;
const LOAD: number = shared.load;
const LEVELS = shared.levels;
const SEARCH = shared.search;
export const DEFAULT = shared.page.default as System;
export const FORCING: number = shared.page.forcing;

export function parts(s: System) {
  const M = s.weight / G;
  const m = M / s.p;
  return { M, K: M * (s.omega1 * s.omega1), m, k: m * (s.tuning * s.omega1) ** 2 };
}

type Json = Record<string, unknown>;

/** The engine model of a system, as research/benchmarks/ormondroyd-1928/model.py writes it. */
export function model(s: System): Json {
  const { M, K, m, k } = parts(s);
  const nodes: Json = { 1: { id: 1, x: 0, z: LEVELS.ceiling }, 2: { id: 2, x: 0, z: LEVELS.main } };
  const supports: Json = { 1: { id: 1, nodeId: 1, type: 'fixed' }, 2: { id: 2, nodeId: 2, type: 'rollerZ' } };
  const main: Json = { id: 1, nodeI: 1, nodeJ: 2, kAxial: K };
  if (s.C > 0) main.cAxial = s.C;
  const connectors: Json = { 1: main };
  const nodal: Json[] = [{ nodeId: 2, mass: M }];
  if (s.absorber === 'damped') {
    nodes[3] = { id: 3, x: 0, z: LEVELS.absorber };
    supports[3] = { id: 3, nodeId: 3, type: 'rollerZ' };
    const spring: Json = { id: 2, nodeI: 2, nodeJ: 3, kAxial: k };
    if (s.location === 'relative' && s.c > 0) spring.cAxial = s.c;
    connectors[2] = spring;
    if (s.location === 'absolute' && s.c > 0) {
      nodes[4] = { id: 4, x: 0, z: LEVELS.floor };
      supports[4] = { id: 4, nodeId: 4, type: 'fixed' };
      connectors[3] = { id: 3, nodeI: 3, nodeJ: 4, cAxial: s.c };
    }
    nodal.push({ nodeId: 3, mass: m });
  } else if (s.absorber === 'locked') {
    nodal[0].mass = M + m;
  }
  return {
    nodes, materials: {}, sections: {}, elements: {}, supports,
    loads: [{ type: 'nodal', data: { nodeId: 2, fx: 0, fz: LOAD, my: 0 } }],
    connectors, masses: { nodal },
  };
}

export type Wasm = {
  solve_harmonic_2d(json: string): string;
  solve_modal_2d(json: string, modes: number): string;
  solve_time_history_2d(json: string): string;
};

let engine: Promise<Wasm> | null = null;
export async function wasm(): Promise<Wasm> {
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

export type Complex = [number, number];

/** Complex amplitude of a node over the static deflection P0/K at each w/w1, from the engine's harmonic analysis. */
export function response(w: Wasm, s: System, ratios: number[], node = 2): Complex[] {
  const xst = LOAD / parts(s).K;
  const out = JSON.parse(w.solve_harmonic_2d(JSON.stringify({
    solver: model(s), densities: {}, frequencies: ratios.map((x) => (x * s.omega1) / (2 * Math.PI)),
    dampingRatio: 0, responseNodeId: node, responseDof: 'y',
  }))) as { responsePoints: { real: number; imag: number }[] };
  const pts = out.responsePoints.map((p) => [p.real / xst, p.imag / xst] as Complex);
  if (pts.length !== ratios.length || !pts.every(([a, b]) => Number.isFinite(a) && Number.isFinite(b))) throw new Error('harmonic analysis failed');
  return pts;
}

export const amplitudes = (w: Wasm, s: System, ratios: number[]) => response(w, s, ratios).map(([a, b]) => Math.sqrt(a * a + b * b));

export function linspace(lo: number, hi: number, n: number): number[] {
  return Array.from({ length: n }, (_, k) => lo + ((hi - lo) * k) / (n - 1));
}

const argmax = (v: number[]) => v.reduce((j, x, i) => (x > v[j] ? i : j), 0);
const argmin = (v: number[]) => v.reduce((j, x, i) => (x < v[j] ? i : j), 0);

/** Every local maximum of the main mass's amplitude as [w/w1, amplitude], by the search of the native test. */
export function peaks(w: Wasm, s: System): [number, number][] {
  const grid = linspace(SEARCH.rLo, SEARCH.rHi, SEARCH.points);
  const vals = amplitudes(w, s, grid);
  const out: [number, number][] = [];
  for (let k = 1; k < grid.length - 1; k++) {
    if (!(vals[k] >= vals[k - 1] && vals[k] > vals[k + 1])) continue;
    let best: [number, number] = [grid[k], vals[k]];
    let [a, b] = [grid[k - 1], grid[k + 1]];
    for (let step = 0; step < SEARCH.zoomSteps; step++) {
      const xs = linspace(a, b, SEARCH.zoomPoints);
      const v = amplitudes(w, s, xs);
      const j = argmax(v);
      if (v[j] > best[1]) best = [xs[j], v[j]];
      [a, b] = [xs[Math.max(j - 1, 0)], xs[Math.min(j + 1, SEARCH.zoomPoints - 1)]];
    }
    out.push(best);
  }
  return out;
}

export const peak = (w: Wasm, s: System): [number, number] => peaks(w, s).reduce<[number, number]>((b, p) => (p[1] > b[1] ? p : b), [0, -Infinity]);

export const withGamma = (s: System, gamma: number): System => ({ ...s, c: gamma * parts(s).m * s.omega1 });

/** gamma = c/(m w1) that makes the largest amplitude smallest, and that amplitude; yields between engine searches. */
export async function optimum(w: Wasm, s: System, stopped: () => boolean = () => false): Promise<[number, number] | null> {
  const n = SEARCH.gammaPoints;
  const grid = Array.from({ length: n }, (_, k) => SEARCH.gammaLo * (SEARCH.gammaHi / SEARCH.gammaLo) ** (k / (n - 1)));
  const vals: number[] = [];
  for (const g of grid) {
    vals.push(peak(w, withGamma(s, g))[1]);
    await new Promise((r) => setTimeout(r, 0));
    if (stopped()) return null;
  }
  const k = argmin(vals);
  let best: [number, number] = [grid[k], vals[k]];
  let [a, b] = [grid[Math.max(k - 1, 0)], grid[Math.min(k + 1, n - 1)]];
  for (let step = 0; step < SEARCH.outerSteps; step++) {
    const xs = linspace(a, b, SEARCH.zoomPoints);
    const v: number[] = [];
    for (const g of xs) v.push(peak(w, withGamma(s, g))[1]);
    await new Promise((r) => setTimeout(r, 0));
    if (stopped()) return null;
    const j = argmin(v);
    if (v[j] < best[1]) best = [xs[j], v[j]];
    [a, b] = [xs[Math.max(j - 1, 0)], xs[Math.min(j + 1, SEARCH.zoomPoints - 1)]];
  }
  return best;
}

/** w/w1 of the two undamped modes and x2/x1 of each, from the engine's modal analysis. */
export function modes(w: Wasm, s: System): [number, number][] {
  const out = JSON.parse(w.solve_modal_2d(JSON.stringify({ solver: model({ ...s, absorber: 'damped' }), densities: {} }), 2)) as {
    modes: { omega: number; displacements: { nodeId: number; uz: number }[] }[];
  };
  if (out.modes?.length !== 2) throw new Error('modal analysis failed');
  return out.modes.map((md) => {
    const uz = (id: number) => md.displacements.find((d) => d.nodeId === id)!.uz;
    return [md.omega / s.omega1, uz(3) / uz(2)] as [number, number];
  });
}

/** x1/xst from rest under P0 sin wt at w = ratio w1, by the engine's Newmark time history. */
export function history(w: Wasm, s: System, ratio: number): number[] {
  const { stepsPerCycle, cycles } = shared.page.history;
  const dt = (2 * Math.PI) / s.omega1 / stepsPerCycle;
  const steps = stepsPerCycle * cycles;
  const omega = ratio * s.omega1;
  const solver = { ...model(s), loads: [] };
  const forceHistory = Array.from({ length: steps + 1 }, (_, i) => ({ time: i * dt, loads: [{ nodeId: 2, fx: 0, fz: LOAD * Math.sin(omega * i * dt), my: 0 }] }));
  const out = JSON.parse(w.solve_time_history_2d(JSON.stringify({ solver, densities: {}, timeStep: dt, nSteps: steps, method: 'newmark', forceHistory }))) as {
    nodeHistories: { nodeId: number; uz: number[] }[];
  };
  const xst = LOAD / parts(s).K;
  const u = out.nodeHistories.find((h) => h.nodeId === 2)?.uz.map((v) => v / xst);
  if (!u || u.length !== steps + 1 || !u.every(Number.isFinite)) throw new Error('time history failed');
  return u;
}

/** The page's parameters, dimensionless: mu = m/M, the tuning, the absorber's damping ratio c/(2 m wa), the main one C/(2 M w1). */
export type Params = { mu: number; tuning: number; zeta: number; mainZeta: number; location: Location; forcing: number };

export const RANGES = { mu: [0.01, 0.25], tuning: [0.8, 1.2], zeta: [0, 0.4], mainZeta: [0, 0.1], forcing: [0.5, 1.6] } as const;

export function system(p: Params): System {
  const base: System = { ...DEFAULT, p: 1 / p.mu, tuning: p.tuning, C: 0, c: 0 };
  const { M, m } = parts(base);
  return { ...base, c: 2 * p.zeta * m * p.tuning * base.omega1, C: 2 * p.mainZeta * M * base.omega1, location: p.location };
}

export function defaults(): Params {
  const { m } = parts(DEFAULT);
  return { mu: 1 / DEFAULT.p, tuning: DEFAULT.tuning, zeta: DEFAULT.c / (2 * m * DEFAULT.tuning * DEFAULT.omega1), mainZeta: 0, location: DEFAULT.location, forcing: FORCING };
}

const sameShape = (a: Params, b: Params) => a.mu === b.mu && a.tuning === b.tuning && a.zeta === b.zeta && a.mainZeta === b.mainZeta && a.location === b.location;
export const isDefaultSystem = (p: Params) => sameShape(p, defaults());

/** Later results (Den Hartog's textbook, Brock 1946), not in the 1928 paper. */
export function fixedPoints(mu: number, f: number): [number, number][] {
  const b = 1 + f * f + mu * f * f;
  const d = Math.sqrt(b * b - 2 * (2 + mu) * f * f);
  return [(b - d) / (2 + mu), (b + d) / (2 + mu)].map((x2) => [Math.sqrt(x2), Math.abs(1 / (1 - (1 + mu) * x2))] as [number, number]);
}
export const optimumTuning = (mu: number) => 1 / (1 + mu);
export const brockZeta = (mu: number) => Math.sqrt((3 * mu) / (8 * (1 + mu) ** 3));
export const fixedHeight = (mu: number) => Math.sqrt(1 + 2 / mu);

/** The paper's c in lb s/in for its main system of Figs. 12 to 14 (W = 100 lb, w1 = 120 rad/s). */
export const paperC = (p: Params) => system(p).c;

export type Curves = { damped: number[]; undamped: number[]; locked: number[]; none: number[] };
export const FRF = linspace(shared.page.frf.rLo, shared.page.frf.rHi, shared.page.frf.points);
const HALF = (shared.page.frf.rHi - shared.page.frf.rLo) / (shared.page.frf.points - 1) / 2;
export const FRF_MID = FRF.slice(0, -1).map((x) => x + HALF);

export function curves(w: Wasm, s: System): Curves {
  return {
    damped: amplitudes(w, s, FRF),
    undamped: amplitudes(w, { ...s, c: 0 }, FRF),
    locked: amplitudes(w, { ...s, absorber: 'locked' }, FRF),
    none: amplitudes(w, { ...s, absorber: 'none' }, FRF_MID),
  };
}

export const GAMMAS: number[] = shared.page.gammaSweep;
export const MASS_RATIOS: number[] = shared.page.massRatios;
export const FRAMES = linspace(shared.page.frames.rLo, shared.page.frames.rHi, shared.page.frames.points);

/** Everything the page shows for one set of parameters except the forcing frequency. */
export type Run = {
  params: Params;
  curves: Curves;
  peaks: [number, number][];
  modes: [number, number][];
  sweep: number[] | null;
  optimum: [number, number] | null;
};

/** Steady state of both masses at the forcing frequency, and the start from rest there, with and without the absorber. */
export type Forced = { ratio: number; x1: Complex; x2: Complex; withAbsorber: number[]; without: number[] };

export function replayRun(): Run {
  return {
    params: defaults(),
    curves: replay.frf as Curves,
    peaks: replay.peaks as [number, number][],
    modes: replay.modes as [number, number][],
    sweep: replay.gammaSweep,
    optimum: [replay.optimum[0], replay.optimum[1]],
  };
}

export function replayForced(frame: number): Forced {
  const [a, b, c, d] = replay.frames[frame];
  return { ratio: FRAMES[frame], x1: [a, b], x2: [c, d], withAbsorber: replay.history.with, without: replay.history.without };
}

export async function live(w: Wasm, p: Params, stopped: () => boolean): Promise<Run | null> {
  const s = system(p);
  const run: Run = { params: p, curves: curves(w, s), peaks: peaks(w, s), modes: modes(w, s), sweep: null, optimum: null };
  await new Promise((r) => setTimeout(r, 0));
  if (stopped()) return null;
  const sweep: number[] = [];
  for (const g of GAMMAS) {
    sweep.push(peak(w, withGamma(s, g))[1]);
    if (sweep.length % 8 === 0) {
      await new Promise((r) => setTimeout(r, 0));
      if (stopped()) return null;
    }
  }
  run.sweep = sweep;
  run.optimum = await optimum(w, s, stopped);
  return stopped() ? null : run;
}

export function forced(w: Wasm, p: Params): Forced {
  const s = system(p);
  const [x1] = response(w, s, [p.forcing], 2);
  const [x2] = response(w, s, [p.forcing], 3);
  return { ratio: p.forcing, x1, x2, withAbsorber: history(w, s, p.forcing), without: history(w, { ...s, absorber: 'none' }, p.forcing) };
}

/**
 * Drawing of the system in the viewer: ceiling, spring K (with dashpot C), main mass, spring k beside dashpot c,
 * absorber mass, and the floor dashpot of case b. `part` is 0 (fixed), 1 (main mass), 2 (absorber), or
 * 100 + 10 upper + lower for a spring or dashpot node that moves `weight` with its upper end.
 */
export type Drawing = { xy: number[]; cells: number[]; part: number[]; weight: number[] };

export function drawing(p: Params): Drawing {
  const xy: number[] = [];
  const cells: number[] = [];
  const part: number[] = [];
  const weight: number[] = [];
  const node = (x: number, z: number, which: number, share: number) => {
    xy.push(x, z);
    part.push(which);
    weight.push(share);
    return part.length - 1;
  };
  const line = (a: number, b: number) => cells.push(a, b);
  const box = (cx: number, cz: number, hw: number, hh: number, which: number) => {
    const c = [node(cx - hw, cz - hh, which, 1), node(cx + hw, cz - hh, which, 1), node(cx + hw, cz + hh, which, 1), node(cx - hw, cz + hh, which, 1)];
    for (let i = 0; i < 4; i++) line(c[i], c[(i + 1) % 4]);
  };
  const spring = (x: number, top: number, bottom: number, from: number, to: number, coils = 6, width = 0.09) => {
    const pts: number[] = [];
    const n = coils * 2 + 2;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const z = top + (bottom - top) * t;
      const dx = i === 0 || i === n || i === 1 || i === n - 1 ? 0 : (i % 2 === 0 ? -width : width);
      const id = node(x + dx, z, from, 1 - t);
      part[id] = 100 + to * 10 + from;
      pts.push(id);
    }
    for (let i = 0; i < pts.length - 1; i++) line(pts[i], pts[i + 1]);
  };
  const dashpot = (x: number, top: number, bottom: number, from: number, to: number) => {
    const mid = (top + bottom) / 2;
    const h = 0.08;
    const w = 0.07;
    const at = (dx: number, z: number, follows: 'top' | 'bottom') => {
      const i = node(x + dx, z, from, follows === 'top' ? 1 : 0);
      part[i] = 100 + to * 10 + from;
      return i;
    };
    const a = at(0, top, 'top');
    const b = at(0, mid + h, 'top');
    line(a, b);
    line(at(-w * 0.8, mid + h, 'top'), at(w * 0.8, mid + h, 'top'));
    const c1 = at(-w, mid + 2 * h, 'bottom');
    const c2 = at(-w, mid - h, 'bottom');
    const c3 = at(w, mid - h, 'bottom');
    const c4 = at(w, mid + 2 * h, 'bottom');
    line(c1, c2); line(c2, c3); line(c3, c4);
    line(at(0, mid - h, 'bottom'), at(0, bottom, 'bottom'));
  };
  const L = LEVELS;
  const ceiling = [node(-0.5, L.ceiling, 0, 0), node(0.5, L.ceiling, 0, 0)];
  line(ceiling[0], ceiling[1]);
  const mainHalf = 0.2;
  const absHalf = 0.13;
  const hasC = p.mainZeta > 0;
  spring(hasC ? -0.12 : 0, L.ceiling, L.main + mainHalf, 1, 0);
  if (hasC) dashpot(0.12, L.ceiling, L.main + mainHalf, 1, 0);
  box(0, L.main, 0.34, mainHalf, 1);
  const relative = p.location === 'relative' && p.zeta > 0;
  spring(relative ? -0.1 : 0, L.main - mainHalf, L.absorber + absHalf, 2, 1);
  if (relative) dashpot(0.1, L.main - mainHalf, L.absorber + absHalf, 2, 1);
  box(0, L.absorber, 0.21, absHalf, 2);
  if (p.location === 'absolute' && p.zeta > 0) {
    dashpot(0, L.absorber - absHalf, L.floor, 0, 2);
    const floor = [node(-0.3, L.floor, 0, 0), node(0.3, L.floor, 0, 0)];
    line(floor[0], floor[1]);
  }
  return { xy, cells, part, weight };
}

/** Vertical displacement of every drawing node for the masses at u1 and u2: parts move with their mass, springs and dashpots stretch between their ends. */
export function displaced(d: Drawing, u1: number, u2: number): number[] {
  const u = [0, u1, u2];
  return d.part.flatMap((pt, i) => {
    if (pt < 100) return [0, u[pt]];
    const from = pt % 10;
    const to = Math.floor(pt / 10) % 10;
    return [0, u[to] * d.weight[i] + u[from] * (1 - d.weight[i])];
  });
}

/** Dimensionless absorber damping zeta = c/(2 m wa) of a paper case. */
function zetaOf(s: System, c: number): number {
  return c / (2 * parts(s).m * s.tuning * s.omega1);
}

export type Preset = 'fig12' | 'fig12b' | 'undamped' | 'fig15' | 'fig16' | 'later';

/** The paper's cases and the later optimum as page parameters (the dimensionless groups the curves depend on). */
export function presets(): Record<Preset, Params> {
  const base = defaults();
  const c = shared.cases;
  const f15 = c.fig15.system as System;
  const f16 = c.fig16.system as System;
  const mu = 0.05;
  return {
    fig12: base,
    fig12b: { ...base, zeta: zetaOf(DEFAULT, c.fig12.c[1]) },
    undamped: { ...base, zeta: 0, forcing: 1 },
    fig15: { ...base, mu: 1 / f15.p, zeta: zetaOf(f15, f15.c), location: 'absolute', forcing: 1.15 },
    fig16: { ...base, mu: 1 / f16.p, zeta: replay.fig16[0] / 2, mainZeta: paper.fig16.C / (2 * parts(f16).M * f16.omega1), forcing: 1 },
    later: { ...base, mu, tuning: optimumTuning(mu), zeta: brockZeta(mu), forcing: 1 },
  };
}
