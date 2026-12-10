import shared from '../../../../../engine/tests/benchmarks/michell_1904.json';
import validation from '../../../../../research/benchmarks/michell-1904/VALIDATION.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export const EXACT = 1 + Math.PI / 2;
export const LIVE_DIVISIONS = [2, 3, 4, 6];
export const SIGMA = shared.stress;
type V2 = [number, number];
export type Ground = { nodes: V2[]; bars: [number, number, number][] };

const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));

/** Port of the native ground structure: every pair of grid nodes joined unless the bar passes through another node. */
export function ground(divisions: number): Ground {
  const h = 1 / divisions;
  const [nx, ny] = [2 * divisions, 2 * divisions];
  const nodes: V2[] = [];
  const grid: [number, number][] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { nodes.push([i * h, -1 + j * h]); grid.push([i, j]); }
  const bars: [number, number, number][] = [];
  for (let a = 0; a < nodes.length; a++) for (let b = a + 1; b < nodes.length; b++) {
    if (gcd(grid[b][0] - grid[a][0], grid[b][1] - grid[a][1]) !== 1) continue;
    bars.push([a, b, Math.hypot(nodes[b][0] - nodes[a][0], nodes[b][1] - nodes[a][1])]);
  }
  return { nodes, bars };
}

export type Problem = { g: Ground; left: number; right: number; load: number; rows: [number, number][]; index: number[][]; rhs: number[]; sign: number[] };

export function threePoint(divisions: number): Problem {
  const g = ground(divisions);
  const at = (x: number, y: number) => g.nodes.findIndex((n) => Math.abs(n[0] - x) < 1e-9 && Math.abs(n[1] - y) < 1e-9);
  const [left, right, load] = [at(0, 0), at(2, 0), at(1, 0)];
  const rows: [number, number][] = [];
  const index = g.nodes.map(() => [-1, -1]);
  g.nodes.forEach((_, k) => { if (k !== left && k !== right) for (const d of [0, 1]) { index[k][d] = rows.length; rows.push([k, d]); } });
  const f = (k: number, d: number) => (k === load && d === 1 ? -1 : 0);
  const sign = rows.map(([k, d]) => (-f(k, d) < 0 ? -1 : 1));
  const rhs = rows.map(([k, d], r) => -f(k, d) * sign[r]);
  return { g, left, right, load, rows, index, rhs, sign };
}

export function column(p: Problem, [a, b, l]: [number, number, number]): [number, number][] {
  const e = [(p.g.nodes[b][0] - p.g.nodes[a][0]) / l, (p.g.nodes[b][1] - p.g.nodes[a][1]) / l];
  const out: [number, number][] = [];
  for (const d of [0, 1]) {
    if (p.index[a][d] >= 0) out.push([p.index[a][d], (e[d] / l) * p.sign[p.index[a][d]]]);
    if (p.index[b][d] >= 0) out.push([p.index[b][d], (-e[d] / l) * p.sign[p.index[b][d]]]);
  }
  return out;
}

function cholesky(a: Float64Array, n: number): boolean {
  for (let j = 0; j < n; j++) {
    let s = a[j * n + j];
    for (let k = 0; k < j; k++) s -= a[j * n + k] ** 2;
    if (s <= 0) return false;
    const d = Math.sqrt(s);
    a[j * n + j] = d;
    for (let i = j + 1; i < n; i++) {
      let t = a[i * n + j];
      for (let k = 0; k < j; k++) t -= a[i * n + k] * a[j * n + k];
      a[i * n + j] = t / d;
    }
  }
  return true;
}

function cholSolve(l: Float64Array, n: number, b: number[]): number[] {
  const y = new Array(n).fill(0);
  for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= l[i * n + k] * y[k]; y[i] = s / l[i * n + i]; }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= l[k * n + i] * x[k]; x[i] = s / l[i * n + i]; }
  return x;
}

