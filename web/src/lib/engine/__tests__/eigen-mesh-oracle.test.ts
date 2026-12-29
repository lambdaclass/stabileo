import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore, uiStore, historyStore } from '../../store';
import { bucklingBasic2D, withFirstModeB2 } from '../../actions/second-order';
import { basicModal2D, basicModal3D, basicBuckling3D, EIGEN_PIECES } from '../eigen-mesh';
import { G } from '../dynamics/requests';
import { solveBuckling3D } from '../wasm-solver';

type Mat = number[][];
const zeros = (n: number, m = n): Mat => Array.from({ length: n }, () => new Array(m).fill(0));

function cholesky(A: Mat): Mat {
  const n = A.length, L = zeros(n);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = A[i][j];
    for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
    L[i][j] = i === j ? Math.sqrt(s) : s / L[j][j];
  }
  return L;
}
function lowerInverse(L: Mat): Mat {
  const n = L.length, X = zeros(n);
  for (let c = 0; c < n; c++) for (let i = 0; i < n; i++) {
    let s = i === c ? 1 : 0;
    for (let k = 0; k < i; k++) s -= L[i][k] * X[k][c];
    X[i][c] = s / L[i][i];
  }
  return X;
}
function jacobi(A0: Mat): number[] {
  const A = A0.map((r) => [...r]), n = A.length;
  for (let sweep = 0; sweep < 200; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += A[p][q] ** 2;
    if (off < 1e-30) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(A[p][q]) < 1e-300) continue;
      const th = (A[q][q] - A[p][p]) / (2 * A[p][q]);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const kp = A[k][p], kq = A[k][q]; A[k][p] = c * kp - s * kq; A[k][q] = s * kp + c * kq; }
      for (let k = 0; k < n; k++) { const pk = A[p][k], qk = A[q][k]; A[p][k] = c * pk - s * qk; A[q][k] = s * pk + c * qk; }
    }
  }
  return A.map((r, i) => r[i]);
}
/** Eigenvalues μ of B x = μ A x, A positive definite. */
function generalized(A: Mat, B: Mat): number[] {
  const Li = lowerInverse(cholesky(A)), n = A.length;
  const T = zeros(n), C = zeros(n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { let s = 0; for (let k = 0; k <= i; k++) s += Li[i][k] * B[k][j]; T[i][j] = s; }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { let s = 0; for (let k = 0; k <= j; k++) s += T[i][k] * Li[j][k]; C[i][j] = s; }
  return jacobi(C);
}
function solveLinear(A0: Mat, b0: number[]): number[] {
  const n = b0.length, A = A0.map((r) => [...r]), b = [...b0];
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; }
  return x;
}

