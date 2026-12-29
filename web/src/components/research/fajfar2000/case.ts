import shared from '../../../../../engine/tests/benchmarks/fajfar_2000.json';
import replayData from '../../../../../research/benchmarks/fajfar-2000/results/stabileo_results.json';

export const benchmark = shared;
export const replay = replayData;

export type PatternKey = 'paper' | 'mode' | 'uniform';
export const PATTERNS: PatternKey[] = ['paper', 'mode', 'uniform'];
export type Settings = { pattern: PatternKey; ag: number; tc: number };
export const DEFAULT = shared.page.default as Settings;
export const RANGES = shared.page.ranges as Record<'ag' | 'tc', [number, number]>;
export const LEVELS: number[] = shared.page.levels;
export const DUCTILITIES: number[] = shared.page.ductilities;
export const DEFORM_SCALE: number = shared.page.deformScale;
export const G: number = shared.spectrum.g;
export const ROOF = 13;
const NODES = shared.nodes.length;
const MASSES: number[] = shared.masses;
const SHARES: number[] = shared.shares;
const MP: number[] = shared.elements.map((e) => shared.sections[String(e.sectionId) as '1'].mp);
export const HEIGHTS: number[] = shared.zs;

export type Event = { lambda: number; shear: number; ux: number[]; uz: number[]; moments: [number, number][]; formed: [number, string][] };
export type Push = { pattern: PatternKey; phi: number[]; events: Event[]; mechanism: { ux: number[]; uz: number[] } };

const floorNode = (floor: number) => 1 + 3 * floor;

/** The lateral forces of a displacement shape, as model.py writes them: P_i = m_i Phi_i over the roof's, shared by tributary width. */
export function lateralLoads(phi: number[]) {
  const top = MASSES[3] * phi[3];
  const loads: { type: 'nodal'; data: { nodeId: number; fx: number; fy: number; fz: number; mx: number; my: number; mz: number } }[] = [];
  for (let f = 1; f <= 4; f++) {
    const p = (MASSES[f - 1] * phi[f - 1]) / top;
    SHARES.forEach((sh, c) => loads.push({ type: 'nodal', data: { nodeId: floorNode(f) + c, fx: p * sh, fy: 0, fz: 0, mx: 0, my: 0, mz: 0 } }));
  }
  return loads;
}

export function plasticInput(phi: number[]): typeof shared.sample {
  const input = structuredClone(shared.sample);
  input.solver.loads = lateralLoads(phi);
  return input;
}

