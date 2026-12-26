import { describe, expect, it } from 'vitest';
import { replayPart } from '../replay-scope';

type Row = Record<string, unknown>;
const model = (over: Row = {}) => ({
  nodes: [1, 2, 3, 4, 5, 6].map((id) => [id, { id, x: id, y: 0, z: 0 }]),
  elements: [1, 2, 3, 4, 5].map((id) => [id, { id, type: 'frame', nodeI: id, nodeJ: id + 1, sectionId: 1, materialId: 1 }]),
  sections: [[1, { id: 1, name: 'A' }], [2, { id: 2, name: 'B' }]], materials: [[1, { id: 1, fc: 30 }]],
  quads: [[1, { id: 1, nodes: [1, 2, 3, 4], thickness: 0.2, materialId: 1 }], [2, { id: 2, nodes: [3, 4, 5, 6], thickness: 0.2, materialId: 1 }]],
  plates: [], groups: [[1, { id: 1, kind: 'plate', members: { nodes: [1, 2, 3] } }]], ...over,
}) as Row & { elements: Array<[number, Row]>; quads: Array<[number, Row]>; nodes: Array<[number, Row]>; groups: Array<[number, Row]> };
const seen = (p: ReturnType<typeof replayPart>) => p && { elements: [...p.elements], shells: [...p.shells] };

describe('what of a draft is drawn piece by piece', () => {
  it('is the members and shells it adds or changes, and no other', () => {
    const after = structuredClone(model());
    after.elements[1]![1].sectionId = 2;
    after.elements.push([9, { id: 9, type: 'frame', nodeI: 1, nodeJ: 6, sectionId: 1, materialId: 1 }]);
    after.quads[1]![1].thickness = 0.25;
    after.groups.push([2, { id: 2, kind: 'plate', members: { nodes: [4, 5, 6] } }]);
    expect(seen(replayPart(model(), after, true))).toEqual({ elements: [2, 9], shells: ['q2', 'P2'] });
  });

  it('a corner that moves takes its shells and members with it', () => {
    const after = structuredClone(model());
    after.nodes[5]![1].z = 1;
    expect(seen(replayPart(model(), after, true))).toEqual({ elements: [5], shells: ['q2'] });
  });

  it('is nothing when only loads change or pieces are taken out', () => {
    const after = structuredClone(model({ loads: [{ type: 'nodal3d' }] }));
    after.elements.pop();
    expect(seen(replayPart(model(), after, true))).toEqual({ elements: [], shells: [] });
  });

  it('an edit is never drawn from zero, however much it reaches', () => {
    const after = structuredClone(model());
    for (const [, e] of after.elements) e.sectionId = 2;
    after.quads = [];
    expect(seen(replayPart(model(), after, true))).toEqual({ elements: [1, 2, 3, 4, 5], shells: [] });
  });

  it('another model, or the first one, goes up whole; one corrected in a part shows that part', () => {
    const other = structuredClone(model());
    for (const [, n] of other.nodes) n.y = 5;
    expect(replayPart(model(), other, false)).toBeNull();
    expect(replayPart(null, model(), false)).toBeNull();
    expect(replayPart({ nodes: [], elements: [] }, model(), true)).toBeNull();
    const corrected = structuredClone(model());
    corrected.elements[0]![1].sectionId = 2;
    expect(seen(replayPart(model(), corrected, false))).toEqual({ elements: [1], shells: [] });
  });
});
