import shared from '../../../../../engine/tests/benchmarks/cross_1932.json';
import paperData from '../../../../../research/benchmarks/cross-1932/reference-results/paper-data.json';
import replayData from '../../../../../research/benchmarks/cross-1932/results/stabileo_results.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export const paper = paperData;
export const replay = replayData;

export type FrameKey = 'cross' | 'pilkey';
export type Scheme = 'simultaneous' | 'forward' | 'backward' | 'largest';
export const SCHEMES: Scheme[] = ['simultaneous', 'forward', 'backward', 'largest'];
export const CYCLES: number = shared.cycles;
export const SEGMENTS: number = shared.segments;
const E = shared.e * 1000;

export const MEMBERS = ['AB', 'BC', 'CD', 'DE', 'CF', 'GC'] as const;
export type MemberName = (typeof MEMBERS)[number];
/** The members that carry a load in Fig. 1 (AB and DE have no fixed-end moments). */
export const LOADED: MemberName[] = ['BC', 'CD', 'CF', 'GC'];
export const LENGTHS: [number, number] = [2, 10];
export const STIFFNESSES: [number, number] = [0.25, 10];
export const LOADS: [number, number] = [0, 3];

export type CrossParams = { length: Record<MemberName, number>; k: Record<MemberName, number>; load: Record<MemberName, number> };
export type Params = { frame: FrameKey; scheme: Scheme; cross: CrossParams; bay: number };

const memberData = (name: string) => shared.cross.members.find((m) => m.name === name)!;

export function crossDefaults(): CrossParams {
  const each = <T>(f: (m: MemberName) => T) => Object.fromEntries(MEMBERS.map((m) => [m, f(m)])) as Record<MemberName, T>;
  return { length: each((m) => memberData(m).length), k: each((m) => memberData(m).k), load: each(() => 1) };
}

export const defaults = (): Params => ({ frame: 'cross', scheme: 'simultaneous', cross: crossDefaults(), bay: 0 });

export const isPaperFrame = (p: CrossParams) => {
  const d = crossDefaults();
  return MEMBERS.every((m) => p.length[m] === d.length[m] && p.k[m] === d.k[m] && p.load[m] === d.load[m]);
};

type Point = { station: number; fx: number; fz: number };
type MemberDef = { name: string; start: string; end: string; k: number; points?: Point[]; q?: [number, number]; cantilever?: boolean; storey?: number };
export type Member = MemberDef & { length: number; i: number; stiffness: number };
export type Load = { type: 'nodal'; node: number; fx: number; fz: number } | { type: 'distributed'; element: number; qI: number; qJ: number };

export type Built = {
  key: FrameKey;
  joints: Record<string, number>;
  nodes: [number, number, number][];
  elements: [number, number, number][];
  members: Member[];
  chains: Record<string, { nodes: number[]; elements: number[] }>;
  supports: Record<string, string>;
  loads: Load[];
  free: string[];
  fixedJoints: string[];
  floors: { level: number; height: number; joints: string[] }[];
};

/** The frame as research/benchmarks/cross-1932/model.py writes it: joints first, then each member split into SEGMENTS, its span loads per piece and its point loads at their station nodes. */
function assemble(key: FrameKey, coords: [string, number, number][], defs: MemberDef[], supports: Record<string, string>, free: string[], fixedJoints: string[], floors: Built['floors']): Built {
  const joints: Record<string, number> = {};
  const nodes: Built['nodes'] = [];
  for (const [name, x, z] of coords) {
    joints[name] = nodes.length + 1;
    nodes.push([joints[name], x, z]);
  }
  const at = (name: string) => nodes[joints[name] - 1];
  const elements: Built['elements'] = [];
  const loads: Load[] = [];
  const chains: Built['chains'] = {};
  const members: Member[] = [];
  for (const d of defs) {
    const [, x0, z0] = at(d.start);
    const [, x1, z1] = at(d.end);
    const length = Math.hypot(x1 - x0, z1 - z0);
    const chain = [joints[d.start]];
    for (let k = 1; k < SEGMENTS; k++) {
      nodes.push([nodes.length + 1, (SEGMENTS * x0 + k * (x1 - x0)) / SEGMENTS, (SEGMENTS * z0 + k * (z1 - z0)) / SEGMENTS]);
      chain.push(nodes.length);
    }
    chain.push(joints[d.end]);
    const first = elements.length + 1;
    for (let k = 0; k < SEGMENTS; k++) {
      elements.push([elements.length + 1, chain[k], chain[k + 1]]);
      if (d.q) {
        const [qi, qj] = d.q;
        loads.push({ type: 'distributed', element: elements.length, qI: (SEGMENTS * qi + (qj - qi) * k) / SEGMENTS, qJ: (SEGMENTS * qi + (qj - qi) * (k + 1)) / SEGMENTS });
      }
    }
    for (const p of d.points ?? []) loads.push({ type: 'nodal', node: chain[p.station], fx: p.fx, fz: p.fz });
    chains[d.name] = { nodes: chain, elements: Array.from({ length: SEGMENTS }, (_, k) => first + k) };
    const i = d.k * length * shared.iPerK;
    members.push({ ...d, length, i, stiffness: (4 * E * i) / length });
  }
  return { key, joints, nodes, elements, members, chains, supports, loads, free, fixedJoints, floors };
}