/** The portal example by hand: columns 30×30, beam 20×50, H-25, fixed bases, 15 kN/m on the beam and 10 kN at the top left. */
function portalOracle(n: number) {
  const E = 30000 * 1000, colA = 0.09, colI = 0.000675, bA = 0.1, bI = 0.2 * 0.5 ** 3 / 12;
  const mu = 25 / G;
  const coords: Array<[number, number]> = [];
  const key = (x: number, y: number) => { const i = coords.findIndex(([a, b]) => Math.abs(a - x) < 1e-12 && Math.abs(b - y) < 1e-12); if (i >= 0) return i; coords.push([x, y]); return coords.length - 1; };
  const els: Array<{ i: number; j: number; E: number; A: number; I: number; m: number; q: number }> = [];
  const members = [
    { xi: 0, yi: 0, xj: 0, yj: 4, A: colA, I: colI, q: 0 },
    { xi: 0, yi: 4, xj: 6, yj: 4, A: bA, I: bI, q: -15 },
    { xi: 6, yi: 0, xj: 6, yj: 4, A: colA, I: colI, q: 0 },
  ];
  for (const mb of members) for (let k = 0; k < n; k++) {
    const a = k / n, b = (k + 1) / n;
    els.push({ i: key(mb.xi + a * (mb.xj - mb.xi), mb.yi + a * (mb.yj - mb.yi)), j: key(mb.xi + b * (mb.xj - mb.xi), mb.yi + b * (mb.yj - mb.yi)), E, A: mb.A, I: mb.I, m: mu * mb.A, q: mb.q });
  }
  const N = coords.length * 3;
  const K = zeros(N), M = zeros(N), F = new Array(N).fill(0);
  const fixed = new Set([key(0, 0), key(6, 0)].flatMap((p) => [3 * p, 3 * p + 1, 3 * p + 2]));
  F[3 * key(0, 4)] += 10;
  const local = els.map((e) => {
    const [x1, y1] = coords[e.i], [x2, y2] = coords[e.j];
    const L = Math.hypot(x2 - x1, y2 - y1), c = (x2 - x1) / L, s = (y2 - y1) / L;
    const T = zeros(6);
    for (const o of [0, 3]) { T[o][o] = c; T[o][o + 1] = s; T[o + 1][o] = -s; T[o + 1][o + 1] = c; T[o + 2][o + 2] = 1; }
    const EA = e.E * e.A / L, EI = e.E * e.I;
    const k = zeros(6);
    k[0][0] = k[3][3] = EA; k[0][3] = k[3][0] = -EA;
    const b = [[12 / L ** 3, 6 / L ** 2, -12 / L ** 3, 6 / L ** 2], [6 / L ** 2, 4 / L, -6 / L ** 2, 2 / L], [-12 / L ** 3, -6 / L ** 2, 12 / L ** 3, -6 / L ** 2], [6 / L ** 2, 2 / L, -6 / L ** 2, 4 / L]];
    const bi = [1, 2, 4, 5];
    for (let r = 0; r < 4; r++) for (let cc = 0; cc < 4; cc++) k[bi[r]][bi[cc]] = EI * b[r][cc];
    const m = zeros(6), mL = e.m * L;
    m[0][0] = m[3][3] = mL / 3; m[0][3] = m[3][0] = mL / 6;
    const mb = [[156, 22 * L, 54, -13 * L], [22 * L, 4 * L * L, 13 * L, -3 * L * L], [54, 13 * L, 156, -22 * L], [-13 * L, -3 * L * L, -22 * L, 4 * L * L]];
    for (let r = 0; r < 4; r++) for (let cc = 0; cc < 4; cc++) m[bi[r]][bi[cc]] = mL / 420 * mb[r][cc];
    const qy = e.q;
    const fLocalGlobalY = [0, qy * L / 2, qy * L * L / 12, 0, qy * L / 2, -qy * L * L / 12];
    const dofs = [3 * e.i, 3 * e.i + 1, 3 * e.i + 2, 3 * e.j, 3 * e.j + 1, 3 * e.j + 2];
    const rot = (A: Mat) => { const R = zeros(6); for (let p = 0; p < 6; p++) for (let q = 0; q < 6; q++) { let v = 0; for (let a = 0; a < 6; a++) for (let bb = 0; bb < 6; bb++) v += T[a][p] * A[a][bb] * T[bb][q]; R[p][q] = v; } return R; };
    const kg = rot(k), mg = rot(m);
    for (let p = 0; p < 6; p++) { F[dofs[p]] += c === 1 ? fLocalGlobalY[p] : 0; for (let q = 0; q < 6; q++) { K[dofs[p]][dofs[q]] += kg[p][q]; M[dofs[p]][dofs[q]] += mg[p][q]; } }
    return { T, k, L, dofs, EA };
  });
  const free = [...Array(N).keys()].filter((d) => !fixed.has(d));
  const sub = (A: Mat) => free.map((r) => free.map((c) => A[r][c]));
  const u = new Array(N).fill(0);
  solveLinear(sub(K), free.map((d) => F[d])).forEach((v, i) => { u[free[i]] = v; });
  const Kg = zeros(N);
  for (const el of local) {
    const ug = el.dofs.map((d) => u[d]);
    const ul = el.T.map((row) => row.reduce((s, v, i) => s + v * ug[i], 0));
    const Nax = el.EA * (ul[3] - ul[0]);
    const L = el.L, g = zeros(6), c = Nax / (30 * L);
    const gb = [[36, 3 * L, -36, 3 * L], [3 * L, 4 * L * L, -3 * L, -L * L], [-36, -3 * L, 36, -3 * L], [3 * L, -L * L, -3 * L, 4 * L * L]];
    const bi = [1, 2, 4, 5];
    for (let r = 0; r < 4; r++) for (let cc = 0; cc < 4; cc++) g[bi[r]][bi[cc]] = c * gb[r][cc];
    for (let p = 0; p < 6; p++) for (let q = 0; q < 6; q++) { let v = 0; for (let a = 0; a < 6; a++) for (let bb = 0; bb < 6; bb++) v += el.T[a][p] * g[a][bb] * el.T[bb][q]; Kg[el.dofs[p]][el.dofs[q]] += v; }
  }
  const mus = generalized(sub(K), sub(Kg).map((r) => r.map((v) => -v)));
  const lambdas = mus.filter((m) => m > 1e-12).map((m) => 1 / m).sort((a, b) => a - b);
  const om2 = generalized(sub(M), sub(K)).sort((a, b) => a - b);
  return { lambdas: lambdas.slice(0, 4), freqs: om2.slice(0, 6).map((w) => Math.sqrt(w) / (2 * Math.PI)) };
}