export type Wasm = {
  solve_plastic_3d(json: string): string;
  solve_modal_3d(json: string, modes: number): string;
  solve_3d(input: unknown): unknown;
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

type Disp = { nodeId: number; ux: number; uz: number };
type RawStep = {
  loadFactor: number;
  hingesFormed?: { elementId: number; end: string }[];
  results: { displacements: Disp[]; elementForces: { elementId: number; myStart: number; myEnd: number }[] };
};
type RawPlastic = { isMechanism: boolean; steps: RawStep[]; hinges: { elementId: number; end: string; unloadedAt?: number }[] };

/** The engine's first mode with horizontal storey masses: period and the line-A floor displacements over the roof's. */
export function firstMode(w: Wasm): { period: number; phi: number[] } {
  const solver: Record<string, unknown> = { ...structuredClone(shared.sample.solver), loads: [], masses: { nodal: shared.modalMasses } };
  const r = JSON.parse(w.solve_modal_3d(JSON.stringify({ solver, densities: shared.modal.densities }), shared.modal.modes)) as { modes: { period: number; displacements: Disp[] }[] };
  const m = r.modes[0];
  const ux = (n: number) => m.displacements.find((d) => d.nodeId === n)!.ux;
  const roof = ux(ROOF);
  const phi = [1, 2, 3, 4].map((f) => ux(floorNode(f)) / roof);
  if (!phi.every(Number.isFinite) || !(m.period > 0)) throw new Error('first mode failed');
  return { period: m.period, phi };
}

/** The engine's event-to-event pushover under the pattern of `phi`, accumulated, and its collapse mechanism (hinges released, roof pushed one unit). */
export function pushover(w: Wasm, pattern: PatternKey, phi: number[]): Push {
  const r = JSON.parse(w.solve_plastic_3d(JSON.stringify(plasticInput(phi)))) as RawPlastic;
  if (!r.isMechanism) throw new Error('the pushover did not reach a mechanism');
  const sumP = lateralLoads(phi).reduce((s, l) => s + l.data.fx, 0);
  const ux = new Array<number>(NODES).fill(0);
  const uz = new Array<number>(NODES).fill(0);
  const moments: [number, number][] = MP.map(() => [0, 0]);
  const events: Event[] = r.steps.map((step) => {
    for (const d of step.results.displacements) {
      ux[d.nodeId - 1] += d.ux;
      uz[d.nodeId - 1] += d.uz;
    }
    for (const e of step.results.elementForces) {
      moments[e.elementId - 1][0] += e.myStart;
      moments[e.elementId - 1][1] += e.myEnd;
    }
    const formed = (step.hingesFormed ?? []).map((h): [number, string] => [h.elementId, h.end]).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1));
    return { lambda: step.loadFactor, shear: step.loadFactor * sumP, ux: [...ux], uz: [...uz], moments: moments.map((m): [number, number] => [m[0], m[1]]), formed };
  });
  const solver = structuredClone(shared.sample.solver) as unknown as { elements: Record<string, Record<string, unknown>>; supports: Record<string, Record<string, unknown>>; loads: unknown[] };
  solver.loads = [];
  for (const h of r.hinges) {
    if (h.unloadedAt !== undefined) throw new Error('a hinge unloaded during the pushover');
    solver.elements[String(h.elementId)][h.end === 'start' ? 'releaseMyStart' : 'releaseMyEnd'] = true;
  }
  solver.supports[String(ROOF)] = { ...solver.supports[String(ROOF)], rx: true, dx: 1 };
  const lin = w.solve_3d(solver) as { displacements: Disp[] };
  const mech = { ux: new Array<number>(NODES).fill(0), uz: new Array<number>(NODES).fill(0) };
  for (const d of lin.displacements) {
    mech.ux[d.nodeId - 1] = d.ux;
    mech.uz[d.nodeId - 1] = d.uz;
  }
  if (![...mech.ux, ...mech.uz, ...events.flatMap((e) => e.ux)].every(Number.isFinite)) throw new Error('pushover failed');
  return { pattern, phi, events, mechanism: mech };
}

/** The page's live run of one pattern; the first-mode pattern takes its shape from the engine's modal analysis first. */
export function live(w: Wasm, pattern: PatternKey): Push {
  const phi = pattern === 'mode' ? firstMode(w).phi : shared.phi[pattern];
  return pushover(w, pattern, phi);
}

export function replayPush(pattern: PatternKey): Push {
  const p = replay.patterns[pattern];
  return { pattern, phi: p.phi, events: p.events as Event[], mechanism: p.mechanism };
}

export const replayPeriod: number = replay.firstMode.period;

export function transformation(phi: number[]): { mStar: number; gamma: number } {
  let mStar = 0;
  let den = 0;
  MASSES.forEach((m, i) => {
    mStar += m * phi[i];
    den += m * phi[i] * phi[i];
  });
  return { mStar, gamma: mStar / den };
}

export type Capacity = {
  mStar: number; gamma: number; points: [number, number][]; fy: number; dy: number; dm: number; em: number; tStar: number; say: number;
};

/** The equivalent system: F* = V / Gamma, D* = D_t / Gamma (Eqs. 14, 15); yield force at the mechanism and D*_y from equal areas up to it. */
export function capacity(push: Push): Capacity {
  const { mStar, gamma } = transformation(push.phi);
  const points: [number, number][] = [[0, 0], ...push.events.map((e): [number, number] => [e.ux[ROOF - 1] / gamma, e.shear / gamma])];
  const [dm, fy] = points[points.length - 1];
  let em = 0;
  for (let i = 1; i < points.length; i++) em += 0.5 * (points[i][0] - points[i - 1][0]) * (points[i][1] + points[i - 1][1]);
  const dy = 2 * (dm - em / fy);
  return { mStar, gamma, points, fy, dy, dm, em, tStar: 2 * Math.PI * Math.sqrt((mStar * dy) / fy), say: fy / mStar };
}

