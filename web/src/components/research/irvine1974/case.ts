import shared from '../../../../../engine/tests/benchmarks/irvine_1974.json';
import paperData from '../../../../../research/benchmarks/irvine-1974/reference-results/paper-data.json';
import replayData from '../../../../../research/benchmarks/irvine-1974/results/stabileo_results.json';

export const benchmark = shared;
export const paper = paperData;
export const replay = replayData;
export const N: number = shared.elements;
const G: number = shared.g;
const IT = shared.iteration;

export type CaseKey = 'fox' | 'roof' | 'bridge';
export const CASE_KEYS: CaseKey[] = ['fox', 'roof', 'bridge'];
/** A cable: which of the report's cables, its span over its sag, and a factor on its EA. */
export type Run = { case: CaseKey; spanOverSag: number; eaScale: number };
export const DEFAULT = shared.page.default as Run;
export const RANGES = shared.page.ranges as Record<'spanOverSag' | 'eaScale', [number, number]>;
export const FRAMES: number[] = shared.frames;
export const PAPER_FRAME = FRAMES.indexOf(DEFAULT.spanOverSag);

export type Cable = {
  span: number; sag: number; w: number; h: number; ea: number; modulus: number; area: number;
  xs: number[]; zs: number[]; members: [number, number, number][]; lambda2: number; mass: number; c: number;
};

function fsum(v: number[]): number {
  let s = 0;
  let comp = 0;
  for (const x of v) {
    const t = s + x;
    comp += Math.abs(s) >= Math.abs(x) ? s - t + x : x - t + s;
    s = t;
  }
  return s + comp;
}

/** The cable as research/benchmarks/irvine-1974/model.py draws it: nodes on the parabola, members, H and lambda^2. */
export function cable(run: Run): Cable {
  const k = shared.cases[run.case];
  const { span, w, modulus } = k;
  const sag = span / run.spanOverSag;
  const xs = Array.from({ length: N + 1 }, (_, i) => (span * i) / N);
  const zs = xs.map((x) => (-4 * sag * x * (span - x)) / (span * span) + 0);
  const h = (w * span * span) / (8 * sag);
  const area = k.area * run.eaScale;
  const ea = modulus * area;
  const members = Array.from({ length: N }, (_, e): [number, number, number] => {
    const dx = xs[e + 1] - xs[e];
    const dz = zs[e + 1] - zs[e];
    return [dx, dz, Math.sqrt(dx * dx + dz * dz)];
  });
  const le = fsum(members.map(([dx, , l]) => (l * l * l) / (dx * dx)));
  const t = (w * span) / h;
  return { span, sag, w, h, ea, modulus, area, xs, zs, members, lambda2: (t * t * span * ea) / (h * le), mass: (w * span) / N / G, c: Math.sqrt(h / (w / G)) };
}

type Json = Record<string, unknown>;

/** The engine input as model.py writes it, with `extra` nodal forces [fx, fz] per node (kN) added to the dead load. */
export function model(run: Run, extra: ArrayLike<number> | null = null): Json {
  const cb = cable(run);
  const alpha = shared.alpha;
  const inertia = (shared.kappa * cb.h * cb.span * cb.span) / cb.modulus;
  const load = -(cb.w * cb.span) / N;
  const add = (k: number) => (extra ? extra[k] : 0);
  const loads: Json[] = [];
  for (let i = 1; i < N; i++) loads.push({ type: 'nodal', data: { nodeId: i + 1, fx: 0 + add(2 * i), fz: load + add(2 * i + 1), my: 0 } });
  cb.members.forEach(([dx, , l], e) => {
    const tension = (cb.h * l) / dx;
    loads.push({ type: 'thermal', data: { elementId: e + 1, dtUniform: -tension / (cb.ea * alpha), dtGradient: 0, alpha } });
  });
  return {
    nodes: Object.fromEntries(cb.xs.map((x, i) => [String(i + 1), { id: i + 1, x, z: cb.zs[i] }])),
    materials: { 1: { id: 1, e: cb.modulus / 1000, nu: 0.3 } },
    sections: { 1: { id: 1, a: cb.area, iz: inertia } },
    elements: Object.fromEntries(cb.members.map((_, e) => [String(e + 1), { id: e + 1, type: 'frame', nodeI: e + 1, nodeJ: e + 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }])),
    supports: { 1: { id: 1, nodeId: 1, type: 'pinned' }, 2: { id: 2, nodeId: N + 1, type: 'pinned' } },
    loads,
  };
}

