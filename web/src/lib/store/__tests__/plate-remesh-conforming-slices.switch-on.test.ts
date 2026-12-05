import { it, expect } from 'vitest';
import { historyStore, modelStore, uiStore } from '..';
import { applyPlateMeshes, applyPlateMeshesAsync, createPlate, planPlateMesh, plateEntry } from '../physical-plates';
import { adoptStoredProject } from '../file';

function slabs(): number[] {
  modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
  const at = (x: number, y: number) => modelStore.addNode(x, y, 0);
  const [a, b, c, d, e, f] = [at(0, 0), at(4, 0), at(4, 3), at(0, 3), at(8, 0), at(8, 3)];
  for (const n of [a, d, e, f]) modelStore.addSupport(n!, 'pinned3d');
  const apart = [[20, 0], [24, 0], [24, 3], [20, 3]].map(([x, y]) => at(x!, y!));
  for (const n of apart) modelStore.addSupport(n, 'pinned3d');
  const plate = (outline: number[]) => (createPlate({ outline, materialId: 1, thickness: 0.15 }) as { id: number }).id;
  const ids = [plate([a!, b!, c!, d!]), plate([b!, e!, f!, c!]), plate(apart)];
  expect(applyPlateMeshes(ids.map((id) => planPlateMesh(id, { size: 2, element: 'quad' })!)).plates).toBe(3);
  return ids;
}

const sharedEdge = (id: number) => [...new Set(plateEntry(id)!.group.members.quads!.flatMap((q) => modelStore.quads.get(q)!.nodes))]
  .filter((n) => Math.abs(modelStore.nodes.get(n)!.x - 4) < 1e-9).sort((p, q) => p - q);

function fingerprint(ids: number[]) {
  return ids.map((id) => plateEntry(id)!.group.members.quads!.map((q) => modelStore.quads.get(q)!.nodes.map((n) => {
    const p = modelStore.nodes.get(n)!;
    return `${p.x},${p.y},${p.z ?? 0}`;
  }).join(';')).sort().join('|'));
}

it('an edit after the first slice of a background remesh leaves the plates sharing an edge both remeshed, with the same nodes on that edge', async () => {
  const ids = slabs();
  const plans = ids.map((id) => planPlateMesh(id, { size: 0.5, element: 'quad' })!);
  let added = -1;
  const r = await applyPlateMeshesAsync(plans, (done) => { if (done > 0 && added < 0) added = modelStore.addNode(50, 50, 0); }, 0);
  expect(added).toBeGreaterThan(0);
  expect(r.refused).toEqual([{ id: ids[2], reason: 'interrupted' }]);
  expect(r.plates).toBe(2);
  const [left, right] = [sharedEdge(ids[0]!), sharedEdge(ids[1]!)];
  expect(left.length).toBe(7);
  expect(right).toEqual(left);
  const interrupted = fingerprint(ids.slice(0, 2));

  const again = slabs();
  const whole = await applyPlateMeshesAsync(again.map((id) => planPlateMesh(id, { size: 0.5, element: 'quad' })!), undefined, 0);
  expect(whole.refused).toEqual([]);
  expect(fingerprint(again.slice(0, 2))).toEqual(interrupted);
});

it('an edit after the first slice still stops a remesh of plates that share no edge after the first plate', async () => {
  const ids = slabs();
  const plans = [ids[2]!, ids[0]!, ids[1]!].map((id) => planPlateMesh(id, { size: 0.5, element: 'quad' })!);
  let added = -1;
  const r = await applyPlateMeshesAsync(plans, (done) => { if (done > 0 && added < 0) added = modelStore.addNode(50, 50, 0); }, 0);
  expect(added).toBeGreaterThan(0);
  expect(r.plates).toBe(1);
  expect(r.refused.map((x) => x.id).sort()).toEqual([ids[0], ids[1]].sort());
  expect(sharedEdge(ids[1]!)).toEqual(sharedEdge(ids[0]!));
  expect(sharedEdge(ids[0]!).length).toBe(3);
});

it('an undo after the first slice takes back the whole remesh of the plates sharing an edge, and redo puts it all back', async () => {
  const ids = slabs();
  const plans = ids.map((id) => planPlateMesh(id, { size: 0.5, element: 'quad' })!);
  let undone = false;
  const r = await applyPlateMeshesAsync(plans, (done) => { if (done > 0 && !undone) { undone = true; historyStore.undo(); } }, 0);
  expect(undone).toBe(true);
  expect(r.refused.map((x) => x.reason)).toContain('interrupted');
  expect(r.refused.map((x) => x.id).sort()).toEqual([...ids].sort());
  expect(r.plates).toBe(0);
  expect(r.cells).toBe(0);
  expect(sharedEdge(ids[0]!).length).toBe(3);
  expect(sharedEdge(ids[1]!)).toEqual(sharedEdge(ids[0]!));
  historyStore.redo();
  expect(sharedEdge(ids[0]!).length).toBe(7);
  expect(sharedEdge(ids[1]!)).toEqual(sharedEdge(ids[0]!));
});

it('an edit kept out of the history after the first slice also finds both plates sharing an edge remeshed', async () => {
  const ids = slabs();
  const plans = ids.map((id) => planPlateMesh(id, { size: 0.5, element: 'quad' })!);
  let added = -1;
  const r = await applyPlateMeshesAsync(plans, (done) => { if (done > 0 && added < 0) added = modelStore.withoutUndo(() => modelStore.addNode(50, 50, 0)); }, 0);
  expect(added).toBeGreaterThan(0);
  expect(r.refused).toEqual([{ id: ids[2], reason: 'interrupted' }]);
  expect(sharedEdge(ids[0]!).length).toBe(7);
  expect(sharedEdge(ids[1]!)).toEqual(sharedEdge(ids[0]!));
});