/** The paper's elastic spectrum (Fig. 1a), m/s²: a line from ag to 2.5 ag at T_B, the plateau to T_C, then 2.5 ag T_C / T. */
export function spectrum(t: number, ag: number, tc: number): number {
  const s = shared.spectrum;
  const shape = t < s.tb ? s.atZero + ((s.plateau - s.atZero) * t) / s.tb : t <= tc ? s.plateau : (s.plateau * tc) / t;
  return shape * ag * G;
}

/** R_mu of Eqs. 4 and 5. */
export const reduction = (mu: number, t: number, tc: number) => (t < tc ? ((mu - 1) * t) / tc + 1 : mu);

export type Regime = 'elastic' | 'equal' | 'short';
export type Demand = { sae: number; sde: number; r: number; sd: number; mu: number; dt: number; regime: Regime };

/** Eqs. 1, 20-24 and Step 6: the demand on the equivalent system and the target top displacement. */
export function demand(cap: Capacity, ag: number, tc: number): Demand {
  const sae = spectrum(cap.tStar, ag, tc);
  const sde = (sae * cap.tStar * cap.tStar) / (4 * Math.PI * Math.PI);
  const r = sae / cap.say;
  const regime: Regime = r <= 1 ? 'elastic' : cap.tStar >= tc ? 'equal' : 'short';
  const sd = regime === 'short' ? (sde / r) * (1 + ((r - 1) * tc) / cap.tStar) : sde;
  return { sae, sde, r, sd, mu: sd / cap.dy, dt: cap.gamma * sd, regime };
}

export type State = { ux: number[]; uz: number[]; moments: [number, number][]; hinges: number; past: boolean };

/** The frame where the roof reaches `dt`: linear between events; past the mechanism it moves in the mechanism at constant forces. */
export function stateAt(push: Push, dt: number): State {
  let prev: Event | null = null;
  for (let k = 0; k < push.events.length; k++) {
    const e = push.events[k];
    if (dt <= e.ux[ROOF - 1]) {
      const r0 = prev ? prev.ux[ROOF - 1] : 0;
      const w = (dt - r0) / (e.ux[ROOF - 1] - r0);
      const lerp = (a: number[] | undefined, b: number[]) => b.map((v, q) => (a ? a[q] : 0) + w * (v - (a ? a[q] : 0)));
      return {
        ux: lerp(prev?.ux, e.ux), uz: lerp(prev?.uz, e.uz),
        moments: e.moments.map((m, q): [number, number] => [(prev ? prev.moments[q][0] : 0) + w * (m[0] - (prev ? prev.moments[q][0] : 0)), (prev ? prev.moments[q][1] : 0) + w * (m[1] - (prev ? prev.moments[q][1] : 0))]),
        hinges: push.events.slice(0, k).reduce((s, x) => s + x.formed.length, 0) + (w >= 1 ? e.formed.length : 0),
        past: false,
      };
    }
    prev = e;
  }
  const last = push.events[push.events.length - 1];
  const extra = dt - last.ux[ROOF - 1];
  return {
    ux: last.ux.map((v, q) => v + extra * push.mechanism.ux[q]), uz: last.uz.map((v, q) => v + extra * push.mechanism.uz[q]),
    moments: last.moments, hinges: push.events.reduce((s, x) => s + x.formed.length, 0), past: true,
  };
}

/** The state right after event k (its hinges formed). */
export function eventState(push: Push, k: number): State {
  const e = push.events[k];
  return { ux: e.ux, uz: e.uz, moments: e.moments, hinges: push.events.slice(0, k + 1).reduce((s, x) => s + x.formed.length, 0), past: false };
}

/** Floor displacements of line A (floor 0 to 4) and the storey drifts between them. */
export function floors(ux: number[]): { floors: number[]; drifts: number[] } {
  const fl = [0, 1, 2, 3, 4].map((f) => ux[floorNode(f) - 1]);
  return { floors: fl, drifts: [0, 1, 2, 3].map((s) => fl[s + 1] - fl[s]) };
}

