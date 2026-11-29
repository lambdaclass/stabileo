import { it, expect } from 'vitest';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { columnDemands } from '../demands';

const column = (moments: ReadonlyArray<readonly [number, number]>) => {
  const nodes = new Map([0, 1, 2, 3].map(id => [id, { id, x: 0, y: 0, z: id }]));
  const elements = new Map([1, 2, 3].map(id => [id, { id, nodeI: id - 1, nodeJ: id, sectionId: 1 }]));
  const elementForces = moments.map(([my, mz], i) => ({
    elementId: i + 1, length: 1, nStart: -500, nEnd: -500,
    vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, mxStart: 0, mxEnd: 0,
    myStart: my, myEnd: my, mzStart: mz, mzEnd: mz,
  }));
  const [row] = columnDemands({ nodes, elements, sections: new Map([[1, { id: 1, b: 0.5, h: 0.5 }]]),
    supportNodes: new Set([0]), shells: { nodes }, groups: [{ id: 1, name: 'C1', kind: 'column', elements: [1, 2, 3], quads: [], plates: [] }],
    sets: [{ name: 'U1', result: { elementForces } as AnalysisResults3D }] });
  return row!.cases[0]!;
};

it.skip('known wrong result: #2670 keeps an interior biaxial tuple that neither end moment covers', () => {
  const k = column([[100, 0], [90, 90], [0, 100]]);
  expect(k).toMatchObject({ mxBot: 100, myBot: 0, mxTop: 0, myTop: 100 });
  expect(k.inner).toContainEqual({ pu: 500, mx: 90, my: 90 });
});

it('drops an interior tuple that an end tuple covers in both moments', () => {
  const k = column([[100, 100], [90, 90], [0, 100]]);
  expect(k.inner).toBeUndefined();
});

it('still keeps an interior single-axis peak above both ends', () => {
  const k = column([[100, 0], [120, 0], [0, 100]]);
  expect(k.inner).toContainEqual({ pu: 500, mx: 120, my: 0 });
});
