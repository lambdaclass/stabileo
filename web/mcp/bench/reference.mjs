// An independent plane-frame stiffness solver for the bench's reference answers: Euler-Bernoulli
// members (or pin-ended bars), nodal loads, uniform loads given per metre of member in global axes.
// Written from scratch here, sharing no code with Stabileo, and checked against the closed forms of
// the first tasks before it answers the hard ones.

/** model: { nodes: {id: [x, y]}, members: [{id, i, j, E, A, I, truss?, q?: [qx, qy] global per metre}], fixed: {id: [ux, uy, rz]}, loads: {id: [fx, fy, mz]} } */
export function solveFrame(model) {
  const ids = Object.keys(model.nodes).map(Number);
  const index = new Map(ids.map((id, k) => [id, k]));
  const n = ids.length * 3;
  const K = Array.from({ length: n }, () => new Float64Array(n));
  const F = new Float64Array(n);
  const local = [];
  for (const m of model.members) {
    const [xi, yi] = model.nodes[m.i], [xj, yj] = model.nodes[m.j];
    const L = Math.hypot(xj - xi, yj - yi), c = (xj - xi) / L, s = (yj - yi) / L;
    const EA = m.E * m.A / L, EI = m.truss ? 0 : m.E * m.I;
    const k = [
      [EA, 0, 0, -EA, 0, 0],
      [0, 12 * EI / L ** 3, 6 * EI / L ** 2, 0, -12 * EI / L ** 3, 6 * EI / L ** 2],
      [0, 6 * EI / L ** 2, 4 * EI / L, 0, -6 * EI / L ** 2, 2 * EI / L],
      [-EA, 0, 0, EA, 0, 0],
      [0, -12 * EI / L ** 3, -6 * EI / L ** 2, 0, 12 * EI / L ** 3, -6 * EI / L ** 2],
      [0, 6 * EI / L ** 2, 2 * EI / L, 0, -6 * EI / L ** 2, 4 * EI / L],
    ];
    const T = [[c, s, 0, 0, 0, 0], [-s, c, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0], [0, 0, 0, c, s, 0], [0, 0, 0, -s, c, 0], [0, 0, 0, 0, 0, 1]];
    const [qx, qy] = m.q ?? [0, 0];
    const wa = qx * c + qy * s, wp = -qx * s + qy * c;
    const fef = m.truss ? [wa * L / 2, wp * L / 2, 0, wa * L / 2, wp * L / 2, 0] : [wa * L / 2, wp * L / 2, wp * L * L / 12, wa * L / 2, wp * L / 2, -wp * L * L / 12];
    const dofs = [...[0, 1, 2].map((d) => index.get(m.i) * 3 + d), ...[0, 1, 2].map((d) => index.get(m.j) * 3 + d)];
    for (let a = 0; a < 6; a++) {
      for (let b = 0; b < 6; b++) {
        let v = 0;
        for (let p = 0; p < 6; p++) for (let q = 0; q < 6; q++) v += T[p][a] * k[p][q] * T[q][b];
        K[dofs[a]][dofs[b]] += v;
      }
      let f = 0;
      for (let p = 0; p < 6; p++) f += T[p][a] * fef[p];
      F[dofs[a]] += f;
    }
    local.push({ m, k, T, fef, dofs, L });
  }
  for (const [id, f] of Object.entries(model.loads ?? {})) for (let d = 0; d < 3; d++) F[index.get(Number(id)) * 3 + d] += f[d] ?? 0;
  const held = new Set();
  for (const [id, r] of Object.entries(model.fixed)) r.forEach((h, d) => { if (h) held.add(index.get(Number(id)) * 3 + d); });
  for (const m of model.members) if (m.truss) for (const id of [m.i, m.j]) { const dof = index.get(id) * 3 + 2; if (!model.members.some((o) => !o.truss && (o.i === id || o.j === id))) held.add(dof); }
  const free = [...Array(n).keys()].filter((d) => !held.has(d));
  const A = free.map((r) => free.map((c) => K[r][c]));
  const b = free.map((r) => F[r]);
  for (let col = 0; col < free.length; col++) {
    let piv = col;
    for (let r = col + 1; r < free.length; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
    [A[col], A[piv]] = [A[piv], A[col]]; [b[col], b[piv]] = [b[piv], b[col]];
    for (let r = col + 1; r < free.length; r++) {
      const f = A[r][col] / A[col][col];
      if (!f) continue;
      for (let c2 = col; c2 < free.length; c2++) A[r][c2] -= f * A[col][c2];
      b[r] -= f * b[col];
    }
  }
  const x = new Float64Array(free.length);
  for (let r = free.length - 1; r >= 0; r--) { let s = b[r]; for (let c2 = r + 1; c2 < free.length; c2++) s -= A[r][c2] * x[c2]; x[r] = s / A[r][r]; }
  const u = new Float64Array(n);
  free.forEach((d, k) => { u[d] = x[k]; });
  const reactions = {};
  for (const id of Object.keys(model.fixed)) {
    const k0 = index.get(Number(id)) * 3;
    reactions[id] = [0, 1, 2].map((d) => { let r = -F[k0 + d]; for (let c2 = 0; c2 < n; c2++) r += K[k0 + d][c2] * u[c2]; return r; });
  }
  const forces = {};
  for (const e of local) {
    const ug = e.dofs.map((d) => u[d]);
    const ul = e.T.map((row) => row.reduce((s, t, k) => s + t * ug[k], 0));
    const f = e.k.map((row, a) => row.reduce((s, kk, b2) => s + kk * ul[b2], 0) - e.fef[a]);
    forces[e.m.id] = { N: -f[0], V: f[1], Mi: f[2], Mj: f[5], L: e.L };
  }
  const disp = Object.fromEntries(ids.map((id) => [id, [u[index.get(id) * 3], u[index.get(id) * 3 + 1], u[index.get(id) * 3 + 2]]]));
  return { disp, reactions, forces };
}