it('a read right after an undo between slices applies none of the remesh planned before it', async () => {
  const ids = slabs();
  const found = fingerprint(ids);
  const plans = ids.map((id) => planPlateMesh(id, { size: 0.5, element: 'quad' })!);
  let undone = false;
  const r = await applyPlateMeshesAsync(plans, (done) => {
    if (done > 0 && !undone) { undone = true; historyStore.undo(); modelStore.settlePending('read'); }
  }, 0);
  expect(undone).toBe(true);
  expect(fingerprint(ids)).toEqual(found);
  expect(r.refused.map((x) => x.id).sort()).toEqual([...ids].sort());
  expect(r.refused.every((x) => x.reason === 'interrupted')).toBe(true);
});

it('a read right after an edit between slices applies none of the plates planned before the edit and left unsettled', async () => {
  const ids = slabs();
  const apart = fingerprint([ids[2]!]);
  const plans = ids.map((id) => planPlateMesh(id, { size: 0.5, element: 'quad' })!);
  let added = -1;
  const r = await applyPlateMeshesAsync(plans, (done) => {
    if (done > 0 && added < 0) { added = modelStore.addNode(50, 50, 0); modelStore.settlePending('read'); }
  }, 0);
  expect(added).toBeGreaterThan(0);
  expect(fingerprint([ids[2]!])).toEqual(apart);
  expect(r.refused).toEqual([{ id: ids[2], reason: 'interrupted' }]);
  expect(r.plates).toBe(2);
});

it('an edit and then two undos between slices report none of the plates the second undo took back', async () => {
  const ids = slabs();
  const found = fingerprint(ids);
  const plans = ids.map((id) => planPlateMesh(id, { size: 0.5, element: 'quad' })!);
  let added = -1;
  const r = await applyPlateMeshesAsync(plans, (done) => {
    if (done > 0 && added < 0) { added = modelStore.addNode(50, 50, 0); historyStore.undo(); historyStore.undo(); }
  }, 0);
  expect(added).toBeGreaterThan(0);
  expect(fingerprint(ids)).toEqual(found);
  expect(r.plates).toBe(0);
  expect(r.cells).toBe(0);
  expect(r.refused.map((x) => x.id).sort()).toEqual([...ids].sort());
  expect(r.refused.every((x) => x.reason === 'interrupted')).toBe(true);
});

it('an edit and then one undo between slices still reports the plates whose meshes the undo kept', async () => {
  const ids = slabs();
  const plans = ids.map((id) => planPlateMesh(id, { size: 0.5, element: 'quad' })!);
  let added = -1;
  const r = await applyPlateMeshesAsync(plans, (done) => {
    if (done > 0 && added < 0) { added = modelStore.addNode(50, 50, 0); historyStore.undo(); }
  }, 0);
  expect(added).toBeGreaterThan(0);
  expect(sharedEdge(ids[0]!).length).toBe(7);
  expect(r.plates).toBe(2);
  expect(r.cells).toBe(ids.slice(0, 2).reduce((n, id) => n + plateEntry(id)!.group.members.quads!.length + (plateEntry(id)!.group.members.plates?.length ?? 0), 0));
  expect(r.refused).toEqual([{ id: ids[2], reason: 'interrupted' }]);
});

it('an undo from the progress callback after the last slice reports none of the plates it took back', async () => {
  const ids = slabs();
  const plans = ids.map((id) => planPlateMesh(id, { size: 0.5, element: 'quad' })!);
  const before = fingerprint(ids);
  let undone = false;
  const r = await applyPlateMeshesAsync(plans, (done, total) => { if (done === total && !undone) { undone = true; historyStore.undo(); } }, 0);
  expect(undone).toBe(true);
  expect(fingerprint(ids)).toEqual(before);
  expect(r.plates).toBe(0);
  expect(r.cells).toBe(0);
  expect(r.refused.map((x) => x.id).sort()).toEqual([...ids].sort());
  expect(r.refused.every((x) => x.reason === 'interrupted')).toBe(true);
});

it('another project opened between slices with the same plate and shell ids reports none of its meshes as this run\'s', async () => {
  const ids = slabs();
  const plans = ids.map((id) => planPlateMesh(id, { size: 0.5, element: 'quad' })!);
  const start = modelStore.snapshot();
  applyPlateMeshes(plans);
  const other = modelStore.snapshot();
  const otherShells = ids.map((id) => plateEntry(id)!.group.members.quads!.join(','));
  modelStore.restore(start); historyStore.clear();
  let opened = false;
  const r = await applyPlateMeshesAsync(ids.map((id) => planPlateMesh(id, { size: 0.5, element: 'quad' })!), (done) => {
    if (done > 0 && !opened) {
      opened = true;
      expect(plateEntry(ids[0]!)!.group.members.quads!.join(',')).toBe(otherShells[0]);
      adoptStoredProject(other, 'Otro');
    }
  }, 0);
  expect(opened).toBe(true);
  expect(ids.map((id) => plateEntry(id)!.group.members.quads!.join(','))).toEqual(otherShells);
  expect(r.plates).toBe(0);
  expect(r.cells).toBe(0);
  expect(r.refused.map((x) => x.id).sort()).toEqual([...ids].sort());
  expect(r.refused.every((x) => x.reason === 'interrupted')).toBe(true);
});