export type Wasm = { solve_pdelta_2d(json: string, maxIter: number, tolerance: number): string };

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

type Raw = {
  converged: boolean;
  isStable: boolean;
  results: { displacements: { nodeId: number; ux: number; uz: number }[]; elementForces: { elementId: number; nStart: number }[] };
};

/** One P-Delta solve: [ux, uz] of every node and the axial force of every member (kN, tension positive). */
export function solve(w: Wasm, run: Run, extra: ArrayLike<number> | null): { u: Float64Array; axial: Float64Array } {
  const r = JSON.parse(w.solve_pdelta_2d(JSON.stringify(model(run, extra)), IT.pdeltaMaxIter, IT.pdeltaTolerance)) as Raw;
  if (!r.converged || !r.isStable) throw new Error('P-Delta did not converge to a stable state');
  const u = new Float64Array(2 * (N + 1));
  for (const d of r.results.displacements) {
    u[2 * (d.nodeId - 1)] = d.ux;
    u[2 * (d.nodeId - 1) + 1] = d.uz;
  }
  const axial = new Float64Array(N);
  for (const e of r.results.elementForces) axial[e.elementId - 1] = e.nStart;
  if (!u.every(Number.isFinite) || !axial.every(Number.isFinite)) throw new Error('cable solve failed');
  return { u, axial };
}

export type Mode = { bar: number; omega: number; shape: number[]; added: number[] };

function symmetrize(v: ArrayLike<number>, symmetric: boolean): number[] {
  const s = symmetric ? 1 : -1;
  return Array.from({ length: v.length }, (_, k) => {
    const i = k >> 1;
    const d = k & 1;
    return (v[k] + (d === 0 ? -s : s) * v[2 * (N - i) + d]) / 2;
  });
}

/** Starting vectors: vertical sines with 1, 3, 5 (symmetric) or 2, 4, 6 (antisymmetric) half waves. */
export function starts(symmetric: boolean, count: number = IT.subspace): number[][] {
  return Array.from({ length: count }, (_, j) => {
    const k = symmetric ? 2 * j + 1 : 2 * j + 2;
    return Array.from({ length: 2 * (N + 1) }, (_, q) => (q % 2 === 1 ? Math.sin((k * Math.PI * (q >> 1)) / N) : 0));
  });
}

/** K x = lambda M x for a small symmetric pair (Cholesky of M, then Jacobi), eigenvalues ascending, vectors[j][i]. */
export function generalized(k: number[][], m: number[][]): [number[], number[][]] {
  const n = k.length;
  const l = k.map(() => new Array<number>(n).fill(0));
  for (let j = 0; j < n; j++) {
    let s = m[j][j];
    for (let q = 0; q < j; q++) s -= l[j][q] * l[j][q];
    if (!(s > 0)) throw new Error('the subspace collapsed onto one mode');
    l[j][j] = Math.sqrt(s);
    for (let i = j + 1; i < n; i++) {
      let t = m[i][j];
      for (let q = 0; q < j; q++) t -= l[i][q] * l[j][q];
      l[i][j] = t / l[j][j];
    }
  }
  const inv = k.map(() => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    inv[i][i] = 1 / l[i][i];
    for (let j = 0; j < i; j++) {
      let t = 0;
      for (let q = j; q < i; q++) t -= l[i][q] * inv[q][j];
      inv[i][j] = t / l[i][i];
    }
  }
  const a = k.map((_, i) => k.map((__, j) => {
    let t = 0;
    for (let p = 0; p < n; p++) for (let q = 0; q < n; q++) t += inv[i][p] * k[p][q] * inv[j][q];
    return t;
  }));
  const v: number[][] = k.map((_, i) => k.map((__, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p][q] * a[p][q];
    let diag = 0;
    for (let p = 0; p < n; p++) diag += a[p][p] * a[p][p];
    if (off <= 1e-30 * diag) break;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        if (a[p][q] === 0) continue;
        const th = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let r = 0; r < n; r++) {
          const [rp, rq] = [a[r][p], a[r][q]];
          a[r][p] = c * rp - s * rq;
          a[r][q] = s * rp + c * rq;
        }
        for (let r = 0; r < n; r++) {
          const [pr, qr] = [a[p][r], a[q][r]];
          a[p][r] = c * pr - s * qr;
          a[q][r] = s * pr + c * qr;
        }
        for (let r = 0; r < n; r++) {
          const [rp, rq] = [v[r][p], v[r][q]];
          v[r][p] = c * rp - s * rq;
          v[r][q] = s * rp + c * rq;
        }
      }
    }
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((x, y) => a[x][x] - a[y][y]);
  const vectors = order.map((col) => Array.from({ length: n }, (_, i) => {
    let t = 0;
    for (let p = 0; p < n; p++) t += inv[p][i] * v[p][col];
    return t;
  }));
  return [order.map((col) => a[col][col]), vectors];
}

