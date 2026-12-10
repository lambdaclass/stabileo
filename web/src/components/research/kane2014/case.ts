import shared from '../../../../../engine/tests/benchmarks/kane_2014.json';
import validation from '../../../../../research/benchmarks/kane-2014/VALIDATION.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export const ROWS = [8, 12, 16];
export const X = 0.1;
type V2 = [number, number];
const add = (u: V2, v: V2): V2 => [u[0] + v[0], u[1] + v[1]];
const sub = (u: V2, v: V2): V2 => [u[0] - v[0], u[1] - v[1]];
const mul = (s: number, v: V2): V2 => [s * v[0], s * v[1]];

/** a_1 = (1, 0), a_2 at 120°, a_3 at 240°. */
export const lattice = (p: number): V2 => { const t = (2 * Math.PI * (p - 1)) / 3; return [Math.cos(t), Math.sin(t)]; };
const idx = (p: number) => ((((p - 1) % 3) + 3) % 3) + 1;

/** Kane and Lubensky's site positions d_1, d_2, d_3 for (x_1, x_2, x_3; z). */
export function sites(x: [number, number, number], z = 0): [V2, V2, V2] {
  const xp = (p: number) => x[idx(p) - 1];
  const y = (p: number) => z / 3 + xp(p - 1) - xp(p + 1);
  const s = (p: number) => add(mul(xp(p), sub(lattice(idx(p - 1)), lattice(idx(p + 1)))), mul(y(p), lattice(idx(p))));
  return [add(mul(0.5, lattice(1)), s(2)), sub(mul(0.5, lattice(2)), s(1)), mul(0.5, lattice(3))];
}

/** R_T = Σ a_p sgn(x_p)/2 in the basis (a_1, a_1 + a_2). */
export function polarization(x: [number, number, number]): [number, number] {
  const r = [1, 2, 3].reduce<V2>((acc, p) => add(acc, mul(Math.sign(x[p - 1]) / 2, lattice(p))), [0, 0]);
  const b = add(lattice(1), lattice(2));
  const det = Math.sqrt(3) / 2;
  return [Math.round((r[0] * b[1] - r[1] * b[0]) / det) + 0, Math.round(r[1] / det) + 0];
}

/** The two triangles of a cell, as (site, Δi, Δj): R + a_1 = (i + 1, j), R − a_3 = (i, j + 1), R + a_2 = (i − 1, j + 1). */
export const TRIANGLES: [number, number, number][][] = [[[0, 0, 0], [1, 1, 0], [2, 0, 1]], [[1, 0, 0], [0, -1, 1], [2, 0, 1]]];

export type Bar = { i: number; j: number; shift: V2; sign: number };
export type Strip = { nodes: V2[]; bars: Bar[]; row: number[] };

/** One cell wide, `rows` high along a_1 + a_2, the displacements flipping sign from one cell to the next (k = π); a site no bond reaches is left out. */
export function strip(x: [number, number, number], rows: number): Strip {
  const d = sites(x);
  const [a1, b] = [lattice(1), add(lattice(1), lattice(2))];
  const nodes: V2[] = [];
  const row: number[] = [];
  for (let j = 0; j < rows; j++) for (let p = 0; p < 3; p++) { nodes.push(add(mul(j, b), d[p])); row.push(j); }
  const at = (i: number, j: number, p: number) => (j < 0 || j >= rows ? null : { id: 3 * j + p, shift: mul(i, a1), sign: i % 2 === 0 ? 1 : -1 });
  const bars: Bar[] = [];
  for (let j = 0; j < rows; j++) for (const t of TRIANGLES) {
    for (const [u, v] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) {
      const [eu, ev] = [at(u[1], j + u[2], u[0]), at(v[1], j + v[2], v[0])];
      if (eu && ev) bars.push({ i: eu.id, j: ev.id, shift: sub(ev.shift, eu.shift), sign: eu.sign * ev.sign });
    }
  }
  const keep = new Map<number, number>();
  for (const bar of bars) for (const k of [bar.i, bar.j]) keep.set(k, 0);
  let next = 0;
  for (let k = 0; k < nodes.length; k++) if (keep.has(k)) keep.set(k, next++);
  return {
    nodes: nodes.filter((_, k) => keep.has(k)),
    row: row.filter((_, k) => keep.has(k)),
    bars: bars.map((bar) => ({ ...bar, i: keep.get(bar.i)!, j: keep.get(bar.j)! })),
  };
}