/** Every hinge with the event that formed it (1-based), in order. */
export function hingeOrder(push: Push): { element: number; end: string; event: number }[] {
  return push.events.flatMap((e, k) => e.formed.map(([element, end]) => ({ element, end, event: k + 1 })));
}

/**
 * The demand spectrum of constant ductility mu in AD format (Eqs. 1-5): Sd in cm against Sa in g, for periods up to
 * the spectrum's cut-off, stopped where Sd passes `xMax` (cm).
 */
export function demandCurve(ag: number, tc: number, mu: number, xMax: number): [number, number][] {
  const out: [number, number][] = [];
  const at = (t: number): [number, number] => {
    const sae = spectrum(t, ag, tc);
    const r = reduction(mu, t, tc);
    return [(100 * mu * sae * t * t) / (r * 4 * Math.PI * Math.PI), sae / r / G];
  };
  const tEnd = shared.spectrum.cutOff;
  const ts: number[] = [0];
  for (let t = 0.005; t < tEnd; t += t < 0.2 ? 0.005 : 0.02) ts.push(t);
  ts.push(shared.spectrum.tb, tc, tEnd);
  ts.sort((a, b) => a - b);
  let prev: [number, number] | null = null;
  for (const t of ts) {
    const p = at(t);
    if (p[0] > xMax) {
      if (prev) {
        const w = (xMax - prev[0]) / (p[0] - prev[0]);
        out.push([xMax, prev[1] + w * (p[1] - prev[1])]);
      }
      break;
    }
    out.push(p);
    prev = p;
  }
  return out;
}

/** The viewer's drawing: every member in two halves with nodes of its own, so each half carries the |M|/Mp of its end. */
export function drawing(): { xy: number[]; cells: number[] } {
  const at = (id: number) => shared.nodes[id - 1];
  const xy: number[] = [];
  const cells: number[] = [];
  shared.elements.forEach((e, k) => {
    const a = at(e.nodeI);
    const b = at(e.nodeJ);
    xy.push(a.x, a.z, (a.x + b.x) / 2, (a.z + b.z) / 2, b.x, b.z);
    cells.push(3 * k, 3 * k + 1, 3 * k + 1, 3 * k + 2);
  });
  return { xy, cells };
}

export function drawn(state: State): { displacement: number[]; values: number[] } {
  const displacement: number[] = [];
  const values: number[] = [];
  shared.elements.forEach((e, k) => {
    const [i, j] = [e.nodeI - 1, e.nodeJ - 1];
    const mid = [(state.ux[i] + state.ux[j]) / 2, (state.uz[i] + state.uz[j]) / 2];
    displacement.push(state.ux[i], state.uz[i], mid[0], mid[1], state.ux[j], state.uz[j]);
    values.push(Math.min(1, Math.abs(state.moments[k][0]) / MP[k]), Math.min(1, Math.abs(state.moments[k][1]) / MP[k]));
  });
  return { displacement, values };
}

export const elementKind = (id: number): 'column' | 'beam' => shared.elements[id - 1].kind as 'column' | 'beam';
/** Storey (1-4) of a column, floor (1-4) of a beam, and the column line or bay. */
export function elementPlace(id: number): { kind: 'column' | 'beam'; level: number; line: number } {
  const e = shared.elements[id - 1];
  const a = shared.nodes[e.nodeI - 1];
  const b = shared.nodes[e.nodeJ - 1];
  const level = e.kind === 'column' ? HEIGHTS.indexOf(b.z) : HEIGHTS.indexOf(a.z);
  const line = e.kind === 'column' ? shared.xs.indexOf(a.x) : shared.xs.indexOf(Math.min(a.x, b.x));
  return { kind: e.kind as 'column' | 'beam', level, line };
}

export const samePattern = (a: Settings, b: Settings) => a.pattern === b.pattern;
export const clamp = (v: unknown, [lo, hi]: readonly [number, number]): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