const pause = () => new Promise((r) => setTimeout(r, 0));

/**
 * The two lowest modes of one symmetry class by subspace iteration, with the steps of engine/tests/benchmarks/irvine_1974.rs:
 * every K^-1 M v is half the difference of the P-Delta responses to the vertical inertia forces M v, scaled down,
 * added to and taken from the dead load. Yields between engine solves; null when `stopped` says so.
 */
export async function modes(w: Wasm, run: Run, symmetric: boolean, start: number[][], stopped: () => boolean = () => false): Promise<Mode[] | null> {
  const cb = cable(run);
  const mass = Array.from({ length: 2 * (N + 1) }, (_, k) => (k % 2 === 0 || (k >> 1) === 0 || (k >> 1) === N ? 0 : cb.mass));
  const dot = (a: number[], b: number[]) => a.reduce((t, x, k) => t + x * b[k] * mass[k], 0);
  let vs = start.map((v) => symmetrize(v, symmetric));
  let prev: number[] = [];
  for (let iteration = 1; iteration <= IT.maxIterations; iteration++) {
    const us: number[][] = [];
    const ns: number[][] = [];
    for (const v of vs) {
      const push = v.map((x, k) => x * mass[k] * IT.scale);
      await pause();
      if (stopped()) return null;
      const a = solve(w, run, push);
      await pause();
      if (stopped()) return null;
      const b = solve(w, run, push.map((x) => -x));
      us.push(symmetrize(a.u.map((x, k) => (x - b.u[k]) / (2 * IT.scale)), symmetric));
      ns.push(Array.from(a.axial, (x, e) => (x - b.axial[e]) / (2 * IT.scale)));
    }
    const n = vs.length;
    const kr = us.map((_, i) => us.map((__, j) => 0.5 * (dot(us[i], vs[j]) + dot(us[j], vs[i]))));
    const mr = us.map((_, i) => us.map((__, j) => 0.5 * (dot(us[i], us[j]) + dot(us[j], us[i]))));
    const [lam, x] = generalized(kr, mr);
    const out: Mode[] = [];
    vs = [];
    lam.forEach((l, j) => {
      const v = us[0].map((_, q) => {
        let t = 0;
        for (let i = 0; i < n; i++) t += x[j][i] * us[i][q];
        return t;
      });
      let top = 0;
      for (let i = 0; i <= N; i++) if (Math.abs(v[2 * i + 1]) > Math.abs(top)) top = v[2 * i + 1];
      const shape = v.map((y) => y / top);
      const added = cb.members.map((_, e) => {
        let t = 0;
        for (let i = 0; i < n; i++) t += x[j][i] * ns[i][e];
        return t / top;
      });
      const omega = Math.sqrt(l);
      out.push({ bar: (omega * cb.span) / cb.c, omega, shape, added });
      vs.push(shape);
    });
    if (prev.length === lam.length && [0, 1].every((j) => Math.abs(lam[j] - prev[j]) <= IT.tolerance * lam[j])) return out;
    prev = lam;
  }
  throw new Error('subspace iteration did not converge');
}

/** h / (H P*): the horizontal tension added by a midspan point load P = P* w l (half the difference of P and -P). */
export function tension(w: Wasm, run: Run): number {
  const cb = cable(run);
  const at = (load: number) => {
    const extra = new Float64Array(2 * (N + 1));
    extra[2 * (N / 2) + 1] = -load;
    return solve(w, run, extra).axial;
  };
  const p = shared.pointLoad * cb.w * cb.span;
  const [down, up] = [at(p), at(-p)];
  let t = 0;
  cb.members.forEach(([dx, , l], e) => {
    t += (((down[e] - up[e]) / 2) * dx) / l;
  });
  return t / N / cb.h / shared.pointLoad;
}

