import { it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, uiStore } from '..';
import { addPlateLoad, amendWithPlateMeshesAsync, shellAreaLoads, applyPlateMeshes, applyPlateMeshesAsync, createPlate, planPlateMesh, plateEntry } from '../physical-plates';

beforeAll(async () => { await wasmSolver.initSolver(); });

function slabs(): number[] {
  modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
  const at = (x: number, y: number) => modelStore.addNode(x, y, 0);
  const [a, b, c, d, e, f] = [at(0, 0), at(4, 0), at(4, 3), at(0, 3), at(8, 0), at(8, 3)];
  for (const n of [a, b, c, d, e, f]) modelStore.addSupport(n!, 'fixed3d');
  const apart = [[20, 0], [24, 0], [24, 3], [20, 3]].map(([x, y]) => at(x!, y!));
  for (const n of apart) modelStore.addSupport(n, 'fixed3d');
  modelStore.addElement(f!, apart[0]!);
  const plate = (outline: number[]) => (createPlate({ outline, materialId: 1, thickness: 0.15 }) as { id: number }).id;
  const ids = [plate([a!, b!, c!, d!]), plate([b!, e!, f!, c!]), plate(apart)];
  expect(applyPlateMeshes(ids.map((id) => planPlateMesh(id, { size: 2, element: 'quad' })!)).plates).toBe(3);
  for (const id of ids) expect(addPlateLoad(id, 1, 5)).not.toBeNull();
  historyStore.clear();
  return ids;
}

const finer = (ids: number[]) => ids.map((id) => planPlateMesh(id, { size: 0.5, element: 'quad' })!);

function verticalReaction(): number {
  const r = modelStore.solve3D(false, false, true);
  if (typeof r === 'string' || !r) throw new Error(`solve refused: ${r}`);
  return r.reactions.reduce((sum, x) => sum + x.fz, 0);
}

const loadedCells = (id: number) => {
  const byShell = shellAreaLoads();
  return plateEntry(id)!.group.members.quads!.filter((q) => byShell.get(`q${q}`)?.some((l) => l.caseId === 1)).length;
};

const cells = (ids: number[]) => ids.map((id) => plateEntry(id)!.group.members.quads!.length);

it('a solve between the slices of a background remesh analyses the whole remesh with every area load, as after an uninterrupted one', async () => {
  const whole = slabs();
  expect((await applyPlateMeshesAsync(finer(whole), undefined, 0)).refused).toEqual([]);
  const expected = verticalReaction();
  const expectedCells = cells(whole);
  expect(Math.abs(expected)).toBeGreaterThan(0);

  const ids = slabs();
  let between: number | null = null;
  let cellsBetween: number[] = [];
  const r = await applyPlateMeshesAsync(finer(ids), (done) => {
    if (done > 0 && between === null) { between = verticalReaction(); cellsBetween = cells(ids); }
  }, 0);
  expect(between).not.toBeNull();
  expect(between!).toBeCloseTo(expected, 6);
  expect(cellsBetween).toEqual(expectedCells);
  expect(r.refused).toEqual([]);
  expect(verticalReaction()).toBeCloseTo(expected, 6);
});

it('an edit after a slice, undone, leaves the remeshed plates with their area loads', async () => {
  const ids = slabs();
  let edited = false;
  const r = await applyPlateMeshesAsync(finer(ids), (done) => {
    if (done > 0 && !edited) { edited = true; modelStore.addNode(50, 50, 0); }
  }, 0);
  expect(edited).toBe(true);
  expect(r.refused).toEqual([{ id: ids[2], reason: 'interrupted' }]);
  historyStore.undo();
  expect(cells(ids.slice(0, 2))).toEqual([48, 48]);
  expect(ids.slice(0, 2).map(loadedCells)).toEqual([48, 48]);
});

it('an undo after a slice reports every plate of the run as interrupted, and restores the coarse mesh with its loads', async () => {
  const ids = slabs();
  const expected = verticalReaction();
  const coarse = cells(ids);
  let undone = false;
  const r = await applyPlateMeshesAsync(finer(ids), (done) => {
    if (done > 0 && !undone) { undone = true; historyStore.undo(); }
  }, 0);
  expect(undone).toBe(true);
  expect(r.refused.map((x) => x.id).sort()).toEqual([...ids].sort());
  expect(r.refused.every((x) => x.reason === 'interrupted')).toBe(true);
  expect(cells(ids)).toEqual(coarse);
  expect(verticalReaction()).toBeCloseTo(expected, 6);
});

it('an outline edit made right after a remesh starts is not met by the plan made before it', async () => {
  const ids = slabs();
  const before = cells(ids);
  const pending = applyPlateMeshesAsync(finer(ids), undefined, 10_000);
  modelStore.addNode(60, 60, 0);
  const r = await pending;
  expect(r.refused.map((x) => x.reason)).toEqual(['interrupted', 'interrupted', 'interrupted']);
  expect(cells(ids)).toEqual(before);
});

it('an edit while the plan of an amended remesh is made leaves nothing meshed and returns null, as during its opening frame', async () => {
  const ids = slabs();
  const before = cells(ids);
  const plans = finer(ids);
  const pending = amendWithPlateMeshesAsync(plans, undefined, 0);
  await new Promise((res) => setTimeout(res, 0));
  modelStore.addNode(70, 70, 0);
  expect(await pending).toBeNull();
  expect(cells(ids)).toEqual(before);
});