/** Fig. 1 with the reader's lengths, relative stiffnesses I/L and load factors. The girder B-C-D-E stays level; columns AB and GC hang below it, CF stands above. */
export function buildCross(p: CrossParams): Built {
  const L = p.length;
  const level = L.AB;
  const [xc, xd] = [L.BC, L.BC + L.CD];
  const xe = xd + L.DE;
  const coords: [string, number, number][] = [
    ['A', 0, 0], ['B', 0, level], ['C', xc, level], ['D', xd, level], ['E', xe, level], ['F', xc, level + L.CF], ['G', xc, level - L.GC], ['T', xe + 1, level],
  ];
  const f = p.load;
  const defs: MemberDef[] = [
    { name: 'AB', start: 'A', end: 'B', k: p.k.AB },
    { name: 'BC', start: 'B', end: 'C', k: p.k.BC, points: [{ station: 2, fx: 0, fz: -75 * f.BC }, { station: 4, fx: 0, fz: -75 * f.BC }] },
    { name: 'CD', start: 'C', end: 'D', k: p.k.CD, points: [{ station: 2, fx: 0, fz: -300 * f.CD }] },
    { name: 'DE', start: 'D', end: 'E', k: p.k.DE },
    { name: 'CF', start: 'C', end: 'F', k: p.k.CF, q: [90 * f.CF, 15 * f.CF] },
    { name: 'GC', start: 'G', end: 'C', k: p.k.GC, q: [-37.5 * f.GC, -37.5 * f.GC] },
    { name: 'ET', start: 'E', end: 'T', k: 3, cantilever: true, points: [{ station: SEGMENTS, fx: 0, fz: -10 }] },
  ];
  return assemble('cross', coords, defs, shared.cross.supports, shared.cross.free, shared.cross.fixedJoints, []);
}

export const BAYS = ['ab', 'bc', 'cd'];

/** Pilkey's bent with the 1000 kN m fixed-end moments on one top girder: a load at its middle of 8000 / L. */
export function buildPilkey(bay: number): Built {
  const data = shared.pilkey;
  const coords = Object.entries(data.joints).map(([name, id]) => [name, data.nodes[id - 1][1], data.nodes[id - 1][2]] as [string, number, number]);
  const loaded = `2${BAYS[bay]}`;
  const defs: MemberDef[] = data.members.map((m) => {
    const d: MemberDef = { name: m.name, start: m.start, end: m.end, k: m.k, ...('storey' in m ? { storey: m.storey as number } : {}) };
    if (m.name === loaded) {
      const span = data.members.find((x) => x.name === loaded)!.length;
      d.points = [{ station: SEGMENTS / 2, fx: 0, fz: -8000 / span }];
    }
    return d;
  });
  return assemble('pilkey', coords, defs, data.supports, data.free, data.fixedJoints, data.floors);
}

export const build = (p: Params): Built => (p.frame === 'cross' ? buildCross(p.cross) : buildPilkey(p.bay));

export type Hold = 'real' | 'pinned' | { theta: Record<string, number>; delta: number[] };

