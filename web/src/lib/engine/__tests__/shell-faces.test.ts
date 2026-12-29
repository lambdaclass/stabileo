/** Which face of a shell a stress is on, judged on a cantilever strip solved by the engine: pulled along it and loaded down at its tip, its upper fibre carries N/A + 6M/t² at the fixed end. */
import { beforeAll, describe, expect, it } from 'vitest';
import { initSolver, solve3D } from '../wasm-solver';
import { shellCentreRows, shellNodeRows, type ShellModel } from '../shell-results';
import { shellComponentValue } from '../shell-stress';
import { plateSummary } from '../plate-results';
import type { AnalysisResults3D, SolverInput3D } from '../types-3d';

const T = 0.2, DX = 0.2, PULL = 200, TIP = 20, WIDTH = 0.5, SPANS = 10;
type Kind = 'quad' | 'plate';
type Winding = 'up' | 'down' | 'alternate';

beforeAll(async () => { await initSolver(); });

function strip(kind: Kind, winding: Winding): { r: AnalysisResults3D; m: ShellModel } {
  const nodes = new Map<number, { id: number; x: number; y: number; z: number }>();
  const id = (i: number, j: number) => 2 * i + j + 1;
  for (let i = 0; i <= SPANS; i++) for (const j of [0, 1]) nodes.set(id(i, j), { id: id(i, j), x: i * DX, y: j * WIDTH, z: 0 });
  const quads = new Map<number, { id: number; nodes: number[]; materialId: number; thickness: number }>();
  const plates = new Map<number, { id: number; nodes: number[]; materialId: number; thickness: number }>();
  for (let i = 0; i < SPANS; i++) {
    const c = [id(i, 0), id(i + 1, 0), id(i + 1, 1), id(i, 1)];
    const up = winding === 'up' || (winding === 'alternate' && i % 2 === 0);
    const q = up ? c : [c[0]!, c[3]!, c[2]!, c[1]!];
    if (kind === 'quad') quads.set(i + 1, { id: i + 1, nodes: q, materialId: 1, thickness: T });
    else for (const [k, tri] of [[q[0]!, q[1]!, q[2]!], [q[0]!, q[2]!, q[3]!]].entries()) plates.set(2 * i + k + 1, { id: 2 * i + k + 1, nodes: tri, materialId: 1, thickness: T });
  }
  const input = {
    nodes, materials: new Map([[1, { id: 1, e: 30000, nu: 0 }]]), sections: new Map(), elements: new Map(), quads, plates,
    supports: new Map([0, 1].map((j) => [j, { nodeId: id(0, j), rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true }])),
    loads: [0, 1].map((j) => ({ type: 'nodal', data: { nodeId: id(SPANS, j), fx: PULL * WIDTH / 2, fy: 0, fz: -TIP * WIDTH / 2, mx: 0, my: 0, mz: 0 } })),
  } as unknown as SolverInput3D;
  const r = solve3D(input);
  if (typeof r === 'string') throw new Error(r);
  return { r, m: { nodes, quads, plates } as unknown as ShellModel };
}

const FRAME = { u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] } as { u: [number, number, number]; v: [number, number, number]; n: [number, number, number] };
const lever = (SPANS - 0.5) * DX;
const bending = (6 * TIP * lever) / (T * T);

describe.each(['quad', 'plate'] as const)('a %s cantilever loaded down', (kind) => {
  it.each(['up', 'down'] as const)('is pulled on its upper fibre with its normal %s', (winding) => {
    const { r, m } = strip(kind, winding);
    const row = shellCentreRows(r, m)[0]!;
    const [upper, lower] = winding === 'up' ? [row.top!, row.bottom!] : [row.bottom!, row.top!];
    const axial = PULL / T;
    expect((upper.s1 - (axial + bending)) / bending).toBeCloseTo(0, 1);
    expect(upper.s1).toBeGreaterThan(axial);
    expect(lower.s2).toBeLessThan(axial - 0.9 * bending);
    const stress = { ...(kind === 'quad' ? r.quadStresses : r.plateStresses)!.find((s) => s.elementId === row.id)!, t: T };
    expect(shellComponentValue(stress, 'sigma1', winding === 'up' ? 'top' : 'bottom')).toBeCloseTo(upper.s1, 9);
  });

  it('reads as one hogging moment in the plate\'s axes and at the nodes, whichever way its elements are drawn', () => {
    const read = (w: Winding) => {
      const { r, m } = strip(kind, w);
      const keys = [...(kind === 'quad' ? m.quads! : m.plates!).keys()].map((k) => `${kind === 'quad' ? 'q' : 'p'}${k}`);
      const muu = plateSummary([{ name: 'P', result: r }], m, keys, [...m.nodes.keys()], FRAME).rows.find((x) => x.quantity === 'muu')!;
      const middle = shellNodeRows(shellCentreRows(r, m), m).find((n) => n.node === SPANS + 1)!;
      return { muu, middle: Math.abs(middle.moment.xx) };
    };
    const up = read('up');
    expect(up.muu.min!.value / (-TIP * lever)).toBeCloseTo(1, 1);
    expect(up.muu.max!.value).toBeLessThan(0);
    expect(up.middle).toBeGreaterThan(0.8 * TIP * (SPANS / 2) * DX);
    for (const w of ['down', 'alternate'] as const) {
      const x = read(w);
      expect(x.muu.min!.value / up.muu.min!.value).toBeCloseTo(1, 1);
      expect(x.muu.max!.value).toBeLessThan(0);
      expect(x.middle / up.middle).toBeCloseTo(1, 1);
    }
  });
});
