import { describe, expect, it } from 'vitest';
import { computeBeamCriticalSections } from '../station-design-forces';
import { extentOf, holds } from '../../rc-sheets/support-end';

const SIDE = 0.4;

function startOf(shift: number) {
  const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 3 }], [2, { id: 2, x: 6, y: 0, z: 3 }], [3, { id: 3, x: 0, y: 0, z: 0 }]]);
  const offset = { frame: 'global', i: { x: shift, y: 0, z: 0 }, j: { x: shift, y: 0, z: 0 } };
  const elements = new Map([
    [1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1, type: 'frame' }],
    [2, { id: 2, nodeI: 3, nodeJ: 1, sectionId: 2, type: 'frame', ...(shift ? { offset } : {}) }],
  ]);
  const sections = new Map([[1, { id: 1, b: 0.2, h: 0.5 }], [2, { id: 2, b: SIDE, h: SIDE }]]);
  return computeBeamCriticalSections(1, nodes, elements as never, sections, new Map(), { b: 0.2, h: 0.5, cover: 0.025, stirrupDia: 8 })!.start;
}

describe('the faces of the column a beam ends at', () => {
  it('keeps the column\'s own depth wherever it stands off the node', () => {
    for (const shift of [-0.2, -0.1, 0, 0.1, 0.2]) {
      const end = startOf(shift);
      expect(end.halfDepth, `${shift}`).toBeCloseTo(Math.max(0, SIDE / 2 + shift), 6);
      expect(extentOf({ half: end.halfDepth!, ...(end.insertion ? { outer: end.insertion.outer } : {}) }), `${shift}`).toBeCloseTo(SIDE, 6);
    }
  });

  it('holds nothing where the column stands past the beam\'s end, a gap between them', () => {
    for (const shift of [-0.201, -0.25, -0.35, -0.8]) {
      const end = startOf(shift);
      expect(holds({ half: end.halfDepth!, ...(end.insertion?.outer === undefined ? {} : { outer: end.insertion.outer }) }), `${shift}`).toBe(false);
    }
  });
});