/** Port of the native interior point: min Σ x, A x = b, x ≥ 0 (Mehrotra predictor-corrector). */
export function interiorPoint(cols: [number, number][][], b: number[]): { x: number[]; y: number[] } | null {
  const [n, m] = [cols.length, b.length];
  const ax = (x: number[]) => { const r = new Array(m).fill(0); cols.forEach((c, j) => { for (const [i, v] of c) r[i] += v * x[j]; }); return r; };
  const aty = (y: number[]) => cols.map((c) => c.reduce((s, [i, v]) => s + v * y[i], 0));
  let [x, y, s] = [new Array(n).fill(1), new Array(m).fill(0), new Array(n).fill(1)];
  const bnorm = 1 + Math.max(...b.map(Math.abs));
  for (let it = 0; it < 200; it++) {
    const axv = ax(x);
    const rp = b.map((bi, i) => bi - axv[i]);
    const at = aty(y);
    const rd = at.map((v, j) => 1 - v - s[j]);
    const mu = x.reduce((t, v, j) => t + v * s[j], 0) / n;
    const primal = x.reduce((t, v) => t + v, 0);
    const dual = b.reduce((t, v, i) => t + v * y[i], 0);
    if (Math.max(...rp.map(Math.abs)) / bnorm < 1e-10 && Math.max(...rd.map(Math.abs)) < 1e-10 && Math.abs(primal - dual) < 1e-10 * (1 + Math.abs(primal))) return { x, y };
    const d = x.map((v, j) => v / s[j]);
    const mat = new Float64Array(m * m);
    cols.forEach((c, j) => { for (const [p, vp] of c) for (const [q, vq] of c) mat[p * m + q] += d[j] * vp * vq; });
    let diag = 0;
    for (let i = 0; i < m; i++) diag = Math.max(diag, mat[i * m + i]);
    for (let i = 0; i < m; i++) mat[i * m + i] += 1e-14 * diag;
    if (!cholesky(mat, m)) return null;
    const solveDir = (rc: number[]) => {
      const w = rc.map((v, j) => -v / s[j] + d[j] * rd[j]);
      const aw = ax(w);
      const dy = cholSolve(mat, m, rp.map((v, i) => v + aw[i]));
      const atdy = aty(dy);
      const ds = rd.map((v, j) => v - atdy[j]);
      const dx = rc.map((v, j) => v / s[j] - d[j] * ds[j]);
      return { dx, dy, ds };
    };
    const step = (v: number[], dv: number[]) => v.reduce((a, vi, j) => (dv[j] < 0 ? Math.min(a, -vi / dv[j]) : a), 1);
    const aff = solveDir(x.map((v, j) => -v * s[j]));
    const [ap0, ad0] = [step(x, aff.dx), step(s, aff.ds)];
    const muAff = x.reduce((t, v, j) => t + (v + ap0 * aff.dx[j]) * (s[j] + ad0 * aff.ds[j]), 0) / n;
    const sigma = (muAff / mu) ** 3;
    const dir = solveDir(x.map((v, j) => sigma * mu - v * s[j] - aff.dx[j] * aff.ds[j]));
    const [ap, ad] = [Math.min(1, 0.99 * step(x, dir.dx)), Math.min(1, 0.99 * step(s, dir.ds))];
    x = x.map((v, j) => v + ap * dir.dx[j]);
    s = s.map((v, j) => v + ad * dir.ds[j]);
    y = y.map((v, i) => v + ad * dir.dy[i]);
  }
  return null;
}

export type Optimum = { volume: number; forces: number[]; strainMax: number };

export function optimise(p: Problem): Optimum | null {
  const cols = p.g.bars.map((bar) => column(p, bar));
  const out = interiorPoint([...cols, ...cols.map((c) => c.map(([i, v]) => [i, -v] as [number, number]))], p.rhs);
  if (!out) return null;
  const m = p.g.bars.length;
  const forces = p.g.bars.map((bar, c) => (out.x[c] - out.x[m + c]) / bar[2]);
  const strainMax = Math.max(...cols.map((c) => Math.abs(c.reduce((t, [i, v]) => t + v * out.y[i], 0))));
  return { volume: out.x.reduce((t, v) => t + v, 0), forces, strainMax };
}

export const nativeRuns = validation.observations.runs;
export const vertex = validation.observations.vertex;

/** Bars with force above `cut` of the largest. */
export function layout(p: Problem, forces: number[], cut = 1e-4) {
  const top = Math.max(...forces.map(Math.abs));
  return p.g.bars.map((bar, i) => ({ bar, n: forces[i] })).filter((b) => Math.abs(b.n) > cut * top);
}

/** The layout in Basic 2D as members with rigid joints, solid circles of area |N| / σ, the two pins and the load. */
export function editorModel(p: Problem, forces: number[], label: string, loadCase: string, scaleM = 5) {
  const members = layout(p, forces, 1e-3);
  const used = new Map<number, number>();
  for (const { bar } of members) for (const k of [bar[0], bar[1]]) if (!used.has(k)) used.set(k, used.size + 1);
  for (const k of [p.left, p.right, p.load]) if (!used.has(k)) used.set(k, used.size + 1);
  const id = (k: number) => used.get(k)!;
  const loadKn = 100;
  return {
    m: '2d', dp: 'xy', nm: label, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: [...used.keys()].map((k) => [id(k), p.g.nodes[k][0] * scaleM, p.g.nodes[k][1] * scaleM]),
    mt: [[1, label, 200000, 0.3, 78.5]],
    sc: members.map(({ n }, i) => { const a = (Math.abs(n) * loadKn) / SIGMA; return [i + 1, `A = ${(a * 1e4).toFixed(2)} cm²`, a, (a * a) / (4 * Math.PI)]; }),
    e: members.map(({ bar }, i) => [i + 1, 0, id(bar[0]), id(bar[1]), 1, i + 1]),
    s: [[1, id(p.left), 'pinned'], [2, id(p.right), 'pinned']],
    l: [{ type: 'nodal', data: { id: 1, nodeId: id(p.load), fx: 0, fy: -loadKn, mz: 0, caseId: 1 } }],
    lc: [{ id: 1, name: loadCase, type: 'live' }],
    ni: [used.size + 1, 2, members.length + 1, members.length + 1, 3, 2, 2, 1],
    _: { autoSolve: true },
  };
}