/** Everything the page shows for one cable: S1, S2, A1, A2 (bars, shapes, added tension) and h / (H P*). */
export type Result = { run: Run; lambda2: number; h: number; sag: number; span: number; bars: number[]; omegas: number[]; shapes: number[][]; added: number[][]; hStar: number };

/** The page's live run: both classes, the two lowest vectors of each warm-started from `warm` (a previous result) when given. */
export async function live(w: Wasm, run: Run, warm: Result | null = null, stopped: () => boolean = () => false): Promise<Result | null> {
  const pick = (symmetric: boolean) => {
    const s = starts(symmetric);
    if (warm) [0, 1].forEach((j) => { s[j] = warm.shapes[symmetric ? j : j + 2]; });
    return s;
  };
  const sym = await modes(w, run, true, pick(true), stopped);
  if (!sym) return null;
  const anti = await modes(w, run, false, pick(false), stopped);
  if (!anti) return null;
  await pause();
  if (stopped()) return null;
  const cb = cable(run);
  const four = [sym[0], sym[1], anti[0], anti[1]];
  return {
    run, lambda2: cb.lambda2, h: cb.h, sag: cb.sag, span: cb.span,
    bars: four.map((m) => m.bar), omegas: four.map((m) => m.omega), shapes: four.map((m) => m.shape),
    added: four.map((m) => m.added.map((v) => (100 * v * cb.span) / 1000 / cb.h)), hStar: tension(w, run),
  };
}

/** Frame k of the replay: the report's flying fox at span/sag FRAMES[k], from the native run. */
export function replayResult(k: number): Result {
  const f = replay.frames[k];
  const run: Run = { case: 'fox', spanOverSag: FRAMES[k], eaScale: 1 };
  const cb = cable(run);
  return {
    run, lambda2: f.lambda2, h: cb.h, sag: cb.sag, span: cb.span, bars: f.bars, omegas: f.bars.map((b) => (b * cb.c) / cb.span),
    shapes: f.shapes, added: f.added, hStar: f.hStar,
  };
}

export const sameRun = (a: Run, b: Run) => a.case === b.case && a.spanOverSag === b.spanOverSag && a.eaScale === b.eaScale;
export const replayFrameOf = (run: Run) => (run.case === 'fox' && run.eaScale === 1 ? FRAMES.indexOf(run.spanOverSag) : -1);

function g(x: number, lam2: number) {
  return Math.sin(x) - Math.cos(x) * (x - (4 * x * x * x) / lam2);
}

/** omega l sqrt(m/H) of the k-th symmetric mode by the paper's Eq. 1.81, by bisection (half of it lies in ((k - 1/2) pi, (k + 1/2) pi)). */
export function symmetricRoot(lam2: number, k: number): number {
  let lo = (k - 0.5) * Math.PI;
  let hi = (k + 0.5) * Math.PI;
  let glo = g(lo, lam2);
  for (let i = 0; i < 200; i++) {
    const mid = 0.5 * (lo + hi);
    if (mid <= lo || mid >= hi) break;
    const gm = g(mid, lam2);
    if (gm < 0 === glo < 0) {
      lo = mid;
      glo = gm;
    } else hi = mid;
  }
  return lo + hi;
}

/** The paper's S1, S2, A1, A2 for a lambda^2: Eq. 1.81 and Eq. 1.73. */
export const theoryBars = (lam2: number) => [symmetricRoot(lam2, 1), symmetricRoot(lam2, 2), 2 * Math.PI, 4 * Math.PI];

/** h / (H P*) for a midspan point load by Eq. 1.32. */
export const tensionEq = (lam2: number) => 1.5 / (1 + 12 / lam2);

/** The drawing: the cable's nodes (x, z) and its members as line cells. */
export function drawing(run: Run): { xy: number[]; cells: number[] } {
  const cb = cable(run);
  return { xy: cb.xs.flatMap((x, i) => [x, cb.zs[i]]), cells: cb.members.flatMap((_, e) => [e, e + 1]) };
}

/** The factors on EA (span/sag 50) where the native run found the two cross-overs. */
export const crossoverScales = replay.crossovers.map((c) => c.eaScale);

export const clamp = (v: unknown, [lo, hi]: readonly [number, number]): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
