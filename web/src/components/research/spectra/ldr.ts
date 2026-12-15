/**
 * Load-dependent Ritz vectors for multi-support excitation, Wang and Der Kiureghian (2014),
 * Section 2.2, Eqs. (9)–(11): blocks of static solutions under −MR and then MY, mass-orthonormalised by
 * an eigen-decomposition, made stiffness-orthogonal by the reduced eigenproblem. K⁻¹ is the production
 * flexibility matrix; the loads that produce each vector are carried along so that K Y is known exactly.
 */

export type Basis = { omega: number[]; vectors: number[][]; loads: number[][] };

export function jacobiEigen(A: number[][]): { values: number[]; vectors: number[][] } {
  const n = A.length;
  const a = A.map(r => [...r]);
  const V: number[][] = a.map((_, i) => a.map((__, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    let diag = 0;
    for (let i = 0; i < n; i++) { diag = Math.max(diag, Math.abs(a[i][i])); for (let j = 0; j < n; j++) if (i !== j) off = Math.max(off, Math.abs(a[i][j])); }
    if (off < 1e-15 * diag) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(a[p][q]) < 1e-300) continue;
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1);
      const s = t * c;
      for (let r = 0; r < n; r++) { const [x, y] = [a[p][r], a[q][r]]; a[p][r] = c * x - s * y; a[q][r] = s * x + c * y; }
      for (let r = 0; r < n; r++) { const [x, y] = [a[r][p], a[r][q]]; a[r][p] = c * x - s * y; a[r][q] = s * x + c * y; }
      for (let r = 0; r < n; r++) { const [x, y] = [V[r][p], V[r][q]]; V[r][p] = c * x - s * y; V[r][q] = s * x + c * y; }
    }
  }
  const order = a.map((_, i) => i).sort((i, j) => a[i][i] - a[j][j]);
  return { values: order.map(i => a[i][i]), vectors: order.map(i => V.map(row => row[i])) };
}

const dot = (x: number[], y: number[], m?: number[]) => x.reduce((s, v, i) => s + v * y[i] * (m ? m[i] : 1), 0);
const apply = (F: number[][], f: number[]) => F.map(row => dot(row, f));

/** Mass-orthonormalise a block (and its loads) by Eq. (10): Y = Ŷ A Λ^(-1/2). */
function normalise(block: number[][], loads: number[][], mass: number[]) {
  const M1 = block.map(u => block.map(v => dot(u, v, mass)));
  const { values, vectors } = jacobiEigen(M1);
  const keep = values.map((v, i) => [v, i] as const).filter(([v]) => v > 1e-12 * Math.max(...values));
  const combine = (rows: number[][]) => keep.map(([v, i]) => rows[0].map((_, d) => rows.reduce((s, r, k) => s + r[d] * vectors[i][k], 0) / Math.sqrt(v)));
  return { block: combine(block), loads: combine(loads) };
}

export function ldrBasis(F: number[][], mass: number[], influence: number[][], count: number): Basis {
  const Y: number[][] = [];
  const L: number[][] = [];
  let loads = influence.map(r => r.map((v, i) => -mass[i] * v));
  while (Y.length < count) {
    let block = loads.map(f => apply(F, f));
    let blockLoads = loads.map(f => [...f]);
    for (let j = 0; j < Y.length; j++) {
      block = block.map((y, b) => { const g = dot(Y[j], y, mass); blockLoads[b] = blockLoads[b].map((v, i) => v - g * L[j][i]); return y.map((v, i) => v - g * Y[j][i]); });
    }
    const n = normalise(block, blockLoads, mass);
    if (!n.block.length) break;
    for (let k = 0; k < n.block.length && Y.length < count; k++) { Y.push(n.block[k]); L.push(n.loads[k]); }
    loads = n.block.map(y => y.map((v, i) => mass[i] * v));
    blockLoads = [];
  }
  const Kbar = Y.map(u => L.map(l => dot(u, l)));
  const sym = Kbar.map((row, i) => row.map((v, j) => 0.5 * (v + Kbar[j][i])));
  const { values, vectors } = jacobiEigen(sym);
  const mix = (rows: number[][]) => vectors.map(phi => rows[0].map((_, d) => rows.reduce((s, r, k) => s + r[d] * phi[k], 0)));
  return { omega: values.map(Math.sqrt), vectors: mix(Y), loads: mix(L) };
}

export function modalBasis(omega: number[], shapes: number[][], mass: number[], count: number): Basis {
  const vectors = shapes.slice(0, count).map(s => { const n = Math.sqrt(dot(s, s, mass)); return s.map(v => v / n); });
  return { omega: omega.slice(0, count), vectors, loads: vectors.map((v, i) => v.map((x, d) => omega[i] ** 2 * mass[d] * x)) };
}

/** Effective participation b[q][k][i] = −z_q(ψ_i) ψ_iᵀ M r_k for a basis, with z from the unit-load responses. */
export function participation(basis: Basis, mass: number[], influence: number[][], unitResponses: number[][]): number[][][] {
  const responses = basis.loads.map(l => unitResponses[0].map((_, q) => l.reduce((s, f, j) => s + f * unitResponses[j][q], 0)));
  return unitResponses[0].map((_, q) => influence.map(r => basis.vectors.map((psi, i) => -responses[i][q] * dot(psi, r, mass))));
}
