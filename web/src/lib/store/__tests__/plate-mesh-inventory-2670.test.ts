import { afterEach, beforeEach, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '..';
import { physicalPlateProblems } from '../../model/physical/plate-analysis';
import { applyPlateMeshes, createPlate, plateEntry, planPlateMesh, plateStatus, preparePlatesForAnalysis } from '../physical-plates';

beforeEach(() => {
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
  uiStore.analysisMode = 'pro';
});
afterEach(() => { uiStore.analysisMode = '2d'; });

function meshedSquare() {
  const corners = [[0, 0], [6, 0], [6, 6], [0, 6]].map(([x, y]) => modelStore.addNode(x!, y!, 0));
  for (const n of corners) modelStore.addSupport(n, 'fixed3d');
  const plate = createPlate({ name: 'Floor', outline: corners, mesh: { size: 2, element: 'quad', followMembers: false }, materialId: 1, thickness: 0.2, followArcs: false });
  if (!('id' in plate)) throw new Error(plate.problem);
  expect(applyPlateMeshes([planPlateMesh(plate.id)!]).plates).toBe(1);
  return plate.id;
}

const centreCell = (id: number) => plateEntry(id)!.group.members.quads!.find((q) => {
  const ns = modelStore.quads.get(q)!.nodes.map((n) => modelStore.nodes.get(n)!);
  return ns.every((p) => p.x > 1.9 && p.x < 4.1 && p.y > 1.9 && p.y < 4.1);
})!;

const issue2670 = process.env.RUN_KNOWN_WRONG === '2670' ? it : it.skip;

issue2670('known wrong result: #2670 reports a plate whose mesh lost a cell as not current, as the analysis does', () => {
  const id = meshedSquare();
  expect(plateEntry(id)!.surface.meshed!.cells).toBe(9);
  modelStore.removeQuad(centreCell(id));
  expect(plateEntry(id)!.group.members.quads).toHaveLength(8);
  expect(physicalPlateProblems(modelStore.model).invalid).toEqual(['Floor']);
  expect(plateStatus(id)).toBe('invalid');
  expect(preparePlatesForAnalysis()).toMatchObject({ ok: false, reason: 'invalid', plates: ['Floor'] });
});

it('keeps a plate with its whole mesh current', () => {
  const id = meshedSquare();
  expect(plateEntry(id)!.group.members.quads).toHaveLength(9);
  expect(physicalPlateProblems(modelStore.model).invalid).toEqual([]);
  expect(plateStatus(id)).toBe('current');
});
