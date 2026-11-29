import { expect, it } from 'vitest';
import { meshStations, stationIndex } from '../mesh-stations';
import type { MeshOutput } from '../mesher';

it.skip('known wrong result: #2670 — a split diagonal joining outline vertices remains interior', () => {
  const mesh: MeshOutput = {
    points: [[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0]],
    cells: [[0, 1, 2], [0, 2, 3]], boundary: new Set([0, 1, 2, 3]), structured: false,
    plane: { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0] },
  };
  const stations = stationIndex([[1, 0, 0], [1, 1, 0]]);
  const split = meshStations(mesh, stations.between, 1e-6)!;
  const at = (y: number) => split.points.findIndex(p => p[0] === 1 && p[1] === y);
  expect(split.cells.flat()).toContain(at(1));
  expect(split.boundary.has(at(1))).toBe(false);
  expect(split.boundary.has(at(0))).toBe(true);
});
