import { beforeAll, expect, it } from 'vitest';
import { initSolver, solve3D } from '../wasm-solver';
import { shellCentreRows, type ShellModel } from '../shell-results';
import type { SolverInput3D } from '../types-3d';

beforeAll(async () => { await initSolver(); });

it.fails('#3153 a strip cantilevered 2 m and loaded down at its tip is pulled on its upper face at the support', () => {
  const T = 0.2, DX = 0.2, SPANS = 10, TIP = 20, PULL = 200;
  const id = (i: number, j: number) => 2 * i + j + 1;
  const nodes = new Map(Array.from({ length: SPANS + 1 }, (_, i) => [0, 1].map((j) => [id(i, j), { id: id(i, j), x: i * DX, y: j / 2, z: 0 }] as const)).flat());
  const quads = new Map(Array.from({ length: SPANS }, (_, i) => [i + 1, { id: i + 1, nodes: [id(i, 0), id(i + 1, 0), id(i + 1, 1), id(i, 1)], materialId: 1, thickness: T }] as const));
  const r = solve3D({
    nodes, quads, plates: new Map(), sections: new Map(), elements: new Map(), materials: new Map([[1, { id: 1, e: 30000, nu: 0 }]]),
    supports: new Map([0, 1].map((j) => [j, { nodeId: id(0, j), rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true }])),
    loads: [0, 1].map((j) => ({ type: 'nodal', data: { nodeId: id(SPANS, j), fx: PULL / 4, fy: 0, fz: -TIP / 4, mx: 0, my: 0, mz: 0 } })),
  } as unknown as SolverInput3D);
  if (typeof r === 'string') throw new Error(r);
  const byHand = PULL / T + (6 * TIP * (SPANS - 0.5) * DX) / T ** 2;
  expect(shellCentreRows(r, { nodes, quads, plates: new Map() } as unknown as ShellModel)[0]!.top!.s1 / byHand).toBeCloseTo(1, 1);
});
