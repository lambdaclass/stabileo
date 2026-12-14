import type { SolverInput3D } from '../../../lib/engine/types-3d';
import shared from '../../../../../engine/tests/benchmarks/batoz_1980.json';
import closed from '../../../../../research/benchmarks/batoz-1980/reference-results/closed-form.json';
import validation from '../../../../../research/benchmarks/batoz-1980/VALIDATION.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export const MESHES = shared.meshes as number[];
export const THICKNESSES = shared.thinLimit as number[];
export type Pattern = 'diagonal' | 'crossed';
export type Support = 'simple' | 'clamped';
export type LoadKind = 'uniform' | 'point';
export type Plate = { n: number; pattern: Pattern; support: Support; load: LoadKind; thickness: number };

export function reference(support: Support, load: LoadKind): number {
  if (support === 'simple') return load === 'uniform' ? closed.simplySupportedUniform : closed.simplySupportedPoint;
  return load === 'uniform' ? closed.clampedUniform : closed.clampedPoint;
}

export function rigidity(thickness: number): number {
  const { e, nu } = shared.plate;
  return (e * 1000 * thickness ** 3) / (12 * (1 - nu * nu));
}

type Wire = { x: number; y: number }[];

/** The native test's plate, operation for operation: nodes row by row, two triangles per cell. */
export function mesh(n: number, pattern: Pattern): { nodes: Wire; triangles: [number, number, number][]; centre: number } {
  const a = shared.plate.side;
  const id = (i: number, j: number) => j * (n + 1) + i;
  const nodes: Wire = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) nodes.push({ x: (a * i) / n, y: (a * j) / n });
  const triangles: [number, number, number][] = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const c = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)];
      const flip = pattern === 'crossed' && (i + j) % 2 === 1;
      if (flip) triangles.push([c[0], c[1], c[3]], [c[1], c[2], c[3]]);
      else triangles.push([c[0], c[1], c[2]], [c[0], c[2], c[3]]);
    }
  }
  return { nodes, triangles, centre: id(n / 2, n / 2) };
}

const onEdge = (n: number, k: number) => {
  const i = k % (n + 1);
  const j = Math.floor(k / (n + 1));
  return i === 0 || i === n || j === 0 || j === n;
};

export function input(p: Plate): { input: SolverInput3D; centre: number } {
  const { nodes, triangles, centre } = mesh(p.n, p.pattern);
  const clamped = p.support === 'clamped';
  const supports = new Map<number, unknown>();
  nodes.forEach((_, k) => {
    if (!onEdge(p.n, k)) return;
    const i = k % (p.n + 1);
    const j = Math.floor(k / (p.n + 1));
    supports.set(k + 1, { nodeId: k + 1, rx: k === 0, ry: k === 0 || (i === p.n && j === 0), rz: true, rrx: clamped, rry: clamped, rrz: false });
  });
  const loads: unknown[] = p.load === 'uniform'
    ? triangles.map((_, k) => ({ type: 'pressure', data: { elementId: k + 1, pressure: -shared.plate.pressure } }))
    : [{ type: 'nodal', data: { nodeId: centre + 1, fx: 0, fy: 0, fz: -shared.plate.point, mx: 0, my: 0, mz: 0 } }];
  return {
    input: {
      nodes: new Map(nodes.map((q, k) => [k + 1, { id: k + 1, x: q.x, y: q.y, z: 0 }])),
      materials: new Map([[1, { id: 1, e: shared.plate.e, nu: shared.plate.nu }]]),
      sections: new Map(), elements: new Map(),
      supports, loads,
      plates: new Map(triangles.map((t, k) => [k + 1, { id: k + 1, nodes: [t[0] + 1, t[1] + 1, t[2] + 1], materialId: 1, thickness: p.thickness }])),
      quads: new Map(),
    } as unknown as SolverInput3D,
    centre,
  };
}

/** w D / (q a^4) or w D / (P a^2), downward positive. */
export function coefficientOf(p: Plate, wCentre: number): number {
  const a = shared.plate.side;
  const d = rigidity(p.thickness);
  return p.load === 'uniform' ? (wCentre * d) / (shared.plate.pressure * a ** 4) : (wCentre * d) / (shared.plate.point * a * a);
}

export type Solved = { plate: Plate; w: number[]; coefficient: number };
type Wire3D = { displacements: { nodeId: number; uz: number }[] };

export async function solve(plates: Plate[]): Promise<Solved[]> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  return plates.map((plate) => {
    const { input: model, centre } = input(plate);
    const r = engine.solve3D(model) as unknown as Wire3D;
    const w = [...r.displacements].sort((a, b) => a.nodeId - b.nodeId).map((d) => -d.uz);
    if (w.length !== (plate.n + 1) ** 2 || !w.every(Number.isFinite)) throw new Error('plate solve failed');
    return { plate, w, coefficient: coefficientOf(plate, w[centre]) };
  });
}

export function replayFor(support: Support, load: LoadKind, pattern: Pattern): number[] {
  const label = `${support === 'simple' ? 'simply supported' : 'clamped'}, ${load}`;
  return validation.observations.cases.find((c) => c.case === label && c.pattern === pattern)!.coefficients;
}

export function editorModel(p: Plate, label: string, loadCase: string) {
  const { nodes, triangles, centre } = mesh(p.n, p.pattern);
  const edge = nodes.map((_, k) => k).filter((k) => onEdge(p.n, k));
  const loads = p.load === 'uniform'
    ? triangles.map((_, k) => ({ type: 'surface3d', data: { id: k + 1, quadId: k + 1, on: 'plate', q: shared.plate.pressure, caseId: 1 } }))
    : [{ type: 'nodal3d', data: { id: 1, nodeId: centre + 1, fx: 0, fy: 0, fz: -shared.plate.point, mx: 0, my: 0, mz: 0, caseId: 1 } }];
  return {
    m: 'pro', nm: label, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: nodes.map((q, k) => [k + 1, q.x, q.y, 0]),
    mt: [[1, label, shared.plate.e, shared.plate.nu, 78.5]],
    sc: [], e: [],
    pl: triangles.map((t, k) => [k + 1, [t[0] + 1, t[1] + 1, t[2] + 1], 1, p.thickness]),
    s: edge.map((k, i) => [i + 1, k + 1, p.support === 'clamped' ? 'fixed' : 'pinned3d']),
    l: loads,
    lc: [{ id: 1, name: loadCase, type: 'live' }],
    ni: [nodes.length + 1, 2, 1, 1, edge.length + 1, loads.length + 1, 2, 1, triangles.length + 1],
    _: { autoSolve: true },
  };
}
