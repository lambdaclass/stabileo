import type { SolverInput3D } from '../../../lib/engine/types-3d';
import shared from '../../../../../engine/tests/benchmarks/bathe_dvorkin_1985.json';
import closed from '../../../../../research/benchmarks/bathe-dvorkin-1985/reference-results/closed-form.json';
import validation from '../../../../../research/benchmarks/bathe-dvorkin-1985/VALIDATION.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export const MESHES = shared.meshes as number[];
export const RATIOS = shared.ratios as number[];
export type Support = 'hard' | 'clamped';
export type Plate = { n: number; ratio: number; support: Support; distorted: boolean };

export function reference(support: Support, ratio: number): number {
  if (support === 'clamped') return closed.clampedKirchhoffTable;
  return (closed as unknown as Record<string, { mindlin: number }>)[String(ratio)].mindlin;
}

/** The native test's mesh: n x n quadrilaterals, interior nodes moved by +-distortion * h when `distorted`. */
export function mesh(n: number, distorted: boolean) {
  const a = shared.plate.side;
  const h = a / n;
  const d = distorted ? shared.distortion : 0;
  const nodes: { x: number; y: number }[] = [];
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const moved = i > 0 && i < n && j > 0 && j < n && !(2 * i === n && 2 * j === n);
      const dx = moved ? d * h * ((i + j) % 2 === 0 ? 1 : -1) : 0;
      const dy = moved ? d * h * (i % 2 === 0 ? 1 : -1) : 0;
      nodes.push({ x: h * i + dx, y: h * j + dy });
    }
  }
  const id = (i: number, j: number) => j * (n + 1) + i;
  const quads: [number, number, number, number][] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) quads.push([id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)]);
  return { nodes, quads, centre: id(n / 2, n / 2) };
}

export function input(p: Plate): { input: SolverInput3D; centre: number } {
  const { nodes, quads, centre } = mesh(p.n, p.distorted);
  const t = p.ratio * shared.plate.side;
  const supports = new Map<number, unknown>();
  nodes.forEach((_, k) => {
    const i = k % (p.n + 1);
    const j = Math.floor(k / (p.n + 1));
    const xEdge = i === 0 || i === p.n;
    const yEdge = j === 0 || j === p.n;
    if (!xEdge && !yEdge) return;
    const [rrx, rry] = p.support === 'clamped' ? [true, true] : [xEdge, yEdge];
    supports.set(k + 1, { nodeId: k + 1, rx: k === 0, ry: k === 0 || (i === p.n && j === 0), rz: true, rrx, rry, rrz: false });
  });
  return {
    input: {
      nodes: new Map(nodes.map((q, k) => [k + 1, { id: k + 1, x: q.x, y: q.y, z: 0 }])),
      materials: new Map([[1, { id: 1, e: shared.plate.e, nu: shared.plate.nu }]]),
      sections: new Map(), elements: new Map(), supports,
      loads: quads.map((_, k) => ({ type: 'quadPressure', data: { elementId: k + 1, pressure: -shared.plate.pressure } })),
      plates: new Map(),
      quads: new Map(quads.map((q, k) => [k + 1, { id: k + 1, nodes: q.map((v) => v + 1), materialId: 1, thickness: t }])),
    } as unknown as SolverInput3D,
    centre,
  };
}

export function coefficientOf(ratio: number, wCentre: number): number {
  const { side: a, e, nu, pressure } = shared.plate;
  const t = ratio * a;
  return (wCentre * e * 1000 * t ** 3) / (12 * (1 - nu * nu)) / (pressure * a ** 4);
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
    return { plate, w, coefficient: coefficientOf(plate.ratio, w[centre]) };
  });
}

export function nativeRow(ratio: number): number[] {
  return validation.observations.plates.find((p) => p.ratio === ratio)!.hard;
}

export function editorModel(p: Plate, label: string, loadCase: string) {
  const { nodes, quads } = mesh(p.n, p.distorted);
  const edge = nodes.map((_, k) => k).filter((k) => { const i = k % (p.n + 1); const j = Math.floor(k / (p.n + 1)); return i === 0 || i === p.n || j === 0 || j === p.n; });
  return {
    m: 'pro', nm: label, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: nodes.map((q, k) => [k + 1, q.x, q.y, 0]),
    mt: [[1, label, shared.plate.e, shared.plate.nu, 78.5]],
    sc: [], e: [],
    qu: quads.map((q, k) => [k + 1, q.map((v) => v + 1), 1, p.ratio * shared.plate.side]),
    s: edge.map((k, i) => [i + 1, k + 1, p.support === 'clamped' ? 'fixed' : 'pinned3d']),
    l: quads.map((_, k) => ({ type: 'surface3d', data: { id: k + 1, quadId: k + 1, q: shared.plate.pressure, caseId: 1 } })),
    lc: [{ id: 1, name: loadCase, type: 'live' }],
    ni: [nodes.length + 1, 2, 1, 1, edge.length + 1, quads.length + 1, 2, 1, 1, quads.length + 1],
    _: { autoSolve: true },
  };
}