/** The engine's plane input for a frame: its own supports, every joint pinned, or every joint held at given rotations (clockwise, rad) and floor displacements (m). */
export function wire(b: Built, hold: Hold, loaded = true) {
  const nodes = Object.fromEntries(b.nodes.map(([id, x, z]) => [id, { id, x, z }]));
  const sections = Object.fromEntries(b.members.map((m, k) => [k + 1, { id: k + 1, a: shared.area, iz: m.i }]));
  const elements: Record<number, object> = {};
  b.members.forEach((m, k) => {
    for (const e of b.chains[m.name].elements) {
      const [, i, j] = b.elements[e - 1];
      elements[e] = { id: e, type: 'frame', nodeI: i, nodeJ: j, materialId: 1, sectionId: k + 1, hingeStart: false, hingeEnd: false };
    }
  });
  const supports: Record<number, object> = {};
  const add = (name: string, body: Record<string, unknown>) => {
    const id = Object.keys(supports).length + 1;
    supports[id] = { id, nodeId: b.joints[name], ...body };
  };
  if (hold === 'real') for (const [name, type] of Object.entries(b.supports)) add(name, { type });
  else {
    for (const name of [...b.fixedJoints, ...b.free]) {
      if (hold === 'pinned') add(name, { type: b.fixedJoints.some((j) => j === name) ? 'fixed' : 'pinned' });
      else {
        const floor = b.floors.findIndex((f) => f.joints.some((j) => j === name));
        add(name, { type: 'fixed', dx: floor >= 0 ? hold.delta[floor] ?? 0 : 0, dz: 0, dry: -(hold.theta[name] ?? 0) });
      }
    }
  }
  const loads = loaded
    ? b.loads.map((l) => (l.type === 'nodal'
      ? { type: 'nodal', data: { nodeId: l.node, fx: l.fx, fz: l.fz, my: 0 } }
      : { type: 'distributed', data: { elementId: l.element, qI: l.qI, qJ: l.qJ } }))
    : [];
  return { nodes, materials: { 1: { id: 1, e: shared.e, nu: shared.nu } }, sections, elements, supports, loads };
}

export type Wasm = { solve_2d(input: unknown): unknown };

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

/** Moments at every station of every member (Cross's sign: sagging positive, a column's top is its right end) and the nodes' displacements in micrometres. */
export type State = { moments: Record<string, number[]>; shape: number[] };

type Raw = { displacements: { nodeId: number; ux: number; uz: number }[]; elementForces: { elementId: number; mStart: number; mEnd: number }[] };

export function solveState(w: Wasm, b: Built, hold: Hold, loaded = true): State {
  const out = w.solve_2d(wire(b, hold, loaded)) as Raw;
  const forces = new Map(out.elementForces.map((e) => [e.elementId, e]));
  const moments: Record<string, number[]> = {};
  for (const m of b.members) {
    const ids = b.chains[m.name].elements;
    const v = ids.map((id) => -forces.get(id)!.mStart);
    v.push(-forces.get(ids[ids.length - 1])!.mEnd);
    moments[m.name] = v;
  }
  const shape = [...out.displacements].sort((a, c) => a.nodeId - c.nodeId).flatMap((d) => [d.ux * 1e6, d.uz * 1e6]);
  if (shape.length !== b.nodes.length * 2 || !Object.values(moments).flat().every(Number.isFinite)) throw new Error('frame solve failed');
  return { moments, shape };
}

/** Clockwise end moments (start, end) of each member: the slope-deflection sign that moment distribution adds and carries. */
export type Ends = Record<string, [number, number]>;
export const toCw = (s: State, b: Built): Ends => Object.fromEntries(b.members.filter((m) => !m.cantilever).map((m) => {
  const v = s.moments[m.name];
  return [m.name, [v[0], -v[v.length - 1]]];
}));
export const crossEnds = (cw: Ends): Ends => Object.fromEntries(Object.entries(cw).map(([k, [a, c]]) => [k, [a, -c]]));

export type Row = { balanced: Ends | null; held: Ends; theta: Record<string, number>; unbalance: number; released: string[] };

