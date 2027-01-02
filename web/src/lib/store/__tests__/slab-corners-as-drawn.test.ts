import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '..';
import { buildFootprintGrid } from '../../model/building/column-footprints';
import { createPlate, preparePlatesForAnalysis } from '../physical-plates';
import { meshBeforeAnalysis } from '../mesh-policy.svelte';
import { initSolver } from '../../engine/wasm-solver';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); resultsStore.clear(); meshBeforeAnalysis.value = true; });

const Q = 10;

/** A floor of slabs on beams and columns at the lines given, turned by `angle` and `noise` off in plan at each joint; the vertical reaction and the largest moment of its beams under `Q` on them, or 50 kN on a joint. */
function floor(xs: number[], ys: number[], { noise = 0, loaded = true, angle = 0 } = {}) {
  const material = modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 0, fy: 25, fc: 25 } as never);
  const section = modelStore.addSection({ name: '30×50', a: 0.15, iy: 3.125e-3, iz: 1.125e-3, j: 2.8e-3, b: 0.3, h: 0.5, shape: 'rect' } as never);
  const bar = (i: number, j: number) => { const e = modelStore.addElement(i, j, 'frame'); modelStore.updateElement(e, { sectionId: section, materialId: material }); return e; };
  let turn = 0;
  const off = () => noise * [1, -1, 0.5, -0.5][turn++ % 4]!;
  const top = xs.map((x) => ys.map((y) => modelStore.addNode(x * Math.cos(angle) - y * Math.sin(angle) + off(), x * Math.sin(angle) + y * Math.cos(angle) + off(), 3.4)));
  const columns = top.flat().map((n) => { const p = modelStore.nodes.get(n)!, foot = modelStore.addNode(p.x, p.y, 0); modelStore.addSupport(foot, 'fixed3d'); return bar(foot, n); });
  const beams: number[] = [];
  xs.forEach((_, i) => ys.forEach((_, j) => { if (i + 1 < xs.length) beams.push(bar(top[i]![j]!, top[i + 1]![j]!)); if (j + 1 < ys.length) beams.push(bar(top[i]![j]!, top[i]![j + 1]!)); }));
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) createPlate({ outline: [top[i]![j]!, top[i + 1]![j]!, top[i + 1]![j + 1]!, top[i]![j + 1]!], materialId: material, thickness: 0.15 });
  const length = (e: number) => { const m = modelStore.elements.get(e)!, a = modelStore.nodes.get(m.nodeI)!, b = modelStore.nodes.get(m.nodeJ)!; return Math.hypot(b.x - a.x, b.y - a.y); };
  const total = loaded ? Q * beams.reduce((t, e) => t + length(e), 0) : 50;
  if (loaded) for (const e of beams) modelStore.addDistributedLoad3D(e, 0, 0, -Q, -Q);
  else modelStore.addNodalLoad3D(top[0]![0]!, 0, 0, -50, 0, 0, 0);
  expect(preparePlatesForAnalysis().ok).toBe(true);
  const r = modelStore.solve3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  const mine = new Set([...beams, ...columns]);
  return { total, up: r.reactions.reduce((t, x) => t + x.fz, 0), column: Math.max(...r.elementForces.filter((f) => mine.has(f.elementId)).map((f) => Math.max(Math.abs(f.myStart), Math.abs(f.myEnd)))) };
}

describe('a slab whose corners have more than six decimals', () => {
  it.each([
    ['thirds of 22 m', [0, 22 / 3], [0, 11 / 3]],
    ['feet and sixteenths of an inch', [0, (23 + 5.0625 / 12) * 0.3048], [0, (13 + 2.1875 / 12) * 0.3048]],
    ['three bays by two that share their sides', [0, 22 / 3, 44 / 3, 22], [0, 11 / 3, 22 / 3]],
  ] as const)('is calculated with its edge beams loaded, and without: %s', (_, xs, ys) => {
    const beams = floor([...xs], [...ys]);
    expect(beams.up / beams.total).toBeCloseTo(1, 9);
    modelStore.clear();
    const joint = floor([...xs], [...ys], { loaded: false });
    expect(joint.up / joint.total).toBeCloseTo(1, 9);
  }, 60_000);

  it('gives what the same floor gives a tenth of a micron away', () => {
    const exact = floor([0, 22 / 3], [0, 11 / 3]);
    modelStore.clear();
    const rounded = floor([0, 7.333333], [0, 3.666667]);
    expect(Math.abs(exact.column / rounded.column - 1)).toBeLessThan(1e-5);
  }, 60_000);

  it('is calculated when its corners are off the rectangle by less than a micron, as a drawing brings them', () => {
    const beams = floor([0.1, 7.1], [0.1, 4.1], { noise: 3e-7 });
    expect(beams.up / beams.total).toBeCloseTo(1, 9);
  }, 60_000);

  it.each([[1e-9, true], [3e-7, true], [1e-8, false]])('and when it is turned in plan too: %s m off, beams loaded %s', (noise, loaded) => {
    const turned = floor([0, 7.1, 11.3], [0, 4.1], { noise, loaded, angle: 0.4 });
    expect(turned.up / turned.total).toBeCloseTo(1, 9);
  }, 60_000);
});

