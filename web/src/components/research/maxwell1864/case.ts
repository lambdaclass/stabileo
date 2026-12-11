import type { SolverInput } from '../../../lib/engine/types';
import shared from '../../../../../engine/tests/benchmarks/maxwell_1864.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export type FrameId = keyof typeof shared.frames;
export const FRAMES = Object.keys(shared.frames) as FrameId[];
export type Frame = { nodes: [number, number][]; bars: [number, number][]; supports: [number, string][]; load: [number, number, number] };

export function frameOf(id: FrameId, removed: number[] = []): Frame {
  const f = shared.frames[id] as unknown as Frame;
  return { ...f, bars: f.bars.filter((_, k) => !removed.includes(k)) };
}

export function freeDofs(f: Frame): [number, number][] {
  const held = new Map(f.supports.map(([n, kind]) => [n, kind]));
  const out: [number, number][] = [];
  f.nodes.forEach((_, n) => {
    for (const d of [0, 1]) {
      const kind = held.get(n);
      if (!(kind === 'pinned' || (kind === 'rollerX' && d === 1))) out.push([n, d]);
    }
  });
  return out;
}

/** Equilibrium matrix: rows are free dofs, columns are bars (unit tension at each end). */
export function equilibrium(f: Frame): number[][] {
  const dofs = freeDofs(f);
  const a = dofs.map(() => new Array(f.bars.length).fill(0));
  f.bars.forEach(([i, j], k) => {
    const [dx, dy] = [f.nodes[j][0] - f.nodes[i][0], f.nodes[j][1] - f.nodes[i][1]];
    const l = Math.hypot(dx, dy);
    dofs.forEach(([n, d], r) => {
      const c = (d === 0 ? dx : dy) / l;
      if (n === i) a[r][k] += c;
      if (n === j) a[r][k] -= c;
    });
  });
  return a;
}

/** Rank and a basis of the null space of a matrix, by Gauss–Jordan elimination with a relative tolerance. */
export function nullSpace(a: number[][], columns: number): { rank: number; basis: number[][] } {
  const m = a.map((row) => [...row]);
  const rows = m.length;
  const scale = Math.max(1e-300, ...m.flat().map(Math.abs));
  const pivots: number[] = [];
  let r = 0;
  for (let c = 0; c < columns && r < rows; c++) {
    let p = r;
    for (let i = r + 1; i < rows; i++) if (Math.abs(m[i][c]) > Math.abs(m[p][c])) p = i;
    if (Math.abs(m[p][c]) <= 1e-10 * scale) continue;
    [m[r], m[p]] = [m[p], m[r]];
    const pivot = m[r][c];
    for (let j = 0; j < columns; j++) m[r][j] /= pivot;
    for (let i = 0; i < rows; i++) if (i !== r && m[i][c] !== 0) { const f = m[i][c]; for (let j = 0; j < columns; j++) m[i][j] -= f * m[r][j]; }
    pivots.push(c);
    r++;
  }
  const free = Array.from({ length: columns }, (_, c) => c).filter((c) => !pivots.includes(c));
  const basis = free.map((f) => {
    const v = new Array(columns).fill(0);
    v[f] = 1;
    pivots.forEach((c, i) => { v[c] = -m[i][f]; });
    return v;
  });
  return { rank: r, basis };
}

export type Count = { joints: number; bars: number; dof: number; rank: number; s: number; m: number; selfStress: number[] | null; mechanism: number[] | null };

export function count(f: Frame): Count {
  const a = equilibrium(f);
  const dof = a.length;
  const { rank, basis: stress } = nullSpace(a, f.bars.length);
  const transpose = f.bars.map((_, k) => a.map((row) => row[k]));
  const { basis: modes } = nullSpace(transpose, dof);
  const dofs = freeDofs(f);
  const mechanism = modes.length ? f.nodes.flatMap((_, n) => [0, 1].map((d) => { const r = dofs.findIndex(([nn, dd]) => nn === n && dd === d); return r < 0 ? 0 : modes[0][r]; })) : null;
  return { joints: f.nodes.length, bars: f.bars.length, dof, rank, s: f.bars.length - rank, m: dof - rank, selfStress: stress[0] ?? null, mechanism };
}

export function input(f: Frame): SolverInput {
  return {
    nodes: new Map(f.nodes.map(([x, y], k) => [k + 1, { id: k + 1, x, z: y }])),
    materials: new Map([[1, { id: 1, e: shared.material.e, nu: shared.material.nu }]]),
    sections: new Map([[1, { id: 1, a: shared.area, iz: 1e-8 }]]),
    elements: new Map(f.bars.map(([i, j], k) => [k + 1, { id: k + 1, type: 'truss' as const, nodeI: i + 1, nodeJ: j + 1, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }])),
    supports: new Map(f.supports.map(([n, type], k) => [k + 1, { id: k + 1, nodeId: n + 1, type: type as 'pinned' | 'rollerX' }])),
    loads: [{ type: 'nodal' as const, data: { nodeId: f.load[0] + 1, fx: f.load[1], fz: f.load[2], my: 0 } }],
  } as unknown as SolverInput;
}

export type Solved = { ok: true; axial: number[]; ux: number[]; uy: number[] } | { ok: false };

type Wire = { displacements: { nodeId: number; ux: number; uz: number }[]; elementForces: { elementId: number; nStart: number }[] };

export async function solve(f: Frame): Promise<Solved> {
  let r: Wire;
  try {
    const engine = await import('../../../lib/engine/wasm-solver');
    await engine.initSolver();
    r = engine.solve(input(f)) as unknown as Wire;
  } catch {
    return { ok: false };
  }
  if (!r?.displacements?.length) return { ok: false };
  const d = [...r.displacements].sort((a, b) => a.nodeId - b.nodeId);
  const axial = [...r.elementForces].sort((a, b) => a.elementId - b.elementId).map((x) => x.nStart);
  if (![...axial, ...d.map((x) => x.ux), ...d.map((x) => x.uz)].every(Number.isFinite)) return { ok: false };
  return { ok: true, axial, ux: d.map((x) => x.ux), uy: d.map((x) => x.uz) };
}

export function editorModel(f: Frame, label: string, loadCase: string) {
  return {
    m: '2d', dp: 'xy', nm: label, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: f.nodes.map(([x, y], k) => [k + 1, x, y]),
    mt: [[1, label, shared.material.e, shared.material.nu, 78.5]],
    sc: [[1, `A = ${shared.area * 1e4} cm²`, shared.area, 1e-8]],
    e: f.bars.map(([i, j], k) => [k + 1, 1, i + 1, j + 1, 1, 1]),
    s: f.supports.map(([n, type], k) => [k + 1, n + 1, type]),
    l: [{ type: 'nodal', data: { id: 1, nodeId: f.load[0] + 1, fx: f.load[1], fy: f.load[2], mz: 0, caseId: 1 } }],
    lc: [{ id: 1, name: loadCase, type: 'live' }],
    ni: [f.nodes.length + 1, 2, 2, f.bars.length + 1, f.supports.length + 1, 2, 3, 1],
    _: { autoSolve: true, diagramType: 'axialColor' },
  };
}