function equilibrium(s: Strip): number[][] {
  const a = Array.from({ length: 2 * s.nodes.length }, () => new Array(s.bars.length).fill(0));
  s.bars.forEach((bar, c) => {
    const e = sub(add(s.nodes[bar.j], bar.shift), s.nodes[bar.i]);
    const l = Math.hypot(e[0], e[1]);
    for (let d = 0; d < 2; d++) {
      a[2 * bar.i + d][c] -= e[d] / l;
      a[2 * bar.j + d][c] += (bar.sign * e[d]) / l;
    }
  });
  return a;
}

/** Cyclic Jacobi on a symmetric matrix: eigenvalues and column eigenvectors. */
export function jacobi(m: number[][]): { values: number[]; vectors: number[][] } {
  const n = m.length;
  const a = m.map((r) => [...r]);
  const v: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p][q] ** 2;
    if (off < 1e-30) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(a[p][q]) < 1e-300) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const c = 1 / Math.sqrt(t * t + 1);
      const s = t * c;
      for (let k = 0; k < n; k++) {
        const [akp, akq] = [a[k][p], a[k][q]];
        a[k][p] = c * akp - s * akq;
        a[k][q] = s * akp + c * akq;
      }
      for (let k = 0; k < n; k++) {
        const [apk, aqk] = [a[p][k], a[q][k]];
        a[p][k] = c * apk - s * aqk;
        a[q][k] = s * apk + c * aqk;
      }
      for (let k = 0; k < n; k++) {
        const [vkp, vkq] = [v[k][p], v[k][q]];
        v[k][p] = c * vkp - s * vkq;
        v[k][q] = s * vkp + c * vkq;
      }
    }
  }
  return { values: a.map((r, i) => r[i]), vectors: v };
}

export type Modes = { zeros: number; density: number[]; bottom: number; top: number };

/** Zero modes of the strip and their density per site: the projector's diagonal, basis independent. */
export function zeroModes(s: Strip): Modes {
  const a = equilibrium(s);
  const g = a.map((r) => a.map((q) => r.reduce((sum, v, k) => sum + v * q[k], 0)));
  const { values, vectors } = jacobi(g);
  const top = Math.max(...values);
  const zero = values.map((v, k) => [v, k]).filter(([v]) => Math.abs(v) < 1e-10 * top).map(([, k]) => k);
  const density = s.nodes.map((_, site) => zero.reduce((sum, k) => sum + vectors[2 * site][k] ** 2 + vectors[2 * site + 1][k] ** 2, 0));
  const rows = Math.max(...s.row) + 1;
  const bottom = density.reduce((sum, v, k) => sum + (s.row[k] < rows / 2 ? v : 0), 0);
  return { zeros: zero.length, density, bottom, top: zero.length - bottom };
}

/** The strip as a 2D truss model: each bar across the seam ends at a ghost of its far site, tied with the ghost's term written last. */
export function wire(s: Strip) {
  const nodes: V2[] = [...s.nodes];
  const constraints: unknown[] = [];
  const elements: Record<string, unknown> = {};
  s.bars.forEach((bar, k) => {
    let far = bar.j;
    if (bar.shift[0] !== 0 || bar.shift[1] !== 0 || bar.sign !== 1) {
      nodes.push(add(s.nodes[bar.j], bar.shift));
      far = nodes.length - 1;
      for (const dof of [0, 1]) constraints.push({ type: 'linearMPC', terms: [{ nodeId: bar.j + 1, dof, coefficient: -bar.sign }, { nodeId: far + 1, dof, coefficient: 1 }] });
    }
    elements[k + 1] = { id: k + 1, type: 'truss', nodeI: bar.i + 1, nodeJ: far + 1, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false };
  });
  return {
    nodes: Object.fromEntries(nodes.map((p, k) => [k + 1, { id: k + 1, x: p[0], z: p[1] }])),
    materials: { 1: { id: 1, e: 200000, nu: 0.3 } }, sections: { 1: { id: 1, a: 1e-4, iz: 1e-10 } }, elements, supports: {}, loads: [], constraints,
  };
}