/** Moment distribution as Cross describes it, on clockwise end moments. `simultaneous`: balance every joint, then carry every distributed moment over (Table 1's arrangement). The others release one joint at a time and carry over at once: in the order of `free`, in the reverse order, or always the joint with the largest unbalanced moment. Each row is one cycle; `held` is the frame after the carry-overs, which is the frame held at the rotations `theta` reached so far. */
export function distribute(b: Built, fem: Ends, external: Record<string, number>, scheme: Scheme, cycles: number, start?: Ends): Row[] {
  const members = b.members.filter((m) => !m.cantilever);
  const ends: Record<string, [string, 0 | 1][]> = {};
  for (const j of b.free) ends[j] = [];
  for (const m of members) {
    if (m.start in ends) ends[m.start].push([m.name, 0]);
    if (m.end in ends) ends[m.end].push([m.name, 1]);
  }
  const stiff = Object.fromEntries(members.map((m) => [m.name, m.stiffness]));
  const st: Ends = Object.fromEntries(Object.entries(start ?? fem).map(([k, v]) => [k, [v[0], v[1]]]));
  const theta: Record<string, number> = Object.fromEntries(b.free.map((j) => [j, 0]));
  const unbalance = (j: string) => ends[j].reduce((s, [n, e]) => s + st[n][e], external[j] ?? 0);
  const worst = () => Math.max(...b.free.map((j) => Math.abs(unbalance(j))));
  const copy = (): Ends => Object.fromEntries(Object.entries(st).map(([k, v]) => [k, [v[0], v[1]]]));
  const release = (j: string) => {
    const u = unbalance(j);
    const total = ends[j].reduce((s, [n]) => s + stiff[n], 0);
    theta[j] += -u / total;
    return ends[j].map(([n, e]) => [n, e, (-u * stiff[n]) / total] as const);
  };
  const carry = (moves: (readonly [string, 0 | 1, number])[]) => {
    for (const [n, e, d] of moves) st[n][1 - e] += d / 2;
  };
  const rows: Row[] = [{ balanced: null, held: copy(), theta: { ...theta }, unbalance: worst(), released: [] }];
  for (let c = 0; c < cycles; c++) {
    let balanced: Ends | null = null;
    const released: string[] = [];
    if (scheme === 'simultaneous') {
      const moves = b.free.map(release);
      for (const joint of moves) for (const [n, e, d] of joint) st[n][e] += d;
      balanced = copy();
      for (const joint of moves) carry(joint);
      released.push(...b.free);
    } else {
      const order = scheme === 'backward' ? [...b.free].reverse() : b.free;
      for (let step = 0; step < b.free.length; step++) {
        const j = scheme === 'largest' ? b.free.reduce((best, x) => (Math.abs(unbalance(x)) > Math.abs(unbalance(best)) ? x : best), b.free[0]) : order[step];
        const moves = release(j);
        for (const [n, e, d] of moves) st[n][e] += d;
        carry(moves);
        released.push(j);
      }
    }
    rows.push({ balanced, held: copy(), theta: { ...theta }, unbalance: worst(), released });
  }
  return rows;
}

/** The clockwise moment the cantilevers put on each joint's balance, statically known. */
export function externals(b: Built, locked: State): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of b.members.filter((x) => x.cantilever)) out[m.start] = (out[m.start] ?? 0) + locked.moments[m.name][0];
  return out;
}

/** Horizontal force that holds each floor in place: the shear of the storey above minus that of the storey below, from clockwise end moments. */
export function restraint(b: Built, cw: Ends): number[] {
  const shear = b.floors.map((f) => b.members.filter((m) => m.storey === f.level).reduce((s, m) => s - (cw[m.name][0] + cw[m.name][1]) / m.length, 0));
  shear.push(0);
  return b.floors.map((_, f) => shear[f + 1] - shear[f]);
}