describe('a slab with a beam inside it', () => {
  it.each([
    ['its corners off by less than a micron', 0, [[0, 0], [6, 0], [6, 4], [1e-6, 4]]],
    ['the same, turned in plan', 0.4, [[0, 0], [6, 0], [6, 4], [1e-6, 4]]],
    ['its corners in thirds of a metre', 0, [[1 / 3, 1 / 3], [19 / 3, 1 / 3], [19 / 3, 13 / 3], [1 / 3, 13 / 3]]],
  ] as const)('shares its load along the beam: %s', (_, angle, corners) => {
    const material = modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 0, fy: 25, fc: 25 } as never);
    const section = modelStore.addSection({ name: '30×50', a: 0.15, iy: 3.125e-3, iz: 1.125e-3, j: 2.8e-3, b: 0.3, h: 0.5, shape: 'rect' } as never);
    const at = (x: number, y: number, z: number) => modelStore.addNode(x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle), z);
    const bar = (i: number, j: number) => { const e = modelStore.addElement(i, j, 'frame'); modelStore.updateElement(e, { sectionId: section, materialId: material }); return e; };
    const top = corners.map(([x, y]) => at(x, y, 3));
    corners.forEach(([x, y], k) => { const foot = at(x, y, 0); modelStore.addSupport(foot, 'fixed3d'); bar(foot, top[k]!); });
    const x = corners[0][0] + 3, mid = [at(x, corners[0][1], 3), at(x, corners[2][1], 3)];
    for (const [i, j] of [[top[0], mid[0]], [mid[0], top[1]], [top[1], top[2]], [top[2], mid[1]], [mid[1], top[3]], [top[3], top[0]]]) bar(i!, j!);
    const inner = bar(mid[0]!, mid[1]!);
    createPlate({ outline: top, materialId: material, thickness: 0.15 });
    modelStore.addDistributedLoad3D(inner, 0, 0, -Q, -Q);
    expect(preparePlatesForAnalysis().ok).toBe(true);
    expect(modelStore.elements.has(inner), 'the mesh has cut the beam').toBe(false);
    const r = modelStore.solve3D(false, false, true);
    if (!r || typeof r === 'string') throw new Error(String(r));
    expect(r.reactions.reduce((t, q) => t + q.fz, 0) / (Q * 4)).toBeCloseTo(1, 9);
  }, 60_000);
});

describe('the grid of a rectangular panel', () => {
  const halves = (a: number, b: number) => [a, (a + b) / 2, b];
  const points = (corners: Array<{ x: number; y: number; z: number }>) => buildFootprintGrid(corners, [], halves)!.points;
  it('ends on the corners as they are given', () => {
    const X = 22 / 3, Y = 11 / 3, got = points([{ x: 0, y: 0, z: 3 }, { x: X, y: 0, z: 3 }, { x: X, y: Y, z: 3 }, { x: 0, y: Y, z: 3 }]);
    expect(got).toEqual([0, Y / 2, Y].flatMap((y) => [0, X / 2, X].map((x) => [x, y, 3])));
  });
  it('keeps each side straight between its two corners when they are not in line', () => {
    const e = 2e-7, corners = [{ x: 0, y: 0, z: 3 }, { x: 6, y: e, z: 3 }, { x: 6 + e, y: 4, z: 3 + e }, { x: 0, y: 4 - e, z: 3 }], got = points(corners);
    for (const [k, [a, b]] of [[1, [0, 1]], [3, [0, 3]], [5, [1, 2]], [7, [3, 2]]] as const) {
      const p = corners[a]!, q = corners[b]!;
      [(p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2].forEach((w, c) => expect(Math.abs(got[k]![c]! - w)).toBeLessThan(2e-15));
    }
    for (const [k, c] of [[0, 0], [2, 1], [8, 2], [6, 3]] as const) expect(Math.hypot(got[k]![0] - corners[c]!.x, got[k]![1] - corners[c]!.y, got[k]![2] - corners[c]!.z)).toBeLessThan(2e-15);
  });
});
