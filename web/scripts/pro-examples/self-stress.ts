type P3 = [number, number, number];

export function nullSpace(a: number[][], cols: number, tol = 1e-9): number[][] {
  const m = a.map((row) => [...row]);
  const scale = Math.max(1e-300, ...m.flat().map(Math.abs));
  const pivots: number[] = [];
  let r = 0;
  for (let c = 0; c < cols && r < m.length; c++) {
    let best = r;
    for (let i = r + 1; i < m.length; i++) if (Math.abs(m[i]![c]!) > Math.abs(m[best]![c]!)) best = i;
    if (Math.abs(m[best]![c]!) < tol * scale) continue;
    [m[r], m[best]] = [m[best]!, m[r]!];
    const p = m[r]![c]!;
    for (let j = 0; j < cols; j++) m[r]![j]! /= p;
    for (let i = 0; i < m.length; i++) {
      if (i === r || m[i]![c] === 0) continue;
      const f = m[i]![c]!;
      for (let j = 0; j < cols; j++) m[i]![j]! -= f * m[r]![j]!;
    }
    pivots.push(c);
    r++;
  }
  const free = Array.from({ length: cols }, (_, c) => c).filter((c) => !pivots.includes(c));
  return free.map((f) => {
    const v = Array<number>(cols).fill(0);
    v[f] = 1;
    pivots.forEach((c, i) => { v[c] = -m[i]![f]!; });
    return v;
  });
}

/** The held nodes have no rows. */
export function equilibriumMatrix(nodes: P3[], bars: Array<[number, number]>, held: ReadonlySet<number> = new Set()): number[][] {
  const rows: number[][] = [];
  nodes.forEach((_, n) => {
    if (held.has(n)) return;
    for (let d = 0; d < 3; d++) {
      rows.push(bars.map(([i, j]) => {
        if (i !== n && j !== n) return 0;
        const [a, b] = i === n ? [nodes[i]!, nodes[j]!] : [nodes[j]!, nodes[i]!];
        return (b[d]! - a[d]!) / Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      }));
    }
  });
  return rows;
}

export interface FormBar { i: number; j: number; ea: number; rest: number }

/** Forces are tension positive. */
export function formFind(start: P3[], bars: FormBar[], held: ReadonlySet<number>, iterations = 400): { nodes: P3[]; forces: number[]; residual: number } {
  const x = start.map((p) => [...p] as P3);
  const dof = new Map<number, number>();
  x.forEach((_, n) => { if (!held.has(n)) dof.set(n, dof.size * 3); });
  const size = dof.size * 3;
  const state = () => {
    const r = Array<number>(size).fill(0), forces: number[] = [];
    const k = Array.from({ length: size }, () => Array<number>(size).fill(0));
    for (const b of bars) {
      const [p, q] = [x[b.i]!, x[b.j]!];
      const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = Math.hypot(...d), n = d.map((v) => v / L);
      const N = (b.ea * (L - b.rest)) / b.rest;
      forces.push(N);
      const ke = (a: number, c: number) => (b.ea / b.rest) * n[a]! * n[c]! + (N / L) * ((a === c ? 1 : 0) - n[a]! * n[c]!);
      for (const [node, sign] of [[b.i, 1], [b.j, -1]] as const) {
        const ri = dof.get(node);
        if (ri === undefined) continue;
        for (let a = 0; a < 3; a++) r[ri + a]! += sign * N * n[a]!;
        for (const [other, s2] of [[b.i, 1], [b.j, -1]] as const) {
          const ci = dof.get(other);
          if (ci === undefined) continue;
          for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) k[ri + a]![ci + c]! += sign * s2 * ke(a, c);
        }
      }
    }
    return { r, k, forces, norm: Math.hypot(...r) };
  };
  let s = state(), mu = 1e-3 * Math.max(...bars.map((b) => b.ea / b.rest));
  for (let it = 0; it < iterations && s.norm > 1e-9; it++) {
    const a = s.k.map((row, i) => row.map((v, j) => (i === j ? v + mu : v)));
    const step = solveSystem(a, s.r);
    const saved = x.map((p) => [...p] as P3);
    for (const [node, i] of dof) for (let c = 0; c < 3; c++) x[node]![c]! += step[i + c]!;
    const next = state();
    if (next.norm < s.norm) { s = next; mu = Math.max(mu / 3, 1e-12); }
    else { saved.forEach((p, n) => { x[n] = p; }); mu *= 4; }
  }
  return { nodes: x, forces: s.forces, residual: s.norm };
}

function solveSystem(a: number[][], rhs: number[]): number[] {
  const n = rhs.length, m = a.map((row, i) => [...row, rhs[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[p]![c]!)) p = r;
    [m[c], m[p]] = [m[p]!, m[c]!];
    for (let r = c + 1; r < n; r++) {
      const f = m[r]![c]! / m[c]![c]!;
      if (f) for (let k = c; k <= n; k++) m[r]![k]! -= f * m[c]![k]!;
    }
  }
  const out = Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let v = m[r]![n]!;
    for (let k = r + 1; k < n; k++) v -= m[r]![k]! * out[k]!;
    out[r] = v / m[r]![r]!;
  }
  return out;
}