/** Gaussian elimination with partial pivoting; refuses a singular system. */
export function gauss(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    const p = m.slice(c).reduce((best, row, k) => (Math.abs(row[c]) > Math.abs(m[best][c]) ? c + k : best), c);
    [m[c], m[p]] = [m[p], m[c]];
    if (!(Math.abs(m[c][c]) > 1e-300)) throw new Error('singular system');
    for (let k = 0; k < n; k++) {
      if (k === c) continue;
      const f = m[k][c] / m[c][c];
      for (let j = c; j <= n; j++) m[k][j] -= f * m[c][j];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

export type Correction = { theta: Record<string, number>; delta: number[]; held: Ends; final: Ends; coefficients: number[]; restraint: number[]; unbalance: number };

/** Pilkey's correction for sway, by moment distribution with `cycles` cycles: the frame held at the floors, then each floor displaced 1 m alone with column fixed-end moments 6 E I / h^2, every case distributed, and the cases mixed so that each floor is in equilibrium. */
export function swayCorrection(b: Built, fem: Ends, scheme: Scheme, cycles: number): Correction {
  const held = distribute(b, fem, {}, scheme, cycles);
  const last = held[held.length - 1];
  const cases = b.floors.map((_, f) => {
    const start: Ends = Object.fromEntries(b.members.filter((m) => !m.cantilever).map((m) => {
      const s = m.storey === f + 1 ? 1 : m.storey === f + 2 ? -1 : 0;
      const v = m.storey ? (-1.5 * m.stiffness * s) / m.length : 0;
      return [m.name, [v, v]];
    }));
    return distribute(b, start, {}, scheme, cycles, start).pop()!;
  });
  const r0 = restraint(b, last.held);
  const rs = cases.map((c) => restraint(b, c.held));
  const coefficients = gauss(b.floors.map((_, f) => cases.map((_, c) => rs[c][f])), r0.map((v) => -v));
  const mix = (pick: (row: Row) => Ends) => Object.fromEntries(Object.keys(last.held).map((k) => [k, [0, 1].map((x) => pick(last)[k][x] + coefficients.reduce((s, cf, n) => s + cf * pick(cases[n])[k][x], 0)) as [number, number]]));
  const theta = Object.fromEntries(b.free.map((j) => [j, last.theta[j] + coefficients.reduce((s, cf, n) => s + cf * cases[n].theta[j], 0)]));
  const final = mix((r) => r.held);
  const unbalance = Math.max(...b.free.map((j) => Math.abs(b.members.reduce((sum, m) => sum + (m.start === j ? final[m.name][0] : 0) + (m.end === j ? final[m.name][1] : 0), 0))));
  return { theta, delta: coefficients, held: last.held, final, coefficients, restraint: r0, unbalance };
}

export type Run = {
  params: Params;
  built: Built;
  locked: State;
  rows: Row[];
  states: State[];
  exact: State;
  convergence: Record<Scheme, number[]>;
  pilkey: null | { held: State; free: State; corrected: State[]; restraint: number[]; corrections: Correction[] };
};

/** Everything the page shows for one choice of frame and parameters, every structural answer from the engine: the locked frame (fixed-end moments), the frame held at the rotations each cycle reaches, and the exact frame. */
export function run(w: Wasm, p: Params): Run {
  const built = build(p);
  const locked = solveState(w, built, { theta: {}, delta: [] });
  const fem = toCw(locked, built);
  const ext = externals(built, locked);
  const rows = distribute(built, fem, ext, p.scheme, CYCLES);
  const states = rows.map((r, k) => (k === 0 ? locked : solveState(w, built, { theta: r.theta, delta: [] })));
  const convergence = Object.fromEntries(SCHEMES.map((s) => [s, (s === p.scheme ? rows : distribute(built, fem, ext, s, CYCLES)).map((r) => r.unbalance)])) as Record<Scheme, number[]>;
  if (p.frame === 'cross') return { params: p, built, locked, rows, states, exact: solveState(w, built, 'real'), convergence, pilkey: null };
  const held = solveState(w, built, 'pinned');
  const free = solveState(w, built, 'real');
  const corrections = Array.from({ length: CYCLES + 1 }, (_, n) => swayCorrection(built, fem, p.scheme, n));
  const corrected = corrections.map((c) => solveState(w, built, { theta: c.theta, delta: c.delta }));
  return { params: p, built, locked, rows, states, exact: held, convergence, pilkey: { held, free, corrected, restraint: restraint(built, toCw(held, built)), corrections } };
}

/** The replay of the default Fig. 1 run, solved by the native engine (engine/tests/benchmarks/cross_1932.rs). */
export function replayRun(): Run {
  const p = defaults();
  const built = build(p);
  const states = replay.cross.cycles.map((c) => ({ moments: c.moments, shape: c.shape }) as State);
  const locked = states[0];
  const fem = toCw(locked, built);
  const ext = externals(built, locked);
  const rows = distribute(built, fem, ext, 'simultaneous', CYCLES);
  const convergence = Object.fromEntries(SCHEMES.map((s) => [s, distribute(built, fem, ext, s, CYCLES).map((r) => r.unbalance)])) as Record<Scheme, number[]>;
  return { params: p, built, locked, rows, states, exact: replay.cross.exact as State, convergence, pilkey: null };
}

/** The first cycle after which no joint is out of balance by more than 1e-4 of the largest fixed-end moment. */
export function convergedAt(r: Run): number {
  const top = Math.max(...Object.values(r.locked.moments).flatMap((v) => [Math.abs(v[0]), Math.abs(v[v.length - 1])]));
  const k = r.rows.findIndex((x) => x.unbalance <= 1e-4 * top);
  return k < 0 ? r.rows.length - 1 : k;
}

/** A Table 1 entry from Cross-convention end moments: 'A' is the moment at A in AB, 'C:CB' at C in CB, and so on. */
export function tableEntry(b: Built, cross: Ends, key: string): number {
  const [joint, pair] = key.split(':');
  const m = b.members.find((x) => (x.start === joint || x.end === joint) && (!pair || pair === x.start + x.end || pair === x.end + x.start))!;
  return m.start === joint ? cross[m.name][0] : cross[m.name][1];
}

export const stateEnds = (s: State, b: Built): Ends => crossEnds(toCw(s, b));

export const largestDifference = (a: State, c: State) => Math.max(...Object.keys(a.moments).flatMap((k) => a.moments[k].map((v, i) => Math.abs(v - c.moments[k][i]))));

/** The viewer's lines: every member at its stations (value 0), displaced by `scale` times its displacements; then its moment diagram drawn on the tension side, `size` metres per kN m, with an ordinate at each station, valued by the moment there. */
export function geometry(b: Built, s: State, scale: number, size: number) {
  const xy: number[] = [];
  const displacement: number[] = [];
  const values: number[] = [];
  const cells: number[] = [];
  const push = (x: number, z: number, dx: number, dz: number, v: number) => {
    xy.push(x, z);
    displacement.push(dx, dz);
    values.push(v);
    return xy.length / 2 - 1;
  };
  for (const m of b.members) {
    const chain = b.chains[m.name].nodes;
    const [, x0, z0] = b.nodes[chain[0] - 1];
    const [, x1, z1] = b.nodes[chain[chain.length - 1] - 1];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const [nx, nz] = [-(z1 - z0) / len, (x1 - x0) / len];
    const base: number[] = [];
    const diagram: number[] = [];
    chain.forEach((id, k) => {
      const [, x, z] = b.nodes[id - 1];
      const [dx, dz] = [s.shape[2 * (id - 1)] * 1e-6 * scale, s.shape[2 * (id - 1) + 1] * 1e-6 * scale];
      const v = s.moments[m.name][k];
      base.push(push(x, z, dx, dz, 0));
      diagram.push(push(x - nx * v * size, z - nz * v * size, dx, dz, v));
    });
    for (let k = 0; k < chain.length; k++) {
      if (k + 1 < chain.length) cells.push(base[k], base[k + 1], diagram[k], diagram[k + 1]);
      cells.push(base[k], diagram[k]);
    }
  }
  return { xy, cells, displacement, values };
}

export function bounds(b: Built): [number, number, number, number] {
  const xs = b.nodes.map((n) => n[1]);
  const zs = b.nodes.map((n) => n[2]);
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
}

/** The frame in Basic 2D: one element per member, the supports, and the loads as point and distributed loads on the members. */
export function editorModel(b: Built, names: { model: string; load: string; material: string; section: string }) {
  const ids = Object.values(b.joints);
  const pos = (id: number) => b.nodes[id - 1];
  const loads: unknown[] = [];
  b.members.forEach((m, k) => {
    const chain = b.chains[m.name];
    for (const l of b.loads) {
      if (l.type === 'nodal') {
        const station = chain.nodes.indexOf(l.node);
        if (station < 0) continue;
        const [, x0, z0] = pos(chain.nodes[0]);
        const [, x1, z1] = pos(chain.nodes[chain.nodes.length - 1]);
        const [cx, cz] = [(x1 - x0) / m.length, (z1 - z0) / m.length];
        loads.push({ type: 'pointOnElement', data: { id: loads.length + 1, elementId: k + 1, a: (station * m.length) / SEGMENTS, p: l.fz * cx - l.fx * cz, caseId: 1 } });
      } else if (l.element === chain.elements[0] && m.q) {
        loads.push({ type: 'distributed', data: { id: loads.length + 1, elementId: k + 1, qI: m.q[0], qJ: m.q[1], caseId: 1 } });
      }
    }
  });
  return {
    m: '2d', dp: 'xy', nm: names.model, lx: 'zUpStrongAxis', sv: 7, sw: freshStamp(),
    n: ids.map((id) => [id, pos(id)[1], pos(id)[2]]),
    mt: [[1, names.material, shared.e, shared.nu, 0]],
    sc: b.members.map((m, k) => [k + 1, `${names.section} ${m.name}`, shared.area, m.i]),
    e: b.members.map((m, k) => [k + 1, 0, b.joints[m.start], b.joints[m.end], 1, k + 1]),
    s: Object.entries(b.supports).map(([name, type], k) => [k + 1, b.joints[name], type]),
    l: loads,
    lc: [{ id: 1, name: names.load, type: 'D' }],
    ni: [ids.length + 1, 2, b.members.length + 1, b.members.length + 1, Object.keys(b.supports).length + 1, loads.length + 1, 2, 1],
    _: { autoSolve: true },
  };
}
