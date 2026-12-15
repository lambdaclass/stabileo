import { expect, it } from 'vitest';
import { requireStructureInput } from '../../engine/model-input-numbers';

const nodes = [[1, { id: 1, x: 0, y: 0 }], [2, { id: 2, x: 4, y: 0 }]] as const;

it('a stored member without a section is refused before the re-check reads its shape', () => {
  const member = { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1 };
  const model = (element: object) => ({ nodes, elements: [[1, element]] as const, supports: [], materials: [], sections: [] });
  expect(() => requireStructureInput(model(member))).toThrow(/elements\.1\.sectionId/);
  expect(() => requireStructureInput(model({ ...member, sectionId: 1 }))).not.toThrow();
});
