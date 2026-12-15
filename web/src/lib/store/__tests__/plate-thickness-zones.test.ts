import { beforeAll, beforeEach, expect, it } from 'vitest';
import { initSolver } from '../../engine/wasm-solver';
import { modelStore, uiStore } from '../index';
import { applyPlateMeshes, createPlate, planPlateMesh, plateShellKeys, setPlateZones } from '../physical-plates';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); uiStore.analysisMode = 'pro'; });

const centre = (key: string) => {
  const shell = key[0] === 'q' ? modelStore.quads.get(Number(key.slice(1)))! : modelStore.plates.get(Number(key.slice(1)))!;
  const pts = shell.nodes.map((n) => modelStore.nodes.get(n)!);
  return { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length, thickness: shell.thickness };
};

it('a remesh gives the cells in a zone its thickness and keeps a cell thickness set by hand outside it', () => {
  const nodes = [[0, 0], [4, 0], [4, 4], [0, 4]].map(([x, y]) => modelStore.addNode(x!, y!, 0));
  const plate = createPlate({ name: 'Drop panel', outline: nodes, materialId: 1, thickness: 0.2, mesh: { element: 'quad', size: 1, followMembers: false } });
  if (!('id' in plate)) throw Error(plate.problem);
  expect(applyPlateMeshes([planPlateMesh(plate.id)!]).plates).toBe(1);
  setPlateZones(plate.id, [{ kind: 'drop', thickness: 0.35, outline: [[0, 0], [2, 0], [2, 2], [0, 2]] }]);
  const handSet = plateShellKeys(plate.id).map((k) => ({ k, ...centre(k) })).find((c) => c.x > 3 && c.y > 3)!;
  modelStore.updateQuad(Number(handSet.k.slice(1)), { thickness: 0.25 });
  expect(applyPlateMeshes([planPlateMesh(plate.id)!]).plates).toBe(1);
  const cells = plateShellKeys(plate.id).map(centre);
  expect(cells.filter((c) => c.x < 2 && c.y < 2).every((c) => c.thickness === 0.35)).toBe(true);
  expect(cells.find((c) => c.x > 3 && c.y > 3)!.thickness).toBe(0.25);
  expect(cells.filter((c) => (c.x > 2 || c.y > 2) && !(c.x > 3 && c.y > 3)).every((c) => c.thickness === 0.2)).toBe(true);
});

it('removing the zones gives their cells the plate\'s thickness back', () => {
  const nodes = [[0, 0], [4, 0], [4, 4], [0, 4]].map(([x, y]) => modelStore.addNode(x!, y!, 0));
  const plate = createPlate({ name: 'Drop panel', outline: nodes, materialId: 1, thickness: 0.2, mesh: { element: 'quad', size: 1, followMembers: false } });
  if (!('id' in plate)) throw Error(plate.problem);
  expect(applyPlateMeshes([planPlateMesh(plate.id)!]).plates).toBe(1);
  setPlateZones(plate.id, [{ kind: 'drop', thickness: 0.35, outline: [[0, 0], [2, 0], [2, 2], [0, 2]] }]);
  expect(plateShellKeys(plate.id).map(centre).some((c) => c.thickness === 0.35)).toBe(true);
  setPlateZones(plate.id, undefined);
  expect(plateShellKeys(plate.id).map(centre).every((c) => c.thickness === 0.2)).toBe(true);
});