export async function engineMechanisms(s: Strip): Promise<number> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  const wasm = await import('../../../lib/wasm/dedaliano_engine.js');
  const out = JSON.parse(wasm.analyze_kinematics_2d(JSON.stringify(wire(s)))) as { mechanismModes: number };
  if (!Number.isFinite(out.mechanismModes)) throw new Error('kinematics failed');
  return out.mechanismModes;
}

/** Eight copies of the one-cell strip side by side, for the viewer. */
export function display(s: Strip, values: number[], copies = 8) {
  const a1 = lattice(1);
  const xy: number[] = [];
  const v: number[] = [];
  for (let c = 0; c < copies; c++) s.nodes.forEach((p, k) => { xy.push(p[0] + c * a1[0], p[1] + c * a1[1]); v.push(values[k]); });
  const cells: number[] = [];
  const per = s.nodes.length;
  for (let c = 0; c < copies; c++) for (const bar of s.bars) {
    const off = Math.round(bar.shift[0]);
    if (c + off < 0 || c + off >= copies) continue;
    cells.push(c * per + bar.i, (c + off) * per + bar.j);
  }
  return { xy, cells, values: v };
}

export const native = (name: string) => validation.observations.lattices.find((l) => l.name === name)!;
export const LATTICES = shared.lattices;
export const nameOf = (x: [number, number, number]) => LATTICES.find((l) => l.x.every((v, k) => Math.sign(v) === Math.sign(x[k])))!.name;

/** A finite patch of the lattice in Basic 2D as a frame (rigid joints, slender members): the bottom row fixed, a load along the top edge. */
export function editorModel(x: [number, number, number], label: string, loadCase: string, cols = 8, rows = 6) {
  const d = sites(x);
  const [a1, b] = [lattice(1), add(lattice(1), lattice(2))];
  const id = (i: number, j: number, p: number) => (i >= 0 && j >= 0 && i < cols && j < rows ? 3 * (j * cols + i) + p : null);
  const pos: V2[] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) for (let p = 0; p < 3; p++) pos.push(add(add(mul(i, a1), mul(j, b)), d[p]));
  const bars: [number, number][] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) for (const t of TRIANGLES) {
    for (const [u, v] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) {
      const [p, q] = [id(i + u[1], j + u[2], u[0]), id(i + v[1], j + v[2], v[0])];
      if (p !== null && q !== null) bars.push([p, q]);
    }
  }
  const used = new Map<number, number>();
  for (const [p, q] of bars) for (const k of [p, q]) if (!used.has(k)) used.set(k, used.size + 1);
  const nodeId = (k: number) => used.get(k)!;
  const keep = [...used.keys()];
  const rowOf = (k: number) => Math.floor(k / (3 * cols));
  const bottom = keep.filter((k) => rowOf(k) === 0);
  const topRow = keep.filter((k) => rowOf(k) === rows - 1);
  return {
    m: '2d', dp: 'xy', nm: label, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: keep.map((k) => [nodeId(k), pos[k][0], pos[k][1]]),
    mt: [[1, label, 200000, 0.3, 0]],
    sc: [[1, label, 1e-4, 1e-8]],
    e: bars.map(([p, q], i) => [i + 1, 0, nodeId(p), nodeId(q), 1, 1]),
    s: bottom.map((k, i) => [i + 1, nodeId(k), 'fixed']),
    l: topRow.map((k, i) => ({ type: 'nodal', data: { id: i + 1, nodeId: nodeId(k), fx: 0, fy: -1, mz: 0, caseId: 1 } })),
    lc: [{ id: 1, name: loadCase, type: 'live' }],
    ni: [keep.length + 1, 2, 2, bars.length + 1, bottom.length + 1, topRow.length + 1, 2, 1],
    _: { autoSolve: true },
  };
}