const close = (got: number[], want: number[], rel: number) => {
  expect(got.length).toBeGreaterThanOrEqual(want.length);
  want.forEach((w, i) => expect(Math.abs(got[i] / w - 1), `mode ${i + 1}: ${got[i]} against ${w}`).toBeLessThan(rel));
};

describe('Basic Pcr and Dynamic against an independent frame model of the portal example', () => {
  const hand = portalOracle(EIGEN_PIECES);
  const oneElement = portalOracle(1);
  beforeEach(async () => {
    historyStore.clear();
    uiStore.analysisMode = '2d';
    await modelStore.loadExample('portal-frame');
  });

  it('cutting members matters: one element per member misses the third frequency by more than 40 %', () => {
    expect(oneElement.freqs[2] / hand.freqs[2] - 1).toBeGreaterThan(0.4);
    expect(hand.freqs[3] / portalOracle(16).freqs[3] - 1).toBeLessThan(0.005);
  });

  it('2D: λ and f of every mode shown are the hand model\'s', () => {
    const input = modelStore.buildSolverInput(false)!;
    const bk = bucklingBasic2D(input) as { modes: Array<{ loadFactor: number }> };
    close(bk.modes.map((m) => m.loadFactor), hand.lambdas, 1e-9);
    const md = basicModal2D(input, modelStore.model) as { modes: Array<{ frequency: number; period: number; displacements: Array<{ nodeId: number }> }>; meshGeometry?: { nodes: unknown[] } };
    close(md.modes.map((m) => m.frequency), hand.freqs, 1e-9);
    md.modes.forEach((m) => expect(m.period * m.frequency).toBeCloseTo(1, 12));
    expect(md.meshGeometry!.nodes.length).toBe(4 + 3 * (EIGEN_PIECES - 1));
    expect(new Set(md.modes[0].displacements.map((d) => d.nodeId)).size).toBe(md.meshGeometry!.nodes.length);
  });

  it('3D: the same plane portal gives the same λ and f, on the model\'s own nodes and members', () => {
    uiStore.analysisMode = '3d';
    const meshed = modelStore.buildMeshedSolverInput3D(EIGEN_PIECES, false, false, { basic: true, expandMemberOffsets: false })!;
    const bk = basicBuckling3D(meshed) as { modes: Array<{ loadFactor: number; displacements: Array<{ nodeId: number }> }>; elementData: Array<{ elementId: number; effectiveLength: number; kEffective: number; length: number }> };
    close(bk.modes.map((m) => m.loadFactor), hand.lambdas, 1e-6);
    expect((bk as { certificate?: unknown }).certificate, 'the buckling certificate survives folding the pieces back').toEqual((solveBuckling3D(meshed.input) as { certificate?: unknown }).certificate);
    const md = basicModal3D(meshed, modelStore.model) as { modes: Array<{ frequency: number; displacements: Array<{ nodeId: number }> }> };
    close(md.modes.map((m) => m.frequency), hand.freqs, 1e-6);
    const nodes = [...modelStore.nodes.keys()].sort();
    for (const m of [...bk.modes, ...md.modes]) expect([...new Set(m.displacements.map((d) => d.nodeId))].sort()).toEqual(nodes);
    expect(bk.elementData.length).toBeGreaterThan(0);
    const pd = modelStore.buildMeshedSolverInput3D(EIGEN_PIECES, false, false, { basic: true, expandMemberOffsets: false, caseDisplacements: true })!;
    expect(withFirstModeB2(pd.input, { b2Factor: 0, isStable: true }).secondOrder!.lambda1! / hand.lambdas[0] - 1, 'the 3D P-Δ reads B₂ from the λ₁ Pcr shows').toBeLessThan(1e-6);
    for (const d of bk.elementData) {
      expect(modelStore.elements.has(d.elementId)).toBe(true);
      expect(d.kEffective).toBeCloseTo(d.effectiveLength / d.length, 9);
    }
  });
});
