/** A masonry wall read at its base against statics: loads on its top edge, with and without tie columns, whatever its mesh and wherever it stands. */
import { describe, it, expect, beforeAll } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '..';
import { placeWall } from '../../model/building/build-on-grid';
import { preparePlatesForAnalysis } from '../physical-plates';
import { wholeWallForces } from '../masonry-walls';
import { remapGroupReferences } from '../group-references';
import { patchSpecialElements, specialElements } from '../special-elements';
import { defaultMasonrySheet } from '../../masonry-sheets/types';
import type { StructuralGrid } from '../../model/grid';
import type { AnalysisResults3D } from '../../engine/types-3d';
import * as wasmSolver from '../../engine/wasm-solver';

beforeAll(async () => { await new Promise((r) => setTimeout(r, 0)); expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true); });

const L = 4, H = 3, P = 120, F = 60;
function wall(axis: 'x' | 'y', meshSize: number, ties: boolean, down = false, roll = 0) {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  const at = (id: string, on: 'x' | 'y', v: number) => ({ id, name: id, axis: on, at: v });
  const grid: StructuralGrid = {
    axes: [at('x0', 'x', 2), at('x1', 'x', 2 + L), at('y0', 'y', 5), at('y1', 'y', 5 + L)],
    levels: [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: H }],
  };
  const mat = modelStore.addMaterial({ name: 'M', e: 3000, nu: 0.2, rho: 0 });
  placeWall(grid, { axis: axis === 'x' ? 'y0' : 'x0', from: axis === 'x' ? 'x0' : 'y0', to: axis === 'x' ? 'x1' : 'y1', levelFrom: 'N0', levelTo: 'N1', thickness: 0.2, materialId: mat, meshSize, typology: 'masonry' });
  const along = (n: { x: number; y?: number }) => (axis === 'x' ? n.x - 2 : (n.y ?? 0) - 5);
  if (ties) {
    const sec = modelStore.addSection({ name: '20×20', a: 0.04, iy: 1.33e-4, iz: 1.33e-4, j: 2.25e-4, b: 0.2, h: 0.2, shape: 'rect' } as never);
    const concrete = modelStore.addMaterial({ name: 'H', e: 25000, nu: 0.2, rho: 0 });
    const corner = (at: number, z: number) => [...modelStore.nodes.values()].find((n) => Math.abs(along(n) - at) < 1e-6 && Math.abs((n.z ?? 0) - z) < 1e-6)!.id;
    for (const s of [0, L]) {
      const e = down && s === 0 ? modelStore.addElement(corner(s, H), corner(s, 0), 'frame') : modelStore.addElement(corner(s, 0), corner(s, H), 'frame');
      if (roll) modelStore.rotateElementLocalAxes(e, roll);
      modelStore.updateElementSection(e, sec);
      modelStore.updateElementMaterial(e, concrete);
    }
  }
  expect(preparePlatesForAnalysis()).toMatchObject({ ok: true });
  const nodes = [...modelStore.nodes.values()];
  const supported = new Set([...modelStore.supports.values()].map((s) => s.nodeId));
  for (const n of nodes) if ((n.z ?? 0) < 1e-6 && !supported.has(n.id)) modelStore.addSupport(n.id, 'fixed3d' as never);
  const top = nodes.filter((n) => Math.abs((n.z ?? 0) - H) < 1e-6);
  for (const n of top) modelStore.addNodalLoad3D(n.id, axis === 'x' ? F / top.length : 0, axis === 'y' ? F / top.length : 0, -P / top.length, 0, 0, 0, 1);
  const result = modelStore.solve3D(false, false, true);
  if (!result || typeof result === 'string') throw new Error(String(result));
  return [...wholeWallForces([result as AnalysisResults3D]).values()][0]!;
}

describe('a masonry wall at its base', () => {
  for (const axis of ['x', 'y'] as const) for (const ties of [false, true]) for (const mesh of [1, 0.5]) it(`along ${axis}, ${ties ? 'with' : 'without'} tie columns, shells of ${mesh} m`, () => {
    const f = wall(axis, mesh, ties);
    expect(f.nMin / P).toBeCloseTo(1, 1);
    expect(f.vu / F).toBeCloseTo(1, 1);
    expect(f.mu / (F * H)).toBeGreaterThan(0.985);
    expect(f.mu / (F * H)).toBeLessThan(1.015);
    if (process.env.SHOW) console.log(axis, ties, mesh, f.nMin / P, f.vu / F, f.mu / (F * H));
  });
});

describe('the shear its tie columns take', () => {
  for (const axis of ['x', 'y'] as const) for (const down of [false, true]) for (const roll of [0, 90]) it(`along ${axis}, one column drawn ${down ? 'downwards' : 'upwards'}, turned ${roll}°`, () => {
    const f = wall(axis, 0.5, true, down, roll);
    expect(f.vu / F).toBeCloseTo(1, 1);
  });
});

describe('what the masonry sheets adopt for a wall', () => {
  const walls = () => (specialElements().masonrySheet as { walls: Record<string, unknown> }).walls;
  const adopt = (w: Record<string, unknown>) => { modelStore.clear(); historyStore.clear(); patchSpecialElements({ masonrySheet: { ...defaultMasonrySheet(), walls: w } as never }); };
  const four = { beam: { bars: 4 } }, six = { beam: { bars: 6 } };
  it('follows its group to the new id, each storey and pier, and leaves the others', () => {
    adopt({ 'wall:3:0': four, 'wall:3:1:2': six, 'wall:33:0': six });
    expect(remapGroupReferences(new Map([[3, 8]])).dropped).toEqual([]);
    expect(walls()).toEqual({ 'wall:8:0': four, 'wall:8:1:2': six, 'wall:33:0': six });
  });
  it('two groups that change ids with each other change their values', () => {
    adopt({ 'wall:3:0': four, 'wall:8:0': six });
    remapGroupReferences(new Map([[3, 8], [8, 3]]));
    expect(walls()).toEqual({ 'wall:8:0': four, 'wall:3:0': six });
  });
  it('a value the new group already has stays, and the other is told as dropped', () => {
    adopt({ 'wall:3:0': four, 'wall:8:0': six });
    expect(remapGroupReferences(new Map([[3, 8]])).dropped).toEqual([{ place: 'masonry', fromId: 3, toId: 8 }]);
    expect(walls()).toEqual({ 'wall:8:0': six });
  });
});
