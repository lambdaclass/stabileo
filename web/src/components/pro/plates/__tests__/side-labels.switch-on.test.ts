import { render } from 'svelte/server';
import { beforeAll, expect, it } from 'vitest';
import { initSolver } from '../../../../lib/engine/wasm-solver';
import { modelStore } from '../../../../lib/store';
import { createPlate } from '../../../../lib/store/physical-plates';
import PlateShapeDialog from '../PlateShapeDialog.svelte';

beforeAll(initSolver);

it.skip('known wrong result: #2670 each straight plate side number sits halfway along its drawn edge', () => {
  modelStore.clear();
  const outline = [[0, 0], [4, 0], [4, 2], [0, 2]].map(([x, y]) => modelStore.addNode(x!, y!, 0));
  const plate = createPlate({ outline, materialId: 1, thickness: 0.15 });
  if ('problem' in plate) throw Error(plate.problem);
  const { body } = render(PlateShapeDialog, { props: { id: plate.id, start: 'sides', onclose() {} } });
  const sides = [...body.matchAll(/<polyline\b[^>]*points="([^"]+)"[^>]*data-testid="plate-shape-side-\d+"/g)];
  const labels = [...body.matchAll(/<text\b[^>]*class="psd-label[^"]*"[^>]*x="([^"]+)" y="([^"]+)"/g)];
  expect(sides).toHaveLength(4);
  expect(labels).toHaveLength(4);
  sides.forEach((side, i) => {
    const points = side[1]!.split(' ').map(p => p.split(',').map(Number));
    expect(points).toHaveLength(2);
    for (const axis of [0, 1]) {
      const centre = (points[0]![axis]! + points[1]![axis]!) / 2;
      expect(Number(labels[i]![axis + 1])).toBeCloseTo(centre, 1);
    }
  });
});
